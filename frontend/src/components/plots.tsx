import type { ReactElement, ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import type { Curves, Xai } from "../lib/api";
import { MODEL_COLOR, MODEL_LABEL, num } from "../lib/format";

const grid = <CartesianGrid stroke="var(--line)" strokeDasharray="0" vertical={false} />;
const axis = { stroke: "var(--line)", tickLine: false, tick: { fill: "var(--faint)", fontSize: 11 } } as const;
const name = (value: string, dy = 0) => ({ value, position: "insideBottom" as const, offset: -2 + dy, fill: "var(--soft)", fontSize: 12 });
const legend = <Legend verticalAlign="top" align="left" height={32} iconType="plainline" iconSize={14} formatter={(v) => <span className="text-[13px] text-soft">{v}</span>} />;

type TipProps = { active?: boolean; label?: ReactNode; payload?: { name?: string; value?: number | string; color?: string; payload?: Record<string, unknown> }[]; fmt?: (v: number) => string; title?: string; extra?: (p: Record<string, unknown>) => ReactNode };
function Tip({ active, label, payload, fmt = (v) => num(v), title, extra }: TipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-raised px-3 py-2 text-xs shadow-card">
      <div className="mb-1 font-semibold text-ink">{title} {typeof label === "number" ? +label.toFixed(3) : label}</div>
      {payload.map((p, i) => <div key={i} className="flex items-center gap-2 text-soft"><span className="h-0.5 w-3" style={{ background: p.color }} />{p.name}<b className="ml-auto pl-3 text-ink tabular-nums">{typeof p.value === "number" ? fmt(p.value) : p.value}</b></div>)}
      {extra && payload[0].payload && <div className="mt-1 text-faint">{extra(payload[0].payload)}</div>}
    </div>
  );
}
const Frame = ({ h = 280, children }: { h?: number; children: ReactElement }) => <div style={{ height: h }}><ResponsiveContainer width="100%" height="100%" minWidth={0}>{children}</ResponsiveContainer></div>;

export function Dependence({ xai, feature, label, unit }: { xai: Xai; feature: string; label: string; unit: string | null }) {
  const pts = xai.values[feature].map((v, i) => ({ x: xai.data[feature][i], y: 100 * v, ckd: xai.y[i] === 1, missing: xai.missing[feature][i] }));
  const groups: [string, string, typeof pts][] = [["Actual CKD", "var(--ckd)", pts.filter((p) => p.ckd && !p.missing)], ["Actual not CKD", "var(--not)", pts.filter((p) => !p.ckd && !p.missing)], ["Value was filled in", "var(--faint)", pts.filter((p) => p.missing)]];
  return (
    <Frame h={340}><ComposedChart margin={{ top: 4, right: 12, bottom: 20, left: 4 }}>
      <CartesianGrid stroke="var(--line)" /><XAxis type="number" dataKey="x" domain={["dataMin", "dataMax"]} {...axis} tickFormatter={(v) => `${+v.toFixed(3)}`} label={name(unit ? `${label} (${unit})` : label, -12)} />
      <YAxis type="number" dataKey="y" {...axis} width={44} tickFormatter={(v) => `${v}`} label={{ value: "SHAP (points)", angle: -90, position: "insideLeft", fill: "var(--soft)", fontSize: 12, style: { textAnchor: "middle" } }} />
      <ReferenceLine y={0} stroke="var(--faint)" /><Tooltip content={<Tip fmt={(v) => `${+v.toFixed(2)}`} title={label} label="" />} />
      {legend}{groups.filter((g) => g[2].length).map(([n, c, d]) => <Scatter key={n} name={n} data={d} dataKey="y" fill={c} stroke="var(--panel)" legendType="circle" isAnimationActive={false} />)}
    </ComposedChart></Frame>
  );
}

