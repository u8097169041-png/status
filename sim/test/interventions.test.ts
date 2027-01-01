import { describe, expect, it } from 'vitest';
import { ctxOf } from '../engine/core';
import { applyIntervention, FATE_KEYS, FATE_LABEL } from '../engine/interventions';
import { lifeTick } from '../engine/life/index';
import { createWorld } from '../engine/setup';
import { SKILLS, TRAITS, VALUES, type PersonDraft, type World } from '../engine/types';

function draft(key: string, age: number, extra: Partial<PersonDraft> = {}): PersonDraft {
  const fill = <T extends string>(keys: readonly T[], v: number) => Object.fromEntries(keys.map((k) => [k, v])) as Record<T, number>;
  return {
    key, name: `${key} Muster`, gender: 'female', age, bio: '', traits: fill(TRAITS, 50), values: fill(VALUES, 50), skills: fill(SKILLS, 30), state: {}, basePower: 20, reputation: 50, money: 5000,
    occupation: age < 18 ? 'pupil' : 'employed', jobTitle: null, jobLevel: null, educationLevel: 'vocational', orientation: 'hetero', goals: [], conditions: [], evidence: [], pinned: ['money'], ...extra,
  };
}
const make = (seed = 1): World => createWorld({ name: 't', description: '', people: [draft('Ada', 30), draft('Ben', 33, { gender: 'male' }), draft('Kim', 10, { educationLevel: 'none' })], relations: [], orgs: [], source: 'rules' }, seed);

describe('Eingriffe', () => {
  it('führt jedes Schicksal ohne Fehler aus und antwortet', () => {
    for (const key of FATE_KEYS) {
      for (const idx of [0, 2]) {
        const w = make(3);
        const msg = applyIntervention(w, { type: 'fate', key, who: w.order[idx]!, other: FATE_LABEL[key].needsOther ? w.order[1] : undefined });
        expect(msg.length, key).toBeGreaterThan(5);
        const p = w.people[w.order[idx]!]!;
        expect(Number.isFinite(p.money + p.power + p.reputation + p.state.mood), key).toBe(true);
      }
    }
  });
  it('lehnt Unmögliches höflich ab', () => {
    const w = make();
    const [ada, , kim] = w.order as [string, string, string];
    const before = w.events.length;
    expect(applyIntervention(w, { type: 'fate', key: 'pregnancy', who: kim })).toMatch(/minderjährig/);
    expect(applyIntervention(w, { type: 'fate', key: 'fallInLove', who: ada, other: kim })).toMatch(/nicht möglich|keine Romanze/);
    expect(applyIntervention(w, { type: 'relation', a: ada, b: kim, kind: 'partner' })).toMatch(/nicht möglich/);
    expect(w.events.length).toBe(before);
    applyIntervention(w, { type: 'fate', key: 'death', who: ada });
    expect(applyIntervention(w, { type: 'fate', key: 'lottery', who: ada })).toMatch(/lebt nicht mehr/);
  });
  it('setzt Werte, Ziele, Machtquellen und neue Personen', () => {
    const w = make();
    const id = w.order[0]!;
    const p = w.people[id]!;
    const power = p.power;
    applyIntervention(w, { type: 'set', who: id, field: 'basePower', value: 90 });
    expect(p.basePower).toBe(90);
    expect(p.power).toBeGreaterThan(power + 40);
    applyIntervention(w, { type: 'set', who: id, field: 'traits.intelligence', value: 300 });
    expect(p.traits.intelligence).toBe(100);
    applyIntervention(w, { type: 'goal', who: id, kind: 'custom', label: 'Die Welt sehen' });
    expect(p.goals.some((g) => g.fixed && g.label === 'Die Welt sehen')).toBe(true);
    applyIntervention(w, { type: 'addPower', who: id, kind: 'machines', label: 'Roboter', might: 5000 });
    expect(p.powers).toHaveLength(1);
    applyIntervention(w, { type: 'removePower', who: id, powerId: p.powers[0]!.id });
    expect(p.powers).toHaveLength(0);
    applyIntervention(w, { type: 'addPerson', draft: draft('Neu', 25), relations: [{ other: id, kind: 'friend', affection: 40, trust: 50, fear: 0 }] });
    expect(w.order).toHaveLength(4);
    expect(w.events.filter((e) => e.kind === 'intervention').length).toBeGreaterThanOrEqual(5);
  });
  it('gesteuerte Personen bekommen keine Stelle von allein', () => {
    const w = createWorld({ name: 't', description: '', people: [draft('Ada', 30, { occupation: 'unemployed' })], relations: [], orgs: [], source: 'rules' }, 2);
    const p = w.people[w.order[0]!]!;
    w.controlledId = p.id;
    for (let i = 0; i < 200; i++) { w.week++; lifeTick(ctxOf(w), p); }
    expect(p.job).toBeNull();
    expect(p.expenses).toBeGreaterThan(0);
  });
});
