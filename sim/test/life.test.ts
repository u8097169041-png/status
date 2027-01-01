import { describe, expect, it } from 'vitest';
import { age, ctxOf, living } from '../engine/core';
import { expectedGrade, lifeTick, macroTick, matchJob } from '../engine/life/index';
import { createWorld, emptyWorld, addPersonFromDraft } from '../engine/setup';
import { SKILLS, TRAITS, VALUES, type PersonDraft, type World, type WorldDraft } from '../engine/types';

export function draft(key: string, a: number, extra: Partial<PersonDraft> = {}, traits: Partial<PersonDraft['traits']> = {}): PersonDraft {
  const fill = <T extends string>(keys: readonly T[], v: number) => Object.fromEntries(keys.map((k) => [k, v])) as Record<T, number>;
  return {
    key, name: `${key} Muster`, gender: 'female', age: a, bio: '', traits: { ...fill(TRAITS, 50), ...traits }, values: fill(VALUES, 50), skills: fill(SKILLS, 30), state: {}, basePower: 10,
    reputation: 50, money: 0, occupation: a < 6 ? 'infant' : a < 18 ? 'pupil' : 'employed', jobTitle: null, jobLevel: null, educationLevel: 'none', orientation: 'hetero', goals: [], conditions: [],
    evidence: [], pinned: [], ...extra,
  };
}
function world(seed: number, people: PersonDraft[], relations: WorldDraft['relations'] = [], orgs: WorldDraft['orgs'] = []): World {
  return createWorld({ name: 't', description: '', people, relations, orgs, source: 'rules' }, seed);
}
/** nur das Lebensmodul simulieren */
function live(w: World, weeks: number, each?: (w: World) => void) {
  for (let i = 0; i < weeks; i++) {
    const c = ctxOf(w);
    w.week++;
    macroTick(c);
    for (const p of living(w)) lifeTick(c, p);
    each?.(w);
  }
}
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

describe('Berufe', () => {
  it('ordnet Freitext zu', () => {
    expect(matchJob('Krankenschwester')?.key).toBe('nurse');
    expect(matchJob('König von Nordland')?.key).toBe('king');
    expect(matchJob('Mafiaboss')?.key).toBe('mafiaboss');
    expect(matchJob('Grundschullehrerin')?.key).toBe('teacher');
    expect(matchJob('xyzzy')).toBeNull();
  });
});

describe('Schule', () => {
  const grades = (int: number) => Array.from({ length: 60 }, (_, s) => {
    const w = world(s + 1, [draft('a', 9, {}, { intelligence: int })]);
    live(w, 52);
    return w.people[w.order[0]!]!.education.grade;
  });
  it('Noten folgen der Intelligenz', () => {
    const [lo, mid, high] = [mean(grades(20)), mean(grades(50)), mean(grades(85))];
    expect(lo).toBeGreaterThan(4.2);
    expect(mid).toBeGreaterThan(2.8);
    expect(mid).toBeLessThan(3.5);
    expect(high).toBeLessThan(2.1);
    const w = world(1, [draft('a', 9)]);
    expect(expectedGrade(w, w.people[w.order[0]!]!).grade).toBeGreaterThan(2.5);
  });
});

