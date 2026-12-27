import { lazy, StrictMode, Suspense, Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import "./index.css";
import { AppProvider } from "./lib/state";
import { Layout } from "./components/Layout";
import { ErrorBox, Loading } from "./components/ui";
import Landing from "./pages/Landing";

const Overview = lazy(() => import("./pages/Overview")), Predict = lazy(() => import("./pages/Predict")), Result = lazy(() => import("./pages/Result"));
const Dataset = lazy(() => import("./pages/Dataset")), Models = lazy(() => import("./pages/Models")), Explain = lazy(() => import("./pages/Explain"));
const Reliability = lazy(() => import("./pages/Reliability")), Innovation = lazy(() => import("./pages/Innovation")), Experiments = lazy(() => import("./pages/Experiments"));
const Reports = lazy(() => import("./pages/Reports")), Methodology = lazy(() => import("./pages/Methodology")), About = lazy(() => import("./pages/About"));

class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() { return this.state.error ? <div className="mx-auto max-w-xl p-8"><ErrorBox error={new Error(`This page failed to display: ${this.state.error.message}`)} retry={() => location.reload()} /></div> : this.props.children; }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode><Boundary><MotionConfig reducedMotion="user"><AppProvider><BrowserRouter><Suspense fallback={<div className="p-8"><Loading label="Loading page" /></div>}>
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/app" element={<Layout />}>
        <Route index element={<Overview />} /><Route path="predict" element={<Predict />} /><Route path="result" element={<Result />} /><Route path="dataset" element={<Dataset />} />
        <Route path="models" element={<Models />} /><Route path="explain" element={<Explain />} /><Route path="reliability" element={<Reliability />} /><Route path="innovation" element={<Innovation />} />
        <Route path="experiments" element={<Experiments />} /><Route path="reports" element={<Reports />} /><Route path="methodology" element={<Methodology />} /><Route path="about" element={<About />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Suspense></BrowserRouter></AppProvider></MotionConfig></Boundary></StrictMode>,
);
