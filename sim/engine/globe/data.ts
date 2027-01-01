/** Ausgangsdaten der Weltregionen (2025 nahe UN WPP 2024) und grobe historische Stützstellen. */
import type { Region } from '../types';

/** Region mit versteckten Feldern (reines JSON, wird mitgespeichert). */
export interface RegionX extends Region {
  y: number; a: number; m: number; o: number; // Anteile 0–19, 20–44, 45–64, 65+
  calm: number; // Stabilität, zu der die Region zurückfindet
  fertGoal: number; // langfristige Kinderzahl
}
/** Netto-Zuwanderung pro Jahr als Anteil der Bevölkerung */
export const MIGRATION: Record<string, number> = { northAmerica: 0.0035, europe: 0.0016, oceania: 0.005, southAsia: -0.0007, latinAmerica: -0.0005, subSaharanAfrica: -0.0004, southeastAsia: -0.0004 };
interface Def {
  key: string; name: string; pop: number; fert: number; le: number; wealth: number; stability: number; war: number;
  ages: [number, number, number, number]; fertGoal: number;
  /** Bevölkerung in Mio. zu den Jahren in YEARS (ohne 2025) */
  past: number[];
}
export const NOW = 2025;
export const YEARS = [1000, 1500, 1700, 1800, 1900, 1950, 2000, NOW];

export const REGIONS: Def[] = [
  { key: 'eastAsia', name: 'Ostasien', pop: 1.65e9, fert: 1.1, le: 79, wealth: 15000, stability: 66, war: 0, ages: [0.2, 0.34, 0.3, 0.16], fertGoal: 1.11, past: [80, 130, 180, 370, 480, 670, 1500] },
  { key: 'southAsia', name: 'Südasien', pop: 2.08e9, fert: 2.1, le: 71, wealth: 2800, stability: 52, war: 5, ages: [0.36, 0.39, 0.18, 0.07], fertGoal: 1.41, past: [80, 110, 170, 190, 290, 500, 1450] },
  { key: 'southeastAsia', name: 'Südostasien', pop: 7.0e8, fert: 2.0, le: 72, wealth: 5500, stability: 58, war: 12, ages: [0.33, 0.38, 0.21, 0.08], fertGoal: 1.43, past: [19, 27, 34, 45, 82, 165, 525] },
  { key: 'mena', name: 'Nordafrika und Westasien', pop: 5.75e8, fert: 2.6, le: 74, wealth: 9000, stability: 38, war: 28, ages: [0.37, 0.39, 0.17, 0.07], fertGoal: 1.56, past: [33, 33, 36, 40, 60, 105, 355] },
  { key: 'centralAsia', name: 'Zentralasien', pop: 8.5e7, fert: 3.0, le: 72, wealth: 5000, stability: 52, war: 2, ages: [0.39, 0.37, 0.18, 0.06], fertGoal: 1.66, past: [5, 7, 8, 9, 13, 22, 55] },
  { key: 'subSaharanAfrica', name: 'Subsahara-Afrika', pop: 1.27e9, fert: 4.3, le: 62, wealth: 1600, stability: 38, war: 22, ages: [0.52, 0.33, 0.11, 0.04], fertGoal: 1.53, past: [40, 60, 75, 75, 95, 180, 665] },
  { key: 'europe', name: 'Europa', pop: 7.44e8, fert: 1.4, le: 80, wealth: 36000, stability: 72, war: 10, ages: [0.2, 0.31, 0.28, 0.21], fertGoal: 1.36, past: [40, 85, 125, 195, 420, 550, 727] },
  { key: 'northAmerica', name: 'Nordamerika', pop: 3.85e8, fert: 1.62, le: 79, wealth: 68000, stability: 68, war: 0, ages: [0.24, 0.34, 0.24, 0.18], fertGoal: 1.46, past: [2, 3, 2, 7, 82, 172, 313] },
  { key: 'latinAmerica', name: 'Lateinamerika', pop: 6.65e8, fert: 1.8, le: 75.5, wealth: 9500, stability: 55, war: 6, ages: [0.3, 0.39, 0.21, 0.1], fertGoal: 1.36, past: [12, 39, 12, 24, 74, 168, 522] },
  { key: 'oceania', name: 'Ozeanien', pop: 4.6e7, fert: 2.1, le: 79, wealth: 46000, stability: 78, war: 0, ages: [0.26, 0.35, 0.24, 0.15], fertGoal: 1.51, past: [1, 2, 2, 2, 6, 13, 31] },
];

/** Lineare Interpolation über Stützstellen, außerhalb wird der Rand gehalten. */
export function interp(x: number, xs: readonly number[], ys: readonly number[]): number {
  if (x <= xs[0]!) return ys[0]!;
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]!) return ys[i - 1]! + ((x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!)) * (ys[i]! - ys[i - 1]!);
  return ys[ys.length - 1]!;
}
/** Bevölkerung einer Region im historischen Jahr (bis 2025). */
export const pastPopulation = (d: Def, year: number) => Math.exp(interp(year, YEARS, [...d.past, d.pop / 1e6].map((v) => Math.log(v * 1e6))));
/** Kinderzahl, Lebenserwartung und Wohlstand (Anteil von 2025) vor 2025, grob. */
export function pastLife(d: Def, year: number) {
  return {
    fert: interp(year, [1800, 1900, 1950, 2000, NOW], [5.8, 5.2, Math.max(d.fert, d.fert * 2.1), d.fert * 1.3, d.fert]),
    le: interp(year, [1800, 1900, 1950, 2000, NOW], [30, 33, d.le - 24, d.le - 6, d.le]),
    wealth: d.wealth * interp(year, [1000, 1800, 1900, 1950, 2000, NOW], [0.04, 0.05, 0.1, 0.2, 0.65, 1]),
  };
}
