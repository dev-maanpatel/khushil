"""Research modules: explanation consistency, drift simulation, missing-data robustness, subgroups and shortcut audit."""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.stats import ks_2samp, spearmanr, wasserstein_distance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score

from ..schema import BINARY, BY_KEY, FEATURES, NUMERIC, label_of
from .explain import lime_values, shap_values
from .metrics import calibration, confusion, evaluate, rates, thresholds, wilson

TOP = 5
RANDOM_OVERLAP = TOP / len(FEATURES)  # expected top-5 overlap of two unrelated rankings


def _top(v: np.ndarray, k=TOP) -> list[int]:
    """Indices of the k largest contributions. Exact zeros never qualify: a small tree may use fewer than k attributes."""
    return [int(i) for i in np.argsort(-np.abs(v), kind="stable")[:k] if abs(v[i]) > 1e-9]


def _overlap(a, b) -> float:
    ta, tb = set(_top(a)), set(_top(b))
    return len(ta & tb) / max(len(ta), len(tb), 1)


def snap(key: str, v: np.ndarray) -> np.ndarray:
    """Force perturbed values back to values the attribute can really take."""
    a = BY_KEY[key]
    if a["options"]:
        levels = np.array([o["value"] for o in a["options"]], dtype=float)
        return levels[np.abs(np.asarray(v, dtype=float)[..., None] - levels).argmin(-1)]
    return np.clip(v, a["min"], a["max"])


# ---------------------------------------------------------------- Innovation A: explanation consistency
def agreement(sv: np.ndarray, lv: np.ndarray) -> dict:
    s_top, l_top = _top(sv), _top(lv)
    rho = spearmanr(np.abs(sv), np.abs(lv)).statistic
    rho = 0.0 if np.isnan(rho) else float(rho)
    # Direction is only defined where both methods assign a non-zero contribution.
    shared = [i for i in sorted(set(s_top) | set(l_top)) if abs(sv[i]) > 1e-9 and abs(lv[i]) > 1e-9]
    signs = float(np.mean([np.sign(sv[i]) == np.sign(lv[i]) for i in shared])) if shared else 0.0
    return {"overlap": _overlap(sv, lv), "rank_correlation": rho, "sign_agreement": signs}


def consistency_score(parts: dict) -> float:
    """Unweighted mean of four components in [0, 1], times 100. Negative rank correlation counts as 0."""
    return 100 * float(np.mean([parts["overlap"], max(0.0, parts["rank_correlation"]), parts["sign_agreement"], parts["stability"]]))


def consistency(pipe, reference, background, row, std, noise=0.1, repeats=6, seed=42) -> dict:
    """Compare SHAP with LIME for one patient and re-explain slightly perturbed copies of that patient."""
    rng = np.random.default_rng(seed)
    sv, base = shap_values(pipe, background, row, seed)
    sv = sv[0]
    lv, r2 = lime_values(pipe, reference, row, seed)
    noisy = np.repeat(np.atleast_2d(row).astype(float), repeats, axis=0)
    for f in NUMERIC:  # categorical attributes stay fixed: a small step has no meaning for them
        j = FEATURES.index(f)
        noisy[:, j] = snap(f, noisy[:, j] + rng.normal(0, noise * std[j], repeats))
    s_noisy, _ = shap_values(pipe, background, noisy, seed)
    s_stab = [_overlap(sv, v) for v in s_noisy]
    l_stab = [_overlap(lv, lime_values(pipe, reference, r, seed)[0]) for r in noisy]
    l_seed = [_overlap(lv, lime_values(pipe, reference, row, seed + 1 + i)[0]) for i in range(repeats)]
    parts = agreement(sv, lv)
    parts.update(shap_stability=float(np.mean(s_stab)), lime_stability=float(np.mean(l_stab)), lime_reseed=float(np.mean(l_seed)))
    parts["stability"] = (parts["shap_stability"] + parts["lime_stability"]) / 2
    probs = pipe.predict_proba(pd.DataFrame(noisy, columns=FEATURES))[:, 1]
    return {"shap": sv, "lime": lv, "base": base, "lime_r2": r2, **parts, "score": consistency_score(parts),
            "perturbed_probability": [float(probs.min()), float(probs.max())]}


def consistency_notes(r: dict, noise: float) -> list[str]:
    notes = [f"SHAP and LIME share {len(set(_top(r['shap'])) & set(_top(r['lime'])))} of their top {TOP} features. Two unrelated rankings would share about {RANDOM_OVERLAP * TOP:.1f}."]
    if r["sign_agreement"] < 1:
        notes.append(f"For {100 * (1 - r['sign_agreement']):.0f}% of the leading features the two methods disagree on direction.")
    else:
        notes.append("Both methods agree on the direction of every leading feature.")
    notes.append(f"After {noise:g} SD of noise, SHAP kept {100 * r['shap_stability']:.0f}% of its top five and LIME kept {100 * r['lime_stability']:.0f}%.")
    if r["lime_reseed"] < 1:
        notes.append(f"LIME kept only {100 * r['lime_reseed']:.0f}% of its own top five when just its random seed changed, so part of its instability is sampling noise.")
    if r["lime_r2"] < 0.5:
        notes.append(f"LIME's local surrogate fits the model weakly here (R² {r['lime_r2']:.2f}), so read its weights with care.")
    return notes


