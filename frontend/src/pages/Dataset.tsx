import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { BoxStrip, ClassBar, HBars, Heatmap } from "../components/charts";
import { Histogram } from "../components/plots";
import { Button, Card, DataTable, ErrorBox, Loading, Notice, PageHeader, Stat, TableView, Tabs, buttonClass } from "../components/ui";
import { request, useAction, useApi, type Dataset as T } from "../lib/api";
import { useApp } from "../lib/state";
import { METRICS, num, pct } from "../lib/format";

const TONE = { good: "good", warning: "warn", info: "info" } as const;

export default function Dataset() {
  const { data: builtin, error, reload } = useApi<T>("/dataset");
  const { schema } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState<T>();
  const up = useAction(async (f: File) => { const body = new FormData(); body.append("file", f); const r = await request<T>("/dataset/upload", { method: "POST", body }); setShown(r); return r; });
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!builtin || !schema) return <Loading label="Profiling the dataset" />;
  const d = shown ?? builtin, p = d.profile, labels = { ...Object.fromEntries(schema.attributes.map((a) => [a.key, a.label])), class: "CKD (target)" };
  const by = Object.fromEntries(p.features.map((f) => [f.key, f])), both = p.has_target;
  const classes = [{ key: "ckd", label: "CKD", color: "var(--ckd)" }, { key: "notckd", label: "Not CKD", color: "var(--not)" }];
  return (
    <div>
      <PageHeader title="Dataset Explorer" actions={<><a className={buttonClass("outline")} href="/api/dataset/download" download><Download className="size-4" />Cleaned CSV</a><input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) up.run(f); e.target.value = ""; }} /><Button busy={up.busy} onClick={() => input.current?.click()}>{!up.busy && <Upload className="size-4" />}Upload CSV</Button></>}>
        {shown ? <>Showing <b className="text-ink">{d.name}</b>. The file was checked in memory and not saved. </> : <>The UCI Chronic Kidney Disease dataset, repaired and validated. </>}{shown ? <button className="font-semibold text-accent-ink underline underline-offset-4" onClick={() => setShown(undefined)}>Return to the UCI dataset</button> : <a className="font-semibold text-accent-ink underline underline-offset-4" href={d.source!} target="_blank" rel="noreferrer">View source</a>}
      </PageHeader>
      <div className="mb-5 grid gap-3">
        {up.error && <ErrorBox error={up.error} />}
        {d.evaluation && <Notice tone={d.evaluation.overlap ? "warn" : "good"} title={`${d.evaluation.model_label} on this file: ${pct(d.evaluation.metrics.accuracy)} accuracy over ${d.evaluation.n} records`}>
          {["recall", "specificity", "roc_auc"].map((k) => `${METRICS[k]} ${num(d.evaluation!.metrics[k])}`).join(", ")}. {d.evaluation.overlap ? `${d.evaluation.overlap} of these records are already in the project dataset, so this is not external validation.` : "None of these records are in the project dataset."}</Notice>}
      </div>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5"><Stat label="Records" value={p.rows.toLocaleString()} /><Stat label="Columns" value={p.columns} note={`24 inputs${both ? ", 1 target" : ", no target column"}`} /><Stat label="Missing cells" value={`${p.missing_pct.toFixed(1)}%`} note={`${p.missing_cells.toLocaleString()} values`} /><Stat label="Complete records" value={p.complete_rows} /><Stat label="Duplicate rows" value={p.duplicate_rows} /></div>
      <Tabs items={[
        { label: "Quality", content: <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Data quality summary"><div className="grid gap-3">{p.quality.map((q) => <Notice key={q.title} tone={TONE[q.level as keyof typeof TONE]} title={q.title}>{q.text}</Notice>)}</div></Card>
          <div className="grid content-start gap-5">{p.class_counts ? <Card title="Class distribution"><ClassBar {...p.class_counts} /></Card> : <Notice>This file has no class column, so class-based views are hidden.</Notice>}
            <Card title="Data types"><DataTable head={["Type", "Attributes", "Handling"]} rows={[["Numeric", p.types.numeric, "Median imputation"], ["Ordinal (sg, al, su)", p.types.ordinal, "Mode imputation, order kept"], ["Binary", p.types.binary, "Mode imputation, coded 0/1"]]} /></Card></div>
          {d.shortcut && <Card className="lg:col-span-2" title="Shortcut audit" note="How much of the class can be guessed without real clinical reasoning? Training records only.">
            <p className="mb-5 max-w-3xl text-sm text-soft">A logistic regression that sees only <b className="text-ink">which values are missing</b> reaches a cross-validated ROC-AUC of <b className="text-ink">{num(d.shortcut.missingness_auc, 2)} ± {num(d.shortcut.missingness_auc_sd, 2)}</b> (0.5 would be guessing). Records with CKD were filled in less completely, which can inflate any score published on this dataset.</p>
            <h3 className="mb-3 text-sm">ROC-AUC of single attributes</h3><HBars max={1} rows={d.shortcut.single.slice(0, 10).map((s) => ({ label: s.label, value: s.auc, note: `${s.n} records with a value` }))} fmt={(v) => num(v, 2)} /></Card>}
        </div> },
        { label: "Distributions", content: <><p className="mb-4 text-sm text-soft">Bins cover the 1st to 99th percentile; the outer bins also hold more extreme values.{both && <span className="ml-2 inline-flex gap-4">{classes.map((c) => <span key={c.key} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c.color }} />{c.label}</span>)}</span>}</p>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{p.features.map((f) => <Card key={f.key} title={f.label} note={`${f.unit ?? f.kind}, ${p.rows - f.missing} values`}><Histogram stacked data={f.histogram} series={both ? classes : [{ key: "count", label: "Records", color: "var(--s1)" }]} /></Card>)}</div></> },
        { label: "Missing values", content: <Card title="Share of values missing" note={both ? "Compare the two classes: a large gap means that missingness itself carries information." : undefined}>
          {both ? <div className="grid gap-2">{[...p.features].sort((a, b) => b.missing_pct - a.missing_pct).map((f) => <div key={f.key} className="grid grid-cols-[minmax(6.5rem,11rem)_1fr_3.2rem] items-center gap-3 text-[13px]"><span className="text-soft">{f.label}</span><span className="grid gap-0.5">{[[f.missing_ckd_pct, "var(--ckd)", "CKD"], [f.missing_notckd_pct, "var(--not)", "Not CKD"]].map(([v, c, l]) => <span key={l as string} title={`${l}: ${((v as number) ?? 0).toFixed(1)}%`} className="h-2 min-w-px rounded-r" style={{ width: `${v ?? 0}%`, background: c as string }} />)}</span><b className="text-right tabular-nums">{f.missing_pct.toFixed(1)}%</b></div>)}</div>
            : <HBars max={100} rows={p.features.map((f) => ({ label: f.label, value: f.missing_pct }))} fmt={(v) => `${v.toFixed(1)}%`} />}
          {both && <TableView head={["Attribute", "All", "CKD", "Not CKD"]} rows={p.features.map((f) => [f.label, `${f.missing_pct.toFixed(1)}%`, `${(f.missing_ckd_pct ?? 0).toFixed(1)}%`, `${(f.missing_notckd_pct ?? 0).toFixed(1)}%`])} />}</Card> },
        { label: "Correlation", content: <Card title="Correlation heatmap" note="Pearson correlation over records where both values are known. Binary attributes are coded 0/1."><Heatmap {...p.correlation} labels={labels} />
          {both && p.correlation.keys.includes("class") && <TableView caption="Correlation with CKD" head={["Attribute", "Correlation with CKD"]} rows={p.correlation.keys.filter((k) => k !== "class").map((k): [string, number | null] => [k, p.correlation.matrix[p.correlation.keys.indexOf("class")][p.correlation.keys.indexOf(k)]]).sort((a, b) => Math.abs(b[1] ?? 0) - Math.abs(a[1] ?? 0)).map(([k, v]) => [labels[k as keyof typeof labels], num(v, 2)])} />}</Card> },
        { label: "Outliers", content: <Card title="Outlier visualisation" note="Boxes span the middle half of the values; circles lie beyond 1.5 times that range. Each attribute has its own scale."><div className="grid gap-x-10 gap-y-7 md:grid-cols-2">{p.features.filter((f) => f.stats).map((f) => <BoxStrip key={f.key} f={f} />)}</div></Card> },
        { label: "Preview", content: <Card title="CSV preview" note={`First ${d.preview.rows.length} of ${p.rows} records. Empty cells are missing values.`}><div className="max-h-[32rem] overflow-y-auto"><DataTable compact head={d.preview.columns} rows={d.preview.rows.map((r) => r.map((c) => c || <span className="text-faint">–</span>))} /></div><p className="mt-3 text-xs break-all text-faint">SHA-256 {d.hash}</p></Card> },
        { label: "Data dictionary", content: <Card title="All 24 clinical attributes" note="Reference values are general adult guidance. Laboratories differ."><DataTable head={["Code", "Attribute", "Meaning", "Unit or values", "Typical reference", "Missing"]} rows={schema.attributes.map((a) => [<code className="text-accent-ink">{a.key}</code>, <span className="font-medium whitespace-nowrap">{a.label}</span>, <span className="block min-w-56 text-soft">{a.description}</span>, a.kind === "binary" ? a.options!.map((o) => o.label).join(" / ") : a.key === "sg" ? "1.005 to 1.025" : a.unit, a.reference ?? "–", `${by[a.key].missing_pct.toFixed(1)}%`])} /></Card> },
      ]} />
    </div>
  );
}
