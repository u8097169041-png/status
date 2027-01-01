/** Strukturelle Rollen aus Schule, Arbeit und Herrschaft: entstehen und vergehen mit dem gemeinsamen Ort. */
import { age, ensureRel, inverseKind, isKin, living, rel } from '../core';
import type { Person, Relation, RelationKind, World } from '../types';
import { chemistry, isCouple, STRUCTURAL } from './rules';

const PEER_GAP = 2; // Jahre: wer so nah beieinander ist, sitzt in denselben Klassen
const UNI_GAP = 4;
const BIG_ORG = 8; // ab dieser Größe kennen sich nicht mehr alle
const BIG_ORG_LINK = 0.45; // Anteil der Paare, die sich dann kennen
const RULER_POWER = 45; // darunter ist niemand mehr Herrscher

const works = (p: Person) => !!p.job || ['employed', 'selfEmployed', 'apprentice', 'ruler', 'criminal'].includes(p.occupation);
const inSchool = (p: Person) => !!p.education.track || p.occupation === 'pupil' || p.occupation === 'student' || p.occupation === 'apprentice';
const schoolLike = (p: Person) => p.occupation === 'pupil';
const mates = (w: World, a: Person, b: Person) => {
  if (!inSchool(a) || !inSchool(b)) return false;
  const gap = Math.abs(a.birthWeek - b.birthWeek) / 52;
  const x = a.education.orgId;
  const y = b.education.orgId;
  if (x && y) return x === y && gap <= (w.orgs[x]?.kind === 'university' ? UNI_GAP : PEER_GAP);
  return schoolLike(a) && schoolLike(b) && gap <= PEER_GAP;
};
/** Was ist b für a aufgrund gemeinsamer Orte? */
export function structuralKind(w: World, a: Person, b: Person, size: (id: string) => number): RelationKind | null {
  if (mates(w, a, b)) return 'classmate';
  const ea = a.education.orgId;
  const eb = b.education.orgId;
  if (ea && inSchool(a) && b.job?.orgId === ea && age(w, b) >= 18) return 'teacher';
  if (eb && inSchool(b) && a.job?.orgId === eb && age(w, a) >= 18) return 'pupilOf';
  for (const id of a.orgIds) {
    if (!b.orgIds.includes(id)) continue;
    const o = w.orgs[id];
    if (!o) continue;
    const school = o.kind === 'school' || o.kind === 'university';
    if (school && !(a.job?.orgId === id && b.job?.orgId === id)) continue;
    if (o.kind === 'realm' && o.leaderId === b.id) return 'ruler';
    if (o.kind === 'realm' && o.leaderId === a.id) return 'subject';
    if (o.kind !== 'club') {
      if (o.leaderId === b.id) return 'boss';
      if (o.leaderId === a.id) return 'subordinate';
      if (o.kind === 'realm') continue;
    }
    if (size(id) > BIG_ORG && (chemistry(a, b, 11) + 1) / 2 > BIG_ORG_LINK) continue;
    return o.kind === 'club' ? 'acquaintance' : 'colleague';
  }
  const j = a.job?.orgId;
  if (j && j === b.job?.orgId) return w.orgs[j]?.leaderId === b.id ? 'boss' : w.orgs[j]?.leaderId === a.id ? 'subordinate' : 'colleague';
  return null;
}
/** Besteht die strukturelle Rolle noch? */
function stillHolds(w: World, a: Person, b: Person, k: RelationKind): boolean {
  switch (k) {
    case 'classmate': return inSchool(a) && inSchool(b) && !(a.education.orgId && b.education.orgId && a.education.orgId !== b.education.orgId);
    case 'colleague': case 'boss': case 'subordinate': {
      if (!works(a) || !works(b)) return false;
      const x = a.job?.orgId;
      const y = b.job?.orgId;
      return !(x && y && x !== y) || a.orgIds.some((o) => b.orgIds.includes(o));
    }
    case 'teacher': return inSchool(a) && works(b);
    case 'pupilOf': return inSchool(b) && works(a);
    case 'ruler': return b.occupation === 'ruler' || b.power >= RULER_POWER;
    case 'subject': return a.occupation === 'ruler' || a.power >= RULER_POWER;
    default: return true;
  }
}
const START_AFFECTION: Partial<Record<RelationKind, [number, number]>> = {
  classmate: [12, 22], colleague: [13, 22], boss: [6, 20], subordinate: [10, 20], teacher: [10, 18], pupilOf: [14, 18], ruler: [0, 8], subject: [4, 5], acquaintance: [9, 12],
};
function put(r: Relation, k: RelationKind) {
  if (r.locked || r.kind === k || r.role === k) return;
  if (r.kind === 'acquaintance' || r.kind === 'stranger' || (STRUCTURAL.includes(r.kind) && r.kind !== 'neighbor' && !isKin(r))) { r.kind = k; r.role = null; }
  else r.role = k;
}
/** Rolle entfernen, die keine Grundlage mehr hat */
function drop(r: Relation) {
  if (r.locked) return;
  if (STRUCTURAL.includes(r.kind)) { r.kind = 'acquaintance'; r.role = null; } else if (r.role && STRUCTURAL.includes(r.role)) r.role = null;
}
/** Alle strukturellen Rollen abgleichen (beim Start und monatlich). */
export function syncStructure(w: World): void {
  const ps = living(w);
  const sizes: Record<string, number> = {};
  for (const p of ps) for (const o of p.orgIds) sizes[o] = (sizes[o] ?? 0) + 1;
  const size = (id: string) => sizes[id] ?? 0;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i]!;
      const b = ps[j]!;
      let r = rel(w, a.id, b.id);
      const k = structuralKind(w, a, b, size);
      if (k) {
        const inv = inverseKind(k);
        if (!r) {
          r = ensureRel(w, a.id, b.id, k);
          for (const e of [r, rel(w, b.id, a.id)!]) {
            const s = START_AFFECTION[e.kind] ?? [8, 10];
            e.affection = s[0]; e.familiarity = s[1]; e.trust = 42;
          }
        } else {
          const back = rel(w, b.id, a.id)!;
          const cur = STRUCTURAL.includes(r.kind) ? r.kind : r.role;
          // vom Text vorgegebene Führung unterhalb der Spitze bleibt bestehen, solange der Rang passt
          const lead = k === 'colleague' && (cur === 'boss' || cur === 'subordinate') && (cur === 'boss' ? (b.job?.level ?? 1) >= (a.job?.level ?? 0) : (a.job?.level ?? 1) >= (b.job?.level ?? 0));
          if (!lead && !(k === 'acquaintance' && r.kind !== 'stranger') && !(isCouple(r) && k === 'classmate')) { put(r, k); put(back, inv); }
          continue;
        }
      } else if (r) {
        const cur = STRUCTURAL.includes(r.kind) ? r.kind : r.role && STRUCTURAL.includes(r.role) ? r.role : null;
        if (cur && !stillHolds(w, a, b, cur)) { drop(r); const back = rel(w, b.id, a.id); if (back) drop(back); }
      }
    }
  }
}
