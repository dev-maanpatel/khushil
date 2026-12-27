import numpy as np
import pytest

from app.data import SchemaError, load_dataset, parse_csv, profile, read_arff, to_csv
from app.config import settings
from app.schema import BINARY, FEATURES

KEYS = "age, bp, sg, al, su, rbc, pc, pcc, ba, bgr, bu, sc, sod, pot, hemo, pcv, wc, rc, htn, dm, cad, appet, pe, ane".split(", ")


def test_schema_has_the_24_attributes_in_order():
    assert FEATURES == KEYS


def test_dataset_matches_the_uci_description():
    x, y = load_dataset()
    assert x.shape == (400, 24)
    assert (int((y == 1).sum()), int((y == 0).sum())) == (250, 150)


def test_every_source_token_survives_cleaning():
    raw = read_arff(settings.data_dir / "raw" / "chronic_kidney_disease.arff").rename(columns={"wbcc": "wc", "rbcc": "rc"})
    x, _ = load_dataset()
    for f in FEATURES:
        assert x[f].isna().sum() == (raw[f] == "?").sum(), f


def test_missing_values_are_kept_not_zeroed():
    x, _ = load_dataset()
    assert x["rbc"].isna().sum() == 152
    assert x[BINARY].stack().dropna().isin([0, 1]).all()


def test_csv_round_trip():
    x, y = load_dataset()
    x2, y2 = parse_csv(to_csv(x, y).encode())
    assert x.equals(x2) and (y == y2).all()


@pytest.mark.parametrize("change, message", [
    (lambda t: t.replace("hemo", "hgb", 1), "Missing required columns: hemo"),
    (lambda t: t.replace("\n48.0,", "\nabc,", 1), "age: 1 unreadable"),
    (lambda t: t.replace("\n48.0,", "\n480,", 1), "outside the accepted range"),
    (lambda t: t.splitlines()[0], "no data rows"),
    (lambda t: "", "could not be parsed"),
])
def test_invalid_csv_is_rejected(change, message):
    x, y = load_dataset()
    with pytest.raises(SchemaError) as e:
        parse_csv(change(to_csv(x, y)).encode())
    assert message in str(e.value)


def test_limits_and_encoding():
    with pytest.raises(SchemaError, match="larger"):
        parse_csv(b"a" * (settings.max_upload_bytes + 1))
    with pytest.raises(SchemaError, match="UTF-8"):
        parse_csv(b"\xff\xfe\xfa,b\n1,2")
    with pytest.raises(SchemaError, match="plain text"):
        parse_csv(b"PK\x00\x01")


def test_profile_without_target_and_with_constant_columns():
    x, _ = load_dataset()
    p = profile(x.head(1), None)
    assert p["rows"] == 1 and p["class_counts"] is None
    p = profile(x, None)
    assert p["missing_cells"] == int(np.isnan(x.to_numpy()).sum())
