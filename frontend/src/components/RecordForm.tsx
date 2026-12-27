import { useState } from "react";
import type { Attribute, Features, Schema } from "../lib/api";
import { Help, cx, inputClass } from "./ui";

/** Reads text into a number and reports the first problem, using the same limits as the API. */
export function check(a: Attribute, text: string): { value: number | null; error?: string } {
  if (!text.trim()) return { value: null };
  const v = Number(text);
  if (!Number.isFinite(v)) return { value: null, error: "Enter a number." };
  if (v < a.min || v > a.max) return { value: v, error: `Enter a value from ${a.min} to ${a.max.toLocaleString()}.` };
  return { value: v };
}

export function Field({ a, value, onChange, range, changed }: { a: Attribute; value: number | null | undefined; onChange: (v: number | null, error?: string) => void; range?: [number, number]; changed?: boolean }) {
  // Local text keeps partial input such as "1." while typing; outside changes (demo, reset) replace it.
  const [text, setText] = useState(value == null ? "" : String(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) { setSeen(value); if (check(a, text).value !== (value ?? null)) setText(value == null ? "" : String(value)); }
  const { error } = a.options ? { error: undefined } : check(a, text);
  const outside = !error && value != null && range && !a.options && (value < range[0] || value > range[1]);
  const id = `f-${a.key}`;
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5"><label htmlFor={id} className="text-[13px] font-medium">{a.label}</label><span className="text-bad" aria-hidden>*</span><Help text={a.description + (a.reference ? ` Typical adult reference: ${a.reference}. Laboratories differ.` : "")} /></div>
      {a.options ? (
        <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : +e.target.value)} className={cx(inputClass, value == null && "text-faint", changed && "border-ckd")}>
          <option value="">Not entered</option>{a.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <div className="relative">
          <input id={id} inputMode="decimal" autoComplete="off" placeholder="Not entered" value={text} aria-invalid={!!error} aria-describedby={`${id}-m`} className={cx(inputClass, "pr-24", error && "border-bad", changed && "border-ckd")}
            onChange={(e) => { setText(e.target.value); const r = check(a, e.target.value); setSeen(r.error ? value : r.value); onChange(r.error ? value ?? null : r.value, r.error); }} />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-faint">{a.unit}</span>
        </div>
      )}
      <p id={`${id}-m`} className={cx("mt-1 min-h-4 text-xs", error ? "text-bad" : outside ? "text-warn" : "text-faint")}>{error ?? (outside ? `Outside the training range (${range[0]} to ${range[1].toLocaleString()})` : "")}</p>
    </div>
  );
}

export function RecordPicker({ schema, onPick }: { schema: Schema; onPick: (f: Features) => void }) {
  return (
    <label className="block text-[13px] font-medium text-soft">Load a held-out record
      <select value="" onChange={(e) => e.target.value && onPick({ ...schema.examples[+e.target.value].features })} className={cx(inputClass, "mt-1")}>
        <option value="">Choose a demo example</option>{schema.examples.map((e, i) => <option key={e.name} value={i}>{e.name} (actual: {e.actual})</option>)}
      </select>
    </label>
  );
}
