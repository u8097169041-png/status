/** Gesundheit: Krankheiten, seelische Erkrankungen, Unfälle, Altern und Tod (mit Trauer, Nachfolge, Erbe). */
import { godlike } from '../god/index';
import { addEvent, age, clamp, cooldown, dev, isOld, rel, relsOf, remember, WEEKS, type Ctx } from '../core';
import { UNLIMITED_MIGHT, type Person } from '../types';
import { succeed } from './macro';
import { inherit } from './money';
import { burden, childrenOf, cond, dropCond, feel, flag, need, parentsOf, pull, siblingsOf, steered, until } from './util';

// Gompertz: Sterberate h(a) = A·e^(B·a), so dass der Median der Lebensdauer um 82 liegt
const GOMPERTZ_B = 0.095;
const GOMPERTZ_A = 2.35e-5;
const BURNOUT_WEEKS = 22; // anhaltender Stress
const LOW_WEEKS = 14; // anhaltend gedrückte Stimmung

interface Illness {
  label: string; chronic: boolean; start: [number, number]; minAge: number;
  /** Erkrankungen je Jahr */
  rate: (p: Person, a: number) => number;
  /** wöchentliche Veränderung der Schwere (negativ = heilt) */
  course: (p: Person, treated: boolean) => number;
  death: number; // zusätzliche Sterblichkeit je Jahr bei Schwere 100
}
export const ILLNESSES: Record<string, Illness> = {
  flu: { label: 'Grippe', chronic: false, start: [25, 55], minAge: 0, rate: (p) => 0.07 * (1.2 - p.state.health / 200 + p.state.stress / 200), course: () => -16, death: 0.004 },
  injury: { label: 'Verletzung', chronic: false, start: [30, 75], minAge: 3, rate: (p, a) => 0.025 + p.traits.impulsivity / 2500 + (a > 75 ? 0.06 : 0), course: () => -3.5, death: 0.02 },
  back: { label: 'Rückenleiden', chronic: true, start: [20, 45], minAge: 30, rate: (p, a) => 0.012 * (a / 45) * (1.6 - p.state.fitness / 90), course: (p, t) => (t || p.state.fitness > 65 ? -0.5 : 0.05), death: 0 },
  hypertension: { label: 'Bluthochdruck', chronic: true, start: [20, 40], minAge: 35, rate: (p, a) => 0.012 * (a / 50) ** 2 * (0.4 + p.state.stress / 60) * (1.5 - p.state.fitness / 100), course: (_p, t) => (t ? -0.4 : 0.08), death: 0.012 },
  diabetes: { label: 'Diabetes', chronic: true, start: [20, 40], minAge: 35, rate: (p, a) => 0.005 * (a / 55) ** 2 * (2 - p.state.fitness / 50), course: (_p, t) => (t ? -0.3 : 0.1), death: 0.02 },
  heart: { label: 'Herzkrankheit', chronic: true, start: [35, 70], minAge: 45, rate: (p, a) => 0.005 * (a / 60) ** 4 * (0.6 + p.state.stress / 100) * (1.6 - p.state.fitness / 90) * (cond(p, 'hypertension') ? 2 : 1), course: (_p, t) => (t ? -0.25 : 0.15), death: 0.08 },
  cancer: { label: 'Krebs', chronic: false, start: [35, 70], minAge: 5, rate: (p, a) => 0.0006 + 0.006 * (a / 65) ** 5 * (1 + p.state.addiction / 60), course: (p, t) => (t ? (p.seed % 3 === 0 ? 0.35 : -0.8) : 0.8), death: 0.28 },
  dementia: { label: 'Demenz', chronic: true, start: [15, 35], minAge: 70, rate: (p, a) => 0.012 * Math.exp((a - 75) / 7) * (1.4 - p.traits.intelligence / 125), course: () => 0.25, death: 0.06 },
  burnout: { label: 'Burnout', chronic: false, start: [40, 70], minAge: 18, rate: () => 0, course: (p, t) => (p.state.stress > 60 ? 0.3 : -0.7) - (t ? 0.9 : 0), death: 0 },
  depression: { label: 'Depression', chronic: false, start: [35, 70], minAge: 14, rate: () => 0, course: (p, t) => (p.state.mood < 35 && p.state.loneliness > 55 ? 0.15 : -0.5) - (t ? 1 : 0), death: 0.004 },
};
const ANNOUNCE: Record<string, string[]> = {
  back: ['Der Rücken macht nicht mehr mit.'], hypertension: ['Beim Routinecheck fällt der hohe Blutdruck auf.'], diabetes: ['Die Werte sind eindeutig: Diabetes.'],
  heart: ['Atemnot und Stiche in der Brust: Das Herz ist krank.'], cancer: ['Die Diagnose trifft wie ein Schlag.'], dementia: ['Namen und Termine entgleiten. Die Familie ahnt, was das heißt.'],
  burnout: ['Nichts geht mehr. Der Körper zieht die Notbremse.'], depression: ['Wochenlang fühlt sich alles grau und schwer an.'], injury: ['Ein Sturz mit Folgen.'],
};

