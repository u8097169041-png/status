/** Beziehungsnetz: Porträts auf der petrolfarbenen Bühne, dazwischen gefühlte Nähe, Feindschaft und Furcht. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { KIN, WEEKS, clamp, rel } from '../engine/core';
import type { Id, Person, Relation, World } from '../engine/types';
import { num, occupationText, relationShort, relationText, yearsOld } from './labels';
import { ALPHA_MIN, fitView, layoutFor, stepLayout, syncLayout, type LayoutState, type Link, type View } from './layout';
import { Face, faceProps } from './portrait';
import { peopleOf, reducedMotion, shortNames, Tip, useWidth, type Base, type OnSelect } from './shared';

const RING = 1.25; // Stimmungsring reicht so weit über das Porträt
const COLD = -12; // ab hier gilt eine Haltung als feindselig
const WARM = 12;
const FEAR_SHOWN = 35;
const MOURNING = WEEKS; // so lange bleiben Verstorbene im Netz
const DRAG_PX = 4;
const ZOOM_MIN = 0.3;
const ZOOM_MAX = 4;
const MAX_STEPS = 320;

type Tone = 'warm' | 'cold' | 'plain';
interface Edge {
  key: string; a: Person; b: Person; ab: Relation | undefined; ba: Relation | undefined;
  toneA: Tone; toneB: Tone; width: number; opacity: number; link: Link; score: number;
}
interface Node { p: Person; r: number; near: Id[] }
interface Model { nodes: Node[]; edges: Edge[]; all: Edge[]; names: Map<Id, string>; space: number }

const tone = (r?: Relation): Tone => (!r ? 'plain' : r.affection <= COLD ? 'cold' : r.affection >= WARM ? 'warm' : 'plain');
const CLOSE = ['partner', 'spouse', 'crush', 'bestFriend', 'enemy', 'ruler', 'boss'];

function buildModel(world: World, selectedId: Id | null, width: number, height: number): Model {
  const people = peopleOf(world).filter((p) => p.alive || p.id === selectedId || (p.death && world.week - p.death.week < MOURNING));
  const space = clamp(Math.sqrt((width * height) / Math.max(4, people.length)), 64, 172);
  const all: Edge[] = [];
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
    const a = people[i]!;
    const b = people[j]!;
    const ab = rel(world, a.id, b.id);
    const ba = rel(world, b.id, a.id);
    if (!ab && !ba) continue;
    const both = [ab, ba].filter((r): r is Relation => !!r);
    const max = (f: (r: Relation) => number) => Math.max(...both.map(f));
    const fam = max((r) => r.familiarity);
    const aff = max((r) => Math.abs(r.affection));
    const fear = max((r) => r.fear);
    const tie = both.some((r) => CLOSE.includes(r.kind) || (r.role && CLOSE.includes(r.role))) ? 26 : both.some((r) => KIN.includes(r.kind) || (r.role && KIN.includes(r.role))) ? 20 : 0;
    const score = fam * 0.45 + aff * 0.65 + fear * 0.5 + tie;
    const warmth = both.reduce((s, r) => s + r.affection, 0) / both.length / 100;
    all.push({
      key: `${a.id}|${b.id}`, a, b, ab, ba, toneA: tone(ab), toneB: tone(ba), score,
      width: 1.2 + (fam / 100) * 3.6, opacity: clamp(0.34 + aff / 130, 0, 0.95),
      link: { a: a.id, b: b.id, weight: clamp(score / 130, 0.05, 1), warmth },
    });
  }
  all.sort((x, y) => y.score - x.score);
  // Viele Personen: nur das Wesentliche, aber niemand bleibt ohne seine wichtigste Verbindung
  const limit = people.length <= 8 ? all.length : Math.round(people.length * (people.length <= 16 ? 2 : 1.6));
  const seen = new Set<Id>();
  const edges = all.filter((e, i) => {
    const keep = (i < limit && e.score > 14) || !seen.has(e.a.id) || !seen.has(e.b.id);
    if (keep) { seen.add(e.a.id); seen.add(e.b.id); }
    return keep || ((e.a.id === selectedId || e.b.id === selectedId) && e.score > 10);
  });
  const nodes = people.map((p) => ({ p, r: space * (0.125 + 0.14 * Math.sqrt(clamp(p.power) / 100)), near: [p.partnerId, ...p.parentIds, ...p.childIds].filter((x): x is Id => !!x) }));
  return { nodes, edges, all, names: shortNames(people), space };
}

const MOOD = (m: number) => (m < 35 ? 'low' : m > 62 ? 'high' : 'mid');
const FEELING = (v: number) => (v >= 65 ? 'innig' : v >= 30 ? 'zugewandt' : v >= WARM ? 'wohlwollend' : v > COLD ? 'neutral' : v > -40 ? 'abgeneigt' : v > -70 ? 'feindselig' : 'voller Hass');
const textWidth = (s: string, size: number) => s.length * size * 0.56 + 6;

/** Zeichnet Positionen direkt ins DOM; React baut nur bei Datenänderungen neu auf. */
function paint(root: SVGSVGElement, s: LayoutState, model: Model, selectedId: Id | null, labels: Map<Id, number>) {
  const v = s.view!;
  const wide = Number(root.getAttribute('width'));
  const at = (id: Id) => { const b = s.bodies.get(id)!; return { x: b.x * v.k + v.x, y: b.y * v.k + v.y, r: b.r * v.k }; };
  const nodeEls = new Map([...root.querySelectorAll<SVGGElement>('[data-node]')].map((el) => [el.dataset.node!, el]));
  const near = new Set<Id>();
  if (selectedId) for (const e of model.edges) { if (e.a.id === selectedId) near.add(e.b.id); if (e.b.id === selectedId) near.add(e.a.id); }
  const byKey = new Map(model.edges.map((e) => [e.key, e]));
  for (const el of root.querySelectorAll<SVGGElement>('[data-edge]')) {
    const e = byKey.get(el.dataset.edge!);
    if (!e || !s.bodies.has(e.a.id) || !s.bodies.has(e.b.id)) continue;
    const p = at(e.a.id);
    const q = at(e.b.id);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const bend = Math.min(26, d * 0.09);
    const cx = (p.x + q.x) / 2 - (dy / d) * bend;
    const cy = (p.y + q.y) / 2 + (dx / d) * bend;
    const m1x = (p.x + cx) / 2; const m1y = (p.y + cy) / 2;
    const m2x = (q.x + cx) / 2; const m2y = (q.y + cy) / 2;
    const mx = (m1x + m2x) / 2; const my = (m1y + m2y) / 2;
    const [hit, half1, half2, fear1, fear2] = el.children as unknown as SVGPathElement[];
    hit!.setAttribute('d', `M${p.x},${p.y} Q${cx},${cy} ${q.x},${q.y}`);
    half1!.setAttribute('d', `M${p.x},${p.y} Q${m1x},${m1y} ${mx},${my}`);
    half2!.setAttribute('d', `M${q.x},${q.y} Q${m2x},${m2y} ${mx},${my}`);
    // Furcht: Winkel kurz vor der gefürchteten Person
    const chevron = (toQ: boolean) => {
      const end = toQ ? q : p;
      const t = clamp((end.r + 14) / d, 0.05, 0.42);
      const u = toQ ? 1 - t : t;
      const x = (1 - u) ** 2 * p.x + 2 * u * (1 - u) * cx + u * u * q.x;
      const y = (1 - u) ** 2 * p.y + 2 * u * (1 - u) * cy + u * u * q.y;
      const tx = 2 * (1 - u) * (cx - p.x) + 2 * u * (q.x - cx);
      const ty = 2 * (1 - u) * (cy - p.y) + 2 * u * (q.y - cy);
      return `translate(${x} ${y}) rotate(${(Math.atan2(ty, tx) * 180) / Math.PI + (toQ ? 0 : 180)})`;
    };
    fear1?.setAttribute('transform', chevron(true));
    fear2?.setAttribute('transform', chevron(false));
  }
  // Namen: wichtigste zuerst, vier mögliche Plätze, sonst ausblenden
  const placed: [number, number, number, number][] = [];
  const spots = model.nodes.map((n) => { const a = at(n.p.id); return { n, ...a, outer: a.r * RING }; });
  const rank = (n: Node) => (n.p.id === selectedId ? 1e4 : near.has(n.p.id) ? 1e3 : 0) + n.p.power;
  spots.sort((x, y) => rank(y.n) - rank(x.n));
  for (const { n, x, y, r, outer } of spots) {
    const el = nodeEls.get(n.p.id);
    if (!el) continue;
    el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    el.firstElementChild!.setAttribute('transform', `scale(${(r / 50).toFixed(4)})`);
    const label = el.lastElementChild as SVGGElement;
    const sub = label.children[1]?.textContent ?? '';
    const w = Math.max(textWidth(model.names.get(n.p.id)!, 13), textWidth(sub, 11));
    const h = sub ? 29 : 16;
    const options: [number, number][] = [[0, outer + 2 + h / 2], [0, -outer - 2 - h / 2], [outer + 3 + w / 2, 0], [-outer - 3 - w / 2, 0]];
    const last = labels.get(n.p.id) ?? 0;
    const order = [last, ...[0, 1, 2, 3].filter((i) => i !== last)];
    const free = order.find((i) => {
      const bx = x + options[i]![0] - w / 2;
      const by = y + options[i]![1] - h / 2;
      if (bx < 2 || bx + w > wide - 2) return false;
      if (placed.some(([px, py, pw, ph]) => bx < px + pw && bx + w > px && by < py + ph && by + h > py)) return false;
      return !spots.some((o) => o.n !== n && Math.hypot(o.x - clamp(o.x, bx, bx + w), o.y - clamp(o.y, by, by + h)) < o.outer);
    });
    const must = n.p.id === selectedId;
    label.style.opacity = free === undefined && !must ? '0' : '';
    if (free === undefined && !must) continue;
    const [dx, oy] = options[free ?? 0]!;
    const ox = clamp(x + dx, w / 2 + 2, wide - w / 2 - 2) - x; // nie abgeschnitten
    labels.set(n.p.id, free ?? 0);
    placed.push([x + ox - w / 2, y + oy - h / 2, w, h]);
    label.setAttribute('transform', `translate(${ox.toFixed(1)} ${(oy - (sub ? 6.5 : 0)).toFixed(1)})`);
  }
}

