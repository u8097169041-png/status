/** Bevölkerungsgruppen je Land und die Gesetze der Regierungen. Gruppen tragen die Zustimmung. */
import { addEvent, clamp, hash } from '../core';
import type { Nation, Politics, PopGroup, World } from '../types';

/** Anliegen: Preise, Arbeit, Sicherheit, Freiheit, Klima, Zuwanderung begrenzen, Tradition. */
export const ISSUES = ['Preise', 'Arbeit', 'Sicherheit', 'Freiheit', 'Klima', 'Begrenzung der Zuwanderung', 'Tradition'] as const;
type Vec = [number, number, number, number, number, number, number];
export const GROUPS: { key: string; name: string; share: number; lean: number; wants: Vec }[] = [
  { key: 'young', name: 'Junge in den Städten', share: 0.18, lean: -1, wants: [2, 2, 0, 3, 3, -1, -2] },
  { key: 'workers', name: 'Arbeiterschaft', share: 0.24, lean: 0, wants: [3, 3, 2, 0, -1, 1, 0] },
  { key: 'middle', name: 'Mittelschicht', share: 0.24, lean: 0, wants: [2, 2, 2, 1, 1, 0, 0] },
  { key: 'rural', name: 'Landbevölkerung', share: 0.16, lean: 1, wants: [3, 1, 2, 0, -2, 2, 3] },
  { key: 'old', name: 'Ältere', share: 0.13, lean: 1, wants: [3, 0, 3, 0, 0, 1, 2] },
  { key: 'rich', name: 'Wohlhabende und Unternehmen', share: 0.05, lean: 1, wants: [0, 1, 2, 2, -1, -1, 0] },
];
const YOUNG_COUNTRIES = ['NG', 'PK', 'IN', 'EG', 'ID', 'SA', 'ZA', 'IR'];
const OLD_COUNTRIES = ['JP', 'DE', 'IT', 'KR', 'ES'];

interface Law { name: string; lean: number; effect: Vec; economy: number; stability: number }
const L = (name: string, lean: number, effect: Vec, economy = 0, stability = 0): Law => ({ name, lean, effect, economy, stability });
export const LAWS: Law[] = [
  L('Preisdeckel für Energie und Lebensmittel', -1, [4, 0, 0, 0, -1, 0, 0], -3, 2), L('Höherer Mindestlohn', -2, [1, 3, 0, 0, 0, 0, 0], -1, 1),
  L('Vermögensteuer', -2, [1, 0, 0, -1, 0, 0, 0], -2), L('Klimaschutzgesetz', -1, [-2, 0, 0, 0, 4, 0, -1], -1),
  L('Wohnungsbauprogramm', -1, [2, 3, 0, 0, 0, 0, 0], 2, 1), L('Gesundheits- und Rentenpaket', 0, [1, 0, 2, 0, 0, 0, 0], -2, 2),
  L('Bildungs- und Digitaloffensive', 0, [0, 2, 0, 1, 0, 0, 0], 3), L('Reform gegen Korruption', 0, [0, 0, 1, 2, 0, 0, 0], 1, 2),
  L('Steuersenkungen', 1, [1, 2, 0, 1, -1, 0, 0], 2, -1), L('Sparpaket', 1, [-1, -3, -1, 0, 0, 0, 0], 2, -3),
  L('Aufrüstungsprogramm', 1, [-2, 1, 3, 0, -1, 0, 1]), L('Schärfere Grenzen', 2, [0, 0, 2, -1, 0, 4, 1], -1),
  L('Anwerbung von Fachkräften', -1, [1, 1, 0, 1, 0, -4, -1], 3), L('Ausbau von Öl, Gas und Kohle', 2, [3, 2, 0, 0, -4, 0, 0], 3),
  L('Gesetz zum Schutz der Traditionen', 2, [0, 0, 0, -2, 0, 1, 4]), L('Überwachungs- und Mediengesetz', 2, [0, 0, 2, -4, 0, 0, 1], 0, -2),
];

