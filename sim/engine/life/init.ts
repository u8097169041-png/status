/** Startlage für jedes Alter: Schule, Ausbildung, Beruf, Gehalt, Ersparnisse, Wohnen. Vorgaben des Nutzers bleiben. */
import { age, clamp, dev, isOld, newId, type Ctx } from '../core';
import type { EducationLevel, Person } from '../types';
import { jobByKey, JOBS, matchJob, studyOf, titleOf, type JobDef } from './jobs';
import { expensesOf, incomeOf } from './money';
import { assignSchool, chooseTrack, expectedGrade } from './school';
import { eduRank, flag, raiseEdu } from './util';
import { giveJob, pickJob, salaryFor } from './work';

export interface InitHints { jobTitle: string | null; jobLevel: number | null; pinned: string[] }

/** Wahrscheinlicher Bildungsweg eines Erwachsenen ohne Angaben */
function guessEducation(c: Ctx, p: Person, a: number): EducationLevel {
  const s = p.traits.intelligence + (p.traits.conscientiousness - 50) * 0.4 + c.rng.normal(0, 12);
  if (a < 20) return 'middle';
  if (s > 68 && a >= 24) return 'master';
  if (s > 60 && a >= 22) return 'bachelor';
  if (s > 36) return 'vocational';
  return s > 24 ? 'lower' : 'none';
}
function schoolInit(c: Ctx, p: Person, a: number) {
  const ed = p.education;
  const year = clamp(Math.floor(a - 5.6), 1, 13);
  p.occupation = 'pupil';
  p.job = null;
  p.flags['life.motivation'] = clamp(55 + 14 * dev(p.traits.openness) + 10 * dev(p.traits.conscientiousness) - (a > 12.5 && a < 16.5 ? 6 : 0));
  ed.track = 'primary'; ed.year = year;
  ed.grade = expectedGrade(c.w, p).grade;
  if (year > 4) {
    ed.track = chooseTrack(c, p);
    if (year > 10) ed.track = 'upper';
    else if (year > 9 && ed.track === 'lower') ed.year = 9;
    raiseEdu(p, year > 10 ? 'middle' : 'primary');
  }
  ed.grade = clamp(expectedGrade(c.w, p).grade + c.rng.normal(0, 0.25), 1, 6);
  p.flags['life.lastGrade'] = ed.grade;
  if (isOld(c.w)) { ed.track = null; ed.year = 0; ed.level = 'none'; return; }
  assignSchool(c.w, p);
}
function adultJob(c: Ctx, p: Person, a: number, h: InitHints) {
  const title = h.jobTitle?.trim() || null;
  let def: JobDef | null = matchJob(title);
  if (!def && p.occupation === 'ruler') def = jobByKey('king');
  if (!def && p.occupation === 'criminal') def = jobByKey('pettycriminal');
  if (!def && p.occupation === 'selfEmployed') def = jobByKey('founder');
  if (def && !isOld(c.w) && !h.pinned.includes('educationLevel') && def.edu !== 'none') {
    raiseEdu(p, def.edu);
    if (def.study.length && !p.education.field) p.education.field = studyOf(def.study[0]!)?.name ?? { teaching: 'Lehramt', law: 'Jura', medicine: 'Medizin' }[def.study[0]!] ?? null;
  }
  if (!def) def = pickJob(c, p) ?? jobByKey('clerk');
  const years = clamp(a - (eduRank(p.education.level) >= 6 ? 26 : 19), 0, 45);
  p.flags['life.workYears'] = years;
  p.flags[`life.exp.${def.field}`] = years * 0.7;
  const level = h.jobLevel ?? clamp(def.level + (years > 15 && def.level > 0 && def.level < 4 && c.rng.chance(0.25) ? 1 : 0), 0, 5);
  const experience = clamp(0.84 + years * 0.012, 0.84, 1.12);
  const salary = Math.round(salaryFor(c, p, def) * experience * (1 + (level - def.level) * 0.14));
  const job = giveJob(c, p, def, { title: title ?? titleOf(def, p, c.w), level, salary, orgId: null });
  job.sinceWeek = c.w.week - Math.round(c.rng.range(0, Math.max(0.3, Math.min(years, 12))) * 52);
  job.performance = clamp(50 + (p.traits.intelligence - 50) * 0.4 * def.cog + (p.traits.conscientiousness - 50) * 0.35 + c.rng.normal(0, 6));
  if (def.field === 'rule') p.occupation = 'ruler';
}

/** Ab dieser eigenen Machtzahl lebt niemand als Angestellter. */
const OWN_ROLE_MIGHT = 1e4;
function mightRole(c: Ctx, p: Person): void {
  const t = p.traits;
  const good = (t.honesty + t.empathy + p.values.benevolence + p.values.fairness) / 4 > 64;
  const greedy = !good && (p.values.power >= 65 || p.state.entitlement >= 45 || t.honesty < 40);
  const key = good ? 'benefactor' : greedy ? 'overlord' : 'recluse';
  giveJob(c, p, jobByKey(key), { orgId: null });
  p.occupation = 'ruler';
  p.flags['mind.might'] = 1;
  p.money = Math.max(p.money, jobByKey(key).net * 12);
  const [kind, label] = good ? ['justice', 'Mit der eigenen Macht Menschen schützen'] as const : greedy ? ['gainPower', 'Nach noch mehr Macht greifen'] as const : ['freedom', 'In Ruhe gelassen werden'] as const;
  p.goals.push({ id: newId(c.w, 'g'), kind, label, targetId: null, priority: 80, progress: 0, sinceWeek: c.w.week, status: 'active', fixed: true });
}

