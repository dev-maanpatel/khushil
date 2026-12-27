# RenalAI

**Explainable AI-Powered Chronic Kidney Disease Prediction and Research Platform**
MCA research project, Parul University.

RenalAI trains eight classifiers on the UCI Chronic Kidney Disease dataset, explains their predictions with SHAP and LIME, and tests how far the results can be trusted.

> Academic research prototype. Not a medical diagnostic tool, not clinically validated.

## Run it

Double-click `start.bat`, then open http://localhost:8000. First install [Python 3.12](https://www.python.org/downloads/) and [Node.js 22+](https://nodejs.org/), then download the project:

```powershell
git clone https://github.com/dev-maanpatel/khushil.git
```

The first start installs the libraries and builds the website, which can take over 10 minutes. The trained models are included.

### Manual setup

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m app.ml.train        # optional: retrains everything, about 4 minutes
cd ..\frontend
npm install
npm run build
cd ..\backend
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

On macOS or Linux use `.venv/bin/python`. This has not been tested there.

**Development mode:** run the last command with `--reload`, and `npm run dev` in `frontend`, then open http://localhost:5173.

**Settings:** copy `backend/.env.example` to `backend/.env` to change the seed, CPU use or upload limit.

**API documentation:** http://localhost:8000/docs

## What is inside

| Page | What it does |
|---|---|
| Overview | Dataset, model and experiment summary |
| CKD Prediction | 24-attribute form, probability, SHAP and LIME for one record |
| Dataset Explorer | Quality checks, distributions, correlation, outliers, data dictionary, CSV upload |
| AI Model Laboratory | Eight models: metrics, curves, confusion matrices, check against the seminar report |
| Explainable AI | SHAP importance, beeswarm, dependence and waterfall; LIME |
| Reliability Analysis | Calibration, thresholds, subgroups, missing-data robustness |
| Research Innovation Lab | Explanation consistency, drift simulator, what-if simulator |
| Experiment Tracker | SQLite history, new cross-validated runs, comparison, CSV and JSON export |
| Research Reports | PDF report built from the stored results |

## Main results

Test set: 80 records, scored once. Cross-validation: 5 folds repeated 3 times on the other 320.

| Model | CV balanced accuracy | Test accuracy | Test recall | Test ROC-AUC |
|---|---|---|---|---|
| Logistic Regression | 0.994 ± 0.009 | 0.975 | 0.960 | 0.999 |
| Decision Tree | 0.969 ± 0.024 | 0.975 | 0.980 | 0.966 |
| Random Forest | 0.990 ± 0.013 | 1.000 | 1.000 | 1.000 |
| **Support Vector Machine (selected)** | 0.998 ± 0.005 | 1.000 | 1.000 | 1.000 |
| XGBoost | 0.983 ± 0.016 | 1.000 | 1.000 | 1.000 |

A perfect score here does not mean a perfect model. The 95% interval for the SVM's test accuracy starts at 0.954, and the dataset is unusually easy: haemoglobin alone reaches an AUC of 0.98, and the pattern of missing values alone reaches 0.86. Read [Limitations](docs/LIMITATIONS.md) before quoting any number.

## Documentation

- [Methodology](docs/METHODOLOGY.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Testing](docs/TESTING.md)
- [Limitations, and differences from the seminar documents](docs/LIMITATIONS.md)
