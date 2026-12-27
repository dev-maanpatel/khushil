import { useCallback, useEffect, useState } from "react";

export type Features = Record<string, number | null>;
export type Attribute = {
  key: string; label: string; section: string; kind: "numeric" | "ordinal" | "binary"; unit: string | null; min: number; max: number; step: number | null;
  options: { value: number; label: string }[] | null; description: string; reference: string | null;
};
export type LabParam = { name: string; type: "int" | "float"; min: number; max: number; default: number };
export type Schema = {
  sections: Record<string, string>; attributes: Attribute[]; ranges: Record<string, [number, number]>; selected: string; references: string[]; limitations: string[];
  examples: { name: string; actual: string; features: Features }[]; models: { key: string; label: string; core: boolean; summary: string }[]; lab_params: Record<string, LabParam[]>;
};
export type Metrics = Record<string, number | null>;
export type CV = Record<string, { mean: number; sd: number }>;
export type Experiment = {
  id: string; created: string; kind: "benchmark" | "replication" | "lab"; model: string; dataset_version: string; dataset_hash: string; preprocessing: Record<string, string>;
  seed: number; params: Record<string, unknown>; metrics: Metrics; evaluation: string; notes: string;
};
export type Finding = { title: string; text: string };
export type Overview = {
  records: number; features: number; class_counts: { ckd: number; notckd: number }; trained_models: number; experiments: number; recent: Experiment[]; selected: string;
  selected_label: string; trained_at: string; test_n: number; selected_metrics: Metrics; selected_cv: CV; importance: Importance[]; findings: Finding[];
  models: { key: string; label: string; core: boolean; test: Metrics; cv: CV }[];
};
export type Importance = { key: string; label: string; shap: number; lime: number };
export type Bin = { bin: string; count: number; ckd?: number; notckd?: number };
export type FeatureProfile = {
  key: string; label: string; kind: string; unit: string | null; missing: number; missing_pct: number; unique: number; histogram: Bin[]; missing_ckd_pct?: number | null; missing_notckd_pct?: number | null;
  stats?: { mean: number; std: number; min: number; q1: number; median: number; q3: number; max: number; whisker_low: number; whisker_high: number; outlier_count: number; outliers: number[] };
};
export type Profile = {
  rows: number; feature_count: number; columns: number; has_target: boolean; class_counts: { ckd: number; notckd: number } | null; types: Record<string, number>; missing_cells: number;
  missing_pct: number; complete_rows: number; duplicate_rows: number; features: FeatureProfile[]; correlation: { keys: string[]; matrix: (number | null)[][] };
  quality: { level: string; title: string; text: string }[];
};
export type Confusion = { tp: number; fn: number; fp: number; tn: number };
export type Dataset = {
  name: string; version: string; hash: string; source: string | null; profile: Profile; preview: { columns: string[]; rows: string[][] };
  shortcut: { missingness_auc: number; missingness_auc_sd: number; single: { key: string; label: string; auc: number; n: number }[] } | null;
  evaluation?: { model_label: string; n: number; overlap: number; metrics: Metrics; confusion: Confusion } | null;
};
export type Curves = { roc: { fpr: number; tpr: number }[]; pr: { recall: number; precision: number }[] };
export type Calibration = { bins: { bin: string; predicted: number; observed: number; n: number }[]; ece: number; brier: number };
export type Band = { name: string; low: number; high: number; n: number; ckd: number; observed: number | null; ci: [number, number] | null };
export type Threshold = Confusion & { threshold: number; recall: number; specificity: number; precision: number | null; f1: number; accuracy: number };
export type Subgroup = Confusion & {
  family: string; group: string; n: number; ckd: number; notckd: number; recall: number | null; specificity: number | null; fpr: number | null; fnr: number | null;
  recall_ci: [number, number] | null; specificity_ci: [number, number] | null; small: boolean;
};
export type ModelResult = {
  label: string; core: boolean; params: Record<string, unknown>; preprocessing: Record<string, string>; cv: CV; test: Metrics; test_ci: Record<string, [number, number] | null>;
  confusion: Confusion; curves: Curves; oof_metrics: Metrics; oof_confusion: Confusion; oof_curves: Curves; configurations: number; tuning_seconds: number; fit_seconds: number;
  reliability: { oof: Calibration; test: Calibration; thresholds: Threshold[]; bands: Band[] }; fairness: { oof: Subgroup[]; test: Subgroup[] };
};
export type Robust = { level: number; model: string; repeats: number } & Record<string, number>;
export type Results = {
  trained_at: string; seed: number; dataset: { version: string; hash: string; rows: number; train: number; test: number; train_ckd: number; test_ckd: number }; selected: string; eligible: string[];
  selection_rule: string; models: Record<string, ModelResult>; robustness: Robust[]; summaries: Record<string, string>;
  replication: Record<string, { label: string; params: Record<string, unknown>; claimed: Record<string, number>; measured: Metrics; confusion: Confusion; cv: CV }>;
};
export type Contribution = { key: string; label: string; value: number; display: string; contribution: number; imputed: boolean };
export type Prediction = {
  model: string; model_label: string; probability: number; predicted: string; threshold: number; band: Band; missing: { key: string; label: string; filled_with: string }[];
  outside_training_range: { key: string; label: string; display: string; range: [number, number] }[]; inputs: { key: string; label: string; display: string }[]; disclaimer: string;
  shap: { base: number; items: Contribution[]; sentences: string[] }; lime: { r2: number; items: Contribution[] };
};
export type Xai = {
  model: string; model_label: string; base: number; n: number; y: number[]; importance: Importance[]; values: Record<string, number[]>; data: Record<string, number[]>;
  missing: Record<string, boolean[]>; consistency_n: number;
};
type MeanSd = { mean: number; sd: number };
export type Cohort = { model: string; label: string; n: number; overlap: MeanSd; rank_correlation: MeanSd; sign_agreement: MeanSd; stability: MeanSd; lime_reseed: MeanSd; lime_r2: MeanSd; score: MeanSd };
export type Consistency = {
  score: number; overlap: number; rank_correlation: number; sign_agreement: number; stability: number; shap_stability: number; lime_stability: number; lime_reseed: number; lime_r2: number;
  random_overlap: number; perturbed_probability: [number, number]; noise: number; repeats: number; notes: string[];
  table: { key: string; label: string; shap: number; lime: number; shap_rank: number; lime_rank: number }[];
};
export type Drift = {
  kind: string; magnitude: number; before: Metrics; after: Metrics; changed: number; n: number; notes: string[];
  features: { key: string; label: string; psi: number; level: string; ks: number; wasserstein_sd: number; mean_before: number; mean_after: number; histogram: { bin: string; baseline: number; shifted: number }[] }[];
  curve: { magnitude: number; mean_probability: number; recall: number; specificity: number; balanced_accuracy: number; brier: number }[];
};
export type WhatIf = {
  original: { probability: number; predicted: string }; modified: { probability: number; predicted: string }; changes: { key: string; label: string; before: string; after: string }[];
  contributions: { key: string; label: string; original: number; modified: number }[];
};
export type ReportRow = { id: string; created: string; filename: string; size: number; trained_at: string };

