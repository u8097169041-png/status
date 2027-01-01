/** Kindheit und Schule: Entwicklung, Einschulung, Noten, Zeugnisse, Sitzenbleiben, Übergänge, Abschlüsse, Mobbing. */
import { addEvent, age, bump, clamp, dev, isOld, rel, relsOf, remember, sigmoid, type Ctx } from '../core';
import type { Person, SchoolTrack, Skill, World } from '../types';
import { burden, cap, eduRank, feel, flag, gainSkill, gen, gradeText, gw, joinNames, need, parentsOf, poss, pull, raiseEdu, until, yearWeek } from './util';
import { startApprenticeship, startUniversity } from './training';
import { takeUnskilledJob } from './work';

export const SUMMER = 30; // Zeugnisse/Versetzung Ende Juli
export const SCHOOL_START = 34;
const HALF_YEAR = 5;
// Notenformel (1,0 beste .. 6,0): Mitte bei Intelligenz 50 und mittlerem Fleiß
const GRADE_BASE = 3.15;
const GRADE_INT_UP = 2.1; // Wirkung überdurchschnittlicher Intelligenz je volle Abweichung
const GRADE_INT_DOWN = 2.5;
const GRADE_DILIGENCE = 0.95;
const GRADE_HOME = 0.3;
const GRADE_MOTIVATION = 0.4;
const GRADE_STRESS = 0.55;
const TRACK_SHIFT: Record<SchoolTrack, number> = { primary: -0.05, lower: -0.2, middle: 0, upper: 0.12, vocational: -0.15, university: -0.35 };
const LAST_CLASS: Partial<Record<SchoolTrack, number>> = { primary: 4, lower: 9, middle: 10, upper: 13 };
const REPEAT_AT = 4.75; // Schnitt, ab dem Sitzenbleiben wahrscheinlich wird
const PASS_EXAM = 4.45;

export const trackName = (t: SchoolTrack | null) => ({ primary: 'Grundschule', lower: 'Hauptschule', middle: 'Realschule', upper: 'Gymnasium', vocational: 'Berufsschule', university: 'Hochschule' })[t ?? 'primary'];

