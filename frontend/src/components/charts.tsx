import { useMemo, useState, type ReactNode } from "react";
import type { Contribution, FeatureProfile, Xai } from "../lib/api";
import { num, signed } from "../lib/format";
import { cx } from "./ui";

/** Share of each class as one labelled bar. */
export function ClassBar({ ckd, notckd }: { ckd: number; notckd: number }) {
  const n = ckd + notckd;
  return (
    <div>
      <div className="flex h-9 gap-0.5 overflow-hidden rounded-lg" role="img" aria-label={`${ckd} CKD, ${notckd} not CKD`}><div style={{ width: `${(100 * ckd) / n}%`, background: "var(--ckd)" }} /><div className="flex-1" style={{ background: "var(--not)" }} /></div>
      <div className="mt-3 flex justify-between gap-4">
        {[["CKD", ckd, "var(--ckd)"], ["Not CKD", notckd, "var(--not)"]].map(([l, v, c]) => (
          <div key={l as string}><div className="flex items-center gap-2 text-[13px] text-soft"><span className="size-2.5 rounded-sm" style={{ background: c as string }} />{l}</div><div className="font-display text-xl font-bold">{v} <span className="text-sm font-medium text-faint">{((100 * (v as number)) / n).toFixed(1)}%</span></div></div>
        ))}
      </div>
    </div>
  );
}

/** Dot-and-interval comparison. Dots allow a zoomed axis, which bars would not. */
export function DotCompare({ rows, min, highlight }: { rows: { key: string; label: string; value: number | null; low?: number; high?: number }[]; min?: number; highlight?: string }) {
  const lo = min ?? Math.min(0.95, Math.floor(10 * Math.min(...rows.map((r) => r.low ?? r.value ?? 1)) - 0.001) / 10);
  const x = (v: number) => `${Math.max(0, Math.min(100, (100 * (v - lo)) / (1 - lo)))}%`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => lo + t * (1 - lo));
  return (
    <div>
      {rows.map((r) => (
        <div key={r.key} className="group grid grid-cols-[minmax(6.5rem,11rem)_1fr_3.2rem] items-center gap-3 py-1.5 text-[13px]" title={r.low != null ? `${r.label}: ${num(r.value)} (${num(r.low)} to ${num(r.high)})` : `${r.label}: ${num(r.value)}`}>
          <span className={cx("leading-tight", r.key === highlight ? "font-semibold text-ink" : "text-soft")}>{r.label}</span>
          <span className="relative h-6">
            <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
            {r.low != null && <span className="absolute top-1/2 h-1 -translate-y-1/2 rounded bg-faint/60" style={{ left: x(r.low), right: `calc(100% - ${x(r.high!)})` }} />}
            {r.value != null && <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-panel transition-transform group-hover:scale-125" style={{ left: x(r.value), background: r.key === highlight ? "var(--accent)" : "var(--s2)" }} />}
          </span>
          <b className="text-right tabular-nums">{num(r.value)}</b>
        </div>
      ))}
      <div className="grid grid-cols-[minmax(6.5rem,11rem)_1fr_3.2rem] gap-3 text-[11px] text-faint"><span /><span className="flex justify-between border-t border-line pt-1 tabular-nums">{ticks.map((t) => <span key={t}>{+t.toFixed(3)}</span>)}</span><span /></div>
    </div>
  );
}

/** Plain horizontal magnitude bars from zero. */
export function HBars({ rows, fmt = (v) => num(v), color = "var(--s1)", max }: { rows: { label: string; value: number; note?: string }[]; fmt?: (v: number) => string; color?: string; max?: number }) {
  const top = max ?? Math.max(...rows.map((r) => r.value), 1e-9);
  return (
    <div className="grid gap-1.5">{rows.map((r) => (
      <div key={r.label} title={r.note} className="grid grid-cols-[minmax(6.5rem,10.5rem)_1fr_3.4rem] items-center gap-3 rounded text-[13px] hover:bg-raised/60">
        <span className="leading-tight text-soft">{r.label}</span><span className="h-3.5"><span className="block h-full min-w-px rounded-r" style={{ width: `${(100 * r.value) / top}%`, background: color }} /></span><b className="text-right font-semibold tabular-nums">{fmt(r.value)}</b>
      </div>))}
    </div>
  );
}

