/** Text -> Weltentwurf per KI, geprüft und mit dem Regelentwurf zusammengeführt. */
import { hash, inverseKind } from '../engine/core';
import { parseWorldText, randomDraft } from '../engine/persona/index';
import { RELATION_KINDS, type PersonDraft, type RelationDraft, type WorldDraft } from '../engine/types';
import { data, DATA_RULE, GENDERS, LIMITS, list, num, obj, object, ORG_KINDS, PERSON_FORMAT, PERSON_RULES, PERSON_SCHEMA, pick, safeKind, SCALE, str } from './common';
import { aiError, AiError } from './errors';
import { mergePerson } from './person';
import { askJson, needProvider } from './provider';
import { chooseModel } from './route';

const MAX_PEOPLE = 30;
const MAX_TEXT = { claude: 60_000, ollama: 16_000 };
/** Rollen, deren Gegenrichtung eindeutig ist. */
const STRUCTURAL = new Set(['parent', 'child', 'sibling', 'relative', 'boss', 'subordinate', 'teacher', 'pupilOf', 'ruler', 'subject', 'mentor', 'mentee', 'spouse']);

const SYSTEM = `Du liest eine Beschreibung von Menschen und machst daraus Startwerte für eine realistische Lebenssimulation. Die Personen handeln später eigenständig; deshalb müssen die Werte psychologisch stimmig sein.
${DATA_RULE}

${SCALE}

REGELN
- Erfasse JEDE beschriebene Person, auch namenlose mit eigener Rolle ("ihr Vater" → gib ihr einen passenden Namen). Erfinde keine weiteren Personen. Höchstens ${MAX_PEOPLE}.
${PERSON_RULES}
- relations: kind sagt, was b FÜR a ist. {"a":"mara","b":"viktor","kind":"teacher"} heißt: Viktor ist der Lehrer von Mara. {"a":"mara","b":"jonas","kind":"parent"} heißt: Jonas ist Elternteil von Mara. Gib beide Richtungen an, wenn die Gefühle verschieden sind. affection −100 (Hass) bis 100 (innig), trust und fear 0–100, jeweils aus Sicht von a. kind: ${RELATION_KINDS.join(', ')}.
- orgs: genannte Schulen, Firmen, Reiche, Banden usw. kind: ${ORG_KINDS.join(', ')}. oversight = Kontrolle der Führung von außen: 0 absolutistisch, 50 mittel, 85 streng kontrolliert (deutsche Schule etwa 65, Diktatur 5).
- Ist gar keine Person erkennbar, erfinde genau eine, die zum Text passt.

${LIMITS}

Antworte NUR mit kompaktem JSON ohne Zeilenumbrüche, in dieser Form:
{"name":"kurzer Titel der Welt","description":"Ausgangslage in 1–3 Sätzen","people":[${PERSON_FORMAT}],"relations":[{"a":"mara","b":"viktor","kind":"teacher","affection":-40,"trust":15,"fear":60,"note":"kurz"}],"orgs":[{"name":"","kind":"school","leaderKey":"viktor","oversight":65,"memberKeys":["mara"]}]}`;

const string = { type: 'string' };
const number = { type: 'number' };
const SCHEMA = object({
  name: string, description: string, people: { type: 'array', items: PERSON_SCHEMA },
  relations: { type: 'array', items: object({ a: string, b: string, kind: { type: 'string', enum: [...RELATION_KINDS] }, affection: number, trust: number, fear: number, note: string }) },
  orgs: { type: 'array', items: object({ name: string, kind: { type: 'string', enum: [...ORG_KINDS] }, leaderKey: { type: ['string', 'null'] }, oversight: number, memberKeys: { type: 'array', items: string } }) },
});

const norm = (v: unknown) => str(v, 80).toLowerCase();
const first = (v: unknown) => norm(v).split(' ')[0]!;

/** Ordnet KI-Personen den Regelpersonen zu: voller Name, eindeutiger Vorname, sonst Rest in Textreihenfolge bei gleicher Anzahl. */
function matchPeople(ai: Record<string, unknown>[], rules: PersonDraft[]): (PersonDraft | null)[] {
  const free = new Set(rules);
  const out: (PersonDraft | null)[] = ai.map(() => null);
  const pass = (test: (r: PersonDraft, a: Record<string, unknown>) => boolean) => ai.forEach((a, i) => {
    if (out[i]) return;
    const hits = [...free].filter((r) => test(r, a));
    if (hits.length === 1) { out[i] = hits[0]!; free.delete(hits[0]!); }
  });
  pass((r, a) => norm(r.name) === norm(a.name));
  pass((r, a) => first(r.name) === first(a.name));
  pass((r, a) => norm(a.name).split(' ').includes(norm(r.name).split(' ').at(-1)!));
  const open = out.flatMap((m, i) => (m ? [] : [i]));
  const rest = [...free];
  if (open.length === rest.length) open.forEach((i, n) => { if (!pick(ai[i]!.gender, GENDERS) || ai[i]!.gender === rest[n]!.gender) out[i] = rest[n]!; });
  return out;
}

