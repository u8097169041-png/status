/** Lebensmodul: Konjunktur, Schule, Beruf, Geld, Gesundheit, Familie, Tod. */
import { age, type Ctx } from '../core';
import type { Person } from '../types';
import { familyTick, prisonTick } from './family';
import { healthTick } from './health';
import { macro } from './macro';
import { moneyTick } from './money';
import { childhoodGrowth, infantTick, pupilTick } from './school';
import { trainingTick } from './training';
import { employedTick, unemployedTick } from './work';

export { ACTIONS } from './actions/index';
export { initLife } from './init';
export { birth, startPregnancy } from './family';
export { addCondition, die, ILLNESSES } from './health';
export { jobByKey, JOBS, matchJob, STUDIES, type JobDef } from './jobs';
export { setPhase, succeed, insolvency } from './macro';
export { giveJob, loseJob, pickJob } from './work';
export { afterSchool, assignSchool, expectedGrade, leaveSchoolOrg } from './school';
export { startApprenticeship, startUniversity } from './training';
export { inherit } from './money';
export { EDU_LABEL } from './util';

/** Konjunktur, Preise, gesellschaftliche Ereignisse – einmal je Woche. */
export function macroTick(c: Ctx): void {
  macro(c);
}
/** Schule, Arbeit, Geld, Gesundheit, Familie, Altern, Tod – je Person und Woche. */
export function lifeTick(c: Ctx, p: Person): void {
  if (!p.alive) return;
  const a = age(c.w, p);
  if (!prisonTick(c, p)) {
    if (p.occupation === 'infant') infantTick(c, p, a);
    else if (p.occupation === 'pupil') pupilTick(c, p, a);
    else if (p.occupation === 'apprentice' || p.occupation === 'student') trainingTick(c, p);
    else if (p.job) {
      if (p.occupation === 'unemployed' || p.occupation === 'retired' || p.occupation === 'homemaker') p.occupation = 'employed';
      employedTick(c, p, a);
    } else {
      if (p.occupation === 'employed' || p.occupation === 'selfEmployed') { p.occupation = 'unemployed'; p.flags['life.jobless'] = c.w.week; }
      if (p.occupation === 'unemployed') unemployedTick(c, p, a);
    }
  }
  if (a < 19) childhoodGrowth(c, p, a);
  moneyTick(c, p);
  healthTick(c, p, a);
  if (p.alive) familyTick(c, p, a);
}
