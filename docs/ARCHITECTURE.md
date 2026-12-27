# Architecture

```mermaid
flowchart TB
  subgraph Browser
    UI["React + TypeScript<br/>Tailwind, Recharts, Framer Motion"]
  end
  subgraph Server["FastAPI on port 8000"]
    API["main.py<br/>routes, validation, serves the website"]
    SVC["service.py<br/>predict, what-if, consistency, drift"]
    REP["report.py<br/>ReportLab PDF"]
  end
  subgraph ML["app/ml"]
    TRAIN["train.py<br/>tuning, validation, test"]
    PIPE["pipeline.py<br/>impute, resample, scale, model"]
    XAI["explain.py<br/>SHAP, LIME"]
    RES["research.py<br/>drift, robustness, subgroups"]
  end
  RAW[("UCI ARFF file")]
  ART[("artifacts/<br/>models, results.json, xai.json")]
  DB[("SQLite<br/>experiments, reports")]

  UI -->|"JSON /api"| API
  API --> SVC
  API --> REP
  SVC --> XAI
  SVC --> RES
  SVC --> PIPE
  RAW --> TRAIN
  TRAIN --> PIPE
  TRAIN --> XAI
  TRAIN --> RES
  TRAIN --> ART
  TRAIN --> DB
  ART --> SVC
  ART --> REP
  API --> DB
```

GitHub and VS Code (with a Mermaid extension) draw this diagram. The Methodology page of the website shows a version too.

## Design choices
- **One schema.** `app/schema.py` defines the 24 attributes. The form, API validation, data dictionary and training all use it.
- **Stored results.** Training writes every metric to `artifacts/`. The website and PDF read those files; no metric is typed into the interface.
- **One process.** FastAPI also serves the built website, so one command runs everything.

## Privacy and security
- Prediction inputs and uploaded files are processed in memory and not saved.
- Uploads are limited in size and must match the schema.
- The server listens on this computer only. There is no login.

## Deployment
The project runs locally and has not been put online. Any host that runs Python 3.12 can serve it: build the frontend, then run `uvicorn app.main:app --host 0.0.0.0 --port 8000` in `backend`. Before doing that, add HTTPS, a login and rate limits, because anyone with the address could run experiments and create reports.
