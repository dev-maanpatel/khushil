export const pct = (v: number | null | undefined, d = 1) => (v == null ? "n/a" : `${(100 * v).toFixed(d)}%`);
export const num = (v: number | null | undefined, d = 3) => (v == null ? "n/a" : v.toFixed(d));
export const signed = (v: number, d = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(100 * v).toFixed(d)}`;
export const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
export const params = (p: Record<string, unknown>) => Object.entries(p).map(([k, v]) => `${k} = ${Array.isArray(v) ? v.join(", ") : v === null ? "none" : v}`).join(" · ") || "defaults";
export const METRICS: Record<string, string> = {
  accuracy: "Accuracy", precision: "Precision", recall: "Recall", specificity: "Specificity", f1: "F1-score", balanced_accuracy: "Balanced accuracy", roc_auc: "ROC-AUC", pr_auc: "PR-AUC", brier: "Brier score", log_loss: "Log loss",
};
export const MODEL_COLOR: Record<string, string> = { logistic_regression: "var(--s1)", decision_tree: "var(--s2)", random_forest: "var(--s3)", svm: "var(--s4)", xgboost: "var(--s5)" };
export const MODEL_LABEL: Record<string, string> = {
  logistic_regression: "Logistic Regression", decision_tree: "Decision Tree", random_forest: "Random Forest", svm: "Support Vector Machine", xgboost: "XGBoost",
  gradient_boosting: "Gradient Boosting", naive_bayes: "Naive Bayes", neural_network: "Neural Network (MLP)",
};
