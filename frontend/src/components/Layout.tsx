import { Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { BookOpen, Database, FileText, FlaskConical, Gauge, History, Info, LayoutDashboard, Menu, Microscope, Moon, Stethoscope, Sun, Waypoints, X } from "lucide-react";
import { useApp } from "../lib/state";
import { Loading, cx } from "./ui";

const NAV = [
  { to: "/app", label: "Overview", icon: LayoutDashboard, end: true }, { to: "/app/predict", label: "CKD Prediction", icon: Stethoscope, also: "/app/result" }, { to: "/app/dataset", label: "Dataset Explorer", icon: Database },
  { to: "/app/models", label: "AI Model Laboratory", icon: FlaskConical }, { to: "/app/explain", label: "Explainable AI", icon: Waypoints }, { to: "/app/reliability", label: "Reliability Analysis", icon: Gauge },
  { to: "/app/innovation", label: "Research Innovation Lab", icon: Microscope }, { to: "/app/experiments", label: "Experiment Tracker", icon: History }, { to: "/app/reports", label: "Research Reports", icon: FileText },
  { to: "/app/methodology", label: "Methodology", icon: BookOpen }, { to: "/app/about", label: "About Project", icon: Info },
];

export const Logo = ({ light }: { light?: boolean }) => (
  <Link to="/" className={cx("flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight", light && "text-white")}><img src="/favicon.svg" alt="" className="size-8" />RenalAI</Link>
);
export function ThemeToggle({ className }: { className?: string }) {
  const { dark, toggleTheme } = useApp();
  return <button onClick={toggleTheme} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} className={cx("grid size-10 place-items-center rounded-xl transition", className ?? "text-soft hover:bg-raised hover:text-ink")}>{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>;
}

export function Layout() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const current = NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to) || pathname === n.also));
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); document.title = `${current?.label ?? "Dashboard"} | RenalAI`; }, [pathname, current?.label]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", esc); return () => removeEventListener("keydown", esc);
  }, []);
  return (
    <div className="lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only z-50 rounded-lg bg-accent px-4 py-2 text-navy focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      {open && <div className="fixed inset-0 z-30 bg-navy/60 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={cx("fixed inset-y-0 left-0 z-40 flex w-66 flex-col border-r border-line bg-panel transition-[transform,visibility] lg:visible lg:sticky lg:top-0 lg:h-dvh lg:w-auto lg:translate-x-0", open ? "visible" : "invisible -translate-x-full")}>
        <div className="flex h-16 items-center justify-between px-5"><Logo /><button className="grid size-10 place-items-center rounded-xl text-soft lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)}><X className="size-5" /></button></div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV.map(({ to, label, icon: Icon }) => {
            const active = current?.to === to;
            return (
              <NavLink key={to} to={to} aria-current={active ? "page" : undefined} className={cx("relative mb-0.5 flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition", active ? "text-ink" : "text-soft hover:bg-raised hover:text-ink")}>
                {active && <motion.span layoutId="nav" className="absolute inset-0 rounded-xl bg-wash" transition={{ duration: 0.2 }} />}<Icon className={cx("relative size-4.5", active && "text-accent-ink")} /><span className="relative">{label}</span>
              </NavLink>);
          })}
        </nav>
        <p className="border-t border-line px-5 py-4 text-xs leading-snug text-faint">Academic research prototype. Not a medical diagnostic tool.</p>
      </aside>
      <div className="min-w-0">
        <div className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-2"><button className="grid size-10 place-items-center rounded-xl text-soft hover:bg-raised lg:hidden" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu className="size-5" /></button><span className="text-sm font-medium text-soft">{current?.label}</span></div>
          <div className="flex items-center gap-1"><a href="/docs" target="_blank" rel="noreferrer" className="rounded-xl px-3 py-2 text-sm font-medium text-soft hover:bg-raised hover:text-ink">API docs</a><ThemeToggle /></div>
        </div>
        <main id="main" ref={main} tabIndex={-1} className="mx-auto max-w-7xl px-4 py-7 outline-none sm:px-8"><Suspense fallback={<Loading label="Loading page" />}>
          <motion.div key={pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}><Outlet /></motion.div>
        </Suspense></main>
      </div>
    </div>
  );
}
