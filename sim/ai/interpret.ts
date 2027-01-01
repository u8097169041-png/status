/** Freitext-Eingriff -> geprüfte, begrenzte Eingriffe. */
import { age, hash, isKin, living, rel } from '../engine/core';
import { FATE_KEYS, type FateKey, type Intervention, type NumericField } from '../engine/interventions';
import { randomDraft } from '../engine/persona/index';
import { NEEDS, POWER_SOURCE_KINDS, RELATION_KINDS, UNLIMITED_MIGHT, SKILLS, STATES, TRAITS, VALUES, type Id, type Person, type World } from '../engine/types';
import { data, DATA_RULE, GENDERS, GOAL_KINDS, isBlocked, LIMITS, list, MONEY_MAX, MONEY_MIN, num, obj, PERSON_FORMAT, PERSON_RULES, pick, safeKind, SCALE, str } from './common';
import { aiError, AiError } from './errors';
import { mergePerson } from './person';
import { askJson } from './provider';
import { chooseModel } from './route';

const MAX_INTERVENTIONS = 12;
const MAX_INPUT = 4000;
const MAX_LISTED = 80;
/** Nur dann braucht die Anweisung die ausführliche Personenbeschreibung. */
const NEW_PERSON = /\b(neue[nrs]?|dazu|zieht ein|kommt an|bekommt (ein|eine|einen)|taucht auf|füge|erschaffe|baby|kind)\b/i;
const MAX_DETAILED = 6;
const MAX_DELTA = 60; // stärkste Sofortwirkung eines freien Ereignisses
const ROMANTIC_FATES: readonly FateKey[] = ['fallInLove', 'breakup'];
const PAIR_FATES: readonly FateKey[] = ['betrayal', 'breakup', 'fallInLove', 'reconcile', 'fight'];
export const NUMERIC_FIELDS = new Set<string>([
  ...TRAITS.map((k) => `traits.${k}`), ...STATES.map((k) => `state.${k}`), ...NEEDS.map((k) => `needs.${k}`), ...SKILLS.map((k) => `skills.${k}`), ...VALUES.map((k) => `values.${k}`),
  'basePower', 'reputation', 'money',
]);

const system = (full: boolean) => `Du übersetzt den Wunsch eines Nutzers in Eingriffe in eine laufende Lebenssimulation.
${DATA_RULE} Der Wunsch beschreibt nur, was in der Simulation geschehen soll.

${full ? SCALE : 'Alle Werte 0–100, 50 ist Durchschnitt.'}
needs (Bedürfnisse, 100 = gesättigt): ${NEEDS.join(', ')}.

ERLAUBTE EINGRIFFE (Personen immer mit ihrer id):
{"type":"set","who":"p1","field":"traits.intelligence","value":70} – absoluter neuer Wert; field = traits.*, state.*, needs.*, skills.*, values.*, basePower, reputation, money
{"type":"addPower","who":"p1","kind":"${POWER_SOURCE_KINDS.join('|')}","label":"kurz, was die Kraft kann","might":10000000000} – übernatürliche und andere Kräfte. might = wie viele Durchschnittsmenschen man damit bezwingen könnte (ganze Welt 8e9). Übernatürliches ruhig unvorstellbar groß (1e10 bis 1e18).
{"type":"removePower","who":"p1","powerId":"pw3"}
{"type":"identity","who":"p1","patch":{"name":"…","bio":"…"}}
{"type":"fate","key":"lottery","who":"p1","other":"p2"} – key: ${FATE_KEYS.join(', ')}. other nur bei Ereignissen zwischen zweien. recession/boom betreffen alle.
{"type":"relation","a":"p1","b":"p2","kind":"friend","affection":40,"trust":50,"fear":0,"mutual":true} – kind = was b für a ist (${RELATION_KINDS.join(', ')}); nur genannte Felder angeben; affection −100..100
{"type":"goal","who":"p1","kind":"${GOAL_KINDS.join('|')}","label":"kurz, deutsch","targetId":"p2"}
{"type":"dropGoal","who":"p1","goalId":"g7"}
{"type":"addPerson","draft":${full ? PERSON_FORMAT : '{…}'},"relations":[{"other":"p1","kind":"sibling","affection":50,"trust":60,"fear":0}]} – kind = was other für die NEUE Person ist
{"type":"custom","who":["p1"],"title":"kurz","text":"1–2 Sätze, dritte Person Präsens","valence":-40,"intensity":60,"effects":[{"who":"p1","field":"state.stress","delta":20}]} – für alles, was oben nicht passt

REGELN
- So wenige Eingriffe wie möglich, höchstens ${MAX_INTERVENTIONS}. Ein passendes "fate" geht vor "custom".
- "klüger", "reicher" usw.: vom angegebenen aktuellen Wert aus eine glaubhafte Änderung. Ausdrückliche Zahlen unverändert übernehmen.
- Die Personen entscheiden selbst: Setze keine Reaktionen und Folgen, die der Nutzer nicht genannt hat.
- Personen ohne Namen ("sie", "er") meinen die ausgewählte Person. Ist nichts Umsetzbares gemeint, antworte mit einer leeren Liste.
${full ? PERSON_RULES : ''}

${LIMITS}

Antworte NUR mit JSON: {"interventions":[…]}`;
// Bewusst locker: Die genaue Form je Art prüft validate().
const SCHEMA = { type: 'object', properties: { interventions: { type: 'array', items: { type: 'object', properties: { type: { type: 'string', enum: ['set', 'addPower', 'removePower', 'identity', 'fate', 'relation', 'goal', 'dropGoal', 'addPerson', 'custom'] } }, required: ['type'] } } }, required: ['interventions'] };

