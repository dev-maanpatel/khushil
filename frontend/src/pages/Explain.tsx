import { useEffect, useState } from "react";
import { Beeswarm, HBars, SignedBars, Waterfall } from "../components/charts";
import { Dependence } from "../components/plots";
import { Card, ErrorBox, Loading, ModelSelect, Notice, PageHeader, Select, TableView, Tabs } from "../components/ui";
import { send, useAction, useApi, type Features, type Prediction, type Xai } from "../lib/api";
import { useApp } from "../lib/state";
import { num, pct } from "../lib/format";

function Individual({ xai }: { xai: Xai }) {
  const [i, setI] = useState("0");
  const run = useAction((n: number) => send<Prediction>("/predict", { model: xai.model, features: Object.fromEntries(Object.keys(xai.data).map((k) => [k, xai.missing[k][n] ? null : xai.data[k][n]])) as Features }));
  useEffect(() => { run.run(+i); }, [i, xai.model]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = run.data;
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-5"><Select label="Held-out record" className="w-64" value={i} onChange={setI} options={xai.y.map((y, n) => ({ value: `${n}`, label: `Record ${n + 1} (actual: ${y ? "CKD" : "Not CKD"})` }))} />{r && !run.busy && <p className="pb-2 text-sm text-soft">Predicted: <b className="text-ink">{r.predicted}</b>, probability of CKD <b className="text-ink">{pct(r.probability)}</b>{r.missing.length > 0 && `, ${r.missing.length} values filled in`}</p>}</div>
      {run.error ? <ErrorBox error={run.error} retry={() => run.run(+i)} /> : !r || run.busy ? <Loading label="Computing SHAP and LIME for this record" /> : <>
        <div className="grid gap-5 lg:grid-cols-2"><Card title="SHAP waterfall" note="Parts add up exactly to the prediction."><Waterfall base={r.shap.base} items={r.shap.items} /></Card><Card title="LIME contributions" note={`Local surrogate fit: R² ${num(r.lime.r2, 2)}.`}><SignedBars items={r.lime.items} limit={9} /></Card></div>
        <Card title="In plain English"><ul className="grid gap-2 text-sm">{r.shap.sentences.map((s) => <li key={s} className="border-l-2 border-accent pl-3">{s}</li>)}</ul></Card></>}
    </div>
  );
}

export default function Explain() {
  const { model, setModel, schema } = useApp();
  const { data: x, error, reload } = useApi<Xai>(model ? `/xai/${model}` : null);
  const [feature, setFeature] = useState("");
  if (error) return <ErrorBox error={error} retry={reload} />;
  const a = schema?.attributes.find((q) => q.key === (feature || x?.importance[0].key));
  return (
    <div>
      <PageHeader title="Explainable AI Center" actions={<ModelSelect value={model} onChange={setModel} />}>What drives the predictions, for all held-out records and for each one. All values are percentage points of predicted CKD probability.</PageHeader>
      <div className="mb-6"><Notice title="Model behaviour, not medical causation">A large contribution means that the model relies on an attribute. It does not mean that the attribute causes kidney disease, or that changing it would change a patient's health.</Notice></div>
      {!x || !schema || !a ? <Loading /> : <Tabs items={[
        { label: "SHAP overview", content: <div className="grid gap-5 lg:grid-cols-5"><Card className="lg:col-span-2" title="Feature importance" note="Mean absolute SHAP value."><HBars rows={x.importance.filter((i) => i.shap > 1e-6).slice(0, 14).map((i) => ({ label: i.label, value: 100 * i.shap }))} fmt={(v) => num(v, 1)} /></Card>
          <Card className="lg:col-span-3" title="Beeswarm plot" note={`One dot per record, ${x.n} records. Point at a dot for details.`}><Beeswarm xai={x} limit={12} /></Card></div> },
        { label: "SHAP dependence", content: <Card title={`How ${a.label.toLowerCase()} affects the prediction`} note="Vertical spread at one value comes from interactions with other attributes." actions={<Select label="Attribute" value={a.key} onChange={setFeature} options={x.importance.map((i) => ({ value: i.key, label: i.label }))} />}><Dependence xai={x} feature={a.key} label={a.label} unit={a.unit} />{a.kind === "binary" && <p className="text-[13px] text-faint">0 = {a.options![0].label}, 1 = {a.options![1].label}</p>}</Card> },
        { label: "LIME overview", content: <Card title="Mean absolute LIME weight" note={`Averaged over ${x.consistency_n} held-out records. LIME is a local method, so this average is only a rough global summary.`}><HBars color="var(--s2)" rows={[...x.importance].sort((p, q) => q.lime - p.lime).slice(0, 14).map((i) => ({ label: i.label, value: 100 * i.lime }))} fmt={(v) => num(v, 1)} /><TableView head={["Attribute", "SHAP", "LIME"]} rows={x.importance.map((i) => [i.label, num(100 * i.shap, 2), num(100 * i.lime, 2)])} /></Card> },
        { label: "Individual records", content: <Individual key={x.model} xai={x} /> },
      ]} />}
    </div>
  );
}
