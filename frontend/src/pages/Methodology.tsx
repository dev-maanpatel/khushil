import { Card, DataTable, ErrorBox, Loading, PageHeader } from "../components/ui";
import { useApi, type Results } from "../lib/api";
import { useApp } from "../lib/state";
import { pct } from "../lib/format";

const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => <li className="grid gap-1 border-b border-line py-4 last:border-0 sm:grid-cols-[2.5rem_12rem_1fr]"><b className="text-accent-ink">{n}</b><h3 className="text-sm">{title}</h3><p className="text-sm text-soft">{children}</p></li>;
function Architecture() {
  const Box = ({ x, y, w, t, s }: { x: number; y: number; w: number; t: string; s: string[] }) => <g><rect x={x} y={y} width={w} height={34 + 17 * s.length} rx={12} fill="var(--raised)" stroke="var(--line)" /><text x={x + 16} y={y + 25} fontSize={14} fontWeight={700} fill="var(--ink)">{t}</text>{s.map((l, i) => <text key={l} x={x + 16} y={y + 45 + 17 * i} fontSize={12} fill="var(--soft)">{l}</text>)}</g>;
  const Arrow = ({ d, l, x, y }: { d: string; l?: string; x?: number; y?: number }) => <g><path d={d} fill="none" stroke="var(--accent)" strokeWidth={1.8} markerEnd="url(#ar)" />{l && <text x={x} y={y} fontSize={11.5} textAnchor="middle" fill="var(--faint)">{l}</text>}</g>;
  return <div className="overflow-x-auto"><svg viewBox="0 0 860 330" className="w-full min-w-[680px]" role="img" aria-label="Architecture: React frontend calls the FastAPI backend, which uses the ML pipeline, model artifacts and SQLite database">
    <defs><marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8Z" fill="var(--accent)" /></marker></defs>
    <Box x={10} y={50} w={200} t="React frontend" s={["Vite, TypeScript, Tailwind", "Recharts, Framer Motion", "Holds patient input in memory"]} /><Box x={320} y={50} w={220} t="FastAPI backend" s={["Pydantic validation", "Prediction and research routes", "CSV checks, PDF reports"]} /><Box x={640} y={10} w={210} t="ML pipeline" s={["scikit-learn, XGBoost", "SHAP and LIME", "Drift and consistency code"]} />
    <Box x={640} y={130} w={210} t="Model artifacts" s={["8 models, results, SHAP values"]} /><Box x={320} y={230} w={220} t="SQLite database" s={["Experiments and reports only", "No patient data"]} /><Box x={640} y={230} w={210} t="Training run" s={["UCI file, tuning, evaluation", "python -m app.ml.train"]} />
    <Arrow d="M210 92H314" l="JSON over HTTP" x={262} y={82} /><Arrow d="M540 72H634" /><Arrow d="M540 118Q590 118 590 156H634" /><Arrow d="M430 136V224" l="SQLAlchemy" x={470} y={184} /><Arrow d="M745 230V187" l="writes" x={770} y={212} /><Arrow d="M640 270H546" l="logs runs" x={592} y={260} />
  </svg></div>;
}

export default function Methodology() {
  const { data: d, error, reload } = useApi<Results>("/models");
  const { schema } = useApp();
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!d || !schema) return <Loading />;
  return (
    <div>
      <PageHeader title="Methodology">How the numbers on this site were produced, and the choices behind them.</PageHeader>
      <div className="grid gap-5">
        <Card title="Study protocol"><ol>
          <Step n={1} title="Source data">The original UCI ARFF file has stray tabs, spaces, trailing commas and one doubled comma. These are repaired by fixed rules, and “?” becomes a missing value. A SHA-256 hash of the cleaned table is stored with every experiment.</Step>
          <Step n={2} title="Isolated test set">{d.dataset.test} of {d.dataset.rows} records ({d.dataset.test_ckd} with CKD) are set aside by a stratified split with seed {d.seed}. They play no part in tuning, model selection or thresholds.</Step>
          <Step n={3} title="Preprocessing">Median imputation for numeric values, mode for ordinal and binary ones. Binary attributes become 0/1, with 1 as the abnormal state. Logistic regression, the SVM and the neural network receive standardised values. All of this is fitted inside each fold.</Step>
          <Step n={4} title="Class imbalance">Random oversampling of the smaller class is offered to the search as an option, inside training folds only. SMOTE was not used because interpolating yes/no attributes creates impossible patients.</Step>
          <Step n={5} title="Tuning">Grid search with stratified 5-fold cross-validation, minimising log loss. Accuracy is nearly constant on this dataset; log loss also rewards sensible probabilities.</Step>
          <Step n={6} title="Validation">The chosen settings are scored by 5-fold cross-validation repeated three times. Because the same records were used for tuning, these scores are slightly optimistic.</Step>
          <Step n={7} title="Selection">{d.selection_rule}</Step>
          <Step n={8} title="Final test">Each model is scored once on the test set. Proportions carry 95% Wilson intervals; areas under curves carry bootstrap intervals.</Step>
          <Step n={9} title="Explanation">Permutation SHAP with 50 background records, and LIME with 2,000 samples. Both explain predicted probability on imputed inputs, for every model alike, so they can be compared. The report's TreeExplainer works in log-odds and only for tree models.</Step>
        </ol></Card>
        <Card title="Architecture"><Architecture /></Card>
        <Card title="Where this project differs from the seminar documents" note="Checked against the source data and retrained models."><DataTable head={["In the report or slides", "Found here", "Consequence"]} rows={[
          ["XGBoost is the best model (98.75% accuracy)", `Under the fixed rule ${d.models[d.selected].label} is selected; several models tie on the test set`, "Selection rests on validation, not on one split"],
          ["Recall of 0.992 (XGBoost) and 0.968 (SVM)", `Impossible with ${d.dataset.test_ckd} CKD test records`, "The table should be recalculated before it is cited"],
          ["Slides: Random Forest 99.20% accuracy on a 20% test set", "With 80 records, accuracy moves in steps of 1.25 points", "This figure cannot come from the stated split"],
          ["Logistic regression is weakest (91.25%)", `Measured with the same settings: ${pct(d.replication.logistic_regression.measured.accuracy, 2)}`, "The classes are close to linearly separable"],
          ["Serum creatinine correlates with CKD at r = 0.68", "r = 0.30 (Pearson, known values)", "Extreme values weaken a linear correlation"],
          ["wc, rc and pot are more than 40% missing", "26.5%, 32.8% and 22.0%; rbc is highest at 38.0%", "Missingness is high but lower than stated"],
          ["Agreement of SHAP with known biology is “external validation”", "It is a plausibility check", "External validation needs independent patients"],
          ["Slide references 1 to 3 concern fraud detection", "Replaced by references from the report", "Correct the slide before the viva"],
        ].map((r) => r.map((c, i) => <span key={i} className={i ? "text-soft" : "font-medium"}>{c}</span>))} /></Card>
        <div className="grid gap-5 lg:grid-cols-2"><Card title="Limitations"><ul className="grid list-disc gap-2 pl-5 text-sm text-soft marker:text-accent">{schema.limitations.map((l) => <li key={l}>{l}</li>)}</ul></Card><Card title="References"><ol className="grid list-decimal gap-2 pl-5 text-sm text-soft marker:text-faint">{schema.references.map((l) => <li key={l}>{l}</li>)}</ol></Card></div>
      </div>
    </div>
  );
}
