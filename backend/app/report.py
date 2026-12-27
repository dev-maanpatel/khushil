"""PDF research report. Every number and figure is read from the current training artifacts."""
from __future__ import annotations

import io
from datetime import datetime, timezone
from xml.sax.saxutils import escape

import numpy as np
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Image, KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from . import service
from .config import settings
from .db import Report, Session
from .ml import research
from .ml.pipeline import CORE, LABELS
from .references import LIMITATIONS, REFERENCES
from .schema import ATTRIBUTES, SECTIONS, label_of

NAVY, TEAL, INK, MUTED, RULE = "#0B192B", "#0F766E", "#182B42", "#5B6B80", "#D9E1EA"
SERIES = ["#0F9F93", "#6D5BD0", "#D9822B", "#2B7FD4", "#C2477F"]  # colour-blind validated order
COLOR = dict(zip(CORE, SERIES))
WIDTH = A4[0] - 40 * mm

H1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=15, leading=19, textColor=NAVY, spaceBefore=14, spaceAfter=6, keepWithNext=1)
H2 = ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=11, leading=14, textColor=TEAL, spaceBefore=9, spaceAfter=4, keepWithNext=1)
P = ParagraphStyle("p", fontName="Helvetica", fontSize=9.5, leading=13.5, textColor=INK, spaceAfter=6)
CAP = ParagraphStyle("cap", parent=P, fontSize=8, leading=10.5, textColor=MUTED, spaceAfter=10)
CELL = ParagraphStyle("cell", parent=P, fontSize=7.8, leading=9.8, spaceAfter=0)
HEAD = ParagraphStyle("head", parent=CELL, fontName="Helvetica-Bold", textColor=colors.white)


def para(t, s=P):
    return Paragraph(escape(t), s)


def num(v, d=3):
    return "n/a" if v is None else f"{v:.{d}f}"


def table(rows, widths=None):
    data = [[Paragraph(escape(str(c)), HEAD if i == 0 else CELL) for c in r] for i, r in enumerate(rows)]
    t = Table(data, colWidths=[w * WIDTH for w in widths] if widths else None, repeatRows=1, hAlign="LEFT")
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), NAVY), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 1), (-1, -1), 0.4, colors.HexColor(RULE)),
                           ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F5F8FC")]), ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5)] + ([("NOSPLIT", (0, 0), (-1, -1))] if len(rows) <= 12 else [])))
    return t


def figure(draw, height=68, cols=1, ratio=1.0):
    """Render a chart with `draw(axes)` and return it as a flowable."""
    w = WIDTH * ratio
    fig = Figure(figsize=(w / 72, height * mm / 72), dpi=170, layout="constrained")
    FigureCanvasAgg(fig)
    axes = np.atleast_1d(fig.subplots(1, cols))
    for ax in axes:
        ax.spines[["top", "right"]].set_visible(False)
        ax.spines[["left", "bottom"]].set_color("#B8C4D2")
        ax.tick_params(labelsize=7, colors=MUTED, length=2)
        ax.grid(color="#E8EDF3", linewidth=0.6)
        ax.set_axisbelow(True)
    draw(axes)
    for ax in axes:
        ax.xaxis.label.set(size=7.5, color=INK)
        ax.yaxis.label.set(size=7.5, color=INK)
        ax.title.set(size=8.5, color=INK)
    buf = io.BytesIO()
    fig.savefig(buf, format="png")
    buf.seek(0)
    return Image(buf, width=w, height=height * mm)


def _beeswarm(ax, x, top=10):
    keys = [i["key"] for i in x["importance"][:top]][::-1]
    rng = np.random.default_rng(0)
    for row, k in enumerate(keys):
        s, d = np.array(x["values"][k]), np.array(x["data"][k])
        rank = (d - d.min()) / (np.ptp(d) or 1)
        pts = ax.scatter(s, row + rng.uniform(-0.25, 0.25, len(s)), c=rank, cmap="cividis", s=7, linewidths=0)
    ax.axvline(0, color="#8FA0B3", lw=0.8)
    ax.set_yticks(range(len(keys)), [label_of(k) for k in keys])
    ax.set(xlabel="SHAP value (change in predicted CKD probability)", title="SHAP per record")
    bar = ax.figure.colorbar(pts, ax=ax, ticks=[0, 1], pad=0.01, aspect=30)
    bar.ax.set_yticklabels(["low", "high"], fontsize=6.5)
    bar.set_label("Attribute value", size=6.5)


