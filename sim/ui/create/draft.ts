/** Reine Umformungen am Entwurf. */
import { inverseKind } from '../../engine/core';
import type { PersonDraft, RelationDraft, RelationKind, WorldDraft } from '../../engine/types';

const NAMES_FALLBACK = 'Neue Person';
/** Schlüssel der neuen Personen eindeutig machen und anhängen. */
export function mergeDraft(base: WorldDraft | null, add: WorldDraft): WorldDraft {
  if (!base || base.people.length === 0) return add;
  const used = new Set(base.people.map((p) => p.key));
  const map: Record<string, string> = {};
  for (const p of add.people) {
    let k = p.key;
    for (let i = 2; used.has(k); i++) k = `${p.key}_${i}`;
    used.add(k);
    map[p.key] = k;
  }
  const m = (k: string) => map[k] ?? k;
  return {
    ...base,
    people: [...base.people, ...add.people.map((p) => ({ ...p, key: m(p.key), goals: p.goals.map((g) => (g.targetKey ? { ...g, targetKey: m(g.targetKey) } : g)) }))],
    relations: [...base.relations, ...add.relations.map((r) => ({ ...r, a: m(r.a), b: m(r.b) }))],
    orgs: [...base.orgs, ...add.orgs.map((o) => ({ ...o, leaderKey: o.leaderKey ? m(o.leaderKey) : null, memberKeys: o.memberKeys.map(m) }))],
  };
}
/** Eine Person anhängen; Beziehungen dürfen auf vorhandene Schlüssel zeigen. */
export function addPerson(base: WorldDraft | null, p: PersonDraft, relations: RelationDraft[] = []): WorldDraft {
  const d: WorldDraft = base ?? { name: 'Neue Welt', description: '', people: [], relations: [], orgs: [], source: 'rules' };
  let key = p.key;
  for (let i = 2; d.people.some((x) => x.key === key); i++) key = `${p.key}_${i}`;
  const fix = (k: string) => (k === p.key ? key : k);
  return { ...d, people: [...d.people, { ...p, key, name: p.name || NAMES_FALLBACK }], relations: [...d.relations, ...relations.map((r) => ({ ...r, a: fix(r.a), b: fix(r.b) }))] };
}
export function removePerson(d: WorldDraft, key: string): WorldDraft {
  return {
    ...d,
    people: d.people.filter((p) => p.key !== key).map((p) => ({ ...p, goals: p.goals.filter((g) => g.targetKey !== key) })),
    relations: d.relations.filter((r) => r.a !== key && r.b !== key),
    orgs: d.orgs.map((o) => ({ ...o, leaderKey: o.leaderKey === key ? null : o.leaderKey, memberKeys: o.memberKeys.filter((k) => k !== key) })),
  };
}
export const patchPerson = (d: WorldDraft, key: string, patch: Partial<PersonDraft>, field?: string): WorldDraft => ({
  ...d,
  people: d.people.map((p) => p.key !== key ? p : { ...p, ...patch, pinned: field && !p.pinned.includes(field) ? [...p.pinned, field] : p.pinned }),
});
export const findRel = (d: WorldDraft, a: string, b: string) => d.relations.find((r) => r.a === a && r.b === b);
export function setRel(d: WorldDraft, a: string, b: string, patch: Partial<RelationDraft>): WorldDraft {
  const old = findRel(d, a, b);
  const next: RelationDraft = { ...(old ?? { a, b, kind: 'acquaintance', affection: 0, trust: 40, fear: 0, note: '' }), ...patch };
  const back = findRel(d, b, a);
  let relations = old ? d.relations.map((r) => (r === old ? next : r)) : [...d.relations, next];
  // Rollen müssen zueinander passen: Ist Viktor Maras Chef, ist Mara seine Untergebene.
  if (patch.kind && back && patch.kind !== old?.kind) relations = relations.map((r) => (r === back ? { ...r, kind: inverseKind(patch.kind!) } : r));
  return { ...d, relations };
}
export const removePair = (d: WorldDraft, a: string, b: string): WorldDraft => ({ ...d, relations: d.relations.filter((r) => !((r.a === a && r.b === b) || (r.a === b && r.b === a))) });
/** Jede Zweierbeziehung einmal. */
export function pairs(d: WorldDraft): RelationDraft[] {
  const seen = new Set<string>();
  return d.relations.filter((r) => {
    if (seen.has(`${r.b}>${r.a}`) || seen.has(`${r.a}>${r.b}`)) return false;
    seen.add(`${r.a}>${r.b}`);
    return true;
  });
}
/** Übliche Gefühlslage je Beziehungsart als Startwert beim Umstellen. */
export const KIND_START: Partial<Record<RelationKind, { affection: number; trust: number; fear: number }>> = {
  friend: { affection: 50, trust: 60, fear: 0 }, bestFriend: { affection: 75, trust: 80, fear: 0 }, crush: { affection: 55, trust: 50, fear: 5 }, partner: { affection: 70, trust: 70, fear: 0 },
  spouse: { affection: 60, trust: 70, fear: 0 }, ex: { affection: -5, trust: 30, fear: 0 }, parent: { affection: 60, trust: 65, fear: 8 }, child: { affection: 75, trust: 60, fear: 0 },
  sibling: { affection: 45, trust: 55, fear: 0 }, relative: { affection: 30, trust: 50, fear: 0 }, classmate: { affection: 10, trust: 40, fear: 0 }, colleague: { affection: 10, trust: 45, fear: 0 },
  boss: { affection: 0, trust: 40, fear: 20 }, subordinate: { affection: 5, trust: 45, fear: 0 }, rival: { affection: -25, trust: 20, fear: 10 }, enemy: { affection: -65, trust: 5, fear: 25 },
  ruler: { affection: -5, trust: 30, fear: 45 }, mentor: { affection: 45, trust: 65, fear: 0 }, stranger: { affection: 0, trust: 30, fear: 0 },
};
/** Was die Erkennung im Text gefunden hat, als Notiz unter dem Regler. */
export function evidenceFor(p: PersonDraft, field: string, value: number): string | undefined {
  if (p.pinned.includes(field) && !p.evidence.some((e) => e.field === field)) return `${Math.round(value)}, von dir festgelegt`;
  const e = p.evidence.find((x) => x.field === field);
  return e ? `${Math.round(value)}, weil im Text: ${e.text}` : undefined;
}
