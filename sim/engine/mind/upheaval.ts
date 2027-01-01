/** Folgen von Machtausübung und Gegenwehr: Verletzungen, Beschwerdefolgen, Sturz, Nachfolge, Haft. Alles mit Ursachenkette. */
import type { ActionCtx } from '../actions';
import { addEvent, bump, clamp, type Ctx, ensureRel, type EventInput, remember, shift, beyondLaw } from '../core';
import type { Id, Memory, Org, Person, Reason, Relation, RelationKind, SimEvent } from '../types';
import { genitive } from './text';
import { leads, officeOf, pressure, viewOf } from './view';

/** Ereignis zwischen zwei Menschen schreiben und an das vorige Glied der Kette hängen. */
export function record(c: Ctx, a: Person, b: Person, e: Omit<EventInput, 'who' | 'causeId'> & { who?: Id[] }): SimEvent {
  const ev = addEvent(c.w, { who: [a.id, b.id], causeId: a.flags[`mind.cause.${b.id}`] ?? b.flags[`mind.cause.${a.id}`], ...e });
  a.flags[`mind.cause.${b.id}`] = ev.id;
  b.flags[`mind.cause.${a.id}`] = ev.id;
  return ev;
}

export interface Blow { fear?: number; grievance?: number; affection?: number; trust?: number; respect?: number; stress?: number; mood?: number; self?: number; autonomy?: number; security?: number; energy?: number }
/** other erleidet etwas durch me. Wirkung sättigt sich: Wer schon alles fürchtet, fürchtet kaum mehr. */
export function wound(c: Ctx, me: Person, victim: Person, b: Blow, mem?: Omit<Memory, 'week' | 'about'>): Relation {
  const r = ensureRel(c.w, victim.id, me.id);
  const thin = 0.75 + victim.traits.neuroticism / 200;
  const up = (d: number | undefined, v: number) => (d ?? 0) * thin * ((d ?? 0) > 0 ? clamp(1.15 - v / 100, 0.1, 1) : 1);
  const down = (d: number | undefined, v: number) => (d ?? 0) * ((d ?? 0) < 0 ? clamp(0.3 + v / 100, 0.1, 1) : 1);
  bump(r, { fear: up(b.fear, r.fear) * (1.3 - victim.traits.courage / 170), grievance: up(b.grievance, r.grievance), affection: down(b.affection, (r.affection + 100) / 2), trust: down(b.trust, r.trust), respect: down(b.respect, r.respect) });
  r.lastContact = c.w.week;
  if (b.stress) shift(victim, 'stress', b.stress * thin);
  if (b.mood) shift(victim, 'mood', b.mood * thin);
  if (b.self) shift(victim, 'selfEsteem', b.self * thin);
  if (b.energy) shift(victim, 'energy', b.energy);
  if (b.autonomy) victim.needs.autonomy = clamp(victim.needs.autonomy + b.autonomy, 4, 97);
  if (b.security) victim.needs.security = clamp(victim.needs.security + b.security, 4, 97);
  if (mem) remember(c.w, victim, { ...mem, about: [me.id] });
  return r;
}
/** Machtmissbrauch zählen: sichtbar für andere Module und Grundlage für Beweise. */
export function countAbuse(c: Ctx, me: Person, harm: number, victim?: Person): void {
  me.flags['mind.abuse'] = (me.flags['mind.abuse'] ?? 0) + harm;
  me.flags['mind.lastAbuse'] = c.w.week;
  me.state.entitlement = clamp(me.state.entitlement + harm * 0.7 * (1 - me.state.entitlement / 100));
  if (!victim) return;
  const k = `mind.evidence.${me.id}`;
  const note = harm * (2 + victim.traits.intelligence / 18);
  victim.flags[k] = clamp((victim.flags[k] ?? 0) + note * (1 - (victim.flags[k] ?? 0) / 100) * 0.5);
}

/** Haft. Die Entlassung (prisonUntil erreicht) gehört zu life. */
export function jail(c: Ctx, p: Person, weeks: number): void {
  if (beyondLaw(p)) return;
  p.prisonUntil = Math.max(p.prisonUntil ?? 0, c.w.week + Math.round(weeks));
  p.occupation = 'prisoner';
  p.job = null;
}

