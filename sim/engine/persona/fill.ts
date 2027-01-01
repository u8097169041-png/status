/** Fehlende Werte realistisch schätzen: Korrelationen, Alter, Beruf, Bildung und Zufall (aus dem Seed). */
import { clamp, Rng } from '../core';
import { SKILLS, TRAITS, VALUES, type EducationLevel, type Gender, type Occupation, type PersonDraft, type Skill, type Trait, type Value } from '../types';

/** Zusammenhänge zwischen Anlagen (gerundet nach Persönlichkeitsforschung). */
const CORR: [Trait, Trait, number][] = [
  ['intelligence', 'openness', 0.32], ['intelligence', 'conscientiousness', 0.08], ['honesty', 'agreeableness', 0.35], ['honesty', 'empathy', 0.3], ['agreeableness', 'empathy', 0.5],
  ['neuroticism', 'resilience', -0.55], ['neuroticism', 'courage', -0.3], ['neuroticism', 'extraversion', -0.25], ['neuroticism', 'agreeableness', -0.2], ['neuroticism', 'conscientiousness', -0.2],
  ['extraversion', 'charisma', 0.45], ['extraversion', 'courage', 0.25], ['extraversion', 'openness', 0.2], ['charisma', 'attractiveness', 0.3], ['impulsivity', 'conscientiousness', -0.4],
  ['ambition', 'conscientiousness', 0.3], ['ambition', 'extraversion', 0.2], ['ambition', 'honesty', -0.15], ['courage', 'resilience', 0.3], ['impulsivity', 'extraversion', 0.15],
];
const SD = 13; // Streuung geschätzter Werte
const MAX_PULL = 24;
const EDU_ORDER: EducationLevel[] = ['none', 'primary', 'lower', 'middle', 'upper', 'vocational', 'bachelor', 'master', 'doctorate'];

export function fillTraits(known: Partial<Record<Trait, number>>, rng: Rng, lean: Partial<Record<Trait, number>> = {}): Record<Trait, number> {
  const out: Partial<Record<Trait, number>> = { ...known };
  for (const t of TRAITS) {
    if (out[t] !== undefined) continue;
    let pull = 0;
    for (const [a, b, r] of CORR) {
      const other = a === t ? b : b === t ? a : null;
      if (other && out[other] !== undefined) pull += r * (out[other]! - 50) * (known[other] !== undefined ? 0.9 : 0.6);
    }
    out[t] = Math.round(clamp(50 + Math.max(-MAX_PULL, Math.min(MAX_PULL, pull)) + (lean[t] ?? 0) + rng.normal(0, SD), 5, 95));
  }
  return out as Record<Trait, number>;
}

export function fillValues(t: Record<Trait, number>, age: number, known: Partial<Record<Value, number>>, rng: Rng): Record<Value, number> {
  const d = (k: Trait) => t[k] - 50;
  const old = Math.max(-20, Math.min(30, age - 40)) * 0.35;
  const est: Record<Value, number> = {
    power: 42 + d('ambition') * 0.4 - d('honesty') * 0.35 - d('empathy') * 0.1, achievement: 52 + d('ambition') * 0.5 + d('conscientiousness') * 0.2,
    benevolence: 60 + d('empathy') * 0.5 + d('agreeableness') * 0.2, fairness: 58 + d('honesty') * 0.45 + d('empathy') * 0.2, tradition: 45 - d('openness') * 0.4 + old,
    freedom: 55 + d('openness') * 0.3 + d('courage') * 0.2 - old * 0.4, pleasure: 50 + d('impulsivity') * 0.3 - d('conscientiousness') * 0.25 - old * 0.5,
    safety: 52 + d('neuroticism') * 0.35 - d('courage') * 0.25 + old,
  };
  return Object.fromEntries(VALUES.map((v) => [v, Math.round(clamp(known[v] ?? est[v] + rng.normal(0, 8), 3, 97))])) as Record<Value, number>;
}

