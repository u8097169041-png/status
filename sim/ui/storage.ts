/** Dauerhafte Speicherung im Browser (IndexedDB, Rückfall: Arbeitsspeicher). */
import { WEEKS } from '../engine/core';
import { FOLK_KEYS, POLICY_KEYS } from '../engine/folk/groups';
import { computeMight, createGlobe } from '../engine/globe/index';
import {
  NEEDS, POWER_SOURCE_KINDS, RELATION_KINDS, SKILLS, STATES, TRAITS, VALUES, type Gender, type World,
} from '../engine/types';

export interface WorldMeta { id: string; name: string; description: string; updatedAt: string; week: number; startYear: number; people: { name: string; gender: Gender; seed: number; age: number }[] }

/** Nie umbenennen: Sonst sind gespeicherte Welten nach einem Update nicht mehr auffindbar. */
const DB_NAME = 'parallelleben';
const DB_VERSION = 1;
const OPEN_MS = 4000;
const MAX_IMPORT_CHARS = 40_000_000;

export type StoreName = 'meta' | 'data';
/** value === undefined löscht den Eintrag. */
export interface Op { store: StoreName; key: string; value?: unknown }
/** Kleine Schnittstelle, damit die Logik ohne IndexedDB prüfbar ist. write ist alles oder nichts. */
export interface Kv {
  readonly persistent: boolean;
  get(store: StoreName, key: string): Promise<unknown>;
  all(store: StoreName): Promise<unknown[]>;
  write(ops: Op[]): Promise<void>;
}

export function memoryKv(): Kv {
  const maps = { meta: new Map<string, unknown>(), data: new Map<string, unknown>() };
  return {
    persistent: false,
    get: async (s, k) => structuredClone(maps[s].get(k)),
    all: async (s) => structuredClone([...maps[s].values()]),
    write: async (ops) => {
      const copies = ops.map((o) => ({ ...o, value: structuredClone(o.value) }));
      for (const o of copies) if (o.value === undefined) maps[o.store].delete(o.key); else maps[o.store].set(o.key, o.value);
    },
  };
}

const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error('timeout')), OPEN_MS);
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      for (const s of ['meta', 'data']) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
    };
    req.onsuccess = () => { clearTimeout(timer); ok(req.result); };
    req.onerror = () => { clearTimeout(timer); no(req.error); };
  });
}

export async function indexedDbKv(factory: IDBFactory): Promise<Kv> {
  let db: IDBDatabase | null = null;
  const connect = async () => {
    if (db) return db;
    db = await openDb(factory);
    db.onversionchange = () => { db?.close(); db = null; };
    db.onclose = () => { db = null; };
    return db;
  };
  await connect();
  return {
    persistent: true,
    get: async (s, k) => done((await connect()).transaction(s).objectStore(s).get(k)),
    all: async (s) => done((await connect()).transaction(s).objectStore(s).getAll()),
    write: async (ops) => {
      const tx = (await connect()).transaction(['meta', 'data'], 'readwrite');
      const finished = new Promise<void>((ok, no) => {
        tx.oncomplete = () => ok();
        tx.onabort = () => no(tx.error ?? new Error('abort'));
        tx.onerror = () => no(tx.error ?? new Error('error'));
      });
      try {
        for (const o of ops) if (o.value === undefined) tx.objectStore(o.store).delete(o.key); else tx.objectStore(o.store).put(o.value, o.key);
      } catch (e) {
        finished.catch(() => {});
        try { tx.abort(); } catch { /* schon beendet */ }
        throw e;
      }
      await finished;
    },
  };
}

let backend: Promise<Kv> | null = null;
let persistent = typeof globalThis.indexedDB !== 'undefined';

