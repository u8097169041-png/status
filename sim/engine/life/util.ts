/** Kleine Helfer des Lebensmoduls: Sprache, Zustände, Krankheiten, Fertigkeiten, Familie. */
import { age, clamp, pron, rel, shift, WEEKS, type Ctx } from '../core';
import type { Condition, EducationLevel, Person, Skill, State, World } from '../types';

/** Woche im Kalenderjahr, 0..51 (Woche 0 = Anfang Januar) */
export const yearWeek = (w: World) => w.week % WEEKS;
/** Genitiv eines Namens: Maras, Hans' */
export const gen = (name: string) => (/[sßxz]$/i.test(name) ? `${name}’` : `${name}s`);
/** Possessiv mit Endung: "ihre", "seinen"; bei diverse steht der Name im Genitiv. */
export const poss = (p: Person, ending = '') => (p.gender === 'diverse' ? gen(p.firstName) : pron(p).pos + ending);
/** geschlechtsabhängige Wortform */
export const gw = (p: Person, f: string, m: string, d = `${m}:in`) => (p.gender === 'female' ? f : p.gender === 'male' ? m : d);
export const gradeText = (g: number) => g.toFixed(1).replace('.', ',');
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const joinNames = (n: string[]) => (n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}`);

/** vom Nutzer gesteuerte Person: trifft Lebensentscheidungen selbst */
export const steered = (w: World, p: Person) => w.controlledId === p.id;
export const flag = (p: Person, k: string) => p.flags[k] ?? 0;
/** noch laufender Zeitraum? Flag enthält die Endwoche. */
export const until = (w: World, p: Person, k: string) => (p.flags[k] ?? -1e9) > w.week;
/** Zustand sanft Richtung Zielwert ziehen; konkurriert friedlich mit der Rückkehr zum Grundniveau in mind/. */
export const pull = (p: Person, key: State, target: number, rate: number) => { p.state[key] = clamp(p.state[key] + (target - p.state[key]) * rate); };
export const feel = (p: Person, d: Partial<Record<State, number>>) => { for (const k of Object.keys(d) as State[]) shift(p, k, d[k]!); };
export const need = (p: Person, k: keyof Person['needs'], d: number) => { p.needs[k] = clamp(p.needs[k] + d); };

/** Fertigkeit üben: je höher, desto langsamer; Intelligenz beschleunigt. */
export function gainSkill(p: Person, k: Skill, amount: number) {
  p.skills[k] = clamp(p.skills[k] + amount * (1 - p.skills[k] / 105) * (0.6 + p.traits.intelligence / 125));
}

export const cond = (p: Person, key: string): Condition | undefined => p.conditions.find((x) => x.key === key);
export const sev = (p: Person, key: string) => cond(p, key)?.severity ?? 0;
export const dropCond = (p: Person, key: string) => { p.conditions = p.conditions.filter((x) => x.key !== key); };
/** Gesamtlast durch Krankheiten, 0..100 */
export const burden = (p: Person) => Math.min(100, p.conditions.reduce((a, x) => a + x.severity * (x.chronic ? 0.4 : 0.6), 0));

/** Was ein Abschluss ermöglicht. "upper" und "vocational" sind gleichrangig, aber nicht austauschbar. */
const EDU_RANK: Record<EducationLevel, number> = { none: 0, primary: 1, lower: 2, middle: 3, upper: 4, vocational: 4, bachelor: 6, master: 7, doctorate: 8 };
export const eduRank = (l: EducationLevel) => EDU_RANK[l];
export const hasAbitur = (p: Person) => p.education.level === 'upper' || EDU_RANK[p.education.level] >= 6 || flag(p, 'life.abitur') === 1;
export function qualifies(p: Person, needed: EducationLevel): boolean {
  if (needed === 'upper') return hasAbitur(p);
  if (needed === 'vocational') return p.education.level === 'vocational' || EDU_RANK[p.education.level] >= 6 || flag(p, 'life.vocational') === 1;
  return EDU_RANK[p.education.level] >= EDU_RANK[needed];
}
/** höchster Abschluss darf nur steigen */
export function raiseEdu(p: Person, l: EducationLevel) {
  if (l === 'upper') p.flags['life.abitur'] = 1;
  if (l === 'vocational') p.flags['life.vocational'] = 1;
  if (EDU_RANK[l] >= EDU_RANK[p.education.level]) p.education.level = l;
}
export const EDU_LABEL: Record<EducationLevel, string> = {
  none: 'kein Abschluss', primary: 'Grundschule', lower: 'Hauptschulabschluss', middle: 'mittlerer Schulabschluss', upper: 'Abitur', vocational: 'abgeschlossene Ausbildung',
  bachelor: 'Bachelor', master: 'Master', doctorate: 'Promotion',
};

export const partnerOf = (w: World, p: Person): Person | null => { const q = p.partnerId ? w.people[p.partnerId] : undefined; return q?.alive ? q : null; };
export const childrenOf = (w: World, p: Person) => p.childIds.map((i) => w.people[i]).filter((q): q is Person => !!q?.alive);
export const minorKids = (w: World, p: Person) => childrenOf(w, p).filter((q) => age(w, q) < 18);
export const parentsOf = (w: World, p: Person) => p.parentIds.map((i) => w.people[i]).filter((q): q is Person => !!q?.alive);
export const siblingsOf = (w: World, p: Person) => {
  const ids = new Set(parentIdsAll(w, p));
  ids.delete(p.id);
  return [...ids].map((i) => w.people[i]).filter((q): q is Person => !!q?.alive);
};
const parentIdsAll = (w: World, p: Person) => p.parentIds.flatMap((i) => w.people[i]?.childIds ?? []);
/** gemeinsamer Haushalt: verheiratet oder seit über einem Jahr ein Paar, beide erwachsen und nicht in Haft */
export function household(w: World, p: Person): Person | null {
  const q = partnerOf(w, p);
  if (!q || age(w, p) < 18 || age(w, q) < 18 || p.occupation === 'prisoner' || q.occupation === 'prisoner') return null;
  const r = rel(w, p.id, q.id);
  return !r || r.kind === 'spouse' || w.week - r.sinceWeek > WEEKS ? q : null;
}
/** Vorgesetzte Person, falls Teil der Simulation */
export function bossOf(w: World, p: Person): Person | null {
  const o = p.job?.orgId ? w.orgs[p.job.orgId] : undefined;
  const l = o?.leaderId && o.leaderId !== p.id ? w.people[o.leaderId] : undefined;
  if (l?.alive) return l;
  return null;
}
export function roomForNewcomer(c: Ctx): boolean {
  const { w } = c;
  if (!w.settings.newcomers) return false;
  let n = 0;
  for (const id of w.order) { const p = w.people[id]; if (p?.alive) n += p.pregnancy ? 2 : 1; }
  return n < w.settings.maxPeople;
}
/** "in Strafhaft" usw. ausschließen: kann frei über den Alltag verfügen */
export const free = (p: Person) => p.occupation !== 'prisoner';
export const isWorking = (p: Person) => !!p.job && (p.occupation === 'employed' || p.occupation === 'selfEmployed' || p.occupation === 'ruler' || p.occupation === 'criminal');