function swapRole(w: Ctx['w'], a: Id, b: Id, kind: RelationKind, inv: RelationKind): void {
  const ab = ensureRel(w, a, b, kind);
  const ba = w.relations[`${b}>${a}`]!;
  for (const [r, k] of [[ab, kind], [ba, inv]] as const) {
    const plain = ['boss', 'subordinate', 'ruler', 'subject', 'colleague', 'acquaintance', 'stranger'].includes(r.kind);
    if (plain && !r.locked) { r.kind = k; r.role = null; } else r.role = k;
  }
}
/** Alte Über-/Unterordnung auflösen. */
function endRole(w: Ctx['w'], a: Id, b: Id, to: RelationKind): void {
  const roles = ['boss', 'subordinate', 'ruler', 'subject'];
  for (const key of [`${a}>${b}`, `${b}>${a}`]) {
    const r = w.relations[key];
    if (!r) continue;
    if (r.role && roles.includes(r.role)) r.role = null;
    if (roles.includes(r.kind) && !r.locked) r.kind = to;
  }
}

export type Fall = 'revolt' | 'legal' | 'resign';
/** Wer folgt nach? Bündnispartner zuerst, sonst die überzeugendste Person der Organisation. */
export function successorFor(c: Ctx, leader: Person, org: Org | null, by: Person | null): Person | null {
  const { w } = c;
  let best: Person | null = null;
  let top = -Infinity;
  for (const id of w.order) {
    const p = w.people[id]!;
    if (!p.alive || p.id === leader.id || p.prisonUntil !== null || (w.week - p.birthWeek) / 52 < 18) continue;
    const ally = !!by && (by.id === id || !!by.flags[`mind.ally.${id}`]);
    const member = org ? p.orgIds.includes(org.id) : leader.partnerId !== id && !!w.relations[`${id}>${leader.id}`];
    if (!member && !ally) continue;
    const mine = by ? w.relations[`${id}>${by.id}`] : undefined;
    const s = p.power * 0.5 + p.skills.leadership * 0.4 + p.traits.charisma * 0.25 + p.values.power * 0.2 + p.traits.ambition * 0.2 + (ally ? 22 : 0) + (by?.id === id ? 14 : 0) + (mine ? mine.affection * 0.05 : 0) - (w.relations[`${id}>${leader.id}`]?.affection ?? 0) * (by ? 0.15 : -0.15);
    if (s > top) { top = s; best = p; }
  }
  return best;
}