export function fillSkills(t: Record<Trait, number>, age: number, edu: EducationLevel, known: Partial<Record<Skill, number>>, rng: Rng): Record<Skill, number> {
  const grown = Math.min(1, Math.max(0.08, age / 28));
  const exp = Math.min(12, Math.max(0, age - 25) * 0.4);
  const d = (k: Trait) => t[k] - 50;
  const est: Record<Skill, number> = {
    academic: (46 + d('intelligence') * 0.6 + d('conscientiousness') * 0.25 + (EDU_ORDER.indexOf(edu) - 4) * 3) * (0.35 + 0.65 * grown),
    social: (48 + d('extraversion') * 0.3 + d('empathy') * 0.3 + d('charisma') * 0.25 + exp * 0.5) * (0.45 + 0.55 * grown),
    practical: (46 + d('conscientiousness') * 0.2 + exp) * grown, creative: (40 + d('openness') * 0.6) * (0.5 + 0.5 * grown),
    leadership: (36 + d('charisma') * 0.35 + d('ambition') * 0.25 + d('extraversion') * 0.15 + exp) * grown,
    business: (32 + d('intelligence') * 0.3 + d('ambition') * 0.25 + exp) * grown * grown,
    streetwise: (42 - d('agreeableness') * 0.15 + d('courage') * 0.2 + exp * 0.6) * (0.3 + 0.7 * grown),
  };
  return Object.fromEntries(SKILLS.map((k) => {
    let v = known[k] ?? est[k] + rng.normal(0, 7);
    // Kinder können noch nicht alles
    if (age < 18 && k !== 'creative') v = Math.min(v, 20 + age * (k === 'academic' || k === 'social' ? 4.5 : 2.2));
    return [k, Math.round(clamp(v, 1, 97))];
  })) as Record<Skill, number>;
}

export function guessEducation(t: Record<Trait, number>, age: number, need: EducationLevel | undefined, rng: Rng): EducationLevel {
  if (age < 11) return 'none';
  if (age < 16) return 'primary';
  const score = t.intelligence * 0.65 + t.conscientiousness * 0.35 + rng.normal(0, 10);
  let level: EducationLevel = score < 34 ? 'lower' : score < 46 ? 'middle' : score < 58 ? 'vocational' : score < 66 ? 'bachelor' : score < 76 ? 'master' : 'doctorate';
  if (age < 19) level = 'middle';
  else if (age < 22) level = score < 40 ? 'lower' : score < 55 ? 'middle' : 'upper';
  else if (age < 25 && (level === 'master' || level === 'doctorate')) level = 'bachelor';
  else if (age < 30 && level === 'doctorate') level = 'master';
  return need && EDU_ORDER.indexOf(need) > EDU_ORDER.indexOf(level) ? need : level;
}

export function occupationFor(age: number, wanted: Occupation | null, rng: Rng): Occupation {
  if (age < 6) return 'infant';
  if (age < 16) return wanted === 'criminal' || wanted === 'ruler' ? wanted : 'pupil';
  if (wanted && !(wanted === 'pupil' && age > 22)) return wanted === 'pupil' && age > 20 ? 'student' : wanted;
  if (age < 19) return 'pupil';
  if (age >= 67) return 'retired';
  if (age < 25 && rng.chance(0.45)) return rng.chance(0.5) ? 'student' : 'apprentice';
  return rng.chance(0.06) ? 'unemployed' : 'employed';
}

export function guessMoney(age: number, occ: Occupation, base: number | undefined, rng: Rng): number {
  if (age < 18) return Math.round(Math.max(0, age - 6) * rng.range(5, 40));
  const saved = base ?? (occ === 'unemployed' || occ === 'prisoner' ? 500 : occ === 'student' || occ === 'apprentice' ? 1500 : 4000 + Math.max(0, age - 22) * 900);
  return Math.round((saved * Math.exp(rng.normal(0, 0.5))) / 10) * 10;
}

/** Durchschnittsperson mit korrelierten Anlagen. Vorgaben in `hints` bleiben unverändert. */
export function baseDraft(rng: Rng, name: string, gender: Gender, age: number, hints: Partial<PersonDraft>): PersonDraft {
  const traits = fillTraits(hints.traits ?? {}, rng);
  const occupation = hints.occupation ?? occupationFor(age, null, rng);
  const educationLevel = hints.educationLevel ?? guessEducation(traits, age, undefined, rng);
  const o = rng.next();
  return {
    key: hints.key ?? 'a', name, gender, age, bio: hints.bio ?? '', traits,
    values: hints.values ?? fillValues(traits, age, {}, rng), skills: hints.skills ?? fillSkills(traits, age, educationLevel, {}, rng), state: hints.state ?? {},
    basePower: hints.basePower ?? Math.round(clamp((age < 18 ? 10 : 24) + (traits.charisma - 50) * 0.2 + rng.normal(0, 5), 2, 60)),
    reputation: hints.reputation ?? Math.round(clamp(50 + (traits.charisma - 50) * 0.3 + rng.normal(0, 6), 5, 95)),
    money: hints.money ?? guessMoney(age, occupation, undefined, rng), occupation, jobTitle: hints.jobTitle ?? null, jobLevel: hints.jobLevel ?? null, educationLevel,
    orientation: hints.orientation ?? (o < 0.9 ? 'hetero' : o < 0.94 ? 'homo' : o < 0.99 ? 'bi' : 'ace'),
    goals: hints.goals ?? [], conditions: hints.conditions ?? [], evidence: hints.evidence ?? [], pinned: hints.pinned ?? [],
  };
}
