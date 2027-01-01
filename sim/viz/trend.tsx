/** Verlauf einer Kennzahl für mehrere Personen: Linien, Fadenkreuz, Wendepunkte, Endbeschriftung. */
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { WEEKS, clamp } from '../engine/core';
import type { Id, Person } from '../engine/types';
import { mightNumber } from '../engine/globe/index';
import { METRIC_LABEL, metricText, moneyTick, num, grade, type Metric } from './labels';
import { niceTicks, personColor, PersonKey, shortNames, Tip, useWidth, yearTicks, type Base } from './shared';

interface Pt { week: number; v: number }
const LABEL_MAX = 8; // bis hier direkte Endbeschriftung

/** Fasst lange Reihen zu Mittelwerten fester Zeitfenster zusammen; Anfang und Ende bleiben exakt. */
export function reduce(pts: Pt[], max: number): Pt[] {
  if (pts.length <= max || pts.length < 3) return pts;
  const inner = pts.slice(1, -1);
  const size = Math.ceil(inner.length / Math.max(1, max - 2));
  const out = [pts[0]!];
  for (let i = 0; i < inner.length; i += size) {
    const part = inner.slice(i, i + size);
    out.push({ week: part.reduce((s, p) => s + p.week, 0) / part.length, v: part.reduce((s, p) => s + p.v, 0) / part.length });
  }
  out.push(pts[pts.length - 1]!);
  return out;
}
function nearest(pts: Pt[], week: number): Pt | undefined {
  let best: Pt | undefined;
  for (const p of pts) if (!best || Math.abs(p.week - week) < Math.abs(best.week - week)) best = p;
  return best && Math.abs(best.week - week) <= 26 ? best : undefined;
}
/** Schiebt Beschriftungen auseinander, ohne den Rahmen zu verlassen. */
function spread<T extends { y: number }>(items: T[], gap: number, lo: number, hi: number): T[] {
  const s = [...items].sort((a, b) => a.y - b.y);
  s.forEach((it, i) => { it.y = Math.max(it.y, i ? s[i - 1]!.y + gap : lo); });
  for (let i = s.length - 1; i >= 0; i--) s[i]!.y = Math.min(s[i]!.y, i === s.length - 1 ? hi : s[i + 1]!.y - gap);
  return s;
}

