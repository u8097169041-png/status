/** Sprachhilfen: Namen, Possessiva, Zeitangaben und Rückgriffe auf die gemeinsame Vorgeschichte. */
import { age, pron, type Ctx } from '../core';
import type { Memory, Person, Reason, World } from '../types';

/** Rufname; bei Namensgleichheit unter Bekannten voller Name */
export function nm(w: World, p: Person): string {
  for (const id of w.order) if (id !== p.id && w.people[id]?.firstName === p.firstName) return p.name;
  return p.firstName;
}
export const genitive = (name: string) => (/[sßxz]$/i.test(name) ? `${name}’` : `${name}s`);
/** Possessivbegleiter mit Endung: poss(p,'e') -> ihre / seine / Kims */
export const poss = (p: Person, end = '') => (p.gender === 'diverse' ? genitive(p.firstName) : pron(p).pos + end);
export const byGender = (p: Person, f: string, m: string, d = m) => (p.gender === 'female' ? f : p.gender === 'male' ? m : d);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const NUM = ['null', 'einem', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const num = (n: number) => NUM[n] ?? String(n);
/** „vor drei Monaten“ */
export function ago(weeks: number): string {
  if (weeks < 3) return 'vor Kurzem';
  if (weeks < 8) return 'vor einigen Wochen';
  if (weeks < 48) { const m = Math.max(2, Math.round(weeks / 4.35)); return `vor ${num(m)} Monaten`; }
  const y = Math.round(weeks / 52);
  return y <= 1 ? 'vor einem Jahr' : `vor ${num(y)} Jahren`;
}
/** „zwei Jahren“, Dativ für „nach …“ */
export function span(weeks: number): string {
  if (weeks < 8) return 'wenigen Wochen';
  if (weeks < 48) return `${num(Math.max(2, Math.round(weeks / 4.35)))} Monaten`;
  const y = Math.round(weeks / 52);
  return y <= 1 ? 'einem Jahr' : `${num(y)} Jahren`;
}
export const isKid = (w: World, p: Person) => age(w, p) < 14;

const ECHO: Record<string, (me: string, o: string, t: string) => string> = {
  betrayal: (m, o, t) => `Dass ${o} ${t} das Vertrauen gebrochen hat, ist für ${m} nicht vergessen.`,
  humiliation: (m, _o, t) => `Die Demütigung von ${t} sitzt bei ${m} noch tief.`,
  bullying: (m, _o, t) => `Was ${t} an Sticheleien begann, hat bei ${m} Spuren hinterlassen.`,
  abuse: (m, o, _t) => `Was ${o} ${m} angetan hat, wirkt bis heute nach.`,
  quarrel: (m, o, t) => `Schon ${t} sind ${m} und ${o} heftig aneinandergeraten.`,
  slander: (m, o, t) => `${m} weiß noch gut, was ${o} ${t} herumerzählt hat.`,
  help: (m, o, t) => `${m} hat nicht vergessen, dass ${o} ${t} geholfen hat.`,
  comfort: (m, o, t) => `${o} war ${t} da, als es ${m} schlecht ging.`,
  defended: (m, o, t) => `${t.charAt(0).toUpperCase() + t.slice(1)} hat ${o} sich für ${m} eingesetzt.`,
  rejection: (m, o, t) => `Die Abfuhr, die ${m} ${t} von ${o} bekam, schwingt noch mit.`,
  breakup: (m, o, t) => `Die Trennung von ${t} liegt zwischen ${m} und ${o}.`,
};
export const ECHO_MIN = 18; // so lebendig muss eine Erinnerung noch sein
/** Stärkste noch lebendige Erinnerung von a an b; sign: nur gute (1) oder schlechte (-1) */
export function memoryOf(a: Person, b: Person, sign: 1 | -1 | 0 = 0): Memory | null {
  let best: Memory | null = null;
  for (const m of a.memories) {
    if (!m.about.includes(b.id) || (sign && Math.sign(m.valence) !== sign)) continue;
    if (!best || m.intensity > best.intensity) best = m;
  }
  return best;
}
/** Satz, der die Vorgeschichte aufgreift, oder '' (mit führendem Leerzeichen) */
export function echo(w: World, me: Person, other: Person, sign: 1 | -1 | 0 = 0): string {
  const m = memoryOf(me, other, sign);
  if (!m || m.intensity < ECHO_MIN || w.week - m.week < 2) return '';
  const f = ECHO[m.tag];
  return f ? ' ' + f(nm(w, me), nm(w, other), ago(w.week - m.week)) : '';
}
/** Variante wählen */
export const say = (c: Ctx, ...variants: string[]) => c.rng.pick(variants);
/** Gründe-Liste: unwichtige fallen weg */
export const because = (...rs: [number, string][]): Reason[] =>
  rs.filter(([x]) => Math.abs(x) >= 3).map(([weight, label]) => ({ label, weight: Math.max(-30, Math.min(30, Math.round(weight))) }));