export class ApiError extends Error {
  constructor(message: string, public details: string[] = [], public fields: Record<string, string> = {}) { super(message); }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError("The RenalAI server cannot be reached. Check that the backend is running on port 8000.");
  }
  if (res.ok) return res.json();
  const body = await res.json().catch(() => null);
  const d = body?.detail;
  if (typeof d === "string") throw new ApiError(d, body.problems ?? []);
  if (Array.isArray(d)) throw new ApiError("Some values are not valid.", d.map((e) => `${e.loc?.at(-1)}: ${e.msg}`));
  if (d?.message) {
    const errors: { field: string; message: string }[] = d.errors ?? [];
    throw new ApiError(d.message, errors.map((e) => e.message), Object.fromEntries(errors.map((e) => [e.field, e.message])));
  }
  throw new ApiError(res.status >= 500 ? "The server could not be reached or hit an error. Check that the backend is running." : `Request failed (${res.status}).`);
}
export const send = <T,>(path: string, body: unknown, method = "POST") =>
  request<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const cache = new Map<string, unknown>();
/** Load once and keep in memory for the session; `reload` bypasses the cache. */
export function useApi<T>(path: string | null, keep = true) {
  const [state, set] = useState<{ path: string | null; data?: T; error?: ApiError }>(() => ({ path, data: path && keep ? (cache.get(path) as T) : undefined }));
  const load = useCallback(async (fresh = false) => {
    if (!path) return;
    if (!fresh && keep && cache.has(path)) return set({ path, data: cache.get(path) as T });
    try {
      const data = await request<T>(path);
      if (keep) cache.set(path, data);
      set({ path, data });
    } catch (e) { set({ path, error: e as ApiError }); }
  }, [path, keep]);
  useEffect(() => { load(); }, [load]);
  const current = state.path === path ? state : { data: undefined, error: undefined };
  return { data: current.data, error: current.error, loading: !!path && !current.data && !current.error, reload: () => load(true) };
}
export const forget = (path: string) => cache.delete(path);

/** Run an action with loading and error state. */
export function useAction<A extends unknown[], T>(fn: (...a: A) => Promise<T>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  const [data, setData] = useState<T>();
  const run = async (...a: A) => {
    setBusy(true); setError(undefined);
    try { const r = await fn(...a); setData(r); return r; }
    catch (e) { setError(e instanceof ApiError ? e : new ApiError(String(e))); }
    finally { setBusy(false); }
  };
  return { run, busy, error, data, setData, setError };
}
