"""RenalAI REST API. Interactive documentation: /docs"""
from __future__ import annotations

import csv
import io
import json
import logging
from contextlib import asynccontextmanager
from enum import Enum
from typing import Annotated, Literal

from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, Response
from pydantic import BaseModel, ConfigDict, Field, create_model, field_validator
from sqlalchemy import func, select

from . import service
from .config import settings
from .data import DATASET_VERSION, SchemaError, dataset_hash, parse_csv, profile, to_csv
from .db import Experiment, Report, Session, init_db
from .ml import train
from .ml.pipeline import ALL_MODELS, CORE, LAB_PARAMS, LABELS, SUMMARIES, build, describe
from .references import LIMITATIONS, REFERENCES
from .schema import ATTRIBUTES, FEATURES, SECTIONS
from .service import store

log = logging.getLogger("renalai")
ModelName = Enum("ModelName", {m: m for m in ALL_MODELS}, type=str)
FeatureName = Enum("FeatureName", {f: f for f in FEATURES}, type=str)
Finite = Annotated[float, Field(allow_inf_nan=False)]

# One nullable number per attribute; unknown keys are rejected so a misspelt field can never be ignored silently.
PatientFeatures = create_model("PatientFeatures", __config__=ConfigDict(extra="forbid"),
                               **{a["key"]: (Finite | None, Field(default=None, description=f"{a['label']} ({a['unit'] or a['kind']})")) for a in ATTRIBUTES})


class PredictIn(BaseModel):
    features: PatientFeatures
    model: ModelName | None = None


class WhatIfIn(BaseModel):
    original: PatientFeatures
    modified: PatientFeatures
    model: ModelName | None = None


class ConsistencyIn(PredictIn):
    noise: float = Field(0.1, ge=0, le=1, description="Noise in training standard deviations, numeric attributes only")
    repeats: int = Field(6, ge=2, le=12)


class DriftIn(BaseModel):
    features: list[FeatureName] = Field(min_length=1, max_length=24)
    kind: Literal["shift", "noise", "missing"] = "shift"
    magnitude: float = Field(1.0, ge=-3, le=3)
    model: ModelName | None = None


class ExperimentIn(BaseModel):
    model: ModelName
    seed: int = Field(42, ge=0, le=2**31 - 1)
    params: dict[str, float] = {}
    oversample: bool = False
    notes: str = Field("", max_length=1000)


class NotesIn(BaseModel):
    notes: str = Field(max_length=1000)

    @field_validator("notes")
    @classmethod
    def strip(cls, v: str) -> str:
        return v.strip()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="RenalAI API", version="1.0.0", lifespan=lifespan,
              description="Explainable CKD prediction and research platform. Academic research prototype, not a medical device.")
app.add_middleware(GZipMiddleware, minimum_size=2000)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET", "POST", "PATCH"], allow_headers=["Content-Type"])


@app.middleware("http")
async def headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(service.NotTrained)
async def not_trained(_: Request, exc: service.NotTrained):
    return JSONResponse({"detail": str(exc)}, status_code=503)


@app.exception_handler(SchemaError)
async def bad_schema(_: Request, exc: SchemaError):
    return JSONResponse({"detail": "The file does not match the dataset schema.", "problems": exc.problems}, status_code=422)


def _model(m: ModelName | None) -> str:
    return m.value if m else store().results["selected"]


def _features(p: BaseModel) -> dict:
    f = p.model_dump()
    errors = service.check_ranges(f)
    if errors:
        raise HTTPException(422, {"message": "Some values are outside the accepted range.", "errors": errors})
    if all(v is None for v in f.values()):
        raise HTTPException(422, {"message": "Enter at least one clinical value.", "errors": []})
    return f


# ---------------------------------------------------------------- general
@app.get("/api/health", tags=["general"])
def health():
    s = store()
    return {"status": "ok", "trained_at": s.results["trained_at"], "models": len(s.pipes)}


@app.get("/api/schema", tags=["general"], summary="Data dictionary, model list and demo records")
def schema():
    s = store()
    return {"sections": SECTIONS, "attributes": ATTRIBUTES, "ranges": s.shared["ranges"], "examples": service.examples(), "selected": s.results["selected"],
            "models": [{"key": m, "label": LABELS[m], "core": m in CORE, "summary": SUMMARIES[m]} for m in ALL_MODELS], "references": REFERENCES, "limitations": LIMITATIONS,
            "lab_params": {m: [{"name": k, "type": t, "min": lo, "max": hi, "default": d} for k, (t, lo, hi, d) in p.items()] for m, p in LAB_PARAMS.items()}}


