# Testing

## Automated tests
```powershell
cd backend
.venv\Scripts\python -m pytest
```

70 tests, all passing on 27 December 2026 (Windows 11, Python 3.12.10). They use a temporary database, so they do not change your experiments.

| File | Tests | Covers |
|---|---|---|
| `test_data.py` | 12 | ARFF repair, 24-attribute schema, missing values never becoming zero, CSV validation and limits |
| `test_ml.py` | 26 | Split isolation, imputation without leakage, stored metrics reproduced by stored models, selection rule, SHAP adding up, LIME reproducibility, drift and consistency formulas |
| `test_api.py` | 32 | Every endpoint, invalid input, uploads, experiments, exports, PDF generation, path traversal |

The frontend has no automated tests. `npm run build` checks its types.

## Manual checks in the browser
| Check | Result |
|---|---|
| All 12 pages and every tab open with real data, no script errors | Pass |
| Demo record, prediction, SHAP and LIME result page | Pass |
| Consistency, drift and what-if runs | Pass |
| Valid CSV accepted, invalid CSV rejected with the missing columns named | Pass |
| Experiment run saved; CSV and JSON export respond | Pass |
| PDF generated and downloaded; pages inspected | Pass |
| No sideways scrolling at 375 px on any page or tab | Pass |
| Light and dark mode, tablet width | Checked on selected pages |

Tested in the Chromium-based browser of the Claude app only. Firefox and Safari were not tested, nor was a screen reader.

## Viva demo
1. **CKD Prediction:** load the "Least certain record" and calculate. The model hesitates here, so the explanation is interesting.
2. **Research Innovation Lab, what-if:** change haemoglobin and compare.
3. **AI Model Laboratory, Report check:** show reported against measured results.
4. **Research Reports:** generate the PDF.
