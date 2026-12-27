import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { KidneyHero } from "../components/KidneyHero";
import { Logo, ThemeToggle } from "../components/Layout";
import { ClassBar, DotCompare, HBars } from "../components/charts";
import { ErrorBox, buttonClass, cx } from "../components/ui";
import { useApi, type Overview } from "../lib/api";
import { useApp } from "../lib/state";
import { num } from "../lib/format";

const LINKS = [["#about", "About"], ["#workflow", "Workflow"], ["#dataset", "Dataset"], ["#algorithms", "Models"], ["#explain", "Explainability"], ["#research", "Research"]];
const H = ({ id, children, sub }: { id?: string; children: string; sub?: string }) => <div className="max-w-2xl"><h2 id={id} className="text-2xl sm:text-3xl">{children}</h2>{sub && <p className="mt-3 text-soft">{sub}</p>}</div>;
const Band = ({ children, id, tint }: { children: React.ReactNode; id?: string; tint?: boolean }) => <section id={id} className={cx("py-16 sm:py-20", tint && "border-y border-line bg-panel")}><div className="mx-auto max-w-6xl px-5 sm:px-8">{children}</div></section>;

const STEPS = [
  ["Clean", "Repair the source file and validate all 24 attributes."], ["Split", "Set aside 80 of 400 records before anything is fitted."], ["Preprocess", "Impute, encode and scale inside each training fold."],
  ["Tune", "Search settings with 5-fold cross-validation."], ["Select", "Choose by validation results, never by test results."], ["Test and explain", "Score the test records once, then apply SHAP and LIME."],
];
const MODULES: [string, string, string][] = [
  ["Explanation Consistency Lab", "Do SHAP and LIME tell the same story about one patient, and does it survive small changes in the input?", "/app/innovation"],
  ["Drift Simulator", "Shift the input data on purpose and see which drift indicators react and whether performance follows.", "/app/innovation"],
  ["Reliability and subgroups", "Calibration, thresholds and error rates by age group, with sample sizes always shown.", "/app/reliability"],
  ["Missing-data robustness", "Hide 5 to 30% of the test values and measure how each model copes.", "/app/reliability"],
  ["What-if simulator", "Edit clinical values and compare both the prediction and its explanation.", "/app/innovation"],
];