@app.get("/api/overview", tags=["general"], summary="Dashboard summary")
def overview():
    s = store()
    r, sel = s.results, s.results["selected"]
    with Session() as db:
        count = db.scalar(select(func.count()).select_from(Experiment))
        recent = [e.as_dict() for e in db.scalars(select(Experiment).order_by(Experiment.created.desc()).limit(6))]
    x = service.xai_payload(sel)
    return {"records": s.dataset_profile["rows"], "features": len(FEATURES), "class_counts": s.dataset_profile["class_counts"], "trained_models": len(s.pipes),
            "experiments": count, "recent": recent, "selected": sel, "selected_label": LABELS[sel], "trained_at": r["trained_at"], "test_n": r["dataset"]["test"],
            "selected_metrics": r["models"][sel]["test"], "selected_cv": r["models"][sel]["cv"], "importance": x["importance"][:8], "findings": service.findings(),
            "models": [{"key": m, "label": v["label"], "core": v["core"], "test": v["test"], "cv": v["cv"]} for m, v in r["models"].items()]}


# ---------------------------------------------------------------- dataset
@app.get("/api/dataset", tags=["dataset"])
def dataset():
    s = store()
    return {"name": "UCI Chronic Kidney Disease", "version": DATASET_VERSION, "hash": s.results["dataset"]["hash"], "source": "https://archive.ics.uci.edu/dataset/336/chronic+kidney+disease",
            "profile": s.dataset_profile, "preview": _preview(s.x, s.y), "shortcut": s.results["shortcut"]}


def _preview(x, y, limit=100) -> dict:
    rows = list(csv.reader(io.StringIO(to_csv(x.head(limit), None if y is None else y.head(limit)))))
    return {"columns": rows[0], "rows": rows[1:]}


