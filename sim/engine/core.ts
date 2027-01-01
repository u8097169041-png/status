/** Kernhilfen: Zufall, Zugriff auf Personen/Beziehungen, Ereignisse, Erinnerungen. Von allen Modulen genutzt. */
import type { EventKind, Id, Memory, Person, Reason, Relation, RelationKind, SimEvent, State, World } from './types';

export const WEEKS = 52;
export const clamp = (v: number, lo = 0, hi = 100) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0..100 -> -1..1 */
export const dev = (v: number) => (v - 50) / 50;
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** Deterministischer Zufall; Zustand liegt in world.rng, daher reproduzierbar und speicherbar. NIE Math.random in der Engine. */
export class Rng {
  constructor(private holder: { rng: number }) {}
  next(): number {
    let t = (this.holder.rng = (this.holder.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(lo: number, hi: number) { return lo + this.next() * (hi - lo); }
  int(lo: number, hi: number) { return Math.floor(this.range(lo, hi + 1)); }
  chance(p: number) { return this.next() < p; }
  /** Ereignis mit Jahreswahrscheinlichkeit p, geprüft pro Woche */
  yearly(p: number) { return this.next() < 1 - Math.pow(1 - clamp(p, 0, 0.9999), 1 / WEEKS); }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]!; }
  normal(mean = 0, sd = 1) {
    const u = Math.max(1e-9, this.next());
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.next());
  }
  weighted<T>(items: readonly T[], weight: (t: T) => number): T | null {
    let sum = 0;
    const ws = items.map((i) => { const x = Math.max(0, weight(i)); sum += x; return x; });
    if (sum <= 0) return null;
    let r = this.next() * sum;
    for (let i = 0; i < items.length; i++) { r -= ws[i]!; if (r <= 0) return items[i]!; }
    return items[items.length - 1]!;
  }
}
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Arbeitskontext eines Ticks. */
export interface Ctx { w: World; rng: Rng }
export const ctxOf = (w: World): Ctx => ({ w, rng: new Rng(w) });
export const newId = (w: World, prefix: string): Id => `${prefix}${w.nextId++}`;

export const age = (w: World, p: Person) => (((p.death ? p.death.week : w.week) - p.birthWeek) / WEEKS);
export const isAdult = (w: World, p: Person) => age(w, p) >= 18;
export const living = (w: World) => w.order.map((id) => w.people[id]!).filter((p) => p && p.alive);
export const yearOf = (w: World, week = w.week) => w.startYear + Math.floor(week / WEEKS);

export const rel = (w: World, a: Id, b: Id): Relation | undefined => w.relations[`${a}>${b}`];
export const KIN: readonly RelationKind[] = ['parent', 'child', 'sibling', 'relative'];
export const isKin = (r?: Relation) => !!r && (KIN.includes(r.kind) || (!!r.role && KIN.includes(r.role)));
/** Gegenrolle: ist b für a 'boss', dann ist a für b 'subordinate'. */
export const INVERSE: Partial<Record<RelationKind, RelationKind>> = {
  parent: 'child', child: 'parent', boss: 'subordinate', subordinate: 'boss', teacher: 'pupilOf', pupilOf: 'teacher', ruler: 'subject', subject: 'ruler',
  mentor: 'mentee', mentee: 'mentor', crush: 'acquaintance',
};
export const inverseKind = (k: RelationKind): RelationKind => INVERSE[k] ?? k;
/** Liefert die Kante a>b und legt sie (samt Gegenkante) bei Bedarf an. */
export function ensureRel(w: World, a: Id, b: Id, kind: RelationKind = 'acquaintance', init: Partial<Relation> = {}): Relation {
  const mk = (x: Id, y: Id, k: RelationKind, i: Partial<Relation>): Relation => ({
    a: x, b: y, kind: k, role: null, affection: 0, trust: 35, respect: 50, fear: 0, attraction: 0, familiarity: 10, grievance: 0, debt: 0,
    lastContact: w.week, sinceWeek: w.week, ...i,
  });
  const k1 = `${a}>${b}`;
  const k2 = `${b}>${a}`;
  if (!w.relations[k1]) w.relations[k1] = mk(a, b, kind, init);
  if (!w.relations[k2]) w.relations[k2] = mk(b, a, inverseKind(kind), {});
  return w.relations[k1]!;
}
/** Alle Beziehungen von a zu noch lebenden Personen. */
export function relsOf(w: World, a: Id): Relation[] {
  const out: Relation[] = [];
  for (const id of w.order) {
    if (id === a || !w.people[id]?.alive) continue;
    const r = w.relations[`${a}>${id}`];
    if (r) out.push(r);
  }
  return out;
}
export function bump(r: Relation, d: Partial<Record<'affection' | 'trust' | 'respect' | 'fear' | 'attraction' | 'familiarity' | 'grievance' | 'debt', number>>) {
  for (const k of Object.keys(d) as (keyof typeof d)[]) r[k] = clamp(r[k] + d[k]!, k === 'affection' || k === 'debt' ? -100 : 0, 100);
}
/** Zustand verändern; starke Ausschläge werden gedämpft (nahe 0/100 weniger Wirkung). */
export function shift(p: Person, key: State, delta: number) {
  const v = p.state[key];
  const room = delta > 0 ? (100 - v) / 50 : v / 50;
  p.state[key] = clamp(v + delta * Math.min(1, room));
}

