"""Benchmark training run:  python -m app.ml.train

Order matters: tuning, model selection, out-of-fold analysis and thresholds use the 320 training records only.
The 80 test records are scored once, at the end, with the already chosen configurations.
"""
from __future__ import annotations

import json
import time
import warnings
from datetime import datetime, timezone

import joblib
import numpy as np
from imblearn.over_sampling import RandomOverSampler
from joblib import Parallel, delayed
from sklearn.model_selection import GridSearchCV, RepeatedStratifiedKFold, StratifiedKFold, cross_val_predict, cross_validate, train_test_split

from ..config import settings
from ..data import DATASET_VERSION, dataset_hash, load_dataset, to_csv
from ..db import Experiment, Session, init_db
from ..schema import FEATURES
from . import explain, research
from .metrics import test_intervals, confusion, curves, evaluate
from .pipeline import ALL_MODELS, CORE, FIXED, GRIDS, LABELS, REPORT_CLAIMS, REPORT_CONFIG, ClinicalImputer, build, describe

warnings.filterwarnings("ignore", category=FutureWarning)
SCORING = {"accuracy": "accuracy", "precision": "precision", "recall": "recall", "f1": "f1", "balanced_accuracy": "balanced_accuracy",
           "roc_auc": "roc_auc", "pr_auc": "average_precision", "log_loss": "neg_log_loss", "brier": "neg_brier_score"}


def split(x, y):
    return train_test_split(x, y, test_size=0.2, stratify=y, random_state=settings.seed)


def cross_validated(pipe, x, y, seed, repeats=3, n_jobs=1) -> dict:
    cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=repeats, random_state=seed)
    r = cross_validate(pipe, x, y, cv=cv, scoring=SCORING, n_jobs=n_jobs)
    sign = {"log_loss": -1, "brier": -1}
    return {k: {"mean": float(sign.get(k, 1) * r[f"test_{k}"].mean()), "sd": float(r[f"test_{k}"].std())} for k in SCORING}


def tune(name, x, y, seed) -> dict:
    """Grid search on the training partition, for one model."""
    pipe = build(name, FIXED.get(name), seed)
    prefix = "model__estimator__" if name == "svm" else "model__"
    grid = {prefix + k: v for k, v in GRIDS[name].items()} | {"sampler": ["passthrough", RandomOverSampler(random_state=seed)]}
    t = time.perf_counter()
    gs = GridSearchCV(pipe, grid, scoring="neg_log_loss", cv=StratifiedKFold(5, shuffle=True, random_state=seed), n_jobs=1).fit(x, y)
    tuning = time.perf_counter() - t
    best = {k.removeprefix(prefix): v for k, v in gs.best_params_.items() if k != "sampler"}
    oversample = gs.best_params_["sampler"] != "passthrough"
    params = {**FIXED.get(name, {}), **best}
    final = build(name, params, seed, oversample)
    fits = []
    for _ in range(3):
        t = time.perf_counter()
        final.fit(x, y)
        fits.append(time.perf_counter() - t)
    oof = cross_val_predict(build(name, params, seed, oversample), x, y, cv=StratifiedKFold(5, shuffle=True, random_state=seed), method="predict_proba")[:, 1]
    return {"name": name, "pipe": final, "params": params, "oversample": oversample, "oof": oof, "cv": cross_validated(build(name, params, seed, oversample), x, y, seed),
            "configurations": len(gs.cv_results_["params"]), "tuning_seconds": tuning, "fit_seconds": float(np.median(fits))}


def select(runs: dict) -> tuple[str, list[str]]:
    """Among the five core models: within one standard error of the best CV balanced accuracy, take the lowest CV log loss."""
    best = max(CORE, key=lambda m: runs[m]["cv"]["balanced_accuracy"]["mean"])
    b = runs[best]["cv"]["balanced_accuracy"]
    eligible = [m for m in CORE if runs[m]["cv"]["balanced_accuracy"]["mean"] >= b["mean"] - b["sd"] / np.sqrt(15)]
    return min(eligible, key=lambda m: runs[m]["cv"]["log_loss"]["mean"]), eligible


def _explain_model(pipe, reference, background, test, std, cohort, seed):
    values, base = explain.shap_values(pipe, background, test, seed)
    per = [research.consistency(pipe, reference, background, test[i], std, seed=seed, repeats=4) for i in cohort]
    lime_mean = np.mean([np.abs(c["lime"]) for c in per], axis=0)
    keys = ("overlap", "rank_correlation", "sign_agreement", "stability", "shap_stability", "lime_stability", "lime_reseed", "lime_r2", "score")
    return {"base": base, "shap": values.round(5).tolist(), "lime_mean_abs": lime_mean.tolist(),
            "consistency": {k: {"mean": float(np.mean([c[k] for c in per])), "sd": float(np.std([c[k] for c in per]))} for k in keys},
            "consistency_n": len(per)}


