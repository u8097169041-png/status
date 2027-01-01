/** Volksgruppen: wer sie sind, was sie wollen und wie viele Menschen sie umfassen. Reine Ableitungen ohne Zufall. */
import { clamp, isOld } from '../core';
import type { FolkArea, FolkGroup, FolkKey, Id, PolicyKey, World } from '../types';

export const FOLK_KEYS: readonly FolkKey[] = ['poor', 'workers', 'educated', 'young', 'wealthy'];
export const POLICY_KEYS: readonly PolicyKey[] = ['tax', 'welfare', 'control', 'propaganda'];
export const NEUTRAL: Record<PolicyKey, number> = { tax: 42, welfare: 48, control: 25, propaganda: 15 };
export const POLICY_LABEL: Record<PolicyKey, string> = { tax: 'Steuern', welfare: 'Hilfe und Versorgung', control: 'Kontrolle und Härte', propaganda: 'Propaganda' };

const NAMES: Record<FolkKey, [modern: string, old: string]> = {
  poor: ['Ärmere Menschen', 'Arme und Leibeigene'], workers: ['Arbeiter und Angestellte', 'Bauern und Handwerker'], educated: ['Gebildete Mittelschicht', 'Gelehrte und Geistliche'],
  young: ['Junge Leute', 'Junges Volk'], wealthy: ['Wohlhabende und Eliten', 'Adel und Händler'],
};
export const folkName = (w: World, k: FolkKey) => NAMES[k][isOld(w) ? 1 : 0];

/** Wirkung je Punkt Abweichung vom üblichen Maß auf die Zustimmung. */
export const WANTS: Record<FolkKey, Record<PolicyKey, number>> = {
  poor: { tax: -0.25, welfare: 0.55, control: -0.25, propaganda: 0.18 },
  workers: { tax: -0.45, welfare: 0.25, control: -0.22, propaganda: 0.15 },
  educated: { tax: -0.2, welfare: 0.1, control: -0.6, propaganda: -0.28 },
  young: { tax: -0.12, welfare: 0.22, control: -0.55, propaganda: -0.1 },
  wealthy: { tax: -0.6, welfare: -0.12, control: -0.05, propaganda: 0.05 },
};

const regionPop = (w: World, key: string) => w.globe.regions.find((r) => r.key === key)?.population ?? 0;
export const areaPopulation = (w: World, a: FolkArea) => regionPop(w, a.regionKey) * a.part;
export const areasOf = (w: World, ruler: Id) => (w.folk?.areas ?? []).filter((a) => a.rulerId === ruler && a.part > 0);
export const ruledPopulation = (w: World, ruler: Id) => areasOf(w, ruler).reduce((s, a) => s + areaPopulation(w, a), 0);
export const mean = (a: FolkArea, f: 'support' | 'anger' | 'fear' | 'mood') => a.groups.reduce((s, g) => s + g[f] * g.share, 0);

/** Aus dem Mittelwert einer Gruppe: welcher Anteil ist dafür, dagegen, unentschieden? */
export function split(support: number): { pro: number; contra: number; open: number } {
  const pro = 1 / (1 + Math.exp((58 - support) / 9));
  const contra = 1 / (1 + Math.exp((support - 42) / 9));
  return { pro, contra, open: Math.max(0, 1 - pro - contra) };
}

const MOBILE = 0.02; // so viele der Überzeugten stehen im Ernstfall wirklich auf
/** Anhänger im Volk, die für jemanden einstehen würden. */
export function folkFollowers(w: World, ruler: Id): number {
  if (!w.folk) return 0;
  let sum = 0;
  for (const a of w.folk.areas) {
    if (a.rulerId !== ruler || a.part <= 0) continue;
    let pro = 0;
    for (const g of a.groups) pro += g.share * clamp((g.support - 50) / 50, 0, 1);
    sum += areaPopulation(w, a) * pro * MOBILE;
  }
  return sum;
}

const PLEASED: Record<PolicyKey, [low: string, high: string]> = {
  tax: ['Freuen sich über niedrige Abgaben', ''], welfare: ['Sind froh, dass wenig für andere ausgegeben wird', 'Spüren, dass für sie gesorgt wird'],
  control: ['Schätzen ihre Freiheit', 'Fühlen sich durch die harte Hand sicher'], propaganda: ['Schätzen ehrliche Nachrichten', 'Glauben, was von oben verkündet wird'],
};
const UPSET: Record<PolicyKey, [low: string, high: string]> = {
  tax: ['', 'Finden die Abgaben erdrückend'], welfare: ['Fühlen sich im Stich gelassen', 'Ärgern sich, für alle zahlen zu müssen'],
  control: ['', 'Hassen Überwachung und Willkür'], propaganda: ['', 'Durchschauen die Lügen der Mächtigen'],
};
/** Was die Gruppe gerade am meisten bewegt, als kurzer Satz ohne Subjekt. */
export function thought(w: World, a: FolkArea, g: FolkGroup): string {
  if (g.anger > 55) return 'Sind bereit, auf die Straße zu gehen';
  if (g.fear > 55 && g.support < 50) return 'Haben Angst und schweigen lieber';
  const region = w.globe.regions.find((r) => r.key === a.regionKey);
  let best = '';
  let top = 3;
  for (const k of POLICY_KEYS) {
    const off = a.policy[k] - NEUTRAL[k];
    const x = off * WANTS[g.key][k];
    // Nur Gründe nennen, die zur Gesamthaltung passen
    if (Math.abs(x) <= top || (x > 0) !== (g.support >= 50)) continue;
    const text = (x > 0 ? PLEASED : UPSET)[k][off > 0 ? 1 : 0];
    if (text) { best = text; top = Math.abs(x); }
  }
  if (region && region.war > 40) return 'Wollen vor allem, dass der Krieg aufhört';
  if (best) return best;
  if (a.conquered && g.support < 48) return 'Nehmen die fremde Herrschaft nicht hin';
  if (g.support >= 62) return 'Sind mit der Führung zufrieden';
  if (g.support >= 46) return 'Warten ab und leben ihr Leben';
  return region && region.stability < 45 ? 'Leiden unter der unsicheren Lage' : 'Trauen denen da oben nicht';
}
