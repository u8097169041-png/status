/** Ausbildung und Studium: Wahl nach Stärken und Werten, Noten, Abbruch, Abschluss. */
import { addEvent, age, clamp, dev, isOld, remember, WEEKS, type Ctx } from '../core';
import type { Person } from '../types';
import { apprenticeshipWeight, inEra, jobByKey, JOBS, studyOf, STUDIES, titleOf, type StudyDef } from './jobs';
import { gradeCause, expectedGrade, stepGrade } from './school';
import { eduRank, feel, flag, gainSkill, gen, gradeText, need, pull, raiseEdu, steered } from './util';
import { apply, giveJob, pickJob } from './work';

const APPRENTICE_PAY = 950;
const DROPOUT_APPRENTICE = 0.07; // Grundrate je Jahr
const DROPOUT_STUDY = 0.09;
const FAIL_GRADE = 4.45;

export function startApprenticeship(c: Ctx, p: Person): boolean {
  const d = c.rng.weighted(JOBS, (j) => (inEra(c.w, j) ? apprenticeshipWeight(p, j) : 0));
  if (!d) return false;
  const ed = p.education;
  ed.track = 'vocational'; ed.field = d.m; ed.year = 1; ed.progress = 0;
  ed.grade = clamp(expectedGrade(c.w, p).grade, 1, 6);
  giveJob(c, p, d, { title: `${isOld(c.w) ? 'Lehrling' : 'Azubi'}: ${titleOf(d, p, c.w)}`, salary: APPRENTICE_PAY + d.level * 60, level: 0, orgId: null });
  p.occupation = 'apprentice';
  addEvent(c.w, { kind: 'school', title: `${p.firstName} beginnt eine ${isOld(c.w) ? 'Lehre' : 'Ausbildung'}`, text: `Lehre als ${titleOf(d, p, c.w)}: ${isOld(c.w) ? 'beim Meister im Haus wohnen, früh aufstehen, viel lernen.' : c.rng.pick(['früh aufstehen, viel lernen, das erste eigene Gehalt.', 'zwischen Betrieb und Berufsschule beginnt ein neuer Alltag.'])}`, who: [p.id], importance: 46, valence: 40 });
  return true;
}

/** Fachwahl: Eignung und Werte, begrenzt durch den Numerus clausus */
function chooseStudy(c: Ctx, p: Person): StudyDef | null {
  const g = p.education.finalGrade ?? p.education.grade;
  const open = STUDIES.filter((s) => g <= s.nc + 0.15);
  return c.rng.weighted(open, (s) => Math.pow(Math.max(1, s.fit(p)) / 50, 4));
}
export function startUniversity(c: Ctx, p: Person, wanted?: string | null): boolean {
  const s = studyOf(wanted ?? null) ?? chooseStudy(c, p);
  if (!s || isOld(c.w)) return false;
  const ed = p.education;
  ed.track = 'university'; ed.field = s.name; ed.year = 1; ed.progress = 0;
  ed.grade = clamp(expectedGrade(c.w, p).grade, 1, 6);
  if (p.job) { p.job = null; }
  p.occupation = 'student';
  p.flags['life.motivation'] = clamp(62 + dev(p.traits.openness) * 12);
  const uni = Object.values(c.w.orgs).find((o) => o.kind === 'university');
  if (uni) { ed.orgId = uni.id; if (!p.orgIds.includes(uni.id)) p.orgIds.push(uni.id); }
  addEvent(c.w, { kind: 'school', title: `${p.firstName} beginnt ein Studium`, text: `${s.name}: ${c.rng.pick(['volle Hörsäle, neue Leute und die Frage, ob das wirklich das Richtige ist.', 'zum ersten Mal selbst entscheiden, wann gelernt wird.'])}`, who: [p.id], importance: 48, valence: 45 });
  return true;
}

function leaveStudy(p: Person) {
  const ed = p.education;
  if (ed.orgId) p.orgIds = p.orgIds.filter((i) => i !== ed.orgId || p.job?.orgId === i);
  ed.orgId = null; ed.track = null; ed.year = 0; ed.progress = 0;
}
function toMarket(c: Ctx, p: Person) {
  p.occupation = 'unemployed';
  p.flags['life.jobless'] = c.w.week;
  const d = pickJob(c, p);
  if (d && !steered(c.w, p) && c.rng.chance(0.6)) apply(c, p, d);
}

