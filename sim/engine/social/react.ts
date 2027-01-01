/** Wirkung einer einzelnen Äußerung (z. B. beim Selberspielen) auf die Sicht der angesprochenen Person. */
import { clamp, dev, ensureRel, rel, remember, shift } from '../core';
import type { Id, Relation, World } from '../types';
import { canRomance, drawnTo, feel, isCouple } from './rules';
import { nm } from './text';

export type Tone = 'kind' | 'neutral' | 'rude' | 'threat' | 'flirt' | 'apology' | 'praise' | 'demand';
export interface Reaction { affection: number; trust: number; respect: number; fear: number; grievance: number }
type Delta = Partial<Reaction> & { attraction?: number };
const KEYS = ['affection', 'trust', 'respect', 'fear', 'grievance'] as const;

/** `from` sagt etwas zu `to`; verändert die Kante to>from und gibt die Änderungen zurück. */
export function reactTo(w: World, from: Id, to: Id, tone: Tone): Reaction {
  const none: Reaction = { affection: 0, trust: 0, respect: 0, fear: 0, grievance: 0 };
  const speaker = w.people[from];
  const hearer = w.people[to];
  if (!speaker?.alive || !hearer?.alive || from === to) return none;
  ensureRel(w, to, from);
  const r: Relation = rel(w, to, from)!;
  const before = { ...r };
  const t = hearer.traits;
  const agree = clamp(1 + dev(t.agreeableness) * 0.5, 0.4, 1.6); // nimmt Gutes an
  const thin = clamp(1 + dev(t.neuroticism) * 0.5 - dev(t.resilience) * 0.3, 0.4, 1.8); // nimmt Schlechtes schwer
  const open = clamp(1 + r.affection / 150 - r.grievance / 120, 0.15, 1.6); // Vorgeschichte
  const power = clamp((speaker.power - hearer.power) / 60, -1, 1);
  const charm = 1 + dev(speaker.traits.charisma) * 0.3;
  let d: Delta = {};
  let mood = 0;
  if (tone === 'kind') { d = { affection: 3 * agree * open * charm, trust: 1.5 * open, grievance: -2 * agree }; mood = 2; }
  else if (tone === 'neutral') { d = { affection: 0.3 * open }; }
  else if (tone === 'praise') {
    d = r.trust < 25 ? { affection: 0.5, trust: -1 } : { affection: 2.5 * open * charm, respect: 1, trust: 1 };
    mood = 3; shift(hearer, 'selfEsteem', 2 * (1 + Math.max(0, power)));
  } else if (tone === 'apology') {
    const heal = clamp(0.35 * agree + r.affection / 300 - dev(t.neuroticism) * 0.1, 0.05, 0.7);
    d = { grievance: -r.grievance * heal, affection: 5 * heal + 1, trust: 4 * heal, respect: power > 0.3 ? 2 : -1 };
  } else if (tone === 'rude') {
    d = { affection: -6 * thin / Math.max(0.7, open), grievance: 8 * thin, respect: -3, trust: -3, fear: Math.max(0, power) * 5 };
    mood = -5 * thin;
  } else if (tone === 'threat') {
    const scared = clamp(1 + power - dev(t.courage) * 0.7, 0.1, 2.2);
    d = { fear: 15 * scared, affection: -11 * thin, trust: -14, grievance: 13 * thin, respect: power < 0 ? -6 : -1 };
    mood = -8 * thin; shift(hearer, 'stress', 8 * scared);
  } else if (tone === 'demand') {
    const submits = clamp(power + r.respect / 100 - dev(t.courage) * 0.3, 0, 1.5);
    d = { affection: -3 * (1.2 - submits * 0.6), grievance: 4 * thin * (1.2 - submits * 0.6), fear: Math.max(0, power) * 4, respect: submits > 0.9 ? 1 : -2 };
    mood = -2;
  } else {
    const allowed = canRomance(w, speaker, hearer, { established: isCouple(r) });
    const welcome = allowed && drawnTo(hearer, speaker) && (isCouple(r) || (!hearer.partnerId && r.affection > 5 && dev(speaker.traits.attractiveness) + dev(speaker.traits.charisma) + r.attraction / 50 > 0.4));
    if (welcome) { d = { affection: 2.5 * charm, attraction: 5 * charm }; mood = 3; }
    else d = allowed ? { affection: -1.5, trust: -1 } : { affection: -5, trust: -8, fear: 3, grievance: 5 };
  }
  feel(r, d);
  r.familiarity = clamp(r.familiarity + 0.8);
  r.lastContact = w.week;
  shift(hearer, 'mood', mood);
  if (tone === 'threat' || (tone === 'rude' && r.grievance > 30)) {
    remember(w, hearer, { text: `${nm(w, speaker)} hat ${nm(w, hearer)} ${tone === 'threat' ? 'gedroht' : 'schroff abgefertigt'}.`, valence: tone === 'threat' ? -65 : -40, intensity: tone === 'threat' ? 55 : 30, about: [from], tag: tone === 'threat' ? 'abuse' : 'quarrel' });
  }
  return Object.fromEntries(KEYS.map((k) => [k, Math.round((r[k] - before[k]) * 10) / 10])) as unknown as Reaction;
}
