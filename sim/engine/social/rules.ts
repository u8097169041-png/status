/** Grundregeln des sozialen Modells: wer darf mit wem, wer ist verwandt, wer wohnt zusammen, wie ähnlich sind sich zwei. */
import { age, clamp, dev, isKin, rel } from '../core';
import type { Id, Person, Relation, RelationKind, Value, World } from '../types';

// ---------- Romantik-Grenzen ----------
export const ADULT = 18;
export const TEEN_MIN = 14; // ab hier sind harmlose Schwärmereien unter Jugendlichen möglich
export const TEEN_GAP = 2; // größter Altersabstand (Jahre), solange jemand minderjährig ist
/** Faustregel für plausible Paare: Jüngere mindestens halbes Alter der Älteren + 7 */
const GAP_BASE = 7;

/** Gefühls-Arten: beschreiben, wie a fühlt; dürfen einseitig sein. */
export const EMOTIONAL: readonly RelationKind[] = ['friend', 'bestFriend', 'rival', 'enemy', 'crush'];
/** Strukturelle Rollen: ergeben sich aus Ort, Arbeit, Schule, Herrschaft. */
export const STRUCTURAL: readonly RelationKind[] = [
  'classmate', 'colleague', 'boss', 'subordinate', 'teacher', 'pupilOf', 'neighbor', 'ruler', 'subject', 'mentor', 'mentee',
];
export const isCouple = (r?: Relation | null) => !!r && (r.kind === 'partner' || r.kind === 'spouse');
export const isFriend = (r?: Relation | null) => !!r && (r.kind === 'friend' || r.kind === 'bestFriend');

/** Person, Eltern und Großeltern */
function line(w: World, p: Person): Id[] {
  const out = [p.id];
  for (const x of p.parentIds) {
    out.push(x);
    const pp = w.people[x];
    if (pp) for (const y of pp.parentIds) out.push(y);
  }
  return out;
}
/** Verwandt über Kante oder Stammbaum (bis einschließlich Cousins, Onkel/Tanten). */
export function related(w: World, a: Person, b: Person): boolean {
  if (isKin(rel(w, a.id, b.id)) || isKin(rel(w, b.id, a.id))) return true;
  if (!a.parentIds.length && !b.parentIds.length) return false;
  const lb = line(w, b);
  return line(w, a).some((x) => lb.includes(x));
}

/**
 * Zentrale Grenze für alles Romantische. Nie unter Verwandten, nie zwischen Minderjährigen und Erwachsenen.
 * `established`: vom Nutzer festgelegte oder bestehende Paare Erwachsener dürfen einen großen Altersabstand haben.
 */
export function canRomance(w: World, a: Person, b: Person, opt: { established?: boolean } = {}): boolean {
  if (a === b || !a.alive || !b.alive) return false;
  const x = age(w, a);
  const y = age(w, b);
  const lo = Math.min(x, y);
  const hi = Math.max(x, y);
  if (lo < TEEN_MIN) return false;
  if (lo >= ADULT) {
    if (!opt.established && lo < hi / 2 + GAP_BASE) return false;
  } else if (hi >= ADULT || hi - lo > TEEN_GAP) return false;
  return !related(w, a, b);
}
/** Ein Jugendpaar, bei dem ein Teil gerade volljährig wurde: darf zusammenbleiben, aber ohne Anziehung und ohne weitere Schritte. */
export function isPausedPair(w: World, a: Person, b: Person): boolean {
  const x = age(w, a);
  const y = age(w, b);
  return Math.min(x, y) < ADULT && Math.max(x, y) >= ADULT && Math.abs(x - y) <= TEEN_GAP && !related(w, a, b);
}
/** Darf dieses Paar (weiter) bestehen? */
export const mayStayCouple = (w: World, a: Person, b: Person) => canRomance(w, a, b, { established: true }) || isPausedPair(w, a, b);
export const bothAdult = (w: World, a: Person, b: Person) => age(w, a) >= ADULT && age(w, b) >= ADULT;

/** Könnte a sich der Orientierung nach in b verlieben? */
export function drawnTo(a: Person, b: Person): boolean {
  if (a.orientation === 'ace') return false;
  if (a.orientation === 'bi' || a.gender === 'diverse' || b.gender === 'diverse') return true;
  return (a.gender === b.gender) === (a.orientation === 'homo');
}