def _footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(20 * mm, 11 * mm, "RenalAI research report. Academic prototype, not a medical diagnostic tool.")
    canvas.drawRightString(A4[0] - 20 * mm, 11 * mm, f"Page {doc.page}")
    canvas.restoreState()


def _cover(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, A4[1] - 92 * mm, A4[0], 92 * mm, stroke=0, fill=1)
    canvas.setFillColor("#14B8A6")
    canvas.rect(0, A4[1] - 93.2 * mm, A4[0], 1.2 * mm, stroke=0, fill=1)
    canvas.restoreState()
    _footer(canvas, doc)


def build_pdf() -> bytes:
    s = service.store()
    r, m = s.results, s.results["models"]
    sel, ds, prof = r["selected"], r["dataset"], s.dataset_profile
    chosen, x = m[sel], service.xai_payload(sel)
    names = [k for k in m if m[k]["core"]] + [k for k in m if not m[k]["core"]]
    white = lambda size, lead, bold=False, c="#FFFFFF": ParagraphStyle("w", fontName="Helvetica-Bold" if bold else "Helvetica", fontSize=size, leading=lead, textColor=c)
    f = []

    # Cover
    f += [Spacer(1, 6 * mm), Paragraph("RenalAI", white(30, 36, True)), Spacer(1, 3 * mm),
          Paragraph("Explainable AI-Powered Chronic Kidney Disease Prediction and Research Platform", white(14, 19)), Spacer(1, 5 * mm),
          Paragraph("Research report generated from actual experiments", white(9.5, 13, c="#9FD9D2")), Spacer(1, 38 * mm)]
    f += [para("MCA research project, Faculty of IT and Computer Science, Parul University."),
          table([["Item", "Value"], ["Report generated", datetime.now().strftime("%d %B %Y, %H:%M")], ["Models trained", r["trained_at"]], ["Dataset", ds["version"]],
                 ["Dataset SHA-256", ds["hash"]], ["Random seed", r["seed"]], ["Selected model", chosen["label"]]], [0.28, 0.72]), Spacer(1, 6 * mm), para("Summary", H2)]
    f += [Paragraph(f"<b>{escape(n['title'])}.</b> {escape(n['text'])}", P) for n in service.findings()]
    f.append(PageBreak())

    # 1 Dataset
    f += [para("1. Dataset", H1), para(f"The UCI Chronic Kidney Disease dataset contains {prof['rows']} records with {prof['feature_count']} clinical attributes and one target. "
          f"{prof['class_counts']['ckd']} records are labelled CKD and {prof['class_counts']['notckd']} not CKD. {prof['missing_pct']:.1f}% of all attribute values are missing, "
          f"{prof['complete_rows']} records are complete and {prof['duplicate_rows']} are exact duplicates.")]
    fs = {i["key"]: i for i in prof["features"]}
    f += [para("Attribute descriptions", H2), table([["Code", "Attribute", "Group", "Type / unit", "Missing", "In CKD", "In not CKD"]] +
          [[a["key"], a["label"], SECTIONS[a["section"]], a["unit"] or a["kind"], f"{fs[a['key']]['missing_pct']:.1f}%", f"{fs[a['key']]['missing_ckd_pct']:.0f}%",
            f"{fs[a['key']]['missing_notckd_pct']:.0f}%"] for a in ATTRIBUTES], [0.08, 0.24, 0.21, 0.17, 0.1, 0.09, 0.11]),
          para("Table 1. The 24 attributes, with the share of values missing overall and within each class.", CAP)]

    # 2 Method
    f += [para("2. Methodology", H1), para("Preprocessing", H2),
          para("Cleaning is rule-based: stray tabs, spaces and commas in the source file are repaired and '?' becomes a missing value. Missing numeric values are filled with the median and "
               "ordinal or binary values with the mode. Binary attributes become 0/1. Logistic regression, the SVM and the neural network receive standardised inputs. Imputation, scaling and "
               "optional random oversampling are fitted inside each training fold, so no information leaks from validation or test records."),
          para("Experimental setup", H2), para(f"The data is split once into {ds['train']} training and {ds['test']} test records, stratified by class (seed {r['seed']}). Hyperparameters are chosen by "
               "grid search with stratified 5-fold cross-validation, minimising log loss. The chosen settings are then assessed with 5-fold cross-validation repeated 3 times. "
               "These scores reuse the tuning data and are therefore slightly optimistic. The test records are scored once, after all choices are fixed."),
          para("Model selection", H2), para(r["selection_rule"] + f" Eligible models: {', '.join(LABELS[e] for e in r['eligible'])}. Selected: {chosen['label']}."),
          para("Algorithms", H2), table([["Model", "Chosen hyperparameters", "Resampling", "Settings tried", "Fit time"]] +
          [[m[k]["label"], ", ".join(f"{a}={b}" for a, b in m[k]["params"].items()), "oversampling" if m[k]["preprocessing"]["resampling"] != "none" else "none", m[k]["configurations"],
            f"{m[k]['fit_seconds'] * 1000:.0f} ms"] for k in names], [0.23, 0.42, 0.14, 0.11, 0.1]), para("Table 2. Final configuration of each model.", CAP)]

    # 3 Results
    keys = [("accuracy", "Acc."), ("precision", "Prec."), ("recall", "Recall"), ("specificity", "Spec."), ("f1", "F1"), ("balanced_accuracy", "Bal. acc."), ("roc_auc", "ROC"), ("pr_auc", "PR")]
    cvk = [("balanced_accuracy", "Balanced acc."), ("recall", "Recall"), ("roc_auc", "ROC-AUC"), ("log_loss", "Log loss"), ("brier", "Brier")]
    f += [para("3. Evaluation results", H1), para("Cross-validation on the training partition", H2),
          table([["Model"] + [b for _, b in cvk]] + [[m[k]["label"]] + [f"{m[k]['cv'][a]['mean']:.3f} ± {m[k]['cv'][a]['sd']:.3f}" for a, _ in cvk] for k in names], [0.25] + [0.15] * 5),
          para("Table 3. Mean and standard deviation over 15 folds. Used for model selection.", CAP),
          para(f"Held-out test partition ({ds['test']} records)", H2), table([["Model"] + [b for _, b in keys]] + [[m[k]["label"]] + [num(m[k]["test"][a]) for a, _ in keys] for k in names], [0.24] + [0.095] * 8),
          para(f"Table 4. One test record is worth {100 / ds['test']:.2f} percentage points of accuracy, so small differences are not meaningful. ROC and PR are areas under the curves.", CAP)]
    ci = chosen["test_ci"]
    f.append(para(f"For the selected model the 95% Wilson interval is {ci['accuracy'][0]:.3f} to {ci['accuracy'][1]:.3f} for accuracy, {ci['recall'][0]:.3f} to {ci['recall'][1]:.3f} for recall and "
                  f"{ci['specificity'][0]:.3f} to {ci['specificity'][1]:.3f} for specificity."))
    f += [table([["Confusion matrix (test)", "True CKD", "Missed CKD (FN)", "False alarm (FP)", "True not CKD"]] + [[m[k]["label"], m[k]["confusion"]["tp"], m[k]["confusion"]["fn"], m[k]["confusion"]["fp"],
          m[k]["confusion"]["tn"]] for k in names], [0.32, 0.17, 0.17, 0.17, 0.17]), para("Table 5. Confusion matrices at a 0.5 threshold.", CAP)]

    def roc(ax):
        for k in CORE:
            c = m[k]["oof_curves"]
            ax[0].plot([p["fpr"] for p in c["roc"]], [p["tpr"] for p in c["roc"]], color=COLOR[k], lw=1.6, label=LABELS[k])
            ax[1].plot([p["recall"] for p in c["pr"]], [p["precision"] for p in c["pr"]], color=COLOR[k], lw=1.6)
        ax[0].plot([0, 1], [0, 1], color="#B8C4D2", lw=0.8, ls="--")
        ax[0].set(xlabel="False positive rate", ylabel="True positive rate", title="ROC")
        ax[1].set(xlabel="Recall", ylabel="Precision", title="Precision-recall", ylim=(0.6, 1.02))
        ax[0].legend(fontsize=6.5, frameon=False, loc="lower right")
    f.append(KeepTogether([figure(roc, 70, 2), para("Figure 1. Curves of the five core models from out-of-fold predictions on the training partition.", CAP)]))
    f += [para("Comparison with the seminar report", H2), para("The five configurations printed in the seminar report were retrained on this pipeline and split. The report's own split seed is unknown, so exact agreement is not expected."),
          table([["Model", "Accuracy: report", "Accuracy: measured", "Recall: report", "Recall: measured", "ROC-AUC: report", "ROC-AUC: measured"]] +
          [[v["label"], num(v["claimed"]["accuracy"], 4), num(v["measured"]["accuracy"], 4), num(v["claimed"]["recall"]), num(v["measured"]["recall"]), num(v["claimed"]["roc_auc"], 2), num(v["measured"]["roc_auc"])]
           for v in r["replication"].values()], [0.25] + [0.125] * 6),
          para(f"Table 6. Reported and measured results. With {ds['test_ckd']} CKD records in the test set, recall can only take values k/{ds['test_ckd']}; reported values such as 0.968 and 0.992 cannot arise from this split.", CAP)]

    # 4 Explainability
    f += [para("4. Explainability", H1), para(f"SHAP and LIME both explain the predicted probability of CKD from the {chosen['label']} on imputed inputs. They describe how the model behaves. They do not show medical causes.")]

    def imp(ax):
        top = x["importance"][:10][::-1]
        ax[0].barh([i["label"] for i in top], [i["shap"] for i in top], color=SERIES[0], height=0.6)
        ax[0].set(xlabel="Mean |SHAP value|", title="Global importance")
        ax[0].grid(axis="y", visible=False)
        _beeswarm(ax[1], x)
        ax[1].set_yticklabels([])
        ax[1].grid(axis="y", visible=False)
    f.append(KeepTogether([figure(imp, 78, 2), para(f"Figure 2. SHAP results of the selected model on the {x['n']} held-out records. Both panels share the same attribute order.", CAP)]))

    def lime(ax):
        top = sorted(x["importance"], key=lambda i: -i["lime"])[:8][::-1]
        ax[0].barh([i["label"] for i in top], [i["lime"] for i in top], color=SERIES[1], height=0.6)
        ax[0].set(xlabel="Mean |LIME weight|")
        ax[0].grid(axis="y", visible=False)
    f.append(KeepTogether([figure(lime, 55, 1, 0.72), para(f"Figure 3. Mean absolute LIME weights over {x['consistency_n']} held-out records.", CAP)]))

    # 5 Reliability
    rel = chosen["reliability"]
    f += [para("5. Reliability", H1), para(f"Out-of-fold Brier score {rel['oof']['brier']:.4f} and expected calibration error {rel['oof']['ece']:.3f} for the selected model. "
          "Few records receive mid-range probabilities, so calibration in that region is uncertain.")]

    def cal(ax):
        ax[0].plot([0, 1], [0, 1], color="#B8C4D2", lw=0.8, ls="--")
        b = rel["oof"]["bins"]
        ax[0].plot([q["predicted"] for q in b], [q["observed"] for q in b], "o-", color=SERIES[0], lw=1.6, ms=4)
        for q in b:
            ax[0].annotate(f"n={q['n']}", (q["predicted"], q["observed"]), fontsize=6, color=MUTED, xytext=(4, -8), textcoords="offset points")
        ax[0].set(xlabel="Mean predicted probability", ylabel="Observed CKD share", title="Calibration", xlim=(-0.03, 1.1), ylim=(-0.08, 1.08))
        t = rel["thresholds"]
        for k, c in (("recall", SERIES[0]), ("specificity", SERIES[1])):
            ax[1].plot([q["threshold"] for q in t], [q[k] for q in t], color=c, lw=1.6, label=k.capitalize())
        ax[1].set(xlabel="Decision threshold", title="Threshold analysis")
        ax[1].legend(fontsize=6.5, frameon=False)
    f.append(KeepTogether([figure(cal, 65, 2), para("Figure 4. Calibration and threshold analysis of the selected model (out-of-fold).", CAP)]))
    f += [table([["Probability band", "Range", "Records", "CKD", "Observed CKD share", "95% interval"]] + [[b["name"], f"{b['low']:.1f} to {b['high']:.1f}", b["n"], b["ckd"], num(b["observed"]),
          f"{b['ci'][0]:.3f} to {b['ci'][1]:.3f}" if b["ci"] else "n/a"] for b in rel["bands"]]), para("Table 7. Research probability bands. The cut-offs 0.2 and 0.8 are fixed project choices, not clinical thresholds.", CAP)]

    # 6 Innovations
    cons = s.xai["models"]
    f += [para("6. Research innovations", H1), para("Explanation consistency", H2),
          para("The consistency score is 100 times the plain average of four parts: overlap of the top five attributes, Spearman rank correlation of absolute contributions (negative values count as 0), "
               "sign agreement on the leading attributes, and top-five stability after adding 0.1 SD of noise to numeric inputs. Two unrelated rankings would overlap by about "
               f"{research.RANDOM_OVERLAP:.2f}. Agreement between methods does not prove that an explanation is clinically correct."),
          table([["Model", "Top-5 overlap", "Rank corr.", "Sign agreement", "Stability", "LIME, new seed only", "Score"]] + [[LABELS[k]] + [num(cons[k]["consistency"][q]["mean"], 2) for q in
                ("overlap", "rank_correlation", "sign_agreement", "stability", "lime_reseed")] + [num(cons[k]["consistency"]["score"]["mean"], 1)] for k in names], [0.25] + [0.125] * 6),
          para(f"Table 8. Mean over {x['consistency_n']} held-out records per model.", CAP), para("Drift simulation", H2)]
    d = service.drift(["hemo", "sc"], "shift", 1.0, sel)
    f += [para("Example scenario: haemoglobin and serum creatinine of every test record raised by 1 training SD, labels unchanged. This is a controlled simulation, not external validation. " + " ".join(d["notes"])),
          table([["Attribute", "PSI", "Level", "KS statistic", "Mean before", "Mean after"]] + [[q["label"], num(q["psi"], 2), q["level"], num(q["ks"], 2), num(q["mean_before"], 2), num(q["mean_after"], 2)] for q in d["features"]]),
          para("Table 9. Drift indicators for the example scenario.", CAP), para("Missing-data robustness", H2)]
    rob = {(q["model"], q["level"]): q for q in r["robustness"]}
    levels = sorted({q["level"] for q in r["robustness"]})
    f += [table([["Model"] + [f"{int(l * 100)}% hidden" for l in levels]] + [[m[k]["label"]] + [num(rob[k, l]["balanced_accuracy"]) if not l else f"{rob[k, l]['balanced_accuracy']:.3f} ± {rob[k, l]['balanced_accuracy_sd']:.3f}"
          for l in levels] for k in names], [0.25] + [0.15] * 5), para("Table 10. Balanced accuracy when extra test values are hidden completely at random (20 repeats).", CAP), para("Subgroup evaluation", H2),
          table([["Subgroup", "n", "CKD", "Not CKD", "Recall", "Spec.", "FPR", "FNR"]] + [[f"{g['family']}: {g['group']}", g["n"], g["ckd"], g["notckd"], num(g["recall"]), num(g["specificity"]), num(g["fpr"]), num(g["fnr"])]
          for g in chosen["fairness"]["oof"]], [0.3] + [0.1] * 7), para("Table 11. Out-of-fold subgroup results. Age is the only demographic attribute in the dataset; sex and ethnicity were not recorded. 'n/a' marks rates that are undefined because a class is absent.", CAP)]

    # 7 Close
    f += [para("7. Discussion", H1)] + [para(n["text"]) for n in service.findings()]
    f += [para("8. Limitations", H1)] + [para("• " + t) for t in LIMITATIONS]
    core_cv = max(CORE, key=lambda k: m[k]["cv"]["balanced_accuracy"]["mean"])
    f += [para("9. Conclusion", H1), para(f"On this dataset, {chosen['label']} met the selection rule with a cross-validated balanced accuracy of {chosen['cv']['balanced_accuracy']['mean']:.3f} "
          f"(the best core model reached {m[core_cv]['cv']['balanced_accuracy']['mean']:.3f}). The high scores show that these 400 records are easy to separate, partly because of how they were collected. "
          "They do not show that the system would work in clinical practice. External validation on independently collected patients is the necessary next step."), para("References", H1)]
    f += [para(f"[{i}] {t}", CELL) for i, t in enumerate(REFERENCES, 1)]

    buf = io.BytesIO()
    SimpleDocTemplate(buf, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=20 * mm, title="RenalAI Research Report",
                      author="RenalAI, MCA research project, Parul University").build(f, onFirstPage=_cover, onLaterPages=_footer)
    return buf.getvalue()


def generate() -> dict:
    pdf = build_pdf()
    folder = settings.artifacts_dir / "reports"
    folder.mkdir(parents=True, exist_ok=True)
    name = f"RenalAI_Report_{datetime.now():%Y%m%d_%H%M%S_%f}.pdf"
    (folder / name).write_bytes(pdf)
    with Session() as db:
        row = Report(filename=name, size=len(pdf), trained_at=service.store().results["trained_at"], created=datetime.now(timezone.utc))
        db.add(row)
        db.commit()
        return row.as_dict()