def main() -> dict:
    t0, seed = time.perf_counter(), settings.seed
    init_db()
    x, y = load_dataset()
    digest = dataset_hash(x, y)
    (settings.data_dir / "processed").mkdir(exist_ok=True, parents=True)
    (settings.data_dir / "processed" / "ckd_clean.csv").write_text(to_csv(x, y), encoding="utf-8", newline="")
    xtr, xte, ytr, yte = split(x, y)
    par = Parallel(n_jobs=settings.n_jobs)

    print("1/4 tuning on the training partition", flush=True)
    runs = {r["name"]: r for r in par(delayed(tune)(m, xtr, ytr, seed) for m in ALL_MODELS)}
    selected, eligible = select(runs)
    rep_pipes = {m: build(m, c, seed) for m, c in REPORT_CONFIG.items()}
    rep_cv = dict(zip(rep_pipes, par(delayed(cross_validated)(p, xtr, ytr, seed) for p in rep_pipes.values())))
    audit = research.shortcut_audit(xtr, ytr, seed)

    print("2/4 scoring the held-out test partition", flush=True)
    models, pipes = {}, {}
    for m, r in runs.items():
        pipe = pipes[m] = r["pipe"]
        p = pipe.predict_proba(xte)[:, 1]
        models[m] = {"label": LABELS[m], "core": m in CORE, "params": r["params"], "preprocessing": describe(m, r["oversample"]), "cv": r["cv"],
                     "test": evaluate(yte, p), "test_ci": test_intervals(yte, p, seed), "confusion": confusion(yte, p), "curves": curves(yte, p),
                     "oof_metrics": evaluate(ytr, r["oof"]), "oof_confusion": confusion(ytr, r["oof"]), "oof_curves": curves(ytr, r["oof"]),
                     "reliability": research.reliability(ytr, r["oof"], yte, p),
                     "fairness": {"oof": research.subgroups(xtr, ytr, r["oof"]), "test": research.subgroups(xte, yte, p)},
                     "configurations": r["configurations"], "tuning_seconds": r["tuning_seconds"], "fit_seconds": r["fit_seconds"]}
    replication = {}
    for m, pipe in rep_pipes.items():
        p = pipe.fit(xtr, ytr).predict_proba(xte)[:, 1]
        replication[m] = {"label": LABELS[m], "params": REPORT_CONFIG[m], "claimed": REPORT_CLAIMS[m], "measured": evaluate(yte, p),
                          "confusion": confusion(yte, p), "cv": rep_cv[m]}
    robustness = research.missing_robustness(pipes, xte, yte, seed=seed)

    print("3/4 SHAP, LIME and explanation consistency", flush=True)
    imputer = ClinicalImputer().fit(xtr)
    reference = imputer.transform(xtr).to_numpy()
    test_filled = imputer.transform(xte).to_numpy()
    rng = np.random.default_rng(seed)
    background = reference[rng.choice(len(reference), 50, replace=False)]
    std = reference.std(axis=0)
    cohort = np.concatenate([rng.choice(np.flatnonzero(yte.to_numpy() == c), 10, replace=False) for c in (1, 0)])
    xai = dict(zip(pipes, par(delayed(_explain_model)(p, reference, background, test_filled, std, cohort, seed) for p in pipes.values())))
    shared_xai = {"features": FEATURES, "values": test_filled.tolist(), "missing": xte.isna().to_numpy().tolist(), "y": yte.tolist()}

    print("4/4 saving artifacts", flush=True)
    trained_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    results = {"trained_at": trained_at, "seed": seed, "dataset": {"version": DATASET_VERSION, "hash": digest, "rows": len(x), "train": len(xtr), "test": len(xte),
               "train_ckd": int(ytr.sum()), "test_ckd": int(yte.sum())}, "selected": selected, "eligible": eligible,
               "selection_rule": "Core models within one standard error of the best cross-validated balanced accuracy; the lowest cross-validated log loss among them wins. Test results are not used.",
               "models": models, "replication": replication, "robustness": robustness, "shortcut": audit}
    out = settings.artifacts_dir
    (out / "models").mkdir(parents=True, exist_ok=True)
    for m, pipe in pipes.items():
        joblib.dump(pipe, out / "models" / f"{m}.joblib")
    ranges = {f: [float(xtr[f].min()), float(xtr[f].max())] for f in FEATURES}
    joblib.dump({"imputer": imputer, "reference": reference, "background": background, "std": std, "ranges": ranges, "xtr": xtr, "ytr": ytr, "xte": xte, "yte": yte},
                out / "models" / "shared.joblib")
    (out / "xai.json").write_text(json.dumps({"shared": shared_xai, "models": xai}), encoding="utf-8")
    (out / "results.json").write_text(json.dumps(results, allow_nan=False), encoding="utf-8")

    with Session() as s:
        for m, r in models.items():
            s.add(Experiment(kind="benchmark", model=m, dataset_version=DATASET_VERSION, dataset_hash=digest, preprocessing=r["preprocessing"], seed=seed,
                             params=r["params"], metrics=r["test"], evaluation="held-out test, 80 records", notes="Tuned benchmark model" + (" (selected)" if m == selected else "")))
        for m, r in replication.items():
            s.add(Experiment(kind="replication", model=m, dataset_version=DATASET_VERSION, dataset_hash=digest, preprocessing=describe(m, False), seed=seed,
                             params=r["params"], metrics=r["measured"], evaluation="held-out test, 80 records", notes="Hyperparameters as printed in the seminar report"))
        s.commit()
    print(f"Done in {time.perf_counter() - t0:.0f}s. Selected model: {LABELS[selected]}", flush=True)
    return results


if __name__ == "__main__":
    main()