function kv(): Promise<Kv> {
  backend ??= (async () => {
    // Zugriff auf indexedDB kann in eingebetteten Ansichten schon beim Lesen werfen
    try { return await indexedDbKv(globalThis.indexedDB); } catch { return memoryKv(); }
  })().then((k) => { persistent = k.persistent; return k; });
  return backend;
}
/** Nur für Tests: eigene Ablage einsetzen (null = neu ermitteln). */
export function useKv(k: Kv | null): void {
  backend = k ? Promise.resolve(k) : null;
  persistent = k ? k.persistent : typeof globalThis.indexedDB !== 'undefined';
}
/** Erst nach dem ersten Zugriff (z. B. listWorlds) verlässlich. */
export const isPersistent = (): boolean => persistent;

function storageError(e: unknown): Error {
  const name = (e as { name?: string } | null)?.name ?? '';
  if (/quota/i.test(name)) return new Error('Der Speicher des Browsers ist voll. Lösche alte Welten oder sichere diese im Menü mit „Exportieren“.');
  return new Error('Der Speicher des Browsers antwortet nicht. Lade die Seite neu oder sichere die Welt mit „Exportieren“.');
}
async function guard<T>(run: (k: Kv) => Promise<T>): Promise<T> {
  try { return await run(await kv()); } catch (e) { throw storageError(e); }
}

// ---------- Format: prüfen (Import) und anheben (gespeicherte Welten) ----------

/** Aktuelle Version. Bei Formatänderungen erhöhen und MIGRATIONS[alteVersion] ergänzen. */
const VERSION = 1;
type Raw = Record<string, unknown>;
const MIGRATIONS: Record<number, (w: Raw) => Raw> = {};

const BROKEN = 'Diese Datei ist keine gültige Parallelleben-Welt';
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const fail = (path: string): never => { throw new Error(`${BROKEN} (fehlerhafte Stelle: ${path}).`); };

function migrate(raw: unknown): Raw {
  if (!isObj(raw) || typeof raw.version !== 'number' || !isObj(raw.people)) throw new Error(`${BROKEN}.`);
  let w = raw;
  let version = raw.version;
  if (version > VERSION) throw new Error('Diese Welt stammt aus einer neueren Version von Parallelleben. Bitte zuerst die App aktualisieren.');
  while (version < VERSION) {
    const step = MIGRATIONS[version];
    if (!step) throw new Error(`${BROKEN} (unbekannte Version).`);
    w = { ...step(w), version: ++version };
  }
  return w;
}

type Check = (v: unknown, path: string) => void;
const number: Check = (v, p) => { if (typeof v !== 'number' || !Number.isFinite(v)) fail(p); };
const string: Check = (v, p) => { if (typeof v !== 'string' || v.length > 50_000) fail(p); };
const bool: Check = (v, p) => { if (typeof v !== 'boolean') fail(p); };
const lit = (...allowed: unknown[]): Check => (v, p) => { if (!allowed.includes(v)) fail(p); };
const nul = (c: Check): Check => (v, p) => { if (v !== null) c(v, p); };
const opt = (c: Check): Check => (v, p) => { if (v !== undefined) c(v, p); };
const arr = (c: Check, max = 2000): Check => (v, p) => {
  if (!Array.isArray(v) || v.length > max) fail(p);
  (v as unknown[]).forEach((x, i) => c(x, `${p}[${i}]`));
};
const shape = (s: Record<string, Check>): Check => (v, p) => {
  if (!isObj(v)) fail(p);
  for (const k of Object.keys(s)) s[k]!((v as Raw)[k], `${p}.${k}`);
};
const dict = (c: Check, max = 100_000): Check => (v, p) => {
  if (!isObj(v)) fail(p);
  const keys = Object.keys(v as Raw);
  if (keys.length > max) fail(p);
  for (const k of keys) c((v as Raw)[k], `${p}.${k}`);
};
const numbers = (keys: readonly string[]) => shape(Object.fromEntries(keys.map((k) => [k, number])));

