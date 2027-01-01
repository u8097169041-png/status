import { describe, expect, it } from 'vitest';

import { age, ctxOf, living, rel, WEEKS } from '../engine/core';
import { createWorld } from '../engine/setup';
import { run } from '../engine/sim';
import { ACTIONS, canRomance, describeRelation, initSocial, reactTo, RELATION_LABEL, setRelation, socialTick } from '../engine/social/index';
import { separate } from '../engine/social/romance';
import { isPausedPair, related } from '../engine/social/rules';
import { RELATION_KINDS, TRAITS, VALUES, SKILLS, type Gender, type PersonDraft, type RelationDraft, type World, type WorldDraft } from '../engine/types';

function draft(key: string, name: string, gender: Gender, years: number, over: Partial<PersonDraft> = {}): PersonDraft {
  let h = 0;
  for (const ch of key + name) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  const val = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return 25 + (h >>> 8) % 51; };
  const rec = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, val()])) as Record<K, number>;
  return {
    key, name, gender, age: years, bio: name, traits: rec(TRAITS), values: rec(VALUES), skills: rec(SKILLS), state: {}, basePower: 20, reputation: 50, money: 3000,
    occupation: years < 6 ? 'infant' : years < 18 ? 'pupil' : 'employed', jobTitle: null, jobLevel: null, educationLevel: years < 18 ? 'primary' : 'middle',
    orientation: 'hetero', goals: [], conditions: [], evidence: [], pinned: [], ...over,
  };
}
const link = (a: string, b: string, kind: RelationDraft['kind'], affection = 50, trust = 60): RelationDraft => ({ a, b, kind, affection, trust, fear: 0, note: '' });
const world = (people: PersonDraft[], relations: RelationDraft[] = [], seed = 1, settings = {}): World => {
  const d: WorldDraft = { name: 'Test', description: '', people, relations, orgs: [], source: 'rules' };
  return createWorld(d, seed, settings);
};
/** Nur das soziale Modul simulieren */
const social = (w: World, weeks: number) => { for (let i = 0; i < weeks; i++) { w.week++; socialTick(ctxOf(w)); } };
const NAMES = ['Anna', 'Ben', 'Carla', 'David', 'Eva', 'Finn', 'Gina', 'Hannes', 'Ida', 'Jonas', 'Kira', 'Lars', 'Mia', 'Nico', 'Olga', 'Paul'];
const crowd = (n: number, ageOf: (i: number) => number, seed = 1, settings = {}) =>
  world(Array.from({ length: n }, (_, i) => draft(`k${i}`, `${NAMES[i % NAMES.length]}${i} X`, i % 2 ? 'male' : 'female', ageOf(i))), [], seed, settings);

function checkInvariants(w: World) {
  for (const p of living(w)) {
    if (p.partnerId) {
      const q = w.people[p.partnerId]!;
      expect(q.partnerId).toBe(p.id);
      expect(rel(w, p.id, q.id)!.kind).toMatch(/partner|spouse/);
      expect(canRomance(w, p, q, { established: true }) || isPausedPair(w, p, q)).toBe(true);
    }
    for (const q of living(w)) {
      const r = rel(w, p.id, q.id);
      if (!r) continue;
      expect(Math.abs(r.affection)).toBeLessThanOrEqual(100);
      const young = Math.min(age(w, p), age(w, q)) < 18;
      const old = Math.max(age(w, p), age(w, q)) >= 18;
      if (related(w, p, q) || (young && old)) expect(r.attraction).toBe(0);
      if (related(w, p, q)) expect(['partner', 'spouse', 'crush']).not.toContain(r.kind);
    }
  }
}

