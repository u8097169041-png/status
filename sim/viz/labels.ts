/** Deutsche Bezeichnungen und Formatierung für alle Diagramme. */
import { KIN, WEEKS } from '../engine/core';
import { mightNumber } from '../engine/globe/index';
import type { Gender, Need, Occupation, Person, PersonSample, Relation, RelationKind, Trait, Value } from '../engine/types';

export type Metric = Exclude<keyof PersonSample, 'week' | 'occupation' | 'partnerId'>;

export const METRIC_LABEL: Record<Metric, string> = {
  mood: 'Stimmung', stress: 'Stress', health: 'Gesundheit', power: 'Macht', reputation: 'Ansehen', money: 'Vermögen', income: 'Einkommen', selfEsteem: 'Selbstwert',
  loneliness: 'Einsamkeit', entitlement: 'Machtrausch', resentment: 'Groll', grade: 'Schulnote', might: 'Machtzahl',
};
export const TRAIT_LABEL: Record<Trait, string> = {
  intelligence: 'Intelligenz', openness: 'Offenheit', conscientiousness: 'Gewissenhaftigkeit', extraversion: 'Geselligkeit', agreeableness: 'Verträglichkeit',
  neuroticism: 'Ängstlichkeit', honesty: 'Ehrlichkeit', empathy: 'Mitgefühl', ambition: 'Ehrgeiz', impulsivity: 'Impulsivität', courage: 'Mut',
  resilience: 'Belastbarkeit', charisma: 'Ausstrahlung', attractiveness: 'Attraktivität',
};
export const VALUE_LABEL: Record<Value, string> = {
  power: 'Macht', achievement: 'Leistung', benevolence: 'Fürsorge', fairness: 'Gerechtigkeit', tradition: 'Tradition', freedom: 'Freiheit', pleasure: 'Genuss', safety: 'Sicherheit',
};
export const NEED_LABEL: Record<Need, string> = {
  security: 'Sicherheit', belonging: 'Zugehörigkeit', esteem: 'Anerkennung', autonomy: 'Selbstbestimmung', competence: 'Können', pleasure: 'Freude', meaning: 'Sinn',
};

/** [weiblich, männlich, neutral] */
type Forms = readonly [string, string, string];
const KIND: Record<RelationKind, Forms> = {
  stranger: ['Fremde', 'Fremder', 'fremd'], acquaintance: ['Bekannte', 'Bekannter', 'bekannt'], friend: ['Freundin', 'Freund', 'befreundet'],
  bestFriend: ['Beste Freundin', 'Bester Freund', 'eng befreundet'], crush: ['Schwarm', 'Schwarm', 'Schwarm'], partner: ['Partnerin', 'Partner', 'Partnerperson'],
  spouse: ['Ehefrau', 'Ehemann', 'verheiratet'], ex: ['Ex-Partnerin', 'Ex-Partner', 'früher ein Paar'], parent: ['Mutter', 'Vater', 'Elternteil'],
  child: ['Tochter', 'Sohn', 'Kind'], sibling: ['Schwester', 'Bruder', 'Geschwister'], relative: ['Verwandte', 'Verwandter', 'verwandt'],
  classmate: ['Mitschülerin', 'Mitschüler', 'gleiche Klasse'], colleague: ['Kollegin', 'Kollege', 'Teammitglied'], boss: ['Chefin', 'Chef', 'Leitung'],
  subordinate: ['Mitarbeiterin', 'Mitarbeiter', 'unterstellt'], teacher: ['Lehrerin', 'Lehrer', 'Lehrkraft'], pupilOf: ['Schülerin', 'Schüler', 'Schulkind'],
  neighbor: ['Nachbarin', 'Nachbar', 'benachbart'], rival: ['Rivalin', 'Rivale', 'Rivalität'], enemy: ['Feindin', 'Feind', 'verfeindet'],
  ruler: ['Herrscherin', 'Herrscher', 'herrscht'], subject: ['Untertanin', 'Untertan', 'untertan'], mentor: ['Mentorin', 'Mentor', 'Mentor:in'],
  mentee: ['Schützling', 'Schützling', 'Schützling'],
};
const OCC: Record<Occupation, Forms> = {
  infant: ['Kleinkind', 'Kleinkind', 'Kleinkind'], pupil: ['Schülerin', 'Schüler', 'Schulkind'], apprentice: ['Auszubildende', 'Auszubildender', 'in Ausbildung'],
  student: ['Studentin', 'Student', 'im Studium'], employed: ['Angestellte', 'Angestellter', 'angestellt'], selfEmployed: ['Selbstständige', 'Selbstständiger', 'selbstständig'],
  unemployed: ['Arbeitslos', 'Arbeitslos', 'Arbeitslos'], homemaker: ['Hausfrau', 'Hausmann', 'Zu Hause'], retired: ['Rentnerin', 'Rentner', 'im Ruhestand'],
  prisoner: ['In Haft', 'In Haft', 'In Haft'], ruler: ['Herrscherin', 'Herrscher', 'herrscht'], criminal: ['Kriminelle', 'Krimineller', 'kriminell'],
};
const form = (f: Forms, g: Gender) => f[g === 'female' ? 0 : g === 'male' ? 1 : 2];
const HAS_JOB: readonly Occupation[] = ['employed', 'selfEmployed', 'apprentice', 'ruler', 'criminal'];

