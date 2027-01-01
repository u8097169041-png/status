import { describe, expect, it } from 'vitest';
import { validateNews } from '../ai/director';
import { applyWorldNews, createWorld, parseWorldText, run } from '../engine/index';
import { exportWorld, importWorld } from '../ui/storage';

const make = (seed: number, text = 'Anna ist 50 und Bundeskanzlerin von Deutschland.') => createWorld(parseWorldText(text, seed), seed);

describe('Länder', () => {
  it('erleben über Jahrzehnte Wahlen, Kriege, Frieden und Geschichten, ohne zu entgleisen', () => {
    const titles: string[] = [];
    for (const seed of [1, 2, 3]) {
      const w = make(seed);
      run(w, 20 * 52);
      titles.push(...w.events.map((e) => e.title));
      for (const n of w.politics!.nations) for (const v of [n.approval, n.stability, n.economy]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); }
      expect(w.politics!.wars.length).toBeLessThanOrEqual(8);
      expect(w.globe.population).toBeGreaterThan(7e9);
    }
    for (const start of ['Wahl in', 'Krieg:', 'Waffenruhe']) expect(titles.some((t) => t.startsWith(start))).toBe(true);
  }, 30_000);
  it('wendet KI-Nachrichten nur geprüft und begrenzt an', () => {
    const w = make(4);
    const pl = () => w.politics!.nations.find((n) => n.key === 'PL')!;
    const before = pl().stability;
    const news = validateNews({ news: [{ title: 'Beben in Polen', text: 'Viele Häuser stürzen ein.', nations: [{ key: 'PL', stability: -999 }, { key: 'XX', stability: 5 }], war: ['RU', 'PL'] }, { title: '', text: 'x' }] });
    expect(news).toHaveLength(1);
    applyWorldNews(w, news[0]!);
    expect(before - pl().stability).toBeLessThanOrEqual(25);
    expect(w.politics!.wars).toHaveLength(1);
  });
  it('bleiben gespeichert und entstehen in älteren Welten neu', () => {
    const w = make(5);
    run(w, 52);
    expect(importWorld(exportWorld(w)).politics).toEqual(w.politics);
    delete w.politics;
    run(w, 1);
    expect(w.politics!.nations.length).toBeGreaterThan(25);
  });
});
