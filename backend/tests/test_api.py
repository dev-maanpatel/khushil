import io
import json

import pytest

from app.schema import FEATURES


def test_health_and_docs(client):
    assert client.get("/api/health").json()["models"] == 8
    assert client.get("/docs").status_code == 200


@pytest.mark.parametrize("url", ["/api/overview", "/api/dataset", "/api/models", "/api/xai/svm", "/api/consistency", "/api/experiments", "/api/reports"])
def test_read_endpoints(client, url):
    r = client.get(url)
    assert r.status_code == 200 and "NaN" not in r.text


def test_prediction_on_real_records(client, demo):
    for name, expected in (("CKD record", "CKD"), ("Not-CKD record", "Not CKD")):
        r = client.post("/api/predict", json={"features": demo[name]["features"]}).json()
        assert r["predicted"] == expected and not r["missing"]
        assert r["shap"]["base"] + sum(i["contribution"] for i in r["shap"]["items"]) == pytest.approx(r["probability"], abs=1e-6)
        assert len(r["lime"]["items"]) == 24 and "not a medical diagnosis" in r["disclaimer"]


def test_missing_values_are_reported_and_not_treated_as_zero(client, demo):
    full = demo["Not-CKD record"]["features"]
    part = {k: v for k, v in full.items() if k != "hemo"}
    a = client.post("/api/predict", json={"features": part, "model": "logistic_regression"}).json()
    assert [m["key"] for m in a["missing"]] == ["hemo"] and a["missing"][0]["filled_with"] != "0 g/dL"
    # The accepted range excludes zero, so a missing haemoglobin cannot be sent as 0 by accident.
    assert client.post("/api/predict", json={"features": {**full, "hemo": 0}}).status_code == 422


@pytest.mark.parametrize("features", [{}, {"age": 500}, {"sg": 1.017}, {"rbc": 0.5}, {"height": 180}, {"age": "old"}])
def test_bad_input_is_rejected(client, features):
    assert client.post("/api/predict", json={"features": features}).status_code == 422


def test_unknown_model_is_rejected(client):
    assert client.post("/api/predict", json={"features": {"age": 40}, "model": "gpt"}).status_code == 422


def test_out_of_training_range_is_flagged(client, demo):
    r = client.post("/api/predict", json={"features": {**demo["CKD record"]["features"], "age": 110}}).json()
    assert [o["key"] for o in r["outside_training_range"]] == ["age"]


def test_what_if(client, demo):
    a = demo["Not-CKD record"]["features"]
    r = client.post("/api/whatif", json={"original": a, "modified": {**a, "hemo": 7, "al": 4}}).json()
    assert {c["key"] for c in r["changes"]} == {"hemo", "al"}
    assert r["modified"]["probability"] > r["original"]["probability"]


def test_consistency(client, demo):
    r = client.post("/api/consistency", json={"features": demo["CKD record"]["features"], "repeats": 2, "model": "xgboost"}).json()
    assert 0 <= r["score"] <= 100 and len(r["table"]) == 24
    parts = [r["overlap"], max(0, r["rank_correlation"]), r["sign_agreement"], r["stability"]]
    assert r["score"] == pytest.approx(100 * sum(parts) / 4)


@pytest.mark.parametrize("kind", ["shift", "noise", "missing"])
def test_drift(client, kind):
    r = client.post("/api/drift", json={"features": ["hemo", "htn"], "kind": kind, "magnitude": 2}).json()
    assert r["simulated"] and len(r["features"]) == 2 and r["n"] == 80
    assert sum(b["shifted"] for b in r["features"][0]["histogram"]) == 80


def test_zero_drift_changes_nothing(client):
    r = client.post("/api/drift", json={"features": ["hemo"], "magnitude": 0}).json()
    assert r["before"] == r["after"] and r["changed"] == 0 and r["features"][0]["psi"] == 0


def test_upload(client):
    csv = client.get("/api/dataset/download").content
    r = client.post("/api/dataset/upload", files={"file": ("ckd.csv", csv)}).json()
    assert r["profile"]["rows"] == 400 and r["evaluation"]["overlap"] == 400
    assert client.post("/api/dataset/upload", files={"file": ("ckd.exe", csv)}).status_code == 422
    bad = client.post("/api/dataset/upload", files={"file": ("x.csv", io.BytesIO(b"a,b\n1,2"))})
    assert bad.status_code == 422 and "Missing required columns" in bad.json()["problems"][0]


def test_experiment_lifecycle(client):
    body = {"model": "decision_tree", "seed": 7, "params": {"max_depth": 3}, "notes": "=1+1"}
    e = client.post("/api/experiments", json=body)
    assert e.status_code == 201
    e = e.json()
    assert e["params"] == {"max_depth": 3} and 0.5 < e["metrics"]["roc_auc"] <= 1 and "training" in e["evaluation"]
    assert client.post("/api/experiments", json=body).json()["metrics"] == e["metrics"]  # same seed, same result
    assert "'=1+1" in client.get("/api/experiments/export?format=csv").text
    assert client.patch(f"/api/experiments/{e['id']}", json={"notes": "ok"}).json()["notes"] == "ok"
    assert any(r["id"] == e["id"] and r["notes"] == "ok" for r in json.loads(client.get("/api/experiments/export?format=json").text))
    assert client.patch("/api/experiments/EXP-NOPE", json={"notes": ""}).status_code == 404


@pytest.mark.parametrize("params", [{"max_depth": 99}, {"max_depth": 2.5}, {"evil": 1}])
def test_experiment_validation(client, params):
    assert client.post("/api/experiments", json={"model": "decision_tree", "params": params}).status_code == 422


def test_report(client):
    from pypdf import PdfReader

    from app import report
    from app.service import store
    r = client.post("/api/reports")
    assert r.status_code == 201
    pdf = client.get(f"/api/reports/{r.json()['id']}/download")
    path = report.settings.artifacts_dir / "reports" / r.json()["filename"]
    path.unlink()  # remove only the file this test created
    assert pdf.content[:5] == b"%PDF-"
    text = "\n".join(p.extract_text() for p in PdfReader(io.BytesIO(pdf.content)).pages)
    sel = store().results["models"][store().results["selected"]]
    for expected in ("Dataset", "Methodology", "Explainability", "Limitations", "References", sel["label"], f"{sel['cv']['balanced_accuracy']['mean']:.3f}"):
        assert expected in text
    assert client.get("/api/reports/none/download").status_code == 404


def test_unknown_api_path_and_traversal(client):
    assert client.get("/api/nope").status_code == 404
    assert "seed: int" not in client.get("/..%2f..%2fbackend%2fapp%2fconfig.py").text


def test_every_attribute_is_documented(client):
    s = client.get("/api/schema").json()
    assert [a["key"] for a in s["attributes"]] == FEATURES
    assert all(a["description"] for a in s["attributes"])