/** Signed contributions around zero: orange pushes towards CKD, blue away from it. */
export function SignedBars({ items, limit = 10 }: { items: Contribution[]; limit?: number }) {
  const shown = items.slice(0, limit).filter((i) => Math.abs(i.contribution) > 1e-6);
  const top = Math.max(...shown.map((i) => Math.abs(i.contribution)), 1e-9);
  return (
    <div>
      <DirectionKey />
      <div className="mt-3 grid gap-1">{shown.map((i) => {
        const w = (50 * Math.abs(i.contribution)) / top, pos = i.contribution > 0;
        return (
          <div key={i.key} className="grid grid-cols-[minmax(7rem,11rem)_1fr_3.4rem] items-center gap-3 rounded py-0.5 text-[13px] hover:bg-raised/60">
            <span className="leading-tight">{i.label}<span className="block text-[11px] text-faint">{i.display}{i.imputed && " (filled in)"}</span></span>
            <span className="relative h-4"><span className="absolute -inset-y-1.5 left-1/2 w-px bg-faint/50" /><span className={cx("absolute h-full", pos ? "left-1/2 rounded-r" : "right-1/2 rounded-l")} style={{ width: `${w}%`, background: pos ? "var(--ckd)" : "var(--not)" }} /></span>
            <b className="text-right font-semibold tabular-nums">{signed(i.contribution)}</b>
          </div>);
      })}</div>
    </div>
  );
}
export const DirectionKey = () => (
  <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-soft"><span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-not" />Towards not CKD</span><span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-ckd" />Towards CKD</span></div>
);

/** SHAP waterfall from the average prediction to this record's prediction. */
export function Waterfall({ base, items, limit = 8 }: { base: number; items: Contribution[]; limit?: number }) {
  const lead = items.slice(0, limit).filter((i) => Math.abs(i.contribution) > 1e-6);
  const rest = items.reduce((s, i) => s + i.contribution, 0) - lead.reduce((s, i) => s + i.contribution, 0);
  let at = base;
  const steps = [...lead.map((i) => ({ label: i.label, sub: i.display, v: i.contribution })), { label: `Other ${items.length - lead.length} attributes`, sub: "", v: rest }].map((s) => ({ ...s, from: at, to: (at += s.v) }));
  const lo = Math.min(0, ...steps.map((s) => s.to)), hi = Math.max(1, ...steps.map((s) => s.to));
  const x = (v: number) => (100 * (v - lo)) / (hi - lo);
  const Row = ({ label, sub, children, value }: { label: string; sub?: string; children: ReactNode; value: string }) => (
    <div className="grid grid-cols-[minmax(7rem,11rem)_1fr_3.4rem] items-center gap-3 rounded py-0.5 text-[13px] hover:bg-raised/60"><span className="leading-tight">{label}{sub && <span className="block text-[11px] text-faint">{sub}</span>}</span><span className="relative h-5">{children}</span><b className="text-right font-semibold tabular-nums">{value}</b></div>
  );
  const End = ({ v }: { v: number }) => <span className="absolute -inset-y-0.5 w-0.5 bg-ink" style={{ left: `${x(v)}%` }} />;
  return (
    <div><DirectionKey /><div className="mt-3 grid gap-1">
      <Row label="Average prediction" sub="over 50 training records" value={`${(100 * base).toFixed(1)}%`}><End v={base} /></Row>
      {steps.map((s) => <Row key={s.label} label={s.label} sub={s.sub} value={signed(s.v)}><span className="absolute top-0.5 h-4 min-w-px rounded-sm" style={{ left: `${x(Math.min(s.from, s.to))}%`, width: `${x(Math.max(s.from, s.to)) - x(Math.min(s.from, s.to))}%`, background: s.v > 0 ? "var(--ckd)" : "var(--not)" }} /></Row>)}
      <Row label="This record" sub="predicted probability" value={`${(100 * at).toFixed(1)}%`}><End v={at} /></Row>
    </div></div>
  );
}

