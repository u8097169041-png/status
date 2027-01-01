/** Lebenslinien: eine Bahn je Person über die Zeit, Phasenfarben, Partnerschaften, Wendepunkte, Geburt und Tod. */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { WEEKS, clamp } from '../engine/core';
import type { Id, Occupation, Person, World } from '../engine/types';
import { PHASE, PHASE_LEGEND, yearsOld } from './labels';
import { Portrait } from './portrait';
import { ellipsis, peopleOf, personColor, shortNames, Tip, useWidth, yearTicks, type Base, type OnSelect } from './shared';

const ROW = 46;
const BAR = 18;
const AXIS = 26;
const PX_MAX = 90; // px je Jahr
const TURNING = 60;

export interface Segment { from: number; to: number; occ: Occupation }
export interface Bond { a: Id; b: Id; from: number; to: number; open: boolean }

export function segmentsOf(world: World, p: Person): Segment[] {
  const end = p.death?.week ?? world.week;
  const start = Math.max(0, p.birthWeek);
  const out: Segment[] = [];
  for (const s of p.history) {
    const last = out[out.length - 1];
    if (last && last.occ === s.occupation) continue;
    const from = last ? s.week : start;
    if (last) last.to = from;
    out.push({ from, to: from, occ: s.occupation });
  }
  if (!out.length) out.push({ from: start, to: end, occ: p.occupation });
  out[out.length - 1]!.to = Math.max(end, out[out.length - 1]!.from);
  return out;
}
/** Partnerschaften aus den monatlichen Messpunkten, je Paar zusammenhängende Abschnitte. */
export function bondsOf(world: World, people: Person[]): Bond[] {
  const pairs = new Map<string, { a: Id; b: Id; weeks: Set<number> }>();
  for (const p of people) for (const s of p.history) {
    if (!s.partnerId) continue;
    const [a, b] = [p.id, s.partnerId].sort() as [Id, Id];
    let e = pairs.get(`${a}|${b}`);
    if (!e) pairs.set(`${a}|${b}`, (e = { a, b, weeks: new Set() }));
    e.weeks.add(s.week);
  }
  const out: Bond[] = [];
  for (const { a, b, weeks } of pairs.values()) {
    let cur: Bond | null = null;
    for (const w of [...weeks].sort((x, y) => x - y)) {
      if (cur && w - cur.to <= 10) cur.to = w;
      else { cur = { a, b, from: w, to: w, open: false }; out.push(cur); }
    }
    if (cur) cur.open = world.people[a]?.partnerId === b;
    if (cur?.open) cur.to = world.week;
  }
  return out;
}

interface Hover { x: number; y: number; body: ReactNode }

