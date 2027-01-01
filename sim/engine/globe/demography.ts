/** Geburten, Tode und Altern je Region – einmal je Woche. */
import { clamp, WEEKS, type Ctx } from '../core';
import type { Globe } from '../types';
import { MIGRATION, NOW, REGIONS, pastLife, pastPopulation, type RegionX } from './data';

const BIRTH_SPAN = 37.8; // Jahre, über die sich die Kinder auf die Gruppe 20–44 verteilen
const FERT_SPEED = 0.04; // jährliche Annäherung an die langfristige Kinderzahl
const LATE_DROP = 0.22;
const LE_SPEED = 0.009; // jährliche Annäherung an die Obergrenze
const LE_CEILING = 91;
const FERT_NOISE = 0.015; // Streuung je Jahr und Region (je Seed verschieden)
const STABILITY_RETURN = 0.18; // Anteil pro Jahr
const WAR_DECAY = 0.35;

export const total = (g: Globe) => g.regions.reduce((s, r) => s + r.population, 0);

/** Eine Woche Bevölkerung und Alltag. `extra` = zusätzliche Sterblichkeit pro Jahr je Region (Krisen). */
export function demography(c: Ctx, year: number, extra: Map<string, { all: number; old: number }>): void {
  const { w, rng } = c;
  const g = w.globe;
  const dt = 1 / WEEKS;
  const newYear = w.week % WEEKS === 0;
  const noisy = w.settings.chance > 0;
  for (let i = 0; i < g.regions.length; i++) {
    const r = g.regions[i] as RegionX;
    const hit = extra.get(r.key);
    const loss = (hit?.all ?? 0) * dt;
    const oldLoss = (hit?.old ?? 0) * dt;
    r.stability = clamp(r.stability + (r.calm - r.stability) * STABILITY_RETURN * dt);
    r.war = clamp(r.war * (1 - WAR_DECAY * dt));
    if (year < NOW) {
      // Vor 2025 folgt die Bevölkerung dem historischen Verlauf, Krisen ziehen davon ab.
      const d = REGIONS[i]!;
      const rate = pastPopulation(d, year + 1) / pastPopulation(d, year);
      r.population *= Math.pow(rate, dt) * (1 - loss - oldLoss * r.o);
      if (newYear) {
        const p = pastLife(d, year);
        r.fertility = p.fert;
        r.lifeExpectancy = p.le;
        r.wealth += (p.wealth - r.wealth) * 0.3;
      }
      continue;
    }
    if (newYear) {
      const late = LATE_DROP * clamp((year - 2050) / 25, 0, 1); // Nachkriegsgenerationen werden noch kinderärmer
      const pull = (r.fertGoal - late - r.fertility) * FERT_SPEED;
      r.fertility = clamp(r.fertility + pull + (noisy ? rng.normal(0, FERT_NOISE) : 0), 0.8, 7);
      r.lifeExpectancy = clamp(r.lifeExpectancy + (LE_CEILING - r.lifeExpectancy) * LE_SPEED, 20, 100);
    }
    // Armut und Unruhe bremsen Lebenserwartung
    const le = r.lifeExpectancy - Math.max(0, 40 - r.stability) * 0.08;
    const P = r.population;
    const births = (P * r.a * r.fertility) / BIRTH_SPAN;
    const y = P * r.y, a = P * r.a, m = P * r.m, o = P * r.o;
    const dy = y * (0.0004 + Math.max(0, 76 - le) * 0.00022);
    const da = a * (0.001 + Math.max(0, 80 - le) * 0.00016);
    const dm = m * (0.005 + Math.max(0, 82 - le) * 0.00035);
    const dOld = o / Math.max(7, le - 63);
    const ya = y / 20, am = a / 25, mo = m / 20;
    const ny = (y + (births - ya - dy) * dt) * (1 - loss);
    const na = (a + (ya - am - da) * dt) * (1 - loss);
    const nm = (m + (am - mo - dm) * dt) * (1 - loss);
    const no = (o + (mo - dOld) * dt) * (1 - loss - oldLoss);
    const n = Math.max(1, (ny + na + nm + no) * (1 + (MIGRATION[r.key] ?? 0) * dt));
    r.population = n;
    const s = ny + na + nm + no || 1;
    r.y = ny / s; r.a = na / s; r.m = nm / s; r.o = no / s;
  }
  g.population = total(g);
}
