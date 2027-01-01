import { describe, expect, it } from 'vitest';
import { ctxOf } from '../engine/core';
import { clash, computeMight, createGlobe, formatMight, globeTick, populationLoss } from '../engine/globe/index';
import { UNLIMITED_MIGHT, type Person, type PowerSource, type World } from '../engine/types';
import { demoWorld } from '../viz/demoWorld';

const empty = (seed: number, startYear = 2025, chance = 1): World => {
  const w = demoWorld(0, 0);
  Object.assign(w, { seed, rng: seed, startYear, week: 0, events: [], globe: createGlobe(startYear) });
  w.settings.chance = chance;
  return w;
};
const years = (w: World, n: number) => { for (let i = 0; i < n * 52; i++) { w.week++; globeTick(ctxOf(w)); } return w; };
const adult = (w: World, id = 'p1'): Person => {
  const p = w.people[id]!;
  Object.assign(p, { birthWeek: w.week - 30 * 52, basePower: 20, reputation: 50, money: 0, job: null, powers: [], conditions: [], prisonUntil: null });
  Object.assign(p.state, { fitness: 50, health: 85 });
  p.traits.courage = 50;
  w.relations = {};
  return p;
};
const source = (might: number, kind: PowerSource['kind'] = 'machines'): PowerSource => ({ id: 'x', kind, label: 'Roboterarmee', might, reliability: 100, sinceWeek: 0 });

describe('Welt', () => {
  it('startet nahe den UN-Werten und historisch plausibel', () => {
    const g = createGlobe(2025);
    expect(g.regions.length).toBeGreaterThanOrEqual(8);
    expect(g.regions.length).toBeLessThanOrEqual(10);
    expect(g.population / 1e9).toBeCloseTo(8.2, 1);
    expect(createGlobe(1000).population / 1e9).toBeCloseTo(0.31, 1);
    expect(createGlobe(1900).population / 1e9).toBeCloseTo(1.65, 1);
  });

  it('folgt grob dem Basisverlauf und ist je Seed reproduzierbar', () => {
    const w = years(empty(1), 25);
    expect(w.globe.population / 1e9).toBeGreaterThan(9.1);
    expect(w.globe.population / 1e9).toBeLessThan(10.1);
    years(w, 34);
    expect(w.globe.population / 1e9).toBeGreaterThan(9.7);
    expect(w.globe.population / 1e9).toBeLessThan(10.9);
    expect(w.globe.history).toHaveLength(60);
    expect(years(empty(1), 59).globe).toEqual(w.globe);
    expect(years(empty(2), 59).globe.population).not.toBe(w.globe.population);
    expect(w.events.length).toBeLessThan(80);
  });

  it('rechnet 50 Jahre schnell und historisch ohne Absturz', () => {
    years(empty(3), 1);
    const t = performance.now();
    years(empty(3), 50);
    expect(performance.now() - t).toBeLessThan(250);
    const old = years(empty(4, 1200), 100);
    expect(old.globe.population).toBeGreaterThan(2e8);
    expect(old.globe.population).toBeLessThan(6e8);
  });

  it('begrenzt Verluste auf die reale Bevölkerung', () => {
    const w = empty(1);
    const europe = w.globe.regions.find((r) => r.key === 'europe')!;
    const before = europe.population;
    expect(populationLoss(w, 1e12, 'europe')).toBe(Math.round(before));
    expect(europe.population).toBeLessThan(1);
    expect(w.globe.tension).toBeGreaterThan(35);
    const rest = w.globe.population;
    expect(populationLoss(w, 1e9, null)).toBe(1e9);
    expect(w.globe.population).toBeCloseTo(rest - 1e9, -3);
    expect(populationLoss(w, -5, null)).toBe(0);
  });
});

describe('Machtzahl', () => {
  it('ordnet Körper, Amt, Besitz und Quellen ein', () => {
    const w = demoWorld(0);
    const p = adult(w);
    expect(computeMight(w, p).total).toBeCloseTo(1, 0);
    p.state.fitness = 92; p.traits.courage = 80;
    expect(computeMight(w, p).total).toBeGreaterThan(2);
    p.birthWeek = w.week - 8 * 52;
    expect(computeMight(w, p).total).toBeLessThan(1);
    adult(w);
    p.job = { title: 'Präsidentin der Vereinigten Staaten', field: 'politics', orgId: null, level: 5, salary: 1, performance: 50, satisfaction: 50, sinceWeek: 0, hours: 60 };
    expect(computeMight(w, p).total).toBeGreaterThan(1e8);
    p.prisonUntil = w.week + 52;
    expect(computeMight(w, p).total).toBeLessThan(1e8 / 5);
  });

  it('zeigt Roboterarmee, Übernatürliches und unbegrenzt', () => {
    const w = demoWorld(0);
    const p = adult(w);
    p.powers = [source(5000)];
    const m = computeMight(w, p);
    expect(m.total).toBeGreaterThan(5000);
    expect(m.parts[0]).toMatchObject({ kind: 'machines', label: 'Roboterarmee' });
    p.powers = [source(UNLIMITED_MIGHT, 'supernatural')];
    expect(computeMight(w, p).total).toBe(UNLIMITED_MIGHT);
    expect(formatMight(UNLIMITED_MIGHT, w)).toBe('unbegrenzt');
    expect(formatMight(3, w)).toContain('3 Menschen');
    expect(formatMight(5e10, w)).toContain('mehr als die ganze Menschheit');
    expect(formatMight(w.globe.population, w)).toContain('die ganze Menschheit');
  });

  it('entscheidet Kräftemessen nach Übermacht und List', () => {
    const w = demoWorld(0);
    const a = adult(w, 'p1'), b = adult(w, 'p2');
    a.traits.intelligence = b.traits.intelligence = 50;
    a.traits.conscientiousness = b.traits.conscientiousness = 50;
    expect(clash(w, a, b)).toBeCloseTo(0.5, 1);
    a.traits.intelligence = 90;
    expect(clash(w, a, b)).toBeGreaterThan(0.65);
    b.powers = [source(1000)];
    expect(clash(w, a, b)).toBeLessThan(0.05);
  });

  it('macht Übermächtige zu Herrschern und lässt Tyrannen die Welt spüren', () => {
    const w = demoWorld(0);
    const p = adult(w);
    p.powers = [source(UNLIMITED_MIGHT, 'supernatural')];
    p.state.entitlement = 90; p.traits.honesty = p.traits.empathy = p.values.fairness = p.values.benevolence = 10;
    p.might = computeMight(w, p);
    years(w, 5);
    expect(w.globe.rulerId).toBe(p.id);
    expect(w.globe.tension).toBeGreaterThan(60);
    expect(w.events.some((e) => e.title.includes('beherrscht die Welt') && e.who[0] === p.id)).toBe(true);
    expect(w.events.some((e) => e.title.startsWith('Widerstand'))).toBe(true);
  });
});
