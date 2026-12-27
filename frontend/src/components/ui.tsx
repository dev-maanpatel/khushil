import { useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, Info, LoaderCircle, RotateCw } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import type { ApiError } from "../lib/api";
import { useApp } from "../lib/state";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const VARIANT = {
  primary: "bg-accent text-navy hover:brightness-110 shadow-card",
  outline: "border border-line bg-panel text-ink hover:border-accent",
  ghost: "text-soft hover:bg-raised hover:text-ink",
};
export const buttonClass = (v: keyof typeof VARIANT = "primary", extra = "") =>
  cx("inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:opacity-50", VARIANT[v], extra);
export function Button({ variant = "primary", busy, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; busy?: boolean }) {
  return <button type="button" {...p} disabled={busy || p.disabled} className={buttonClass(variant, className)}>{busy && <LoaderCircle className="size-4 animate-spin" />}{children}</button>;
}

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl"><h1 className="text-2xl sm:text-[1.75rem]">{title}</h1>{children && <p className="mt-2 text-soft">{children}</p>}</div>
      {actions && <div className="flex flex-wrap items-end gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ title, note, actions, children, className }: { title?: ReactNode; note?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("min-w-0 rounded-2xl border border-line bg-panel p-5 shadow-card", className)}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">{title && <h2 className="text-base">{title}</h2>}{note && <p className="mt-1 text-[13px] leading-snug text-faint">{note}</p>}</div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, note, icon }: { label: string; value: ReactNode; note?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-panel p-4 shadow-card">
      <div className="flex items-center justify-between gap-2 text-[13px] text-soft">{label}<span className="text-accent-ink [&>svg]:size-4">{icon}</span></div>
      <div className="mt-2 font-display text-2xl leading-tight font-bold break-words">{value}</div>
      {note && <div className="mt-1 text-xs text-faint">{note}</div>}
    </div>
  );
}

export function Badge({ tone = "plain", children }: { tone?: "plain" | "accent" | "good" | "warn" | "bad"; children: ReactNode }) {
  const t = { plain: "bg-raised text-soft", accent: "bg-wash text-accent-ink", good: "bg-wash text-good", warn: "bg-warn-wash text-warn", bad: "bg-bad-wash text-bad" }[tone];
  return <span className={cx("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap", t)}>{children}</span>;
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "bad" | "good"; title?: string; children: ReactNode }) {
  const [box, Icon] = { info: ["border-line bg-raised", Info], warn: ["border-warn/40 bg-warn-wash", AlertTriangle], bad: ["border-bad/40 bg-bad-wash", AlertTriangle], good: ["border-accent/40 bg-wash", CheckCircle2] }[tone] as [string, typeof Info];
  const ink = { info: "text-cyan-ink", warn: "text-warn", bad: "text-bad", good: "text-good" }[tone];
  return (
    <div role={tone === "bad" ? "alert" : undefined} className={cx("flex gap-3 rounded-xl border px-4 py-3 text-sm", box)}>
      <Icon className={cx("mt-0.5 size-4 shrink-0", ink)} aria-hidden /><div className="min-w-0">{title && <strong className="block font-semibold">{title}</strong>}<div className="text-soft">{children}</div></div>
    </div>
  );
}

