# Limitations and differences from the seminar documents

## Limitations
- 400 records from one hospital in Tamil Nadu, India. No external validation.
- Values are missing far more often in CKD records. A model that sees only which values are missing reaches an AUC of 0.86, so high accuracy partly reflects how records were collected.
- Labels are binary. The system cannot stage CKD or predict its progression, and many CKD records show advanced disease.
- Sex, ethnicity and eGFR are not in the dataset. Fairness can be examined by age only.
- With 80 test records, one record is worth 1.25 points of accuracy. The test set cannot rank the best models.
- SHAP and LIME agree least for the selected SVM (61 of 100) and most for XGBoost (88).

## Not implemented
- **Public deployment:** the project runs locally. See [Architecture](ARCHITECTURE.md#deployment).
- **Fairness by sex or ethnicity:** the dataset does not record them.
- **Validation on real shifted data:** no second dataset was available; drift is simulated and marked as such.
- **User accounts:** there is no login.

## Seminar claims that do not hold
Check these before the viva.

| Seminar document | What the data shows |
|---|---|
| XGBoost recall 0.992, SVM recall 0.968 | Impossible with 50 CKD test records: recall can only move in steps of 0.02 |
| Random Forest accuracy 99.20% (slides) | Impossible with 80 test records: accuracy moves in steps of 1.25 points |
| Logistic Regression accuracy 91.25% | 98.75% when the report's own settings are retrained on this split |
| Serum creatinine correlation 0.68 | 0.30 |
| White cells, red cells and potassium more than 40% missing | 26.5%, 32.8% and 22.0%. Red blood cells (`rbc`) is highest at 38.0% |
| Slide references 1 to 3 | They are about fraud detection, not kidney disease |
| Report acknowledgement | Still contains the placeholder "[Guide Name]" |
| Almansour et al. (2019) citation | Correct source: Computers in Biology and Medicine 109, 101-111 ([PubMed](https://pubmed.ncbi.nlm.nih.gov/31054385)) |

The report's train/test split seed is unknown, so exact agreement with its numbers is not expected.
