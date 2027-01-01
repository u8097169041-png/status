/** Familie: Schwangerschaft, Geburt mit vererbten Anlagen, Auszug, Haft. */
import { addEvent, age, clamp, dev, ensureRel, rel, remember, WEEKS, type Ctx } from '../core';
import { initMind } from '../mind/index';
import { addPersonFromDraft } from '../setup';
import { setRelation } from '../social/index';
import { SKILLS, TRAITS, VALUES, type Gender, type Person, type PersonDraft, type Skill, type Trait, type Value } from '../types';
import { firstNameFor } from './names';
import { childrenOf, feel, gw, household, need, parentsOf, roomForNewcomer, steered, until } from './util';
import { loseJob } from './work';

const HERITABILITY = 0.5;
const PREGNANCY_WEEKS = 39;
/** Kinderwunsch je Jahr in einer Partnerschaft, nach Zahl der Kinder */
const BIRTH_RATE = [0.17, 0.14, 0.045, 0.012];

function inheritedValue(c: Ctx, a: number, b: number, sd: number) {
  const mid = (a + b) / 2;
  return clamp(Math.round(50 + (mid - 50) * HERITABILITY * 1.4 + c.rng.normal(0, sd)), 2, 98);
}

export function startPregnancy(c: Ctx, mother: Person, other: Person | null, silent = false): boolean {
  if (mother.pregnancy || !mother.alive || age(c.w, mother) < 18 || age(c.w, mother) > 48) return false;
  mother.pregnancy = { dueWeek: c.w.week + PREGNANCY_WEEKS, otherParentId: other?.id ?? null };
  delete mother.flags['life.wantsChild'];
  if (silent) return true;
  addEvent(c.w, { kind: 'family', title: `${mother.firstName} erwartet ein Kind`, text: other ? `${mother.firstName} und ${other.firstName} erfahren, dass sie Eltern werden. ${c.rng.pick(['Freude und Herzklopfen liegen dicht beieinander.', 'Plötzlich dreht sich alles um Wickeltisch und Geld.', 'Lange haben sie darüber gesprochen, nun ist es so weit.'])}` : `${mother.firstName} wird allein ein Kind bekommen.`, who: other ? [mother.id, other.id] : [mother.id], importance: 66, valence: 45 });
  feel(mother, { mood: 6, stress: 7 });
  if (other) feel(other, { mood: 7, stress: 5 });
  return true;
}

