/** Bedürfnisse, Gefühle, Erinnerungen, Grübeln, Hilflosigkeit und langsame Persönlichkeitsdrift. */
import { hungerTick } from './hunger';
import { clamp, type Ctx, dev, shift } from '../core';
import { NEEDS, type Need, type Person, type State, type Trait, type Value, type World } from '../types';
import type { View } from './view';

/** Anteil, um den sich ein Bedürfnis je Woche seinem Gleichgewicht nähert (Strohfeuer verfliegen schnell). */
const NEED_RATE: Record<Need, number> = { security: 0.12, belonging: 0.14, esteem: 0.12, autonomy: 0.14, competence: 0.11, pleasure: 0.2, meaning: 0.09 };
const NEED_MIN = 4;
const NEED_MAX = 97;
/** Wochenfaktoren des Verblassens */
const FADE_NORMAL = 0.978;
const FADE_HEAVY = 0.988;
const HEAVY = 62;
/** Prägendes verblasst nie ganz. */
const LASTING = new Set(['abuse', 'loss', 'betrayal', 'love', 'birth', 'trauma', 'power']);
const LASTING_FLOOR = 9;
/** Bedürfnisniveau, bei dem sich ein Leben durchschnittlich anfühlt. */
const CONTENT_MID = 63;
const MOOD_MID = 60;
const STRESS_MID = 39;
/** Von alltäglichen Hochs und Erleichterungen bleibt nur ein Teil (hedonische Anpassung); Rückschläge wirken voll. */
const KEPT = 0.25;
/** Größere Sprünge sind Einschnitte, keine Alltagsfreuden. */
const EVERYDAY = 14;
const DRIFT_EVERY = 4;
const DRIFT_STEP = DRIFT_EVERY / 52;

const buffer = (p: Person) => (p.expenses > 0 ? p.money / p.expenses : p.money / 1200);

/** Gleichgewichtswert jedes Bedürfnisses aus der aktuellen Lebenslage. */
export function needTargets(w: World, p: Person, v: View): Record<Need, number> {
  const t = p.traits;
  const s = p.state;
  const child = v.age < 18;
  const locked = p.prisonUntil !== null;
  const months = buffer(p);
  const cushion = child ? 8 : months <= 0 ? -20 : Math.min(18, Math.log2(1 + months) * 4.5) - 8;
  const out = !child && p.occupation === 'unemployed';
  const tightBudget = !child && p.expenses > 0 && p.income > 0 && p.income < p.expenses ? 8 : 0;
  const fear = v.foe ? v.foe.rel.fear : 0;
  let ill = 0;
  for (const k of p.conditions) ill = Math.max(ill, k.severity);
  const social = 0.7 + t.extraversion / 170; // Extravertierte brauchen mehr Gesellschaft
  const studying = p.education.track !== null;
  const perf = studying ? 82 - p.education.grade * 10 : p.job ? p.job.performance : 42;
  const hours = p.job?.hours ?? (studying ? 34 : 12);
  const kids = p.childIds.length > 0;
  const progress = p.goals.reduce((a, g) => (g.status === 'active' ? Math.max(a, g.progress) : a), 0);
  return {
    security: 52 + cushion - tightBudget - (out ? 13 : 0) - fear * 0.35 - v.load * 0.12 - ill * 0.18 - dev(t.neuroticism) * 8 - (w.economy.phase === 'recession' ? 4 : 0) - (locked ? 22 : 0) + p.power * 0.05,
    belonging: 14 + (v.closeness * 0.6) / social + (p.partnerId ? 7 : 0) - v.load * 0.08 - (locked ? 15 : 0),
    esteem: 23 + (v.regard - 50) * 0.5 + p.reputation * 0.2 + s.selfEsteem * 0.25 + p.power * 0.1 - s.entitlement * 0.2 - v.load * 0.16,
    autonomy: 60 + p.power * 0.14 - v.load * 0.52 - (locked ? 42 : 0) - dev(p.values.freedom) * 8 - Math.max(0, hours - 42) * 0.5 - (child && v.age > 12 ? 7 : 0) - s.addiction * 0.12,
    competence: 27 + perf * 0.34 + (s.selfEsteem - 50) * 0.2 - dev(t.ambition) * 7 + (out ? -9 : 0),
    pleasure: 47 + (s.energy - 50) * 0.2 - Math.max(0, hours - 38) * 0.4 - (s.stress - 40) * 0.22 - dev(t.impulsivity) * 6 - ill * 0.1 - (locked ? 18 : 0) + (child ? 7 : 0),
    meaning: 35 + (kids ? 9 : 0) + (p.partnerId ? 4 : 0) + progress * 0.1 + dev(p.values.benevolence) * 5 + dev(p.values.tradition) * 3 + (p.job ? (p.job.satisfaction - 50) * 0.14 : 0) - (out ? 7 : 0) - v.load * 0.08,
  };
}
export function needsTick(w: World, p: Person, v: View): void {
  const t = needTargets(w, p, v);
  for (const n of NEEDS) p.needs[n] = clamp(p.needs[n] + (clamp(t[n], NEED_MIN, NEED_MAX) - p.needs[n]) * NEED_RATE[n], NEED_MIN, NEED_MAX);
}

