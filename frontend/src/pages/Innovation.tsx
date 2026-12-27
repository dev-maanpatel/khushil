import { useState } from "react";
import { DotCompare } from "../components/charts";
import { Histogram, Lines } from "../components/plots";
import { Badge, Button, Card, DataTable, Empty, ErrorBox, Loading, ModelSelect, Notice, PageHeader, Select, SimulatedBadge, Slider, Stat, Tabs, cx } from "../components/ui";
import { Field, RecordPicker } from "../components/RecordForm";
import { send, useAction, useApi, type Cohort, type Consistency, type Drift, type Features, type Schema, type WhatIf } from "../lib/api";
import { useApp } from "../lib/state";
import { METRICS, num, pct, signed } from "../lib/format";
import { GitCompareArrows, SlidersHorizontal, Waves } from "lucide-react";

const count = (f: Features) => Object.values(f).filter((v) => v != null).length;
function useSource(schema: Schema) {
  const { record } = useApp();
  const [own, setOwn] = useState<Features>();
  const value = own ?? (count(record) ? record : schema.examples[0].features);
  return { value, set: setOwn, name: own ? "the chosen held-out record" : count(record) ? "the record from the Prediction Studio" : "the demo CKD record" };
}

function ConsistencyLab({ schema }: { schema: Schema }) {
  const { model, setModel } = useApp();
  const src = useSource(schema);
  const [noise, setNoise] = useState(0.1), [repeats, setRepeats] = useState(6);
  const run = useAction(() => send<Consistency>("/consistency", { features: src.value, model, noise, repeats }));
  const cohort = useApi<Cohort[]>("/consistency");
  const r = run.data;
  const max = r ? Math.max(...r.table.flatMap((t) => [Math.abs(t.shap), Math.abs(t.lime)])) : 1;
  const Bar = ({ v }: { v: number }) => <span className="flex items-center gap-2"><span className="relative h-3.5 flex-1"><span className="absolute -inset-y-1 left-1/2 w-px bg-faint/40" /><span className={cx("absolute h-full", v > 0 ? "left-1/2 rounded-r bg-ckd" : "right-1/2 rounded-l bg-not")} style={{ width: `${(50 * Math.abs(v)) / max}%` }} /></span><b className="w-12 text-right text-xs font-semibold tabular-nums">{signed(v)}</b></span>;
  return (
    <div className="grid gap-5">
      <Card title="Set up a comparison" note={`Explaining ${src.name}.`}><div className="grid items-end gap-5 sm:grid-cols-2 lg:grid-cols-5"><RecordPicker schema={schema} onPick={src.set} /><ModelSelect className="w-full" value={model} onChange={setModel} /><Slider label="Input noise" value={noise} min={0} max={1} step={0.05} onChange={setNoise} display={`${noise.toFixed(2)} SD`} /><Slider label="Perturbed copies" value={repeats} min={2} max={12} step={1} onChange={setRepeats} /><Button busy={run.busy} onClick={() => run.run()}>{run.busy ? "Comparing" : "Compare explanations"}</Button></div></Card>
      {run.error && <ErrorBox error={run.error} />}
      {!r ? <Empty icon={<GitCompareArrows />} title="Compare SHAP with LIME for one record">Choose a record and a model, then run the comparison. Noise is added only to numeric attributes.</Empty> : <>
        <div className="grid gap-5 lg:grid-cols-[17rem_1fr]">
          <Card title="Consistency score"><div className="font-display text-5xl font-extrabold tabular-nums">{r.score.toFixed(0)}<span className="text-lg font-semibold text-faint"> of 100</span></div><div className="mt-5 grid gap-3">{([["Top-five overlap", r.overlap], ["Rank correlation", r.rank_correlation], ["Sign agreement", r.sign_agreement], ["Stability under noise", r.stability]] as const).map(([l, v]) => <div key={l} className="text-[13px]"><div className="flex justify-between"><span className="text-soft">{l}</span><b className="tabular-nums">{num(v, 2)}</b></div><div className="mt-1 h-1.5 rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${100 * Math.max(0, v)}%` }} /></div></div>)}</div><p className="mt-4 text-xs text-faint">Plain average of the four parts, times 100.</p></Card>
          <Card title="Side by side" note="Contribution in percentage points of predicted probability, with the rank in each method. Rows in either top five are marked."><div className="overflow-x-auto"><div className="grid min-w-[34rem] gap-1"><div className="grid grid-cols-[10.5rem_1fr_2rem_1fr_2rem] gap-3 text-xs font-semibold text-soft"><span>Attribute</span><span>SHAP</span><span>Rank</span><span>LIME</span><span>Rank</span></div>
            {r.table.slice(0, 12).map((t) => <div key={t.key} className={cx("grid grid-cols-[10.5rem_1fr_2rem_1fr_2rem] items-center gap-3 rounded-md py-1 pl-2 text-[13px]", Math.min(t.shap_rank, t.lime_rank) <= 5 ? "bg-raised/70" : "")}><span>{t.label}</span><Bar v={t.shap} /><span className={cx("text-center tabular-nums", t.shap_rank <= 5 ? "font-bold" : "text-faint")}>{t.shap_rank}</span><Bar v={t.lime} /><span className={cx("text-center tabular-nums", t.lime_rank <= 5 ? "font-bold" : "text-faint")}>{t.lime_rank}</span></div>)}</div></div></Card>
        </div>
        <Card title="Observations"><ul className="grid gap-2 text-sm text-soft">{r.notes.map((n) => <li key={n} className="border-l-2 border-accent pl-3">{n}</li>)}<li className="border-l-2 border-accent pl-3">Across the perturbed copies the predicted probability ranged from {pct(r.perturbed_probability[0])} to {pct(r.perturbed_probability[1])}.</li></ul></Card></>}
      <Card title="All models on 20 held-out records" note="Mean consistency score divided by 100; grey bars show one standard deviation. Fixed settings: 0.1 SD noise, 4 copies.">{cohort.error ? <ErrorBox error={cohort.error} retry={cohort.reload} /> : !cohort.data ? <Loading /> : <><DotCompare min={0} highlight={schema.selected} rows={cohort.data.map((c) => ({ key: c.model, label: c.label, value: c.score.mean / 100, low: Math.max(0, (c.score.mean - c.score.sd) / 100), high: Math.min(1, (c.score.mean + c.score.sd) / 100) }))} />
        <div className="mt-5"><DataTable compact head={["Model", "Overlap", "Rank correlation", "Sign agreement", "Stability", "LIME with new seed", "LIME R²", "Score"]} rows={cohort.data.map((c) => [c.label, ...[c.overlap, c.rank_correlation, c.sign_agreement, c.stability, c.lime_reseed, c.lime_r2].map((v) => num(v.mean, 2)), <b>{c.score.mean.toFixed(1)}</b>])} /></div></>}</Card>
      <Notice title="How to read this, and where it stops">Overlap is the number of shared attributes in the two top-five lists divided by five; two unrelated lists would reach about 0.21. Rank correlation is Spearman's, on absolute contributions, with negative values counted as 0. Stability is the top-five overlap before and after adding noise, averaged over both methods. The equal weights are a design choice. A small tree may use fewer than five attributes, which lowers its overlap by construction. High agreement does not prove that an explanation is clinically correct: two methods can agree on a model's mistake.</Notice>
    </div>
  );
}

const KINDS = { shift: "Shift all values", noise: "Add random noise", missing: "Remove values" };
const LEVEL = { stable: "good", moderate: "warn", major: "bad" } as const;
function DriftLab({ schema }: { schema: Schema }) {
  const { model, setModel } = useApp();
  const [feats, setFeats] = useState(["hemo", "sc"]), [kind, setKind] = useState("shift"), [mag, setMag] = useState(1);
  const run = useAction(() => send<Drift>("/drift", { features: feats, kind, magnitude: mag, model }));
  const r = run.data, neg = kind === "shift";
  return (
    <div className="grid gap-5">
      <Card title="Design a shift" note="Applied to the 80 held-out records. Their labels stay unchanged." actions={<SimulatedBadge />}>
        <div className="grid items-end gap-5 sm:grid-cols-2 lg:grid-cols-4"><ModelSelect className="w-full" value={model} onChange={setModel} /><Select label="Type of shift" value={kind} onChange={(k) => { setKind(k); if (k !== "shift") setMag(Math.abs(mag)); }} options={Object.entries(KINDS).map(([value, label]) => ({ value, label }))} /><Slider label="Strength" value={mag} min={neg ? -3 : 0} max={3} step={0.25} onChange={setMag} display={kind === "missing" ? `${Math.round((100 * mag) / 3)}% removed` : `${mag > 0 && neg ? "+" : ""}${mag} SD`} /><Button busy={run.busy} disabled={!feats.length} onClick={() => run.run()}>{run.busy ? "Simulating" : "Run simulation"}</Button></div>
        <fieldset className="mt-5"><legend className="mb-2 text-[13px] font-medium text-soft">Attributes to change ({feats.length})</legend><div className="flex flex-wrap gap-2">{schema.attributes.map((a) => { const on = feats.includes(a.key); return <button key={a.key} type="button" aria-pressed={on} onClick={() => setFeats(on ? feats.filter((f) => f !== a.key) : [...feats, a.key])} className={cx("rounded-lg border px-2.5 py-1.5 text-[13px] transition", on ? "border-accent bg-wash font-semibold text-accent-ink" : "border-line text-soft hover:border-faint")}>{a.label}</button>; })}</div></fieldset>
        <p className="mt-4 text-xs text-faint">One SD is the attribute's standard deviation in the training data. For yes/no attributes the strength sets the share of records switched (3 SD switches all). Shifted values are kept within valid limits.</p>
      </Card>
      {run.error && <ErrorBox error={run.error} />}
      {!r ? <Empty icon={<Waves />} title="No simulation yet">Pick attributes, a type and a strength, then run the simulation.</Empty> : <>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">{["balanced_accuracy", "recall", "specificity", "brier"].map((k) => <Stat key={k} label={METRICS[k]} value={num(r.after[k])} note={`before the shift: ${num(r.before[k])}`} />)}<Stat label="Changed predictions" value={`${r.changed} of ${r.n}`} /></div>
        <div className="grid gap-5 lg:grid-cols-2"><Card title="Performance sensitivity" note="The same shift at increasing strength."><Lines data={r.curve} x="magnitude" xLabel={kind === "missing" ? "Strength (3 = all removed)" : "Shift (SD)"} domain={[0, 1]} series={[{ key: "balanced_accuracy", label: "Balanced accuracy", color: "var(--s1)" }, { key: "recall", label: "Recall", color: "var(--s2)" }, { key: "specificity", label: "Specificity", color: "var(--s3)" }]} /></Card>
          <Card title="Drift indicators" note="PSI below 0.1 is usually called stable, above 0.25 major. KS is the largest gap between the two cumulative curves."><DataTable head={["Attribute", "PSI", "Level", "KS", "Distance (SD)", "Mean before", "After"]} rows={r.features.map((f) => [f.label, num(f.psi, 2), <Badge tone={LEVEL[f.level as keyof typeof LEVEL]}>{f.level}</Badge>, num(f.ks, 2), num(f.wasserstein_sd, 2), num(f.mean_before, 2), num(f.mean_after, 2)])} /><ul className="mt-5 grid gap-2 text-sm text-soft">{r.notes.map((n) => <li key={n} className="border-l-2 border-accent pl-3">{n}</li>)}</ul></Card></div>
        <div className="grid gap-5 md:grid-cols-2">{r.features.map((f) => <Card key={f.key} title={f.label} note={<span className="flex gap-4"><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[var(--s1)]" />Baseline</span><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[var(--s2)]" />Simulated shift</span></span>}><Histogram data={f.histogram} series={[{ key: "baseline", label: "Baseline", color: "var(--s1)" }, { key: "shifted", label: "Simulated shift", color: "var(--s2)" }]} h={200} /></Card>)}</div></>}
      <Notice tone="warn" title="A simulation is not external validation">Real populations differ in many attributes at once, and their labels follow the change. Here labels stay fixed, so this measures how sensitive the model is to its inputs. It does not predict performance at another hospital. PSI thresholds are conventions, and with 80 records PSI is noisy.</Notice>
    </div>
  );
}

function WhatIfLab({ schema }: { schema: Schema }) {
  const { model, setModel } = useApp();
  const src = useSource(schema);
  const [edit, setEdit] = useState<Features>(src.value), [bad, setBad] = useState<Record<string, string | undefined>>({}), [v, setV] = useState(0);
  const run = useAction(() => send<WhatIf>("/whatif", { original: src.value, modified: edit, model }));
  const load = (f: Features) => { src.set(f); setEdit(f); setBad({}); setV((n) => n + 1); run.setData(undefined); };
  const changed = schema.attributes.filter((a) => (edit[a.key] ?? null) !== (src.value[a.key] ?? null));
  const r = run.data, max = r ? Math.max(...r.contributions.flatMap((c) => [Math.abs(c.original), Math.abs(c.modified)])) : 1;
  const Bars = ({ c }: { c: WhatIf["contributions"][number] }) => <span className="grid gap-0.5">{[[c.original, 0.45], [c.modified, 1]].map(([x, o], i) => <span key={i} className="relative h-2.5"><span className={cx("absolute h-full", x > 0 ? "left-1/2 rounded-r bg-ckd" : "right-1/2 rounded-l bg-not")} style={{ width: `${(50 * Math.abs(x)) / max}%`, opacity: o }} /><span className="absolute inset-y-0 left-1/2 w-px bg-faint/50" /></span>)}</span>;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1.2fr_1fr]">
      <Card title="Change clinical values" note={`Starting from ${src.name}. Changed fields have an orange border.`}>
        <div className="mb-5 grid gap-4 sm:grid-cols-2"><RecordPicker schema={schema} onPick={load} /><ModelSelect className="w-full" value={model} onChange={(m) => { setModel(m); run.setData(undefined); }} /></div>
        <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">{schema.attributes.map((a) => <Field key={`${a.key}-${v}`} a={a} value={edit[a.key]} range={schema.ranges[a.key]} changed={changed.includes(a)} onChange={(x, e) => { setEdit({ ...edit, [a.key]: x }); setBad({ ...bad, [a.key]: e }); }} />)}</div>
        <div className="mt-3 flex flex-wrap gap-3"><Button busy={run.busy} disabled={!changed.length || Object.values(bad).some(Boolean)} onClick={() => run.run()}>Compare outputs</Button><Button variant="ghost" onClick={() => { setEdit(src.value); setBad({}); setV((n) => n + 1); }}>Undo changes</Button></div>
      </Card>
      <div className="grid gap-5">
        {run.error && <ErrorBox error={run.error} />}
        {!r ? <Empty icon={<SlidersHorizontal />} title={changed.length ? `${changed.length} ${changed.length === 1 ? "value" : "values"} changed` : "Change a value to begin"}>{changed.length ? <span className="mt-2 inline-block"><Button busy={run.busy} disabled={Object.values(bad).some(Boolean)} onClick={() => run.run()}>Compare outputs</Button></span> : "The original and modified predictions will appear here, with their explanations."}</Empty> : <>
          <Card title="Predicted probability of CKD"><div className="grid grid-cols-2 gap-4">{([["Original", r.original], ["Modified", r.modified]] as const).map(([l, p]) => <div key={l}><div className="text-sm text-soft">{l}</div><div className="font-display text-3xl font-bold tabular-nums">{pct(p.probability)}</div><div className="text-sm">{p.predicted}</div></div>)}</div><p className="mt-4 border-t border-line pt-3 text-sm text-soft">Difference: <b className="text-ink">{signed(r.modified.probability - r.original.probability)} percentage points</b></p><DataTable compact head={["Changed attribute", "Before", "After"]} rows={r.changes.map((c) => [c.label, c.before, c.after])} /></Card>
          <Card title="How the explanation changed" note="SHAP values. The faded bar is the original, the solid bar the modified record. Orange points towards CKD, blue away from it."><div className="grid gap-2">{r.contributions.map((c) => <div key={c.key} className="grid grid-cols-[minmax(6.5rem,10rem)_1fr_3.2rem_3.2rem] items-center gap-3 text-[13px]"><span className="leading-tight">{c.label}</span><Bars c={c} /><span className="text-right text-faint tabular-nums">{signed(c.original)}</span><b className="text-right tabular-nums">{signed(c.modified)}</b></div>)}</div></Card></>}
        <Notice tone="warn" title="Not a treatment effect">This shows how the model reacts to different numbers. It does not show what would happen to a patient if treatment changed them.</Notice>
      </div>
    </div>
  );
}

export default function Innovation() {
  const { schema, schemaError, reloadSchema } = useApp();
  if (schemaError) return <ErrorBox error={schemaError} retry={reloadSchema} />;
  if (!schema) return <Loading />;
  return (
    <div>
      <PageHeader title="Research Innovation Lab">Three experiments you can run live: whether explanations agree, how the model reacts to shifted data, and how single values change its output.</PageHeader>
      <Tabs items={[{ label: "Explanation consistency", content: <ConsistencyLab schema={schema} /> }, { label: "Drift simulator", content: <DriftLab schema={schema} /> }, { label: "What-if simulator", content: <WhatIfLab schema={schema} /> }]} />
    </div>
  );
}
