"""Dataset loading, schema validation and profiling. Cleaning here is rule-based only: nothing is *fitted*, so it cannot leak."""
from __future__ import annotations

import hashlib
import io

import numpy as np
import pandas as pd

from .config import settings
from .schema import ALIASES, ATTRIBUTES, BINARY, BY_KEY, FEATURES, NUMERIC, ORDINAL, TARGET, TARGET_MAP, label_of

DATASET_VERSION = "UCI-336 (Rubini et al., 2015)"
MISSING_TOKENS = {"", "?", "nan", "na", "n/a", "null", "none"}
BINARY_TOKENS = {f: {o["token"]: float(o["value"]) for o in BY_KEY[f]["options"]} for f in BINARY}


class SchemaError(ValueError):
    """Raised when a table does not follow the 24-attribute schema."""

    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems


def read_arff(path) -> pd.DataFrame:
    """Read the original UCI ARFF, repairing its known faults (stray tabs, trailing commas, one doubled comma)."""
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    names = [ln.split("'")[1] for ln in lines if ln.lower().startswith("@attribute")]
    start = next(i for i, ln in enumerate(lines) if ln.strip().lower() == "@data") + 1
    rows = []
    for ln in lines[start:]:
        if not ln.strip():
            continue
        cells = [c.strip() for c in ln.split(",")]
        while len(cells) > len(names) and "" in cells:
            cells.remove("")
        if len(cells) != len(names):
            raise SchemaError([f"Malformed ARFF row: {ln[:80]}"])
        rows.append(cells)
    return pd.DataFrame(rows, columns=names)


def clean(raw: pd.DataFrame) -> tuple[pd.DataFrame, pd.Series | None]:
    """Turn a table of raw tokens into numeric features (missing stays NaN) plus an optional 0/1 target."""
    df = raw.copy()
    df.columns = [str(c).strip().strip("'\"").lower() for c in df.columns]
    df = df.rename(columns=ALIASES)
    problems = []
    dupes = sorted({c for c in df.columns if list(df.columns).count(c) > 1})
    if dupes:
        raise SchemaError([f"Repeated columns: {', '.join(dupes)}"])
    absent = [f for f in FEATURES if f not in df.columns]
    if absent:
        raise SchemaError([f"Missing required columns: {', '.join(absent)}"])

    def tokens(col):
        s = df[col].astype("string").str.strip().str.strip("'\"").str.lower()
        return s.mask(s.isna() | s.isin(MISSING_TOKENS))

    out = pd.DataFrame(index=df.index)
    for f in FEATURES:
        s = tokens(f)
        if f in BINARY:
            numeric = pd.to_numeric(s, errors="coerce")
            v = s.map(BINARY_TOKENS[f]).astype("float64")
            v = v.where(v.notna(), numeric.where(numeric.isin([0, 1])).astype("float64"))
        else:
            v = pd.to_numeric(s, errors="coerce").astype("float64")
        bad = s.notna() & v.isna()
        if bad.any():
            sample = ", ".join(repr(x) for x in s[bad].unique()[:3])
            problems.append(f"{f}: {int(bad.sum())} unreadable value(s), e.g. {sample}")
        a = BY_KEY[f]
        outside = v.notna() & ((v < a["min"]) | (v > a["max"]))
        if f in ORDINAL:
            levels = [o["value"] for o in a["options"]]
            outside = v.notna() & ~v.apply(lambda x: any(abs(x - q) < 1e-6 for q in levels))
        if outside.any():
            problems.append(f"{f}: {int(outside.sum())} value(s) outside the accepted range {a['min']} to {a['max']}")
        out[f] = v
    y = None
    if TARGET in df.columns:
        t = tokens(TARGET).str.replace(" ", "", regex=False)
        y = t.map(TARGET_MAP)
        if y.isna().any():
            problems.append(f"class: {int(y.isna().sum())} value(s) are not 'ckd' or 'notckd'")
    if problems:
        raise SchemaError(problems)
    return out.reset_index(drop=True), None if y is None else y.astype(int).reset_index(drop=True)


def parse_csv(content: bytes) -> tuple[pd.DataFrame, pd.Series | None]:
    """Validate an uploaded CSV. The upload is only ever held in memory."""
    if len(content) > settings.max_upload_bytes:
        raise SchemaError([f"File is larger than {settings.max_upload_bytes // 1000:,} kB"])
    if b"\x00" in content:
        raise SchemaError(["File is not plain text CSV"])
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise SchemaError(["File must be UTF-8 encoded text"]) from None
    try:
        raw = pd.read_csv(io.StringIO(text), dtype="string", keep_default_na=False, nrows=settings.max_upload_rows + 1,
                          skipinitialspace=True, index_col=False)
    except (pd.errors.ParserError, pd.errors.EmptyDataError) as exc:
        raise SchemaError([f"CSV could not be parsed: {exc}"]) from None
    if raw.empty:
        raise SchemaError(["The file has no data rows"])
    if len(raw) > settings.max_upload_rows:
        raise SchemaError([f"More than {settings.max_upload_rows:,} rows"])
    return clean(raw)


def load_dataset() -> tuple[pd.DataFrame, pd.Series]:
    x, y = clean(read_arff(settings.data_dir / "raw" / "chronic_kidney_disease.arff"))
    return x, y


def to_csv(x: pd.DataFrame, y: pd.Series | None = None) -> str:
    """Cleaned data in the original vocabulary, so the file can be re-uploaded."""
    out = x.astype(object).where(x.notna(), None)
    for f in BINARY:
        names = {float(o["value"]): o["token"] for o in BY_KEY[f]["options"]}
        out[f] = x[f].map(names)
    if y is not None:
        out[TARGET] = y.map({v: k for k, v in TARGET_MAP.items()})
    return out.to_csv(index=False, lineterminator="\n")


