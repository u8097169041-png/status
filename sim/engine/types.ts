/**
 * Gemeinsames Datenmodell der Simulation. Alles hier ist reines JSON (speicherbar, exportierbar).
 * Skala: Werte sind, wenn nicht anders angegeben, 0..100 und 50 ist der Bevölkerungsdurchschnitt.
 * Ein Simulationsschritt ("Tick") ist EINE WOCHE. 52 Wochen = 1 Jahr.
 */
export type Id = string;
export type Gender = 'female' | 'male' | 'diverse';

// ---------- Anlagen: weitgehend stabil, driften nur langsam durch Erfahrungen ----------
export const TRAITS = [
  'intelligence', // 50 = Durchschnitt (IQ 100), 84 ≈ IQ 130
  'openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism', // Big Five
  'honesty', // Ehrlichkeit/Bescheidenheit (HEXACO-H): niedrig = manipulativ, anspruchsvoll
  'empathy', 'ambition', // Ambition = Macht-/Leistungsmotiv
  'impulsivity', 'courage', 'resilience', 'charisma', 'attractiveness',
] as const;
export type Trait = (typeof TRAITS)[number];

// ---------- Zustände: ändern sich wöchentlich ----------
export const STATES = [
  'health', 'energy', 'stress', 'mood', 'selfEsteem', 'loneliness', 'fitness',
  'addiction', // 0 = keine Abhängigkeit
  'entitlement', // Machtrausch: 0 = bodenständig, 100 = hält sich für über den Regeln stehend
  'resentment', // aufgestauter Groll gegen Unterdrücker/Verhältnisse
] as const;
export type State = (typeof STATES)[number];

/** Bedürfnisse: 0 = völlig unerfüllt, 100 = gesättigt. Treiben die Entscheidungen. */
export const NEEDS = ['security', 'belonging', 'esteem', 'autonomy', 'competence', 'pleasure', 'meaning'] as const;
export type Need = (typeof NEEDS)[number];

export const SKILLS = ['academic', 'social', 'practical', 'creative', 'leadership', 'business', 'streetwise'] as const;
export type Skill = (typeof SKILLS)[number];

export const VALUES = ['power', 'achievement', 'benevolence', 'fairness', 'tradition', 'freedom', 'pleasure', 'safety'] as const;
export type Value = (typeof VALUES)[number];

// ---------- Ausbildung und Beruf ----------
export type EducationLevel = 'none' | 'primary' | 'lower' | 'middle' | 'upper' | 'vocational' | 'bachelor' | 'master' | 'doctorate';
export type SchoolTrack = 'primary' | 'lower' | 'middle' | 'upper' | 'vocational' | 'university';
export interface Education {
  level: EducationLevel; // höchster Abschluss
  track: SchoolTrack | null; // laufende Ausbildung
  field: string | null; // Studienfach / Ausbildungsberuf
  grade: number; // laufender Notenschnitt, deutsche Skala 1.0 (sehr gut) .. 6.0
  year: number; // Klassenstufe bzw. Ausbildungsjahr
  progress: number; // 0..100 im laufenden Jahr
  orgId: Id | null;
  finalGrade: number | null; // letzte Abschlussnote
}
export type Occupation =
  | 'infant' | 'pupil' | 'apprentice' | 'student' | 'employed' | 'selfEmployed' | 'unemployed' | 'homemaker' | 'retired' | 'prisoner' | 'ruler' | 'criminal';
export interface Job {
  title: string;
  field: string; // Schlüssel aus life/jobs (z. B. 'health', 'it', 'politics', 'crime')
  orgId: Id | null;
  level: number; // 0 ungelernt .. 5 Spitze
  salary: number; // netto €/Monat
  performance: number;
  satisfaction: number;
  sinceWeek: number;
  hours: number; // Wochenstunden
}

export type OrgKind = 'school' | 'university' | 'company' | 'party' | 'government' | 'gang' | 'club' | 'realm';
export interface Org {
  id: Id;
  name: string;
  kind: OrgKind;
  leaderId: Id | null;
  /** Kontrolle von außen (Gericht, Presse, Aufsichtsrat): 0 = absolutistisch, 100 = streng kontrolliert */
  oversight: number;
  prosperity: number;
  climate: number; // Stimmung unter den Mitgliedern
}

