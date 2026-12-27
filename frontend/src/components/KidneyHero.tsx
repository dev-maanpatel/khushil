import { useMemo } from "react";

/** Kidney outline in local coordinates: lateral side at +x, hilum (the notch) at -x. */
const outline = (t: number, k = 1): [number, number] => {
  let d = Math.abs(((t - Math.PI + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  d = Math.min(d, 2 * Math.PI - d);
  return [k * (78 * Math.cos(t) + 50 * Math.exp((-d * d) / 0.2) + 6 * Math.sin(t) * Math.sin(t)), k * 126 * Math.sin(t)];
};
const path = (k = 1) => Array.from({ length: 121 }, (_, i) => outline((i / 120) * 2 * Math.PI, k)).map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("") + "Z";
const CALYX = [-1.18, -0.7, -0.23, 0.23, 0.7, 1.18];

/** Cross-section: cortex, medullary pyramids and collecting system. */
function Section() {
  return (
    <g>
      <path d={path()} fill="url(#cortex)" stroke="#5eead4" strokeOpacity={0.7} strokeWidth={1.6} />
      <path d={path(0.9)} fill="none" stroke="#f6b8a8" strokeOpacity={0.28} strokeWidth={5} />
      {CALYX.map((a) => {
        const [x, y] = outline(a, 0.83), [ax, ay] = outline(a - 0.19, 0.8), [bx, by] = outline(a + 0.19, 0.8), [px, py] = [x * 0.4 - 6, y * 0.52];
        return (
          <g key={a}>
            <path d={`M${ax} ${ay}Q${x * 1.05} ${y * 1.05} ${bx} ${by}L${px + 3} ${py + 3}Q${px - 3} ${py} ${px + 3} ${py - 3}Z`} fill="url(#pyramid)" stroke="#fda58f" strokeOpacity={0.35} />
            {[-0.1, 0, 0.1].map((d) => { const [lx, ly] = outline(a + d, 0.77); return <line key={d} x1={lx} y1={ly} x2={px + 6} y2={py} stroke="#ffd9cd" strokeOpacity={0.28} strokeWidth={0.8} />; })}
            <path d={`M${px} ${py}Q${px - 18} ${py * 0.75} -26 ${py * 0.18}`} fill="none" stroke="#fcd9a5" strokeWidth={7} strokeLinecap="round" />
          </g>
        );
      })}
      <path d="M-20 -20Q-4 0 -20 22Q-40 30 -52 40L-58 28Q-44 6 -48 -6Q-38 -18 -20 -20Z" fill="#fcd9a5" />
    </g>
  );
}

/** The same outline drawn as a network: the kidney as a model sees it, through data points. */
function Network() {
  const { nodes, edges } = useMemo(() => {
    let s = 11;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const nodes: [number, number][] = Array.from({ length: 26 }, (_, i) => outline((i / 26) * 2 * Math.PI, 0.97));
    for (let tries = 0; nodes.length < 74 && tries < 4000; tries++) {
      const p = outline(rnd() * 2 * Math.PI, Math.sqrt(rnd()) * 0.86);
      if (p[0] > -34 && nodes.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 17)) nodes.push(p);
    }
    const edges: [number, number][] = [];
    nodes.forEach((p, i) => nodes.map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1]), j]).sort((a, b) => a[0] - b[0]).slice(1, 5).forEach(([d, j]) => { if (i < j && d < 44) edges.push([i, j]); }));
    return { nodes, edges };
  }, []);
  return (
    <g>
      <path d={path()} fill="url(#net)" stroke="#5eead4" strokeOpacity={0.55} strokeWidth={1.2} />
      {edges.map(([a, b], i) => <line key={i} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} stroke="#38bdf8" strokeOpacity={0.36} strokeWidth={0.9} />)}
      {nodes.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i < 26 ? 1.9 : 2 + (i % 4) * 0.7} fill={i % 5 ? "#5eead4" : "#e0fbff"} style={i % 4 === 0 ? { animation: `pulse-node ${3 + (i % 5)}s ease-in-out ${i % 7}s infinite` } : undefined} />)}
    </g>
  );
}

export function KidneyHero({ indicators }: { indicators: { label: string; value: string }[] }) {
  const spots = [[0, 36], [420, 50], [20, 382]];
  return (
    <svg viewBox="0 0 560 520" className="h-auto w-full" role="img" aria-label="Two human kidneys. The left is shown in anatomical cross-section, the right as a network of data points.">
      <defs>
        <radialGradient id="cortex" cx="0.7" cy="0.35"><stop offset="0" stopColor="#d9705f" /><stop offset="0.65" stopColor="#a23f49" /><stop offset="1" stopColor="#5d2440" /></radialGradient>
        <linearGradient id="pyramid"><stop offset="0" stopColor="#8d2d3f" /><stop offset="1" stopColor="#c4584f" /></linearGradient>
        <radialGradient id="net"><stop offset="0" stopColor="#0f5f6b" stopOpacity={0.55} /><stop offset="1" stopColor="#0b2c42" stopOpacity={0.75} /></radialGradient>
        <radialGradient id="halo"><stop offset="0" stopColor="#14b8a6" stopOpacity={0.3} /><stop offset="1" stopColor="#14b8a6" stopOpacity={0} /></radialGradient>
        <linearGradient id="fade" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="0.75" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity={0} /></linearGradient>
        <mask id="down"><rect width="560" height="520" fill="url(#fade)" /></mask>
      </defs>
      <ellipse cx="280" cy="240" rx="280" ry="230" fill="url(#halo)" />
      <g mask="url(#down)" fill="none" strokeLinecap="round">
        <path d="M268 20V520" stroke="#b4485a" strokeWidth={17} /><path d="M296 20V520" stroke="#2f6fa8" strokeWidth={17} />
        <path d="M268 196Q234 200 196 214" stroke="#b4485a" strokeWidth={9} /><path d="M290 212Q240 222 198 232" stroke="#2f6fa8" strokeWidth={8} />
        <path d="M274 202Q330 206 372 226" stroke="#b4485a" strokeWidth={9} /><path d="M300 218Q340 226 372 244" stroke="#2f6fa8" strokeWidth={8} />
        <path d="M190 256Q222 300 226 380T244 520" stroke="#fcd9a5" strokeWidth={7} /><path d="M376 268Q342 312 336 390T320 520" stroke="#38bdf8" strokeOpacity={0.75} strokeWidth={2} strokeDasharray="2 9" />
      </g>
      <g transform="translate(142 224) rotate(9) scale(-1 1)"><Section /></g>
      <g transform="translate(424 236) rotate(-9)"><Network /></g>
      {indicators.slice(0, 3).map((d, i) => {
        const [x, y] = spots[i];
        return (
          <g key={d.label} transform={`translate(${x} ${y})`}>
            <rect width={138} height={46} rx={11} fill="#0b192b" fillOpacity={0.86} stroke="#2dd4bf" strokeOpacity={0.45} /><circle cx={16} cy={16} r={3.5} fill="#38bdf8" />
            <text x={27} y={20} fontSize={11.5} fill="#cbd8e6">{d.label}</text><text x={13} y={37} fontSize={12.5} fontWeight={700} fill="#fff">{d.value}</text>
          </g>
        );
      })}
    </svg>
  );
}