interface Hover { kind: 'node' | 'edge'; id: string; x: number; y: number }

export function RelationGraph({ world, tick, selectedId, onSelect, onSelectPair, height }: Base & { selectedId: Id | null; onSelect: OnSelect; onSelectPair?: (a: Id, b: Id) => void; height?: number }) {
  const [wrap, width] = useWidth<HTMLDivElement>(720);
  const h = height ?? (width < 600 ? 430 : 580);
  const svg = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [hint, setHint] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const model = useMemo(() => buildModel(world, selectedId, width, h), [world, tick, selectedId, width, h]);
  const state = layoutFor(world.id);
  const labels = useRef(new Map<Id, number>());
  const links = model.all.filter((e) => e.score > 14).map((e) => e.link);
  /** Immer aktuelle Daten für die Animationsschleife. */
  const live = useRef({ state, model, links, width, h, selectedId });
  const loop = useRef({ frame: 0, held: null as Id | null, moved: false, pointers: new Map<number, { x: number; y: number }>(), start: { x: 0, y: 0 }, target: null as View | null });

  const draw = () => { const l = live.current; if (svg.current) paint(svg.current, l.state, l.model, l.selectedId, labels.current); };
  const tickFrame = () => {
    const c = loop.current;
    const l = live.current;
    const s = l.state;
    c.frame = 0;
    let busy = false;
    if (s.alpha > ALPHA_MIN || c.held) { stepLayout(s, l.links, l.width / l.h, c.held); busy = true; }
    for (const b of s.bodies.values()) { const d = b.targetR - b.r; if (Math.abs(d) > 0.15) { b.r += d * 0.12; busy = true; } else b.r = b.targetR; }
    const goal = c.target ?? (s.view!.user || c.held ? null : fitView(s, l.width, l.h));
    if (goal) {
      const v = s.view!;
      const far = Math.abs(goal.x - v.x) + Math.abs(goal.y - v.y) + Math.abs(goal.k - v.k) * 200;
      if (far > 0.4) { v.x += (goal.x - v.x) * 0.16; v.y += (goal.y - v.y) * 0.16; v.k += (goal.k - v.k) * 0.16; busy = true; } else c.target = null;
    }
    draw();
    if (busy) c.frame = requestAnimationFrame(tickFrame);
  };
  const wake = () => {
    const c = loop.current;
    const l = live.current;
    if (reducedMotion()) {
      for (let i = 0; i < MAX_STEPS && l.state.alpha > ALPHA_MIN; i++) stepLayout(l.state, l.links, l.width / l.h, c.held);
      for (const b of l.state.bodies.values()) b.r = b.targetR;
      if (c.target) l.state.view = { ...c.target };
      else if (!l.state.view!.user && !c.held) l.state.view = fitView(l.state, l.width, l.h);
      c.target = null;
      draw();
    } else if (!c.frame) c.frame = requestAnimationFrame(tickFrame);
  };

  useLayoutEffect(() => {
    live.current = { state, model, links, width, h, selectedId };
    const fresh = state.bodies.size === 0;
    syncLayout(state, model.nodes.map((n) => ({ id: n.p.id, r: n.r, near: n.near })), links, model.space);
    if (fresh) for (let i = 0; i < 90; i++) stepLayout(state, links, width / h, null); // Grundordnung vor dem ersten Bild
    if (!state.view || (fresh && !state.view.user)) state.view = fitView(state, width, h);
    draw();
    wake();
  });
  useEffect(() => { setZoomed(!!state.view?.user); }, [state]);
  useEffect(() => () => { cancelAnimationFrame(loop.current.frame); loop.current.frame = 0; }, []);

  const local = (e: { clientX: number; clientY: number }) => { const b = svg.current!.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const zoomAt = (x: number, y: number, factor: number, smooth = false) => {
    const from = loop.current.target ?? state.view!;
    const k = clamp(from.k * factor, ZOOM_MIN, ZOOM_MAX);
    const next: View = { k, x: x - ((x - from.x) / from.k) * k, y: y - ((y - from.y) / from.k) * k, user: true };
    state.view!.user = true;
    if (smooth) loop.current.target = next; else { loop.current.target = null; state.view = next; }
    setZoomed(true);
    wake();
  };
  const reset = (unpin: boolean) => {
    if (unpin) { for (const b of state.bodies.values()) b.pinned = false; state.alpha = Math.max(state.alpha, 0.5); }
    state.view!.user = false;
    loop.current.target = null;
    setZoomed(false);
    wake();
  };

  useEffect(() => {
    const el = svg.current!;
    let timer = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) { setHint(true); clearTimeout(timer); timer = window.setTimeout(() => setHint(false), 1400); return; }
      e.preventDefault();
      const p = local(e);
      zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.008)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => { el.removeEventListener('wheel', onWheel); clearTimeout(timer); };
  }, [state]);

  const idAt = (t: EventTarget, attr: 'node' | 'edge') => (t as Element).closest<SVGElement>(`[data-${attr}]`)?.dataset[attr] ?? null;
  const onDown = (e: RPointerEvent) => {
    const c = loop.current;
    if (e.button !== 0) return;
    const p = local(e);
    if (c.pointers.size === 0) { c.moved = false; c.start = p; c.held = null; svg.current!.dataset.grab = idAt(e.target, 'node') ?? ''; }
    c.pointers.set(e.pointerId, p);
    if (c.pointers.size === 2) { c.held = null; c.moved = true; svg.current!.dataset.grab = ''; }
  };
  const onMove = (e: RPointerEvent) => {
    const c = loop.current;
    const p = local(e);
    const before = c.pointers.get(e.pointerId);
    if (!before) {
      if (e.pointerType !== 'mouse') return;
      const node = idAt(e.target, 'node');
      const edge = node ? null : idAt(e.target, 'edge');
      if (node || edge) setHover({ kind: node ? 'node' : 'edge', id: (node ?? edge)!, ...p }); else if (hover) setHover(null);
      return;
    }
    if (c.pointers.size === 2) {
      const other = [...c.pointers.entries()].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(before.x - other.x, before.y - other.y) || 1;
      const d1 = Math.hypot(p.x - other.x, p.y - other.y) || 1;
      zoomAt((p.x + other.x) / 2, (p.y + other.y) / 2, d1 / d0);
      c.pointers.set(e.pointerId, p);
      return;
    }
    if (!c.moved) {
      if (Math.hypot(p.x - c.start.x, p.y - c.start.y) < DRAG_PX) return;
      c.moved = true;
      svg.current!.setPointerCapture?.(e.pointerId);
      c.held = svg.current!.dataset.grab || null;
      setHover(null);
    }
    const v = state.view!;
    if (c.held) {
      const b = state.bodies.get(c.held);
      if (b) { b.x = (p.x - v.x) / v.k; b.y = (p.y - v.y) / v.k; b.pinned = true; state.alpha = Math.max(state.alpha, 0.14); }
    } else {
      c.target = null;
      v.x += p.x - before.x; v.y += p.y - before.y; v.user = true;
      if (!zoomed) setZoomed(true);
    }
    c.pointers.set(e.pointerId, p);
    wake();
  };
  const onUp = (e: RPointerEvent) => { const c = loop.current; c.pointers.delete(e.pointerId); if (c.pointers.size === 0) c.held = null; };

  const clickNode = (id: Id) => { if (!loop.current.moved) { setHover(null); onSelect(id); } };
  const clickEdge = (e: Edge) => { if (loop.current.moved || !onSelectPair) return; if (e.b.id === selectedId) onSelectPair(e.b.id, e.a.id); else onSelectPair(e.a.id, e.b.id); };
  const onKey = (e: KeyboardEvent, id: Id) => {
    const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (e.shiftKey && onSelectPair && selectedId && selectedId !== id) onSelectPair(selectedId, id); else onSelect(id);
    } else if (dir) {
      e.preventDefault();
      const from = state.bodies.get(id)!;
      let best: Id | null = null;
      let cost = Infinity;
      for (const b of state.bodies.values()) {
        const dx = b.x - from.x; const dy = b.y - from.y;
        const along = dx * dir[0]! + dy * dir[1]!;
        if (b.id === id || along <= 0) continue;
        const c = along + Math.abs(dx * dir[1]!) * 2 + Math.abs(dy * dir[0]!) * 2;
        if (c < cost) { cost = c; best = b.id; }
      }
      if (best) svg.current!.querySelector<SVGGElement>(`[data-node="${CSS.escape(best)}"]`)?.focus();
    } else if (e.key === '+' || e.key === '-') zoomAt(width / 2, h / 2, e.key === '+' ? 1.3 : 1 / 1.3, true);
    else if (e.key === '0') reset(false);
  };

  const near = new Map<Id, string>();
  if (selectedId) for (const e of model.edges) {
    if (e.a.id === selectedId) near.set(e.b.id, relationShort(e.ab, e.b));
    if (e.b.id === selectedId) near.set(e.a.id, relationShort(e.ba, e.a));
  }
  const active = selectedId && model.nodes.some((n) => n.p.id === selectedId) ? selectedId : null;
  const focusable = active ?? model.nodes[0]?.p.id;
  const hovNode = hover?.kind === 'node' ? world.people[hover.id] : undefined;
  const hovEdge = hover?.kind === 'edge' ? model.edges.find((e) => e.key === hover.id) : undefined;

  return (
    <div className="vz vz-stage" ref={wrap}>
      <div className="vz-stage-in" style={{ height: h }}>
        <svg
          ref={svg} width={width} height={h} className={`vz-graph${zoomed ? ' is-zoomed' : ''}`} role="group" aria-label={`Beziehungsnetz mit ${model.nodes.length} Personen`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => setHover(null)}
        >
          <g>
            {[...model.edges].reverse().map((e) => {
              const mine = !active || e.a.id === active || e.b.id === active;
              const fearA = (e.ab?.fear ?? 0) >= FEAR_SHOWN;
              const fearB = (e.ba?.fear ?? 0) >= FEAR_SHOWN;
              return (
                <g key={e.key} data-edge={e.key} className={`vz-edge${mine ? '' : ' is-dim'}${hover?.id === e.key ? ' is-hover' : ''}${onSelectPair ? ' is-link' : ''}`} onClick={() => clickEdge(e)}>
                  <path className="vz-hit" />
                  <path className={`vz-${e.toneA}`} strokeWidth={e.width} strokeOpacity={e.opacity} />
                  <path className={`vz-${e.toneB}`} strokeWidth={e.width} strokeOpacity={e.opacity} />
                  <path className="vz-fear" d="M-5,-5.5 L2.5,0 L-5,5.5" style={{ display: fearA ? undefined : 'none' }} />
                  <path className="vz-fear" d="M-5,-5.5 L2.5,0 L-5,5.5" style={{ display: fearB ? undefined : 'none' }} />
                </g>
              );
            })}
          </g>
          <g>
            {model.nodes.map(({ p, r }) => {
              const mood = clamp(p.state.mood);
              const cls = active && p.id !== active && !near.has(p.id) ? ' is-dim' : p.id === active ? ' is-selected' : '';
              return (
                <g
                  key={p.id} data-node={p.id} className={`vz-node${cls}${p.alive ? '' : ' is-dead'}`} role="button" tabIndex={p.id === focusable ? 0 : -1} aria-pressed={p.id === active}
                  aria-label={`${p.name}, ${yearsOld(p, p.death?.week ?? world.week)} Jahre, ${occupationText(p)}, Macht ${num(p.power)}, Stimmung ${num(mood)}${near.get(p.id) ? `, ${near.get(p.id)}` : ''}`}
                  onClick={() => clickNode(p.id)} onKeyDown={(e) => onKey(e, p.id)}
                >
                  <g>
                    {p.id === active && <circle r="68" className="vz-halo" />}
                    <circle r="59" className="vz-ring-base" />
                    {p.alive && <circle r="55" className={`vz-ring is-${MOOD(mood)}`} pathLength="100" strokeDasharray={`${Math.max(3, mood)} 100`} transform="rotate(-90)" />}
                    <g transform="translate(-50 -50)"><Face {...faceProps(world, p, r * 2)} /></g>
                  </g>
                  <g className="vz-name">
                    <text dy="0.35em">{model.names.get(p.id)}</text>
                    {near.get(p.id) && <text dy="1.6em" className="vz-name-sub">{near.get(p.id)}</text>}
                  </g>
                </g>
              );
            })}
          </g>
        </svg>
        {model.nodes.length === 0 && <p className="vz-stage-empty">Noch niemand da. Sobald Personen angelegt sind, erscheint hier ihr Beziehungsnetz.</p>}
        <div className="vz-tools">
          <button type="button" aria-label="Vergrößern" onClick={() => zoomAt(width / 2, h / 2, 1.4, true)}><svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10" /></svg></button>
          <button type="button" aria-label="Verkleinern" onClick={() => zoomAt(width / 2, h / 2, 1 / 1.4, true)}><svg viewBox="0 0 16 16"><path d="M3 8h10" /></svg></button>
          <button type="button" aria-label="Alle zeigen und neu anordnen" onClick={() => reset(true)}><svg viewBox="0 0 16 16"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg></button>
        </div>
        {hint && <p className="vz-hint">Strg gedrückt halten und scrollen, um zu zoomen</p>}
        {hovNode && (
          <Tip x={hover!.x} y={hover!.y} width={width}>
            <b>{hovNode.name}</b>
            <span>{yearsOld(hovNode, hovNode.death?.week ?? world.week)} Jahre, {occupationText(hovNode)}</span>
            <span>Macht <b>{num(hovNode.power)}</b>, Stimmung <b>{num(hovNode.state.mood)}</b></span>
          </Tip>
        )}
        {hovEdge && (
          <Tip x={hover!.x} y={hover!.y} width={width}>
            {[[hovEdge.a, hovEdge.b, hovEdge.ab] as const, [hovEdge.b, hovEdge.a, hovEdge.ba] as const].map(([from, to, r]) => r && (
              <div key={from.id} className="vz-tip-rel">
                <b>{model.names.get(from.id)} über {model.names.get(to.id)}</b>
                <span>{relationText(r, to)}, {FEELING(r.affection)} ({num(r.affection)}){r.fear >= 20 ? `, Furcht ${num(r.fear)}` : ''}</span>
              </div>
            ))}
          </Tip>
        )}
      </div>
      <ul className="vz-stage-legend">
        <li><svg width="26" height="8"><path className="vz-warm" d="M1,4H25" strokeWidth="3" /></svg>Zuneigung</li>
        <li><svg width="26" height="8"><path className="vz-cold" d="M1,4H25" strokeWidth="3" /></svg>Feindschaft</li>
        <li><svg width="14" height="14" viewBox="-8 -7 14 14"><path className="vz-fear" d="M-5,-5.5 L2.5,0 L-5,5.5" /></svg>hat Angst vor</li>
        <li><svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" className="vz-ring-base" /><circle cx="8" cy="8" r="6" className="vz-ring is-high" style={{ strokeWidth: 2.5 }} pathLength="100" strokeDasharray="70 100" transform="rotate(-90 8 8)" /></svg>Ring: Stimmung</li>
        <li>Größe: Macht</li>
        <li>Linienstärke: Vertrautheit</li>
      </ul>
    </div>
  );
}
