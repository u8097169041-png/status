/** Zahlen der Simulation in Worte fassen, damit Erzählung und Gespräch nicht nach Tabelle klingen. */
import { age, euro, WEEKS } from '../engine/core';
import type { EducationLevel, Occupation, Person, Relation, RelationKind, World } from '../engine/types';

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const when = (w: World, week: number) => {
  const i = ((week % WEEKS) + WEEKS) % WEEKS;
  return `${MONTHS[Math.floor((i * 12) / WEEKS)]} ${w.startYear + Math.floor(week / WEEKS)}`;
};
const g = (p: Person, f: string, m: string, d: string) => (p.gender === 'female' ? f : p.gender === 'male' ? m : d);
const OCC: Record<Occupation, (p: Person) => string> = {
  infant: () => 'Kleinkind', pupil: (p) => g(p, 'Schülerin', 'Schüler', 'in der Schule'), apprentice: () => 'in Ausbildung', student: () => 'im Studium', employed: () => 'angestellt',
  selfEmployed: () => 'selbstständig', unemployed: () => 'arbeitslos', homemaker: () => 'kümmert sich um den Haushalt', retired: () => 'im Ruhestand', prisoner: () => 'im Gefängnis',
  ruler: (p) => g(p, 'Herrscherin', 'Herrscher', 'herrschend'), criminal: () => 'lebt von Straftaten',
};
export const EDU: Record<EducationLevel, string> = {
  none: 'kein Abschluss', primary: 'Grundschule', lower: 'Hauptschulabschluss', middle: 'mittlere Reife', upper: 'Abitur', vocational: 'Berufsausbildung', bachelor: 'Bachelor', master: 'Master', doctorate: 'Promotion',
};
export const REL: Record<RelationKind, string> = {
  stranger: 'fremd', acquaintance: 'flüchtig bekannt', friend: 'befreundet', bestFriend: 'engste Freundschaft', crush: 'heimlich verliebt in', partner: 'in einer Beziehung mit', spouse: 'verheiratet mit',
  ex: 'früher ein Paar', parent: 'Elternteil', child: 'eigenes Kind', sibling: 'Geschwister', relative: 'verwandt', classmate: 'gleiche Klasse', colleague: 'Arbeitskontakt', boss: 'vorgesetzt', subordinate: 'unterstellt',
  teacher: 'Lehrkraft', pupilOf: 'zu unterrichten', neighbor: 'Nachbarschaft', rival: 'Rivalität', enemy: 'Feindschaft', ruler: 'herrscht über die Person', subject: 'wird beherrscht', mentor: 'Vorbild und Förderung', mentee: 'wird gefördert',
};
export const role = (p: Person) => p.job?.title ?? OCC[p.occupation](p);
export const intro = (w: World, p: Person) => `${p.name}, ${Math.floor(age(w, p))} Jahre, ${g(p, 'weiblich', 'männlich', 'divers')}, ${p.alive ? role(p) : `gestorben (${p.death?.cause ?? 'Ursache unbekannt'})`}`;
export function level(v: number, [low, lowish, highish, high]: readonly [string, string, string, string]): string | null {
  return v < 22 ? low : v < 38 ? lowish : v > 78 ? high : v > 62 ? highish : null;
}
export const feeling = (r: Relation) => [
  r.affection < -50 ? 'tiefe Abneigung' : r.affection < -15 ? 'Abneigung' : r.affection > 65 ? 'sehr innig' : r.affection > 25 ? 'mag die Person' : 'eher neutral',
  r.trust < 25 ? 'kaum Vertrauen' : r.trust > 70 ? 'großes Vertrauen' : '', r.fear > 60 ? 'große Angst' : r.fear > 30 ? 'etwas Angst' : '', r.grievance > 40 ? 'nicht verziehene Verletzungen' : '',
].filter(Boolean).join(', ');
export const wealth = (p: Person) => `${p.money < 0 ? `Schulden ${euro(-p.money)}` : `Ersparnisse ${euro(p.money)}`}, ${euro(p.income)} im Monat`;