const person = shape({
  id: string, name: string, firstName: string, gender: lit('female', 'male', 'diverse'), birthWeek: number, origin: lit('user', 'generated', 'born'), bio: string,
  seed: number, color: number, alive: bool, death: nul(shape({ week: number, cause: string })),
  traits: numbers(TRAITS), state: numbers(STATES), needs: numbers(NEEDS), values: numbers(VALUES), skills: numbers(SKILLS),
  power: number, basePower: number, might: shape({ total: number, parts: arr(shape({ label: string, kind: lit(...POWER_SOURCE_KINDS), value: number }), 200) }),
  powers: arr(shape({ id: string, kind: lit(...POWER_SOURCE_KINDS), label: string, might: number, reliability: number, sinceWeek: number }), 200), reputation: number, money: number, income: number, expenses: number,
  occupation: string, job: nul(shape({ title: string, field: string, orgId: nul(string), level: number, salary: number, performance: number, satisfaction: number, sinceWeek: number, hours: number })),
  education: shape({ level: string, track: nul(string), field: nul(string), grade: number, year: number, progress: number, orgId: nul(string), finalGrade: nul(number) }),
  orgIds: arr(string), conditions: arr(shape({ key: string, label: string, severity: number, sinceWeek: number, chronic: bool })),
  partnerId: nul(string), parentIds: arr(string), childIds: arr(string), orientation: lit('hetero', 'homo', 'bi', 'ace'),
  pregnancy: nul(shape({ dueWeek: number, otherParentId: nul(string) })), prisonUntil: nul(number),
  goals: arr(shape({ id: string, kind: string, label: string, targetId: nul(string), priority: number, progress: number, sinceWeek: number, status: lit('active', 'done', 'failed', 'dropped') })),
  memories: arr(shape({ week: number, text: string, valence: number, intensity: number, about: arr(string), tag: string })),
  decisions: arr(shape({
    week: number, action: string, label: string, targetId: nul(string), reasons: arr(shape({ label: string, weight: number })),
    alternatives: arr(shape({ label: string, p: number })), p: number, outcome: lit('success', 'partial', 'failure', null),
  })),
  habits: dict(number), flags: dict(number),
  history: arr(shape({
    week: number, mood: number, stress: number, health: number, power: number, reputation: number, money: number, income: number,
    selfEsteem: number, loneliness: number, entitlement: number, resentment: number, grade: nul(number), might: opt(number), occupation: string, partnerId: nul(string),
  }), 20_000),
});
const relation = shape({
  a: string, b: string, kind: lit(...RELATION_KINDS), role: nul(lit(...RELATION_KINDS)), affection: number, trust: number, respect: number, fear: number,
  attraction: number, familiarity: number, grievance: number, debt: number, lastContact: number, sinceWeek: number,
});
const globe = shape({
  population: number, technology: number, warming: number, tension: number, rulerId: nul(string),
  regions: arr(shape({ key: string, name: string, population: number, fertility: number, lifeExpectancy: number, wealth: number, stability: number, war: number }), 200),
  crises: arr(shape({ key: string, label: string, severity: number, until: number, regionKeys: arr(string) }), 500),
  history: arr(shape({ week: number, population: number, tension: number, technology: number, warming: number }), 20_000),
});
const folk = shape({
  areas: arr(shape({
    key: string, name: string, regionKey: string, part: number, rulerId: nul(string), sinceWeek: number, conquered: bool, manual: bool, lastUnrest: number, freeUntil: number,
    policy: numbers(POLICY_KEYS),
    groups: arr(shape({ key: lit(...FOLK_KEYS), share: number, lean: number, support: number, fear: number, mood: number, anger: number }), 20),
    history: arr(shape({ week: number, support: number, anger: number }), 20_000),
  }), 2000),
});
const politics = shape({
  nations: arr(shape({ key: string, name: string, regionKey: string, part: number, gov: lit('democracy', 'autocracy', 'monarchy'), bloc: lit('west', 'east', 'free'), military: number, leader: string, rulerId: nul(string), approval: number, stability: number, economy: number, lean: opt(number), office: opt(string), nextVote: opt(number), groups: opt(arr(shape({ key: string, share: number, satisfaction: number }), 20)), laws: opt(arr(string, 20)) }), 300),
  relations: dict(number),
  wars: arr(shape({ a: string, b: string, since: number, intensity: number, reason: string }), 300),
  arcs: arr(shape({ story: string, nation: string, other: string, ruler: nul(string), stage: number, next: number }), 100),
});
const world = shape({
  version: lit(VERSION), id: string, name: string, description: string, createdAt: string, updatedAt: string, seed: number, rng: number, week: number, startYear: number, nextId: number,
  settings: shape({ chance: number, newcomers: bool, maxPeople: number }),
  economy: shape({ phase: lit('boom', 'normal', 'recession'), phaseUntil: number, unemployment: number, inflation: number, priceIndex: number }),
  people: dict(person, 2000), order: arr(string), relations: dict(relation),
  orgs: dict(shape({ id: string, name: string, kind: string, leaderId: nul(string), oversight: number, prosperity: number, climate: number }), 2000),
  events: arr(shape({
    id: number, week: number, kind: string, title: string, text: string, who: arr(string), importance: number, valence: number,
    causeId: opt(number), why: opt(arr(shape({ label: string, weight: number }))),
  }), 200_000),
  globe, folk: opt(folk), politics: opt(politics), controlledId: nul(string), scene: arr(shape({ id: number, week: number, kind: lit('say', 'act', 'info'), who: nul(string), to: arr(string), text: string, byUser: bool }), 2000),
  history: arr(shape({ week: number, avgMood: number, avgStress: number, avgMoney: number, alive: number, powerGini: number, conflict: number }), 20_000),
});