export function initLife(c: Ctx, p: Person, h: InitHints): void {
  const a = age(c.w, p);
  const pinned = h.pinned;
  const declared = p.occupation;
  const ed = p.education;
  const special = declared === 'ruler' || declared === 'criminal' || declared === 'prisoner';
  if (a < 6 && !special) {
    p.occupation = 'infant'; ed.level = 'none';
  } else if (!special && (a < 15 || (a < 19 && (declared === 'pupil' || declared === 'infant')))) {
    schoolInit(c, p, a);
  } else {
    let occ = declared === 'infant' || (declared === 'pupil' && a >= 20) ? 'employed' : declared;
    const wanted = matchJob(h.jobTitle);
    if (occ === 'unemployed' && wanted && !pinned.includes('occupation')) occ = wanted.field === 'rule' ? 'ruler' : wanted.field === 'crime' ? 'criminal' : 'employed';
    p.occupation = occ;
    if (!pinned.includes('educationLevel') && ed.level === 'none' && a >= 17 && occ !== 'pupil' && occ !== 'apprentice') ed.level = isOld(c.w) ? 'none' : occ === 'student' ? 'upper' : guessEducation(c, p, a);
    if (ed.level === 'upper') p.flags['life.abitur'] = 1;
    if (ed.level === 'vocational') p.flags['life.vocational'] = 1;
    if (occ === 'pupil') schoolInit(c, p, a);
    else if (occ === 'student') {
      if (!pinned.includes('educationLevel') && eduRank(ed.level) < 4) raiseEdu(p, 'upper');
      const study = studyOf(h.jobTitle) ?? studyOf('bwl')!;
      ed.track = 'university'; ed.field = study.name; ed.year = clamp(Math.floor(a - 18), 1, 5); ed.progress = c.rng.int(0, 90);
      p.flags['life.motivation'] = clamp(58 + 12 * dev(p.traits.openness));
      ed.grade = expectedGrade(c.w, p).grade;
    } else if (occ === 'apprentice') {
      if (!pinned.includes('educationLevel') && eduRank(ed.level) < 2) raiseEdu(p, 'middle');
      const def = matchJob(h.jobTitle) ?? c.rng.pick(JOBS.filter((j) => j.edu === 'vocational' && j.level <= 2));
      ed.track = 'vocational'; ed.field = def.m; ed.year = clamp(Math.floor(a - 16), 1, 3); ed.progress = c.rng.int(0, 90);
      ed.grade = expectedGrade(c.w, p).grade;
      giveJob(c, p, def, { title: `${isOld(c.w) ? 'Lehrling' : 'Azubi'}: ${titleOf(def, p, c.w)}`, salary: 900 + ed.year * 80, level: 0, orgId: null });
      p.occupation = 'apprentice';
    } else if (occ === 'employed' || occ === 'selfEmployed' || occ === 'ruler' || occ === 'criminal') {
      adultJob(c, p, a, h);
      if (pinned.includes('occupation') && (occ === 'selfEmployed' || occ === 'ruler' || occ === 'criminal')) p.occupation = occ;
    } else if (occ === 'retired') {
      const def = matchJob(h.jobTitle);
      p.flags['life.workYears'] = clamp(a - 22, 10, 45);
      p.flags['life.pension'] = Math.round(Math.max(1100, (def?.net ?? 2500 + (p.traits.intelligence - 50) * 20) * 0.52));
    } else if (occ === 'unemployed') {
      p.flags['life.jobless'] = c.w.week - c.rng.int(2, 50);
      p.flags['life.lastSalary'] = matchJob(h.jobTitle)?.net ?? 1900;
    } else if (occ === 'prisoner') {
      p.prisonUntil ??= c.w.week + c.rng.int(40, 250);
      p.flags['life.record'] = 1;
    }
  }
  if (a >= 18 && !h.jobTitle && !pinned.includes('occupation') && p.occupation !== 'prisoner' && p.occupation !== 'criminal' && p.occupation !== 'ruler' && p.powers.reduce((s, x) => s + x.might, 0) >= OWN_ROLE_MIGHT) mightRole(c, p);
  if (a >= 18) {
    if (a >= 24 || p.parentIds.length === 0 && a >= 20 || p.occupation === 'ruler') p.flags['life.ownHome'] = 1;
    else if (c.rng.chance((a - 18) * 0.12)) p.flags['life.ownHome'] = 1;
    // Ersparnisse, falls nichts genannt wurde
    if (!pinned.includes('money') && p.money === 0) {
      const base = p.job?.salary ?? flag(p, 'life.pension') ?? 0;
      const years = clamp(a - 20, 0, 40);
      const saver = clamp(0.1 + (p.traits.conscientiousness - 50) / 350 - (p.traits.impulsivity - 50) / 400, -0.03, 0.3);
      p.money = Math.round(Math.min(base * 12 * saver * years * c.rng.range(0.2, 0.9), base * 400) + c.rng.range(-1500, 4000));
    }
  }
  p.income = Math.round(incomeOf(c.w, p));
  p.expenses = expensesOf(c.w, p, p.income);
}