const TITLES: Record<Fall, (l: string, o: string) => string> = {
  revolt: (l, o) => `${l} wird gestürzt${o}`, legal: (l, o) => `${l} muss gehen${o}`, resign: (l, o) => `${l} tritt zurück${o}`,
};
/** Machtwechsel mit allen Folgen. Gibt die Nachfolge zurück. */
export function topple(c: Ctx, leader: Person, by: Person | null, how: Fall, why: Reason[], evidence = 0): Person | null {
  const { w, rng } = c;
  const org = (by && officeOf(w, leader, by)) || officeOf(w, leader);
  const next = successorFor(c, leader, org, by);
  const wasRuler = leader.occupation === 'ruler';
  const harsh = how === 'resign' ? 0.2 : 1;
  const before = leader.basePower;
  const job = leader.job;
  const n = leader.firstName;

  leader.basePower = clamp(before * (how === 'resign' ? 0.75 : 0.42));
  leader.reputation = clamp(leader.reputation - 24 * harsh + (how === 'resign' ? 6 : 0));
  leader.state.entitlement *= how === 'resign' ? 0.7 : 0.6;
  leader.flags['mind.fallen'] = w.week;
  leader.flags['mind.powerFall'] = w.week; // die Kränkung steckt schon hier
  const sameOrg = !!job && (!org || job.orgId === org.id || job.orgId === null);
  if (sameOrg || wasRuler) { leader.job = null; if (wasRuler || leader.occupation === 'employed') leader.occupation = (w.week - leader.birthWeek) / 52 > 62 ? 'retired' : 'unemployed'; }
  if (org && how !== 'resign' && org.kind !== 'school') leader.orgIds = leader.orgIds.filter((x) => x !== org.id);
  if (how !== 'resign') {
    shift(leader, 'selfEsteem', -18); shift(leader, 'mood', -26); shift(leader, 'stress', 24); shift(leader, 'resentment', 24);
    remember(w, leader, { text: by ? `${by.firstName} bringt ${n} zu Fall. Alles, was selbstverständlich war, ist weg.` : `${n} verliert Amt und Einfluss.`, valence: -88, intensity: 92, about: by ? [by.id] : [], tag: 'loss' });
    if (by) { const r = ensureRel(w, leader.id, by.id); bump(r, { affection: -45, trust: -40, grievance: 55, respect: 8, fear: 12 }); }
  } else { shift(leader, 'stress', -12); remember(w, leader, { text: `${n} gibt die Macht freiwillig ab.`, valence: 25, intensity: 60, about: next ? [next.id] : [], tag: 'power' }); }

  let jailWeeks = 0;
  const guilt = clamp(evidence + (leader.flags['mind.abuse'] ?? 0) * 0.4);
  const realm = wasRuler || org?.kind === 'realm';
  if (how !== 'resign' && rng.chance(realm ? 0.5 : guilt > 75 && (org?.oversight ?? 50) > 30 && org?.kind !== 'school' ? 0.18 : 0)) { jailWeeks = rng.int(40, realm ? 260 : 120); jail(c, leader, jailWeeks); }

  if (org) { org.leaderId = next?.id ?? null; }
  if (next) {
    next.basePower = clamp(next.basePower + (before - next.basePower) * (realm ? 0.55 : 0.12) + 4, next.basePower, 92);
    next.reputation = clamp(next.reputation + 8);
    if (org && !next.orgIds.includes(org.id)) next.orgIds.push(org.id);
    if (wasRuler) { next.occupation = 'ruler'; next.job = job && sameOrg ? { ...job, sinceWeek: w.week, satisfaction: 70, performance: 55 } : null; next.education.track = null; }
    else if (job && sameOrg && next.job) next.job = { ...job, title: job.title, sinceWeek: w.week, satisfaction: 72, performance: 55 };
    shift(next, 'selfEsteem', 12); shift(next, 'mood', 14); shift(next, 'stress', 8);
    remember(w, next, { text: how === 'resign' ? `${n} übergibt ${next.firstName} die Verantwortung.` : `${next.firstName} übernimmt die Macht von ${n}.`, valence: 72, intensity: 80, about: [leader.id], tag: 'power' });
    next.flags['mind.rose'] = w.week;
  }
  // Umfeld neu ordnen
  const role: [RelationKind, RelationKind] = realm ? ['ruler', 'subject'] : ['boss', 'subordinate'];
  for (const id of w.order) {
    const p = w.people[id]!;
    if (!p.alive || id === leader.id) continue;
    const old = w.relations[`${id}>${leader.id}`];
    if (old) { endRole(w, id, leader.id, 'acquaintance'); if (how !== 'resign') old.fear *= jailWeeks ? 0.25 : 0.45; }
    if (next && id !== next.id && org && org.kind !== 'school' && p.orgIds.includes(org.id)) swapRole(w, id, next.id, ...role);
  }
  if (org && by) {
    // Gerechte Nachfolger schaffen Regeln, Machthungrige räumen sie ab
    const fair = next ? (next.values.fairness + next.traits.honesty - 100) / 100 : 0.3;
    org.oversight = clamp(org.oversight + fair * 26 + (how === 'legal' ? 8 : 2), 2, 96);
    org.climate = clamp(org.climate + 10 + fair * 15);
  }
  const where = org ? ` (${org.name})` : '';
  const body = how === 'resign'
    ? `${n} gibt das Amt aus eigenem Entschluss ab.${next ? ` ${next.firstName} übernimmt.` : ' Die Nachfolge ist offen.'}`
    : how === 'legal'
      ? `Zu viele Belege, zu viele Zeugen: Die Vorwürfe gegen ${n} lassen sich nicht mehr wegwischen.${by ? ` ${by.firstName} hat den Anfang gemacht.` : ''}${next ? ` Die Leitung geht an ${next.firstName}.` : ''}`
      : `${by?.firstName ?? 'Der Widerstand'} und die Verbündeten stellen sich offen gegen ${n} – und diesmal weicht niemand zurück.${next ? ` ${next.firstName} übernimmt die Macht.` : ''}`;
  let fate = jailWeeks ? ` ${n} kommt in Haft.` : '';
  if (how !== 'resign' && realm) {
    leader.flags['mind.deposed'] = w.week;
    if (leader.job) { leader.job = null; leader.occupation = 'unemployed'; }
    if (!jailWeeks) {
      const exile = rng.chance(0.55);
      fate = exile ? ` ${n} flieht ins Exil.` : ` ${n} wird unter Hausarrest gestellt.`;
      leader.flags[exile ? 'mind.exile' : 'mind.arrest'] = w.week;
      if (exile) for (const id of w.order) if (id !== leader.id && id !== leader.partnerId && w.relations[`${id}>${leader.id}`]) w.people[id]!.flags[`mind.fled.${leader.id}`] = w.week;
    }
  }
  const text = body + fate;
  const who = [leader, by, next].filter((p, i, a): p is Person => !!p && a.indexOf(p) === i).map((p) => p.id);
  const ev: Omit<EventInput, 'causeId'> = { kind: 'power', title: TITLES[how](n, where), text, who, importance: how === 'resign' ? 66 : realm ? 92 : 80, valence: how === 'resign' ? 15 : -85, why };
  if (by) { const e = record(c, by, leader, ev); for (const id of who) if (id !== leader.id) w.people[id]!.flags[`mind.cause.${leader.id}`] = e.id; } else addEvent(w, ev);
  for (const key of Object.keys(by?.flags ?? {})) if (key === `mind.plot.${leader.id}`) delete by!.flags[key];
  return next;
}
/** Führt diese Person etwas, aus dem man sie entfernen kann? */
export const toppleable = (c: Ctx, foe: Person, me: Person): boolean => !beyondLaw(foe) && (foe.occupation === 'ruler' || !!officeOf(c.w, foe, me) || (viewOf(c.w, me).rels.some((r) => r.b === foe.id && (r.kind === 'ruler' || r.role === 'ruler')) && foe.power > 45));

