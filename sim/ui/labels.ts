/** Deutsche Bezeichnungen und kleine Formatierer der Oberfläche. */
import type { EducationLevel, EventKind, Gender, GoalKind, Need, Occupation, OrgKind, RelationKind, Skill, State, Trait, Value } from '../engine/types';

export const TRAIT_LABEL: Record<Trait, string> = {
  intelligence: 'Intelligenz', openness: 'Neugier', conscientiousness: 'Fleiß und Ordnung', extraversion: 'Geselligkeit', agreeableness: 'Verträglichkeit',
  neuroticism: 'Empfindlichkeit', honesty: 'Ehrlichkeit', empathy: 'Mitgefühl', ambition: 'Ehrgeiz', impulsivity: 'Impulsivität', courage: 'Mut',
  resilience: 'Widerstandskraft', charisma: 'Ausstrahlung', attractiveness: 'Attraktivität',
};
export const STATE_LABEL: Record<State, string> = {
  health: 'Gesundheit', energy: 'Energie', stress: 'Stress', mood: 'Stimmung', selfEsteem: 'Selbstwert', loneliness: 'Einsamkeit', fitness: 'Fitness',
  addiction: 'Abhängigkeit', entitlement: 'Machtrausch', resentment: 'Groll',
};
/** Vorgaben der Engine, wenn der Text nichts hergibt (nur Anzeige). */
export const STATE_DEFAULT: Record<State, number> = { health: 80, energy: 65, stress: 35, mood: 55, selfEsteem: 50, loneliness: 35, fitness: 50, addiction: 3, entitlement: 15, resentment: 10 };
/** Zustände, bei denen hohe Werte schlecht sind */
export const STATE_BAD_HIGH: readonly State[] = ['stress', 'loneliness', 'addiction', 'entitlement', 'resentment'];
export const NEED_LABEL: Record<Need, string> = {
  security: 'Sicherheit', belonging: 'Zugehörigkeit', esteem: 'Anerkennung', autonomy: 'Selbstbestimmung', competence: 'Können', pleasure: 'Freude', meaning: 'Sinn',
};
export const SKILL_LABEL: Record<Skill, string> = {
  academic: 'Schulwissen', social: 'Umgang mit Menschen', practical: 'Handwerk', creative: 'Kreativität', leadership: 'Führung', business: 'Geschäftssinn', streetwise: 'Straßenschläue',
};
export const VALUE_LABEL: Record<Value, string> = {
  power: 'Einfluss', achievement: 'Leistung', benevolence: 'Fürsorge', fairness: 'Gerechtigkeit', tradition: 'Tradition', freedom: 'Freiheit', pleasure: 'Genuss', safety: 'Sicherheit',
};
export const EVENT_LABEL: Record<EventKind, string> = {
  life: 'Leben', school: 'Schule', work: 'Arbeit', money: 'Geld', love: 'Liebe', family: 'Familie', friendship: 'Freundschaft', conflict: 'Konflikt', power: 'Macht',
  crime: 'Straftaten', health: 'Gesundheit', death: 'Tod', birth: 'Geburt', mind: 'Inneres', society: 'Gesellschaft', intervention: 'Dein Eingriff',
};
export const GOAL_LABEL: Record<GoalKind, string> = {
  escape: 'Aus der Notlage herauskommen', gainPower: 'Macht gewinnen', keepPower: 'Macht behalten', career: 'Beruflich aufsteigen', wealth: 'Reich werden',
  education: 'Guter Abschluss', love: 'Liebe finden', family: 'Familie gründen', friendship: 'Freunde finden', revenge: 'Sich rächen', reconcile: 'Sich versöhnen',
  health: 'Gesund werden', freedom: 'Frei und unabhängig sein', recognition: 'Anerkennung bekommen', overthrow: 'Jemanden stürzen', justice: 'Gerechtigkeit durchsetzen',
  creative: 'Etwas Eigenes schaffen', custom: 'Eigenes Ziel',
};
export const EDU_LABEL: Record<EducationLevel, string> = {
  none: 'ohne Abschluss', primary: 'Grundschule', lower: 'Hauptschulabschluss', middle: 'Realschulabschluss', upper: 'Abitur', vocational: 'Berufsausbildung',
  bachelor: 'Bachelor', master: 'Master', doctorate: 'Doktortitel',
};
export const ORG_LABEL: Record<OrgKind, string> = {
  school: 'Schule', university: 'Universität', company: 'Firma', party: 'Partei', government: 'Behörde', gang: 'Bande', club: 'Verein', realm: 'Reich',
};
export const GENDER_LABEL: Record<Gender, string> = { female: 'weiblich', male: 'männlich', diverse: 'divers' };
export const ORIENTATION_LABEL = { hetero: 'heterosexuell', homo: 'homosexuell', bi: 'bisexuell', ace: 'asexuell' } as const;

