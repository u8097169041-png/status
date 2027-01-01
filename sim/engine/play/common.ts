/** Szene: Zeilen schreiben, Anwesende, Wirkung auf Beziehungen. */
import { age, bump, clamp, ensureRel, living, newId, rel, type Ctx } from '../core';
import type { Id, Person, SceneLine, World } from '../types';

const SCENE_MAX = 400;

export function line(w: World, kind: SceneLine['kind'], who: Id | null, to: Id[], text: string, byUser = false): SceneLine {
  const l: SceneLine = { id: Number(newId(w, '')), week: w.week, kind, who, to, text, byUser };
  w.scene.push(l);
  if (w.scene.length > SCENE_MAX) w.scene.splice(0, w.scene.length - SCENE_MAX);
  return l;
}
/** Nähe für die Frage, wer gerade dabei ist. */
function weight(w: World, me: Person, p: Person): number {
  const r = rel(w, me.id, p.id);
  if (!r) return 0;
  const home = p.id === me.partnerId || me.parentIds.includes(p.id) || me.childIds.includes(p.id) ? 60 : 0;
  return home + r.familiarity + Math.abs(r.affection) / 2;
}
/** Wer in der Szene ist: zuletzt Beteiligte zuerst, dann die Nächststehenden. */
export function present(w: World, me: Person): Person[] {
  const ids: Id[] = [];
  for (let i = w.scene.length - 1, n = 0; i >= 0 && n < 12; i--, n++) {
    const l = w.scene[i]!;
    if (l.week < w.week - 2) break;
    for (const id of [...(l.byUser && l.who === me.id ? l.to : []), ...(l.who && l.who !== me.id && l.to.includes(me.id) ? [l.who] : [])]) if (!ids.includes(id)) ids.push(id);
  }
  const near = living(w).filter((p) => p.id !== me.id && weight(w, me, p) > 20).sort((a, b) => weight(w, me, b) - weight(w, me, a));
  const out = ids.map((id) => w.people[id]!).filter((p) => p?.alive);
  for (const p of near) if (!out.includes(p)) out.push(p);
  return out.slice(0, 5);
}
export const years = (w: World, p: Person) => Math.floor(age(w, p));

export type Delta = Partial<Record<'affection' | 'trust' | 'respect' | 'fear' | 'grievance' | 'familiarity' | 'debt', number>>;
/** Wirkung auf die Haltung von p gegenüber der gesteuerten Person; Persönlichkeit dämpft oder verstärkt. */
export function affect(c: Ctx, p: Person, me: Person, d: Delta, factor = 1): void {
  const w = c.w;
  ensureRel(w, p.id, me.id);
  const e = w.relations[`${p.id}>${me.id}`]!;
  const thin = 1 + (p.traits.neuroticism - 50) / 150;
  const soft = 1 + (p.traits.agreeableness - 50) / 150;
  const out: Delta = {};
  for (const [k, v] of Object.entries(d) as [keyof Delta, number][]) {
    const bad = k === 'fear' || k === 'grievance' ? v > 0 : v < 0;
    out[k] = v * factor * (bad ? thin : soft);
  }
  bump(e, out);
  e.lastContact = w.week;
  e.familiarity = clamp(e.familiarity + 0.5);
  const back = w.relations[`${me.id}>${p.id}`];
  if (back) { back.lastContact = w.week; back.familiarity = clamp(back.familiarity + 0.5); }
}
export type Snap = { affection: number; trust: number; fear: number };
export const snap = (w: World, p: Person, me: Person): Snap => {
  const e = rel(w, p.id, me.id);
  return { affection: e?.affection ?? 0, trust: e?.trust ?? 35, fear: e?.fear ?? 0 };
};
/** Eine kurze Folge-Zeile, wenn sich wirklich etwas verschoben hat. */
export function shiftNote(name: string, a: Snap, b: Snap): string | null {
  const fear = b.fear - a.fear;
  const trust = b.trust - a.trust;
  const aff = b.affection - a.affection;
  if (fear >= 7) return `${name} hat jetzt mehr Angst vor dir.`;
  if (trust <= -3) return `${name} vertraut dir weniger.`;
  if (aff <= -5) return `${name} mag dich weniger.`;
  if (trust >= 4) return `${name} vertraut dir mehr.`;
  if (aff >= 6) return `${name} mag dich mehr.`;
  return null;
}
/** Wie oft in dieser Woche schon dasselbe bei derselben Person: Wiederholtes wirkt immer weniger. */
export function damp(w: World, me: Person, key: string): number {
  const k = `play.${key}`;
  const v = me.flags[k] ?? 0;
  const n = Math.floor(v / 100) === w.week ? v % 100 : 0;
  me.flags[k] = w.week * 100 + Math.min(99, n + 1);
  return 1 / (1 + n * n);
}