/** ROC or precision-recall curves for the five core models. */
export function CurveChart({ models, kind, zoom }: { models: Record<string, Curves>; kind: "roc" | "pr"; zoom?: boolean }) {
  const [xk, yk, xl, yl] = kind === "roc" ? ["fpr", "tpr", "False positive rate", "True positive rate"] : ["recall", "precision", "Recall", "Precision"];
  const dx: [number, number] = zoom ? (kind === "roc" ? [0, 0.2] : [0.8, 1]) : [0, 1], dy: [number, number] = zoom ? [0.8, 1] : [0, 1];
  return (
    <Frame h={360}><ComposedChart margin={{ top: 4, right: 14, bottom: 20, left: 4 }}>
      <CartesianGrid stroke="var(--line)" /><XAxis type="number" dataKey={xk} domain={dx} allowDataOverflow {...axis} label={name(xl, -12)} /><YAxis type="number" domain={dy} allowDataOverflow {...axis} width={44} label={{ value: yl, angle: -90, position: "insideLeft", fill: "var(--soft)", fontSize: 12, style: { textAnchor: "middle" } }} />
      {legend}{kind === "roc" && !zoom && <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="var(--faint)" strokeDasharray="4 4" />}
      {Object.entries(models).map(([m, c]) => <Line key={m} data={c[kind] as object[]} dataKey={yk} name={MODEL_LABEL[m]} stroke={MODEL_COLOR[m]} strokeWidth={2} dot={false} isAnimationActive={false} type="linear" />)}
      <Tooltip content={<Tip title={xl} />} />
    </ComposedChart></Frame>
  );
}

export function Lines({ data, x, series, xLabel, h = 300, domain = [0, 1], xFmt, fmt }: { data: object[]; x: string; series: { key: string; label: string; color: string }[]; xLabel: string; h?: number; domain?: [number | "auto", number | "auto"]; xFmt?: (v: number) => string; fmt?: (v: number) => string }) {
  return (
    <Frame h={h}><LineChart data={data} margin={{ top: 4, right: 14, bottom: 20, left: 0 }}>
      {grid}<XAxis dataKey={x} type="number" domain={["dataMin", "dataMax"]} {...axis} tickFormatter={xFmt} label={name(xLabel, -12)} /><YAxis domain={domain} {...axis} width={44} tickFormatter={(v) => `${+v.toFixed(3)}`} />
      <Tooltip content={<Tip title={xLabel} fmt={fmt} />} cursor={{ stroke: "var(--faint)" }} />{series.length > 1 && legend}
      {series.map((s) => <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={{ r: 3, fill: s.color, strokeWidth: 0 }} isAnimationActive={false} />)}
    </LineChart></Frame>
  );
}

export function CalibrationChart({ bins }: { bins: { bin: string; predicted: number; observed: number; n: number }[] }) {
  return (
    <Frame h={330}><ComposedChart data={bins} margin={{ top: 10, right: 14, bottom: 20, left: 4 }}>
      <CartesianGrid stroke="var(--line)" /><XAxis type="number" dataKey="predicted" domain={[0, 1]} {...axis} label={name("Mean predicted probability", -12)} /><YAxis domain={[0, 1]} {...axis} width={44} label={{ value: "Observed CKD share", angle: -90, position: "insideLeft", fill: "var(--soft)", fontSize: 12, style: { textAnchor: "middle" } }} />
      <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="var(--faint)" strokeDasharray="4 4" />
      <Tooltip content={<Tip title="Mean predicted" extra={(p) => `${p.n} records in bin ${p.bin}`} />} /><Line dataKey="observed" name="Observed share" stroke="var(--s1)" strokeWidth={2} dot={{ r: 5, fill: "var(--s1)", stroke: "var(--panel)", strokeWidth: 2 }} isAnimationActive={false} />
    </ComposedChart></Frame>
  );
}

export function Histogram({ data, series, h = 170, stacked }: { data: object[]; series: { key: string; label: string; color: string }[]; h?: number; stacked?: boolean }) {
  return (
    <Frame h={h}><BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -18 }} barGap={2} barCategoryGap={stacked ? 2 : "18%"}>
      {grid}<XAxis dataKey="bin" {...axis} interval="preserveStartEnd" minTickGap={12} /><YAxis {...axis} allowDecimals={false} />
      <Tooltip content={<Tip fmt={(v) => `${v}`} />} cursor={{ fill: "var(--raised)" }} />
      {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId={stacked ? "a" : undefined} stroke="var(--panel)" strokeWidth={stacked ? 1 : 0} radius={!stacked || i === series.length - 1 ? [3, 3, 0, 0] : 0} isAnimationActive={false} />)}
    </BarChart></Frame>
  );
}