describe('Lebensläufe', () => {
  const runs = Array.from({ length: 150 }, (_, s) => {
    const rnd = ctxOf(emptyWorld('x', s * 7 + 3)).rng;
    const t = Object.fromEntries(TRAITS.map((k) => [k, Math.max(5, Math.min(95, Math.round(rnd.normal(50, 15))))]));
    const w = world(s + 100, [draft('a', 6, { gender: s % 2 ? 'male' : 'female' }, t)]);
    const p = w.people[w.order[0]!]!;
    let studied = false, jobless = 0, workforce = 0, broken = false, atRest = 0;
    live(w, 52 * 105, () => {
      if (p.education.track === 'university') studied = true;
      if (!p.alive) return;
      const a = age(w, p);
      if (a >= 25 && a < 62) { workforce++; if (p.occupation === 'unemployed') jobless++; }
      if (a >= 65 && !atRest) atRest = p.money;
      if (!Number.isFinite(p.money + p.income + p.state.health + p.state.mood + p.education.grade)) broken = true;
    });
    return { p, studied, jobless, workforce, broken, atRest, died: p.death ? age(w, p) : 106 };
  });
  const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
  it('bleibt endlich', () => expect(runs.some((r) => r.broken)).toBe(false));
  it('Lebenserwartung', () => {
    const med = sorted(runs.map((r) => r.died))[75]!;
    expect(med).toBeGreaterThan(74);
    expect(med).toBeLessThan(88);
  });
  it('Studienquote und Arbeitslosigkeit', () => {
    const study = runs.filter((r) => r.studied).length / runs.length;
    const un = runs.reduce((s, r) => s + r.jobless, 0) / runs.reduce((s, r) => s + r.workforce, 0);
    console.log('Studium', study.toFixed(2), 'arbeitslos', un.toFixed(3));
    expect(study).toBeGreaterThan(0.3);
    expect(study).toBeLessThan(0.65);
    expect(un).toBeGreaterThan(0.02);
    expect(un).toBeLessThan(0.14);
  });
  it('Vermögen bleibt plausibel', () => {
    const m = sorted(runs.filter((r) => r.died > 65).map((r) => r.atRest));
    console.log('Vermögen mit 65', m[Math.floor(m.length * 0.1)], m[Math.floor(m.length * 0.5)], m[Math.floor(m.length * 0.9)], 'Median Tod', sorted(runs.map((r) => r.died))[75]);
    expect(m[Math.floor(m.length * 0.5)]!).toBeGreaterThan(15000);
    expect(m[Math.floor(m.length * 0.5)]!).toBeLessThan(450000);
    expect(m[m.length - 1]!).toBeLessThan(5_000_000);
  });
});

describe('Familie und Macht', () => {
  const pair = (seed: number) => world(seed, [draft('m', 28, { jobTitle: 'Lehrerin' }), draft('v', 30, { gender: 'male', jobTitle: 'Tischler' })], [{ a: 'm', b: 'v', kind: 'spouse', affection: 70, trust: 70, fear: 0, note: '' }]);
  it('Paare bekommen Kinder mit gemischten Anlagen', () => {
    let births = 0;
    for (let s = 1; s <= 30; s++) {
      const w = pair(s);
      live(w, 52 * 10);
      births += w.order.filter((i) => w.people[i]!.origin === 'born').length;
    }
    expect(births / 30).toBeGreaterThan(0.6);
    expect(births / 30).toBeLessThan(2.6);
  });
  it('Nachfolge beim Tod eines Königs', () => {
    const w = world(5, [draft('k', 100, { occupation: 'ruler', jobTitle: 'König', basePower: 95 }), draft('s', 30, {})], [{ a: 's', b: 'k', kind: 'parent', affection: 50, trust: 50, fear: 0, note: '' }], [{ name: 'Reich', kind: 'realm', leaderKey: 'k', oversight: 5, memberKeys: ['s'] }]);
    const [k, s] = w.order.map((i) => w.people[i]!);
    k!.childIds = [s!.id]; s!.parentIds = [k!.id];
    live(w, 52 * 6);
    expect(k!.alive).toBe(false);
    expect(Object.values(w.orgs)[0]!.leaderId).toBe(s!.id);
    expect(s!.occupation).toBe('ruler');
  });
  it('ist deterministisch', () => {
    const a = pair(9), b = pair(9);
    live(a, 800); live(b, 800);
    const strip = (w: World) => JSON.stringify({ ...w, id: '', createdAt: '', updatedAt: '' });
    expect(strip(a)).toBe(strip(b));
  });
  it('lässt neue Personen nachträglich zu', () => {
    const w = pair(3);
    addPersonFromDraft(w, draft('x', 44, { occupation: 'retired' }));
    live(w, 100);
    expect(w.order.length).toBeGreaterThan(2);
  });
});
