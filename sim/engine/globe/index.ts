/** Die ganze Welt: Bevölkerung, Regionen, Krisen, Technik, Klima und die Machtzahl. */
import { addEvent, clamp, WEEKS, yearOf, type Ctx } from '../core';
import type { Globe, World } from '../types';
import { NOW, REGIONS, interp, pastLife, pastPopulation, type RegionX } from './data';
import { addCrisis, crisisTick } from './crises';
import { demography, total } from './demography';
import { rulerTick } from './rulers';

export { computeMight, formatMight, mightNumber, clash, leadsNation } from './might';
export { conscienceOf } from './rulers';

const BASE_TENSION = 35;
const TECH_GROWTH = 0.014; // pro Jahr ab 2025
const WARMING_RATE = 0.025; // °C pro Jahr 2025
const WEALTH_GROWTH = 0.012; // pro Jahr, ärmere Regionen holen zusätzlich auf
const HISTORY_MAX = 400;
const MILESTONE = 1e9;

/** Startzustand der Welt für ein Startjahr. */
export function createGlobe(startYear: number): Globe {
  const regions: RegionX[] = REGIONS.map((d) => {
    const past = startYear < NOW ? pastLife(d, startYear) : null;
    const [y, a, m, o] = startYear >= NOW ? d.ages : startYear > 1970 ? [0.38, 0.36, 0.18, 0.08] : [0.47, 0.34, 0.15, 0.04];
    const stability = d.stability;
    return {
      key: d.key, name: d.name, population: startYear >= NOW ? d.pop : pastPopulation(d, startYear),
      fertility: past?.fert ?? d.fert, lifeExpectancy: past?.le ?? d.le, wealth: past?.wealth ?? d.wealth, stability, war: d.war,
      y: y!, a: a!, m: m!, o: o!, calm: stability, fertGoal: d.fertGoal,
    };
  });
  const g: Globe = {
    population: 0, regions, technology: 100, warming: Math.round(interp(startYear, [1850, 1950, 2000, NOW], [0, 0.2, 0.7, 1.35]) * 100) / 100,
    tension: BASE_TENSION, crises: [], rulerId: null, history: [],
  };
  g.population = total(g);
  g.history.push({ week: 0, population: g.population, tension: g.tension, technology: g.technology, warming: g.warming });
  return g;
}

/** Weltbevölkerung, Regionen, Krisen, Technik, Klima – einmal je Woche. */
export function globeTick(c: Ctx): void {
  const { w, rng } = c;
  const g = w.globe;
  const year = yearOf(w);
  const dt = 1 / WEEKS;
  const before = g.population;
  demography(c, year, crisisTick(c, year));
  rulerTick(c);

  const war = g.regions.reduce((s, r) => s + r.war * r.population, 0) / g.population;
  const calm = BASE_TENSION - 5 + war * 0.6 + Math.max(0, g.warming - 1.5) * 6;
  g.tension = clamp(g.tension + (calm - g.tension) * 0.2 * dt + (w.settings.chance > 0 ? rng.normal(0, 0.5) : 0));

  if (w.week % WEEKS === 0) {
    const tech = year >= NOW ? TECH_GROWTH : year >= 1800 ? 0.01 : 0.001;
    g.technology *= 1 + tech + (w.settings.chance > 0 ? rng.normal(0, tech * 0.4) : 0);
    if (year >= 1850) {
      // Neue Technik bremst die Erwärmung allmählich
      const rate = year < NOW ? 0.012 : WARMING_RATE * clamp(1.7 - g.technology / 145, -0.15, 1);
      g.warming = Math.round((g.warming + rate) * 1000) / 1000;
    }
    if (year >= NOW) for (const r of g.regions) {
      const catchUp = clamp(Math.log10(40000 / Math.max(500, r.wealth)), 0, 2) * 0.012 * (r.stability / 60);
      r.wealth *= 1 + WEALTH_GROWTH + catchUp - Math.max(0, g.warming - 2) * 0.004;
    }
    g.history.push({ week: w.week, population: Math.round(g.population), tension: Math.round(g.tension), technology: Math.round(g.technology), warming: g.warming });
    if (g.history.length > HISTORY_MAX) g.history.splice(1, 1);
  }
  const mark = Math.floor(g.population / MILESTONE);
  if (mark > Math.floor(before / MILESTONE) && !g.history.some((h) => h.population >= mark * MILESTONE)) {
    addEvent(w, { kind: 'society', title: `${mark} Milliarden Menschen`, text: `Auf der Erde leben nun mehr als ${mark} Milliarden Menschen.`, who: [], importance: 30, valence: 5 });
  }
}

/** Folge einer Massenhandlung auf die Weltbevölkerung; liefert die tatsächliche Opferzahl. */
export function populationLoss(w: World, amount: number, regionKey: string | null): number {
  const g = w.globe;
  const hit = g.regions.filter((r) => !regionKey || r.key === regionKey);
  const there = hit.reduce((s, r) => s + r.population, 0);
  const dead = Math.round(Math.min(Math.max(0, amount || 0), there));
  if (dead <= 0) return 0;
  const share = dead / there;
  const worldShare = dead / g.population;
  for (const r of hit) {
    r.population *= 1 - share;
    r.stability = clamp(r.stability - Math.min(70, Math.sqrt(share) * 80));
    r.wealth *= 1 - share * 0.5;
  }
  g.population = total(g);
  g.tension = clamp(g.tension + Math.min(60, Math.sqrt(worldShare) * 90));
  if (share >= 0.001) addCrisis({ w } as Ctx, 'aftermath', 'Nachwirkungen eines Massensterbens', Math.sqrt(share) * 100, WEEKS * (1 + share * 10), hit.map((r) => r.key));
  return dead;
}
