/** Beruf: Einstellung, Bewerbung, Leistung, Beförderung, Kündigung, Arbeitslosigkeit, Selbstständigkeit, Rente. */
import { addEvent, age, clamp, cooldown, dev, isOld, rel, remember, WEEKS, type Ctx } from '../core';
import type { Job, Org, OrgKind, Person, Reason, World } from '../types';
import { eligible, fitWeight, inEra, jobDef, JOBS, meanSkill, titleOf, type JobDef } from './jobs';
import { succeed } from './macro';
import { bossOf, burden, feel, flag, gainSkill, need, pull, steered, until } from './util';

export const RETIRE_AGE = 66;
const FIRE_BAD_PERF = 30; // Leistung, unter der eine Kündigung droht
const LAYOFF_RATE = { boom: 0.008, normal: 0.015, recession: 0.06 } as const; // betriebsbedingt, pro Jahr
const HIRE_RATE = { boom: 0.085, normal: 0.055, recession: 0.026 } as const; // Stellenfund Arbeitsloser, pro Woche
const PROMOTE_RATE = 0.11; // pro Jahr bei guter Leistung
const ALG_WEEKS = 52;

export const salaryFor = (c: Ctx, p: Person, d: JobDef, entry = false) =>
  Math.round(d.net * clamp(1 + c.rng.normal(0, 0.09) + (p.traits.intelligence - 50) * 0.002 * d.cog + (p.traits.ambition - 50) * 0.001, 0.72, 1.35) * (entry && d.level < 5 ? 0.86 : 1));

const ORG_KIND: Record<string, OrgKind[]> = { education: ['school'], science: ['university'], politics: ['party', 'government'], administration: ['government'], crime: ['gang'], rule: ['realm'], security: ['government'] };
/** passende bestehende Organisation der Welt, sonst null */
function orgFor(c: Ctx, d: JobDef): Org | null {
  const kinds = ORG_KIND[d.field] ?? ['company'];
  const list = Object.values(c.w.orgs).filter((o) => kinds.includes(o.kind) && o.prosperity > 0);
  if (!list.length || (kinds[0] === 'company' && !c.rng.chance(0.3))) return null;
  return c.rng.pick(list);
}

export interface GiveOpt { title?: string; salary?: number; level?: number; orgId?: string | null; entry?: boolean }
export function giveJob(c: Ctx, p: Person, d: JobDef, o: GiveOpt = {}): Job {
  leaveJobOrg(c, p);
  const org = o.orgId !== undefined ? null : orgFor(c, d);
  const orgId = o.orgId !== undefined ? o.orgId : (org?.id ?? null);
  if (org && !p.orgIds.includes(org.id)) p.orgIds.push(org.id);
  p.job = { title: o.title ?? titleOf(d, p, c.w), field: d.field, orgId, level: clamp(o.level ?? d.level, 0, 5), salary: o.salary ?? salaryFor(c, p, d, o.entry), performance: 50, satisfaction: 62, sinceWeek: c.w.week, hours: d.hours };
  p.occupation = d.field === 'rule' ? 'ruler' : d.field === 'crime' ? 'criminal' : d.own ? 'selfEmployed' : 'employed';
  p.flags[`life.held.${d.key}`] = c.w.week;
  if (d.own) p.flags['life.biz'] = 55;
  delete p.flags['life.jobless'];
  delete p.flags['life.alg'];
  delete p.flags['life.pension'];
  return p.job;
}
function leaveJobOrg(c: Ctx, p: Person, how: 'retire' | 'fall' = 'retire') {
  const id = p.job?.orgId;
  const o = id ? c.w.orgs[id] : undefined;
  if (!o) return;
  if (p.education.orgId !== o.id) p.orgIds = p.orgIds.filter((i) => i !== o.id);
  p.job!.orgId = null;
  if (o.leaderId === p.id) succeed(c, o, p, how);
}

