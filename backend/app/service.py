"""Loads trained artifacts and answers prediction, explanation and simulation requests."""
from __future__ import annotations

import json
import threading

import joblib
import numpy as np
import pandas as pd

from .config import settings
from .data import load_dataset, profile
from .ml import explain, research
from .ml.metrics import confusion, evaluate
from .ml.pipeline import ALL_MODELS, LABELS
from .schema import BY_KEY, FEATURES, format_value, label_of

DISCLAIMER = ("This is the output of an academic research prototype, not a medical diagnosis. The model was trained on 320 records from one hospital "
              "and has not been clinically validated. Discuss any health concern, and any laboratory result, with a qualified clinician.")


class NotTrained(RuntimeError):
    pass


class Store:
    """Lazily loads artifacts and reloads them when a new benchmark run has replaced the files."""

    def __init__(self):
        self._lock, self._stamp = threading.RLock(), None

    def _load(self):
        path = settings.artifacts_dir / "results.json"
        if not path.exists():
            raise NotTrained("No trained models found. Run: python -m app.ml.train")
        with self._lock:
            stamp = path.stat().st_mtime_ns
            if stamp != self._stamp:
                self.results = json.loads(path.read_text(encoding="utf-8"))
                self.xai = json.loads((settings.artifacts_dir / "xai.json").read_text(encoding="utf-8"))
                self.pipes = {m: joblib.load(settings.artifacts_dir / "models" / f"{m}.joblib") for m in ALL_MODELS}
                self.shared = joblib.load(settings.artifacts_dir / "models" / "shared.joblib")
                self.x, self.y = load_dataset()
                self.dataset_profile = profile(self.x, self.y)
                self._stamp = stamp
        return self

    def __call__(self) -> "Store":
        return self._load()


store = Store()


def _none(v):
    return None if v is None or v != v else float(v)


def record(features: dict) -> pd.DataFrame:
    return pd.DataFrame([[np.nan if features.get(f) is None else float(features[f]) for f in FEATURES]], columns=FEATURES)


def check_ranges(features: dict) -> list[dict]:
    """Validation beyond types: hard plausibility limits and allowed levels."""
    errors = []
    for f, v in features.items():
        if v is None:
            continue
        a = BY_KEY[f]
        if a["options"]:
            if not any(abs(v - o["value"]) < 1e-6 for o in a["options"]):
                errors.append({"field": f, "message": f"{a['label']} must be one of: {', '.join(o['label'] for o in a['options'])}"})
        elif not a["min"] <= v <= a["max"]:
            errors.append({"field": f, "message": f"{a['label']} must be between {a['min']} and {a['max']} {a['unit'] or ''}".strip()})
    return errors


def examples() -> list[dict]:
    """Real held-out records (never used for training): one clear case per class and the one the selected model is least sure about."""
    s = store()
    xte, yte = s.shared["xte"].reset_index(drop=True), s.shared["yte"].reset_index(drop=True)
    p = s.pipes[s.results["selected"]].predict_proba(xte)[:, 1]
    complete = xte.notna().all(axis=1).to_numpy()
    picks = [("CKD record", np.flatnonzero(complete & (yte == 1).to_numpy())), ("Not-CKD record", np.flatnonzero(complete & (yte == 0).to_numpy())),
             ("Least certain record", np.array([int(np.abs(p - 0.5).argmin())]))]
    out = []
    for name, idx in picks:
        if len(idx):
            i = int(idx[0])
            out.append({"name": name, "actual": "CKD" if yte[i] == 1 else "Not CKD", "features": {f: _none(xte.at[i, f]) for f in FEATURES}})
    return out


def _band(model: str, p: float) -> dict:
    bands = store().results["models"][model]["reliability"]["bands"]
    return next((b for b in bands if b["low"] <= p < b["high"]), bands[-1])


