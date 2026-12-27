import { useState } from "react";
import { DotCompare, HBars } from "../components/charts";
import { CurveChart } from "../components/plots";
import { Badge, Card, DataTable, ErrorBox, Loading, Notice, PageHeader, Select, TableView, Tabs, cx } from "../components/ui";
import { useApi, type Confusion, type Results } from "../lib/api";
import { METRICS, num, params, when } from "../lib/format";

const TEST = ["accuracy", "precision", "recall", "specificity", "f1", "balanced_accuracy", "roc_auc", "pr_auc"], CV = ["accuracy", "precision", "recall", "f1", "balanced_accuracy", "roc_auc", "pr_auc"];
const Matrix = ({ c }: { c: Confusion }) => {
  const max = Math.max(...Object.values(c));
  const Cell = ({ v, l, ok }: { v: number; l: string; ok: boolean }) => <div className="rounded-lg px-3 py-3 text-center" style={{ background: `color-mix(in oklab, ${ok ? "var(--s1)" : "var(--s3)"} ${v ? 14 + Math.round((36 * v) / max) : 4}%, var(--panel))` }}><b className="block font-display text-xl tabular-nums">{v}</b><span className="text-[11px] text-soft">{l}</span></div>;
  return <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-1 text-xs text-faint"><span /><span className="text-center">Predicted CKD</span><span className="text-center">Predicted not CKD</span><span className="pr-2">Actual<br />CKD</span><Cell v={c.tp} l="correct" ok /><Cell v={c.fn} l="missed CKD" ok={false} /><span className="pr-2">Actual<br />not CKD</span><Cell v={c.fp} l="false alarm" ok={false} /><Cell v={c.tn} l="correct" ok /></div>;
};
const report = (c: Confusion) => {
  const row = (tp: number, fp: number, fn: number) => { const p = tp + fp ? tp / (tp + fp) : null, r = tp + fn ? tp / (tp + fn) : null; return [p, r, 2 * tp + fp + fn ? (2 * tp) / (2 * tp + fp + fn) : null, tp + fn] as const; };
  return [["CKD", ...row(c.tp, c.fp, c.fn)], ["Not CKD", ...row(c.tn, c.fn, c.fp)]].map(([l, p, r, f, n]) => [l, num(p as number), num(r as number), num(f as number), n]);
};