export type LossReason = 'fired' | 'layoff' | 'insolvency' | 'automation' | 'quit' | 'retire' | 'prison' | 'fall';
const LOSS: Record<LossReason, string[]> = {
  fired: ['bekommt die Kündigung', 'wird vor die Tür gesetzt'],
  layoff: ['wird betriebsbedingt entlassen', 'verliert die Stelle bei einem Stellenabbau'],
  insolvency: ['steht nach der Insolvenz ohne Arbeit da', 'verliert mit der Pleite die Stelle'],
  automation: ['wird durch neue Technik ersetzt', 'verliert die Stelle an eine Software'],
  quit: ['kündigt', 'wirft das Handtuch'],
  retire: ['geht in Rente', 'verabschiedet sich in den Ruhestand'],
  prison: ['verliert durch die Haft die Stelle', 'ist die Arbeit nach dem Urteil los'],
  fall: ['verliert das Amt', 'muss den Posten räumen'],
};
/** Stelle endet; wird je nach Grund zu Arbeitslosigkeit oder Rente. */
export function loseJob(c: Ctx, p: Person, reason: LossReason, causeId?: number, silent = false, why?: Reason[]): void {
  const job = p.job;
  if (!job) return;
  const title = job.title;
  const salary = job.salary;
  leaveJobOrg(c, p, reason === 'fall' || reason === 'fired' ? 'fall' : 'retire');
  p.job = null;
  p.flags['life.lastSalary'] = Math.max(salary, flag(p, 'life.lastSalary') * 0.7);
  if (reason === 'retire') { p.occupation = 'retired'; p.flags['life.pension'] = Math.round(Math.max(1100, salary * 0.52)); }
  else if (reason === 'prison') p.occupation = 'prisoner';
  else { p.occupation = 'unemployed'; p.flags['life.jobless'] = c.w.week; if (reason !== 'quit') p.flags['life.alg'] = c.w.week + ALG_WEEKS; }
  if (reason === 'retire' || reason === 'quit') {
    if (!silent) addEvent(c.w, { kind: 'work', title: `${p.firstName} ${reason === 'quit' ? (isOld(c.w) ? 'verlässt die Stelle' : 'kündigt') : isOld(c.w) ? 'zieht sich aufs Altenteil zurück' : 'geht in Rente'}`, text: reason === 'quit' ? `${p.firstName} gibt die Stelle als ${title} auf. Was danach kommt, ist offen.` : isOld(c.w) ? `Nach vielen Jahren als ${title} legt ${p.firstName} die Arbeit nieder.` : c.rng.pick([`Nach vielen Jahren als ${title} beginnt für ${p.firstName} der Ruhestand.`, `Blumen, eine kurze Rede, dann ist Schluss: ${p.firstName} geht in Rente.`]), who: [p.id], importance: reason === 'quit' ? 45 : 55, valence: reason === 'quit' ? 0 : 20, causeId, why });
    return;
  }
  feel(p, { mood: -18, selfEsteem: -14, stress: 18, resentment: reason === 'fired' || reason === 'layoff' ? 8 : 0 });
  need(p, 'security', -25);
  remember(c.w, p, { text: `Die Stelle als ${title} verloren`, valence: -70, intensity: 70, about: [], tag: 'loss' });
  if (!silent) addEvent(c.w, { kind: 'work', title: `${p.firstName} ${c.rng.pick(LOSS[reason])}`, text: `Die Zeit als ${title} ist vorbei. ${reason === 'fired' ? 'Die Leistung habe nicht gestimmt, heißt es.' : 'Die Sorge um die Zukunft ist groß.'}`, who: [p.id], importance: 60, valence: -65, causeId, why });
}

