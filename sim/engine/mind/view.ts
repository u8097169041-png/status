/** Blick einer Person auf ihre Lage: Wer hat Macht über sie, wer steht ihr nahe, wer kontrolliert sie selbst? Einmal je Woche berechnet. */
import { clamp, relsOf, WEEKS } from '../core';
import type { Id, Org, Person, Relation, RelationKind, World } from '../types';

/** Kontrolle durch Gesellschaft/Recht, wenn keine Organisation zuständig ist. */
export const DEFAULT_OVERSIGHT = 62;
/** Nach einer erfolgreichen Beschwerde schaut die Umgebung so viele Wochen genauer hin. */
const WATCHED_WEEKS = 78;
const WATCHED_BONUS = 28;
const ABOVE: readonly RelationKind[] = ['boss', 'ruler', 'teacher'];
const BELOW: readonly RelationKind[] = ['subordinate', 'subject', 'pupilOf'];

export interface View {
  week: number;
  age: number;
  rels: Relation[];
  backs: (Relation | undefined)[];
  /** Person, unter der ich am meisten leide */
  foe: { id: Id; score: number; rel: Relation } | null;
  /** Gesamtdruck durch andere, 0..100 */
  load: number;
  /** wirksame Kontrolle über MEIN Handeln, 0..100 */
  oversight: number;
  office: Org | null; // von mir geleitete Organisation
  below: number; // Anzahl der Menschen unter mir
  candid: number; // 0..1: ehrliche, vertraute Menschen, die mir die Meinung sagen
  closeness: number; // 0..100
  regard: number; // entgegengebrachter Respekt, 0..100
  follow: number; // Gefolgschaft, 0..100
  conscience: number; // 0..1
  support: number; // verschworene Unterstützung, 0..100
}

const is = (r: Relation | undefined, set: readonly RelationKind[]) => !!r && (set.includes(r.kind) || (!!r.role && set.includes(r.role)));
export const ageOf = (w: World, p: Person) => (w.week - p.birthWeek) / WEEKS;
export const leads = (w: World, leader: Person, member: Person) => member.orgIds.some((o) => w.orgs[o]?.leaderId === leader.id);

/** Steht other kraft Rolle über me? */
export function isAbove(w: World, me: Person, other: Person, r: Relation | undefined): boolean {
  if (is(r, ABOVE)) return true;
  if (is(r, ['parent']) && ageOf(w, me) < 18) return true;
  return leads(w, other, me) && !leads(w, me, other);
}
export function isBelow(w: World, me: Person, other: Person, r: Relation | undefined): boolean {
  if (is(r, BELOW)) return true;
  if (is(r, ['child']) && ageOf(w, other) < 18) return true;
  return leads(w, me, other) && !leads(w, other, me);
}
/** Zugriff von me auf other, 0..1: Rolle plus Machtgefälle. */
export function reach(w: World, me: Person, other: Person, r: Relation | undefined): number {
  const v = (isBelow(w, me, other, r) ? 0.5 : 0.25) + (me.power - other.power) / 80;
  return clamp(me.prisonUntil !== null ? v * 0.3 : v, 0, 1);
}
/** So viele Wochen wirkt eine gewonnene Auseinandersetzung nach. */
const TRUCE_WEEKS = 130;
export const truce = (w: World, me: Person, other: Person) => w.week - (me.flags[`mind.truce.${other.id}`] ?? -999) < TRUCE_WEEKS;
/** Herrschaft, die sich nicht einfach wegschieben lässt: unkontrolliert und übermächtig. */
export function entrenched(w: World, p: Person): boolean {
  const o = officeOf(w, p);
  return (p.occupation === 'ruler' || o?.kind === 'realm' || o?.kind === 'gang') && (o?.oversight ?? oversightOn(w, p)) < 35;
}
/** Wie sehr other auf me lastet, 0..100. */
export function pressure(w: World, me: Person, other: Person, r: Relation): number {
  if (r.fear < 8 && r.grievance < 8 && r.affection > 0) return 0;
  const above = isAbove(w, me, other, r);
  let ctrl = clamp((above ? 0.55 : 0.35) + (other.power - me.power) / 70, 0, 1);
  if (other.prisonUntil !== null) ctrl *= 0.3;
  if (me.flags[`mind.fled.${other.id}`] !== undefined) ctrl *= 0.12; // geflohen: außer Reichweite
  if (truce(w, me, other)) ctrl *= 0.45; // nach erfolgreicher Gegenwehr hält sich die andere Seite zurück
  if (ctrl <= 0) return 0;
  const hostility = r.fear * 0.5 + r.grievance * 0.42 + Math.max(0, -r.affection) * 0.3;
  const pride = above ? other.state.entitlement * 0.2 : 0;
  return clamp(ctrl * (hostility * 1.05 + pride - Math.max(0, r.affection) * 0.15));
}
/** Von p geleitete Organisation; bei mehreren die am wenigsten kontrollierte. */
export function officeOf(w: World, p: Person, member?: Person): Org | null {
  let best: Org | null = null;
  for (const id of p.orgIds) {
    const o = w.orgs[id];
    if (!o || o.leaderId !== p.id || (member && !member.orgIds.includes(id))) continue;
    if (!best || o.oversight < best.oversight) best = o;
  }
  return best;
}
export function oversightOn(w: World, p: Person): number {
  const own = officeOf(w, p);
  let v = own?.oversight ?? DEFAULT_OVERSIGHT;
  if (!own && p.orgIds.length) {
    let s = 0;
    let n = 0;
    for (const id of p.orgIds) if (w.orgs[id]) { s += w.orgs[id]!.oversight; n++; }
    if (n) v = s / n;
  }
  const watched = p.flags['mind.watched'];
  if (watched !== undefined && w.week - watched < WATCHED_WEEKS) v += WATCHED_BONUS;
  return clamp(v);
}
export function conscienceOf(p: Person): number {
  const t = p.traits;
  return (t.honesty * 0.32 + t.empathy * 0.28 + t.agreeableness * 0.12 + p.values.benevolence * 0.14 + p.values.fairness * 0.14) / 100;
}
/** Verschworene Unterstützung: viele schwache Verbündete ergeben zusammen echte Gegenmacht. */
export function supportOf(w: World, p: Person, rels: Relation[]): number {
  if (!p.flags['mind.allies']) return 0;
  let s = 0;
  for (const r of rels) {
    const f = p.flags[`mind.ally.${r.b}`];
    if (f) s += (f / 100) * (12 + w.people[r.b]!.power * 0.4);
  }
  return 100 * (1 - Math.exp(-s / 70));
}