describe('Beziehungen setzen', () => {
  const base = () => world([draft('m', 'Mara A', 'female', 40), draft('t', 'Tom A', 'male', 42), draft('l', 'Lea A', 'female', 12), draft('n', 'Nils A', 'male', 9), draft('o', 'Olaf B', 'male', 70)]);
  it('pflegt Stammbaum und Partnerschaft', () => {
    const w = base();
    const [m, t, l, n, o] = w.order as [string, string, string, string, string];
    setRelation(w, m, t, 'spouse');
    setRelation(w, l, m, 'parent'); setRelation(w, l, t, 'parent'); setRelation(w, n, m, 'parent'); setRelation(w, m, o, 'parent');
    initSocial(ctxOf(w));
    expect(w.people[m]!.partnerId).toBe(t);
    expect(w.people[t]!.partnerId).toBe(m);
    expect(rel(w, m, l)!.kind).toBe('child');
    expect(rel(w, l, n)!.kind).toBe('sibling');
    expect(rel(w, l, o)!.kind).toBe('relative');
    const before = JSON.stringify(w.relations);
    initSocial(ctxOf(w));
    expect(JSON.stringify(w.relations)).toBe(before);
  });
  it('fängt Widersprüche ab und hält Gefühle einseitig', () => {
    const w = base();
    const [m, t, l, , o] = w.order as [string, string, string, string, string];
    setRelation(w, m, l, 'parent'); // Zwölfjährige als Mutter einer 40-Jährigen
    expect(rel(w, m, l)!.kind).toBe('child');
    setRelation(w, t, l, 'partner');
    expect(w.people[t]!.partnerId).toBeNull();
    setRelation(w, m, t, 'crush', { affection: 70 });
    expect(rel(w, m, t)!.kind).toBe('crush');
    expect(rel(w, t, m)!.kind).toBe('acquaintance');
    setRelation(w, o, t, 'enemy', { affection: -80 });
    expect(describeRelation(w, o, t)).toMatch(/Tom ist Olafs Feind/);
  });
  it('Bezeichnungen für alle Arten, genug Handlungen', () => {
    for (const k of RELATION_KINDS) expect(RELATION_LABEL[k].female).toBeTruthy();
    expect(ACTIONS.length).toBeGreaterThanOrEqual(28);
    expect(new Set(ACTIONS.map((a) => a.key)).size).toBe(ACTIONS.length);
  });
});

describe('Handlungen', () => {
  it('laufen alle ohne Fehler und wahren die Grenzen', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const w = crowd(8, (i) => [12, 15, 16, 19, 30, 33, 38, 60][i]!, seed);
      const [k, , , , mum] = w.order;
      setRelation(w, k!, mum!, 'parent');
      const c = ctxOf(w);
      for (let i = 0; i < 600; i++) {
        const me = c.rng.pick(living(w));
        const other = c.rng.pick(living(w).filter((p) => p !== me));
        const a = c.rng.pick(ACTIONS);
        const ac = { ...c, me, other, rel: rel(w, me.id, other.id) ?? null, back: rel(w, other.id, me.id) ?? null };
        if (age(w, me) < (a.minAge ?? 0) || !a.available(ac)) continue;
        expect(a.label(ac)).toBeTruthy();
        a.reasons?.(ac);
        expect(a.run(ac, []).label).toBeTruthy();
        if (i % 25 === 0) w.week++;
      }
      checkInvariants(w);
    }
  });
});

describe('Selbst spielen', () => {
  it('reactTo wirkt passend und wahrt die Grenzen', () => {
    const w = world([draft('a', 'A A', 'male', 40), draft('b', 'B B', 'female', 35), draft('k', 'K B', 'female', 12)]);
    const [a, b, k] = w.order as [string, string, string];
    expect(reactTo(w, a, b, 'kind').affection).toBeGreaterThan(0);
    expect(reactTo(w, a, b, 'threat').fear).toBeGreaterThan(0);
    expect(reactTo(w, a, b, 'apology').grievance).toBeLessThan(0);
    expect(reactTo(w, a, k, 'flirt').affection).toBeLessThan(0);
    expect(rel(w, k, a)!.attraction).toBe(0);
  });
  it('socialTick trifft keine Entscheidungen für die gespielte Person', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const w = world([draft('a', 'A A', 'female', 30), draft('b', 'B B', 'male', 32)], [link('a', 'b', 'partner', 70)], seed, { newcomers: false });
      w.controlledId = w.order[0]!;
      social(w, WEEKS * 8);
      expect(w.events.filter((e) => / heiraten$|ziehen zusammen$|beginnt eine Affäre$/.test(e.title) && e.who.includes(w.controlledId!))).toHaveLength(0);
    }
  });
});