def dataset_hash(x: pd.DataFrame, y: pd.Series | None = None) -> str:
    return hashlib.sha256(to_csv(x, y).encode()).hexdigest()


def _histogram(s: pd.Series, y: pd.Series | None, attr: dict) -> list[dict]:
    v = s.dropna()
    if attr["options"]:
        groups = [(o["label"], np.isclose(s, o["value"])) for o in attr["options"]]
    elif v.empty or v.nunique() == 1:
        groups = [(f"{v.iloc[0]:g}" if len(v) else "n/a", s.notna().to_numpy())]
    else:
        # Clip the binning range at the 1st/99th percentile so single extremes do not flatten the chart;
        # the outer bins still count every value beyond them.
        lo, hi = np.percentile(v, [1, 99])
        if lo == hi:
            lo, hi = v.min(), v.max()
        edges = np.linspace(lo, hi, 13)
        idx = np.clip(np.digitize(s, edges) - 1, 0, 11)
        d = 0 if hi - lo > 40 else 1 if hi - lo > 4 else 2
        groups = [(f"{edges[i]:,.{d}f}", (idx == i) & s.notna().to_numpy()) for i in range(12)]
    rows = []
    for label, mask in groups:
        row = {"bin": label, "count": int(mask.sum())}
        if y is not None:
            row["ckd"] = int((mask & (y == 1).to_numpy()).sum())
            row["notckd"] = int((mask & (y == 0).to_numpy()).sum())
        rows.append(row)
    return rows


def profile(x: pd.DataFrame, y: pd.Series | None) -> dict:
    """Everything the Dataset Explorer shows, computed from the given table."""
    n = len(x)
    full = x if y is None else x.assign(**{TARGET: y})
    features = []
    for a in ATTRIBUTES:
        s = x[a["key"]]
        v = s.dropna()
        item = {"key": a["key"], "label": a["label"], "kind": a["kind"], "unit": a["unit"], "missing": int(s.isna().sum()),
                "missing_pct": 100 * float(s.isna().mean()), "unique": int(v.nunique()), "histogram": _histogram(s, y, a)}
        if y is not None:
            item["missing_ckd_pct"] = 100 * float(s[y == 1].isna().mean()) if (y == 1).any() else None
            item["missing_notckd_pct"] = 100 * float(s[y == 0].isna().mean()) if (y == 0).any() else None
        if a["kind"] == "numeric" and len(v):
            q1, med, q3 = np.percentile(v, [25, 50, 75])
            lo, hi = q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1)
            inside = v[(v >= lo) & (v <= hi)]
            out = v[(v < lo) | (v > hi)]
            item["stats"] = {"mean": float(v.mean()), "std": float(v.std()), "min": float(v.min()), "q1": float(q1),
                             "median": float(med), "q3": float(q3), "max": float(v.max()), "whisker_low": float(inside.min()),
                             "whisker_high": float(inside.max()), "outlier_count": len(out),
                             "outliers": sorted({float(o) for o in out})[:60]}
        features.append(item)
    usable = [c for c in full.columns if full[c].nunique() > 1]
    corr = full[usable].corr(min_periods=10)
    missing_cells = int(x.isna().sum().sum())
    dup = int(full.duplicated().sum())
    complete = int((~x.isna().any(axis=1)).sum())
    return {
        "rows": n, "feature_count": len(FEATURES), "columns": len(FEATURES) + (y is not None), "has_target": y is not None,
        "class_counts": None if y is None else {"ckd": int((y == 1).sum()), "notckd": int((y == 0).sum())},
        "types": {"numeric": len(NUMERIC), "ordinal": len(ORDINAL), "binary": len(BINARY)},
        "missing_cells": missing_cells, "missing_pct": 100 * missing_cells / (n * len(FEATURES)), "complete_rows": complete,
        "duplicate_rows": dup, "features": features,
        "correlation": {"keys": usable, "matrix": corr.round(3).to_numpy().tolist()},
        "quality": _quality(n, dup, complete, features, y),
    }


def _quality(n, dup, complete, features, y) -> list[dict]:
    worst = max(features, key=lambda f: f["missing_pct"])
    out = sum(f["stats"]["outlier_count"] for f in features if "stats" in f)
    notes = [
        {"level": "good" if dup == 0 else "warning", "title": "Duplicates", "text": f"{dup} exact duplicate rows."},
        {"level": "good" if worst["missing_pct"] < 5 else "warning", "title": "Completeness",
         "text": f"{complete} of {n} rows are complete. {worst['label']} is missing most often ({worst['missing_pct']:.1f}%)."},
        {"level": "info", "title": "Outliers", "text": f"{out} values fall outside 1.5 x IQR. They are kept, because extreme values can be genuine in kidney disease."},
    ]
    if y is not None and 0 < y.sum() < n:
        gap = max(features, key=lambda f: abs((f["missing_ckd_pct"] or 0) - (f["missing_notckd_pct"] or 0)))
        diff = abs(gap["missing_ckd_pct"] - gap["missing_notckd_pct"])
        notes.append({"level": "good" if diff < 10 else "warning", "title": "Missingness by class",
                      "text": f"{gap['label']} is missing in {gap['missing_ckd_pct']:.0f}% of CKD rows but {gap['missing_notckd_pct']:.0f}% of not-CKD rows. "
                              "Missingness that depends on the class can act as a hidden shortcut for models."})
    return notes