export function makeGroups(n: Nation, r: () => number): PopGroup[] {
  const young = YOUNG_COUNTRIES.includes(n.key), old = OLD_COUNTRIES.includes(n.key);
  const shares = GROUPS.map((g) => g.share * (g.key === 'young' ? (young ? 1.7 : old ? 0.7 : 1) : g.key === 'old' ? (young ? 0.4 : old ? 1.7 : 1) : 1));
  const sum = shares.reduce((a, b) => a + b, 0);
  // Wer politisch näher an der Regierung steht, ist zufriedener
  return GROUPS.map((g, i) => ({ key: g.key, share: shares[i]! / sum, satisfaction: Math.round(clamp(n.approval - Math.abs(g.lean - (n.lean ?? 0)) * 6 + 6 + r() * 10 - 5)) }));
}
export const groupApproval = (n: Nation) => n.groups!.reduce((a, g) => a + g.satisfaction * g.share, 0);
export const moodOf = (s: number) => (s < 22 ? 'aufständisch' : s < 35 ? 'protestiert' : s < 48 ? 'unzufrieden' : s < 65 ? 'gelassen' : 'zufrieden');

/** Alle vier Wochen: Stimmung folgt Wirtschaft, Lage und der politischen Nähe zur Regierung. */
export function groupTick(w: World, n: Nation, atWar: boolean, r: () => number): void {
  for (const g of n.groups!) {
    const def = GROUPS.find((x) => x.key === g.key)!;
    const target = 52 + (n.economy - 50) * (0.3 + def.wants[0] * 0.15) + (n.stability - 55) * def.wants[2] * 0.08 - Math.abs(def.lean - (n.lean ?? 0)) * 4 - (atWar ? 6 : 0);
    g.satisfaction = clamp(g.satisfaction + (target - g.satisfaction) * 0.06 + (r() - 0.5) * 4 * w.settings.chance);
    if (g.satisfaction < 35 && r() < 0.05) {
      n.stability = clamp(n.stability - 6 * g.share * 3);
      addEvent(w, { kind: 'society', who: [], importance: g.satisfaction < 22 ? 58 : 40, valence: -40, title: `${n.name}: ${def.name} auf der Straße`, text: `${g.satisfaction < 22 ? 'Aus Protest wird offener Aufruhr.' : 'Große Proteste.'} Es geht um ${ISSUES[def.wants.indexOf(Math.max(...def.wants))]}.` });
    }
  }
}

/** Etwa zweimal im Jahr beschließt jede Regierung etwas, passend zu ihrer Ausrichtung. */
export function lawTick(w: World, p: Politics, n: Nation, r: () => number, voice: string): void {
  if ((w.week / 4 + hash(n.key)) % 6 !== 0 || r() > 0.9) return;
  const fits = LAWS.filter((l) => Math.abs(l.lean - (n.lean ?? 0)) <= 1 && !(n.laws ?? []).includes(l.name));
  const law = fits[Math.floor(r() * fits.length)];
  if (!law) return;
  n.laws = [law.name, ...(n.laws ?? [])].slice(0, 4);
  n.economy = clamp(n.economy + law.economy);
  n.stability = clamp(n.stability + law.stability);
  const scored = n.groups!.map((g) => {
    const def = GROUPS.find((x) => x.key === g.key)!;
    const delta = law.effect.reduce((a, v, i) => a + v * def.wants[i]!, 0) * 0.55;
    g.satisfaction = clamp(g.satisfaction + delta);
    return { name: def.name, delta };
  }).sort((a, b) => b.delta - a.delta);
  const best = scored[0]!, worst = scored[scored.length - 1]!;
  addEvent(w, { kind: 'society', who: [], importance: 34 + Math.min(20, n.military / 5), valence: 5, title: `${n.name}: ${law.name}`, text: `${voice} setzt es durch.${best.delta > 1 ? ` Zustimmung bei: ${best.name}.` : ''}${worst.delta < -1 ? ` Ärger bei: ${worst.name}.` : ''}` });
}