export function buildDraft(value: unknown, cut: boolean, rules: WorldDraft, text: string, seed: number): WorldDraft {
  const raw = obj(value);
  const ai = list(raw.people).map(obj).filter((p) => str(p.name, 60)).slice(0, MAX_PEOPLE);
  if (!ai.length) throw aiError('invalid_json');
  const matched = matchPeople(ai, rules.people);
  const taken = new Set(rules.people.map((p) => p.key));
  const bases = ai.map((p, i): PersonDraft => {
    if (matched[i]) return matched[i]!;
    let key = `ki${i + 1}`;
    while (taken.has(key)) key += 'x';
    taken.add(key);
    const gender = pick(p.gender, GENDERS);
    const age = num(p.age, 0, 110);
    return { ...randomDraft(hash(`${seed}:${i}:${str(p.name, 60)}`), { name: str(p.name, 60), ...(gender ? { gender } : {}), ...(age !== null ? { age } : {}) }), key, pinned: [] };
  });
  // Verweise der KI: Schlüssel, voller Name oder Vorname
  const byRef = new Map<string, string>();
  for (const ref of [(p: Record<string, unknown>) => norm(p.key), (p: Record<string, unknown>) => norm(p.name), (p: Record<string, unknown>) => first(p.name)]) {
    ai.forEach((p, i) => { const k = ref(p); if (k && !byRef.has(k)) byRef.set(k, bases[i]!.key); });
  }
  const resolve = (k: unknown) => byRef.get(norm(k)) ?? null;
  const people = ai.map((p, i) => mergePerson(p, bases[i]!, text, resolve));
  // Bei abgeschnittener Antwort fehlende Personen aus dem Regelentwurf ergänzen
  if (cut) people.push(...rules.people.filter((r) => !people.some((p) => p.key === r.key)).slice(0, MAX_PEOPLE - people.length));
  const keys = new Map(people.map((p) => [p.key, p]));
  for (const p of people) p.goals = p.goals.map(({ targetKey, ...g }) => (targetKey && targetKey !== p.key && keys.has(targetKey) ? { ...g, targetKey } : g));

  const relations: RelationDraft[] = [];
  const have = new Map<string, RelationDraft>();
  const addRelation = (r: RelationDraft) => {
    const a = keys.get(r.a);
    const b = keys.get(r.b);
    if (!a || !b || a === b || have.has(`${a.key}>${b.key}`)) return;
    let kind = r.kind;
    // Verwechselte Richtung ist der häufigste Fehler: Alter entscheidet
    if ((kind === 'parent' && b.age < a.age) || (kind === 'child' && b.age > a.age) || (kind === 'teacher' && a.age >= 18 && b.age < 18) || (kind === 'pupilOf' && a.age < 18 && b.age >= 18)) kind = inverseKind(kind);
    const back = have.get(`${b.key}>${a.key}`);
    if (back && STRUCTURAL.has(back.kind) && STRUCTURAL.has(kind)) kind = inverseKind(back.kind);
    const entry = { ...r, kind: safeKind(kind, a.age, b.age) };
    have.set(`${a.key}>${b.key}`, entry);
    relations.push(entry);
  };
  for (const x of list(raw.relations).slice(0, 400)) {
    const o = obj(x);
    const a = resolve(o.a);
    const b = resolve(o.b);
    const kind = pick(o.kind, RELATION_KINDS);
    if (a && b && kind) addRelation({ a, b, kind, affection: num(o.affection, -100) ?? 0, trust: num(o.trust) ?? 40, fear: num(o.fear) ?? 0, note: str(o.note, 160) });
  }
  for (const r of rules.relations) if (!have.has(`${r.b}>${r.a}`)) addRelation(r);

  const orgs = list(raw.orgs).slice(0, 12).flatMap((x): WorldDraft['orgs'] => {
    const o = obj(x);
    const name = str(o.name, 80);
    const kind = pick(o.kind, ORG_KINDS);
    if (!name || !kind) return [];
    return [{ name, kind, leaderKey: resolve(o.leaderKey), oversight: num(o.oversight) ?? 50, memberKeys: [...new Set(list(o.memberKeys).map(resolve).filter((k): k is string => !!k))] }];
  });
  return {
    name: str(raw.name, 80) || rules.name, description: str(raw.description, 600) || rules.description, people, relations,
    orgs: orgs.length ? orgs : rules.orgs.map((o) => ({ ...o, leaderKey: o.leaderKey && keys.has(o.leaderKey) ? o.leaderKey : null, memberKeys: o.memberKeys.filter((k) => keys.has(k)) })),
    source: 'ai',
  };
}

export async function aiParseWorld(text: string, seed: number, signal?: AbortSignal): Promise<WorldDraft> {
  if (!text.trim()) throw new AiError('empty_input', 'Bitte zuerst einen Text eingeben.');
  const provider = await needProvider(signal);
  if (text.length > MAX_TEXT[provider]) throw aiError('prompt_too_large');
  const route = chooseModel({ task: 'parse', chars: text.length, people: parseWorldText(text, seed).people.length });
  const { value, cut } = await askJson({ system: SYSTEM, turns: [{ role: 'user', content: data(text) }], maxTokens: route.level === 'hard' ? 9000 : 2500, temperature: 0.3, signal, route }, SCHEMA);
  return buildDraft(value, cut, parseWorldText(text, seed), text, seed);
}
