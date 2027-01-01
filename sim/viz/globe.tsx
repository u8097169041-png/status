/** Die ganze Welt (GlobeView) und die Machtskala von einem Menschen bis über die Menschheit (MightScale). */
import { useState, type PointerEvent } from 'react';
import { WEEKS, clamp, yearOf } from '../engine/core';
import type { World } from '../engine/types';
import { num, yearsOld } from './labels';
import { niceTicks, useWidth, type Base } from './shared';

export { MightScale } from './might';

const dec = (v: number, d = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const billions = (v: number, d = 2) => (v >= 1e9 ? `${dec(v / 1e9, d)} Mrd.` : `${dec(v / 1e6, 0)} Mio.`);

/** Weltbevölkerung über die Jahre; eine Reihe, daher ohne Legende. */
function PopulationChart({ world }: { world: World }) {
  const [wrap, width] = useWidth<HTMLDivElement>(640);
  const [at, setAt] = useState<number | null>(null);
  const pts = [...world.globe.history.map((h) => ({ week: h.week, v: h.population }))];
  if (world.week > (pts[pts.length - 1]?.week ?? 0)) pts.push({ week: world.week, v: world.globe.population });
  if (pts.length < 2) return <p className="vz-note">Der Verlauf der Weltbevölkerung entsteht mit dem ersten Jahr.</p>;
  const height = 180, left = 62, right = 10, top = 10, bottom = 24;
  const plotW = Math.max(60, width - left - right), plotH = height - top - bottom;
  const min = Math.min(...pts.map((p) => p.v)), max = Math.max(...pts.map((p) => p.v));
  const pad = Math.max((max - min) * 0.15, max * 0.02);
  const ticks = niceTicks(Math.max(0, min - pad), max + pad, 3);
  const lo = ticks[0]!, hi = ticks[ticks.length - 1]!;
  const x0 = pts[0]!.week, x1 = pts[pts.length - 1]!.week;
  const x = (w: number) => left + ((w - x0) / (x1 - x0)) * plotW;
  const y = (v: number) => top + (1 - (v - lo) / (hi - lo || 1)) * plotH;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.week).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const w = x0 + ((e.clientX - e.currentTarget.getBoundingClientRect().left - left) / plotW) * (x1 - x0);
    setAt(pts.reduce((b, p, i) => (Math.abs(p.week - w) < Math.abs(pts[b]!.week - w) ? i : b), 0));
  };
  const cur = pts[at ?? pts.length - 1]!;
  const year = (w: number) => yearOf(world, w);
  return (
    <div className="vz-chart" ref={wrap}>
      <p className="vz-note" aria-live="polite">{year(cur.week)}: <b>{billions(cur.v)}</b></p>
      <svg width={width} height={height} role="img" aria-label={`Weltbevölkerung von ${year(x0)} bis ${year(x1)}: von ${billions(pts[0]!.v)} auf ${billions(world.globe.population)}.`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        {ticks.map((t) => (
          <g key={t}><line className="vz-grid" x1={left} x2={left + plotW} y1={y(t)} y2={y(t)} /><text className="vz-axis" x={left - 7} y={y(t)} dy="0.35em" textAnchor="end">{t === 0 ? '0' : billions(t, hi - lo < 2e9 ? 2 : 1)}</text></g>
        ))}
        <path className="vz-area" d={`${line}L${x(x1)},${top + plotH}L${left},${top + plotH}Z`} />
        <path className="vz-line" d={line} />
        <circle className="vz-dot" cx={x(cur.week)} cy={y(cur.v)} r={4.5} />
        {[x0, (x0 + x1) / 2, x1].map((w, i) => <text key={i} className="vz-axis" x={x(w)} y={height - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{year(w)}</text>)}
      </svg>
    </div>
  );
}

function Meter({ value, bad }: { value: number; bad?: boolean }) {
  return <span className={`vz-track${bad ? ' is-bad' : ''}`}><i style={{ width: `${clamp(value)}%` }} /></span>;
}
const tensionWord = (v: number) => (v < 25 ? 'ruhig' : v < 45 ? 'angespannt' : v < 70 ? 'gefährlich' : 'am Abgrund');
const stabilityWord = (v: number) => (v < 30 ? 'zerrüttet' : v < 50 ? 'unruhig' : v < 70 ? 'stabil' : 'sehr stabil');
const warWord = (v: number) => (v >= 55 ? 'Krieg' : v >= 20 ? 'Konflikte' : '');

export function GlobeView({ world }: Base) {
  const g = world.globe;
  const start = g.history[0]?.population ?? g.population;
  const growth = ((g.population - start) / start) * 100;
  const biggest = Math.max(...g.regions.map((r) => r.population), 1);
  const ruler = g.rulerId ? world.people[g.rulerId] : null;
  const regionName = new Map(g.regions.map((r) => [r.key, r.name]));
  return (
    <div className="vz vz-globe">
      <div className="vz-hero">
        <span>Menschen auf der Erde, {yearOf(world)}</span>
        <b>{billions(g.population)}</b>
        {world.week >= WEEKS && <small>{growth >= 0 ? '+' : '−'}{dec(Math.abs(growth))} % seit {world.startYear}</small>}
      </div>
      {ruler && <p className="vz-ruler">Die Welt wird beherrscht von <b>{ruler.name}</b> ({yearsOld(ruler, world.week)}).</p>}
      <dl className="vz-tiles">
        <div><dt>Weltspannung</dt><dd>{num(g.tension)} <small>{tensionWord(g.tension)}</small></dd><Meter value={g.tension} bad={g.tension >= 60} /></div>
        <div><dt>Erwärmung</dt><dd>+{dec(g.warming)} °C <small>seit vorindustriell</small></dd></div>
        <div><dt>Technik</dt><dd>{num(g.technology)} <small>Start = 100</small></dd></div>
      </dl>
      <PopulationChart world={world} />
      <h4>Laufende Krisen</h4>
      {g.crises.length === 0 ? <p className="vz-note">Zurzeit keine große Krise.</p> : (
        <ul className="vz-crises">
          {g.crises.map((c) => (
            <li key={c.key}>
              <b>{c.label}</b>
              <small>{c.regionKeys.length >= g.regions.length ? 'weltweit' : c.regionKeys.map((k) => regionName.get(k) ?? k).join(', ')} · Stärke {c.severity} · bis etwa {yearOf(world, c.until)}</small>
              <Meter value={c.severity} bad />
            </li>
          ))}
        </ul>
      )}
      <h4>Regionen</h4>
      <ul className="vz-regions">
        {[...g.regions].sort((a, b) => b.population - a.population).map((r) => (
          <li key={r.key}>
            <span className="vz-region-name"><b>{r.name}</b>{warWord(r.war) && <em>⚠ {warWord(r.war)}</em>}</span>
            <span className="vz-region-pop"><b>{billions(r.population)}</b><span className="vz-track"><i style={{ width: `${(r.population / biggest) * 100}%` }} /></span></span>
            <small>Stabilität {num(r.stability)}, {stabilityWord(r.stability)}</small>
            <small>Lebenserwartung {num(r.lifeExpectancy)} · {dec(r.fertility)} Kinder je Frau</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