/** Der Mächtige wird in die Schranken gewiesen, behält aber seine Stellung. */
export function rebuke(c: Ctx, foe: Person, me: Person, strength: number): void {
  if (beyondLaw(foe)) strength *= 0.2; // Ermahnungen prallen an einer Streitmacht ab
  foe.flags['mind.watched'] = c.w.week;
  foe.basePower = clamp(foe.basePower - 4 - strength * 7, 5);
  foe.reputation = clamp(foe.reputation - 3 - strength * 10);
  foe.state.entitlement = clamp(foe.state.entitlement * (0.86 - strength * 0.15));
  shift(foe, 'stress', 9 * strength + 4);
  shift(foe, 'mood', -8);
  const r = ensureRel(c.w, me.id, foe.id);
  r.fear *= 0.58 - strength * 0.2;
  r.grievance *= 0.72;
  const back = c.w.relations[`${foe.id}>${me.id}`]!;
  bump(back, { respect: 12, grievance: 14, affection: -8 });
  me.flags['mind.helpless'] = (me.flags['mind.helpless'] ?? 0) * 0.55;
  shift(me, 'selfEsteem', 8 + strength * 5);
  me.needs.autonomy = clamp(me.needs.autonomy + 16);
}
/** Vergeltung nach gescheitertem Widerstand: Härte hängt am Charakter und an der Kontrolle des Mächtigen. */
export function retaliate(c: ActionCtx, foe: Person, me: Person, heat: number): 'none' | 'mild' | 'hard' | 'jail' {
  const { w, rng } = c;
  const v = viewOf(w, foe);
  me.flags['mind.helpless'] = clamp((me.flags['mind.helpless'] ?? 0) + 5 + heat * 8);
  me.flags[`mind.failed.${foe.id}`] = w.week;
  const back = ensureRel(w, foe.id, me.id);
  bump(back, { grievance: 16 * heat, affection: -12 * heat, trust: -18 * heat });
  const cruelty = clamp(1.05 - v.conscience * 1.1 + foe.state.entitlement / 250 - v.oversight / 190 + heat * 0.12, 0, 1);
  if (!rng.chance(cruelty)) return 'none';
  const realm = (foe.occupation === 'ruler' || officeOf(w, foe)?.kind === 'realm') && v.oversight < 45;
  if (realm && heat > 0.7 && rng.chance(cruelty * 0.45)) {
    jail(c, me, rng.int(26, 156));
    wound(c, foe, me, { fear: 30, grievance: 25, affection: -20, stress: 22, mood: -20 }, { text: `${foe.firstName} lässt ${me.firstName} für den Widerstand einsperren.`, valence: -92, intensity: 94, tag: 'abuse' });
    countAbuse(c, foe, 1, me);
    return 'jail';
  }
  const hard = rng.chance(cruelty * heat);
  wound(c, foe, me, { fear: hard ? 20 : 10, grievance: hard ? 18 : 9, affection: -10, stress: hard ? 16 : 8, self: -5, autonomy: -10 }, { text: `${foe.firstName} lässt ${me.firstName} für die Gegenwehr büßen.`, valence: hard ? -72 : -48, intensity: hard ? 70 : 46, tag: 'abuse' });
  countAbuse(c, foe, hard ? 0.8 : 0.4, me);
  if (hard && me.job && leads(w, foe, me) && v.oversight < 70 && rng.chance(0.3)) { me.job = null; me.occupation = 'unemployed'; me.orgIds = me.orgIds.filter((o) => w.orgs[o]?.leaderId !== foe.id); return 'hard'; }
  return hard ? 'hard' : 'mild';
}
export const cutTies = (c: Ctx, a: Id, b: Id, to: RelationKind): void => {
  endRole(c.w, a, b, to);
  for (const k of [`${a}>${b}`, `${b}>${a}`]) { const r = c.w.relations[k]; if (r && !r.locked && ['friend', 'bestFriend', 'crush', 'partner', 'spouse', 'colleague', 'boss'].includes(r.kind)) r.kind = to; }
};
export const weight = (c: ActionCtx): number => (c.other && c.rel ? pressure(c.w, c.me, c.other, c.rel) : 0);
export const byName = (p: Person) => genitive(p.firstName);