def predict(features: dict, model: str, with_explanations=True) -> dict:
    s = store()
    pipe, sh = s.pipes[model], s.shared
    raw = record(features)
    filled = sh["imputer"].transform(raw)
    row = filled.to_numpy()[0]
    missing = [f for f in FEATURES if np.isnan(raw.at[0, f])]
    p = float(pipe.predict_proba(raw)[0, 1])
    outside = [{"key": f, "label": label_of(f), "display": format_value(f, row[i]), "range": sh["ranges"][f]}
               for i, f in enumerate(FEATURES) if f not in missing and not BY_KEY[f]["options"] and not sh["ranges"][f][0] <= row[i] <= sh["ranges"][f][1]]
    out = {
        "model": model, "model_label": LABELS[model], "probability": p, "predicted": "CKD" if p >= 0.5 else "Not CKD", "threshold": 0.5,
        "band": _band(model, p), "missing": [{"key": f, "label": label_of(f), "filled_with": format_value(f, sh["imputer"].fill_[f])} for f in missing],
        "outside_training_range": outside, "inputs": [{"key": f, "label": label_of(f), "display": format_value(f, raw.at[0, f])} for f in FEATURES],
        "disclaimer": DISCLAIMER,
    }
    if with_explanations:
        sv, base = explain.shap_values(pipe, sh["background"], row, settings.seed, permutations=5)
        lv, r2 = explain.lime_values(pipe, sh["reference"], row, settings.seed)
        items = explain.contributions(sv[0], row, set(missing))
        out["shap"] = {"base": base, "items": items, "sentences": explain.sentences(items)}
        out["lime"] = {"r2": r2, "items": explain.contributions(lv, row, set(missing))}
    return out


def what_if(original: dict, modified: dict, model: str) -> dict:
    s = store()
    pipe, sh = s.pipes[model], s.shared
    raw = pd.concat([record(original), record(modified)], ignore_index=True)
    filled = sh["imputer"].transform(raw).to_numpy()
    p = pipe.predict_proba(raw)[:, 1]
    sv, base = explain.shap_values(pipe, sh["background"], filled, settings.seed, permutations=5)
    changes = [{"key": f, "label": label_of(f), "before": format_value(f, raw.at[0, f]), "after": format_value(f, raw.at[1, f])}
               for f in FEATURES if original.get(f) != modified.get(f)]
    order = np.argsort(-np.maximum(np.abs(sv[0]), np.abs(sv[1])))[:10]
    return {"model": model, "original": {"probability": float(p[0]), "predicted": "CKD" if p[0] >= 0.5 else "Not CKD"},
            "modified": {"probability": float(p[1]), "predicted": "CKD" if p[1] >= 0.5 else "Not CKD"}, "base": base, "changes": changes,
            "contributions": [{"key": FEATURES[i], "label": label_of(FEATURES[i]), "original": float(sv[0][i]), "modified": float(sv[1][i])} for i in order]}


def consistency(features: dict, model: str, noise: float, repeats: int) -> dict:
    s = store()
    sh = s.shared
    row = sh["imputer"].transform(record(features)).to_numpy()[0]
    r = research.consistency(s.pipes[model], sh["reference"], sh["background"], row, sh["std"], noise, repeats, settings.seed)
    notes = research.consistency_notes(r, noise)
    rank = lambda v: {int(i): k + 1 for k, i in enumerate(np.argsort(-np.abs(v), kind="stable"))}
    rs, rl = rank(r["shap"]), rank(r["lime"])
    table = [{"key": FEATURES[i], "label": label_of(FEATURES[i]), "shap": float(r["shap"][i]), "lime": float(r["lime"][i]), "shap_rank": rs[i], "lime_rank": rl[i]}
             for i in sorted(range(len(FEATURES)), key=lambda i: min(rs[i], rl[i]))]
    keep = {k: v for k, v in r.items() if k not in ("shap", "lime")}
    return {**keep, "model": model, "noise": noise, "repeats": repeats, "random_overlap": research.RANDOM_OVERLAP, "table": table, "notes": notes}