/** Erinnerungen verblassen; liefert die Gefühlswirkung des noch Frischen. */
function memoryTick(p: Person): { affect: number; brood: number } {
  let affect = 0;
  let brood = 0;
  let write = 0;
  const heal = (p.traits.resilience - 50) * 0.00006;
  for (const m of p.memories) {
    const fade = (m.intensity > HEAVY ? FADE_HEAVY : FADE_NORMAL) - (m.valence < 0 ? heal : 0);
    const floor = LASTING.has(m.tag) ? LASTING_FLOOR : 0;
    if (m.intensity > floor) m.intensity = Math.max(floor, m.intensity * fade);
    if (m.intensity < 3) continue;
    p.memories[write++] = m;
    const k = (m.valence / 100) * (m.intensity / 100) ** 2;
    affect += k;
    if (k < 0) brood -= k;
  }
  p.memories.length = write;
  return { affect: affect < 0 ? -30 * (1 - Math.exp(affect)) : 16 * (1 - Math.exp(-affect)), brood };
}

/** Persönliches Grundniveau, zu dem die Stimmung zurückkehrt. */
export const moodBase = (p: Person) => MOOD_MID - dev(p.traits.neuroticism) * 13 + dev(p.traits.extraversion) * 5 + dev(p.traits.resilience) * 4;

const approach = (p: Person, k: State, target: number, rate: number) => { p.state[k] = clamp(p.state[k] + (clamp(target, 3, 97) - p.state[k]) * rate); };

/** Seit dem letzten Mal Hinzugekommenes abschwächen: Freude verfliegt, Kummer bleibt. */
function adapt(p: Person, key: State, good: 1 | -1): void {
  const last = p.flags[`mind.last.${key}`];
  if (last === undefined) return;
  const d = (p.state[key] - last) * good;
  if (d > 0) p.state[key] = last + good * (d * KEPT + Math.max(0, d - EVERYDAY) * (1 - KEPT));
}
const ADAPTING: [State, 1 | -1][] = [['mood', 1], ['stress', -1], ['selfEsteem', 1], ['loneliness', -1]];

export function feelingsTick(c: Ctx, p: Person, v: View): void {
  const { rng } = c;
  const s = p.state;
  const t = p.traits;
  const n = p.needs;
  for (const [k, good] of ADAPTING) adapt(p, k, good);
  const mem = memoryTick(p);
  const lack = NEEDS.reduce((a, k) => a + Math.max(0, 55 - n[k]), 0) / NEEDS.length;
  const content = (n.security + n.belonging + n.esteem + n.autonomy + n.competence + n.pleasure * 1.4 + n.meaning) / 7.4 - CONTENT_MID;
  const gloom = p.conditions.reduce((a, k) => a + (k.key === 'depression' || k.key === 'burnout' || k.key === 'anxiety' ? k.severity : 0), 0);

  // Grübeln: frische Verletzungen × Labilität; wird von Bewegung, Reflexion und Zeit gelöst
  const brood = clamp(mem.brood * 75 * (0.45 + t.neuroticism / 90) + Math.max(0, s.stress - 62) * 0.5);
  const rum = p.flags['mind.rumination'] ?? 0;
  p.flags['mind.rumination'] = rum + (brood - rum) * 0.14;

  const hours = p.job?.hours ?? 0;
  const debtWorry = p.money < 0 && v.age >= 18 ? Math.min(12, 4 + Math.log10(1 - p.money) * 1.6) : 0;
  const child = v.age < 18;
  // Was auch bei vollen Bedürfnissen drückt: Arbeitslosigkeit, Schulden, Krankheit, Einsamkeit
  const out = !child && p.occupation === 'unemployed' ? 1 : 0;
  let ill = 0;
  for (const k of p.conditions) ill = Math.max(ill, k.severity);
  const burden = out * 9 + debtWorry * 0.6 + ill * 0.14 + Math.max(0, s.loneliness - 40) * 0.25 + Math.max(0, 60 - s.health) * 0.2 + (p.flags['mind.helpless'] ?? 0) * 0.12 + Math.min(14, (p.flags['life.grief'] ?? 0) * 0.14) + (child && p.flags['life.bullied'] ? 8 : 0);
  const school = p.education.track ? Math.max(0, p.education.grade - 3.4) * 5 : 0;
  approach(p, 'stress', STRESS_MID + dev(t.neuroticism) * 16 - dev(t.resilience) * 11 + burden + lack * 0.85 + v.load * 0.2 + rum * 0.16 + Math.max(0, hours - 40) * 0.8 + debtWorry + school + gloom * 0.1 + s.addiction * 0.06, 0.22);
  approach(p, 'mood', moodBase(p) + content * 0.7 + mem.affect - burden - Math.max(0, s.stress - 45) * 0.3 - gloom * 0.2 - rum * 0.08, 0.28);
  s.mood = clamp(s.mood + rng.normal(0, 3 + t.neuroticism * 0.05));
  approach(p, 'energy', 74 - s.stress * 0.27 + (s.health - 70) * 0.25 + (s.fitness - 50) * 0.12 - Math.max(0, hours - 36) * 0.5 - Math.max(0, v.age - 55) * 0.3 - gloom * 0.15, 0.3);
  s.energy = clamp(s.energy + rng.normal(0, 3));
  const helpless = p.flags['mind.helpless'] ?? 0;
  approach(p, 'selfEsteem', 52 - dev(t.neuroticism) * 17 + dev(t.extraversion) * 6 + (n.esteem - 55) * 0.35 + (n.competence - 58) * 0.22 + s.entitlement * 0.1 - v.load * 0.12 - helpless * 0.1, 0.07);
  approach(p, 'loneliness', 90 - v.closeness * 0.62 - (p.partnerId ? 10 : 0) + dev(t.extraversion) * 7 + dev(t.neuroticism) * 5, 0.12);
  // Groll staut sich unter Druck auf; Stolz und Gerechtigkeitssinn nähren ihn, Verträglichkeit mildert ihn
  approach(p, 'resentment', 3 + v.load * (0.75 + dev(p.values.fairness) * 0.15 - dev(t.agreeableness) * 0.2) + mem.brood * 9 + Math.max(0, 40 - n.autonomy) * 0.3, v.load > s.resentment ? 0.05 : 0.018);
  // Erlernte Hilflosigkeit: lange Druck ohne Ausweg und ohne Rückhalt
  const trap = clamp(v.load - v.support * 0.5 - v.closeness * 0.16 - dev(t.resilience) * 12 - dev(t.courage) * 8 - 12);
  p.flags['mind.helpless'] = clamp(helpless + (trap - helpless) * (trap > helpless ? 0.016 : 0.03));
  for (const [k] of ADAPTING) p.flags[`mind.last.${k}`] = s[k];
  if (s.addiction > 4 && !(p.flags['mind.lastDrink'] !== undefined && c.w.week - p.flags['mind.lastDrink']! < 4)) s.addiction -= 0.06;
}