export function ErrorBox({ error, retry }: { error: ApiError | Error; retry?: () => void }) {
  const details = (error as ApiError).details ?? [];
  return (
    <Notice tone="bad" title={error.message}>
      {details.length > 0 && <ul className="list-disc pl-4">{details.map((d) => <li key={d}>{d}</li>)}</ul>}
      {retry && <button onClick={retry} className="mt-1 inline-flex items-center gap-1.5 font-semibold text-ink underline underline-offset-4"><RotateCw className="size-3.5" />Try again</button>}
    </Notice>
  );
}
export const Loading = ({ label = "Loading results" }: { label?: string }) => (
  <div role="status" className="grid gap-4" aria-label={label}>
    <div className="flex items-center gap-2 text-sm text-soft"><LoaderCircle className="size-4 animate-spin text-accent-ink" />{label}</div>
    <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-raised" />)}</div>
    <div className="h-64 animate-pulse rounded-2xl bg-raised" />
  </div>
);
export const Empty = ({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) => (
  <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed border-line px-6 py-12 text-center [&>svg]:size-8 [&>svg]:text-faint">{icon}<h3 className="text-base">{title}</h3><div className="max-w-md text-sm text-soft">{children}</div></div>
);

export function Tabs({ items }: { items: { label: string; content: ReactNode }[] }) {
  const [at, setAt] = useState(0);
  const id = useId();
  const move = (d: number) => { const n = (at + d + items.length) % items.length; setAt(n); document.getElementById(`${id}-t${n}`)?.focus(); };
  return (
    <div>
      <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none]">
        {items.map((t, i) => (
          <button key={t.label} id={`${id}-t${i}`} role="tab" aria-selected={i === at} aria-controls={`${id}-p`} tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}
            onKeyDown={(e) => { if (e.key === "ArrowRight") move(1); if (e.key === "ArrowLeft") move(-1); }}
            className={cx("relative shrink-0 px-3 py-2.5 text-sm font-medium transition -outline-offset-2", i === at ? "text-ink" : "text-faint hover:text-ink")}>
            {t.label}{i === at && <motion.span layoutId={`${id}-bar`} className="absolute inset-x-2 -bottom-px h-0.5 rounded bg-accent" />}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={at} id={`${id}-p`} role="tabpanel" aria-labelledby={`${id}-t${at}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>{items[at].content}</motion.div>
      </AnimatePresence>
    </div>
  );
}

export const inputClass = "min-h-10 w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm text-ink transition placeholder:text-faint hover:border-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";
export function Select({ label, value, onChange, options, className }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string }) {
  return (
    <label className={cx("block text-[13px] font-medium text-soft", className)}>{label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cx(inputClass, "mt-1")}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
    </label>
  );
}
export function ModelSelect({ value, onChange, className = "w-56" }: { value: string; onChange: (m: string) => void; className?: string }) {
  const { schema } = useApp();
  return <Select label="Model" className={className} value={value} onChange={onChange} options={(schema?.models ?? []).map((m) => ({ value: m.key, label: m.label + (m.key === schema?.selected ? " (selected)" : "") }))} />;
}
export function Slider({ label, value, onChange, min, max, step, display }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; display?: string }) {
  return (
    <label className="block text-[13px] font-medium text-soft"><span className="flex justify-between gap-3">{label}<output className="text-ink tabular-nums">{display ?? value}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="mt-2 w-full accent-[var(--accent)]" />
    </label>
  );
}
export function Help({ text }: { text: string }) {
  const id = useId();
  return (
    <span className="group relative inline-flex">
      <button type="button" aria-describedby={id} aria-label="More information" className="rounded text-faint hover:text-ink"><CircleHelp className="size-3.5" /></button>
      <span role="tooltip" id={id} className="pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-2 w-56 -translate-x-1/2 rounded-lg border border-line bg-raised px-3 py-2 text-xs leading-snug font-normal text-ink opacity-0 shadow-card transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">{text}</span>
    </span>
  );
}

export function DataTable({ head, rows, caption, compact }: { head: ReactNode[]; rows: ReactNode[][]; caption?: string; compact?: boolean }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption ?? "Data table"}>
      <table className="w-full border-collapse text-left text-[13px]">
        <thead><tr>{head.map((h, i) => <th key={i} scope="col" className="border-b border-line px-3 py-2 font-semibold whitespace-nowrap text-soft first:pl-0">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line/60 last:border-0 hover:bg-raised/50">{r.map((c, j) => <td key={j} className={cx("px-3 first:pl-0", compact ? "py-1.5 whitespace-nowrap" : "py-2.5")}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
export const TableView = (p: Parameters<typeof DataTable>[0]) => (
  <details className="mt-4 text-sm"><summary className="w-fit font-medium text-accent-ink">Show as table</summary><div className="mt-3"><DataTable compact {...p} /></div></details>
);
export const SimulatedBadge = () => <Badge tone="warn"><AlertTriangle className="size-3" />Simulated, not real patients</Badge>;
