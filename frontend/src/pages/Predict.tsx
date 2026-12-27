import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calculator, RotateCcw } from "lucide-react";
import { Button, Card, ErrorBox, Loading, ModelSelect, Notice, PageHeader } from "../components/ui";
import { Field, RecordPicker } from "../components/RecordForm";
import { send, useAction, type Prediction } from "../lib/api";
import { useApp } from "../lib/state";

export default function Predict() {
  const { schema, schemaError, reloadSchema, record, setRecord, model, setModel, setPrediction } = useApp();
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [version, setVersion] = useState(0);
  const go = useNavigate();
  const run = useAction(() => send<Prediction>("/predict", { features: record, model }));
  if (schemaError) return <ErrorBox error={schemaError} retry={reloadSchema} />;
  if (!schema) return <Loading label="Loading the input form" />;
  const missing = schema.attributes.filter((a) => record[a.key] == null), filled = 24 - missing.length, bad = Object.values(errors).filter(Boolean).length;
  const load = (f: typeof record) => { setRecord(f); setErrors({}); setVersion((v) => v + 1); run.setError(undefined); };
  const submit = async () => { const r = await run.run(); if (r) { setPrediction(r); go("/app/result"); } };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <PageHeader title="CKD Prediction Studio">Enter the 24 clinical attributes of one record. Values are sent to the model for this calculation only and are not stored.</PageHeader>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-5">
          {Object.entries(schema.sections).map(([key, title], i) => (
            <Card key={key} title={`Section ${"ABCD"[i]}: ${title}`}><div className="grid gap-x-5 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
              {schema.attributes.filter((a) => a.section === key).map((a) => <Field key={`${a.key}-${version}`} a={a} value={record[a.key]} range={schema.ranges[a.key]} onChange={(v, e) => { setRecord({ ...record, [a.key]: v }); setErrors((p) => ({ ...p, [a.key]: e })); }} />)}
            </div></Card>
          ))}
        </div>
        <Card title="Section E: Prediction" className="xl:sticky xl:top-20">
          <div className="grid gap-4">
            <RecordPicker schema={schema} onPick={load} />
            <ModelSelect className="w-full" value={model} onChange={setModel} />
            <div><div className="flex justify-between text-[13px]"><span className="text-soft">Attributes entered</span><b className="tabular-nums">{filled} of 24</b></div><div className="mt-1.5 h-2 rounded-full bg-raised"><div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(100 * filled) / 24}%` }} /></div></div>
            {bad > 0 && <Notice tone="bad">Correct {bad} highlighted value{bad > 1 ? "s" : ""} first.</Notice>}
            {filled > 0 && missing.length > 0 && <Notice tone="warn" title={`${missing.length} value${missing.length > 1 ? "s" : ""} missing`}>
              The model will fill {missing.length > 1 ? "them" : "it"} in with typical training values, not zero. {missing.length > 8 && "With this many gaps the result says little about the patient. "}{missing.length <= 6 && missing.map((m) => m.label).join(", ") + "."}</Notice>}
            {run.error && <ErrorBox error={run.error} />}
            <Button type="submit" busy={run.busy} disabled={!filled || bad > 0} className="min-h-12 w-full">{!run.busy && <Calculator className="size-4" />}{run.busy ? "Calculating and explaining" : "Calculate Prediction"}</Button>
            <Button variant="ghost" onClick={() => load({})}><RotateCcw className="size-4" />Reset form</Button>
            <p className="text-xs text-faint">* Needed for a complete record. You may leave fields empty; the result will say so. Do not enter names or other identifying details anywhere on this site.</p>
          </div>
        </Card>
      </div>
    </form>
  );
}