@app.get("/api/dataset/download", tags=["dataset"], summary="Cleaned dataset as CSV")
def dataset_download():
    s = store()
    return Response(to_csv(s.x, s.y), media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="renalai_ckd_clean.csv"'})


@app.post("/api/dataset/upload", tags=["dataset"], summary="Validate and profile a compatible CSV (held in memory only)")
def upload(file: Annotated[UploadFile, File()]):
    if not (file.filename or "").lower().endswith(".csv"):
        raise SchemaError(["Only .csv files are accepted"])
    x, y = parse_csv(file.file.read(settings.max_upload_bytes + 1))
    both = y is not None and y.nunique() == 2
    return {"name": (file.filename or "upload.csv")[:80], "version": "Uploaded file", "hash": dataset_hash(x, y), "source": None, "profile": profile(x, y),
            "preview": _preview(x, y), "shortcut": None, "evaluation": service.evaluate_upload(x, y) if both else None}


# ---------------------------------------------------------------- models and analyses
@app.get("/api/models", tags=["models"], summary="Full evaluation results of the latest benchmark run")
def models():
    r = store().results
    return {**r, "summaries": SUMMARIES}


@app.get("/api/xai/{model}", tags=["explainability"], summary="SHAP and LIME results on the held-out records")
def xai(model: ModelName):
    return service.xai_payload(model.value)


@app.get("/api/consistency", tags=["research"], summary="Consistency scores on 20 held-out records, per model")
def consistency_cohort():
    s = store()
    return [{"model": m, "label": LABELS[m], "n": v["consistency_n"], **v["consistency"]} for m, v in s.xai["models"].items()]


# ---------------------------------------------------------------- inference
@app.post("/api/predict", tags=["prediction"])
def predict(body: PredictIn):
    return service.predict(_features(body.features), _model(body.model))


@app.post("/api/whatif", tags=["research"])
def whatif(body: WhatIfIn):
    return service.what_if(_features(body.original), _features(body.modified), _model(body.model))


@app.post("/api/consistency", tags=["research"], summary="SHAP and LIME consistency for one record")
def consistency(body: ConsistencyIn):
    return service.consistency(_features(body.features), _model(body.model), body.noise, body.repeats)


@app.post("/api/drift", tags=["research"], summary="Simulated distribution shift on the held-out records")
def drift(body: DriftIn):
    return service.drift(list(dict.fromkeys(f.value for f in body.features)), body.kind, body.magnitude, _model(body.model))


# ---------------------------------------------------------------- experiments
@app.get("/api/experiments", tags=["experiments"])
def experiments():
    with Session() as db:
        return [e.as_dict() for e in db.scalars(select(Experiment).order_by(Experiment.created.desc()))]


@app.post("/api/experiments", tags=["experiments"], status_code=201, summary="Run a new cross-validated experiment")
def run_experiment(body: ExperimentIn):
    name, spec, params = body.model.value, LAB_PARAMS[body.model.value], {}
    for k, v in body.params.items():
        if k not in spec:
            raise HTTPException(422, f"Unknown hyperparameter for {LABELS[name]}: {k}")
        kind, lo, hi, _ = spec[k]
        if not lo <= v <= hi or (kind == "int" and v != int(v)):
            raise HTTPException(422, f"{k} must be {'a whole number ' if kind == 'int' else ''}between {lo} and {hi}")
        params[k] = int(v) if kind == "int" else v
    s = store()
    # The test partition is deliberately not scored here: repeated looks at it would turn it into training data.
    cv = train.cross_validated(build(name, params, body.seed, body.oversample), s.shared["xtr"], s.shared["ytr"], body.seed, repeats=1)
    e = Experiment(kind="lab", model=name, dataset_version=DATASET_VERSION, dataset_hash=s.results["dataset"]["hash"], preprocessing=describe(name, body.oversample),
                   seed=body.seed, params=params, metrics={k: v["mean"] for k, v in cv.items()}, evaluation="5-fold CV on 320 training records", notes=body.notes.strip())
    with Session() as db:
        db.add(e)
        db.commit()
        return e.as_dict()


@app.patch("/api/experiments/{experiment_id}", tags=["experiments"])
def edit_notes(experiment_id: str, body: NotesIn):
    with Session() as db:
        e = db.get(Experiment, experiment_id)
        if not e:
            raise HTTPException(404, "Experiment not found")
        e.notes = body.notes
        db.commit()
        return e.as_dict()


def _safe_cell(v):
    """Stop spreadsheet programs from running user notes as formulas."""
    return "'" + v if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r") else v


@app.get("/api/experiments/export", tags=["experiments"])
def export(format: Literal["csv", "json"] = Query("csv")):
    rows = experiments()
    head = {"Content-Disposition": f'attachment; filename="renalai_experiments.{format}"'}
    if format == "json":
        return Response(json.dumps(rows, indent=2), media_type="application/json", headers=head)
    metrics = sorted({k for r in rows for k in r["metrics"]})
    base = ["id", "created", "kind", "model", "evaluation", "dataset_version", "dataset_hash", "seed"]
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(base + ["params", "preprocessing"] + metrics + ["notes"])
    for r in rows:
        w.writerow([r[k] for k in base] + [json.dumps(r["params"]), json.dumps(r["preprocessing"])] + [r["metrics"].get(k) for k in metrics] + [_safe_cell(r["notes"])])
    return Response(buf.getvalue(), media_type="text/csv", headers=head)


# ---------------------------------------------------------------- reports
@app.get("/api/reports", tags=["reports"])
def reports():
    with Session() as db:
        rows = db.scalars(select(Report).order_by(Report.created.desc()))
        return [r.as_dict() for r in rows if (settings.artifacts_dir / "reports" / r.filename).exists()]


@app.post("/api/reports", tags=["reports"], status_code=201, summary="Generate the PDF research report from current results")
def create_report():
    from .report import generate
    return generate()


@app.get("/api/reports/{report_id}/download", tags=["reports"])
def download_report(report_id: str):
    with Session() as db:
        r = db.get(Report, report_id)
    path = settings.artifacts_dir / "reports" / r.filename if r else None
    if not path or not path.exists():
        raise HTTPException(404, "Report not found")
    return FileResponse(path, media_type="application/pdf", filename=r.filename)


# ---------------------------------------------------------------- built frontend (single-server mode)
@app.get("/{path:path}", include_in_schema=False)
def frontend(path: str):
    if path.startswith("api"):
        raise HTTPException(404, "Not found")
    root = settings.frontend_dist.resolve()
    index = root / "index.html"
    if not index.exists():
        return PlainTextResponse("RenalAI API is running. Build the frontend (npm run build) or open http://localhost:5173 in development. API docs: /docs")
    target = (root / path).resolve()
    return FileResponse(target if path and target.is_relative_to(root) and target.is_file() else index)