// ---------- Beziehungen (gerichtet: wie a zu b steht) ----------
export const RELATION_KINDS = [
  'stranger', 'acquaintance', 'friend', 'bestFriend', 'crush', 'partner', 'spouse', 'ex', 'parent', 'child', 'sibling', 'relative',
  'classmate', 'colleague', 'boss', 'subordinate', 'teacher', 'pupilOf', 'neighbor', 'rival', 'enemy', 'ruler', 'subject', 'mentor', 'mentee',
] as const;
export type RelationKind = (typeof RELATION_KINDS)[number];
export interface Relation {
  a: Id;
  b: Id;
  /** Was b FÜR a ist: kind 'boss' bei a>b heißt "b ist der Chef von a". 'parent' heißt "b ist Elternteil von a". */
  kind: RelationKind;
  /** zweite, strukturelle Rolle neben Freundschaft/Feindschaft (z. B. Kollegin UND Freundin) */
  role: RelationKind | null;
  affection: number; // -100 (Hass) .. 100 (innig)
  trust: number; // 0..100
  respect: number; // 0..100
  fear: number; // 0..100
  attraction: number; // 0..100; bei Verwandten und zwischen Erwachsenen/Minderjährigen IMMER 0
  familiarity: number; // 0..100 wie gut a b kennt
  grievance: number; // 0..100 offene Verletzungen, die a b nachträgt
  debt: number; // gefühlte Dankesschuld von a gegenüber b, -100..100
  lastContact: number; // Woche
  sinceWeek: number;
  /** feste Kante vom Nutzer: Art wird nicht automatisch geändert */
  locked?: boolean;
}

// ---------- Ziele, Erinnerungen, Entscheidungen ----------
export type GoalKind =
  | 'escape' // aus einer Notlage herauskommen
  | 'gainPower' | 'keepPower' | 'career' | 'wealth' | 'education' | 'love' | 'family' | 'friendship' | 'revenge' | 'reconcile' | 'health'
  | 'freedom' | 'recognition' | 'overthrow' | 'justice' | 'creative' | 'custom';
export interface Goal {
  id: Id;
  kind: GoalKind;
  label: string; // deutsch, z. B. "Sich aus Viktors Kontrolle befreien"
  targetId: Id | null;
  priority: number; // 0..100
  progress: number; // 0..100
  sinceWeek: number;
  status: 'active' | 'done' | 'failed' | 'dropped';
  /** vom Nutzer gesetzt: wird nicht automatisch verworfen */
  fixed?: boolean;
}
export interface Memory {
  week: number;
  text: string;
  valence: number; // -100..100
  intensity: number; // 0..100, verblasst
  about: Id[];
  tag: string; // z. B. 'humiliation', 'help', 'betrayal', 'success', 'loss', 'love', 'abuse'
}
/** Nachvollziehbarkeit: warum wurde so entschieden? */
export interface Reason {
  label: string; // kurz, deutsch: "Will Kontrolle behalten"
  weight: number; // Beitrag zur Entscheidung, positiv oder negativ
}
export interface Decision {
  week: number;
  action: string;
  label: string; // "Stellt Mara vor versammelter Klasse bloß"
  targetId: Id | null;
  reasons: Reason[]; // wichtigste zuerst, höchstens 5
  alternatives: { label: string; p: number }[]; // verworfene Optionen mit Wahrscheinlichkeit 0..1
  p: number; // Wahrscheinlichkeit der gewählten Option
  outcome: 'success' | 'partial' | 'failure' | null;
}
export interface Condition {
  key: string; // 'depression', 'burnout', 'flu', 'cancer' ...
  label: string;
  severity: number; // 0..100
  sinceWeek: number;
  chronic: boolean;
}