const FIT_POW = 2;
/** Welche Stelle liegt realistisch in Reichweite? */
export function pickJob(c: Ctx, p: Person): JobDef | null {
  if (p.flags['mind.deposed'] !== undefined) return null; // Gestürzte bekommen keine gewöhnliche Stelle
  const exp = flag(p, 'life.workYears');
  const maxLevel = Math.max(2, Math.min(4, (p.education.level === 'master' || p.education.level === 'doctorate' ? 3 : 2) + Math.floor(exp / 8)));
  const old = isOld(c.w);
  const cand = JOBS.filter((d) => !d.special && !d.own && d.level <= maxLevel && inEra(c.w, d) && (old || eligible(p, d)));
  return c.rng.weighted(cand, (d) => {
    const over = d.edu === 'none' && p.education.level !== 'none' && p.education.level !== 'lower' ? 0.05 : 1; // Gelernte meiden Hilfsjobs
    const gap = p.traits.intelligence - (22 + d.cog * 62);
    const cog = Math.exp(-((gap / 28) ** 2)) * (gap > 28 && p.education.grade < 3 ? 0.15 : 1);
    return Math.pow(fitWeight(p, d), FIT_POW) * cog * over * (d.level >= 3 && exp < 3 && p.education.level !== 'master' ? 0.15 : 1);
  });
}
/** Erfolgsaussicht einer Bewerbung, 0..1 */
export function hireOdds(w: World, p: Person, d: JobDef): number {
  if (!eligible(p, d)) return 0.02;
  const a = age(w, p);
  let v = 0.35 + (meanSkill(p, d) - 45) / 180 + dev(p.traits.charisma) * 0.14 + dev(p.traits.conscientiousness) * 0.1 + (p.traits.intelligence - (22 + d.cog * 62)) / 190 + (p.reputation - 50) / 220;
  v += w.economy.phase === 'boom' ? 0.15 : w.economy.phase === 'recession' ? -0.18 : 0;
  if (a > 55) v -= (a - 55) * 0.025;
  if (d.level > 2 && d.level > (p.job?.level ?? 2) + 1) v -= 0.3;
  if (flag(p, 'life.record') === 1) v -= 0.18;
  return clamp(v, 0.02, 0.92);
}
export function apply(c: Ctx, p: Person, d: JobDef, why?: Reason[]): boolean {
  if (!c.rng.chance(hireOdds(c.w, p, d))) {
    feel(p, { mood: -4, selfEsteem: -3, stress: 3 });
    p.flags['life.rejections'] = flag(p, 'life.rejections') + 1;
    return false;
  }
  const was = p.occupation;
  const job = giveJob(c, p, d, { entry: !p.job });
  delete p.flags['life.rejections'];
  feel(p, { mood: 10, selfEsteem: 8, stress: -6 });
  addEvent(c.w, { kind: 'work', title: `${p.firstName} fängt als ${job.title} an`, text: was === 'unemployed' ? c.rng.pick([`Nach der Zeit ohne Arbeit bekommt ${p.firstName} endlich eine Zusage.`, `Die Suche hat ein Ende: ${p.firstName} hat wieder eine Stelle.`]) : c.rng.pick([`Ein neuer Anfang: neue Gesichter, neue Aufgaben.`, `${p.firstName} hat sich durchgesetzt und wechselt die Stelle.`]), who: [p.id], importance: 46, valence: 50, why });
  return true;
}
export function takeUnskilledJob(c: Ctx, p: Person): void {
  const d = c.rng.weighted(JOBS.filter((j) => j.edu === 'none' && j.level === 0 && !j.special && inEra(c.w, j)), (j) => fitWeight(p, j));
  if (!d) return;
  giveJob(c, p, d, { entry: true });
  addEvent(c.w, { kind: 'work', title: `${p.firstName} jobbt als ${p.job!.title}`, text: 'Kein Traumberuf, aber eigenes Geld.', who: [p.id], importance: 30, valence: 15 });
}

export function performanceTarget(p: Person): number {
  const d = jobDef(p)!;
  return clamp(50 + (p.traits.intelligence - 50) * 0.55 * d.cog + (p.traits.conscientiousness - 50) * 0.38 + (meanSkill(p, d) - 45) * 0.4 + (p.state.mood - 55) * 0.12 - Math.max(0, p.state.stress - 60) * 0.35 - p.state.addiction * 0.25 - burden(p) * 0.3 + (p.state.energy - 60) * 0.08);
}
function satisfactionTarget(c: Ctx, p: Person): number {
  const d = jobDef(p)!;
  const boss = bossOf(c.w, p);
  const r = boss ? rel(c.w, p.id, boss.id) : undefined;
  const o = p.job!.orgId ? c.w.orgs[p.job!.orgId] : undefined;
  return clamp(56 + (p.job!.salary / d.net - 1) * 30 + (d.prestige - 45) * 0.12 + (o ? (o.climate - 50) * 0.35 : 0) + (r ? r.affection * 0.2 - r.fear * 0.2 - r.grievance * 0.25 : 0) - Math.max(0, p.state.stress - 55) * 0.4 + (p.skills[d.skills[0]!] - 45) * 0.15);
}

