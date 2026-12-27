import { useState } from "react";
import { Check, Download, Pencil, X } from "lucide-react";
import { Badge, Button, Card, DataTable, Empty, ErrorBox, Loading, Notice, PageHeader, Select, buttonClass, cx, inputClass } from "../components/ui";
import { send, useAction, useApi, type Experiment } from "../lib/api";
import { useApp } from "../lib/state";
import { METRICS, MODEL_LABEL, num, params, when } from "../lib/format";
import { KIND } from "./Overview";

function Notes({ e, onSaved }: { e: Experiment; onSaved: () => void }) {
  const [text, setText] = useState<string>();
  const save = useAction(async () => { await send(`/experiments/${e.id}`, { notes: text }, "PATCH"); setText(undefined); onSaved(); });
  if (text === undefined) return <span className="flex min-w-44 items-start gap-1.5"><span className="text-soft">{e.notes || <i className="text-faint">No notes</i>}</span><button aria-label={`Edit notes for ${e.id}`} className="shrink-0 rounded p-1 text-faint hover:text-ink" onClick={() => setText(e.notes)}><Pencil className="size-3.5" /></button></span>;
  return <form className="min-w-56" onSubmit={(x) => { x.preventDefault(); save.run(); }}><span className="flex items-center gap-1"><input autoFocus aria-label="Notes" maxLength={1000} value={text} onChange={(x) => setText(x.target.value)} className={inputClass} /><button aria-label="Save notes" disabled={save.busy} className="p-1.5 text-good"><Check className="size-4" /></button><button type="button" aria-label="Cancel" className="p-1.5 text-faint" onClick={() => setText(undefined)}><X className="size-4" /></button></span>{save.error && <span className="text-xs text-bad">{save.error.message}</span>}</form>;
}

