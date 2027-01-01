/** Kleine gemeinsame Bausteine: Maße, Farben, Hinweisfeld, Achsen. */
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { WEEKS } from '../engine/core';
import type { Id, Person, World } from '../engine/types';

export type OnSelect = (id: Id) => void;
/** `tick` erzwingt Neuzeichnen, da die Welt in place verändert wird. */
export interface Base { world: World; tick: number }

/** So viele Personen bekommen eine eigene Farbe; alle weiteren sind neutral und direkt beschriftet. */
export const PERSON_COLORS = 8;
export const personColor = (p: Pick<Person, 'color'>) => (p.color >= 0 && p.color < PERSON_COLORS ? `var(--p${Math.floor(p.color) + 1})` : 'var(--pn)');
export const peopleOf = (w: World) => w.order.map((id) => w.people[id]).filter((p): p is Person => !!p);

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Breite des Elements, folgt Größenänderungen. */
export function useWidth<T extends HTMLElement>(fallback: number): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => { if (el.clientWidth > 0) setWidth(el.clientWidth); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Hinweisfeld innerhalb eines position:relative-Behälters; bleibt innerhalb von `width`. */
export function Tip({ x, y, width, children, below }: { x: number; y: number; width: number; children: ReactNode; below?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.max(4, Math.min(width - w - 4, x - w / 2));
    const top = below || y - h - 12 < 0 ? y + 16 : y - h - 12;
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  });
  return <div ref={ref} className="vz-tip" role="status">{children}</div>;
}
export const key = (color: string): CSSProperties => ({ background: color });

/** Runde Achsenwerte zwischen lo und hi. */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (!(hi > lo)) hi = lo + 1;
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let i = Math.floor(lo / step); i <= Math.ceil(hi / step - 1e-9); i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}
/** Jahresmarken im Abstand, der Platz lässt. */
export function yearTicks(world: World, from: number, to: number, pxPerWeek: number, minGap = 52): { week: number; year: number }[] {
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => s * WEEKS * pxPerWeek >= minGap) ?? 200;
  const out: { week: number; year: number }[] = [];
  for (let y = Math.ceil((world.startYear + from / WEEKS) / step) * step; (y - world.startYear) * WEEKS <= to; y += step) out.push({ week: (y - world.startYear) * WEEKS, year: y });
  return out;
}
export function ellipsis(s: string, max: number) {
  return s.length > max ? `${s.slice(0, Math.max(1, max - 1)).trimEnd()}…` : s;
}
/** Vornamen; bei Doppelungen mit Anfangsbuchstabe des Nachnamens. */
export function shortNames(people: Person[]): Map<Id, string> {
  const count = new Map<string, number>();
  for (const p of people) count.set(p.firstName, (count.get(p.firstName) ?? 0) + 1);
  return new Map(people.map((p) => {
    const last = p.name.slice(p.firstName.length).trim();
    return [p.id, (count.get(p.firstName) ?? 0) > 1 && last ? `${p.firstName} ${last[0]}.` : p.firstName];
  }));
}
/** Farbiger Punkt + Name als Legende; Personen ohne eigene Farbe nur mit Namen. */
export function PersonKey({ person, name }: { person: Person; name: string }) {
  return <span className="vz-key"><i style={key(personColor(person))} />{name}</span>;
}