export default function Models() {
  const { data: d, error, reload } = useApi<Results>("/models");
  const [src, setSrc] = useState("cv"), [metric, setMetric] = useState("balanced_accuracy"), [zoom, setZoom] = useState(true), [on, setOn] = useState("oof");
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!d) return <Loading />;
  const all = Object.entries(d.models), core = all.filter(([, m]) => m.core), keys = src === "cv" ? CV : TEST, k = keys.includes(metric) ? metric : "balanced_accuracy";
  const curves = Object.fromEntries(core.map(([n, m]) => [n, on === "oof" ? m.oof_curves : m.curves]));
  const mark = (n: string) => <span className="font-medium whitespace-nowrap">{d.models[n].label} {n === d.selected && <Badge tone="accent">Selected</Badge>}</span>;
  return (
    <div>
      <PageHeader title="AI Model Laboratory">Five core algorithms and three additional ones, trained {when(d.trained_at)} on {d.dataset.train} records and tested once on {d.dataset.test}.</PageHeader>
      <div className="mb-6"><Notice title={`Why ${d.models[d.selected].label}?`}>{d.selection_rule}</Notice></div>
      <Tabs items={[
        { label: "Comparison", content: <div className="grid gap-5">
          <Card title="Algorithm comparison" note={src === "cv" ? "Mean over 15 folds of the training data; grey bars show one standard deviation." : `${d.dataset.test} held-out records; grey bars show 95% intervals where they can be estimated.`} actions={<div className="flex flex-wrap gap-3"><Select label="Evaluation" value={src} onChange={setSrc} options={[{ value: "cv", label: "Cross-validation" }, { value: "test", label: "Held-out test" }]} /><Select label="Metric" value={k} onChange={setMetric} options={keys.map((x) => ({ value: x, label: METRICS[x] }))} /></div>}>
            <DotCompare highlight={d.selected} rows={all.map(([n, m]) => { const c = m.cv[k], ci = m.test_ci[k]; return src === "cv" ? { key: n, label: m.label, value: c.mean, low: c.mean - c.sd, high: Math.min(1, c.mean + c.sd) } : { key: n, label: m.label, value: m.test[k], low: ci?.[0], high: ci?.[1] }; })} /></Card>
          <Card title="Held-out test results" note="Several models reach 1.000. With so few test records this shows a tie, not perfection."><DataTable head={["Model", ...TEST.map((x) => METRICS[x])]} rows={all.map(([n, m]) => [mark(n), ...TEST.map((x) => num(m.test[x]))])} /></Card>
        </div> },
        { label: "Curves", content: <div className="grid gap-5"><div className="flex flex-wrap items-end gap-4"><Select label="Predictions" value={on} onChange={setOn} options={[{ value: "oof", label: "Out-of-fold training records (320)" }, { value: "test", label: "Held-out test records (80)" }]} /><label className="flex min-h-10 items-center gap-2 text-sm text-soft"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={zoom} onChange={(e) => setZoom(e.target.checked)} />Zoom into the corner where the curves differ</label></div>
          <div className="grid gap-5 lg:grid-cols-2"><Card title="ROC curves"><CurveChart models={curves} kind="roc" zoom={zoom} /></Card><Card title="Precision-recall curves"><CurveChart models={curves} kind="pr" zoom={zoom} /></Card></div>
          <Card title="Area under the curves"><DataTable compact head={["Model", "ROC-AUC", "PR-AUC"]} rows={core.map(([n, m]) => { const x = on === "oof" ? m.oof_metrics : m.test; return [mark(n), num(x.roc_auc, 4), num(x.pr_auc, 4)]; })} /></Card></div> },
        { label: "Confusion matrices", content: <><p className="mb-4 text-sm text-soft">Held-out test records at a 0.5 threshold, with the classification report for each class.</p><div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{all.map(([n, m]) => <Card key={n} title={m.label}><Matrix c={m.confusion} /><div className="mt-4"><DataTable compact head={["Class", "Precision", "Recall", "F1", "Records"]} rows={report(m.confusion)} /></div></Card>)}</div></> },
        { label: "Report check", content: <div className="grid gap-5"><Notice title="What this compares">The seminar report prints exact settings and results for five models. The same settings were retrained here. The report does not state its split seed, so small differences are expected. With {d.dataset.test_ckd} CKD records in the test set, recall must be a multiple of {(1 / d.dataset.test_ckd).toFixed(2)}, so the reported 0.968 and 0.992 cannot come from such a split.</Notice>
          <Card title="Reported and measured on 80 test records"><DataTable head={["Model", "Settings in report", "Accuracy: report", "Measured", "Recall: report", "Measured", "ROC-AUC: report", "Measured", "CV balanced accuracy"]} rows={Object.entries(d.replication).map(([n, r]) => [<span className="font-medium whitespace-nowrap">{r.label}</span>, <span key={n} className="block min-w-48 text-xs text-soft">{params(r.params)}</span>, num(r.claimed.accuracy, 4), <b>{num(r.measured.accuracy, 4)}</b>, num(r.claimed.recall), <b>{num(r.measured.recall)}</b>, num(r.claimed.roc_auc, 2), <b>{num(r.measured.roc_auc)}</b>, `${num(r.cv.balanced_accuracy.mean)} ± ${num(r.cv.balanced_accuracy.sd)}`])} /></Card></div> },
        { label: "Training", content: <div className="grid gap-5"><Card title="Training time" note="Median of three fits on this computer with the final settings, in milliseconds."><HBars rows={all.map(([, m]) => ({ label: m.label, value: 1000 * m.fit_seconds }))} fmt={(v) => v.toFixed(0)} /></Card>
          <div className="grid gap-5 lg:grid-cols-2">{all.map(([n, m]) => <Card key={n} title={m.label} note={d.summaries[n]}><dl className="grid grid-cols-[7.5rem_1fr] gap-y-1.5 text-[13px]">{[["Final settings", params(m.params)], ["Search", `${m.configurations} combinations, 5 folds, ${m.tuning_seconds.toFixed(0)} s`], ...Object.entries(m.preprocessing).map(([a, b]) => [a[0].toUpperCase() + a.slice(1), b])].map(([a, b]) => <div key={a} className={cx("contents")}><dt className="text-faint">{a}</dt><dd>{b}</dd></div>)}</dl></Card>)}</div>
          <TableView caption="Cross-validation" head={["Model", ...CV.map((x) => METRICS[x]), "Log loss", "Brier"]} rows={all.map(([n, m]) => [mark(n), ...[...CV, "log_loss", "brier"].map((x) => `${num(m.cv[x].mean)} ± ${num(m.cv[x].sd)}`)])} /></div> },
      ]} />
    </div>
  );
}