/** Wer gerade genesen ist, bleibt meist eine Weile stabil; jede weitere Episode wird unwahrscheinlicher. */
function relapseFactor(c: Ctx, p: Person, key: string): number {
  const last = p.flags[`life.healed.${key}`];
  if (last === undefined) return 1;
  const calm = c.w.week - last < 3 * WEEKS ? 0.08 : 0.5;
  return calm * 0.6 ** Math.max(0, (p.flags[`life.bouts.${key}`] ?? 1) - 1);
}
export function addCondition(c: Ctx, p: Person, key: string, severity?: number, silent = false, causeId?: number): void {
  const d = ILLNESSES[key];
  if (!d) return;
  const old = cond(p, key);
  if (old) { old.severity = clamp(old.severity + (severity ?? 15)); return; }
  if ((key === 'depression' || key === 'burnout') && !c.rng.chance(relapseFactor(c, p, key))) return;
  const s = severity ?? c.rng.range(d.start[0], d.start[1]);
  p.conditions.push({ key, label: d.label, severity: clamp(s), sinceWeek: c.w.week, chronic: d.chronic });
  if (silent || key === 'flu' || (key === 'injury' && s < 55)) return;
  const grave = key === 'cancer' || key === 'heart' || key === 'dementia';
  addEvent(c.w, { kind: 'health', title: `${p.firstName} erkrankt: ${d.label}`, text: `${ANNOUNCE[key]?.[0] ?? ''} ${p.firstName} muss ${grave ? 'den Alltag neu ordnen' : 'kürzertreten'}.`.trim(), who: [p.id], importance: grave ? 72 : 46, valence: grave ? -75 : -45, causeId });
  feel(p, { mood: grave ? -20 : -8, stress: grave ? 15 : 5 });
  if (grave) remember(c.w, p, { text: `Diagnose ${d.label}`, valence: -75, intensity: 80, about: [], tag: 'loss' });
}

const DEATH_CAUSE: Record<string, string> = { cancer: 'an Krebs', heart: 'an Herzversagen', dementia: 'an den Folgen der Demenz', hypertension: 'an einem Schlaganfall', diabetes: 'an den Folgen des Diabetes', flu: 'an einer Lungenentzündung', injury: 'an den Folgen eines Unfalls', depression: 'nach langer Krankheit' };

/** Jährliche Sterbewahrscheinlichkeit und vorherrschende Ursache */
export function mortality(p: Person, a: number): { risk: number; cause: string | null } {
  const mod = clamp(Math.exp((65 - p.state.health) / 55), 0.55, 3.5) * (p.gender === 'female' ? 0.78 : p.gender === 'male' ? 1.25 : 1) * (1 + p.state.addiction / 110) * (1.15 - p.state.fitness / 330);
  let risk = GOMPERTZ_A * Math.exp(GOMPERTZ_B * a) * mod + (a < 1 ? 0.003 : 0.00025) + (p.occupation === 'prisoner' || p.occupation === 'criminal' ? 0.003 : 0);
  let cause: string | null = null;
  let top = 0;
  for (const k of p.conditions) {
    const x = (ILLNESSES[k.key]?.death ?? 0) * (k.severity / 100) ** 2 * (a > 60 ? 1 : 0.6);
    risk += x;
    if (x > top) { top = x; cause = DEATH_CAUSE[k.key] ?? null; }
  }
  if (cause && top < risk * 0.25) cause = null;
  return { risk: Math.min(0.95, risk), cause };
}