# ---------------------------------------------------------------- Innovation B: drift simulation
def psi(base: np.ndarray, new: np.ndarray, key: str) -> float:
    """Population stability index. Five quantile bins (or categories), half a count added per bin to avoid log(0)."""
    if BY_KEY[key]["options"]:
        cats = [o["value"] for o in BY_KEY[key]["options"]]
        a, b = (np.array([np.isclose(v, c).sum() for c in cats], dtype=float) for v in (base, new))
    else:
        edges = np.unique(np.percentile(base, [20, 40, 60, 80]))
        a, b = (np.bincount(np.digitize(v, edges), minlength=len(edges) + 1).astype(float) for v in (base, new))
    a, b = (a + 0.5) / (a + 0.5).sum(), (b + 0.5) / (b + 0.5).sum()
    return float(((b - a) * np.log(b / a)).sum())


def psi_level(v: float) -> str:
    return "stable" if v < 0.1 else "moderate" if v < 0.25 else "major"


def apply_shift(x: pd.DataFrame, features: list[str], kind: str, magnitude: float, std: dict, seed=42) -> pd.DataFrame:
    out, rng = x.copy(), np.random.default_rng(seed)
    for f in features:
        v = out[f].to_numpy(dtype=float).copy()
        if kind == "missing":
            v[rng.random(len(v)) < min(abs(magnitude) / 3, 1)] = np.nan
        elif f in BINARY:
            flip = rng.random(len(v)) < min(abs(magnitude) / 3, 1)
            v = np.where(flip, (1 - v) if kind == "noise" else float(magnitude > 0), v)
        elif kind == "noise":
            v = snap(f, v + rng.normal(0, abs(magnitude) * std[f], len(v)))
        else:
            v = snap(f, v + magnitude * std[f])
        out[f] = v
    return out


def _bins(base, new, key):
    a = BY_KEY[key]
    if a["options"]:
        return [{"bin": o["label"], "baseline": int(np.isclose(base, o["value"]).sum()), "shifted": int(np.isclose(new, o["value"]).sum())} for o in a["options"]]
    both = np.concatenate([base, new])
    edges = np.linspace(*np.percentile(both, [1, 99]), 13)
    if edges[0] == edges[-1]:
        edges = np.linspace(edges[0] - 1, edges[0] + 1, 13)
    h = [np.bincount(np.clip(np.digitize(v, edges) - 1, 0, 11), minlength=12) for v in (base, new)]
    d = 0 if edges[-1] - edges[0] > 40 else 1
    return [{"bin": f"{edges[i]:,.{d}f}", "baseline": int(h[0][i]), "shifted": int(h[1][i])} for i in range(12)]


def drift(pipe, imputer, x: pd.DataFrame, y, std: dict, features: list[str], kind: str, magnitude: float, seed=42) -> dict:
    predict = lambda d: pipe.predict_proba(d)[:, 1]
    base_f, base_p = imputer.transform(x), predict(x)
    shifted = apply_shift(base_f, features, kind, magnitude, std, seed)
    filled = imputer.transform(shifted)
    rows = []
    for f in features:
        a, b = base_f[f].to_numpy(), filled[f].to_numpy()
        v = psi(a, b, f)
        rows.append({"key": f, "label": label_of(f), "psi": v, "level": psi_level(v), "ks": float(ks_2samp(a, b).statistic),
                     "wasserstein_sd": float(wasserstein_distance(a, b) / std[f]), "mean_before": float(a.mean()), "mean_after": float(b.mean()),
                     "histogram": _bins(a, b, f)})
    new_p, curve = predict(shifted), []
    for m in np.linspace(0, magnitude, 7):
        p = predict(apply_shift(base_f, features, kind, m, std, seed))
        e = evaluate(y, p)
        curve.append({"magnitude": round(float(m), 2), "mean_probability": float(p.mean()),
                      **{k: e[k] for k in ("recall", "specificity", "balanced_accuracy", "brier")}})
    before, after = evaluate(y, base_p), evaluate(y, new_p)
    changed = int(((base_p >= 0.5) != (new_p >= 0.5)).sum())
    worst = max(rows, key=lambda r: r["psi"])
    notes = [
        f"The largest distribution change is in {worst['label']} (PSI {worst['psi']:.2f}, {worst['level']}).",
        f"{changed} of {len(y)} predictions changed class under this simulated shift.",
        f"Balanced accuracy moved from {before['balanced_accuracy']:.3f} to {after['balanced_accuracy']:.3f}; Brier score from {before['brier']:.3f} to {after['brier']:.3f} (lower is better).",
    ]
    if worst["level"] == "major" and abs(after["balanced_accuracy"] - before["balanced_accuracy"]) < 0.01:
        notes.append("Input drift was major but performance barely moved: drift indicators alone do not show that a model is failing.")
    if changed and worst["level"] == "stable":
        notes.append("Predictions changed although the drift indicator stayed low, so monitoring inputs alone would have missed this.")
    return {"features": rows, "before": before, "after": after, "changed": changed, "n": len(y), "curve": curve, "notes": notes}