// ---------- Ähnlichkeit und Ausstrahlung ----------
const SIM_TRAITS = ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'intelligence', 'honesty'] as const;
const SIM_VALUES: readonly Value[] = ['power', 'benevolence', 'tradition', 'freedom'];
const SIM_MEAN = 17; // mittlerer Abstand zweier zufälliger Menschen
/** -1 (grundverschieden) .. 1 (sehr ähnlich), 0 = zufälliges Paar */
export function similarity(w: World, a: Person, b: Person): number {
  let d = 0;
  for (const t of SIM_TRAITS) d += Math.abs(a.traits[t] - b.traits[t]);
  for (const v of SIM_VALUES) d += Math.abs(a.values[v] - b.values[v]);
  d /= SIM_TRAITS.length + SIM_VALUES.length;
  const gap = Math.abs(a.birthWeek - b.birthWeek) / 52;
  return clamp((SIM_MEAN - d) / 11 - Math.max(0, gap - 8) * 0.02, -1, 1);
}
/** Unerklärliche „Chemie“ zwischen zweien, fest für das Paar, -1..1 */
export function chemistry(a: Person, b: Person, salt = 0): number {
  let h = Math.imul((a.seed ^ b.seed) + salt * 7919, 2654435761);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  return (((h ^ (h >>> 13)) >>> 0) / 4294967295) * 2 - 1;
}
/** Wie angenehm ist p im Umgang? etwa -1..1 */
export function pleasantness(p: Person): number {
  const t = p.traits;
  return (
    0.4 * dev(t.agreeableness) + 0.25 * dev(t.empathy) + 0.2 * dev(t.honesty) + 0.2 * dev(t.charisma) -
    Math.max(0, p.state.entitlement - 35) * 0.008 - Math.max(0, p.state.stress - 60) * 0.004 - p.state.addiction * 0.003
  );
}

// ---------- Haushalt ----------
/** Auszugsalter, je nach Person 19–25 */
const moveOutAge = (p: Person) => 19 + (p.seed % 60) / 10;
export const cohabits = (w: World, p: Person) => !!p.partnerId && (rel(w, p.id, p.partnerId)?.kind === 'spouse' || p.flags['social.cohabit'] !== undefined);
/** Bei welchem Elternteil lebt die Person noch? null = eigener Haushalt */
export function residentParent(w: World, p: Person): Person | null {
  if (!p.parentIds.length) return null;
  const y = age(w, p);
  if (y >= ADULT && (y >= moveOutAge(p) || p.childIds.length > 0 || cohabits(w, p) || p.occupation === 'ruler')) return null;
  const first = p.flags['social.livesWith'] ?? 0;
  for (const i of [first, 0, 1]) {
    const q = w.people[p.parentIds[i] ?? ''];
    if (q?.alive && q.occupation !== 'prisoner') return q;
  }
  return null;
}
/** Haushalts-Schlüssel je lebender Person; gleicher Schlüssel = gemeinsame Wohnung. */
export function householdOf(w: World): Map<Id, Id> {
  const home = new Map<Id, Id>();
  const find = (p: Person, depth: number): Id => {
    const known = home.get(p.id);
    if (known) return known;
    let key = p.id;
    if (p.occupation !== 'prisoner') {
      const parent = depth < 4 ? residentParent(w, p) : null;
      if (parent) key = find(parent, depth + 1);
      else if (p.partnerId && cohabits(w, p) && w.people[p.partnerId]?.occupation !== 'prisoner') key = p.id < p.partnerId ? p.id : p.partnerId;
    }
    home.set(p.id, key);
    return key;
  };
  for (const id of w.order) {
    const p = w.people[id];
    if (p?.alive) find(p, 0);
  }
  return home;
}
/** Gemeinsame minderjährige Kinder */
export const sharedKids = (w: World, a: Person, b: Person) =>
  a.childIds.map((id) => w.people[id]).filter((k): k is Person => !!k && k.alive && k.parentIds.includes(b.id) && age(w, k) < ADULT);

/**
 * Gefühl verändern mit Sättigung: Wer schon sehr mag, wird durch ein weiteres Lob kaum inniger.
 * Verhindert, dass Werte ins Extreme laufen.
 */
export function feel(r: Relation, d: Partial<Record<'affection' | 'trust' | 'respect' | 'fear' | 'attraction' | 'familiarity' | 'grievance' | 'debt', number>>) {
  for (const k of Object.keys(d) as (keyof typeof d)[]) {
    const x = d[k]!;
    const signed = k === 'affection' || k === 'debt';
    const v = r[k];
    const room = x > 0 ? (100 - v) / (signed ? 80 : 60) : (v + (signed ? 100 : 0)) / (signed ? 80 : 40);
    r[k] = clamp(v + x * clamp(room, 0, 1), signed ? -100 : 0, 100);
  }
}
/** Hat eine der beiden Personen den Kontakt zur anderen abgebrochen? */
export const fledFrom = (a: Person, b: Person) => a.flags[`mind.fled.${b.id}`] !== undefined || b.flags[`mind.fled.${a.id}`] !== undefined;