function promote(c: Ctx, p: Person) {
  const job = p.job!;
  const d = jobDef(p)!;
  const next = JOBS.filter((j) => j.field === d.field && j.level === job.level + 1 && !j.special && !j.own && inEra(c.w, j) && (isOld(c.w) || eligible(p, j)));
  const n = next.length && job.level >= 2 && c.rng.chance(0.6) ? c.rng.pick(next) : null;
  job.salary = Math.round(Math.max(job.salary * 1.12, n ? n.net * 0.92 : 0));
  job.level++;
  if (n) { job.title = titleOf(n, p, c.w); job.hours = n.hours; p.flags[`life.held.${n.key}`] = c.w.week; }
  job.sinceWeek = c.w.week;
  p.flags['life.promoted'] = c.w.week;
  feel(p, { mood: 12, selfEsteem: 9, stress: 5 });
  need(p, 'esteem', 20);
  remember(c.w, p, { text: 'Befördert worden', valence: 65, intensity: 55, about: [], tag: 'success' });
  addEvent(c.w, { kind: 'work', title: `${p.firstName} wird befördert`, text: `${n ? `Ab jetzt ${job.title}: ` : ''}Mehr Verantwortung und ${job.salary > 5000 ? 'ein deutlich höheres Gehalt' : 'etwas mehr Geld'}. ${p.traits.conscientiousness > 60 ? 'Die Gründlichkeit ist nicht unbemerkt geblieben.' : p.traits.charisma > 60 ? 'Das gute Auftreten hat geholfen.' : 'Die Leistung hat überzeugt.'}`, who: [p.id], importance: 50, valence: 55 });
}

export function employedTick(c: Ctx, p: Person, a: number): void {
  const { w, rng } = c;
  const job = p.job!;
  const d = jobDef(p)!;
  if (w.week % 4 === p.seed % 4) {
    const boost = (until(w, p, 'life.effort') ? 9 : 0) - (until(w, p, 'life.slack') ? 12 : 0);
    job.performance = clamp(job.performance + (performanceTarget(p) + boost - job.performance) * 0.18 + rng.normal(0, 2));
    job.satisfaction = clamp(job.satisfaction + (satisfactionTarget(c, p) - job.satisfaction) * 0.15 + rng.normal(0, 1.5));
    for (const k of d.skills) gainSkill(p, k, 0.18);
    p.flags['life.workYears'] = flag(p, 'life.workYears') + 4 / WEEKS;
    p.flags[`life.exp.${d.field}`] = flag(p, `life.exp.${d.field}`) + 4 / WEEKS;
    pull(p, 'stress', 38 + (job.hours - 39) * 0.9 + Math.max(0, d.cog * 60 + 20 - p.traits.intelligence) * 0.25 + (50 - job.satisfaction) * 0.25 + dev(p.traits.neuroticism) * 8, 0.08);
    need(p, 'competence', (job.performance - 50) / 20);
    need(p, 'autonomy', (job.satisfaction - 50) / 30);
  }
  if (p.occupation === 'selfEmployed') return businessTick(c, p);
  if (p.occupation === 'ruler' || p.occupation === 'criminal') return;
  if (a >= RETIRE_AGE + (isOld(w) ? 6 : 0) && d.field !== 'politics' && d.field !== 'religion') { loseJob(c, p, 'retire'); return; }
  if (w.week % 13 !== p.seed % 13) return;
  const q = (x: number) => rng.chance(x / 4); // Jahresrate, vierteljährlich geprüft
  if (!d.special && w.week - job.sinceWeek > 30) {
    if (job.performance < FIRE_BAD_PERF && q(d.secure ? 0.06 : 0.35)) return loseJob(c, p, 'fired');
    if (!d.secure && !isOld(w) && q(LAYOFF_RATE[w.economy.phase] * (job.performance < 45 ? 1.6 : 0.8))) return loseJob(c, p, 'layoff');
  }
  if (job.performance > 45 && w.week - flag(p, 'life.raise') >= WEEKS) { p.flags['life.raise'] = w.week; job.salary = Math.round(job.salary * (1 + rng.range(0, 0.012) + (job.salary < d.net ? 0.015 : 0))); }
  if (!d.special && job.level < 5 && job.performance > 62 && w.week - job.sinceWeek > WEEKS && q(PROMOTE_RATE * (1 + dev(p.traits.ambition)) * (1 - job.level * 0.14) * (w.economy.phase === 'boom' ? 1.3 : 1))) promote(c, p);
  const boss = bossOf(w, p);
  const r = boss ? rel(w, p.id, boss.id) : undefined;
  if (boss && r && (r.affection < -20 || r.grievance > 45) && cooldown(w, p, 'life.bossFight', 40) && rng.chance(0.5)) {
    addEvent(w, { kind: 'conflict', title: `Streit zwischen ${p.firstName} und ${boss.firstName}`, text: rng.pick([`Bei der Arbeit kracht es. ${p.firstName} fühlt sich von ${boss.firstName} ungerecht behandelt.`, `${boss.firstName} kritisiert ${p.firstName} vor allen. Die Stimmung ist vergiftet.`]), who: [p.id, boss.id], importance: 34, valence: -40 });
    feel(p, { stress: 10, mood: -6, resentment: 6 });
  }
}
function businessTick(c: Ctx, p: Person) {
  const { w, rng } = c;
  if (w.week % 4 !== p.seed % 4) return;
  const d = jobDef(p)!;
  const job = p.job!;
  const eco = w.economy.phase === 'boom' ? 6 : w.economy.phase === 'recession' ? -9 : 0;
  const target = 50 + dev(p.skills.business) * 18 + dev(p.traits.conscientiousness) * 10 + (meanSkill(p, d) - 45) * 0.3 + eco;
  const biz = clamp(flag(p, 'life.biz') + (target - flag(p, 'life.biz')) * 0.05 + rng.normal(0, 5));
  p.flags['life.biz'] = biz;
  job.performance = clamp(job.performance * 0.8 + biz * 0.2);
  const base = d.net * (d.special ? 1 : 0.95);
  job.salary = Math.round(job.salary * 0.9 + base * clamp(0.15 + biz / 58, 0.2, 2) * 0.1);
  if (biz < 16 && d.level < 5 && rng.chance(0.12)) {
    const loss = Math.round(rng.range(4000, 30000));
    p.money -= loss;
    const ev = addEvent(w, { kind: 'money', title: `${p.firstName} muss aufgeben`, text: `Als ${job.title} reichen die Einnahmen nicht mehr. Zurück bleiben ${loss.toLocaleString('de-DE')} € Verlust.`, who: [p.id], importance: 62, valence: -70 });
    loseJob(c, p, 'insolvency', ev.id, true);
  } else if (biz > 78 && job.level < 5 && cooldown(w, p, 'life.bizGrow', 3 * WEEKS)) {
    job.level++; job.salary = Math.round(job.salary * 1.2);
    addEvent(w, { kind: 'work', title: `Das Geschäft von ${p.firstName} wächst`, text: `Die Auftragsbücher sind voll. ${p.firstName} kann sich vergrößern.`, who: [p.id], importance: 44, valence: 55 });
  }
  if (age(w, p) >= 68 && rng.chance(0.05)) loseJob(c, p, 'retire');
}