export function TrendChart({ world, people, metric, weeks, height = 240 }: Base & { people: Id[]; metric: Metric; weeks?: number; height?: number }) {
  const [wrap, width] = useWidth<HTMLDivElement>(640);
  const [at, setAt] = useState<number | null>(null);
  const [focus, setFocus] = useState<Id | null>(null);
  const [mark, setMark] = useState<number | null>(null);
  const persons = people.map((id) => world.people[id]).filter((p): p is Person => !!p);
  const names = shortNames(persons);
  const from = weeks ? Math.max(0, world.week - weeks) : 0;
  const direct = persons.length > 1 && persons.length <= LABEL_MAX; // ab zwei Personen Namen am Linienende
  const left = metric === 'money' || metric === 'income' || metric === 'might' ? 62 : 36;
  const right = direct ? Math.min(84, width * 0.2) : 14;
  const top = 12;
  const bottom = 28;
  const plotW = Math.max(60, width - left - right);
  const plotH = height - top - bottom;

  const series = persons.map((p) => {
    const pts: Pt[] = [];
    for (const s of p.history) { const v = s[metric]; if (v !== null && v !== undefined && s.week >= from) pts.push({ week: s.week, v }); }
    return { p, pts: reduce(pts, Math.max(24, Math.floor(plotW / 6))) };
  }).filter((s) => s.pts.length);
  const all = series.flatMap((s) => s.pts);
  if (!all.length) return <p className="vz vz-empty">Noch keine Werte für {METRIC_LABEL[metric]}. Der Verlauf entsteht mit der Zeit.</p>;

  const first = Math.min(...all.map((p) => p.week));
  const last = Math.max(...all.map((p) => p.week));
  const x0 = first;
  const x1 = Math.max(last, x0 + WEEKS / 2);
  const x = (w: number) => left + ((w - x0) / (x1 - x0)) * plotW;

  const isGrade = metric === 'grade';
  const open = metric === 'money' || metric === 'income';
  const log = metric === 'might'; // Machtzahlen reichen von unter 1 bis unbegrenzt
  const scale = (v: number) => (log ? Math.log10(Math.max(0.05, v)) : v);
  let lo = 0; let hi = 100; let ticks = [0, 25, 50, 75, 100];
  if (isGrade) { lo = 1; hi = 6; ticks = [1, 2, 3, 4, 5, 6]; }
  else if (log) {
    const a = Math.floor(Math.min(0, ...all.map((p) => scale(p.v))));
    const b = Math.max(a + 1, Math.ceil(Math.max(...all.map((p) => scale(p.v)))));
    const step = Math.max(1, Math.ceil((b - a) / 5));
    lo = a; hi = a + Math.ceil((b - a) / step) * step;
    ticks = Array.from({ length: (hi - lo) / step + 1 }, (_, i) => 10 ** (lo + i * step));
  }
  else if (open) {
    const min = Math.min(0, ...all.map((p) => p.v));
    const max = Math.max(1, ...all.map((p) => p.v));
    const t = niceTicks(min, max, 4);
    const step = t.length > 1 ? t[1]! - t[0]! : max;
    if (t[t.length - 1]! < max) t.push(t[t.length - 1]! + step);
    ticks = t; lo = t[0]!; hi = t[t.length - 1]!;
  }
  // Noten: 1 (sehr gut) steht oben
  const y = (v: number) => top + (isGrade ? (v - lo) / (hi - lo) : 1 - (scale(v) - lo) / (hi - lo)) * plotH;
  const tickText = (v: number) => (log ? mightNumber(v) : open ? moneyTick(v) : isGrade ? grade(v).replace(',0', '') : num(v));

  const oneDate = all.every((p) => p.week === first);
  const ids = new Set(series.map((s) => s.p.id));
  const marks = world.events.filter((e) => e.importance >= 60 && e.week >= x0 && e.week <= x1 && e.who.some((id) => ids.has(id))).slice(-40);
  const ends = direct ? spread(series.map((s) => ({ id: s.p.id, y: y(s.pts[s.pts.length - 1]!.v), py: y(s.pts[s.pts.length - 1]!.v), px: x(s.pts[s.pts.length - 1]!.week) })), 15, top + 4, top + plotH - 2) : [];

  const weeksList = [...new Set(series.flatMap((s) => s.pts.map((p) => p.week)))].sort((a, b) => a - b);
  const snap = (w: number) => weeksList.reduce((b, c) => (Math.abs(c - w) < Math.abs(b - w) ? c : b), weeksList[0]!);
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    setAt(snap(x0 + ((e.clientX - b.left - left) / plotW) * (x1 - x0)));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') { if (e.key === 'Escape') setAt(null); return; }
    e.preventDefault();
    const i = at === null ? weeksList.length - 1 : weeksList.indexOf(snap(at)) + (e.key === 'ArrowLeft' ? -1 : 1);
    setAt(weeksList[clamp(i, 0, weeksList.length - 1)]!);
  };
  const cross = at === null ? null : snap(at);
  const rows = cross === null ? [] : series.map((s) => ({ p: s.p, pt: nearest(s.pts, cross) })).filter((r): r is { p: Person; pt: Pt } => !!r.pt)
    .sort((a, b) => (isGrade ? a.pt.v - b.pt.v : b.pt.v - a.pt.v));
  const month = (w: number) => ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'][Math.floor((((w % WEEKS) + WEEKS) % WEEKS) / (WEEKS / 12))];
  const dateText = (w: number) => `${month(w)} ${world.startYear + Math.floor(w / WEEKS)}`;
  const yt = yearTicks(world, x0, x1, plotW / (x1 - x0), 48);
  const single = weeksList.length === 1;
  const marked = marks.find((m) => m.id === mark);

  return (
    <div className="vz vz-chart" ref={wrap}>
      {series.length > 1 && (
        <ul className="vz-legend">
          {series.map((s) => (
            <li key={s.p.id}>
              <button type="button" aria-pressed={focus === s.p.id} onClick={() => setFocus(focus === s.p.id ? null : s.p.id)}><PersonKey person={s.p} name={names.get(s.p.id)!} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="vz-rel">
        <svg
          width={width} height={height} role="img" tabIndex={0} aria-label={`Verlauf ${METRIC_LABEL[metric]} für ${series.map((s) => s.p.firstName).join(', ')}. Pfeiltasten wählen den Zeitpunkt.`}
          onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null); }} onKeyDown={onKey} onBlur={() => setAt(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className={`vz-grid${t === 0 && open ? ' is-base' : ''}`} x1={left} x2={left + plotW} y1={y(t)} y2={y(t)} />
              <text className="vz-axis" x={left - 7} y={y(t)} dy="0.35em" textAnchor="end">{tickText(t)}</text>
            </g>
          ))}
          {!single && yt.map((t) => <text key={t.year} className="vz-axis" x={x(t.week)} y={height - 8} textAnchor="middle">{t.year}</text>)}
          {single && <text className="vz-axis" x={x(x0)} y={height - 8} textAnchor="start">{dateText(x0)}</text>}
          {cross !== null && <line className="vz-cross" x1={x(cross)} x2={x(cross)} y1={top} y2={top + plotH} />}
          {series.map((s) => {
            const c = personColor(s.p);
            const end = s.pts[s.pts.length - 1]!;
            return (
              <g key={s.p.id} className={focus && focus !== s.p.id ? 'vz-faded' : undefined}>
                {s.pts.length > 1 && <path className="vz-line" style={{ stroke: c }} d={s.pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.week).toFixed(1)},${y(p.v).toFixed(1)}`).join('')} />}
                <circle className="vz-dot" style={{ fill: c }} cx={x(end.week)} cy={y(end.v)} r={4} />
              </g>
            );
          })}
          {ends.map((e) => (
            <g key={e.id} className={focus && focus !== e.id ? 'vz-faded' : undefined}>
              {!oneDate && (Math.abs(e.y - e.py) > 3 || e.px < left + plotW - 12) && <path className="vz-leader" d={`M${e.px + 5},${e.py} L${left + plotW + 7},${e.y}`} />}
              <text className="vz-end" x={oneDate ? e.px + 10 : left + plotW + 9} y={e.y} dy="0.35em">{names.get(e.id)}</text>
            </g>
          ))}
          {rows.map((r) => <circle key={r.p.id} className="vz-dot" style={{ fill: personColor(r.p) }} cx={x(r.pt.week)} cy={y(r.pt.v)} r={4.5} />)}
          {marks.map((m) => (
            <g key={m.id} className="vz-mark" transform={`translate(${x(m.week)} ${top + plotH})`} tabIndex={0} role="img" aria-label={`${dateText(m.week)}: ${m.title}`}
              onPointerEnter={() => setMark(m.id)} onPointerLeave={() => setMark(null)} onFocus={() => setMark(m.id)} onBlur={() => setMark(null)}>
              <circle r="10" fill="transparent" />
              <path d="M0,-5 L4.5,0 L0,5 L-4.5,0 Z" />
            </g>
          ))}
        </svg>
        {marked ? (
          <Tip x={x(marked.week)} y={top + plotH - 4} width={width}><b>{marked.title}</b><span>{dateText(marked.week)}</span></Tip>
        ) : cross !== null && rows.length > 0 && (
          <Tip x={x(cross) + (x(cross) > width / 2 ? -110 : 110)} y={top + 20} width={width} below>
            <span>{dateText(cross)}</span>
            {rows.slice(0, 10).map((r) => (
              <div key={r.p.id} className="vz-tip-row"><i style={{ background: personColor(r.p) }} /><b>{metricText(metric, r.pt.v)}</b><span>{names.get(r.p.id)}</span></div>
            ))}
          </Tip>
        )}
      </div>
      {single && <p className="vz-note">Erster Messpunkt. Ab dem nächsten Monat entsteht ein Verlauf.</p>}
      {log && <p className="vz-note">Machtzahl in Durchschnittsmenschen. Jede Achsenstufe ist ein Vielfaches (logarithmisch).</p>}
      {isGrade && <p className="vz-note">Deutsche Noten: 1 ist die beste und steht oben.</p>}
    </div>
  );
}