/** Förderung zu Hause, -1..1, aus Bildung, Fürsorge, Zeit und Geld der Eltern */
export function homeSupport(w: World, p: Person): number {
  const ps = parentsOf(w, p);
  if (!ps.length) return flag(p, 'life.homeBase') + (p.parentIds.length ? -0.3 : 0);
  let s = 0;
  for (const q of ps) {
    const r = rel(w, q.id, p.id);
    s += (eduRank(q.education.level) - 4) * 0.11 + dev(q.traits.empathy) * 0.3 + dev(q.values.achievement) * 0.12 - Math.max(0, q.state.stress - 60) / 90 - q.state.addiction / 120 + (q.money < 0 ? -0.1 : q.money > 50000 ? 0.1 : 0) + (r ? r.affection / 400 : 0);
  }
  return Math.max(-1, Math.min(1, s / ps.length));
}
export interface GradeParts { intelligence: number; diligence: number; home: number; motivation: number; stress: number; bullying: number; study: number; illness: number; track: number }
/** Erwartete Note samt Zerlegung (negativ = verbessert die Note). */
export function expectedGrade(w: World, p: Person): { grade: number; parts: GradeParts } {
  const i = dev(p.traits.intelligence);
  const t = p.education.track ?? 'primary';
  const parts: GradeParts = {
    intelligence: -(i > 0 ? GRADE_INT_UP : GRADE_INT_DOWN) * i,
    diligence: -GRADE_DILIGENCE * dev(p.traits.conscientiousness),
    home: -GRADE_HOME * homeSupport(w, p) * (t === 'university' || t === 'vocational' ? 0.4 : 1),
    motivation: -GRADE_MOTIVATION * dev(p.flags['life.motivation'] ?? 50),
    stress: GRADE_STRESS * Math.max(0, (p.state.stress - 48) / 52),
    bullying: 0.0045 * flag(p, 'life.bullied'),
    study: -0.0055 * flag(p, 'life.study') - (until(w, p, 'life.tutoring') ? 0.3 : 0) + 0.006 * flag(p, 'life.truant'),
    illness: burden(p) > 25 ? (burden(p) - 25) * 0.007 : 0,
    track: TRACK_SHIFT[t],
  };
  let g = GRADE_BASE;
  for (const k of Object.keys(parts) as (keyof GradeParts)[]) g += parts[k];
  return { grade: clamp(g, 1, 6), parts };
}
/** wichtigste Ursache der Note als Satz */
export function gradeCause(w: World, p: Person, parts: GradeParts): string {
  const good = p.education.grade < 2.9;
  const e = (Object.entries(parts) as [keyof GradeParts, number][]).filter(([k, v]) => k !== 'track' && (good ? v < -0.08 : v > 0.08)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const n = p.firstName;
  const text: Record<keyof GradeParts, [string, string]> = {
    intelligence: [`${n} begreift schnell`, `Der Stoff fällt ${n} schwer`],
    diligence: [`${n} arbeitet gewissenhaft mit`, `${n} erledigt Aufgaben selten rechtzeitig`],
    home: ['Zu Hause wird viel geholfen', 'Zu Hause fehlt die Unterstützung'],
    motivation: [`${n} ist mit Eifer dabei`, `${n} hat die Lust am Lernen verloren`],
    stress: ['', `${n} steht unter starkem Druck`],
    bullying: ['', `${n} wird gemobbt und kann sich kaum konzentrieren`],
    study: [until(w, p, 'life.tutoring') ? 'Die Nachhilfe zahlt sich aus' : 'Das viele Üben zahlt sich aus', `${n} hat zu oft gefehlt`],
    illness: ['', 'Die Krankheit hat viel Kraft gekostet'],
    track: ['', ''],
  };
  const top = e.slice(0, 2).map(([k]) => text[k][good ? 0 : 1]).filter(Boolean);
  // zweite Nennung als Pronomen statt erneut mit Namen
  if (top[1]?.startsWith(`${n} `) && top[0]!.includes(n)) top[1] = `${cap(gw(p, 'sie', 'er', n))} ${top[1].slice(n.length + 1)}`;
  if (!top.length) return good ? 'Ein ordentliches Ergebnis ohne große Ausreißer.' : 'Nichts ragt heraus, weder nach oben noch nach unten.';
  return top.length === 2 ? `${top[0]}. ${top[1]}.` : `${top[0]}.`;
}
export function stepGrade(c: Ctx, p: Person): void {
  const t = expectedGrade(c.w, p).grade;
  p.education.grade = clamp(p.education.grade + (t - p.education.grade) * 0.06 + c.rng.normal(0, 0.05), 1, 6);
}

/** Fertigkeiten, die ein Mensch von klein auf entwickelt; Zielwert je Alter und Anlage */
const GROWTH: Record<Skill, (p: Person) => number> = {
  academic: (p) => 8 + p.traits.intelligence * 0.6 + p.traits.conscientiousness * 0.15,
  social: (p) => 14 + p.traits.extraversion * 0.35 + p.traits.agreeableness * 0.2 + p.traits.empathy * 0.15,
  practical: (p) => 26 + p.traits.conscientiousness * 0.2 + p.traits.intelligence * 0.1,
  creative: (p) => 12 + p.traits.openness * 0.6,
  leadership: (p) => p.traits.charisma * 0.3 + p.traits.ambition * 0.25 + p.traits.extraversion * 0.1,
  business: (p) => 4 + p.traits.intelligence * 0.2 + p.traits.ambition * 0.2,
  streetwise: (p) => 10 + p.traits.courage * 0.25 + (100 - p.traits.agreeableness) * 0.2,
};
export function childhoodGrowth(c: Ctx, p: Person, a: number): void {
  if (c.w.week % 4 !== p.seed % 4) return;
  const share = Math.min(1, a / 19);
  for (const k of Object.keys(GROWTH) as Skill[]) {
    const goal = GROWTH[k](p) * share;
    if (p.skills[k] < goal) p.skills[k] = clamp(p.skills[k] + (goal - p.skills[k]) * 0.07);
  }
  if (a < 12) pull(p, 'fitness', 62, 0.05);
}

export function assignSchool(w: World, p: Person): void {
  if (p.education.orgId && w.orgs[p.education.orgId]?.kind === 'school') return;
  const s = Object.values(w.orgs).find((o) => o.kind === 'school');
  p.education.orgId = s?.id ?? null;
  if (s && !p.orgIds.includes(s.id)) p.orgIds.push(s.id);
}
export function leaveSchoolOrg(p: Person): void {
  if (p.education.orgId && p.job?.orgId !== p.education.orgId) p.orgIds = p.orgIds.filter((i) => i !== p.education.orgId);
  p.education.orgId = null;
}
function enrol(c: Ctx, p: Person) {
  const ed = p.education;
  if (isOld(c.w)) { p.occupation = 'pupil'; return; }
  ed.track = 'primary'; ed.year = 1; ed.progress = 0;
  p.occupation = 'pupil';
  p.flags['life.motivation'] = clamp(64 + 14 * dev(p.traits.openness));
  ed.grade = clamp(expectedGrade(c.w, p).grade - 0.25, 1, 6);
  assignSchool(c.w, p);
  addEvent(c.w, { kind: 'school', title: `${p.firstName} kommt in die Schule`, text: c.rng.pick([`Mit Schultüte und neuem Ranzen sitzt ${p.firstName} zum ersten Mal in der Klasse.`, `${p.firstName} hat die Nacht vor Aufregung kaum geschlafen. Jetzt beginnt die Grundschule.`]), who: [p.id, ...p.parentIds], importance: 42, valence: 45 });
  remember(c.w, p, { text: 'Der erste Schultag', valence: 45, intensity: 45, about: [], tag: 'success' });
}

/** Vormodern: keine Schule, Kinder lernen im Alltag und gehen mit 14 in die Lehre oder an die Arbeit. */
function upbringing(c: Ctx, p: Person, a: number) {
  gainSkill(p, 'practical', 0.05);
  if (a < 14) return;
  p.education.track = null;
  if (c.rng.chance(0.4) && startApprenticeship(c, p)) return;
  takeUnskilledJob(c, p);
}
export function pupilTick(c: Ctx, p: Person, a: number): void {
  const { w, rng } = c;
  if (isOld(w)) return upbringing(c, p, a);
  const yw = yearWeek(w);
  const ed = p.education;
  const holiday = yw >= SUMMER && yw < SCHOOL_START;
  ed.progress = clamp(((yw - SCHOOL_START + 52) % 52) / 48 * 100);
  if (holiday) { pull(p, 'stress', 20, 0.08); pull(p, 'energy', 80, 0.05); } else {
    stepGrade(c, p);
    gainSkill(p, 'academic', 0.05);
    const hard = ed.grade > 4 ? 14 : ed.grade < 2 ? -3 : 0;
    pull(p, 'stress', 36 + hard + (ed.track === 'upper' && ed.year >= 12 ? 10 : 0) + dev(p.traits.neuroticism) * 10, 0.03);
    const puberty = a > 12.5 && a < 16.5 ? -7 : 0;
    const goal = 50 + 14 * dev(p.traits.conscientiousness) + 10 * dev(p.values.achievement) + 8 * dev(p.traits.ambition) + (3 - ed.grade) * 6 + dev(p.state.mood) * 10 + puberty - flag(p, 'life.bullied') * 0.25;
    p.flags['life.motivation'] = clamp((p.flags['life.motivation'] ?? 50) + (goal - (p.flags['life.motivation'] ?? 50)) * 0.04 + rng.normal(0, 1));
    bullying(c, p, a);
  }
  for (const k of ['life.study', 'life.truant']) if (p.flags[k]) p.flags[k] = Math.max(0, p.flags[k]! * 0.95 - 0.1);
  if (yw === HALF_YEAR && ed.year > 1) report(c, p, false);
  if (yw === SUMMER) yearEnd(c, p);
}

function report(c: Ctx, p: Person, final: boolean) {
  const { w } = c;
  const { parts } = expectedGrade(w, p);
  const g = p.education.grade;
  const last = p.flags['life.lastGrade'];
  const diff = last === undefined ? 0 : g - last;
  p.flags['life.lastGrade'] = g;
  const ambition = 2.9 - dev(p.traits.ambition) * 0.5 - dev(p.values.achievement) * 0.3; // eigener Anspruch
  const joy = clamp((ambition - g) * 7, -14, 10) - diff * 6;
  feel(p, { mood: joy, selfEsteem: joy * 0.35, stress: joy < 0 ? -joy * 0.5 : -2 });
  need(p, 'competence', joy);
  const notable = Math.abs(diff) > 0.45 || g < 1.5 || g > 4.4;
  if (!final && !notable) return;
  const react = parentReaction(c, p, g);
  const trend = diff > 0.4 ? ` Das ist ein deutlicher Rückschritt (vorher ${gradeText(last!)}).` : diff < -0.4 ? ` Das ist ein klarer Fortschritt (vorher ${gradeText(last!)}).` : '';
  addEvent(w, {
    kind: 'school', title: `${final ? 'Jahreszeugnis' : 'Halbjahreszeugnis'}: ${p.firstName} mit Schnitt ${gradeText(g)}`, text: `Klasse ${p.education.year}, ${trackName(p.education.track)}.${trend} ${gradeCause(w, p, parts)}${react}`,
    who: [p.id], importance: notable ? 32 : 16, valence: clamp((3 - g) * 30, -70, 70),
  });
  if (notable) remember(w, p, { text: `Zeugnis mit ${gradeText(g)}`, valence: clamp((3 - g) * 30, -70, 70), intensity: 30, about: [], tag: g < 3 ? 'success' : 'failure' });
}
/** Eltern reagieren je nach Charakter: Druck, Trost, Stolz oder Gleichgültigkeit. */
function parentReaction(c: Ctx, p: Person, g: number): string {
  const { w } = c;
  for (const q of parentsOf(w, p)) {
    const r = rel(w, p.id, q.id);
    const strict = dev(q.values.achievement) + dev(q.values.tradition) * 0.4 - dev(q.traits.empathy) * 0.7 - dev(q.traits.agreeableness) * 0.5;
    const who = gw(q, 'Mutter', 'Vater', 'Elternteil');
    if (g > 3.7 && strict > 0.35) {
      feel(p, { stress: 8, selfEsteem: -4 });
      if (r) bump(r, { affection: -3, fear: 5, grievance: 4 });
      p.flags['life.study'] = clamp(flag(p, 'life.study') + 12);
      return ` ${cap(poss(p))} ${who} ${q.firstName} reagiert mit Vorwürfen und Strafen.`;
    }
    if (g > 3.7 && q.traits.empathy > 55) {
      feel(p, { stress: -4, mood: 3 });
      if (r) bump(r, { affection: 2, trust: 2 });
      if (q.money > 3000 && c.rng.chance(0.4)) { p.flags['life.tutoring'] = w.week + 26; q.money -= 900; return ` ${q.firstName} organisiert Nachhilfe.`; }
      return ` ${q.firstName} tröstet und hilft beim Lernen.`;
    }
    if (g < 1.9 && c.rng.chance(0.5)) { feel(p, { mood: 3, selfEsteem: 2 }); if (r) bump(r, { affection: 1 }); return ` ${q.firstName} ist sichtlich stolz.`; }
  }
  return '';
}

function yearEnd(c: Ctx, p: Person) {
  const { w, rng } = c;
  const ed = p.education;
  const t = ed.track!;
  const last = LAST_CLASS[t] ?? 10;
  if (ed.year >= last && t !== 'primary') { finalExam(c, p); return; }
  report(c, p, true);
  if (ed.year > 2 && flag(p, 'life.repeats') < 2 && rng.chance(sigmoid((ed.grade - REPEAT_AT) / 0.13) * 0.8)) {
    p.flags['life.repeats'] = flag(p, 'life.repeats') + 1;
    if (t === 'upper' || t === 'middle') {
      if (flag(p, 'life.repeats') > 1 || rng.chance(0.45)) {
        ed.track = t === 'upper' ? 'middle' : 'lower';
        if (ed.track === 'lower' && ed.year > 9) ed.year = 9;
        addEvent(w, { kind: 'school', title: `${p.firstName} wechselt auf die ${trackName(ed.track)}`, text: `Mit einem Schnitt von ${gradeText(ed.grade)} ist das ${trackName(t) === 'Gymnasium' ? 'Gymnasium' : 'bisherige Niveau'} nicht zu halten. Der Abschied von der Klasse schmerzt, doch der Druck lässt nach.`, who: [p.id], importance: 46, valence: -35 });
        feel(p, { selfEsteem: -8, mood: -8, stress: -8 });
        ed.grade = clamp(ed.grade - 0.4, 1, 6); ed.year++;
        return;
      }
    }
    addEvent(w, { kind: 'school', title: `${p.firstName} bleibt sitzen`, text: `Der Schnitt von ${gradeText(ed.grade)} reicht nicht. ${p.firstName} muss die ${ed.year}. Klasse wiederholen, die Freunde ziehen ohne ${gw(p, 'sie', 'ihn', p.firstName)} weiter.`, who: [p.id], importance: 48, valence: -50 });
    remember(w, p, { text: `Die ${ed.year}. Klasse wiederholen müssen`, valence: -55, intensity: 55, about: [], tag: 'failure' });
    feel(p, { selfEsteem: -12, mood: -12, loneliness: 8 });
    ed.grade = clamp(ed.grade - 0.35, 1, 6);
    return;
  }
  if (t === 'primary' && ed.year >= 4) { secondary(c, p); return; }
  if (t === 'upper' && ed.year === 10) raiseEdu(p, 'middle');
  ed.year++;
}
/** Übergang nach Klasse 4: Note, Elternhaus, Ehrgeiz */
export function chooseTrack(c: Ctx, p: Person, noise = 0.3): SchoolTrack {
  const s = p.education.grade - homeSupport(c.w, p) * 0.45 - dev(p.traits.ambition) * 0.15 + c.rng.normal(0, noise);
  return s < 3.05 ? 'upper' : s < 3.8 ? 'middle' : 'lower';
}
function secondary(c: Ctx, p: Person) {
  const ed = p.education;
  const g = ed.grade;
  const sup = homeSupport(c.w, p);
  const t = chooseTrack(c, p);
  raiseEdu(p, 'primary');
  ed.track = t; ed.year = 5;
  const why = t === 'upper' ? (g > 2.8 ? 'Die Eltern setzen es gegen den Rat der Lehrkraft durch.' : 'Die Empfehlung der Lehrkraft war eindeutig.') : t === 'middle' ? (g < 2.6 && sup < 0 ? 'Die Noten hätten fürs Gymnasium gereicht, aber zu Hause traut es niemand zu.' : 'Ein solider Weg mit vielen Möglichkeiten.') : 'Praktisches Lernen soll hier im Vordergrund stehen.';
  addEvent(c.w, { kind: 'school', title: `${p.firstName} wechselt ${t === 'upper' ? 'aufs Gymnasium' : `auf die ${trackName(t)}`}`, text: `Die Grundschule endet mit einem Schnitt von ${gradeText(g)}. ${why}`, who: [p.id], importance: 44, valence: t === 'lower' ? -10 : 25 });
}

function finalExam(c: Ctx, p: Person) {
  const { w, rng } = c;
  const ed = p.education;
  const nerves = p.traits.neuroticism > 62 && p.state.stress > 52;
  const g = clamp(ed.grade + rng.normal(0, 0.22) + (nerves ? 0.2 : 0) - (ed.track === 'upper' ? 0.15 : 0), 1, 6);
  const { parts } = expectedGrade(w, p);
  const name = { upper: 'das Abitur', middle: 'den mittleren Schulabschluss', lower: 'den Hauptschulabschluss' }[ed.track as 'upper'];
  const level = ed.track as 'upper' | 'middle' | 'lower';
  if (g > PASS_EXAM) {
    if (!p.flags['life.examFail']) {
      p.flags['life.examFail'] = 1;
      addEvent(w, { kind: 'school', title: `${p.firstName} fällt durch die Abschlussprüfung`, text: `${cap(name.replace(/^den? /, '').replace(/^das /, ''))} nicht bestanden (${gradeText(g)}). ${gradeCause(w, p, parts)} Ein Jahr bleibt für den zweiten Versuch.`, who: [p.id], importance: 60, valence: -65 });
      feel(p, { selfEsteem: -14, mood: -16, stress: 10 });
      remember(w, p, { text: 'Durch die Abschlussprüfung gefallen', valence: -70, intensity: 65, about: [], tag: 'failure' });
      ed.grade = clamp(ed.grade - 0.35, 1, 6);
      return;
    }
    delete p.flags['life.examFail'];
    if (ed.track === 'middle') raiseEdu(p, 'lower');
    ed.finalGrade = g;
    addEvent(w, { kind: 'school', title: `${p.firstName} verlässt die Schule ohne ${ed.track === 'upper' ? 'Abitur' : 'den erhofften Abschluss'}`, text: `Auch der zweite Anlauf scheitert (${gradeText(g)}). ${gradeCause(w, p, parts)}`, who: [p.id], importance: 66, valence: -65 });
    feel(p, { selfEsteem: -12, mood: -12 });
    return afterSchool(c, p);
  }
  delete p.flags['life.examFail'];
  ed.finalGrade = Math.round(g * 10) / 10;
  raiseEdu(p, level);
  addEvent(w, {
    kind: 'school', title: `${p.firstName} besteht ${name}`, text: `${gen(p.firstName)} Abschlussnote: ${gradeText(g)}. ${gradeCause(w, p, parts)}${nerves ? ' In den Prüfungen waren die Nerven das größte Hindernis.' : ''}`,
    who: [p.id, ...p.parentIds], importance: level === 'upper' ? 66 : 58, valence: clamp(75 - g * 12, 20, 70),
  });
  remember(w, p, { text: `${level === 'upper' ? 'Abitur' : 'Schulabschluss'} mit ${gradeText(g)}`, valence: clamp(85 - g * 14, 15, 75), intensity: 60, about: [], tag: 'success' });
  feel(p, { mood: 12, selfEsteem: 7, stress: -14 });
  p.reputation = clamp(p.reputation + (g < 1.6 ? 4 : 1));
  afterSchool(c, p);
}

/** Nach dem Schulabschluss selbst entscheiden: weiter zur Schule, Studium, Ausbildung, arbeiten. */
export function afterSchool(c: Ctx, p: Person): void {
  const { w, rng } = c;
  const ed = p.education;
  const g = ed.finalGrade ?? ed.grade;
  const from = ed.track;
  if (from !== 'upper' && eduRank(ed.level) >= 2 && age(w, p) < 19) {
    const want = sigmoid((2.7 - g) * 2.2 + dev(p.traits.ambition) + homeSupport(w, p) * 0.8 + dev(p.traits.intelligence) - 0.5);
    if (from === 'middle' && ed.level === 'middle' && rng.chance(want)) { continueSchool(c, p, 'upper', 11, 'Abitur'); return; }
    if (from === 'lower' && g < 3.2 && rng.chance(0.5)) { continueSchool(c, p, 'middle', 10, 'den mittleren Abschluss'); return; }
  }
  ed.track = null; ed.year = 0; ed.progress = 0;
  leaveSchoolOrg(p);
  if (ed.level === 'upper') {
    const s = 2.05 + dev(p.skills.academic) * 1.2 + dev(p.traits.ambition) * 0.6 + (2.6 - g) * 0.9 + homeSupport(w, p) * 0.7 - dev(p.skills.practical) * 0.5;
    if (rng.chance(sigmoid(s)) && startUniversity(c, p)) return;
  }
  const odds = eduRank(ed.level) >= 3 ? 0.92 : eduRank(ed.level) === 2 ? 0.78 : 0.3;
  if (rng.chance(odds - (w.economy.phase === 'recession' ? 0.1 : 0)) && startApprenticeship(c, p)) return;
  if (rng.chance(0.45)) { takeUnskilledJob(c, p); if (p.job) return; }
  p.occupation = 'unemployed';
  p.flags['life.jobless'] = w.week;
  addEvent(w, { kind: 'work', title: `${p.firstName} steht ohne Plan da`, text: 'Die Schule ist vorbei, eine Lehrstelle nicht in Sicht. Die Tage werden lang.', who: [p.id], importance: 42, valence: -35 });
  feel(p, { selfEsteem: -5, stress: 6 });
}
function continueSchool(c: Ctx, p: Person, track: SchoolTrack, year: number, aim: string) {
  p.education.track = track; p.education.year = year; p.occupation = 'pupil';
  p.education.grade = clamp(p.education.grade + 0.15, 1, 6);
  addEvent(c.w, { kind: 'school', title: `${p.firstName} geht weiter zur Schule`, text: `Ein guter Abschluss reicht ${p.firstName} nicht: ${gw(p, 'Sie', 'Er', p.firstName)} will noch ${aim} schaffen.`, who: [p.id], importance: 36, valence: 25 });
}

/** Mobbing durch die Klasse. Flag life.bullied 0..100. Täter in der Simulation erhalten Groll und Furcht. */
function bullying(c: Ctx, p: Person, a: number) {
  const { w, rng } = c;
  const b = flag(p, 'life.bullied');
  const mates = b > 0 || rng.chance(0.05) ? relsOf(w, p.id).filter((r) => (r.kind === 'classmate' || r.role === 'classmate' || r.kind === 'enemy' || r.kind === 'rival') && w.people[r.b]!.occupation === 'pupil') : [];
  if (b <= 0) {
    const o = p.education.orgId ? w.orgs[p.education.orgId] : undefined;
    const risk = 0.045 * Math.exp(-1.1 * dev(p.traits.charisma) - 0.8 * dev(p.traits.extraversion) - 0.5 * dev(p.traits.attractiveness) + 0.9 * dev(p.traits.neuroticism) - 1.1 * dev(p.state.selfEsteem) - 0.6 * dev(p.power + 15) - (o ? dev(o.climate) * 0.6 : 0)) * (a < 8 || a > 16 ? 0.4 : 1);
    if (!rng.yearly(Math.min(0.5, risk))) return;
    p.flags['life.bullied'] = rng.range(25, 60);
    const bully = mates.filter((r) => w.people[r.b]!.traits.empathy < 45 || r.affection < -20)[0];
    const q = bully ? w.people[bully.b]! : null;
    addEvent(w, { kind: 'conflict', title: `${p.firstName} wird gemobbt`, text: q ? `${q.firstName} und andere machen sich in der Klasse über ${p.firstName} lustig. Kaum jemand stellt sich dagegen.` : rng.pick([`In der Pause will niemand neben ${p.firstName} sitzen, im Klassenchat kursieren gemeine Bilder.`, `Erst sind es Sprüche, dann verschwinden Sachen. ${p.firstName} geht mit Bauchschmerzen zur Schule.`]), who: q ? [p.id, q.id] : [p.id], importance: 52, valence: -60 });
    remember(w, p, { text: 'In der Schule gemobbt worden', valence: -75, intensity: 70, about: q ? [q.id] : [], tag: 'humiliation' });
    return;
  }
  pull(p, 'mood', 25, 0.02 + b / 3000); pull(p, 'selfEsteem', 22, 0.015); pull(p, 'loneliness', 78, 0.03); pull(p, 'stress', 75, 0.03); pull(p, 'resentment', 60, 0.015);
  for (const r of mates) if (w.people[r.b]!.traits.empathy < 45 && r.affection < 30) bump(r, { grievance: 0.8, fear: 0.5, affection: -0.5 });
  const helpers = parentsOf(w, p).filter((q) => (rel(w, p.id, q.id)?.trust ?? 50) > 45);
  const rate = 0.02 + helpers.reduce((s, q) => s + q.traits.empathy / 4000, 0) + Math.max(0, dev(p.traits.courage)) * 0.01;
  p.flags['life.bullied'] = clamp(b + rng.normal(-0.2, 3));
  if (rng.chance(rate) || p.flags['life.bullied']! <= 1) {
    p.flags['life.bullied'] = 0;
    addEvent(w, { kind: 'school', title: `Das Mobbing gegen ${p.firstName} hört auf`, text: helpers.length && rng.chance(0.6) ? `${joinNames(helpers.map((q) => q.firstName))} ${helpers.length > 1 ? 'sprechen' : 'spricht'} mit der Schule, und endlich greift jemand durch.` : rng.pick([`${p.firstName} wehrt sich zum ersten Mal laut. Danach lassen die anderen ab.`, 'Die Klasse verliert das Interesse, eine Lehrkraft setzt klare Grenzen.']), who: [p.id, ...helpers.map((q) => q.id)], importance: 40, valence: 45 });
    feel(p, { mood: 12, stress: -12, selfEsteem: 5 });
  }
}
/** Kinder vor der Schule */
export function infantTick(c: Ctx, p: Person, a: number): void {
  if (a >= 5.9 && yearWeek(c.w) === SCHOOL_START) enrol(c, p);
  else if (a >= 7) { enrol(c, p); }
}