const oldAge = ['an Altersschwäche', 'friedlich im Schlaf', 'an Herzversagen', 'nach kurzer, schwerer Krankheit'];
export function die(c: Ctx, p: Person, cause?: string): void {
  const { w, rng } = c;
  if (!p.alive || godlike(p)) return;
  const a = age(w, p);
  const why = cause ?? (a > 78 ? rng.pick(oldAge) : a > 50 ? rng.pick(['an einem Herzinfarkt', 'an einem Schlaganfall', 'nach kurzer, schwerer Krankheit']) : rng.pick(['bei einem Verkehrsunfall', 'an einer plötzlichen Erkrankung', 'bei einem Unfall']));
  const close = relsOf(w, p.id).map((x) => w.people[x.b]!);
  p.alive = false;
  p.death = { week: w.week, cause: why };
  p.pregnancy = null;
  addEvent(w, { kind: 'death', title: `${p.name} stirbt`, text: `${p.firstName} stirbt ${why}, im Alter von ${Math.floor(a)} Jahren.`, who: [p.id], importance: a < 60 ? 94 : 86, valence: -85 });
  for (const q of close) mourn(c, q, p);
  inherit(c, p);
  for (const o of Object.values(w.orgs)) if (o.leaderId === p.id) succeed(c, o, p, 'death');
  const partner = p.partnerId ? w.people[p.partnerId] : undefined;
  if (partner?.alive) { partner.partnerId = null; partner.flags['life.widowed'] = w.week; partner.flags['social.singleSince'] = w.week; delete partner.flags['social.cohabit']; }
  p.partnerId = null;
}
function mourn(c: Ctx, q: Person, dead: Person) {
  const { w } = c;
  const back = rel(w, q.id, dead.id);
  if (!back) return;
  const kin = q.partnerId === dead.id ? 1 : q.childIds.includes(dead.id) ? 1.1 : q.parentIds.includes(dead.id) ? 0.85 : siblingsOf(w, q).some((s) => s.id === dead.id) ? 0.55 : 0.4;
  const love = clamp(back.affection / 70, 0, 1);
  const weight = kin * (0.35 + love * 0.65);
  if (back.affection < -30 || (weight < 0.25 && back.affection < 40) || age(w, q) < 3) return;
  feel(q, { mood: -35 * weight, stress: 20 * weight, loneliness: 22 * weight });
  need(q, 'belonging', -25 * weight);
  q.flags['life.grief'] = Math.max(flag(q, 'life.grief'), w.week + Math.round(110 * weight));
  q.flags['life.griefW'] = Math.max(until(w, q, 'life.grief') ? flag(q, 'life.griefW') : 0, weight);
  remember(w, q, { text: `${dead.firstName} ist gestorben`, valence: -90 * weight, intensity: clamp(90 * weight), about: [dead.id], tag: 'loss' });
  if (weight > 0.6) addEvent(w, { kind: 'family', title: `${q.firstName} trauert um ${dead.firstName}`, text: `${q.firstName} verliert einen der wichtigsten Menschen im Leben. Nichts fühlt sich mehr an wie vorher.`, who: [q.id, dead.id], importance: 64, valence: -75 });
}