export default function Experiments() {
  const { schema } = useApp();
  const { data, error, reload } = useApi<Experiment[]>("/experiments", false);
  const [model, setModel] = useState("random_forest"), [seed, setSeed] = useState("42"), [vals, setVals] = useState<Record<string, string>>({}), [over, setOver] = useState(false), [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<string[]>([]), [kind, setKind] = useState("all");
  const spec = schema?.lab_params[model] ?? [];
  const run = useAction(async () => { const e = await send<Experiment>("/experiments", { model, seed: Number(seed), oversample: over, notes, params: Object.fromEntries(spec.map((p) => [p.name, Number(vals[p.name] ?? p.default)])) }); setNotes(""); await reload(); return e; });
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data || !schema) return <Loading label="Loading experiment history" />;
  const list = data.filter((e) => kind === "all" || e.kind === kind), chosen = data.filter((e) => picked.includes(e.id));
  const invalid = !/^\d+$/.test(seed) || spec.some((p) => { const v = Number(vals[p.name] ?? p.default); return (vals[p.name] ?? "x") === "" || !Number.isFinite(v) || v < p.min || v > p.max || (p.type === "int" && !Number.isInteger(v)); });
  return (
    <div>
      <PageHeader title="Experiment Tracker" actions={<><a className={buttonClass("outline")} href="/api/experiments/export?format=csv" download><Download className="size-4" />CSV</a><a className={buttonClass("outline")} href="/api/experiments/export?format=json" download><Download className="size-4" />JSON</a></>}>Every training run with its data version, settings, seed and results.</PageHeader>
      <div className="grid gap-5">
        <Card title="Run a new experiment" note="Scored by 5-fold cross-validation on the 320 training records. The test records are not used, so trying many settings cannot wear them out.">
          <form onSubmit={(e) => { e.preventDefault(); run.run(); }} className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Select label="Model" value={model} onChange={(m) => { setModel(m); setVals({}); }} options={schema.models.map((m) => ({ value: m.key, label: m.label }))} />
            {spec.map((p) => <label key={p.name} className="text-[13px] font-medium text-soft">{p.name} <span className="font-normal text-faint">({p.min} to {p.max})</span><input inputMode="decimal" className={cx(inputClass, "mt-1")} value={vals[p.name] ?? String(p.default)} onChange={(e) => setVals({ ...vals, [p.name]: e.target.value })} /></label>)}
            <label className="text-[13px] font-medium text-soft">Random seed<input inputMode="numeric" className={cx(inputClass, "mt-1")} value={seed} onChange={(e) => setSeed(e.target.value)} /></label>
            <label className="text-[13px] font-medium text-soft lg:col-span-2">Notes<input maxLength={1000} className={cx(inputClass, "mt-1")} placeholder="What are you testing?" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
            <label className="flex min-h-10 items-center gap-2 text-sm text-soft"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={over} onChange={(e) => setOver(e.target.checked)} />Oversample the smaller class</label>
            <Button type="submit" busy={run.busy} disabled={invalid}>{run.busy ? "Training 5 folds" : "Run experiment"}</Button>
          </form>
          <div className="mt-4 grid gap-3">{invalid && <p className="text-sm text-bad">Check that every setting is a number within its range.</p>}{run.error && <ErrorBox error={run.error} />}{run.data && !run.busy && <Notice tone="good" title={`${run.data.id} saved`}>{MODEL_LABEL[run.data.model]}: balanced accuracy {num(run.data.metrics.balanced_accuracy)}, ROC-AUC {num(run.data.metrics.roc_auc)}, log loss {num(run.data.metrics.log_loss)}.</Notice>}</div>
        </Card>
        {chosen.length > 1 && <Card title={`Comparing ${chosen.length} experiments`} actions={<Button variant="ghost" onClick={() => setPicked([])}>Clear</Button>}>
          {new Set(chosen.map((e) => e.evaluation)).size > 1 && <div className="mb-4"><Notice tone="warn">These experiments were evaluated on different records, so their scores are not directly comparable.</Notice></div>}
          <DataTable compact head={["", ...chosen.map((e) => <span className="block text-ink">{MODEL_LABEL[e.model]}<code className="block text-[11px] font-normal text-faint">{e.id}</code></span>)]} rows={[["Evaluated on", ...chosen.map((e) => e.evaluation)], ["Settings", ...chosen.map((e) => <span className="block max-w-64 whitespace-normal">{params(e.params)}</span>)], ["Seed", ...chosen.map((e) => e.seed)], ["Resampling", ...chosen.map((e) => e.preprocessing.resampling)],
            ...Object.keys(METRICS).map((k) => { const v = chosen.map((e) => e.metrics[k]), known = v.filter((x): x is number => x != null), best = ["brier", "log_loss"].includes(k) ? Math.min(...known) : Math.max(...known); return [METRICS[k], ...v.map((x) => x == null ? <span className="text-faint">not recorded</span> : <span className={cx(x === best && "font-bold text-accent-ink")}>{num(x, 4)}</span>)]; })]} /></Card>}
        <Card title="Experiment history" note="Select two or more rows to compare them." actions={<Select label="Show" value={kind} onChange={setKind} options={[{ value: "all", label: "All types" }, ...Object.entries(KIND).map(([value, label]) => ({ value, label }))]} />}>
          {!list.length ? <Empty title="No experiments of this type yet">Use the form above to run one.</Empty> : <DataTable head={["Compare", "Experiment", "Type", "Settings", "Seed", "Bal. accuracy", "ROC-AUC", "Evaluated on", "Dataset", "Notes"]} rows={list.map((e) => [
            <input type="checkbox" aria-label={`Compare ${e.id}`} className="size-4 accent-[var(--accent)]" checked={picked.includes(e.id)} onChange={() => setPicked(picked.includes(e.id) ? picked.filter((p) => p !== e.id) : [...picked, e.id])} />,
            <span className="block whitespace-nowrap"><b className="font-medium">{MODEL_LABEL[e.model]}</b><span className="block text-xs text-faint"><code>{e.id}</code> · {when(e.created)}</span></span>, <Badge tone={e.kind === "lab" ? "accent" : "plain"}>{KIND[e.kind]}</Badge>, <span className="block min-w-40 text-xs text-soft">{params(e.params)}</span>, e.seed, num(e.metrics.balanced_accuracy), num(e.metrics.roc_auc), <span className="text-xs text-soft">{e.evaluation}</span>, <code className="text-xs" title={`${e.dataset_version}, SHA-256 ${e.dataset_hash}`}>{e.dataset_hash.slice(0, 8)}</code>, <Notes e={e} onSaved={reload} />])} />}
        </Card>
      </div>
    </div>
  );
}
