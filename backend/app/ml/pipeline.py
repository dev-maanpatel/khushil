"""Preprocessing and model definitions. Everything that is fitted lives inside one pipeline, so CV folds never leak."""
from __future__ import annotations

import numpy as np
import pandas as pd
from imblearn.over_sampling import RandomOverSampler
from imblearn.pipeline import Pipeline
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import GaussianNB
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier
from xgboost import XGBClassifier

from ..schema import FEATURES, NUMERIC


class ClinicalImputer(TransformerMixin, BaseEstimator):
    """Median for numeric attributes, mode for ordinal and binary ones (as in the seminar report)."""

    def fit(self, X, y=None):
        X = pd.DataFrame(X, columns=FEATURES)
        self.fill_ = {f: float(X[f].median() if f in NUMERIC else X[f].mode().iloc[0]) for f in FEATURES}
        self.n_features_in_ = len(FEATURES)
        return self

    def transform(self, X):
        return pd.DataFrame(X, columns=FEATURES).astype("float64").fillna(self.fill_)

    def get_feature_names_out(self, input_features=None):
        return np.array(FEATURES, dtype=object)


CORE = ["logistic_regression", "decision_tree", "random_forest", "svm", "xgboost"]
EXTRA = ["gradient_boosting", "naive_bayes", "neural_network"]
ALL_MODELS = CORE + EXTRA
SCALED = {"logistic_regression", "svm", "neural_network"}
LABELS = {
    "logistic_regression": "Logistic Regression", "decision_tree": "Decision Tree", "random_forest": "Random Forest",
    "svm": "Support Vector Machine", "xgboost": "XGBoost", "gradient_boosting": "Gradient Boosting",
    "naive_bayes": "Naive Bayes", "neural_network": "Neural Network (MLP)",
}
SUMMARIES = {
    "logistic_regression": "Linear, regularised model of the log-odds of CKD. The interpretable baseline.",
    "decision_tree": "One tree of threshold rules. Easy to trace, but sensitive to small data changes.",
    "random_forest": "Average of many decorrelated trees, which lowers the variance of a single tree.",
    "svm": "RBF-kernel margin classifier. Probabilities come from cross-validated sigmoid calibration.",
    "xgboost": "Regularised gradient-boosted trees. The primary model of the seminar report.",
    "gradient_boosting": "Sequential trees that each correct the previous errors (scikit-learn version).",
    "naive_bayes": "Gaussian model that treats attributes as independent within each class.",
    "neural_network": "Small multi-layer perceptron, the deep-learning entry in the presentation.",
}


def _estimator(name: str, seed: int, p: dict):
    if name == "logistic_regression":
        return LogisticRegression(max_iter=5000, random_state=seed, **p)
    if name == "decision_tree":
        return DecisionTreeClassifier(random_state=seed, **p)
    if name == "random_forest":
        return RandomForestClassifier(random_state=seed, n_jobs=1, **p)
    if name == "svm":
        return CalibratedClassifierCV(SVC(random_state=seed, **p), ensemble=False, cv=5)
    if name == "xgboost":
        return XGBClassifier(random_state=seed, n_jobs=1, eval_metric="logloss", tree_method="hist", **p)
    if name == "gradient_boosting":
        return GradientBoostingClassifier(random_state=seed, **p)
    if name == "naive_bayes":
        return GaussianNB(**p)
    if name == "neural_network":
        return MLPClassifier(random_state=seed, max_iter=3000, **p)
    raise ValueError(f"Unknown model: {name}")


def build(name: str, params: dict | None = None, seed: int = 42, oversample: bool = False) -> Pipeline:
    steps = [("impute", ClinicalImputer()), ("sampler", RandomOverSampler(random_state=seed) if oversample else "passthrough")]
    if name in SCALED:
        steps.append(("scale", StandardScaler()))
    steps.append(("model", _estimator(name, seed, params or {})))
    return Pipeline(steps)