export default function Landing() {
  const { data, error, reload } = useApi<Overview>("/overview");
  const { schema } = useApp();
  const core = data?.models.filter((m) => m.core) ?? [];
  return (
    <div>
      <div className="bg-navy text-white" style={{ backgroundImage: "radial-gradient(60rem 40rem at 78% 35%, #12395080, transparent)" }}>
        <header className="mx-auto flex h-18 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Logo light /><nav aria-label="Page sections" className="hidden gap-6 text-sm text-[#a9bace] lg:flex">{LINKS.map(([h, l]) => <a key={h} href={h} className="hover:text-white">{l}</a>)}</nav>
          <div className="flex items-center gap-2"><ThemeToggle className="text-[#a9bace] hover:bg-white/10 hover:text-white" /><Link to="/app" className="hidden rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold hover:border-accent sm:block">Open dashboard</Link></div>
        </header>
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 pt-8 pb-14 sm:px-8 lg:grid-cols-[1.02fr_1fr] lg:pt-10 lg:pb-20">
          <div>
            <h1 className="text-[2.35rem] leading-[1.08] font-extrabold sm:text-5xl lg:text-[3.4rem]">Understand Kidney Health Through Explainable AI.</h1>
            <p className="mt-5 max-w-xl text-lg text-[#b9c8d9]">An intelligent research platform combining machine learning, predictive analytics and explainable artificial intelligence for early CKD risk assessment.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#research" className={buttonClass("primary", "px-5 py-3")}>Explore Research</a>
              <Link to="/app/predict" className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-5 py-3 text-sm font-semibold hover:border-accent hover:bg-white/5">Try Prediction</Link>
              <Link to="/app/models" className="inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-[#38bdf8] hover:text-white">Explore AI Models<ArrowRight className="size-4" /></Link>
            </div>
            <p className="mt-8 text-sm text-[#869ab1]">Academic research prototype. Not a medical diagnostic tool.</p>
          </div>
          <figure className="mx-auto w-full max-w-xl"><KidneyHero indicators={(data?.importance ?? []).slice(0, 3).map((i) => ({ label: i.label, value: `SHAP ${(100 * i.shap).toFixed(1)} pts` }))} />
            {data && <figcaption className="mt-1 text-center text-xs text-[#869ab1]">Labels: the three attributes that move the {data.selected_label} prediction most, on average.</figcaption>}</figure>
        </div>
      </div>

      {error && <div className="mx-auto max-w-3xl px-5 pt-8"><ErrorBox error={error} retry={reload} /></div>}

      <Band id="about">
        <div className="grid gap-12 lg:grid-cols-2">
          <div><H>About RenalAI</H><p className="mt-4 text-soft">RenalAI is an MCA research project at Parul University. It turns the seminar study “Kidney Disease Prediction Using Machine Learning” into a working laboratory: eight models trained on the public UCI dataset, two explanation methods, and tools that question the results rather than only display them.</p></div>
          <div><H>Why early CKD detection matters</H><p className="mt-4 text-soft">Chronic kidney disease often causes no clear symptoms until it is advanced. The Global Burden of Disease study estimated about 697 million cases worldwide in 2017. Found early, its progression can often be slowed through blood pressure control, glucose management and avoiding drugs that harm the kidneys.</p></div>
        </div>
        <h3 className="mt-14 text-lg">Research objectives</h3>
        <ul className="mt-4 grid gap-x-10 gap-y-3 text-soft sm:grid-cols-2">
          {["Compare five core algorithms under one leakage-free protocol.", "Explain individual predictions with SHAP and LIME.", "Measure how far the two explanation methods agree.", "Test the models against drift, missing data and small subgroups.", "Check the seminar report's published figures by retraining its settings.", "Publish every number from a stored, repeatable experiment."].map((t) => <li key={t} className="border-l-2 border-accent pl-4">{t}</li>)}
        </ul>
      </Band>

      <Band id="workflow" tint>
        <H sub="The test records stay isolated until every choice has been made.">Machine learning workflow</H>
        <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-6 lg:gap-0">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="relative lg:pr-5"><div className="mb-3 flex items-center"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-wash text-sm font-bold text-accent-ink">{i + 1}</span>{i < 5 && <span className="ml-2 hidden h-px flex-1 bg-line lg:block" />}</div><h3 className="text-base">{t}</h3><p className="mt-1 text-sm text-soft">{d}</p></li>
          ))}
        </ol>
      </Band>

      {data && <>
        <Band id="dataset">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div><H>Dataset overview</H><p className="mt-4 text-soft">The UCI Chronic Kidney Disease dataset holds {data.records} hospital records from Tamil Nadu, India, each with {data.features} clinical attributes: patient data, urine tests, blood tests and medical history.</p>
              <Link to="/app/dataset" className="mt-5 inline-flex items-center gap-2 font-semibold text-accent-ink hover:underline">Open the Dataset Explorer<ArrowRight className="size-4" /></Link></div>
            <div className="rounded-2xl border border-line bg-panel p-6 shadow-card"><h3 className="mb-4 text-base">Records by class</h3><ClassBar {...data.class_counts} /></div>
          </div>
        </Band>
        <Band id="algorithms" tint>
          <div className="grid gap-12 lg:grid-cols-2">
            <div><H>Algorithms used</H><dl className="mt-6 grid gap-4">{schema?.models.filter((m) => m.core).map((m) => <div key={m.key}><dt className="font-semibold">{m.label}</dt><dd className="text-sm text-soft">{m.summary}</dd></div>)}</dl><p className="mt-5 text-sm text-soft">Gradient Boosting, Naive Bayes and a small neural network are trained as additional comparisons.</p></div>
            <div className="self-start rounded-2xl border border-line bg-bg p-6"><h3 className="text-base">Balanced accuracy in cross-validation</h3><p className="mt-1 mb-4 text-[13px] text-faint">Mean over 15 folds of the training data. Grey bars show one standard deviation.</p>
              <DotCompare highlight={data.selected} rows={core.map((m) => ({ key: m.key, label: m.label, value: m.cv.balanced_accuracy.mean, low: m.cv.balanced_accuracy.mean - m.cv.balanced_accuracy.sd, high: Math.min(1, m.cv.balanced_accuracy.mean + m.cv.balanced_accuracy.sd) }))} />
              <p className="mt-4 text-sm text-soft">Selected: <b className="text-ink">{data.selected_label}</b>, by a rule fixed before the test records were scored.</p></div>
          </div>
        </Band>
        <Band id="explain">
          <div className="grid gap-12 lg:grid-cols-2">
            <div><H>Explainable AI</H><p className="mt-4 text-soft">SHAP divides a prediction among the attributes so that the parts add up exactly. LIME fits a simple model around one patient. RenalAI puts both on the same scale, percentage points of predicted probability, so they can be compared.</p><p className="mt-4 text-soft">Both describe how the model behaves. Neither shows what causes disease.</p>
              <Link to="/app/explain" className="mt-5 inline-flex items-center gap-2 font-semibold text-accent-ink hover:underline">Open the Explainable AI center<ArrowRight className="size-4" /></Link></div>
            <div className="rounded-2xl border border-line bg-panel p-6 shadow-card"><h3 className="text-base">Most influential attributes</h3><p className="mt-1 mb-4 text-[13px] text-faint">Mean absolute SHAP value of the {data.selected_label}, in percentage points, {data.test_n} held-out records.</p><HBars rows={data.importance.slice(0, 6).map((i) => ({ label: i.label, value: 100 * i.shap }))} fmt={(v) => num(v, 1)} /></div>
          </div>
        </Band>
      </>}

      <Band id="research" tint>
        <H sub="Beyond accuracy: five modules that test whether the results deserve trust.">Advanced research features</H>
        <div className="mt-8 divide-y divide-line border-y border-line">{MODULES.map(([t, d, to]) => (
          <Link key={t} to={to} className="group grid gap-1 py-5 transition hover:bg-raised/50 sm:grid-cols-[18rem_1fr_auto] sm:items-center sm:gap-8 sm:px-3"><h3 className="text-base">{t}</h3><p className="text-sm text-soft">{d}</p><ArrowRight className="hidden size-4 text-accent-ink transition-transform group-hover:translate-x-1 sm:block" /></Link>))}</div>
        {data && <><h2 className="mt-16 text-2xl sm:text-3xl">Research contributions</h2><p className="mt-3 max-w-2xl text-soft">What the experiments show so far. These sentences are written from the stored results.</p>
          <div className="mt-8 grid gap-x-12 gap-y-7 md:grid-cols-2">{data.findings.map((f) => <div key={f.title}><h3 className="text-base">{f.title}</h3><p className="mt-1.5 text-sm text-soft">{f.text}</p></div>)}</div></>}
      </Band>

      {schema && <Band><div className="grid gap-12 lg:grid-cols-2">
        <div><H>Project limitations</H><ul className="mt-5 grid list-disc gap-2 pl-5 text-sm text-soft marker:text-accent">{schema.limitations.map((l) => <li key={l}>{l}</li>)}</ul></div>
        <div><H>References</H><ol className="mt-5 grid list-decimal gap-2 pl-5 text-sm text-soft marker:text-faint">{schema.references.map((r) => <li key={r}>{r}</li>)}</ol></div>
      </div></Band>}

      <footer className="bg-navy py-12 text-[#a9bace]"><div className="mx-auto grid max-w-6xl gap-8 px-5 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div><Logo light /><p className="mt-4 max-w-sm text-sm">MCA research project, Faculty of IT and Computer Science, Parul University. Not clinically validated or approved. For medical advice, consult a qualified clinician.</p></div>
        <nav aria-label="Platform" className="grid content-start gap-2 text-sm"><b className="text-white">Platform</b>{[["/app", "Dashboard"], ["/app/predict", "CKD Prediction"], ["/app/models", "AI Model Laboratory"], ["/app/experiments", "Experiment Tracker"]].map(([t, l]) => <Link key={t} to={t} className="w-fit hover:text-white">{l}</Link>)}</nav>
        <nav aria-label="Research" className="grid content-start gap-2 text-sm"><b className="text-white">Research</b>{[["/app/methodology", "Methodology"], ["/app/innovation", "Research Innovation Lab"], ["/app/reports", "Research Reports"], ["/app/about", "About Project"]].map(([t, l]) => <Link key={t} to={t} className="w-fit hover:text-white">{l}</Link>)}</nav>
      </div></footer>
    </div>
  );
}