// ---------- Machtzahl: wie vielen Durchschnittsmenschen wäre jemand gewachsen ----------
export const POWER_SOURCE_KINDS = ['body', 'weapon', 'followers', 'army', 'machines', 'office', 'wealth', 'influence', 'supernatural'] as const;
export type PowerSourceKind = (typeof POWER_SOURCE_KINDS)[number];
/** Machtquelle über das Alltägliche hinaus: Roboterarmee, Magie, Unsterblichkeit, Privatarmee … */
export interface PowerSource {
  id: Id;
  kind: PowerSourceKind;
  label: string; // "Tausende gehorsame Kampfroboter"
  /** Gegenwert in Durchschnittsmenschen (1 = ein Mensch). Kann die Weltbevölkerung übersteigen; unbegrenzt = UNLIMITED_MIGHT. */
  might: number;
  reliability: number; // 0..100: wie sicher sie gehorcht/funktioniert
  sinceWeek: number;
  fixed?: boolean; // vom Nutzer festgelegt
}
/** „Unendliche“ Macht; endliche Zahl, damit JSON und Diagramme funktionieren. Anzeige: „unbegrenzt“. */
export const UNLIMITED_MIGHT = 1e15;
export interface Might {
  total: number; // Machtzahl in Durchschnittsmenschen, >= 0.05
  parts: { label: string; kind: PowerSourceKind; value: number }[]; // Zusammensetzung, größte zuerst
}

// ---------- Die ganze Welt (statistisch simuliert) ----------
export interface Region {
  key: string;
  name: string; // "Europa", "Subsahara-Afrika" …
  population: number;
  fertility: number; // Kinder je Frau
  lifeExpectancy: number;
  wealth: number; // BIP pro Kopf, €
  stability: number; // 0..100
  war: number; // 0..100 Kriegsintensität
}
export interface Globe {
  population: number; // Summe der Regionen, Start ca. 8,2 Mrd. (2025)
  regions: Region[];
  technology: number; // 100 = Start
  warming: number; // °C gegenüber vorindustriell
  tension: number; // 0..100 Weltspannung
  /** laufende Großereignisse */
  crises: { key: string; label: string; severity: number; until: number; regionKeys: string[] }[];
  rulerId: Id | null; // wer die ganze Welt beherrscht, falls jemand
  history: { week: number; population: number; tension: number; technology: number; warming: number }[]; // jährlich
}

// ---------- Volk: die ganze Menschheit in Gruppen ----------
export type FolkKey = 'poor' | 'workers' | 'educated' | 'young' | 'wealthy';
export type PolicyKey = 'tax' | 'welfare' | 'control' | 'propaganda';
export interface FolkGroup {
  key: FolkKey;
  share: number; // Anteil am Gebiet, Summe je Gebiet = 1
  lean: number; // eigene Grundhaltung dieser Gruppe hier, etwa -10..10
  support: number; // 0..100 Zustimmung zur Führung
  fear: number; // 0..100
  mood: number; // 0..100
  anger: number; // 0..100 Bereitschaft zum Aufbegehren
}
/** Ein Land, ein erobertes Gebiet oder der übrige Teil einer Weltregion. */
export interface FolkArea {
  key: string; // 'region:europe' | 'org:<Id>' | 'own:<PersonId>:<Region>'
  name: string;
  regionKey: string;
  part: number; // Anteil an der Bevölkerung der Region; alle Gebiete einer Region ergeben 1
  rulerId: Id | null; // herrschende Person aus der Simulation, sonst einheimische Regierung
  sinceWeek: number; // Herrschaft seit
  conquered: boolean;
  policy: Record<PolicyKey, number>; // je 0..100
  manual: boolean; // vom Nutzer festgelegt, die Person ändert es nicht selbst
  groups: FolkGroup[];
  lastUnrest: number; // Woche des letzten Protests oder Aufstands
  freeUntil: number; // nach gelungenem Aufstand bis dahin nicht wieder zu erobern
  history: { week: number; support: number; anger: number }[];
}
export interface Folk { areas: FolkArea[] }