export interface EventInput {
  kind: EventKind; title: string; text: string; who: Id[]; importance: number; valence?: number; causeId?: number; why?: Reason[];
}
export const isOld = (w: World) => w.era === 'premodern';
/** So lange gilt dieselbe Schlagzeile derselben Person als Wiederholung und nicht mehr als Wendepunkt. */
const REPEAT_WEEKS = 6 * WEEKS;
const ALWAYS_NEWS: readonly EventKind[] = ['intervention', 'death', 'birth'];
/** Wer regiert, dessen privater Alltag ist Nebensache. */
const PRIVATE: readonly EventKind[] = ['school', 'work', 'money', 'love', 'family', 'friendship', 'conflict', 'mind'];
export function addEvent(w: World, e: EventInput): SimEvent {
  const ruling = PRIVATE.includes(e.kind) && w.folk?.areas.some((a) => a.rulerId === e.who[0]);
  let importance = clamp(ruling ? e.importance - 20 : e.importance);
  const main = w.people[e.who[0] ?? ''];
  if (main && !ALWAYS_NEWS.includes(e.kind)) {
    const key = `ev.${hash(e.title)}`;
    const last = main.flags[key];
    if (last !== undefined && w.week - last < REPEAT_WEEKS) importance = Math.min(importance, 24);
    main.flags[key] = w.week;
  }
  const ev: SimEvent = { id: w.nextId++, week: w.week, valence: 0, ...e, importance };
  w.events.push(ev);
  return ev;
}
export function remember(w: World, p: Person, m: Omit<Memory, 'week'>) {
  p.memories.push({ week: w.week, ...m });
  if (p.memories.length > 60) {
    let worst = 0;
    for (let i = 1; i < p.memories.length; i++) if (p.memories[i]!.intensity < p.memories[worst]!.intensity) worst = i;
    p.memories.splice(worst, 1);
  }
}
/** Abklingzeit: true (und neu gesetzt), wenn `weeks` seit dem letzten Mal vergangen sind. */
export function cooldown(w: World, p: Person, key: string, weeks: number): boolean {
  const last = p.flags[key];
  if (last !== undefined && w.week - last < weeks) return false;
  p.flags[key] = w.week;
  return true;
}
export const ready = (w: World, p: Person, key: string, weeks: number) => p.flags[key] === undefined || w.week - p.flags[key]! >= weeks;

export const pron = (p: Person) =>
  p.gender === 'female' ? { nom: 'sie', acc: 'sie', dat: 'ihr', pos: 'ihr' } : p.gender === 'male' ? { nom: 'er', acc: 'ihn', dat: 'ihm', pos: 'sein' } : { nom: p.firstName, acc: p.firstName, dat: p.firstName, pos: `${p.firstName}s` };
export const euro = (v: number) => `${Math.round(v).toLocaleString('de-DE')} €`;

/** Ab so viel eigener Kampfkraft (in Durchschnittsmenschen) kann kein Staat jemanden einfach festnehmen oder absetzen. */
const BEYOND_LAW = 2000;
const FORCE_KINDS = ['army', 'machines', 'supernatural', 'weapon'];
/** Steht jemand durch gehorsame Streitkräfte oder Kräfte faktisch über dem Gesetz? Sinkt deren Zahl oder Gehorsam (Sabotage), endet das. */
export const beyondLaw = (p: Person): boolean => p.powers.reduce((a, x) => a + (FORCE_KINDS.includes(x.kind) ? x.might * (x.reliability / 100) : 0), 0) >= BEYOND_LAW;
