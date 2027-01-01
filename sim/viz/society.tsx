/** Gesellschaft als kleine Mehrfachdiagramme, dazu die Linie ohne Achsen. */
import { useState, type PointerEvent } from 'react';
import { WEEKS, clamp } from '../engine/core';
import type { World } from '../engine/types';
import { money, num } from './labels';
import { useWidth, type Base } from './shared';

type Sample = World['history'][number];
const METRICS: { key: Exclude<keyof Sample, 'week'>; label: string; max?: number; text: (v: number) => string }[] = [
  { key: 'avgMood', label: 'Mittlere Stimmung', max: 100, text: num },
  { key: 'avgStress', label: 'Mittlerer Stress', max: 100, text: num },
  { key: 'avgMoney', label: 'Mittleres Vermögen', text: money },
  { key: 'conflict', label: 'Konflikte', text: num },
  { key: 'powerGini', label: 'Ungleichheit der Macht', max: 1, text: (v) => `${num(v <= 1 ? v * 100 : v)} %` },
  { key: 'alive', label: 'Lebende Personen', text: num },
];

const path = (values: number[], lo: number, hi: number, w: number, h: number, pad: number) => {
  const x = (i: number) => (values.length < 2 ? w - pad : pad + (i / (values.length - 1)) * (w - pad * 2));
  const y = (v: number) => (hi === lo ? h / 2 : pad + (1 - (v - lo) / (hi - lo)) * (h - pad * 2));
  return { x, y, d: values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('') };
};

export function Sparkline({ values, width = 96, height = 28, label }: { values: number[]; width?: number; height?: number; label: string }) {
  const v = values.filter(Number.isFinite);
  if (!v.length) return <svg className="vz vz-spark" width={width} height={height} role="img" aria-label={`${label}: keine Werte`} />;
  // Mindestspanne, damit Rauschen nicht als Drama erscheint
  let lo = Math.min(...v); let hi = Math.max(...v);
  const span = Math.max(hi - lo, Math.abs(hi) * 0.1, 5);
  const mid = (lo + hi) / 2;
  lo = mid - span / 2; hi = mid + span / 2;
  const p = path(v, lo, hi, width, height, 4);
  return (
    <svg className="vz vz-spark" width={width} height={height} role="img" aria-label={`${label}: von ${num(v[0]!)} auf ${num(v[v.length - 1]!)}`}>
      {v.length > 1 && <path className="vz-line" d={p.d} />}
      <circle className="vz-dot" cx={p.x(v.length - 1)} cy={p.y(v[v.length - 1]!)} r={3} />
    </svg>
  );
}

function Multiple({ world, metric }: { world: World; metric: (typeof METRICS)[number] }) {
  const [wrap, width] = useWidth<HTMLDivElement>(240);
  const [at, setAt] = useState<number | null>(null);
  const rows = world.history;
  const v = rows.map((r) => r[metric.key]);
  const H = 64;
  const hi = metric.max === 100 ? 100 : Math.max(metric.max === 1 ? 0.5 : 1, ...v);
  const lo = Math.min(0, ...v);
  const p = path(v, lo, hi, width, H, 5);
  const i = at !== null && at < v.length ? at : v.length - 1;
  const year = (r: Sample) => world.startYear + Math.floor(r.week / WEEKS);
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    setAt(Math.round(clamp((e.clientX - b.left - 5) / Math.max(1, width - 10), 0, 1) * (v.length - 1)));
  };
  return (
    <figure ref={wrap}>
      <figcaption>{metric.label}</figcaption>
      <b className="vz-big">{metric.text(v[i]!)}</b>
      <small>{at !== null ? year(rows[i]!) : v.length > 1 ? `seit ${year(rows[0]!)}: ${v[i]! >= v[0]! ? '▲' : '▼'} ${metric.text(Math.abs(v[i]! - v[0]!))}` : 'Verlauf ab dem zweiten Jahr'}</small>
      <svg width={width} height={H} role="img" aria-label={`${metric.label}: ${metric.text(v[v.length - 1]!)}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        <line className="vz-grid" x1="0" x2={width} y1={H - 5} y2={H - 5} />
        {v.length > 1 && <><path className="vz-area" d={`${p.d}L${p.x(v.length - 1)},${H - 5}L${p.x(0)},${H - 5}Z`} /><path className="vz-line" d={p.d} /></>}
        {at !== null && <line className="vz-cross" x1={p.x(i)} x2={p.x(i)} y1="0" y2={H - 5} />}
        <circle className="vz-dot" cx={p.x(i)} cy={p.y(v[i]!)} r={4} />
      </svg>
    </figure>
  );
}

export function SocietyCharts({ world }: Base) {
  if (!world.history.length) return <p className="vz vz-empty">Die Gesellschaftswerte erscheinen, sobald Zeit vergeht.</p>;
  return <div className="vz vz-society">{METRICS.map((m) => <Multiple key={m.key} world={world} metric={m} />)}</div>;
}