describe('Dynamik', () => {
  it('Zuneigung bleibt gestreut, Freundschaften entstehen', () => {
    const w = crowd(16, (i) => 25 + (i % 8), 3, { newcomers: false });
    for (const a of w.order) for (const b of w.order) if (a < b) setRelation(w, a, b, 'colleague');
    social(w, WEEKS * 10);
    const vals = Object.values(w.relations).map((r) => r.affection);
    const mean = vals.reduce((s, x) => s + x, 0) / vals.length;
    expect(mean).toBeGreaterThan(-5);
    expect(mean).toBeLessThan(45);
    expect(vals.filter((x) => Math.abs(x) > 80).length / vals.length).toBeLessThan(0.08);
    expect(Object.values(w.relations).some((r) => r.kind === 'friend' || r.kind === 'bestFriend')).toBe(true);
    checkInvariants(w);
  });
  it('Freundschaft verblasst ohne Kontakt', () => {
    const w = world([draft('a', 'A A', 'female', 30), draft('b', 'B B', 'female', 31)], [], 5, { newcomers: false });
    const [a, b] = w.order as [string, string];
    setRelation(w, a, b, 'friend', { affection: 60 });
    w.people[b]!.occupation = 'prisoner';
    social(w, WEEKS * 6);
    expect(rel(w, a, b)!.affection).toBeLessThan(40);
  });
  it('Scheidungsquote plausibel, Partner stets symmetrisch', () => {
    let married = 0;
    let split = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const w = world([draft('a', `A${seed} A`, 'female', 30), draft('b', `B${seed} B`, 'male', 32)], [link('a', 'b', 'spouse', 65, 70)], seed, { newcomers: false });
      social(w, WEEKS * 25);
      married++;
      if (rel(w, w.order[0]!, w.order[1]!)!.kind !== 'spouse') split++;
      checkInvariants(w);
    }
    console.log('Scheidungsquote nach 25 Jahren', split / married);
    expect(split / married).toBeGreaterThan(0.2);
    expect(split / married).toBeLessThan(0.55);
  });
  it('Romantik-Grenzen über viele Seeds, Paare entstehen', () => {
    let couples = 0;
    let married = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const w = crowd(10, (i) => [13, 14, 15, 17, 17, 19, 24, 27, 29, 45][i]!, seed);
      for (const a of w.order) for (const b of w.order) if (a < b) setRelation(w, a, b, 'acquaintance');
      for (let y = 0; y < 12; y++) { social(w, WEEKS); checkInvariants(w); }
      couples += w.events.filter((e) => / sind ein Paar$/.test(e.title)).length;
      married += w.events.filter((e) => / heiraten$/.test(e.title)).length;
    }
    console.log('Paare, Hochzeiten in 20 Welten × 12 Jahre', couples, married);
    expect(couples).toBeGreaterThan(10);
    expect(married).toBeGreaterThan(3);
  });
  it('Neue von außen bleiben selten', () => {
    let sum = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = crowd(4, (i) => 24 + i * 3, seed);
      social(w, WEEKS * 10);
      sum += w.order.length - 4;
      checkInvariants(w);
    }
    console.log('Neue je 10 Jahre', sum / 12);
    expect(sum / 12).toBeGreaterThan(2);
    expect(sum / 12).toBeLessThan(7);
  });
  it('Trennung löst beide Seiten', () => {
    const w = world([draft('a', 'A A', 'female', 30), draft('b', 'B B', 'male', 32)], [link('a', 'b', 'spouse')]);
    const [a, b] = w.order.map((id) => w.people[id]!);
    separate(ctxOf(w), a!, b!);
    expect([a!.partnerId, b!.partnerId, rel(w, a!.id, b!.id)!.kind, rel(w, b!.id, a!.id)!.kind]).toEqual([null, null, 'ex', 'ex']);
  });
});

describe('Zusammenspiel', () => {
  it('ist deterministisch und wahrt die Grenzen in der vollen Simulation', () => {
    const go = () => { const w = crowd(12, (i) => 8 + i * 4, 9); run(w, WEEKS * 8); return w; };
    const a = go();
    const b = go();
    expect(JSON.stringify([a.relations, a.events])).toBe(JSON.stringify([b.relations, b.events]));
    checkInvariants(a);
  });
  it('Leistung: 30 Personen, ein Jahr nur Soziales', () => {
    const w = crowd(30, (i) => 10 + i * 2, 4, { newcomers: false });
    for (const a of w.order) for (const b of w.order) if (a < b) setRelation(w, a, b, 'acquaintance');
    const t0 = performance.now();
    social(w, WEEKS);
    const ms = performance.now() - t0;
    console.log('Soziales Jahr ms', Math.round(ms));
    expect(ms).toBeLessThan(250);
  });
});
