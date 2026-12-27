"""Evaluation metrics. The positive class is CKD (1)."""
from __future__ import annotations

import math

import numpy as np
from sklearn.metrics import average_precision_score, brier_score_loss, log_loss, precision_recall_curve, roc_auc_score, roc_curve

METRIC_KEYS = ["accuracy", "precision", "recall", "specificity", "f1", "balanced_accuracy", "roc_auc", "pr_auc", "brier", "log_loss"]


def _div(a, b):
    return float(a / b) if b else None


def confusion(y, p, threshold=0.5) -> dict:
    y, pred = np.asarray(y), np.asarray(p) >= threshold
    return {"tp": int((pred & (y == 1)).sum()), "fn": int((~pred & (y == 1)).sum()),
            "fp": int((pred & (y == 0)).sum()), "tn": int((~pred & (y == 0)).sum())}


def rates(c: dict) -> dict:
    tp, fn, fp, tn = c["tp"], c["fn"], c["fp"], c["tn"]
    rec, spec = _div(tp, tp + fn), _div(tn, tn + fp)
    return {"accuracy": _div(tp + tn, tp + fn + fp + tn), "precision": _div(tp, tp + fp), "recall": rec, "specificity": spec,
            "f1": _div(2 * tp, 2 * tp + fp + fn), "balanced_accuracy": None if rec is None or spec is None else (rec + spec) / 2,
            "fpr": _div(fp, fp + tn), "fnr": _div(fn, tp + fn)}


def evaluate(y, p, threshold=0.5) -> dict:
    m = rates(confusion(y, p, threshold))
    both = len(np.unique(y)) == 2
    m.update(roc_auc=float(roc_auc_score(y, p)) if both else None, pr_auc=float(average_precision_score(y, p)) if both else None,
             brier=float(brier_score_loss(y, p, pos_label=1)), log_loss=float(log_loss(y, np.clip(p, 1e-6, 1 - 1e-6), labels=[0, 1])))
    return {k: m[k] for k in METRIC_KEYS}


def wilson(k: int, n: int, z=1.96):
    """95% Wilson interval for a proportion; None when the subgroup has no members."""
    if n == 0:
        return None
    p, d = k / n, 1 + z * z / n
    mid, half = (p + z * z / (2 * n)) / d, z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(max(0.0, mid - half), 6), round(min(1.0, mid + half), 6)]


def test_intervals(y, p, seed=42, reps=1000) -> dict:
    """95% intervals: Wilson for simple proportions (still informative at 100%), percentile bootstrap for the rest.

    Bootstrap intervals collapse to zero width when a metric is perfect in every resample; those are returned as None.
    """
    y, p, rng, draws = np.asarray(y), np.asarray(p), np.random.default_rng(seed), []
    while len(draws) < reps:
        i = rng.integers(0, len(y), len(y))
        if len(np.unique(y[i])) == 2:
            draws.append([v if v is not None else np.nan for v in evaluate(y[i], p[i]).values()])
    lo, hi = np.nanpercentile(np.array(draws), [2.5, 97.5], axis=0)
    out = {k: [float(a), float(b)] if b > a else None for k, a, b in zip(METRIC_KEYS, lo, hi)}
    c = confusion(y, p)
    out.update(accuracy=wilson(c["tp"] + c["tn"], len(y)), precision=wilson(c["tp"], c["tp"] + c["fp"]),
               recall=wilson(c["tp"], c["tp"] + c["fn"]), specificity=wilson(c["tn"], c["tn"] + c["fp"]))
    return out


def curves(y, p) -> dict:
    fpr, tpr, _ = roc_curve(y, p)
    prec, rec, _ = precision_recall_curve(y, p)
    return {"roc": [{"fpr": float(a), "tpr": float(b)} for a, b in zip(fpr, tpr)],
            "pr": [{"recall": float(a), "precision": float(b)} for a, b in zip(rec[::-1], prec[::-1])]}


def calibration(y, p, bins=10) -> dict:
    """Equal-width reliability bins plus expected calibration error."""
    y, p = np.asarray(y), np.asarray(p)
    idx = np.minimum((p * bins).astype(int), bins - 1)
    rows = [{"bin": f"{b / bins:.1f}-{(b + 1) / bins:.1f}", "predicted": float(p[idx == b].mean()), "observed": float(y[idx == b].mean()),
             "n": int((idx == b).sum())} for b in range(bins) if (idx == b).any()]
    ece = sum(r["n"] * abs(r["predicted"] - r["observed"]) for r in rows) / len(y)
    return {"bins": rows, "ece": float(ece), "brier": float(np.mean((p - y) ** 2))}


def thresholds(y, p) -> list[dict]:
    out = []
    for t in np.round(np.arange(0.05, 0.96, 0.05), 2):
        c = confusion(y, p, t)
        out.append({"threshold": float(t), **c, **rates(c)})
    return out