export function birth(c: Ctx, mother: Person): Person | null {
  const { w, rng } = c;
  const preg = mother.pregnancy!;
  mother.pregnancy = null;
  if (!roomForNewcomer(c)) {
    addEvent(w, { kind: 'birth', title: `${mother.firstName} bekommt ein Kind`, text: 'Die Familie wächst und zieht sich ein Stück aus dem Geschehen zurück.', who: [mother.id], importance: 60, valence: 50 });
    return null;
  }
  const dad = preg.otherParentId ? w.people[preg.otherParentId] : undefined;
  const partner = mother.partnerId ? w.people[mother.partnerId] : undefined;
  const second = dad ?? (partner?.alive ? partner : undefined);
  const a = mother.traits;
  const b = dad?.traits;
  const traits = Object.fromEntries(TRAITS.map((k) => [k, inheritedValue(c, a[k], b?.[k] ?? rng.normal(50, 14), 11.5)])) as Record<Trait, number>;
  const values = Object.fromEntries(VALUES.map((k) => [k, clamp(Math.round(50 + ((mother.values[k] + (second?.values[k] ?? 50)) / 2 - 50) * 0.4 + rng.normal(0, 10)))])) as Record<Value, number>;
  const skills = Object.fromEntries(SKILLS.map((k) => [k, 0])) as Record<Skill, number>;
  const gender: Gender = rng.chance(0.005) ? 'diverse' : rng.chance(0.513) ? 'male' : 'female';
  const first = firstNameFor(c, gender);
  const surnameFrom = (second && mother.name.includes(' ') && second.name.includes(' ') && rng.chance(0.6) ? second : mother).name.split(/\s+/);
  const name = surnameFrom.length > 1 ? `${first} ${surnameFrom[surnameFrom.length - 1]}` : first;
  const parents = second ? [mother, second] : [mother];
  const draft: PersonDraft = {
    key: `baby${c.w.nextId}`, name, gender, age: 0, bio: `Kind von ${parents.map((p) => p.firstName).join(' und ')}`, traits, values, skills,
    state: { health: clamp(90 + rng.normal(0, 5)), stress: 20, mood: 65, addiction: 0, entitlement: 10, resentment: 0, loneliness: 15, fitness: 60 },
    basePower: 3, reputation: 50, money: 0, occupation: 'infant', jobTitle: null, jobLevel: null, educationLevel: 'none',
    orientation: rng.chance(0.03) ? 'homo' : rng.chance(0.04) ? 'bi' : rng.chance(0.01) ? 'ace' : 'hetero',
    goals: [], conditions: [], evidence: [], pinned: ['health'],
  };
  const child = addPersonFromDraft(w, draft, 'born');
  child.birthWeek = w.week;
  child.name = name; child.firstName = first;
  for (const p of parents) {
    ensureRel(w, child.id, p.id, 'parent', { affection: 80, trust: 85, familiarity: 60 });
    setRelation(w, child.id, p.id, 'parent', { affection: 80, trust: 85 });
    if (!child.parentIds.includes(p.id)) child.parentIds.push(p.id);
    if (!p.childIds.includes(child.id)) p.childIds.push(child.id);
    const down = rel(w, p.id, child.id);
    if (down) { down.affection = Math.max(down.affection, 75 + dev(p.traits.empathy) * 15); down.familiarity = Math.max(down.familiarity, 60); }
    for (const o of p.orgIds) if (w.orgs[o]?.kind === 'realm' && !child.orgIds.includes(o)) child.orgIds.push(o);
    feel(p, { mood: 16, stress: 8, energy: -15, loneliness: -12 });
    need(p, 'meaning', 30);
    remember(w, p, { text: `${first} wurde geboren`, valence: 85, intensity: 85, about: [child.id], tag: 'love' });
  }
  for (const s of childrenOf(w, mother)) {
    if (s.id === child.id) continue;
    ensureRel(w, child.id, s.id, 'sibling', { affection: 50, trust: 50, familiarity: 50 });
    setRelation(w, child.id, s.id, 'sibling', { affection: 45, trust: 55 });
  }
  initMind(c, child);
  addEvent(w, { kind: 'birth', title: `${first} kommt zur Welt`, text: `${parents.map((p) => p.firstName).join(' und ')} ${parents.length > 1 ? 'halten' : 'hält'} ${gw(child, 'eine Tochter', 'einen Sohn', 'ein Kind')} im Arm. ${rng.pick(['Die ersten Nächte sind kurz.', 'Alles andere wird für einen Moment unwichtig.', 'Ein neues Leben beginnt.'])}`, who: [child.id, ...parents.map((p) => p.id)], importance: 82, valence: 85 });
  return child;
}

