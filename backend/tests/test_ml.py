import numpy as np
import pandas as pd
import pytest
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score

from app.ml import explain, research
from app.ml.metrics import calibration, confusion, evaluate, test_intervals as intervals, wilson
from app.ml.pipeline import ALL_MODELS, CORE, ClinicalImputer
from app.ml.train import split
from app.data import load_dataset
from app.schema import BINARY, FEATURES, NUMERIC
from app.service import store


def test_split_is_stratified_disjoint_and_matches_artifacts():
    xtr, xte, ytr, yte = split(*load_dataset())
    assert (len(xtr), len(xte), int(ytr.sum()), int(yte.sum())) == (320, 80, 200, 50)
    assert not set(xtr.index) & set(xte.index)
    assert store().shared["xte"].equals(xte)


def test_imputer_learns_from_training_data_only():
    s = store()
    xtr = s.shared["xtr"]
    for name in ALL_MODELS:
        fill = s.pipes[name].named_steps["impute"].fill_
        for f in FEATURES:
            assert fill[f] == pytest.approx(xtr[f].median() if f in NUMERIC else xtr[f].mode().iloc[0])


def test_imputer_leaves_known_values_alone():
    xtr = store().shared["xtr"]
    out = ClinicalImputer().fit(xtr).transform(xtr)
    assert not out.isna().any().any()
    known = xtr.notna()
    assert np.allclose(out.to_numpy()[known], xtr.to_numpy()[known])


@pytest.mark.parametrize("model", ALL_MODELS)
def test_stored_metrics_are_reproduced_by_the_stored_model(model):
    """The anti-fabrication test: published numbers must come out of the saved model again."""
    s = store()
    x, y = s.shared["xte"], s.shared["yte"]
    p = s.pipes[model].predict_proba(x)[:, 1]
    stored = s.results["models"][model]
    assert stored["test"]["accuracy"] == pytest.approx(accuracy_score(y, p >= 0.5))
    assert stored["test"]["precision"] == pytest.approx(precision_score(y, p >= 0.5))
    assert stored["test"]["recall"] == pytest.approx(recall_score(y, p >= 0.5))
    assert stored["test"]["f1"] == pytest.approx(f1_score(y, p >= 0.5))
    assert stored["test"]["roc_auc"] == pytest.approx(roc_auc_score(y, p))
    assert stored["confusion"] == confusion(y, p)


def test_selection_follows_the_documented_rule():
    r = store().results
    cv = {m: r["models"][m]["cv"] for m in CORE}
    b = max((cv[m]["balanced_accuracy"] for m in CORE), key=lambda v: v["mean"])
    ok = [m for m in CORE if cv[m]["balanced_accuracy"]["mean"] >= b["mean"] - b["sd"] / 15 ** 0.5]
    assert r["selected"] == min(ok, key=lambda m: cv[m]["log_loss"]["mean"])


def test_undefined_rates_are_none():
    m = evaluate(np.array([1, 1]), np.array([0.9, 0.2]))
    assert m["specificity"] is None and m["roc_auc"] is None and m["recall"] == 0.5
    assert wilson(0, 0) is None


def test_wilson_and_intervals():
    assert wilson(50, 50) == pytest.approx([0.9287, 1.0], abs=1e-3)
    y = np.array([1] * 50 + [0] * 30)
    ci = intervals(y, y * 0.9 + 0.05, reps=50)
    assert ci["recall"][0] < 1 and ci["roc_auc"] is None


def test_calibration_of_perfect_predictions():
    y = np.array([0, 1, 1, 0])
    c = calibration(y, y.astype(float))
    assert c["ece"] == 0 and c["brier"] == 0


@pytest.mark.parametrize("model", CORE)
def test_shap_adds_up_to_the_prediction(model):
    s = store()
    row = s.shared["imputer"].transform(s.shared["xte"]).to_numpy()[:2]
    v, base = explain.shap_values(s.pipes[model], s.shared["background"], row)
    assert base + v.sum(axis=1) == pytest.approx(explain.probability_fn(s.pipes[model])(row), abs=1e-6)


def test_lime_is_reproducible_with_a_seed():
    s = store()
    row = s.shared["reference"][0]
    a, _ = explain.lime_values(s.pipes["xgboost"], s.shared["reference"], row, seed=1, samples=500)
    b, _ = explain.lime_values(s.pipes["xgboost"], s.shared["reference"], row, seed=1, samples=500)
    assert np.array_equal(a, b)


def test_consistency_score_bounds():
    v = np.linspace(1, 0.1, 24)
    same = research.agreement(v, v)
    assert research.consistency_score({**same, "stability": 1}) == pytest.approx(100)
    assert research.agreement(v, -v)["sign_agreement"] == 0


def test_agreement_ignores_zero_contributions():
    a, b = np.zeros(24), np.linspace(1, 0.1, 24)
    a[0] = 0.5
    r = research.agreement(a, b)
    assert r["sign_agreement"] == 1 and r["overlap"] == pytest.approx(1 / 5)


def test_psi():
    rng = np.random.default_rng(0)
    a = rng.normal(12, 2, 500)
    assert research.psi(a, a, "hemo") == 0
    assert research.psi(a, a - 4, "hemo") > 0.25


def test_shift_keeps_values_valid():
    s = store()
    x = s.shared["imputer"].transform(s.shared["xte"])
    out = research.apply_shift(x, FEATURES, "shift", 3, dict(zip(FEATURES, s.shared["std"])))
    assert set(np.unique(out[BINARY])) <= {0.0, 1.0}
    assert set(np.round(out["sg"].unique(), 3)) <= {1.005, 1.010, 1.015, 1.020, 1.025}
    assert out["sod"].max() <= 200
    pd.testing.assert_frame_equal(research.apply_shift(x, ["hemo"], "shift", 0, dict(zip(FEATURES, s.shared["std"]))), x)


def test_subgroups_cover_every_record():
    s = store()
    p = np.full(80, 0.9)
    ages = [g for g in research.subgroups(s.shared["xte"], s.shared["yte"], p) if g["family"] == "Age"]
    assert sum(g["n"] for g in ages) == 80
