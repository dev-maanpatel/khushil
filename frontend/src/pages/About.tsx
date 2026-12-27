import { Link } from "react-router-dom";
import { Card, DataTable, Notice, PageHeader, buttonClass } from "../components/ui";

export default function About() {
  return (
    <div>
      <PageHeader title="About the project">RenalAI: Explainable AI-Powered Chronic Kidney Disease Prediction and Research Platform.</PageHeader>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Purpose"><p className="text-sm text-soft">RenalAI is a research project for the Master of Computer Applications (Artificial Intelligence) at Parul University. It continues the seminar “Kidney Disease Prediction Using Machine Learning” and replaces its Streamlit demonstration with a full research platform. The aim is a study that can be repeated and questioned, with every published number traceable to a stored experiment.</p></Card>
        <Card title="Academic background"><DataTable head={["Role", "Name"]} rows={[["Seminar report authors", "Khushil Patel, Priyanshu, Shreyanshi Mungalpara"], ["Report guide", "Rinkal Sarvaiya"], ["Department", "MCA, Faculty of IT and Computer Science"], ["University", "Parul University, Vadodara"]]} /><p className="mt-3 text-xs text-faint">As printed on the seminar report.</p></Card>
        <Card title="Technology"><DataTable head={["Layer", "Tools"]} rows={[["Frontend", "React, Vite, TypeScript, Tailwind CSS, Framer Motion, Recharts, Lucide"], ["Backend", "Python, FastAPI, Pydantic, Uvicorn"], ["Machine learning", "pandas, NumPy, scikit-learn, XGBoost, SHAP, LIME, imbalanced-learn"], ["Storage and reports", "SQLite, SQLAlchemy, ReportLab, Matplotlib"], ["Testing", "pytest, HTTPX"]]} /></Card>
        <div className="grid content-start gap-5"><Card title="Privacy"><p className="text-sm text-soft">Clinical values are sent to the local server for calculation and are never written to disk. Uploaded files are processed in memory. The database holds experiment and report details only. Do not enter names or other identifying information.</p></Card>
          <Notice tone="warn" title="Not a medical device">RenalAI has no clinical approval and has not been validated on patients outside its dataset. Do not use it to diagnose, treat or reassure anyone.</Notice>
          <div className="flex flex-wrap gap-3"><Link className={buttonClass("outline")} to="/app/methodology">Read the methodology</Link><a className={buttonClass("outline")} href="/docs" target="_blank" rel="noreferrer">Open API documentation</a></div></div>
      </div>
    </div>
  );
}