const ramp = (t: number) => `color-mix(in oklab, var(--s1) ${Math.round(100 * t)}%, var(--s3))`;
/** One dot per held-out record and attribute; the colour shows the attribute's own value from low to high. */
export function Beeswarm({ xai, limit = 10 }: { xai: Xai; limit?: number }) {
  const [hover, setHover] = useState<string>();
  const { rows, lo, hi } = useMemo(() => {
    const feats = xai.importance.slice(0, limit).filter((f) => f.shap > 1e-6);
    const all = feats.flatMap((f) => xai.values[f.key]);
    const lo = Math.min(0, ...all), hi = Math.max(0, ...all), span = hi - lo || 1;
    const rows = feats.map((f) => {
      const d = xai.data[f.key], a = Math.min(...d), b = Math.max(...d), stack = new Map<number, number>();
      const pts = xai.values[f.key].map((v, i) => ({ v, d: d[i], i })).sort((p, q) => p.v - q.v).map((p) => {
        const bin = Math.round((60 * (p.v - lo)) / span), k = stack.get(bin) ?? 0; stack.set(bin, k + 1);
        return { ...p, dy: Math.min(4, Math.ceil(k / 2)) * (k % 2 ? 3 : -3), t: (p.d - a) / (b - a || 1) };
      });
      return { ...f, pts };
    });
    return { rows, lo, hi };
  }, [xai, limit]);
  const W = 640, L = 168, R = 14, H = 34, x = (v: number) => L + ((W - L - R) * (v - lo)) / (hi - lo || 1);
  const height = rows.length * H + 34;
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full min-w-[520px]" role="img" aria-label="SHAP beeswarm plot">
        <line x1={x(0)} x2={x(0)} y1={4} y2={rows.length * H} stroke="var(--faint)" strokeWidth={1} />
        {rows.map((r, i) => (
          <g key={r.key} transform={`translate(0 ${i * H + H / 2})`}><line x1={L} x2={W - R} stroke="var(--line)" /><text x={L - 12} dy="0.35em" textAnchor="end" fontSize={12} fill="var(--soft)">{r.label}</text>
            {r.pts.map((p) => <circle key={p.i} cx={x(p.v)} cy={p.dy} r={3.4} fill={ramp(p.t)} stroke="var(--panel)" strokeWidth={0.6} onMouseEnter={() => setHover(`${r.label} = ${+p.d.toFixed(3)}, SHAP ${signed(p.v)} points, record actually ${xai.y[p.i] ? "CKD" : "not CKD"}`)} onMouseLeave={() => setHover(undefined)} />)}
          </g>
        ))}
        {[lo, 0, hi].filter((v, i) => i === 1 || Math.abs(v) > 0.02).map((v) => <text key={v} x={x(v)} y={rows.length * H + 14} textAnchor="middle" fontSize={11} fill="var(--faint)">{signed(v, 0)}</text>)}
        <text x={(L + W - R) / 2} y={height - 4} textAnchor="middle" fontSize={11} fill="var(--soft)">SHAP value, percentage points of predicted CKD probability</text>
      </svg>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-soft"><span className="flex items-center gap-2">Attribute value: low<span className="h-2 w-24 rounded" style={{ background: "linear-gradient(90deg in oklab, var(--s3), var(--s1))" }} />high</span><span aria-live="polite" className="min-h-4 text-ink">{hover}</span></div>
    </div>
  );
}