/** Was `b` für die andere Person ist, z. B. „Chefin · Freundin“. */
export function relationText(r: Relation | undefined, b: Person): string {
  if (!r) return '';
  const main = form(KIND[r.kind], b.gender);
  return r.role && r.role !== r.kind ? `${form(KIND[r.role], b.gender)} · ${main}` : main;
}
/** Nur eine Art: Familie und Partnerschaft vor allem anderen. */
export function relationShort(r: Relation | undefined, b: Person): string {
  if (!r) return '';
  const kin = KIN.includes(r.kind) ? r.kind : r.role && KIN.includes(r.role) ? r.role : r.kind;
  return form(KIND[kin], b.gender);
}
export const occupationText = (p: Person) =>
  p.death ? `Verstorben (${p.death.cause})` : p.job?.title && HAS_JOB.includes(p.occupation) ? p.job.title : form(OCC[p.occupation], p.gender);

/** Lebensphasen der Bahnen. `cls` verweist auf .vz-ph-* in viz.css. */
export const PHASE: Record<Occupation, { label: string; short: string; cls: string }> = {
  infant: { label: 'Kindheit', short: 'Kind', cls: 'infant' },
  pupil: { label: 'Schule', short: 'Schule', cls: 'school' },
  apprentice: { label: 'Ausbildung', short: 'Ausb.', cls: 'training' },
  student: { label: 'Studium', short: 'Stud.', cls: 'training' },
  employed: { label: 'Beruf', short: 'Beruf', cls: 'work' },
  selfEmployed: { label: 'Selbstständig', short: 'Selbst.', cls: 'work' },
  homemaker: { label: 'Haushalt', short: 'Haush.', cls: 'home' },
  unemployed: { label: 'Ohne Arbeit', short: 'Ohne', cls: 'idle' },
  retired: { label: 'Ruhestand', short: 'Rente', cls: 'retired' },
  prisoner: { label: 'Haft', short: 'Haft', cls: 'prison' },
  ruler: { label: 'Herrschaft', short: 'Macht', cls: 'ruler' },
  criminal: { label: 'Kriminalität', short: 'Krim.', cls: 'crime' },
};
export const PHASE_LEGEND: { cls: string; label: string; has: Occupation[] }[] = [
  { cls: 'infant', label: 'Kindheit', has: ['infant'] }, { cls: 'school', label: 'Schule', has: ['pupil'] },
  { cls: 'training', label: 'Ausbildung, Studium', has: ['apprentice', 'student'] }, { cls: 'work', label: 'Beruf', has: ['employed', 'selfEmployed'] },
  { cls: 'retired', label: 'Ruhestand', has: ['retired'] }, { cls: 'home', label: 'Haushalt', has: ['homemaker'] },
  { cls: 'idle', label: 'Ohne Arbeit', has: ['unemployed'] }, { cls: 'ruler', label: 'Herrschaft', has: ['ruler'] },
  { cls: 'prison', label: 'Haft', has: ['prisoner'] }, { cls: 'crime', label: 'Kriminalität', has: ['criminal'] },
];

const de = (v: number, d = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
export const num = (v: number) => de(Math.round(v) || 0);
export const grade = (v: number) => de(v, 1);
/** Geld kurz: 820 €, 12.400 €, 1,2 Mio. € */
export function money(v: number): string {
  const a = Math.abs(v);
  return a >= 1e9 ? `${de(v / 1e9, 1)} Mrd. €` : a >= 1e6 ? `${de(v / 1e6, 1)} Mio. €` : `${num(v)} €`;
}
/** Achsenform: 20 Tsd., 1,5 Mio. */
export function moneyTick(v: number): string {
  const a = Math.abs(v);
  const part = (x: number) => de(x, Number.isInteger(Math.round(x * 100) / 100) ? 0 : 1);
  return a >= 1e9 ? `${part(v / 1e9)} Mrd.` : a >= 1e6 ? `${part(v / 1e6)} Mio.` : a >= 1e4 ? `${part(v / 1e3)} Tsd.` : num(v);
}
export const metricText = (m: Metric, v: number) => (m === 'money' || m === 'income' ? money(v) : m === 'might' ? mightNumber(v) : m === 'grade' ? grade(v) : num(v));
export const signed = (v: number) => (Math.round(v) > 0 ? `+${num(v)}` : num(v));
export const yearsOld = (p: Person, week: number) => Math.max(0, Math.floor((week - p.birthWeek) / WEEKS));

/** Abweichung vom Durchschnitt in Worten. */
export function deviationText(v: number): string {
  const d = v - 50;
  const a = Math.abs(d);
  if (a < 6) return 'durchschnittlich';
  const dir = d > 0 ? 'über' : 'unter';
  if (a < 15) return `leicht ${dir}durchschnittlich`;
  if (a < 30) return `deutlich ${dir}durchschnittlich`;
  return d > 0 ? 'außergewöhnlich hoch' : 'außergewöhnlich niedrig';
}
export function needText(v: number): string {
  return v < 20 ? 'kaum erfüllt' : v < 40 ? 'zu wenig' : v < 60 ? 'teils erfüllt' : v < 80 ? 'gut erfüllt' : 'gesättigt';
}
