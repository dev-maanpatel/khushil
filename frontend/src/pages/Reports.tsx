import { Download, FileText } from "lucide-react";
import { Button, Card, DataTable, Empty, ErrorBox, Loading, Notice, PageHeader, buttonClass } from "../components/ui";
import { send, useAction, useApi, type ReportRow } from "../lib/api";
import { when } from "../lib/format";

const PARTS = ["Dataset and all 24 attributes", "Methodology and preprocessing", "Final settings of every model", "Cross-validation and test tables", "Confusion matrices, ROC and precision-recall curves", "Check against the seminar report", "SHAP and LIME figures", "Calibration, thresholds and subgroups", "Consistency, drift and missing-data studies", "Discussion, limitations, conclusion, references"];
export default function Reports() {
  const { data, error, reload } = useApi<ReportRow[]>("/reports", false);
  const make = useAction(async () => { const r = await send<ReportRow>("/reports", {}); await reload(); return r; });
  return (
    <div>
      <PageHeader title="Research Reports" actions={<Button busy={make.busy} onClick={() => make.run()}>{!make.busy && <FileText className="size-4" />}{make.busy ? "Building the PDF" : "Generate PDF report"}</Button>}>A formatted PDF of the whole study, built from the results of the latest training run.</PageHeader>
      <div className="grid gap-5">
        {make.error && <ErrorBox error={make.error} />}
        {make.data && !make.busy && <Notice tone="good" title="Report ready"><a className="font-semibold text-accent-ink underline underline-offset-4" href={`/api/reports/${make.data.id}/download`} download>Download {make.data.filename}</a></Notice>}
        <Card title="Contents"><ul className="grid gap-x-10 gap-y-2 text-sm text-soft sm:grid-cols-2">{PARTS.map((p) => <li key={p} className="border-l-2 border-accent pl-3">{p}</li>)}</ul></Card>
        <Card title="Generated reports">{error ? <ErrorBox error={error} retry={reload} /> : !data ? <Loading label="Loading reports" /> : !data.length ? <Empty icon={<FileText />} title="No reports yet">Generate the first one with the button above.</Empty> : <DataTable head={["Report", "Generated", "Models trained", "Size", ""]} rows={data.map((r) => [<span className="font-medium">{r.filename}</span>, when(r.created), when(r.trained_at), `${(r.size / 1024).toFixed(0)} kB`, <a className={buttonClass("outline")} href={`/api/reports/${r.id}/download`} download aria-label={`Download ${r.filename}`}><Download className="size-4" />Download</a>])} />}</Card>
      </div>
    </div>
  );
}