function conceive(c: Ctx, p: Person, a: number) {
  const { w, rng } = c;
  if (a < 20 || a > 45 || p.gender !== 'female' || p.pregnancy || p.occupation === 'prisoner' || w.week % 4 !== p.seed % 4) return;
  const q = p.partnerId ? w.people[p.partnerId] : undefined;
  if (!q?.alive || steered(w, p) || steered(w, q) || age(w, q) < 18 || q.occupation === 'prisoner' || !roomForNewcomer(c)) return;
  const r = rel(w, p.id, q.id);
  if (!r || r.affection < 35) return;
  const kids = childrenOf(w, p);
  if (kids.some((k) => age(w, k) < 1.3)) return;
  const together = (w.week - r.sinceWeek) / WEEKS;
  let rate = BIRTH_RATE[Math.min(3, kids.length)]!;
  rate *= a < 23 ? 0.2 : a < 27 ? 0.6 : a < 36 ? 1.15 : a < 40 ? 0.6 : 0.15;
  rate *= together < 1 ? 0.25 : together < 2 ? 0.7 : 1;
  rate *= r.kind === 'spouse' ? 1.35 : 0.8;
  if (p.education.track || q.education.track) rate *= 0.3;
  if (p.money + q.money < 0) rate *= 0.6;
  if (p.occupation === 'unemployed' && q.occupation === 'unemployed') rate *= 0.7;
  rate *= 1 + dev(p.values.tradition) * 0.3 + dev(p.values.benevolence) * 0.2;
  if (until(w, p, 'life.wantsChild') || until(w, q, 'life.wantsChild')) rate *= 3;
  if (p.flags['life.noChild'] || q.flags['life.noChild']) rate *= 0.15;
  if (q.gender !== 'male') rate *= 0.3;
  if (rng.chance(1 - Math.pow(1 - Math.min(0.9, rate), 4 / WEEKS))) startPregnancy(c, p, q.gender === 'male' ? q : null);
}

function moveOut(c: Ctx, p: Person, a: number) {
  const { w, rng } = c;
  if (p.flags['life.ownHome'] || a < 18 || w.week % 13 !== p.seed % 13 || p.occupation === 'pupil' || p.occupation === 'prisoner' || (steered(w, p) && a < 27)) return;
  const earning = p.occupation === 'employed' || p.occupation === 'selfEmployed' || p.occupation === 'student' || p.occupation === 'apprentice';
  const yearly = (earning ? 0.12 : 0.04) + Math.max(0, a - 20) * 0.08 + (household(w, p) ? 0.3 : 0) + dev(p.values.freedom) * 0.1;
  if (a < 30 && parentsOf(w, p).length && !rng.chance(clamp(yearly, 0.02, 0.9) / 4)) return;
  p.flags['life.ownHome'] = 1;
  if (!parentsOf(w, p).length || a > 30) return;
  addEvent(w, { kind: 'life', title: `${p.firstName} zieht von zu Hause aus`, text: rng.pick(['Die erste eigene Wohnung: wenige Möbel, viel Freiheit.', 'Kartons schleppen, Schlüssel drehen, endlich die eigenen vier Wände.']), who: [p.id], importance: 40, valence: 30 });
  feel(p, { mood: 6, loneliness: 6 });
}

export function prisonTick(c: Ctx, p: Person): boolean {
  const { w, rng } = c;
  if (p.prisonUntil === null) {
    if (p.occupation === 'prisoner') p.prisonUntil = w.week + rng.int(26, 150);
    else return false;
  }
  if (w.week < p.prisonUntil) {
    if (p.occupation !== 'prisoner') {
      if (p.job) loseJob(c, p, 'prison', undefined, true);
      p.occupation = 'prisoner';
      p.education.track = null;
    }
    p.flags['life.record'] = 1;
    p.state.stress = clamp(p.state.stress + (58 - p.state.stress) * 0.02);
    p.state.loneliness = clamp(p.state.loneliness + (70 - p.state.loneliness) * 0.02);
    return true;
  }
  p.prisonUntil = null;
  p.occupation = 'unemployed';
  p.flags['life.jobless'] = w.week;
  p.flags['life.ownHome'] = 1;
  addEvent(w, { kind: 'life', title: `${p.firstName} wird aus der Haft entlassen`, text: rng.pick(['Draußen hat sich manches verändert. Der Neuanfang wird mühsam.', 'Das Tor schließt sich hinter dem Rücken. Jetzt beginnt der schwierige Teil.']), who: [p.id], importance: 62, valence: 35 });
  feel(p, { mood: 10, stress: 6 });
  return false;
}

export function familyTick(c: Ctx, p: Person, a: number): void {
  if (p.pregnancy && c.w.week >= p.pregnancy.dueWeek) birth(c, p);
  conceive(c, p, a);
  moveOut(c, p, a);
  if (a < 18 && !parentsOf(c.w, p).length && p.parentIds.length && c.w.week % 52 === p.seed % 52) p.flags['life.orphan'] = 1;
}