export function trainingTick(c: Ctx, p: Person): void {
  const { w, rng } = c;
  const ed = p.education;
  if (!ed.track || (ed.track !== 'vocational' && ed.track !== 'university')) { ed.track = p.occupation === 'student' ? 'university' : 'vocational'; ed.year ||= 1; }
  const uni = ed.track === 'university';
  stepGrade(c, p);
  ed.progress += 100 / WEEKS;
  gainSkill(p, uni ? 'academic' : 'practical', 0.06);
  if (!uni) gainSkill(p, 'social', 0.015);
  const goal = 52 + 14 * dev(p.traits.conscientiousness) + 10 * dev(p.traits.ambition) + (3 - ed.grade) * 6 + dev(p.state.mood) * 10;
  p.flags['life.motivation'] = clamp(flag(p, 'life.motivation') + (goal - flag(p, 'life.motivation')) * 0.03 + rng.normal(0, 1));
  pull(p, 'stress', 38 + (ed.grade > 3.8 ? 12 : 0) + dev(p.traits.neuroticism) * 10, 0.03);
  for (const k of ['life.study', 'life.truant']) if (p.flags[k]) p.flags[k] = Math.max(0, p.flags[k]! * 0.95 - 0.1);
  if (ed.progress < 100) return;
  ed.progress = 0;
  // Kluge und Fleißige brechen selten ab; wer schon einmal abbrach, beißt sich eher durch
  const sturdy = Math.exp(-Math.max(0, p.traits.intelligence - 50) / 22 - Math.max(0, p.traits.conscientiousness - 50) / 25) * (ed.grade < 2.5 ? 0.3 : 1) * (flag(p, 'life.dropouts') ? 0.35 : 1);
  const quit = ((uni ? DROPOUT_STUDY : DROPOUT_APPRENTICE) + Math.max(0, ed.grade - 3) * 0.09 + Math.max(0, 45 - flag(p, 'life.motivation')) / 150 + (ed.year > 1 ? -0.03 : 0.02)) * sturdy;
  if (!steered(w, p) && rng.chance(clamp(quit, 0.002, 0.8))) {
    const field = studyName(c, p, uni);
    addEvent(w, { kind: 'school', title: `${p.firstName} bricht ${uni ? 'das Studium' : 'die Ausbildung'} ab`, text: `${field}: ${ed.grade > 3.6 ? 'Die Prüfungen waren zu viel.' : 'Es passt einfach nicht.'} Ein Neuanfang ist nötig.`, who: [p.id], importance: 55, valence: -35 });
    remember(w, p, { text: `${field} abgebrochen`, valence: -50, intensity: 50, about: [], tag: 'failure' });
    feel(p, { selfEsteem: -8, stress: -4 });
    leaveStudy(p);
    p.job = null;
    p.flags['life.dropouts'] = flag(p, 'life.dropouts') + 1;
    if (flag(p, 'life.dropouts') < 2 && age(w, p) < 28 && rng.chance(0.75)) {
      // Wer klug ist, wechselt eher das Fach, als ganz aufzugeben
      if (uni && p.traits.intelligence > 65 && startUniversity(c, p)) return;
      if (startApprenticeship(c, p)) return;
    }
    return toMarket(c, p);
  }
  const study = uni ? studyOf(ed.field) : null;
  const bachelorDone = eduRank(ed.level) >= 6;
  const length = !uni ? 3 : study?.state ? 5 : bachelorDone ? 2 : 3;
  if (ed.year < length) { ed.year++; return; }
  if (ed.grade > FAIL_GRADE && !p.flags['life.retake']) { p.flags['life.retake'] = 1; ed.progress = 50; return; }
  delete p.flags['life.retake'];
  finish(c, p, uni, study);
}

/** Fach bzw. Lehrberuf in passender (geschlechtlicher) Form */
function studyName(c: Ctx, p: Person, uni: boolean): string {
  const d = uni ? undefined : JOBS.find((j) => j.m === p.education.field);
  return d ? titleOf(d, p, c.w) : (p.education.field ?? 'Ausbildung');
}
function finish(c: Ctx, p: Person, uni: boolean, study: StudyDef | null) {
  const { w, rng } = c;
  const ed = p.education;
  const g = Math.round(clamp(ed.grade + rng.normal(0, 0.2), 1, 4) * 10) / 10;
  ed.finalGrade = g;
  const cause = gradeCause(w, p, expectedGrade(w, p).parts);
  const level = !uni ? 'vocational' : ed.level === 'master' ? 'doctorate' : study?.state || ed.level === 'bachelor' ? 'master' : 'bachelor';
  raiseEdu(p, level);
  const what = { vocational: 'die Ausbildung', bachelor: 'den Bachelor', master: study?.state ? 'das Staatsexamen' : 'den Master', doctorate: 'die Promotion' }[level];
  addEvent(w, { kind: 'school', title: `${p.firstName} schafft ${what}`, text: `${gen(p.firstName)} Note: ${gradeText(g)} (${studyName(c, p, uni)}). ${cause}`, who: [p.id, ...p.parentIds], importance: level === 'doctorate' ? 66 : 58, valence: 60 });
  remember(w, p, { text: `${ed.field} mit ${gradeText(g)} abgeschlossen`, valence: 65, intensity: 55, about: [], tag: 'success' });
  feel(p, { mood: 10, selfEsteem: 9, stress: -12 });
  need(p, 'competence', 25);
  const next = level === 'bachelor' ? g < 3 && rng.chance(0.55) : level === 'master' ? g < 1.8 && rng.chance(study?.key === 'medicine' || study?.key === 'science' ? 0.35 : 0.07) : false;
  if (next) { ed.year = 1; ed.progress = 0; return; }
  const apprentice = !uni;
  const title = p.job?.title.replace(/^(Azubi|Lehrling): /, '');
  leaveStudy(p);
  if (apprentice && title && rng.chance(w.economy.phase === 'recession' ? 0.5 : 0.75)) {
    const d = JOBS.find((j) => j.m === ed.field) ?? jobByKey('clerk');
    p.job = null;
    giveJob(c, p, d, { title, entry: true });
    addEvent(w, { kind: 'work', title: `${p.firstName} wird übernommen`, text: `Der Betrieb will ${p.firstName} behalten.`, who: [p.id], importance: 34, valence: 40 });
    return;
  }
  p.job = null;
  toMarket(c, p);
}
