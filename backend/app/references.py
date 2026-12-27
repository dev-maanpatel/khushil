"""Bibliography used by the site and PDF. Taken from the seminar report's list, limited to works this project relies on."""
REFERENCES = [
    "Rubini, L., Soundarapandian, P. and Eswaran, P. (2015) Chronic Kidney Disease Data Set. UCI Machine Learning Repository. doi:10.24432/C5G020.",
    "Salekin, A. and Stankovic, J. (2016) Detection of Chronic Kidney Disease and Selecting Important Predictive Attributes. IEEE ICHI, pp. 262-270.",
    "Lundberg, S.M. and Lee, S.I. (2017) A Unified Approach to Interpreting Model Predictions. NeurIPS 30, pp. 4765-4774.",
    "Ribeiro, M.T., Singh, S. and Guestrin, C. (2016) Why Should I Trust You? Explaining the Predictions of Any Classifier. ACM SIGKDD, pp. 1135-1144.",
    "Breiman, L. (2001) Random Forests. Machine Learning 45(1), pp. 5-32.",
    "Chen, T. and Guestrin, C. (2016) XGBoost: A Scalable Tree Boosting System. ACM SIGKDD, pp. 785-794.",
    "Pedregosa, F. et al. (2011) Scikit-learn: Machine Learning in Python. JMLR 12, pp. 2825-2830.",
    "Almansour, N.A. et al. (2019) Neural Network and Support Vector Machine for the Prediction of Chronic Kidney Disease. Computers in Biology and Medicine 109, pp. 101-111.",
    "Topol, E.J. (2019) High-performance Medicine: The Convergence of Human and Artificial Intelligence. Nature Medicine 25(1), pp. 44-56.",
    "Tjoa, E. and Guan, C. (2020) A Survey on Explainable Artificial Intelligence (XAI): Toward Medical XAI. IEEE TNNLS 32(11), pp. 4793-4813.",
    "KDIGO (2012) Clinical Practice Guideline for the Evaluation and Management of Chronic Kidney Disease. Kidney International Supplements.",
]

LIMITATIONS = [
    "The dataset is small (400 records) and comes from one hospital in Tamil Nadu, India, collected over about two months.",
    "Missing values are far more common in CKD records than in the others. This pattern can act as a shortcut and inflate scores.",
    "Labels are binary. The system cannot stage CKD or predict its progression.",
    "Many CKD records show advanced disease, so results say little about early detection.",
    "No external dataset was available. Drift results are simulated.",
    "Sex, ethnicity and eGFR are absent, so fairness can be examined by age only and with small groups.",
    "The project has no clinical approval and must not be used for diagnosis or treatment decisions.",
]
