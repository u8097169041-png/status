import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGlobe } from '../engine/globe/index';
import { NEEDS, SKILLS, STATES, TRAITS, VALUES, type Person, type World } from '../engine/types';
import { deleteWorld, exportWorld, importWorld, isPersistent, listWorlds, loadWorld, memoryKv, saveWorld, useKv } from '../ui/storage';

const rec = (keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, 50])) as never;
function person(id: string): Person {
  return {
    id, name: 'Mara Sommer', firstName: 'Mara', gender: 'female', birthWeek: -832, origin: 'user', bio: 'Schülerin', seed: 7, color: 0, alive: true, death: null,
    traits: rec(TRAITS), state: rec(STATES), needs: rec(NEEDS), values: rec(VALUES), skills: rec(SKILLS), power: 20, basePower: 20, might: { total: 1, parts: [] }, powers: [], reputation: 50, money: 10, income: 0, expenses: 0,
    occupation: 'pupil', job: null, education: { level: 'primary', track: 'middle', field: null, grade: 3, year: 10, progress: 0, orgId: null, finalGrade: null },
    orgIds: [], conditions: [], partnerId: null, parentIds: [], childIds: [], orientation: 'hetero', pregnancy: null, prisonUntil: null,
    goals: [], memories: [], decisions: [], habits: {}, flags: { 'mind.x': 1 }, history: [],
  };
}
function world(id = 'w1'): World {
  const edge = (a: string, b: string) => ({ a, b, kind: 'friend' as const, role: null, affection: 10, trust: 40, respect: 50, fear: 0, attraction: 0, familiarity: 30, grievance: 0, debt: 0, lastContact: 0, sinceWeek: 0 });
  return {
    version: 1, id, name: 'Testwelt', description: '', createdAt: '2027-01-01T00:00:00Z', updatedAt: '2027-01-01T00:00:00Z', seed: 1, rng: 1, week: 0, startYear: 2027,
    settings: { chance: 1, newcomers: true, maxPeople: 40 }, economy: { phase: 'normal', phaseUntil: 80, unemployment: 6, inflation: 2, priceIndex: 1 },
    people: { p1: person('p1'), p2: person('p2') }, order: ['p1', 'p2'], relations: { 'p1>p2': edge('p1', 'p2') }, orgs: {},
    events: [{ id: 3, week: 0, kind: 'life', title: 'Start', text: 'Es beginnt.', who: ['p1'], importance: 30, valence: 0 }], nextId: 4, history: [],
    globe: createGlobe(2027), controlledId: null, scene: [],
  };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
const edit = (f: (w: Loose) => void) => { const w = JSON.parse(exportWorld(world())); f(w); return JSON.stringify(w); };

beforeEach(() => useKv(memoryKv()));
afterEach(() => useKv(null));

describe('Ablage', () => {
  it('speichert, listet nach Datum, lädt und löscht', async () => {
    await saveWorld(world('a'));
    await saveWorld({ ...world('b'), updatedAt: '2027-02-01T00:00:00Z' });
    const metas = await listWorlds();
    expect(metas.map((m) => m.id)).toEqual(['b', 'a']);
    expect(metas[0]!.people[0]).toEqual({ name: 'Mara Sommer', gender: 'female', seed: 7, age: 16 });
    const loaded = (await loadWorld('a'))!;
    expect(loaded).toEqual(world('a'));
    loaded.name = 'x';
    expect((await loadWorld('a'))!.name).toBe('Testwelt');
    await deleteWorld('a');
    expect(await loadWorld('a')).toBeNull();
    expect(isPersistent()).toBe(false);
  });
  it('fällt ohne IndexedDB auf den Arbeitsspeicher zurück', async () => {
    useKv(null);
    await saveWorld(world('a'));
    expect(await listWorlds()).toHaveLength(1);
    expect(isPersistent()).toBe(false);
  });
  it('meldet vollen Speicher verständlich', async () => {
    useKv({ ...memoryKv(), write: async () => { throw Object.assign(new Error('x'), { name: 'QuotaExceededError' }); } });
    await expect(saveWorld(world())).rejects.toThrow(/Speicher des Browsers ist voll/);
  });
  it('lädt ältere Stände mit fehlenden Feldern und weist neuere verständlich ab', async () => {
    const kv = memoryKv();
    useKv(kv);
    const old = world() as Loose;
    delete old.people.p1.flags;
    delete old.people.p1.traits.courage;
    old.people.p1.state.mood = NaN;
    await kv.write([{ store: 'data', key: 'w1', value: old }]);
    const w = (await loadWorld('w1'))!;
    expect(w.people.p1!.flags).toEqual({});
    expect(w.people.p1!.traits.courage).toBe(50);
    expect(w.people.p1!.state.mood).toBe(50);
    await kv.write([{ store: 'data', key: 'w2', value: { ...world(), version: 2 } }]);
    await expect(loadWorld('w2')).rejects.toThrow(/neueren Version/);
  });
});

describe('Neue Felder', () => {
  const strip = () => {
    const w = world() as Loose;
    delete w.globe; delete w.scene; delete w.controlledId; delete w.people.p1.powers; delete w.people.p1.might;
    return w;
  };
  it('werden beim Laden und Importieren alter Stände ergänzt', async () => {
    const kv = memoryKv();
    useKv(kv);
    await kv.write([{ store: 'data', key: 'w1', value: strip() }]);
    for (const w of [(await loadWorld('w1'))!, importWorld(JSON.stringify(strip()))]) {
      expect(w.controlledId).toBeNull();
      expect(w.scene).toEqual([]);
      expect(w.globe.population).toBeGreaterThan(1e9);
      expect(w.people.p1!.powers).toEqual([]);
      expect(w.people.p1!.might.total).toBeGreaterThan(0);
    }
  });
  it('erhält zusätzliche Felder der Regionen', async () => {
    const kv = memoryKv();
    useKv(kv);
    const w = world() as Loose;
    w.globe.regions = [{ key: 'eu', name: 'Europa', population: 7e8, fertility: 1.5, lifeExpectancy: 80, wealth: 30_000, stability: 70, war: 5, y: 1, a: 2, m: 3, o: 4, calm: 70, fertGoal: 1.6 }];
    await kv.write([{ store: 'data', key: 'w1', value: w }]);
    for (const x of [(await loadWorld('w1'))!, importWorld(exportWorld(w))]) expect(x.globe.regions[0]).toEqual(w.globe.regions[0]);
  });
  it('behalten Szene und Kontrolle und weisen Unsinn ab', () => {
    const w = world();
    w.controlledId = 'p1';
    w.scene = [{ id: 9, week: 0, kind: 'say', who: 'p1', to: ['p2'], text: 'Hallo.', byUser: true }];
    expect(importWorld(exportWorld(w)).scene).toEqual(w.scene);
    expect(() => importWorld(edit((x) => { x.controlledId = 'p9'; }))).toThrow(/Parallelleben/);
    expect(() => importWorld(edit((x) => { x.scene = [{ id: 1 }]; }))).toThrow(/Parallelleben/);
  });
});

describe('Export und Import', () => {
  it('ist verlustfrei bis auf die neue Kennung', () => {
    const w = importWorld(exportWorld(world()));
    expect(w.id).not.toBe('w1');
    expect({ ...w, id: 'w1' }).toEqual(world());
  });
  it.each([
    ['kein JSON', '{"version":1,'],
    ['falscher Typ', '[]'],
    ['neuere Version', edit((w) => { w.version = 9; })],
    ['fehlendes Feld', edit((w) => { delete w.people.p1.traits.intelligence; })],
    ['NaN als null', edit((w) => { w.people.p1.money = null; })],
    ['unendliche Zahl', edit((w) => { w.week = 12345; }).replace('12345', '1e999')],
    ['Prototyp', exportWorld(world()).replace('"flags":{', '"flags":{"__proto__":{"polluted":1},')],
    ['constructor', edit((w) => { w.people.p1.habits.constructor = 1; })],
    ['Beziehung ins Leere', edit((w) => { w.relations['p1>p9'] = { ...w.relations['p1>p2'], b: 'p9' }; })],
    ['falsche Kennung', edit((w) => { w.people.p1.id = 'p7'; })],
  ])('weist ab: %s', (_n, json) => {
    expect(() => importWorld(json)).toThrow(/Parallelleben|JSON|Version/);
    expect(({} as Loose).polluted).toBeUndefined();
  });
  it('begrenzt die Größe', () => expect(() => importWorld(' '.repeat(40_000_001))).toThrow(/zu groß/));
});
