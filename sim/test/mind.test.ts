import { describe, expect, it, vi } from 'vitest';
import * as globe from '../engine/globe/index';
import { derivePower } from '../engine/mind/index';
import { createWorld } from '../engine/setup';
import { run, tick } from '../engine/sim';
import { ensureRel } from '../engine/core';
import { NEEDS, SKILLS, STATES, TRAITS, VALUES, type Person, type PersonDraft, type Trait, type Value, type World } from '../engine/types';

type Opt = Partial<Omit<PersonDraft, 'traits' | 'values'>> & { traits?: Partial<Record<Trait, number>>; values?: Partial<Record<Value, number>> };
const fill = <K extends string>(keys: readonly K[], o: Partial<Record<K, number>> = {}) => Object.fromEntries(keys.map((k) => [k, o[k] ?? 50])) as Record<K, number>;
const draft = (key: string, o: Opt = {}): PersonDraft => ({
  key, name: `${key} Test`, gender: 'female', age: 35, bio: '', skills: fill(SKILLS), state: {}, basePower: 20, reputation: 50, money: 5000, occupation: 'employed',
  jobTitle: null, jobLevel: null, educationLevel: 'middle', orientation: 'hetero', goals: [], conditions: [], evidence: [], pinned: [], ...o,
  traits: fill(TRAITS, o.traits), values: fill(VALUES, o.values),
});

interface Setup { boss?: Opt; worker?: Opt; oversight?: number }
/** Eine Firma: Chefin, eine Untergebene und drei Kolleginnen. */
function firm(seed: number, o: Setup = {}): { w: World; boss: Person; me: Person } {
  const people = [
    draft('boss', { basePower: 75, money: 200000, ...o.boss }), draft('me', { basePower: 10, ...o.worker }),
    draft('c1'), draft('c2'), draft('c3'),
  ];
  const w = createWorld({ name: 't', description: '', people, relations: [], source: 'rules', orgs: [{ name: 'Werk', kind: 'company', leaderKey: 'boss', oversight: o.oversight ?? 45, memberKeys: ['me', 'c1', 'c2', 'c3'] }] }, seed);
  const ids = w.order;
  for (const a of ids) for (const b of ids) if (a < b) ensureRel(w, a, b, 'colleague', { affection: 15, trust: 45, familiarity: 45 });
  for (const b of ids.slice(1)) {
    Object.assign(ensureRel(w, b, ids[0]!), { kind: 'boss', affection: 0, trust: 35, familiarity: 50 });
    Object.assign(ensureRel(w, ids[0]!, b), { kind: 'subordinate', affection: 0, familiarity: 50 });
  }
  return { w, boss: w.people[ids[0]!]!, me: w.people[ids[1]!]! };
}
const ABUSE = ['mind.control', 'mind.exploit', 'mind.intimidate', 'mind.sideline', 'mind.silence', 'mind.bendRules', 'mind.favor'];

/** Zählt Handlungen einer Person über viele Seeds. */
function tally(seeds: number, weeks: number, who: 'boss' | 'me', o: Setup, prep?: (x: ReturnType<typeof firm>) => void) {
  const count: Record<string, number> = {};
  let total = 0;
  for (let s = 1; s <= seeds; s++) {
    const x = firm(s, o);
    prep?.(x);
    const p = x[who];
    for (let i = 0; i < weeks; i++) {
      tick(x.w);
      for (const d of p.decisions) if (d.week === x.w.week) { count[d.action] = (count[d.action] ?? 0) + 1; total++; }
    }
  }
  const share = (...keys: string[]) => keys.reduce((a, k) => a + (count[k] ?? 0), 0) / Math.max(1, total);
  return { count, total, share };
}

const GOOD: Opt = { traits: { honesty: 88, empathy: 85, agreeableness: 70 }, values: { fairness: 85, benevolence: 85, power: 30 } };
const BAD: Opt = { traits: { honesty: 15, empathy: 20, agreeableness: 30 }, values: { fairness: 20, benevolence: 20, power: 85 } };
/** Die Untergebene wird von Anfang an schlecht behandelt. */
const oppress = ({ w, boss, me }: ReturnType<typeof firm>) => {
  Object.assign(ensureRel(w, me.id, boss.id), { fear: 45, grievance: 70, affection: -45, trust: 5 });
  boss.flags['mind.abuse'] = 3;
};

describe('Macht', () => {
  const bad = tally(12, 52, 'boss', { boss: BAD });
  const good = tally(12, 52, 'boss', { boss: GOOD });
  it('unehrliche Mächtige nutzen Macht deutlich öfter aus als ehrliche', () => {
    expect(bad.share(...ABUSE)).toBeGreaterThan(0.12);
    expect(bad.share(...ABUSE)).toBeGreaterThan(good.share(...ABUSE) * 3);
    expect(good.share('mind.protect', 'mind.listen', 'mind.share', 'mind.bind')).toBeGreaterThan(bad.share('mind.protect', 'mind.listen', 'mind.share', 'mind.bind'));
  });
  it('Kontrolle von außen bremst Missbrauch', () => {
    const free = tally(12, 52, 'boss', { boss: BAD, oversight: 5 });
    const watched = tally(12, 52, 'boss', { boss: BAD, oversight: 95 });
    expect(free.share(...ABUSE)).toBeGreaterThan(watched.share(...ABUSE) * 1.25);
  });
});