// ---------- Länder ----------
export interface Nation {
  key: string; name: string; regionKey: string; part: number; // Anteil an der Region
  gov: 'democracy' | 'autocracy' | 'monarchy'; bloc: 'west' | 'east' | 'free';
  military: number; leader: string; rulerId: Id | null; // Herrschende aus der Simulation
  approval: number; stability: number; economy: number; // je 0..100
  lean?: number; // -2 links … 2 rechts
  office?: string; // wirkliche Regierung laut Ausgangslage; verschwindet beim ersten Machtwechsel
  nextVote?: number; // Woche der nächsten Wahl
  groups?: PopGroup[]; laws?: string[];
}
export interface PopGroup { key: string; share: number; satisfaction: number }
export interface War { a: string; b: string; since: number; intensity: number; reason: string }
export interface Arc { story: string; nation: string; other: string; ruler: Id | null; stage: number; next: number }
export interface Politics { nations: Nation[]; relations: Record<string, number>; wars: War[]; arcs: Arc[] }

// ---------- Selbst spielen ----------
/** Zeile im Szenenverlauf. 'say' = gesprochen (kräftig), 'act' = Handlung/Reaktion (gedämpft), 'info' = Folge/Systemhinweis. */
export interface SceneLine {
  id: number;
  week: number;
  kind: 'say' | 'act' | 'info';
  who: Id | null;
  to: Id[];
  text: string; // höchstens ein Satz
  byUser: boolean;
}

// ---------- Person ----------
export interface Person {
  id: Id;
  name: string; // voller Name
  firstName: string;
  gender: Gender;
  birthWeek: number; // in Simulationswochen, meist negativ. Alter = (week - birthWeek) / 52
  origin: 'user' | 'generated' | 'born';
  bio: string; // Originaltext des Nutzers bzw. kurze Beschreibung
  seed: number; // für Porträt und deterministische Eigenheiten
  color: number; // Index in die Farbreihe der Oberfläche
  alive: boolean;
  death: { week: number; cause: string } | null;

  traits: Record<Trait, number>;
  state: Record<State, number>;
  needs: Record<Need, number>;
  values: Record<Value, number>;
  skills: Record<Skill, number>;

  /** Macht = tatsächliche Möglichkeit, andere zu etwas zu bringen. Wird aus basePower, Amt, Geld, Ansehen abgeleitet. */
  power: number;
  basePower: number; // aus Text/Nutzer: Macht unabhängig von Beruf und Geld (z. B. König, Mafiaboss, Kraft, Familienname)
  powers: PowerSource[]; // besondere Machtquellen, meist leer
  might: Might; // Machtzahl, wöchentlich neu berechnet (globe/might.ts)
  reputation: number; // 0..100, öffentliches Ansehen
  money: number; // Vermögen €, negativ = Schulden
  income: number; // €/Monat netto gesamt
  expenses: number; // €/Monat

  occupation: Occupation;
  job: Job | null;
  education: Education;
  orgIds: Id[];
  conditions: Condition[];

  partnerId: Id | null;
  parentIds: Id[];
  childIds: Id[];
  orientation: 'hetero' | 'homo' | 'bi' | 'ace';
  /** Woche der Geburt eines erwarteten Kindes */
  pregnancy: { dueWeek: number; otherParentId: Id | null } | null;
  prisonUntil: number | null;

  goals: Goal[];
  memories: Memory[]; // höchstens 60
  decisions: Decision[]; // höchstens 40, neueste zuletzt
  /** Coping-/Verhaltensmuster, die sich verfestigen: Aktions-Schlüssel -> 0..100 */
  habits: Record<string, number>;
  /** frei nutzbare Zähler/Abklingzeiten der Module, Schlüssel mit Modulpräfix, z. B. 'mind.lastAbuse' */
  flags: Record<string, number>;

  /** Monatliche Messpunkte */
  history: PersonSample[];
}
export interface PersonSample {
  week: number;
  mood: number; stress: number; health: number; power: number; reputation: number; money: number; income: number;
  selfEsteem: number; loneliness: number; entitlement: number; resentment: number; grade: number | null;
  might?: number; // Machtzahl (fehlt in alten Ständen)
  occupation: Occupation; partnerId: Id | null; // für Lebenslinien
}

// ---------- Ereignisse ----------
export type EventKind =
  | 'life' | 'school' | 'work' | 'money' | 'love' | 'family' | 'friendship' | 'conflict' | 'power' | 'crime' | 'health' | 'death' | 'birth'
  | 'mind' | 'society' | 'intervention';