/** Schlüssel, die Prototypen verändern könnten, und unendliche Zahlen an beliebiger Stelle. */
function scan(v: unknown, path: string, depth: number): void {
  if (depth > 12) fail(path);
  if (typeof v === 'number') number(v, path);
  if (typeof v !== 'object' || v === null) return;
  for (const [k, x] of Object.entries(v)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') fail(`${path}.${k}`);
    scan(x, `${path}.${k}`, depth + 1);
  }
}

/** Felder, die es in älteren Ständen noch nicht gab. Nur Fehlendes wird ergänzt. */
function addNewFields(w: Raw): void {
  if (w.globe === undefined) w.globe = createGlobe(typeof w.startYear === 'number' ? w.startYear : 2027);
  if (w.controlledId === undefined) w.controlledId = null;
  if (w.scene === undefined) w.scene = [];
  if (!isObj(w.people)) return;
  for (const p of Object.values(w.people)) {
    if (!isObj(p)) continue;
    if (p.powers === undefined) p.powers = [];
    if (p.might === undefined) p.might = { total: 1, parts: [] };
  }
}

/** Strenge Prüfung für fremde Dateien. */
function checkWorld(raw: unknown): World {
  scan(raw, 'Welt', 0);
  const m = migrate(raw);
  addNewFields(m);
  world(m, 'Welt');
  const w = m as unknown as World;
  const known = (id: string) => Object.hasOwn(w.people, id);
  for (const [id, p] of Object.entries(w.people)) if (p.id !== id || !/^[\w-]{1,60}$/.test(id) || id in {}) fail(`Welt.people.${id}.id`);
  if (!w.order.every(known) || new Set(w.order).size !== w.order.length) fail('Welt.order');
  if (w.controlledId !== null && !known(w.controlledId)) fail('Welt.controlledId');
  for (const [key, r] of Object.entries(w.relations)) if (key !== `${r.a}>${r.b}` || !known(r.a) || !known(r.b)) fail(`Welt.relations.${key}`);
  return w;
}