/** Arbeitslose suchen weiter; die Chance hängt an Konjunktur, Können, Alter und Zustand. */
export function unemployedTick(c: Ctx, p: Person, a: number): void {
  const { w, rng } = c;
  if (p.flags['mind.deposed'] !== undefined) return;
  if (a >= RETIRE_AGE - 2 && a >= 63) {
    p.occupation = 'retired';
    p.flags['life.pension'] = Math.round(Math.max(1050, flag(p, 'life.lastSalary') * 0.45));
    return;
  }
  const weeks = w.week - (p.flags['life.jobless'] ??= w.week);
  if (weeks > 26) feel(p, { selfEsteem: -0.25, mood: -0.2, loneliness: 0.15 });
  pull(p, 'stress', p.money < 2000 ? 58 : 44, 0.02);
  const drive = clamp(1 + dev(p.traits.conscientiousness) * 0.5 - p.state.addiction / 120 - (p.state.mood < 30 ? 0.4 : 0) + (weeks > 52 ? -0.35 : 0), 0.2, 1.6);
  const skill = clamp(0.8 + (p.traits.intelligence - 50) / 110 + (p.education.level === 'none' || p.education.level === 'primary' ? -0.35 : 0) + (a > 55 ? -0.4 : 0) + (flag(p, 'life.record') ? -0.25 : 0), 0.15, 1.5);
  if (steered(w, p) || weeks < 3 || !rng.chance(HIRE_RATE[w.economy.phase] * drive * skill)) return;
  const d = pickJob(c, p);
  if (!d) return;
  const job = giveJob(c, p, d, { entry: weeks > 40 });
  feel(p, { mood: 9, selfEsteem: 8, stress: -8 });
  addEvent(w, { kind: 'work', title: `${p.firstName} findet Arbeit als ${job.title}`, text: weeks > 52 ? 'Nach einer langen, zermürbenden Suche klappt es endlich.' : c.rng.pick(['Die Bewerbungen haben sich gelohnt.', 'Ein Vorstellungsgespräch, dann die Zusage.']), who: [p.id], importance: weeks > 40 ? 52 : 38, valence: 50 });
}
