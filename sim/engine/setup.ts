/** Aus einem Entwurf eine lauffähige Welt machen. */
import { clamp, ctxOf, hash, newId, WEEKS } from './core';
import { initFolk } from './folk/index';
import { initNations } from './nations/index';
import { computeMight, createGlobe } from './globe/index';
import { initLife } from './life/index';
import { derivePower, initMind } from './mind/index';
import { sample, worldSample } from './sim';
import { initSocial, setRelation } from './social/index';
import { NEEDS, STATES, type Id, type Need, type Person, type PersonDraft, type State, type World, type WorldDraft, type WorldSettings } from './types';

const STATE_BASE: Record<State, number> = { health: 80, energy: 65, stress: 35, mood: 55, selfEsteem: 50, loneliness: 35, fitness: 50, addiction: 3, entitlement: 15, resentment: 10 };

export function emptyWorld(name: string, seed: number, settings: Partial<WorldSettings> = {}, startYear = new Date().getFullYear()): World {
  const now = new Date().toISOString();
  return {
    version: 1, id: `w${seed.toString(36)}${Date.now().toString(36)}`, name, description: '', createdAt: now, updatedAt: now, seed, rng: seed >>> 0, week: 0, startYear,
    settings: { chance: 1, newcomers: true, maxPeople: 40, ...settings },
    economy: { phase: 'normal', phaseUntil: 80, unemployment: 6, inflation: 2, priceIndex: 1 },
    people: {}, order: [], relations: {}, orgs: {}, events: [], nextId: 1, history: [],
    globe: createGlobe(startYear), controlledId: null, scene: [],
  };
}

/** Person ohne Beziehungen anlegen; initSocial/initMind danach aufrufen. */
export function addPersonFromDraft(w: World, d: PersonDraft, origin: Person['origin'] = 'user'): Person {
  const c = ctxOf(w);
  const id = newId(w, 'p');
  const t = d.traits;
  const state = Object.fromEntries(STATES.map((k) => [k, clamp(d.state[k] ?? STATE_BASE[k])])) as Record<State, number>;
  const given = (k: State) => d.state[k] !== undefined;
  if (!given('health')) state.health = clamp(94 - Math.max(0, d.age - 35) * 0.65 + c.rng.normal(0, 4));
  if (!given('selfEsteem')) state.selfEsteem = clamp(50 + (50 - t.neuroticism) * 0.4 + (t.extraversion - 50) * 0.15);
  if (!given('mood')) state.mood = clamp(56 + (50 - t.neuroticism) * 0.25);
  if (!given('stress')) state.stress = clamp(32 + (t.neuroticism - 50) * 0.3);
  if (!given('entitlement')) state.entitlement = clamp((d.basePower - 40) * 0.5 + (50 - t.honesty) * 0.4 + 10);
  const p: Person = {
    id, name: d.name, firstName: d.name.split(/\s+/)[0] || d.name, gender: d.gender, birthWeek: w.week - Math.round(d.age * WEEKS) - c.rng.int(0, 51), origin, bio: d.bio,
    seed: hash(`${d.key}:${d.bio.slice(0, 40)}`), color: w.order.length, alive: true, death: null,
    traits: { ...t }, state, needs: Object.fromEntries(NEEDS.map((n) => [n, 55])) as Record<Need, number>, values: { ...d.values }, skills: { ...d.skills },
    power: d.basePower, basePower: d.basePower, might: { total: 1, parts: [] },
    powers: (d.powers ?? []).map((x) => ({ ...x, id: newId(w, 'm'), sinceWeek: w.week, fixed: true })), reputation: d.reputation, money: d.money, income: 0, expenses: 0,
    occupation: d.occupation, job: null,
    education: { level: d.educationLevel, track: null, field: null, grade: 3, year: 0, progress: 0, orgId: null, finalGrade: null },
    orgIds: [], conditions: d.conditions.map((x) => ({ ...x, sinceWeek: w.week, chronic: false })),
    partnerId: null, parentIds: [], childIds: [], orientation: d.orientation, pregnancy: null, prisonUntil: null,
    goals: [], memories: [], decisions: [], habits: {}, flags: {}, history: [],
  };
  w.people[id] = p;
  w.order.push(id);
  p.might = computeMight(w, p);
  initLife(c, p, { jobTitle: d.jobTitle, jobLevel: d.jobLevel, pinned: d.pinned });
  return p;
}

