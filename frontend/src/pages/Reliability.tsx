import { useState } from "react";
import { CalibrationChart, Lines } from "../components/plots";
import { Badge, Card, DataTable, ErrorBox, Loading, ModelSelect, Notice, PageHeader, Select, Slider, Stat, TableView, Tabs } from "../components/ui";
import { useApi, type Results } from "../lib/api";
import { useApp } from "../lib/state";
import { METRICS, MODEL_COLOR, num, pct } from "../lib/format";

const RM = ["balanced_accuracy", "accuracy", "recall", "specificity", "roc_auc"];

export default function Reliability() {
  const { model, setModel } = useApp();
  const { data: d, error, reload } = useApi<Results>("/models");
  const [on, setOn] = useState<"oof" | "test">("oof"), [t, setT] = useState(0.5), [rm, setRm] = useState("balanced_accuracy");
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!d || !model) return <Loading />;
  const m = d.models[model], cal = m.reliability[on], at = m.reliability.thresholds.find((x) => Math.abs(x.threshold - t) < 1e-6)!;
  const levels = [...new Set(d.robustness.map((r) => r.level))], core = Object.entries(d.models).filter(([, x]) => x.core);
  const get = (n: string, l: number) => d.robustness.find((r) => r.model === n && r.level === l)!;
  const rows = levels.map((level) => ({ level: 100 * level, ...Object.fromEntries(core.map(([n]) => [n, get(n, level)[rm]])) }));
  const lo = Math.floor(10 * Math.min(...rows.flatMap((r) => core.map(([n]) => (r as Record<string, number>)[n])))) / 10;
  const source = <Select label="Predictions" value={on} onChange={(v) => setOn(v as "oof")} options={[{ value: "oof", label: "Out-of-fold (320)" }, { value: "test", label: "Held-out test (80)" }]} />;
  const range = (ci: [number, number] | null) => (ci ? <span className="block text-[11px] text-faint">{num(ci[0], 2)} to {num(ci[1], 2)}</span> : null);
  return (
    <div>
      <PageHeader title="Reliability Analysis" actions={<ModelSelect value={model} onChange={setModel} />}>Can the probabilities be trusted, for whom, and what happens when information is missing?</PageHeader>
      <Tabs items={[
        { label: "Calibration", content: <div className="grid gap-5"><div className="grid grid-cols-2 gap-4 lg:grid-cols-4"><Stat label="Brier score" value={num(cal.brier, 4)} note="0 is perfect; always guessing 62.5% gives 0.234" /><Stat label="Calibration error" value={num(cal.ece)} note="average gap between predicted and observed" /></div>
          <div className="grid gap-5 lg:grid-cols-2"><Card title="Calibration curve" note="On the dashed line, predicted and observed shares agree." actions={source}><CalibrationChart bins={cal.bins} /></Card>
            <Card title="Probability reliability" note="Records per probability bin."><DataTable compact head={["Bin", "Records", "Mean predicted", "Observed CKD"]} rows={cal.bins.map((b) => [b.bin, <>{b.n} {b.n < 10 && <Badge tone="warn">few</Badge>}</>, num(b.predicted), num(b.observed)])} /><p className="mt-4 text-sm text-soft">Most predictions are close to 0 or 1. Bins in the middle hold few records, so their observed shares are uncertain.</p></Card></div>
          <Card title="Research probability bands" note="Fixed cut-offs at 0.2 and 0.8, with the CKD share actually observed in out-of-fold predictions."><DataTable head={["Band", "Range", "Records", "With CKD", "Observed share", "95% interval"]} rows={m.reliability.bands.map((b) => [b.name, `${b.low.toFixed(1)} to ${b.high.toFixed(1)}`, b.n, b.ckd, pct(b.observed), b.ci ? `${pct(b.ci[0])} to ${pct(b.ci[1])}` : "n/a"])} /></Card></div> },
        { label: "Thresholds", content: <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]"><Card title="Threshold analysis" note="Out-of-fold training predictions. A threshold must never be tuned on the test records."><Lines data={m.reliability.thresholds} x="threshold" xLabel="Decision threshold" domain={["auto", 1]} series={[{ key: "recall", label: "Recall", color: "var(--s1)" }, { key: "specificity", label: "Specificity", color: "var(--s2)" }]} /><TableView head={["Threshold", "Recall", "Specificity", "Precision", "F1", "Missed CKD", "False alarms"]} rows={m.reliability.thresholds.map((x) => [x.threshold.toFixed(2), num(x.recall), num(x.specificity), num(x.precision), num(x.f1), x.fn, x.fp])} /></Card>
          <Card title="Try a threshold"><Slider label="Call it CKD from" value={t} min={0.05} max={0.95} step={0.05} onChange={(v) => setT(+v.toFixed(2))} display={t.toFixed(2)} /><div className="mt-5 grid grid-cols-2 gap-3"><Stat label="Recall" value={pct(at.recall)} note={`${at.fn} CKD records missed`} /><Stat label="Specificity" value={pct(at.specificity)} note={`${at.fp} false alarms`} /></div><p className="mt-4 text-sm text-soft">A lower threshold misses fewer CKD records but raises more false alarms. Which matters more is a clinical question that this project cannot settle.</p></Card></div> },
        { label: "Fairness observatory", content: <div className="grid gap-5"><Notice tone="warn" title="Read the sample sizes first">Age is the only demographic attribute in this dataset; sex and ethnicity were not recorded. Every record with hypertension or diabetes has CKD, so specificity and false positive rate cannot be calculated for those groups.</Notice>
          <Card title="Error rates by subgroup" note="95% Wilson intervals are shown below recall and specificity." actions={source}><DataTable head={["Subgroup", "Records", "CKD / not CKD", "Recall", "Specificity", "False positive rate", "False negative rate"]} rows={m.fairness[on].map((g) => [<span className="font-medium">{g.family}: {g.group} {g.small && <Badge tone="warn">small group</Badge>}</span>, g.n, `${g.ckd} / ${g.notckd}`, <>{num(g.recall)}{range(g.recall_ci)}</>, <>{num(g.specificity)}{range(g.specificity_ci)}</>, num(g.fpr), num(g.fnr)])} /><p className="mt-4 text-sm text-soft">Overlapping intervals mean that a difference between groups may be chance. “Small group” marks fewer than 20 records in either class.</p></Card></div> },
        { label: "Missing-data robustness", content: <Card title="Performance as values disappear" note="Extra test values are hidden completely at random, 20 times per level, on top of those already missing. Models are not retrained." actions={<Select label="Metric" value={rm} onChange={setRm} options={RM.map((k) => ({ value: k, label: METRICS[k] }))} />}>
          <Lines data={rows} x="level" xLabel="Extra values hidden (%)" domain={[lo, 1]} h={340} series={core.map(([n, x]) => ({ key: n, label: x.label, color: MODEL_COLOR[n] }))} />
          <div className="mt-4"><DataTable compact caption="Robustness" head={["Model", ...levels.map((l) => `${100 * l}%`)]} rows={Object.entries(d.models).map(([n, x]) => [x.label, ...levels.map((l) => l ? `${num(get(n, l)[rm])} ± ${num(get(n, l)[`${rm}_sd`])}` : num(get(n, l)[rm]))])} /></div>
          <p className="mt-4 text-sm text-soft">In real records values go missing for a reason, not at random. This simulation is therefore an optimistic test.</p></Card> },
      ]} />
    </div>
  );
}
