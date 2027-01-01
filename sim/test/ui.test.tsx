import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import type { PersonDraft, WorldDraft } from '../engine/types';
import { App } from '../ui/App';
import { addPerson, mergeDraft, pairs, patchPerson, removePerson, setRel } from '../ui/create/draft';
import { dateLabel, spanLabel } from '../ui/labels';
import { emptyCreate, getState, mutateWorld, setState } from '../ui/store';
import { control } from '../ui/actions';
import { mightSentence } from '../ui/world/Might';
import { UNLIMITED_MIGHT } from '../engine/types';
import { lower } from '../ui/world/NowView';
import { describeIv } from '../ui/world/names';
import { recap } from '../ui/world/recap';
import { createGlobe } from '../engine/globe/index';
import { demoWorld as bare } from '../viz/demoWorld';

/** Demowelt samt Weltbild und Machtzahlen */
const demoWorld = (years: number, count: number) => {
  const w = bare(years, count);
  w.globe ??= createGlobe(w.startYear);
  for (const p of Object.values(w.people)) { p.powers ??= []; p.might ??= { total: 1, parts: [] }; }
  return w;
};
const person = (key: string, name = key): PersonDraft => ({
  key, name, gender: 'female', age: 20, bio: '', traits: {} as PersonDraft['traits'], values: {} as PersonDraft['values'], skills: {} as PersonDraft['skills'], state: {},
  basePower: 10, reputation: 50, money: 0, occupation: 'student', jobTitle: null, jobLevel: null, educationLevel: 'upper', orientation: 'hetero', goals: [], conditions: [], evidence: [], pinned: [],
});
const draft = (...keys: string[]): WorldDraft => keys.reduce<WorldDraft | null>((d, k) => addPerson(d, person(k)), null)!;

describe('Entwurf', () => {
  it('vergibt eindeutige Schlüssel beim Zusammenführen', () => {
    const d = mergeDraft(draft('a', 'b'), setRel(draft('a'), 'a', 'a', { kind: 'friend' }));
    expect(d.people.map((p) => p.key)).toEqual(['a', 'b', 'a_2']);
    expect(d.relations[0]).toMatchObject({ a: 'a_2', b: 'a_2' });
  });
  it('hält Gegenrollen passend und entfernt Beziehungen mit der Person', () => {
    let d = setRel(draft('a', 'b'), 'a', 'b', { kind: 'boss' });
    d = setRel(d, 'b', 'a', { kind: 'subordinate' });
    d = setRel(d, 'a', 'b', { kind: 'parent' });
    expect(d.relations.find((r) => r.a === 'b')?.kind).toBe('child');
    expect(pairs(d)).toHaveLength(1);
    expect(removePerson(d, 'b').relations).toHaveLength(0);
  });
  it('merkt sich, was der Nutzer geändert hat', () => {
    expect(patchPerson(draft('a'), 'a', { age: 30 }, 'age').people[0]!.pinned).toEqual(['age']);
  });
});

describe('Texte', () => {
  it('schreibt Datum und Zeitspannen', () => {
    expect(dateLabel({ startYear: 2027 }, 52)).toBe('Januar 2028');
    expect([spanLabel(1), spanLabel(8), spanLabel(520)]).toEqual(['1 Woche', '2 Monate', '10 Jahre']);
    expect(lower('Mara Lernt', 'Mara')).toBe('lernt');
  });
  it('beschreibt Eingriffe in Worten', () => {
    const w = demoWorld(1, 3);
    expect(describeIv(w, { type: 'fate', key: 'lottery', who: 'p0' })).toBe('Lottogewinn: Mara');
    expect(describeIv(w, { type: 'set', who: 'p0', field: 'traits.intelligence', value: 70 })).toBe('Mara: Intelligenz auf 70');
  });
  it('fasst Veränderungen zusammen', () => {
    const w = demoWorld(2, 3);
    const base = { week: 0, eventId: 0, people: { p0: { ...w.people.p0!.history[0]!, mood: w.people.p0!.state.mood - 30, alive: true } } };
    const r = recap(w, base);
    expect(r.people.find((x) => x.p.id === 'p0')!.lines.join()).toContain('Stimmung +30');
    expect(r.people.find((x) => x.p.id === 'p1')!.lines).toEqual(['neu dazugekommen']);
  });
});

describe('Selbst spielen und Machtzahl', () => {
  afterEach(() => setState({ screen: 'home', world: null, playOpen: false }));
  it('übernimmt und gibt frei', () => {
    const w = demoWorld(1, 3);
    setState({ screen: 'world', world: w });
    const rev = getState().rev;
    control('p0');
    expect(w.controlledId).toBe('p0');
    expect(getState().playOpen).toBe(true);
    expect(getState().rev).toBeGreaterThan(rev);
    expect(renderToString(<App />)).toContain('Du spielst');
    control(null);
    expect(w.controlledId).toBeNull();
    expect(mutateWorld((x) => x.name)).toBe('Demo');
  });
  it('sagt grenzenlose Macht in Worten', () => {
    const w = demoWorld(1, 1);
    w.people.p0!.might = { total: UNLIMITED_MIGHT, parts: [] };
    expect(mightSentence(w, w.people.p0!)).toBe('Macht ohne Grenzen');
    w.people.p0!.might = { total: 1, parts: [] };
    expect(mightSentence(w, w.people.p0!)).toBe('Kann es mit etwa einem Menschen aufnehmen');
  });
});

describe('Ansichten', () => {
  afterEach(() => setState({ screen: 'home', world: null, personId: null, create: emptyCreate(), tab: 'now' }));
  it('rendert Start, Erstellen und jede Ansicht der Welt', () => {
    expect(renderToString(<App />)).toContain('Parallelleben');
    setState({ screen: 'create', create: { ...emptyCreate(), draft: setRel(draft('a', 'b'), 'a', 'b', { kind: 'friend' }) } });
    expect(renderToString(<App />)).toContain('Leben beginnen');
    const w = demoWorld(3, 5);
    for (const tab of ['now', 'globe', 'people', 'trends', 'lines', 'chronicle'] as const) {
      setState({ screen: 'world', world: w, tab, personId: 'p0' });
      expect(renderToString(<App />)).toContain(w.people.p0!.name);
    }
    expect(getState().world).toBe(w);
  });
});