def drift(features: list[str], kind: str, magnitude: float, model: str) -> dict:
    s = store()
    sh = s.shared
    std = dict(zip(FEATURES, sh["std"]))
    return {"model": model, "kind": kind, "magnitude": magnitude, "simulated": True,
            **research.drift(s.pipes[model], sh["imputer"], sh["xte"], sh["yte"], std, features, kind, magnitude, settings.seed)}


def evaluate_upload(x: pd.DataFrame, y: pd.Series) -> dict:
    """Score the selected model on an uploaded, labelled table and flag records that are already in the project dataset."""
    s = store()
    model = s.results["selected"]
    known = set(map(tuple, s.x.fillna(-1).round(4).to_numpy().tolist()))
    seen = sum(tuple(r) in known for r in x.fillna(-1).round(4).to_numpy().tolist())
    p = s.pipes[model].predict_proba(x)[:, 1]
    return {"model": model, "model_label": LABELS[model], "n": len(y), "overlap": seen, "metrics": evaluate(y, p), "confusion": confusion(y, p)}


def xai_payload(model: str) -> dict:
    s = store()
    m, sh = s.xai["models"][model], s.xai["shared"]
    sv = np.array(m["shap"])
    mean = np.abs(sv).mean(axis=0)
    order = np.argsort(-mean)
    return {"model": model, "model_label": LABELS[model], "base": m["base"], "n": len(sv), "y": sh["y"],
            "importance": [{"key": FEATURES[i], "label": label_of(FEATURES[i]), "shap": float(mean[i]), "lime": float(m["lime_mean_abs"][i])} for i in order],
            "values": {FEATURES[i]: sv[:, i].tolist() for i in range(len(FEATURES))},
            "data": {f: [r[i] for r in sh["values"]] for i, f in enumerate(FEATURES)},
            "missing": {f: [r[i] for r in sh["missing"]] for i, f in enumerate(FEATURES)},
            "consistency": m["consistency"], "consistency_n": m["consistency_n"]}


def findings() -> list[dict]:
    """Research findings written from the current results, so the text can never disagree with the numbers."""
    r = store().results
    m, sel = r["models"], r["selected"]
    core = [k for k in m if m[k]["core"]]
    perfect = [LABELS[k] for k in core if m[k]["test"]["accuracy"] == 1]
    cons = {k: store().xai["models"][k]["consistency"]["score"]["mean"] for k in core}
    hi, lo = max(cons, key=cons.get), min(cons, key=cons.get)
    rob = {q["model"]: q["balanced_accuracy"] for q in r["robustness"] if q["level"] == 0.3 and q["model"] in core}
    rb, rw = max(rob, key=rob.get), min(rob, key=rob.get)
    top = r["shortcut"]["single"][0]
    n = r["dataset"]["test"]
    return [
        {"title": "The test set cannot rank the best models", "text": f"{len(perfect)} of {len(core)} core models classify all {n} held-out records correctly ({', '.join(perfect) or 'none'}). "
         f"One record is worth {100 / n:.2f} points of accuracy, so selection uses cross-validation on the training data instead."},
        {"title": "Missing values reveal the class", "text": f"A model that sees only which values are missing, and no clinical value at all, reaches a cross-validated ROC-AUC of {r['shortcut']['missingness_auc']:.2f}. "
         "Published accuracy on this dataset may partly reflect how records were collected."},
        {"title": "One attribute nearly separates the classes", "text": f"{top['label']} alone gives a ROC-AUC of {top['auc']:.2f} on the training records where it is known. This is a relatively easy benchmark, not evidence of clinical performance."},
        {"title": "Accuracy and explanation agreement are different things", "text": f"SHAP and LIME agree most for {LABELS[hi]} (score {cons[hi]:.0f} of 100) and least for {LABELS[lo]} ({cons[lo]:.0f}). The selected model, {LABELS[sel]}, scores {cons[sel]:.0f}."},
        {"title": "Models differ when data goes missing", "text": f"With 30% of test values hidden at random, balanced accuracy is {rob[rb]:.3f} for {LABELS[rb]} and {rob[rw]:.3f} for {LABELS[rw]}."},
    ]