# ---------------------------------------------------------------- Missing-data robustness
def missing_robustness(pipes: dict, x: pd.DataFrame, y, levels=(0.0, 0.05, 0.10, 0.20, 0.30), repeats=20, seed=42) -> list[dict]:
    """Hide extra test values completely at random, on top of those already missing, and re-score each fixed model."""
    rows = []
    for level in levels:
        scores = {m: [] for m in pipes}
        for r in range(1 if level == 0 else repeats):
            rng = np.random.default_rng([seed, int(level * 100), r])
            holed = x.mask(rng.random(x.shape) < level)
            for m, pipe in pipes.items():
                scores[m].append(evaluate(y, pipe.predict_proba(holed)[:, 1]))
        for m, s in scores.items():
            row = {"level": level, "model": m, "repeats": len(s)}
            for k in ("accuracy", "recall", "specificity", "balanced_accuracy", "roc_auc", "brier"):
                v = np.array([d[k] for d in s])
                row[k], row[f"{k}_sd"] = float(v.mean()), float(v.std())
            rows.append(row)
    return rows


# ---------------------------------------------------------------- Subgroups
def subgroups(x: pd.DataFrame, y, p) -> list[dict]:
    """Error rates by subgroup. Undefined rates stay None instead of being shown as perfect."""
    y, p, age = np.asarray(y), np.asarray(p), x["age"]
    groups = [("Age", "Under 40", age < 40), ("Age", "40 to 59", (age >= 40) & (age < 60)), ("Age", "60 and over", age >= 60), ("Age", "Not recorded", age.isna())]
    for f in ("htn", "dm"):
        groups += [(label_of(f), "Yes", x[f] == 1), (label_of(f), "No", x[f] == 0)]
    out = []
    for family, name, mask in groups:
        mask = mask.to_numpy()
        c = confusion(y[mask], p[mask])
        pos, neg = c["tp"] + c["fn"], c["fp"] + c["tn"]
        out.append({"family": family, "group": name, "n": int(mask.sum()), "ckd": pos, "notckd": neg, **c, **rates(c),
                    "recall_ci": wilson(c["tp"], pos), "specificity_ci": wilson(c["tn"], neg), "small": min(pos, neg) < 20})
    return out


# ---------------------------------------------------------------- Shortcut audit
def shortcut_audit(x: pd.DataFrame, y, seed=42) -> dict:
    """How far can a model get from *which values are missing* alone, or from one attribute alone? Training partition only."""
    cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=3, random_state=seed)
    s = cross_val_score(LogisticRegression(max_iter=2000), x.isna().astype(float), y, cv=cv, scoring="roc_auc")
    single = []
    for f in FEATURES:
        known = x[f].notna()
        auc = roc_auc_score(y[known], x.loc[known, f])
        single.append({"key": f, "label": label_of(f), "auc": float(max(auc, 1 - auc)), "n": int(known.sum())})
    return {"missingness_auc": float(s.mean()), "missingness_auc_sd": float(s.std()), "single": sorted(single, key=lambda r: -r["auc"])}


def probability_bands(y, p) -> list[dict]:
    """Fixed research bands with the CKD share actually seen in them (out-of-fold training predictions)."""
    y, p = np.asarray(y), np.asarray(p)
    bands = [("Low", 0.0, 0.2), ("Intermediate", 0.2, 0.8), ("High", 0.8, 1.0000001)]
    out = []
    for name, lo, hi in bands:
        m = (p >= lo) & (p < hi)
        k, n = int(y[m].sum()), int(m.sum())
        out.append({"name": name, "low": lo, "high": min(hi, 1.0), "n": n, "ckd": k, "observed": k / n if n else None, "ci": wilson(k, n)})
    return out


def reliability(y_oof, p_oof, y_test, p_test) -> dict:
    return {"oof": calibration(y_oof, p_oof), "test": calibration(y_test, p_test), "thresholds": thresholds(y_oof, p_oof),
            "bands": probability_bands(y_oof, p_oof)}


