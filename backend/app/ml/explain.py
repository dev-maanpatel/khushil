"""SHAP and LIME on one common scale: change in the model's predicted probability of CKD.

Both methods see the same imputed 24-attribute vector and the same probability function, so their outputs are comparable.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
import shap
from lime.lime_tabular import LimeTabularExplainer

from ..schema import BINARY, FEATURES, format_value, label_of



def probability_fn(pipe):
    return lambda a: pipe.predict_proba(pd.DataFrame(np.atleast_2d(a), columns=FEATURES))[:, 1]


def shap_values(pipe, background: np.ndarray, rows: np.ndarray, seed=42, permutations=3) -> tuple[np.ndarray, float]:
    """Model-agnostic permutation SHAP. Values add up exactly to prediction minus base value."""
    masker = shap.maskers.Independent(background, max_samples=len(background))
    explainer = shap.explainers.Permutation(probability_fn(pipe), masker, seed=seed)
    e = explainer(np.atleast_2d(rows), max_evals=permutations * (2 * len(FEATURES) + 1), silent=True)
    return np.asarray(e.values, dtype=float), float(np.ravel(e.base_values)[0])


def lime_explainer(reference: np.ndarray, seed=42) -> LimeTabularExplainer:
    return LimeTabularExplainer(reference, feature_names=FEATURES, class_names=["notckd", "ckd"], mode="classification",
                                categorical_features=[FEATURES.index(f) for f in BINARY], discretize_continuous=True, random_state=seed)


def lime_values(pipe, reference: np.ndarray, row: np.ndarray, seed=42, samples=2000) -> tuple[np.ndarray, float]:
    """One signed weight per attribute, plus the R-squared of LIME's local surrogate."""
    fn = probability_fn(pipe)
    e = lime_explainer(reference, seed).explain_instance(
        np.asarray(row, dtype=float), lambda a: np.column_stack([1 - (p := fn(a)), p]), num_features=len(FEATURES), num_samples=samples)
    out = np.zeros(len(FEATURES))
    for i, w in e.as_map()[1]:
        out[i] = w
    return out, float(e.score)


def contributions(values: np.ndarray, row: np.ndarray, imputed: set[str] = frozenset()) -> list[dict]:
    order = np.argsort(-np.abs(values), kind="stable")
    return [{"key": FEATURES[i], "label": label_of(FEATURES[i]), "value": float(row[i]), "display": format_value(FEATURES[i], float(row[i])),
             "contribution": float(values[i]), "imputed": FEATURES[i] in imputed} for i in order]


def sentences(items: list[dict], limit=5) -> list[str]:
    """Plain-English wording. Describes the model, never the patient's physiology."""
    out = []
    for it in items[:limit]:
        if abs(it["contribution"]) < 0.005:
            continue
        direction = "positively to" if it["contribution"] > 0 else "against"
        filled = ", a value filled in because it was missing," if it["imputed"] else ""
        out.append(f"{it['label']} ({it['display']}){filled} contributed {direction} the model's CKD prediction "
                   f"({100 * it['contribution']:+.1f} percentage points).")
    return out