const cache = new WeakMap<Person, View>();
/** Lage neu erfassen (mindTick) … */
export function look(w: World, p: Person): View {
  const rels = relsOf(w, p.id);
  const backs: (Relation | undefined)[] = [];
  let foe: View['foe'] = null;
  let load = 0, below = 0, candid = 0, close = 0, regard = 0, regardN = 0, follow = 0;
  for (const r of rels) {
    const o = w.people[r.b]!;
    const back = w.relations[`${r.b}>${p.id}`];
    backs.push(back);
    const pr = pressure(w, p, o, r);
    if (pr > 0) {
      load += pr;
      if (pr > 12 && (!foe || pr > foe.score)) foe = { id: r.b, score: pr, rel: r };
    }
    if (isBelow(w, p, o, r)) below++;
    if (r.affection > 15 && r.trust > 35) {
      const stale = clamp(1.25 - (w.week - r.lastContact) / 40, 0.35, 1);
      close += (r.affection / 100) * (r.trust / 100) * stale;
      if (r.trust > 55 && o.traits.honesty > 58 && (!back || back.fear < 35)) candid += (o.traits.honesty - 50) / 120;
    }
    if (back) {
      const k = 0.15 + back.familiarity / 100;
      regard += back.respect * k;
      regardN += k;
      const f = (back.respect + back.trust + Math.max(0, back.affection)) / 3;
      if (f > 50) follow += (f - 50) / 50;
      else if (back.fear > 55) follow += (back.fear - 50) / 120;
    }
  }
  const v: View = {
    week: w.week, age: ageOf(w, p), rels, backs, foe, load: 100 * (1 - Math.exp(-load / 75)), oversight: oversightOn(w, p), office: officeOf(w, p), below,
    candid: clamp(candid, 0, 1), closeness: 100 * (1 - Math.exp(-close / 1.5)), regard: regardN ? (regard + 50 * 0.5) / (regardN + 0.5) : 50,
    follow: 100 * (1 - Math.exp(-follow / 4)), conscience: conscienceOf(p), support: supportOf(w, p, rels),
  };
  cache.set(p, v);
  return v;
}
/** … und in derselben Woche wiederverwenden. */
export function viewOf(w: World, p: Person): View {
  const v = cache.get(p);
  return v && v.week === w.week ? v : look(w, p);
}