const drift = (p: Person, k: Trait, perYear: number) => { p.traits[k] = clamp(p.traits[k] + perYear * DRIFT_STEP, 2, 98); };
const driftV = (p: Person, k: Value, perYear: number) => { p.values[k] = clamp(p.values[k] + perYear * DRIFT_STEP, 2, 98); };

/** Langsame Prägung durch Alter, Macht, Unterdrückung und Erlebtes. */
export function driftTick(c: Ctx, p: Person, v: View): void {
  const { w } = c;
  if ((w.week + p.seed) % DRIFT_EVERY !== 0) return;
  hungerTick(p, v.age);
  for (const k of Object.keys(p.habits)) { p.habits[k]! *= 0.975; if (p.habits[k]! < 0.5) delete p.habits[k]; }
  const s = p.state;
  const used = v.age >= 18;
  if (v.age >= 16 && v.age < 42) { drift(p, 'conscientiousness', 0.35); drift(p, 'neuroticism', -0.25); drift(p, 'impulsivity', -0.45); }
  else if (v.age >= 60) { drift(p, 'openness', -0.2); driftV(p, 'tradition', 0.3); }
  if (used && p.power > 55) {
    const k = (p.power - 50) / 50;
    if (s.entitlement > 40) { const e = (s.entitlement / 100) * k; drift(p, 'empathy', -0.9 * e); drift(p, 'honesty', -0.7 * e); }
    driftV(p, 'power', 0.7 * k * (1.3 - v.conscience));
  }
  if (v.load > 30) {
    const k = v.load / 100;
    driftV(p, 'freedom', k); driftV(p, 'fairness', 0.7 * k); driftV(p, 'safety', 0.6 * k);
    drift(p, 'neuroticism', 0.8 * k * (1.4 - p.traits.resilience / 100));
    drift(p, 'courage', s.resentment > 55 && v.support > 15 ? 0.9 * k : (p.flags['mind.helpless'] ?? 0) > 45 ? -0.8 * k : 0);
  }
  if (v.closeness > 65) { drift(p, 'agreeableness', 0.2); driftV(p, 'benevolence', 0.25); }
  if (used && buffer(p) < 1) driftV(p, 'safety', 0.5);
  // Traumatische Einschnitte prägen stärker, aber nur einmal; Widerstandskraft kann daran auch wachsen
  for (const m of p.memories) {
    if (m.valence > -55 || m.intensity < 76 || w.week - m.week >= DRIFT_EVERY) continue;
    const k = (m.intensity / 100) * (-m.valence / 100);
    p.traits.neuroticism = clamp(p.traits.neuroticism + 2.4 * k * (1.3 - p.traits.resilience / 100), 2, 98);
    p.traits.resilience = clamp(p.traits.resilience + (p.traits.resilience > 55 ? 1.2 : -1.2) * k, 2, 98);
    if (m.tag === 'abuse' || m.tag === 'betrayal' || m.tag === 'humiliation') p.traits.agreeableness = clamp(p.traits.agreeableness - 1.2 * k, 2, 98);
    shift(p, 'energy', -6 * k);
    break;
  }
}