export function healthTick(c: Ctx, p: Person, a: number): void {
  const { w, rng } = c;
  if (until(w, p, 'life.grief')) { const g = flag(p, 'life.griefW'); pull(p, 'mood', 30, 0.025 * g); pull(p, 'loneliness', 65, 0.012 * g); }
  if (p.state.stress > 68) p.flags['life.stressW'] = flag(p, 'life.stressW') + 1; else if (p.flags['life.stressW']) p.flags['life.stressW'] = Math.max(0, p.flags['life.stressW']! - 2);
  if (p.state.mood < 34) p.flags['life.lowW'] = flag(p, 'life.lowW') + 1; else if (p.flags['life.lowW']) p.flags['life.lowW'] = Math.max(0, p.flags['life.lowW']! - 2);
  const monthly = w.week % 4 === p.seed % 4;
  if (monthly) {
    const target = 96 - Math.max(0, a - 35) * 0.62 - burden(p) * 0.4 - p.state.addiction * 0.2 + (p.state.fitness - 50) * 0.14 - Math.max(0, p.state.stress - 65) * 0.2;
    pull(p, 'health', clamp(target), 0.08);
    pull(p, 'fitness', clamp(52 - Math.max(0, a - 40) * 0.55 + dev(p.traits.conscientiousness) * 10), 0.02);
    if (p.state.addiction > 35) { feel(p, { health: -0.6, mood: -0.4 }); p.state.addiction = clamp(p.state.addiction + (p.traits.impulsivity - 45) / 60); } else p.state.addiction = clamp(p.state.addiction - 0.15);
    for (const [key, d] of Object.entries(ILLNESSES)) {
      if (a < d.minAge || cond(p, key) || key === 'burnout' || key === 'depression') continue;
      const rate = d.rate(p, a) * w.settings.chance;
      if (rate > 0 && rng.chance(Math.min(0.5, rate / 13))) addCondition(c, p, key);
    }
    if (a >= 16 && !cond(p, 'burnout') && flag(p, 'life.stressW') > BURNOUT_WEEKS && p.occupation !== 'retired' && rng.chance(0.06 + Math.max(0, dev(p.traits.neuroticism)) * 0.1 + Math.max(0, -dev(p.traits.resilience)) * 0.1)) { addCondition(c, p, 'burnout'); p.flags['life.stressW'] = 0; }
    // Wer gerade erst dazugekommen ist, bringt keine sofortige Krise mit
    const settled = p.origin === 'user' || w.week - (p.history[0]?.week ?? 0) > 104;
    if (a >= 14 && settled && !cond(p, 'depression') && rng.chance((flag(p, 'life.lowW') > LOW_WEEKS ? 0.06 : 0.0016) * Math.exp(dev(p.traits.neuroticism) * 1.1 - dev(p.traits.resilience) * 0.8))) { addCondition(c, p, 'depression'); p.flags['life.lowW'] = 0; }
  }
  const treated = until(w, p, 'life.treated') || until(w, p, 'life.therapy');
  if (p.conditions.length) {
    for (const k of [...p.conditions]) {
      const d = ILLNESSES[k.key];
      if (!d) { k.severity = clamp(k.severity - (treated ? 1.5 : 0.5)); if (k.severity <= 0) dropCond(p, k.key); continue; }
      const help = (k.key === 'burnout' || k.key === 'depression') ? until(w, p, 'life.therapy') : treated;
      k.severity = clamp(k.severity + d.course(p, help) + rng.normal(0, 0.4));
      if (k.key === 'cancer' && help && k.severity < 10) k.severity = 0;
      if (k.key === 'burnout' || k.key === 'depression') { pull(p, 'mood', 25, k.severity / 4000); pull(p, 'energy', 25, k.severity / 3500); pull(p, 'selfEsteem', 30, k.severity / 8000); }
      else { pull(p, 'energy', 35, k.severity / 6000); pull(p, 'stress', 55, k.severity / 12000); }
      // Wer leidet, sucht irgendwann Hilfe
      if (a >= 16 && k.severity > 35 && !help && !steered(w, p) && rng.chance(0.012 + p.traits.conscientiousness / 6000 + (parentsOf(w, p).length || childrenOf(w, p).length || p.partnerId ? 0.008 : 0))) {
        const mind = k.key === 'burnout' || k.key === 'depression';
        p.flags[mind ? 'life.therapy' : 'life.treated'] = w.week + (mind ? 40 : k.chronic ? 104 : 30);
        if ((mind || k.severity > 55) && cooldown(w, p, 'life.seekHelp', WEEKS)) addEvent(w, { kind: 'health', title: `${p.firstName} holt sich Hilfe`, text: isOld(w) ? `${p.firstName} sucht Rat bei jemandem, der sich mit Leiden auskennt.` : mind ? `${p.firstName} beginnt eine Therapie. Der erste Schritt war der schwerste.` : `${p.firstName} lässt sich wegen ${d.label} behandeln.`, who: [p.id], importance: 38, valence: 30 });
      }
      if (k.severity <= 1 || (!d.chronic && k.severity <= 4)) {
        dropCond(p, k.key);
        p.flags[`life.healed.${k.key}`] = w.week;
        p.flags[`life.bouts.${k.key}`] = flag(p, `life.bouts.${k.key}`) + 1;
        if (k.key === 'cancer' || k.key === 'depression' || k.key === 'burnout') {
          addEvent(w, { kind: 'health', title: `${p.firstName} ist wieder gesund`, text: k.key === 'cancer' ? 'Die Ärzte sehen keine Spuren mehr. Erleichterung, die kaum in Worte passt.' : `${p.firstName} hat ${k.key === 'burnout' ? 'das Burnout' : 'die Depression'} überwunden und findet Schritt für Schritt zurück.`, who: [p.id], importance: 54, valence: 60 });
          feel(p, { mood: 12, stress: -8 });
        }
      }
    }
  }
  const { risk, cause } = mortality(p, a);
  // Wer unbegrenzte übernatürliche Macht hat, stirbt nicht an Alltäglichem
  const safe = p.powers.some((s) => s.kind === 'supernatural' && s.might >= UNLIMITED_MIGHT) ? 0.03 : 1;
  if (rng.yearly(risk * safe)) die(c, p, cause ?? undefined);
  else if (a > 110) die(c, p, 'an Altersschwäche');
}