const OLD_WORDS = /königreich|kaiserreich|fürstentum|mittelalter|kingdom|(?<![a-zäöü])(könig|königin|kaiser|kaiserin|fürst|fürstin|sultan|pharao|zar|ritter|burg|knappe|magd|knecht)(?![a-zäöü])|im jahr (1[0-7]\d\d|\d{3})(?!\d)/i;
const NEW_WORDS = /handy|smartphone|internet|computer|firma|konzern|roboter|diktat|präsident|minister|partei|abitur|studi|auto(?![a-zäöü])|büro/i;
/** Vormodern, wenn Text oder Reich danach klingen und nichts Heutiges vorkommt (ein moderner Diktator bleibt modern). */
export function eraOf(draft: WorldDraft): 'modern' | 'premodern' {
  const text = [draft.name, draft.description, ...draft.people.flatMap((p) => [p.bio, p.jobTitle ?? ''])].join(' ');
  return OLD_WORDS.test(text) && !NEW_WORDS.test(text) ? 'premodern' : 'modern';
}

export function createWorld(draft: WorldDraft, seed: number, settings: Partial<WorldSettings> = {}): World {
  const w = emptyWorld(draft.name, seed, settings);
  w.description = draft.description;
  w.era = eraOf(draft);
  const ids: Record<string, Id> = {};
  for (const d of draft.people) ids[d.key] = addPersonFromDraft(w, d).id;
  for (const o of draft.orgs) {
    const id = newId(w, 'o');
    w.orgs[id] = { id, name: o.name, kind: o.kind, leaderId: o.leaderKey ? (ids[o.leaderKey] ?? null) : null, oversight: o.oversight, prosperity: 50, climate: 50 };
    for (const k of new Set([...o.memberKeys, ...(o.leaderKey ? [o.leaderKey] : [])])) {
      const p = ids[k] ? w.people[ids[k]] : undefined;
      if (!p) continue;
      if (!p.orgIds.includes(id)) p.orgIds.push(id);
      if (p.job && ['company', 'government', 'party', 'gang', 'realm'].includes(o.kind)) p.job.orgId = id;
      if (p.education.track && (o.kind === 'school' || o.kind === 'university')) p.education.orgId = id;
      // Lehrkräfte u. Ä. arbeiten in der Schule
      if (p.job && !p.job.orgId && !p.education.track) p.job.orgId = id;
    }
  }
  for (const r of draft.relations) if (ids[r.a] && ids[r.b] && r.a !== r.b) setRelation(w, ids[r.a]!, ids[r.b]!, r.kind, { affection: r.affection, trust: r.trust, fear: r.fear });
  const c = ctxOf(w);
  initSocial(c);
  for (const id of w.order) {
    const p = w.people[id]!;
    for (const g of draft.people.find((d) => ids[d.key] === id)?.goals ?? []) {
      p.goals.push({ id: newId(w, 'g'), kind: g.kind, label: g.label, targetId: g.targetKey ? (ids[g.targetKey] ?? null) : null, priority: 75, progress: 0, sinceWeek: 0, status: 'active', fixed: true });
    }
    p.power = derivePower(w, p);
  }
  for (const id of w.order) w.people[id]!.might = computeMight(w, w.people[id]!);
  for (const id of w.order) { initMind(c, w.people[id]!); w.people[id]!.history.push(sample(w.people[id]!, 0)); }
  w.history.push(worldSample(w));
  initFolk(c);
  initNations(w);
  return w;
}