const G = (f: string, m: string, d = m): Record<Gender, string> => ({ female: f, male: m, diverse: d });
const OCC: Record<Occupation, Record<Gender, string>> = {
  infant: G('Kleinkind', 'Kleinkind'), pupil: G('Schülerin', 'Schüler', 'in der Schule'), apprentice: G('Auszubildende', 'Auszubildender', 'in Ausbildung'),
  student: G('Studentin', 'Student', 'im Studium'), employed: G('Angestellte', 'Angestellter', 'angestellt'), selfEmployed: G('Selbstständige', 'Selbstständiger', 'selbstständig'),
  unemployed: G('arbeitslos', 'arbeitslos'), homemaker: G('Hausfrau', 'Hausmann', 'im Haushalt'), retired: G('Rentnerin', 'Rentner', 'in Rente'),
  prisoner: G('im Gefängnis', 'im Gefängnis'), ruler: G('Herrscherin', 'Herrscher', 'an der Herrschaft'), criminal: G('Kriminelle', 'Krimineller', 'kriminell'),
};
export const occLabel = (o: Occupation, g: Gender) => OCC[o][g];
export const OCCUPATIONS = Object.keys(OCC) as Occupation[];

const REL: Record<RelationKind, Record<Gender, string>> = {
  stranger: G('Fremde', 'Fremder', 'fremd'), acquaintance: G('Bekannte', 'Bekannter', 'bekannt'), friend: G('Freundin', 'Freund', 'befreundet'), bestFriend: G('beste Freundin', 'bester Freund', 'engste Freundschaft'),
  crush: G('heimlicher Schwarm', 'heimlicher Schwarm'), partner: G('Partnerin', 'Partner', 'Partner*in'), spouse: G('Ehefrau', 'Ehemann', 'verheiratet'), ex: G('Ex-Partnerin', 'Ex-Partner', 'Ex'),
  parent: G('Mutter', 'Vater', 'Elternteil'), child: G('Tochter', 'Sohn', 'Kind'), sibling: G('Schwester', 'Bruder', 'Geschwister'), relative: G('Verwandte', 'Verwandter', 'verwandt'),
  classmate: G('Mitschülerin', 'Mitschüler', 'in derselben Klasse'), colleague: G('Kollegin', 'Kollege', 'im selben Team'), boss: G('Chefin', 'Chef', 'Vorgesetzte Person'), subordinate: G('Untergebene', 'Untergebener', 'untergeben'),
  teacher: G('Lehrerin', 'Lehrer', 'Lehrkraft'), pupilOf: G('Schülerin', 'Schüler', 'Schulkind'), neighbor: G('Nachbarin', 'Nachbar', 'aus der Nachbarschaft'), rival: G('Rivalin', 'Rivale', 'Rivalität'),
  enemy: G('Feindin', 'Feind', 'verfeindet'), ruler: G('Herrscherin', 'Herrscher', 'Herrschende Person'), subject: G('Untertanin', 'Untertan', 'untertan'), mentor: G('Mentorin', 'Mentor', 'Vorbild'), mentee: G('Schützling', 'Schützling'),
};
export const relLabel = (k: RelationKind, g: Gender) => REL[k][g];

export const euros = (v: number) => `${Math.round(v).toLocaleString('de-DE')} €`;
export const gradeText = (v: number) => v.toFixed(1).replace('.', ',');
export const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v)).toLocaleString('de-DE')}`;
export function levelWord(v: number) {
  return v < 15 ? 'sehr niedrig' : v < 35 ? 'niedrig' : v < 45 ? 'eher niedrig' : v <= 55 ? 'mittel' : v <= 65 ? 'eher hoch' : v <= 85 ? 'hoch' : 'sehr hoch';
}
export const affectionWord = (v: number) => v <= -60 ? 'hasst' : v <= -20 ? 'mag nicht' : v < 20 ? 'neutral' : v < 60 ? 'mag' : 'liebt';
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function dateLabel(w: { startYear: number }, week: number) {
  const y = Math.floor(week / 52);
  return `${MONTHS[Math.floor(((week - y * 52) / 52) * 12)]} ${w.startYear + y}`;
}
export function spanLabel(weeks: number) {
  if (weeks < 4) return weeks === 1 ? '1 Woche' : `${weeks} Wochen`;
  if (weeks < 50) { const m = Math.max(1, Math.round(weeks / 4.33)); return m === 1 ? '1 Monat' : `${m} Monate`; }
  const y = Math.round(weeks / 52);
  return y === 1 ? '1 Jahr' : `${y} Jahre`;
}
export const listNames = (n: string[]) => n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}`;