/** Eigene gespeicherte Welten: nie abweisen, was sich reparieren lässt. */
function upgradeWorld(raw: unknown): World {
  let m: Raw;
  try { m = migrate(raw); } catch (e) { throw new Error(e instanceof Error && e.message.includes('neueren') ? e.message : 'Diese gespeicherte Welt ist beschädigt.'); }
  const w = m as unknown as World;
  const fill = (rec: unknown, keys: readonly string[], fallback: number) => {
    const r = (isObj(rec) ? rec : {}) as Record<string, number>;
    for (const k of keys) if (!Number.isFinite(r[k])) r[k] = fallback;
    return r;
  };
  w.description ??= '';
  w.settings = Object.assign({ chance: 1, newcomers: true, maxPeople: 40 }, w.settings);
  w.economy = Object.assign({ phase: 'normal' as const, phaseUntil: w.week + 80, unemployment: 6, inflation: 2, priceIndex: 1 }, w.economy);
  w.relations ??= {};
  w.orgs ??= {};
  w.events ??= [];
  w.history ??= [];
  w.order ??= Object.keys(w.people);
  // Machtzahl erst berechnen, wenn die übrigen Werte stehen
  const noMight = Object.values(w.people).filter((p) => !p.might);
  addNewFields(m);
  w.globe = Object.assign(createGlobe(w.startYear), w.globe);
  if (w.politics && !Array.isArray(w.politics.nations)) delete w.politics;
  if (w.folk && !Array.isArray(w.folk.areas)) delete w.folk; // wird beim nächsten Schritt neu aufgebaut
  if (w.controlledId && !Object.hasOwn(w.people, w.controlledId)) w.controlledId = null;
  for (const p of Object.values(w.people)) {
    p.traits = fill(p.traits, TRAITS, 50) as typeof p.traits;
    p.state = fill(p.state, STATES, 50) as typeof p.state;
    p.needs = fill(p.needs, NEEDS, 55) as typeof p.needs;
    p.values = fill(p.values, VALUES, 50) as typeof p.values;
    p.skills = fill(p.skills, SKILLS, 30) as typeof p.skills;
    for (const k of ['orgIds', 'conditions', 'parentIds', 'childIds', 'goals', 'memories', 'decisions', 'history'] as const) p[k] ??= [];
    p.habits ??= {};
    p.flags ??= {};
  }
  for (const p of noMight) p.might = computeMight(w, p);
  return w;
}

export function metaOf(w: World): WorldMeta {
  const all = w.order.map((id) => w.people[id]).filter((p) => !!p);
  const alive = all.filter((p) => p.alive);
  return {
    id: w.id, name: w.name, description: w.description, updatedAt: w.updatedAt, week: w.week, startYear: w.startYear,
    people: (alive.length ? alive : all).map((p) => ({ name: p.name, gender: p.gender, seed: p.seed, age: Math.floor(((p.death?.week ?? w.week) - p.birthWeek) / WEEKS) })),
  };
}

export async function listWorlds(): Promise<WorldMeta[]> {
  const rows = await guard((k) => k.all('meta'));
  return (rows as Partial<WorldMeta>[])
    .filter((m): m is WorldMeta => typeof m?.id === 'string' && typeof m.name === 'string' && Array.isArray(m.people))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
export async function loadWorld(id: string): Promise<World | null> {
  const raw = await guard((k) => k.get('data', id));
  return raw === undefined || raw === null ? null : upgradeWorld(raw);
}
export async function saveWorld(w: World): Promise<void> {
  await guard((k) => k.write([{ store: 'data', key: w.id, value: w }, { store: 'meta', key: w.id, value: metaOf(w) }]));
}
export async function deleteWorld(id: string): Promise<void> {
  await guard((k) => k.write([{ store: 'data', key: id }, { store: 'meta', key: id }]));
}

/** JSON-Export/Import; importWorld prüft Struktur und Version und wirft eine deutsche Meldung. */
export function exportWorld(w: World): string { return JSON.stringify(w); }
export function importWorld(json: string): World {
  if (json.length > MAX_IMPORT_CHARS) throw new Error('Diese Datei ist zu groß, um eine Parallelleben-Welt zu sein.');
  let raw: unknown;
  try { raw = JSON.parse(json.replace(/^\uFEFF/, '')); } catch { throw new Error('Diese Datei ist kein lesbares JSON. Wurde sie vollständig kopiert?'); }
  const w = checkWorld(raw);
  // Neue Kennung, damit ein alter Export keinen gespeicherten neueren Stand überschreibt
  w.id = `w${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`;
  return w;
}