export interface SimEvent {
  id: number;
  week: number;
  kind: EventKind;
  title: string; // kurz: "Mara besteht das Abitur"
  text: string; // 1–3 Sätze, erzählend, konkret, deutsch
  who: Id[]; // Hauptperson zuerst
  importance: number; // 0..100. <25 Alltag, 25–59 erwähnenswert, >=60 Wendepunkt, >=85 Lebenseinschnitt
  valence: number; // -100..100 aus Sicht der Hauptperson
  /** ursächliches früheres Ereignis, falls bekannt */
  causeId?: number;
  why?: Reason[];
}

export interface Economy {
  phase: 'boom' | 'normal' | 'recession';
  phaseUntil: number;
  unemployment: number; // Prozent
  inflation: number; // Prozent pro Jahr
  priceIndex: number; // 1 = Start
}
export interface WorldSettings {
  /** Häufigkeit äußerer Zufallsereignisse, 1 = realistisch, 0..2 */
  chance: number;
  /** neue Personen dürfen entstehen: Kinder, Partner, Freunde von außen */
  newcomers: boolean;
  maxPeople: number; // Obergrenze lebender Personen
}
export interface World {
  version: 1;
  id: Id;
  name: string;
  description: string; // Szenario/Ausgangslage
  createdAt: string; // ISO
  updatedAt: string;
  seed: number;
  rng: number; // Zustand des Zufallsgenerators
  week: number; // vergangene Wochen seit Start
  startYear: number;
  /** Epoche der Lebenswelt; fehlt = 'modern' */
  era?: 'modern' | 'premodern';
  settings: WorldSettings;
  economy: Economy;
  people: Record<Id, Person>;
  order: Id[]; // Anzeigereihenfolge
  relations: Record<string, Relation>; // Schlüssel `${a}>${b}`
  orgs: Record<Id, Org>;
  events: SimEvent[]; // aufsteigend, alltägliche werden bei Überlauf ausgedünnt
  nextId: number;
  globe: Globe;
  /** ganze Bevölkerung in Gruppen; fehlt in älteren Welten und wird dann ergänzt */
  folk?: Folk;
  /** Länderpolitik; fehlt in älteren Welten und wird dann ergänzt */
  politics?: Politics;
  /** vom Nutzer gesteuerte Person; sie entscheidet nicht selbst */
  controlledId: Id | null;
  scene: SceneLine[]; // höchstens 400
  /** jährliche Gesellschaftswerte für Diagramme */
  history: { week: number; avgMood: number; avgStress: number; avgMoney: number; alive: number; powerGini: number; conflict: number }[];
}

// ---------- Entwurf aus Text (vor dem Start bearbeitbar) ----------
export interface PersonDraft {
  key: string; // Referenz innerhalb des Entwurfs
  name: string;
  gender: Gender;
  age: number;
  bio: string;
  traits: Record<Trait, number>;
  values: Record<Value, number>;
  skills: Record<Skill, number>;
  state: Partial<Record<State, number>>;
  basePower: number;
  /** aus dem Text erkannte besondere Machtquellen; fehlt = keine */
  powers?: { kind: PowerSourceKind; label: string; might: number; reliability: number }[];
  reputation: number;
  money: number;
  occupation: Occupation;
  jobTitle: string | null;
  jobLevel: number | null;
  educationLevel: EducationLevel;
  orientation: Person['orientation'];
  goals: { kind: GoalKind; label: string; targetKey?: string }[];
  conditions: { key: string; label: string; severity: number }[];
  /** Begründung je abgeleitetem Wert: {field:'intelligence', text:'„lernt schwer“'} – Pfad: Trait-Name, State-Name, 'power', 'money', … */
  evidence: { field: string; text: string }[];
  /** vom Nutzer ausdrücklich genannte oder geänderte Felder */
  pinned: string[];
}
export interface RelationDraft {
  a: string; // PersonDraft.key
  b: string;
  kind: RelationKind; // was b für a ist
  affection: number;
  trust: number;
  fear: number;
  note: string;
}
export interface WorldDraft {
  name: string;
  description: string;
  people: PersonDraft[];
  relations: RelationDraft[];
  orgs: { name: string; kind: OrgKind; leaderKey: string | null; oversight: number; memberKeys: string[] }[];
  source: 'rules' | 'ai';
}