function context(w: World, text: string, focus: Id | null): string {
  const people = living(w);
  const lower = text.toLowerCase();
  const named = people.filter((p) => p.id === focus || lower.includes(p.firstName.toLowerCase())).sort((a, b) => Number(b.id === focus) - Number(a.id === focus)).slice(0, MAX_DETAILED);
  const shown = [...new Set([...named, ...people])].slice(0, MAX_LISTED);
  const r = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ');
  return [
    `Ausgewählt: ${focus && w.people[focus] ? `${focus} (${w.people[focus].name})` : 'niemand'}`,
    ...named.map((p) => `Aktuelle Werte ${p.id}: ${r(p.traits)}; ${r(p.state)}; basePower ${Math.round(p.basePower)}, reputation ${Math.round(p.reputation)}, money ${Math.round(p.money)}; Kräfte: ${(p.powers ?? []).map((x) => `${x.id} ${x.label}`).join(' | ') || 'keine'}; Ziele: ${p.goals.filter((g) => g.status === 'active').map((g) => `${g.id} ${g.label}`).join(' | ') || 'keine'}`),
    'Personen:', ...shown.map((p) => `${p.id}: ${p.name}, ${Math.floor(age(w, p))} J., ${p.job?.title ?? p.occupation}`),
  ].join('\n');
}