export function LifeLines({ world, tick, onSelect, onEvent }: Base & { onSelect: OnSelect; onEvent?: (eventId: number) => void }) {
  const [wrap, width] = useWidth<HTMLDivElement>(720);
  const scroller = useRef<HTMLDivElement>(null);
  const [whole, setWhole] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const stick = useRef(true);
  const [scrolled, setScrolled] = useState(0);
  const people = peopleOf(world);
  const nameW = width < 520 ? 92 : 170;
  const from = whole ? Math.min(0, ...people.map((p) => p.birthWeek)) : 0;
  const to = Math.max(world.week, from + WEEKS * 2);
  const view = Math.max(120, width - nameW - 2);
  const years = (to - from) / WEEKS;
  const fit = clamp((view - 36) / years, 3, PX_MAX);
  const px = clamp(zoom ?? Math.max(fit, width < 520 ? 14 : 18), fit, PX_MAX);
  const ppw = px / WEEKS;
  const W = Math.max(view, years * px + 36);
  const H = AXIS + people.length * ROW;
  const x = (w: number) => 16 + (w - from) * ppw;
  const rowOf = new Map(people.map((p, i) => [p.id, i]));
  const mid = (i: number) => AXIS + i * ROW + ROW / 2;
  const names = shortNames(people);
  const year = (w: number) => world.startYear + Math.floor(w / WEEKS);
  const ageAt = (p: Person, w: number) => Math.max(0, Math.floor((w - p.birthWeek) / WEEKS));

  // Am rechten Rand (Gegenwart) bleiben, solange nicht zurückgescrollt wurde
  useLayoutEffect(() => { const el = scroller.current; if (el && stick.current) el.scrollLeft = el.scrollWidth; }, [tick, whole, px, width]);
  useLayoutEffect(() => { setScrolled(scroller.current?.scrollLeft ?? 0); }, [tick, whole, px, width]);
  const zoomBy = (f: number) => setZoom(clamp(px * f, fit, PX_MAX));
  const zoomRef = useRef(zoomBy);
  zoomRef.current = zoomBy;
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomRef.current(Math.exp(-e.deltaY * 0.008)); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [people.length === 0]);

  if (!people.length) return <p className="vz vz-empty">Noch keine Lebenslinien. Lege Personen an und lass Zeit vergehen.</p>;

  const show = (e: PointerEvent | { currentTarget: Element; clientX?: number; clientY?: number }, body: ReactNode) => {
    const box = wrap.current!.getBoundingClientRect();
    const t = e.currentTarget.getBoundingClientRect();
    setHover({ x: (e.clientX ?? t.x + t.width / 2) - box.x, y: (e.clientY ?? t.y) - box.y, body });
  };
  const hide = () => setHover(null);
  const ticks = yearTicks(world, from, to, ppw, 46);
  const events = world.events.filter((e) => e.importance >= TURNING && e.week >= from);
  const bonds = bondsOf(world, people);
  const used = new Set(people.flatMap((p) => segmentsOf(world, p).map((s) => s.occ)));

  return (
    <div className="vz vz-lives" ref={wrap}>
      <div className="vz-bar">
        <div className="vz-seg" role="group" aria-label="Zeitraum">
          <button type="button" aria-pressed={!whole} onClick={() => { setWhole(false); setZoom(null); stick.current = true; }}>Seit Beginn</button>
          <button type="button" aria-pressed={whole} onClick={() => { setWhole(true); setZoom(null); stick.current = true; }}>Ganzes Leben</button>
        </div>
        <div className="vz-zoom">
          <button type="button" aria-label="Zeit stauchen" disabled={px <= fit + 0.01} onClick={() => zoomBy(1 / 1.5)}>−</button>
          <button type="button" aria-label="Zeit dehnen" disabled={px >= PX_MAX} onClick={() => zoomBy(1.5)}>+</button>
        </div>
      </div>
      <div className="vz-lives-body">
        <ul className="vz-lives-names" style={{ width: nameW, paddingTop: AXIS }}>
          {people.map((p) => (
            <li key={p.id} style={{ height: ROW }}>
              <button type="button" onClick={() => onSelect(p.id)} title={p.name}>
                <Portrait world={world} person={p} size={30} tick={tick} />
                <span><b>{ellipsis(width < 520 ? names.get(p.id)! : p.name, width < 520 ? 9 : 18)}</b><small>{p.alive ? `${yearsOld(p, world.week)} J.` : `† mit ${yearsOld(p, p.death!.week)}`}</small></span>
              </button>
            </li>
          ))}
        </ul>
        <div className="vz-lives-scroll" ref={scroller} tabIndex={0} aria-label="Zeitachse, horizontal scrollbar" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8; setScrolled(el.scrollLeft); setHover(null); }}>
          <svg width={W} height={H} role="group" aria-label={`Lebenslinien von ${people.length} Personen, ${year(from)} bis ${year(world.week)}`}>
            {people.map((p, i) => <rect key={p.id} className="vz-lane" x="0" y={AXIS + i * ROW} width={W} height={ROW} />)}
            {ticks.map((t) => (
              <g key={t.year}>
                <line className="vz-grid" x1={x(t.week)} x2={x(t.week)} y1={AXIS - 6} y2={H} />
                <text className="vz-axis" x={x(t.week)} y={14} textAnchor="middle">{t.year}</text>
              </g>
            ))}
            {whole && from < 0 && <line className="vz-start" x1={x(0)} x2={x(0)} y1={AXIS - 6} y2={H} />}
            <line className="vz-now" x1={x(world.week)} x2={x(world.week)} y1={AXIS - 6} y2={H} />
            {people.map((p, i) => {
              const y = mid(i);
              const end = p.death?.week ?? world.week;
              const segs = segmentsOf(world, p);
              const born = p.birthWeek >= from;
              const decades: number[] = [];
              if (whole) for (let a = 10; p.birthWeek + a * WEEKS < 0; a += 10) decades.push(a);
              return (
                <g key={p.id} className={p.alive ? undefined : 'vz-gone'}>
                  {whole && p.birthWeek < 0 && <line className="vz-before" x1={x(Math.max(from, p.birthWeek))} x2={x(0)} y1={y} y2={y} />}
                  {decades.map((a) => px * 10 > 26 && <text key={a} className="vz-age" x={x(p.birthWeek + a * WEEKS)} y={y - 5} textAnchor="middle">{a}</text>)}
                  {segs.map((s, k) => {
                    const left = x(s.from);
                    const w = Math.max(3, x(s.to) - left - (k < segs.length - 1 ? 2 : 0));
                    // Beschriftung bleibt im sichtbaren Teil des Abschnitts
                    const lx = Math.max(left, scrolled);
                    const room = left + w - lx;
                    const label = room > 84 ? PHASE[s.occ].label : room > 46 ? PHASE[s.occ].short : '';
                    const body = <><b>{p.name}</b><span>{PHASE[s.occ].label}, {year(s.from)}{year(s.to) !== year(s.from) ? `–${year(s.to)}` : ''}</span><span>Alter {ageAt(p, s.from)} bis {ageAt(p, s.to)}</span></>;
                    return (
                      <g key={s.from} onPointerEnter={(e) => show(e, body)} onPointerMove={(e) => show(e, body)} onPointerLeave={hide} onClick={() => onSelect(p.id)}>
                        <rect className={`vz-phase vz-ph-${PHASE[s.occ].cls}`} x={left} y={y - BAR / 2} width={w} height={BAR} rx="4" />
                        {label && <text className="vz-phase-label" x={lx + 6} y={y} dy="0.35em">{label}</text>}
                      </g>
                    );
                  })}
                  {/* Farbkante der Person am gegenwärtigen Ende */}
                  <rect x={x(end) + 2} y={y - BAR / 2} width="5" height={BAR} rx="2.5" style={{ fill: personColor(p) }} />
                  {born && <circle className="vz-birth" cx={x(p.birthWeek)} cy={y} r="5"><title>{p.firstName} wird {year(p.birthWeek)} geboren</title></circle>}
                  {p.death && <text className="vz-death" x={x(end) + 11} y={y} dy="0.35em">†</text>}
                </g>
              );
            })}
            {bonds.map((b) => {
              const ia = rowOf.get(b.a);
              const ib = rowOf.get(b.b);
              if (ia === undefined || ib === undefined) return null;
              const y1 = mid(Math.min(ia, ib)) + BAR / 2;
              const y2 = mid(Math.max(ia, ib)) - BAR / 2;
              const pa = world.people[b.a]!;
              const pb = world.people[b.b]!;
              const who = `${names.get(b.a)} und ${names.get(b.b)}`;
              const link = (w: number, ended: boolean) => (
                <g
                  key={`${ended}`} className={`vz-bond${ended ? ' is-end' : ''}`} onPointerLeave={hide}
                  onPointerEnter={(e) => show(e, <><b>{who}</b><span>{ended ? 'Trennung oder Verlust' : 'werden ein Paar'} {year(w)}</span><span>Alter {ageAt(pa, w)} und {ageAt(pb, w)}</span></>)}
                >
                  <line className="vz-hit" x1={x(w)} x2={x(w)} y1={y1} y2={y2} />
                  <line x1={x(w)} x2={x(w)} y1={y1} y2={y2} />
                  <circle cx={x(w)} cy={y1} r="3.5" /><circle cx={x(w)} cy={y2} r="3.5" />
                </g>
              );
              return <g key={`${b.a}${b.b}${b.from}`}>{link(b.from, false)}{!b.open && b.to > b.from && link(b.to, true)}</g>;
            })}
            {events.map((e) => {
              const id = e.who.find((w) => rowOf.has(w));
              if (!id) return null;
              const p = world.people[id]!;
              const body = <><b>{e.title}</b><span>{year(e.week)}, {p.firstName} mit {ageAt(p, e.week)} Jahren</span></>;
              const open = () => onEvent?.(e.id);
              return (
                <g
                  key={e.id} className={`vz-turn${e.valence < -15 ? ' is-bad' : e.valence > 15 ? ' is-good' : ''}`} transform={`translate(${x(e.week)} ${mid(rowOf.get(id)!) - BAR / 2 - 3})`}
                  tabIndex={0} role="button" aria-label={`${year(e.week)}: ${e.title}`}
                  onPointerEnter={(ev) => show(ev, body)} onPointerLeave={hide} onFocus={(ev) => show({ currentTarget: ev.currentTarget }, body)} onBlur={hide}
                  onClick={open} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } }}
                >
                  <circle r="11" fill="transparent" />
                  <path d="M0,-6 L6,0 L0,6 L-6,0 Z" />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      {world.week < WEEKS / 2 && <p className="vz-note">Die Bahnen wachsen, sobald die Zeit läuft.</p>}
      {hover && <Tip x={hover.x} y={hover.y} width={width}>{hover.body}</Tip>}
      <ul className="vz-legend">
        {PHASE_LEGEND.filter((l) => l.has.some((o) => used.has(o))).map((l) => <li key={l.cls}><i className={`vz-swatch vz-ph-${l.cls}`} />{l.label}</li>)}
        <li><svg width="12" height="12" viewBox="-7 -7 14 14"><g className="vz-turn"><path d="M0,-6 L6,0 L0,6 L-6,0 Z" /></g></svg>Wendepunkt</li>
        {bonds.length > 0 && <li><svg width="12" height="14"><g className="vz-bond"><line x1="6" x2="6" y1="2" y2="12" /><circle cx="6" cy="3" r="3" /><circle cx="6" cy="11" r="3" /></g></svg>Paar (gestrichelt: Ende)</li>}
      </ul>
    </div>
  );
}