export function Heatmap({ keys, matrix, labels }: { keys: string[]; matrix: (number | null)[][]; labels: Record<string, string> }) {
  const [at, setAt] = useState<[number, number]>();
  const n = keys.length, S = 22, L = 44, color = (v: number | null) => v == null ? "transparent" : `color-mix(in oklab, ${v > 0 ? "var(--ckd)" : "var(--not)"} ${Math.round(100 * Math.abs(v))}%, var(--mid))`;
  return (
    <div>
      <div className="mb-3 flex min-h-6 flex-wrap items-center justify-between gap-3 text-[13px] text-soft">
        <span aria-live="polite">{at ? <><b className="text-ink">{labels[keys[at[0]]]}</b> and <b className="text-ink">{labels[keys[at[1]]]}</b>: r = <b className="text-ink">{num(matrix[at[0]][at[1]], 2)}</b></> : "Point at a cell to read the correlation."}</span>
        <span className="flex items-center gap-2 text-xs">−1<span className="h-2.5 w-32 rounded" style={{ background: "linear-gradient(90deg in oklab, var(--not), var(--mid), var(--ckd))" }} />+1</span>
      </div>
      <div className="overflow-x-auto"><svg viewBox={`0 0 ${L + n * S} ${L + n * S}`} className="mx-auto w-full max-w-3xl min-w-[540px]" role="img" aria-label="Correlation heatmap" onMouseLeave={() => setAt(undefined)}>
        {keys.map((k, i) => <g key={k} fontSize={9.5} fill={at?.includes(i) ? "var(--ink)" : "var(--faint)"}><text x={L - 6} y={L + i * S + S / 2} dy="0.35em" textAnchor="end">{k}</text><text transform={`translate(${L + i * S + S / 2} ${L - 6}) rotate(-60)`}>{k}</text></g>)}
        {matrix.map((row, i) => row.map((v, j) => <rect key={`${i}-${j}`} x={L + j * S} y={L + i * S} width={S - 1.5} height={S - 1.5} rx={3} fill={color(v)} stroke={at && at[0] === i && at[1] === j ? "var(--ink)" : "none"} onMouseEnter={() => setAt([i, j])} />))}
      </svg></div>
    </div>
  );
}

/** Box plot with 1.5 x IQR whiskers and individual outliers, each attribute on its own scale. */
export function BoxStrip({ f }: { f: FeatureProfile }) {
  const s = f.stats!;
  const span = s.max - s.min || 1, x = (v: number) => 6 + (308 * (v - s.min)) / span;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[13px]"><b className="font-semibold">{f.label}</b><span className="text-faint">{s.outlier_count} outlier{s.outlier_count === 1 ? "" : "s"}</span></div>
      <svg viewBox="0 0 320 34" className="mt-1 w-full" role="img" aria-label={`${f.label}: median ${s.median}, quartiles ${s.q1} to ${s.q3}`}>
        <title>{`Median ${s.median}, quartiles ${s.q1} to ${s.q3}, whiskers ${s.whisker_low} to ${s.whisker_high}`}</title>
        <line x1={x(s.whisker_low)} x2={x(s.whisker_high)} y1={17} y2={17} stroke="var(--faint)" strokeWidth={1.5} />{[s.whisker_low, s.whisker_high].map((v) => <line key={v} x1={x(v)} x2={x(v)} y1={11} y2={23} stroke="var(--faint)" strokeWidth={1.5} />)}
        <rect x={x(s.q1)} y={8} width={Math.max(2, x(s.q3) - x(s.q1))} height={18} rx={4} fill="var(--s1)" opacity={0.85} /><line x1={x(s.median)} x2={x(s.median)} y1={8} y2={26} stroke="var(--panel)" strokeWidth={2.5} />
        {s.outliers.map((o) => <circle key={o} cx={x(o)} cy={17} r={3} fill="none" stroke="var(--s3)" strokeWidth={1.5}><title>{o}</title></circle>)}
      </svg>
      <div className="flex justify-between text-[11px] text-faint tabular-nums"><span>{s.min.toLocaleString()}</span><span>median {s.median.toLocaleString()} {f.unit}</span><span>{s.max.toLocaleString()}</span></div>
    </div>
  );
}
