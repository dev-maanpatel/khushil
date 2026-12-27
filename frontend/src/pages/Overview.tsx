import { useState } from "react";
import { Link } from "react-router-dom";
import { Award, Boxes, Database, FlaskConical, Layers, Target } from "lucide-react";
import { Beeswarm, ClassBar, DotCompare, HBars } from "../components/charts";
import { Badge, Card, DataTable, ErrorBox, Loading, PageHeader, Select, Stat, TableView } from "../components/ui";
import { useApi, type Overview as T, type Xai } from "../lib/api";
import { METRICS, MODEL_LABEL, num, pct, when } from "../lib/format";

const CV_KEYS = ["accuracy", "precision", "recall", "f1", "roc_auc", "balanced_accuracy"];
export const KIND = { benchmark: "Benchmark", replication: "Report settings", lab: "Lab" } as const;

export default function Overview() {
  const { data: d, error, reload } = useApi<T>("/overview", false);
  const { data: xai } = useApi<Xai>(d ? `/xai/${d.selected}` : null);
  const [metric, setMetric] = useState("balanced_accuracy");
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!d) return <Loading />;
  const models = d.models.filter((m) => m.core), cv = d.selected_cv.balanced_accuracy;
  return (
    <div>
      <PageHeader title="Research dashboard">Every figure on this page is read from the stored training run of {when(d.trained_at)}.</PageHeader>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Dataset records" value={d.records} note="320 train, 80 test" icon={<Database />} /><Stat label="Clinical features" value={d.features} note="plus one target" icon={<Layers />} />
        <Stat label="Trained models" value={d.trained_models} note="5 core, 3 additional" icon={<Boxes />} /><Stat label="Completed experiments" value={d.experiments} note={<Link className="text-accent-ink hover:underline" to="/app/experiments">Open tracker</Link>} icon={<FlaskConical />} />
        <Stat label="Selected model" value={<span className="block text-base leading-snug">{d.selected_label}</span>} note="by cross-validation" icon={<Award />} /><Stat label="Latest evaluation" value={num(cv.mean)} note={`balanced accuracy, CV ± ${num(cv.sd)}`} icon={<Target />} />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="CKD and not CKD records"><ClassBar {...d.class_counts} /><p className="mt-5 border-t border-line pt-4 text-sm text-soft">The classes are unbalanced, so balanced accuracy and recall are more informative here than plain accuracy.</p></Card>
        <Card className="lg:col-span-2" title="Model comparison" note="Mean over 15 cross-validation folds. Grey bars show one standard deviation." actions={<Select label="Metric" value={metric} onChange={setMetric} options={CV_KEYS.map((k) => ({ value: k, label: METRICS[k] }))} />}>
          <DotCompare highlight={d.selected} rows={models.map((m) => ({ key: m.key, label: m.label, value: m.cv[metric].mean, low: m.cv[metric].mean - m.cv[metric].sd, high: Math.min(1, m.cv[metric].mean + m.cv[metric].sd) }))} />
          <TableView caption="Cross-validated metrics" head={["Model", ...CV_KEYS.map((k) => METRICS[k])]} rows={models.map((m) => [m.label, ...CV_KEYS.map((k) => num(m.cv[k].mean))])} />
        </Card>
        <Card title="Feature importance" note={`Mean absolute SHAP value, ${d.selected_label}, percentage points.`}><HBars rows={d.importance.map((i) => ({ label: i.label, value: 100 * i.shap }))} fmt={(v) => num(v, 1)} /></Card>
        <Card className="lg:col-span-2" title="SHAP summary" note={`${d.test_n} held-out records. Point at a dot for details.`}>{xai ? <Beeswarm xai={xai} limit={8} /> : <Loading label="Loading SHAP values" />}</Card>
        <Card className="lg:col-span-3" title="Held-out test results" note={`${d.test_n} records, scored once. One record equals ${(100 / d.test_n).toFixed(2)} percentage points of accuracy, so several models tie.`}>
          <DataTable caption="Test metrics" head={["Model", "Accuracy", "Precision", "Recall", "F1-score", "ROC-AUC"]} rows={models.map((m) => [<span className="font-medium">{m.label} {m.key === d.selected && <Badge tone="accent">Selected</Badge>}</span>, ...["accuracy", "precision", "recall", "f1", "roc_auc"].map((k) => num(m.test[k]))])} />
        </Card>
        <Card className="lg:col-span-3" title="Research findings" note="Written from the stored results."><div className="grid gap-x-10 gap-y-5 md:grid-cols-2">{d.findings.map((f) => <div key={f.title}><h3 className="text-sm">{f.title}</h3><p className="mt-1 text-sm text-soft">{f.text}</p></div>)}</div></Card>
        <Card className="lg:col-span-3" title="Recent experiments"><DataTable head={["ID", "Model", "Type", "Accuracy", "ROC-AUC", "Evaluated on", "Date"]} rows={d.recent.map((e) => [<code className="text-xs">{e.id}</code>, MODEL_LABEL[e.model], <Badge>{KIND[e.kind]}</Badge>, pct(e.metrics.accuracy), num(e.metrics.roc_auc), e.evaluation, when(e.created)])} /></Card>
      </div>
    </div>
  );
}