def describe(name: str, oversample: bool) -> dict:
    return {
        "imputation": "median (numeric), mode (ordinal and binary)",
        "encoding": "binary attributes to 0/1, sg/al/su kept as ordered numbers",
        "scaling": "StandardScaler" if name in SCALED else "none (scale-invariant or generative model)",
        "resampling": "random oversampling inside training folds" if oversample else "none",
        "split": "stratified 80:20, seed 42",
    }


FIXED = {"random_forest": {"n_estimators": 200}, "xgboost": {"subsample": 0.8, "colsample_bytree": 0.8},
         "gradient_boosting": {"subsample": 0.8}}
GRIDS = {
    "logistic_regression": {"C": [0.01, 0.1, 1.0, 10.0]},
    "decision_tree": {"max_depth": [2, 3, 5, 8], "min_samples_leaf": [1, 3, 5, 10]},
    "random_forest": {"max_features": ["sqrt", 0.5], "min_samples_leaf": [1, 3], "max_depth": [None, 6]},
    "svm": {"C": [0.3, 1.0, 3.0, 10.0], "gamma": ["scale", 0.01, 0.05]},
    "xgboost": {"n_estimators": [100, 200], "learning_rate": [0.05, 0.1], "max_depth": [3, 6]},
    "gradient_boosting": {"n_estimators": [100, 200], "learning_rate": [0.05, 0.1], "max_depth": [2, 3]},
    "naive_bayes": {"var_smoothing": [1e-9, 1e-6, 1e-3, 1e-2]},
    "neural_network": {"hidden_layer_sizes": [(16,), (32, 16)], "alpha": [0.01, 0.1, 1.0]},
}

# Exact configurations printed in section 3.5 of the seminar report, with the results it claims in Table 3.2.
REPORT_CONFIG = {
    "logistic_regression": {"C": 1.0, "solver": "lbfgs"},
    "decision_tree": {"max_depth": 5, "min_samples_split": 10},
    "random_forest": {"n_estimators": 100, "max_features": "sqrt"},
    "svm": {"C": 1.0, "gamma": "scale"},
    "xgboost": {"n_estimators": 100, "learning_rate": 0.1, "max_depth": 6, "subsample": 0.8, "colsample_bytree": 0.8},
}
REPORT_CLAIMS = {
    "logistic_regression": {"accuracy": 0.9125, "precision": 0.912, "recall": 0.920, "f1": 0.916, "roc_auc": 0.97},
    "decision_tree": {"accuracy": 0.95, "precision": 0.948, "recall": 0.960, "f1": 0.954, "roc_auc": 0.94},
    "random_forest": {"accuracy": 0.975, "precision": 0.973, "recall": 0.980, "f1": 0.976, "roc_auc": 0.99},
    "svm": {"accuracy": 0.9625, "precision": 0.961, "recall": 0.968, "f1": 0.964, "roc_auc": 0.98},
    "xgboost": {"accuracy": 0.9875, "precision": 0.987, "recall": 0.992, "f1": 0.989, "roc_auc": 0.99},
}

# Hyperparameters a user may change in the Experiment Tracker: (type, min, max, default)
LAB_PARAMS = {
    "logistic_regression": {"C": ("float", 0.001, 100, 1.0)},
    "decision_tree": {"max_depth": ("int", 1, 20, 5), "min_samples_leaf": ("int", 1, 50, 3)},
    "random_forest": {"n_estimators": ("int", 10, 400, 100), "max_depth": ("int", 1, 20, 6), "min_samples_leaf": ("int", 1, 50, 1)},
    "svm": {"C": ("float", 0.01, 100, 1.0), "gamma": ("float", 0.0001, 5, 0.04)},
    "xgboost": {"n_estimators": ("int", 10, 400, 100), "learning_rate": ("float", 0.01, 1, 0.1), "max_depth": ("int", 1, 10, 3)},
    "gradient_boosting": {"n_estimators": ("int", 10, 400, 100), "learning_rate": ("float", 0.01, 1, 0.1), "max_depth": ("int", 1, 10, 3)},
    "naive_bayes": {"var_smoothing": ("float", 1e-12, 1, 1e-9)},
    "neural_network": {"alpha": ("float", 0.0001, 10, 0.1)},
}
