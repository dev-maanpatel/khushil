import { Link } from "react-router-dom";
import { Stethoscope } from "lucide-react";
import { SignedBars, Waterfall } from "../components/charts";
import { Badge, Card, DataTable, Empty, Notice, PageHeader, buttonClass, cx } from "../components/ui";
import { useApp } from "../lib/state";
import { pct } from "../lib/format";

export default function Result() {
  const { prediction: r } = useApp();
  if (!r) return <Empty icon={<Stethoscope />} title="No prediction yet"><p>Enter a record in the Prediction Studio. Results are kept in memory only, so refreshing the page clears them.</p><Link to="/app/predict" className={buttonClass("primary", "mt-4")}>Open Prediction Studio</Link></Empty>;
  const ckd = r.predicted === "CKD";
  return (
    <div>
      <PageHeader title="Prediction result" actions={<><Link to="/app/predict" className={buttonClass("outline")}>Edit inputs</Link><Link to="/app/innovation" className={buttonClass("outline")}>Test in Innovation Lab</Link></>}>Model output for one record. It is a statistical estimate, not a diagnosis.</PageHeader>
      <div className="grid gap-5">
        <Card>
          <div className="grid items-center gap-8 lg:grid-cols-[auto_1fr]">
            <div className="lg:border-r lg:border-line lg:pr-10"><div className="text-sm text-soft">Predicted class</div><div className="mt-1 flex items-center gap-3 font-display text-4xl font-extrabold"><span className={cx("size-4 rounded-full", ckd ? "bg-ckd" : "bg-not")} />{r.predicted}</div><div className="mt-3 text-sm text-soft">Model: <b className="text-ink">{r.model_label}</b></div></div>
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-sm text-soft">Predicted probability of CKD</span><b className="font-display text-3xl tabular-nums">{pct(r.probability)}</b></div>
              <div className="relative mt-4 h-3 rounded-full" role="img" aria-label={`${pct(r.probability)} on a scale from 0 to 100%`} style={{ background: "linear-gradient(90deg, var(--not) 0 20%, var(--mid) 20% 80%, var(--ckd) 80%)" }}><span className="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 rounded-full bg-ink ring-3 ring-panel" style={{ left: `${Math.min(99.4, Math.max(0.6, 100 * r.probability))}%` }} /></div>
              <div className="relative mt-2 h-4 text-xs text-faint tabular-nums"><span>0%</span><span className="absolute left-[20%] -translate-x-1/2">20%</span><span className="absolute left-1/2 -translate-x-1/2">50% threshold</span><span className="absolute left-[80%] -translate-x-1/2">80%</span><span className="absolute right-0">100%</span></div>
              <p className="mt-3 text-sm text-soft"><Badge tone="accent">{r.band.name} band</Badge> <span className="ml-1">Among {r.band.n} training records in this band, {r.band.ckd} had CKD (out-of-fold predictions). Bands are research cut-offs set at 20% and 80%, not clinical risk categories.</span></p>
            </div>
          </div>
        </Card>
        {r.missing.length > 0 && <Notice tone="warn" title={`${r.missing.length} missing value${r.missing.length > 1 ? "s were" : " was"} filled in from the training data`}>{r.missing.map((m) => `${m.label}: ${m.filled_with}`).join("; ")}.</Notice>}
        {r.outside_training_range.length > 0 && <Notice tone="warn" title="Some values lie outside the training range">{r.outside_training_range.map((o) => `${o.label} ${o.display} (trained on ${o.range[0]} to ${o.range[1]})`).join("; ")}. The model is extrapolating here.</Notice>}
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="SHAP explanation" note="From the average prediction to this one, in percentage points."><Waterfall base={r.shap.base} items={r.shap.items} /></Card>
          <Card title="LIME explanation" note={`Weights of a simple model fitted around this record (R² ${r.lime.r2.toFixed(2)}${r.lime.r2 < 0.5 ? ", a weak fit: read with care" : ""}).`}><SignedBars items={r.lime.items} limit={9} /></Card>
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="In plain English">{r.shap.sentences.length ? <ul className="grid gap-2.5 text-sm">{r.shap.sentences.map((s) => <li key={s} className="border-l-2 border-accent pl-3">{s}</li>)}</ul> : <p className="text-sm text-soft">No single attribute moved this prediction by a noticeable amount.</p>}<p className="mt-4 text-[13px] text-faint">Contributions describe how the model behaves. They do not show medical causes.</p></Card>
          <Card title="What to do with this result"><p className="text-sm text-soft">{r.disclaimer}</p><p className="mt-3 text-sm text-soft">Kidney function is assessed clinically with tests such as eGFR and urine albumin, repeated over at least three months. This model uses neither eGFR nor repeated measurements.</p></Card>
        </div>
        <Card title="Input summary"><div className="grid gap-x-10 md:grid-cols-2">{[r.inputs.slice(0, 12), r.inputs.slice(12)].map((h, i) => <DataTable key={i} compact head={["Attribute", "Entered value"]} rows={h.map((x) => [x.label, x.display === "Missing" ? <Badge tone="warn">Missing</Badge> : x.display])} />)}</div></Card>
      </div>
    </div>
  );
}