describe('Auswege', () => {
  const clever = tally(30, 40, 'me', { boss: BAD, worker: { traits: { intelligence: 85, conscientiousness: 70, impulsivity: 20, courage: 55 } } }, oppress);
  const rash = tally(30, 40, 'me', { boss: BAD, worker: { traits: { intelligence: 25, conscientiousness: 35, impulsivity: 85, courage: 60 } } }, oppress);
  const plan = ['mind.ally', 'mind.gather', 'mind.skillUp', 'life.learn'];
  const burst = ['mind.revolt', 'mind.flee'];
  it('kluge Schwache planen, impulsive schlagen los oder laufen weg', () => {
    expect(clever.share(...plan)).toBeGreaterThan(rash.share(...plan) * 1.25);
    expect(rash.share(...burst)).toBeGreaterThan(clever.share(...burst));
    expect(clever.share(...plan)).toBeGreaterThan(0.08);
  });
});

describe('Stabilität', () => {
  it('Werte laufen nicht gegen die Ränder, Begründungen sind vorhanden', () => {
    const sums = { mood: 0, stress: 0, selfEsteem: 0, energy: 0 };
    let n = 0;
    for (let s = 1; s <= 6; s++) {
      const { w } = firm(s, { boss: s % 2 ? BAD : GOOD });
      run(w, 52 * 6);
      for (const p of Object.values(w.people)) {
        for (const k of STATES) expect(Number.isFinite(p.state[k])).toBe(true);
        for (const k of NEEDS) expect(p.needs[k]).toBeGreaterThan(0);
        for (const k of Object.keys(sums) as (keyof typeof sums)[]) sums[k] += p.state[k];
        n++;
        expect(p.decisions.length).toBeLessThanOrEqual(40);
        for (const d of p.decisions) {
          expect(d.reasons.length).toBeLessThanOrEqual(5);
          expect(d.reasons.length).toBeGreaterThan(0);
          expect(d.label).not.toMatch(/\{|undefined/);
          for (const r of d.reasons) expect(r.label).not.toMatch(/\{|undefined|mind\./);
        }
      }
      for (const e of w.events) expect(e.title + e.text).not.toMatch(/\{|undefined/);
    }
    for (const v of Object.values(sums)) { expect(v / n).toBeGreaterThan(20); expect(v / n).toBeLessThan(80); }
  });
  it('gleicher Seed, gleicher Verlauf', () => {
    const a = firm(7, { boss: BAD });
    const b = firm(7, { boss: BAD });
    run(a.w, 104);
    run(b.w, 104);
    const strip = (w: World) => JSON.stringify([w.people, w.relations, w.events]);
    expect(strip(a.w)).toBe(strip(b.w));
  });
  it('ist schnell genug', () => {
    const people = Array.from({ length: 30 }, (_, i) => draft(`p${i}`, { age: 8 + i * 2 }));
    const w = createWorld({ name: 't', description: '', people, relations: [], orgs: [], source: 'rules' }, 3);
    for (const a of w.order) for (const b of w.order) if (a < b) ensureRel(w, a, b, 'acquaintance', { affection: 20, trust: 50 });
    const t = performance.now();
    run(w, 52);
    expect(performance.now() - t).toBeLessThan(900); // Ziel < 400 ms, Spielraum für belastete Rechner
  });
});

describe('Machtzahl und Selbstspielen', () => {
  const army = (x: ReturnType<typeof firm>) => {
    oppress(x);
    x.boss.powers = [{ id: 'm1', kind: 'machines', label: 'Tausende gehorsame Kampfroboter', might: 1e6, reliability: 80, sinceWeek: 0 }];
    x.boss.might = { total: 1e6, parts: [{ label: 'Roboter', kind: 'machines', value: 1e6 }] };
  };
  it('eine gewaltige Machtzahl ergibt hohe Macht auch ohne Amt', () => {
    const { w, me } = firm(1);
    const before = derivePower(w, me);
    me.might = { total: 1e9, parts: [] };
    expect(before).toBeLessThan(50);
    expect(derivePower(w, me)).toBeGreaterThan(90);
  });
  it('gegen Übermacht: kaum offener Aufstand, dafür List und Sabotage', () => {
    const smart: Opt = { traits: { intelligence: 80, courage: 70 } };
    const normal = tally(20, 30, 'me', { boss: BAD, worker: smart }, oppress);
    const robots = tally(20, 30, 'me', { boss: BAD, worker: smart }, (x) => { army(x); vi.spyOn(globe, 'computeMight').mockImplementation((_w, p) => (p.id === x.boss.id ? x.boss.might : { total: 1, parts: [] })); });
    vi.restoreAllMocks();
    expect(robots.share('mind.revolt')).toBeLessThan(Math.max(0.01, normal.share('mind.revolt') * 0.6));
    expect(robots.count['mind.sabotagePower'] ?? 0).toBeGreaterThan(0);
  });
  it('wer Machtquellen hat, baut sie aus; ohne nicht', () => {
    const x = firm(2, { boss: BAD });
    army(x);
    run(x.w, 104);
    expect(x.boss.decisions.concat().some((d) => d.action === 'mind.growPower')).toBe(true);
    expect(x.w.people[x.w.order[2]!]!.decisions.some((d) => d.action === 'mind.growPower')).toBe(false);
  });
  it('gespielte Personen entscheiden nicht selbst und bekommen keine neuen Ziele, fühlen aber weiter', () => {
    const { w, me } = firm(3);
    w.controlledId = me.id;
    const goals = me.goals.length;
    const mood = me.state.mood;
    run(w, 60);
    expect(me.decisions.length).toBe(0);
    expect(me.goals.length).toBeLessThanOrEqual(goals);
    expect(me.state.mood).not.toBe(mood);
  });
});
