# Methodology

## Data
UCI Chronic Kidney Disease dataset (id 336): 400 records, 24 attributes, 250 CKD and 150 not CKD. The original ARFF file has stray tabs, spaces and extra commas. Fixed rules repair them, and `?` becomes a missing value. A SHA-256 hash of the cleaned table is stored with every experiment.

## Protocol
1. **Split.** Stratified 80:20 with seed 42: 320 training and 80 test records, 50 of them CKD.
2. **Preprocessing.** Median imputation for numeric values, mode for ordinal and binary ones. Binary attributes become 0/1; `sg`, `al` and `su` keep their order. Logistic regression, SVM and the neural network get standardised inputs.
3. **Class imbalance.** Random oversampling is an option in the search. SMOTE was not used, because interpolating yes/no attributes creates impossible patients.
4. **Tuning.** Grid search with stratified 5-fold cross-validation, minimising log loss.
5. **Validation.** The chosen settings are scored with 5-fold cross-validation repeated three times. These scores reuse the tuning data, so they are slightly optimistic.
6. **Selection.** Among the five core models, those within one standard error of the best balanced accuracy are eligible. The lowest log loss wins. Test results are not used.
7. **Test.** Each model is scored on the test set once.

Steps 2 and 3 are fitted inside each training fold, so nothing leaks from validation or test records.

**Intervals.** Wilson intervals for proportions, bootstrap for areas under curves.

## Explanations
Both methods explain the predicted probability of CKD. SHAP uses a permutation explainer with 50 background training records. LIME fits a local linear model on 2,000 samples. Contributions describe the model's behaviour, not medical causes.

## Innovation A: explanation consistency
Score = 100 × the mean of four parts, each from 0 to 1:

| Part | Definition |
|---|---|
| Top-five overlap | Shared attributes among the five largest contributions of each method, divided by five |
| Rank correlation | Spearman correlation of absolute contributions; negative values count as 0 |
| Sign agreement | Share of leading attributes with the same direction in both methods |
| Stability | Top-five overlap after adding small noise to numeric inputs (default 0.1 SD) |

The equal weights are a project choice. Two unrelated rankings would still share about 0.21 of their top five. Agreement does not prove that an explanation is clinically correct.

## Innovation B: drift simulator
Chosen attributes of the test records are shifted, made noisy or removed. Labels stay fixed. Indicators: population stability index (five quantile bins), Kolmogorov-Smirnov statistic and Wasserstein distance. Every result is marked as simulated and is not external validation.

## Reliability
- **Calibration, Brier score, thresholds:** out-of-fold predictions on the training partition.
- **Probability bands:** below 20%, 20 to 80%, above 80%. These are research cut-offs, not clinical risk categories.
- **Subgroups:** age, hypertension and diabetes, always with sample sizes.
- **Missing data:** 5, 10, 20 and 30% of test values hidden at random, 20 repeats.

## Reproduce
`python -m app.ml.train` in `backend` repeats the whole study with the same seed.
