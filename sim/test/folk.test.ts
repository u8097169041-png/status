import { describe, expect, it } from 'vitest';
import { areaPopulation, areasOf, createWorld, mean, parseWorldText, play, run, setPolicy, takeControl } from '../engine/index';
import type { World } from '../engine/types';
import { exportWorld, importWorld } from '../ui/storage';

const make = (text: string) => createWorld(parseWorldText(text, 3), 3);
const byName = (w: World, n: string) => Object.values(w.people).find((p) => p.firstName === n)!;
const humans = (w: World) => w.folk!.areas.reduce((s, a) => s + areaPopulation(w, a), 0);

describe('Volk in Gruppen', () => {
  it('deckt die ganze Menschheit genau einmal mit je fünf Gruppen ab', () => {
    const w = make('Anna ist 50 und Bundeskanzlerin von Deutschland.');
    run(w, 104);
    expect(humans(w) / w.globe.population).toBeCloseTo(1, 6);
    for (const a of w.folk!.areas) {
      expect(a.groups).toHaveLength(5);
      expect(a.groups.reduce((s, g) => s + g.share, 0)).toBeCloseTo(1, 6);
    }
  });
  it('gibt einer Kanzlerin rund 84 Millionen Menschen, Befehle wirken je Gruppe verschieden', () => {
    const w = make('Anna ist 50 und Bundeskanzlerin von Deutschland.');
    const anna = byName(w, 'Anna');
    const [land] = areasOf(w, anna.id);
    expect(areaPopulation(w, land!)).toBeGreaterThan(75e6);
    expect(areaPopulation(w, land!)).toBeLessThan(95e6);
    takeControl(w, anna.id);
    const before = land!.groups.map((g) => g.support);
    play(w, { text: 'Ich senke die Steuern.', to: null });
    const diff = land!.groups.map((g, i) => g.support - before[i]!);
    expect(new Set(diff.map(Math.round)).size).toBeGreaterThan(1);
    expect(mean(land!, 'support')).toBeGreaterThan(before.reduce((s, x) => s + x, 0) / 5 - 1);
  });
  it('unterstellt einem Weltherrscher alle Menschen', () => {
    const w = make('Zor ist 40 und Herrscher über die ganze Welt.');
    run(w, 8);
    const ruled = areasOf(w, byName(w, 'Zor').id).reduce((s, a) => s + areaPopulation(w, a), 0);
    expect(ruled / w.globe.population).toBeGreaterThan(0.99);
  });
  it('überlebt Export und Import, auch ältere Welten ohne Volk', () => {
    const w = make('Anna ist 50 und Bundeskanzlerin von Deutschland.');
    setPolicy(w, byName(w, 'Anna').id, { tax: 10 });
    expect(importWorld(exportWorld(w)).folk).toEqual(w.folk);
    delete w.folk;
    const old = importWorld(exportWorld(w));
    run(old, 4);
    expect(old.folk!.areas.length).toBeGreaterThanOrEqual(10);
  });
});