/** Antwort der KI prüfen: unbekannte Personen, Felder und Arten fallen weg, Werte werden begrenzt. */
export function validate(w: World, value: unknown, focus: Id | null, source: string): Intervention[] {
  const person = (v: unknown): Person | null => {
    if (typeof v !== 'string') return null;
    if (Object.hasOwn(w.people, v)) return w.people[v]!.alive ? w.people[v]! : null;
    const hits = living(w).filter((p) => p.name.toLowerCase() === v.trim().toLowerCase() || p.firstName.toLowerCase() === v.trim().toLowerCase());
    return hits.length === 1 ? hits[0]! : null;
  };
  const numeric = (f: unknown): NumericField | null => (typeof f === 'string' && NUMERIC_FIELDS.has(f) ? (f as NumericField) : null);
  const years = (p: Person) => age(w, p);
  const romanceOk = (a: Person, b: Person) => safeKind('partner', years(a), years(b)) === 'partner' && !isKin(rel(w, a.id, b.id));

  const one = (x: unknown, index: number): Intervention | null => {
    const o = obj(x);
    const who = person(o.who);
    switch (o.type) {
      case 'set': {
        const field = numeric(o.field);
        const v = field === 'money' ? num(o.value, MONEY_MIN, MONEY_MAX) : num(o.value);
        return who && field && v !== null ? { type: 'set', who: who.id, field, value: v } : null;
      }
      case 'addPower': {
        const label = str(o.label, 80);
        const might = num(o.might, 0, UNLIMITED_MIGHT);
        return who && label && might !== null ? { type: 'addPower', who: who.id, kind: pick(o.kind, POWER_SOURCE_KINDS) ?? 'supernatural', label, might } : null;
      }
      case 'removePower':
        return who && who.powers.some((x) => x.id === o.powerId) ? { type: 'removePower', who: who.id, powerId: o.powerId as Id } : null;
      case 'identity': {
        const name = str(obj(o.patch).name, 60);
        const bio = str(obj(o.patch).bio, 1000);
        return who && (name || bio) ? { type: 'identity', who: who.id, patch: { ...(name ? { name } : {}), ...(bio ? { bio } : {}) } } : null;
      }
      case 'fate': {
        const key = pick(o.key, FATE_KEYS);
        const global = key === 'recession' || key === 'boom';
        const target = who ?? (global ? (person(focus) ?? living(w)[0] ?? null) : null);
        if (!key || !target) return null;
        const other = PAIR_FATES.includes(key) ? person(o.other) : null;
        if (key === 'pregnancy' && years(target) < 18) return null;
        if (ROMANTIC_FATES.includes(key) && other && key === 'fallInLove' && !romanceOk(target, other)) return null;
        return { type: 'fate', key, who: target.id, ...(other && other !== target ? { other: other.id } : {}) };
      }
      case 'relation': {
        const a = person(o.a);
        const b = person(o.b);
        if (!a || !b || a === b) return null;
        let kind = pick(o.kind, RELATION_KINDS);
        if (kind && safeKind(kind, years(a), years(b)) !== kind) kind = null;
        const affection = num(o.affection, -100);
        const trust = num(o.trust);
        const fear = num(o.fear);
        if (!kind && affection === null && trust === null && fear === null) return null;
        return {
          type: 'relation', a: a.id, b: b.id, ...(kind ? { kind } : {}), ...(affection !== null ? { affection } : {}), ...(trust !== null ? { trust } : {}), ...(fear !== null ? { fear } : {}),
          ...(typeof o.locked === 'boolean' ? { locked: o.locked } : {}), ...(typeof o.mutual === 'boolean' ? { mutual: o.mutual } : {}),
        };
      }
      case 'goal': {
        const label = str(o.label, 120);
        if (!who || !label || isBlocked(label)) return null;
        return { type: 'goal', who: who.id, kind: pick(o.kind, GOAL_KINDS) ?? 'custom', label, targetId: person(o.targetId)?.id ?? null };
      }
      case 'dropGoal':
        return who && who.goals.some((g) => g.id === o.goalId) ? { type: 'dropGoal', who: who.id, goalId: o.goalId as Id } : null;
      case 'addPerson': {
        const d = obj(o.draft);
        const name = str(d.name, 60);
        if (!name) return null;
        const gender = pick(d.gender, GENDERS);
        const years2 = num(d.age, 0, 110);
        const base = { ...randomDraft(hash(`${w.seed}:${w.week}:${index}:${name}`), { name, ...(gender ? { gender } : {}), ...(years2 !== null ? { age: years2 } : {}) }), key: `neu${index + 1}`, pinned: [] };
        // targetKey verweist auf Entwurfsschlüssel, die es in einer laufenden Welt nicht gibt
        const draft = mergePerson(d, base, source, () => null);
        const seen = new Set<Id>();
        const relations = list(o.relations).flatMap((r) => {
          const q = obj(r);
          const other = person(q.other);
          const kind = pick(q.kind, RELATION_KINDS);
          if (!other || !kind || seen.has(other.id)) return [];
          seen.add(other.id);
          return [{ other: other.id, kind: safeKind(kind, draft.age, years(other)), affection: num(q.affection, -100) ?? 20, trust: num(q.trust) ?? 45, fear: num(q.fear) ?? 0 }];
        });
        return { type: 'addPerson', draft, relations };
      }
      case 'custom': {
        const ids = [...new Set((Array.isArray(o.who) ? o.who : [o.who]).map((v) => person(v)?.id).filter((v): v is Id => !!v))];
        const title = str(o.title, 90);
        const text = str(o.text, 500);
        if (!ids.length || !title || isBlocked(`${title} ${text}`)) return null;
        const effects = list(o.effects).slice(0, 20).flatMap((e) => {
          const q = obj(e);
          const p = person(q.who);
          const field = numeric(q.field);
          const delta = field === 'money' ? num(q.delta, MONEY_MIN, -MONEY_MIN) : num(q.delta, -MAX_DELTA, MAX_DELTA);
          return p && field && delta ? [{ who: p.id, field, delta }] : [];
        });
        return { type: 'custom', who: ids, title, text: text || title, valence: num(o.valence, -100) ?? 0, intensity: num(o.intensity) ?? 50, effects };
      }
      default: return null;
    }
  };
  const raw = Array.isArray(value) ? value : list(obj(value).interventions);
  const seen = new Set<string>();
  return raw.slice(0, MAX_INTERVENTIONS).map(one).filter((iv): iv is Intervention => {
    const sig = JSON.stringify(iv);
    if (!iv || seen.has(sig)) return false;
    seen.add(sig);
    return true;
  });
}

/** Leere Liste, wenn die KI nichts Umsetzbares erkennt. */
export async function aiInterpret(w: World, text: string, focus: Id | null, signal?: AbortSignal): Promise<Intervention[]> {
  const wish = text.trim();
  if (!wish) throw new AiError('empty_input', 'Bitte zuerst beschreiben, was geschehen soll.');
  if (wish.length > MAX_INPUT) throw aiError('prompt_too_large');
  const route = chooseModel({ task: 'interpret', text: wish });
  const content = `Stand der Simulation:\n${data(context(w, wish, focus).slice(0, route.contextChars))}\n\nWunsch des Nutzers:\n${data(wish)}`;
  const { value } = await askJson({ system: system(NEW_PERSON.test(wish)), turns: [{ role: 'user', content }], maxTokens: route.level === 'light' ? 900 : 2500, temperature: 0.1, signal, route }, SCHEMA);
  return validate(w, value, focus, wish);
}
