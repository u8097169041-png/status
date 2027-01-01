/** Beziehungen setzen und ableiten: beide Kanten stimmig, Stammbaum und Partnerschaft gepflegt. */
import { age, clamp, ensureRel, inverseKind, isKin, KIN, lerp, living, rel, relsOf, type Ctx } from '../core';
import type { Id, Person, Relation, RelationKind, World } from '../types';
import { bothAdult, canRomance, chemistry, EMOTIONAL, isCouple, mayStayCouple, related, STRUCTURAL } from './rules';
import { syncStructure } from './structure';

const MIN_PARENT_GAP = 13; // Jahre zwischen Elternteil und Kind
const SPREAD = 7; // persönliche Abweichung vom Startwert der Beziehungsart
const MIRROR = 0.6; // wie stark die Gegenseite das vorgegebene Gefühl teilt
const LOOSE_TIES = 4; // flüchtige Bekannte für sonst Unverbundene
const SMALL_WORLD = 6; // in kleinen Welten kennt jeder jeden flüchtig

/** Startwerte je Art: Zuneigung, Vertrauen, Vertrautheit, Respekt, Furcht */
const START: Record<RelationKind, [number, number, number, number, number]> = {
  stranger: [0, 30, 2, 50, 0], acquaintance: [10, 40, 15, 50, 0], friend: [48, 58, 50, 55, 0], bestFriend: [74, 76, 78, 62, 0], crush: [45, 50, 25, 60, 0],
  partner: [70, 68, 60, 60, 0], spouse: [68, 70, 82, 60, 0], ex: [0, 32, 72, 45, 2], parent: [56, 66, 76, 58, 8], child: [72, 62, 80, 50, 0],
  sibling: [44, 56, 72, 50, 0], relative: [30, 50, 42, 52, 0], classmate: [12, 42, 32, 50, 0], colleague: [13, 45, 32, 52, 0], boss: [6, 42, 28, 56, 14],
  subordinate: [12, 48, 28, 50, 0], teacher: [10, 48, 26, 56, 8], pupilOf: [16, 45, 26, 48, 0], neighbor: [10, 42, 24, 50, 0], rival: [-28, 24, 42, 55, 6],
  enemy: [-62, 8, 50, 35, 18], ruler: [0, 32, 12, 55, 32], subject: [5, 38, 8, 42, 0], mentor: [42, 62, 46, 72, 0], mentee: [38, 55, 46, 52, 0],
};

const structuralOf = (r: Relation): RelationKind | null => (STRUCTURAL.includes(r.kind) ? r.kind : r.role && STRUCTURAL.includes(r.role) ? r.role : null);

// ---------- Partnerschaft ----------
/** Ein Paar werden; frühere Partner beider werden Ex. Prüft die Romantik-Grenze; false = nicht erlaubt. */
export function becomeCouple(w: World, a: Person, b: Person, kind: 'partner' | 'spouse' = 'partner'): boolean {
  if (!mayStayCouple(w, a, b)) return false;
  for (const [p, q] of [[a, b], [b, a]] as const) {
    const old = p.partnerId ? w.people[p.partnerId] : undefined;
    if (old && old.id !== q.id) endCouple(w, p, old);
  }
  const k = kind === 'spouse' && bothAdult(w, a, b) ? 'spouse' : 'partner';
  ensureRel(w, a.id, b.id);
  for (const [p, q] of [[a, b], [b, a]] as const) {
    const r = rel(w, p.id, q.id)!;
    r.role = structuralOf(r);
    if (!isCouple(r)) r.sinceWeek = w.week;
    r.kind = k;
    // Neues Paar (auch nach Verwitwung) zählt ab jetzt, nicht ab der früheren Beziehung
    if (p.partnerId !== q.id) p.flags['social.pairWeek'] = w.week;
    p.partnerId = q.id;
    p.flags['social.pairWeek'] ??= w.week;
    if (k === 'spouse') p.flags['social.marriedWeek'] = w.week;
  }
  return true;
}
const COUPLE_FLAGS = ['cohabit', 'pairWeek', 'marriedWeek', 'crisis', 'affair', 'affairWith'] as const;
/** Partnerschaft auflösen: beide Kanten -> ex, Kinder wohnen beim zugewandteren Elternteil. */
export function endCouple(w: World, a: Person, b: Person): void {
  for (const [p, q] of [[a, b], [b, a]] as const) {
    if (p.partnerId === q.id) {
      p.partnerId = null;
      for (const f of COUPLE_FLAGS) delete p.flags[`social.${f}`];
      p.flags['social.singleSince'] = w.week;
    }
    const r = rel(w, p.id, q.id);
    if (r && isCouple(r)) { r.kind = 'ex'; r.sinceWeek = w.week; }
  }
  const warm = (p: Person, k: Person) => (rel(w, k.id, p.id)?.affection ?? 0) + p.traits.agreeableness * 0.5 + p.traits.conscientiousness * 0.3 + (p.gender === 'female' ? 12 : 0);
  for (const id of a.childIds) {
    const k = w.people[id];
    if (!k?.alive || !k.parentIds.includes(b.id)) continue;
    k.flags['social.livesWith'] = k.parentIds.indexOf(warm(a, k) >= warm(b, k) ? a.id : b.id);
  }
}

// ---------- Stammbaum ----------
function unlinkParent(child: Person, parent: Person) {
  child.parentIds = child.parentIds.filter((x) => x !== parent.id);
  parent.childIds = parent.childIds.filter((x) => x !== child.id);
}
function linkParent(child: Person, parent: Person) {
  if (!child.parentIds.includes(parent.id) && child.parentIds.length < 2) child.parentIds.push(parent.id);
  if (child.parentIds.includes(parent.id) && !parent.childIds.includes(child.id)) parent.childIds.push(child.id);
}
/** Verwandtschaft eintragen; verdrängt alles Romantische. */
function makeKin(w: World, a: Person, b: Person, kind: RelationKind) {
  const r0 = rel(w, a.id, b.id);
  if (isCouple(r0) || a.partnerId === b.id) endCouple(w, a, b);
  const fresh = !r0;
  ensureRel(w, a.id, b.id, 'stranger');
  if (kind === 'parent') { unlinkParent(b, a); linkParent(a, b); }
  else if (kind === 'child') { unlinkParent(a, b); linkParent(b, a); }
  else { unlinkParent(a, b); unlinkParent(b, a); }
  for (const [p, q, k] of [[a, b, kind], [b, a, inverseKind(kind)]] as const) {
    const r = rel(w, p.id, q.id)!;
    if (r.kind !== k) {
      const other = KIN.includes(r.kind) ? r.role : (structuralOf(r) ?? (r.kind === 'rival' || r.kind === 'enemy' || r.kind === 'bestFriend' ? r.kind : null));
      r.role = other && KIN.includes(other) ? null : other;
      r.kind = k;
    }
    r.attraction = 0;
    if (fresh) startValues(r, p, q);
  }
}
function startValues(r: Relation, p: Person, q: Person) {
  const s = START[r.kind];
  const x = chemistry(p, q, 3) * SPREAD;
  r.affection = clamp(s[0] + x, -100);
  r.trust = clamp(s[1] + x * 0.7);
  r.familiarity = Math.max(r.familiarity, s[2]);
  r.respect = clamp(s[3] + x * 0.4);
  r.fear = s[4];
}

/** Widersprüche auflösen: unmögliche Altersverhältnisse, verbotene Romantik. */
function plausibleKind(w: World, a: Person, b: Person, kind: RelationKind): RelationKind {
  const older = age(w, b) - age(w, a); // wie viel älter b ist
  if (kind === 'parent' || kind === 'child') {
    const gap = kind === 'parent' ? older : -older;
    if (gap >= MIN_PARENT_GAP) return kind;
    return gap <= -MIN_PARENT_GAP ? inverseKind(kind) : 'sibling';
  }
  if (kind === 'partner' || kind === 'spouse' || kind === 'crush' || kind === 'ex') {
    if (related(w, a, b)) return 'relative';
    if (kind === 'ex' && isCouple(rel(w, a.id, b.id))) return 'ex';
    if (!(kind === 'crush' ? canRomance(w, a, b, { established: true }) : mayStayCouple(w, a, b))) return Math.max(age(w, a), age(w, b)) < 18 ? 'friend' : 'acquaintance';
    if (kind === 'spouse' && !bothAdult(w, a, b)) return 'partner';
  }
  return kind;
}
type Init = { affection?: number; trust?: number; fear?: number; respect?: number; locked?: boolean };

/** Beziehungsart setzen und beide Kanten stimmig initialisieren. kind = was b für a ist. */
export function setRelation(w: World, a: Id, b: Id, kindIn: RelationKind, init: Init = {}): void {
  const A = w.people[a];
  const B = w.people[b];
  if (!A || !B || a === b) return;
  const kind = plausibleKind(w, A, B, kindIn);
  const before = rel(w, a, b);
  const wasBack = rel(w, b, a);
  const freshBack = !wasBack || wasBack.kind === 'stranger';
  const oldKind = before?.kind;
  const atStart = w.week === 0;
  const emotional = EMOTIONAL.includes(kind);
  let keepCouple = false;
  if (isCouple(before) && !isCouple({ kind } as Relation) && !KIN.includes(kind)) {
    // „Chefin“ zusätzlich zur Ehe trennt niemanden; „Ex“, „Freundin“, „Feind“ dagegen schon (außer in der Ausgangsbeschreibung)
    keepCouple = STRUCTURAL.includes(kind) || (atStart && emotional);
    if (!keepCouple) endCouple(w, A, B);
  }
  if (KIN.includes(kind)) makeKin(w, A, B, before && isKin(before) && kind === 'relative' && KIN.includes(before.kind) ? before.kind : kind);
  else if (kind === 'partner' || kind === 'spouse') {
    const mate = rel(w, a, b);
    const fresh = !mate;
    becomeCouple(w, A, B, kind);
    if (bothAdult(w, A, B) && (kind === 'spouse' || atStart)) for (const p of [A, B]) p.flags['social.cohabit'] ??= w.week;
    if (fresh) for (const [p, q] of [[A, B], [B, A]] as const) startValues(rel(w, p.id, q.id)!, p, q);
    if (canRomance(w, A, B, { established: true })) {
      for (const [p, q] of [[A, B], [B, A]] as const) { const r = rel(w, p.id, q.id)!; r.attraction = Math.max(r.attraction, clamp(40 + q.traits.attractiveness * 0.3 + chemistry(p, q, 1) * 12)); }
    }
  } else {
    ensureRel(w, a, b, 'stranger');
    const r = rel(w, a, b)!;
    const k = rel(w, b, a)!;
    assign(r, kind, atStart, keepCouple, init.affection);
    const inv = kind === 'crush' ? 'acquaintance' : inverseKind(kind);
    // Gefühle der Gegenseite bleiben, wenn sie schon eigene hat
    if (!emotional && !(kind === 'acquaintance' && atStart)) assign(k, inv, atStart, keepCouple, undefined);
    else if (!EMOTIONAL.includes(k.kind) && k.kind !== 'ex' && (kind !== 'crush' || k.kind === 'stranger')) assign(k, inv, atStart, keepCouple, undefined);
    if (kind === 'crush') r.attraction = Math.max(r.attraction, 68);
  }
  const r = rel(w, a, b)!;
  const k = rel(w, b, a)!;
  if (r.kind !== oldKind && !isKin(before) && !keepCouple) startValues(r, A, B);
  if (freshBack || (k.kind === inverseKind(r.kind) && wasBack && r.kind !== oldKind && !isCouple(r) && !isKin(r) && emotional && Math.sign(k.affection) !== Math.sign(START[k.kind][0]))) startValues(k, B, A);
  const mirror = freshBack || isCouple(r) ? MIRROR : 0;
  if (init.affection !== undefined) {
    r.affection = clamp(init.affection, -100);
    if (mirror && kind !== 'crush') k.affection = clamp(lerp(k.affection, init.affection, mirror), -100);
  }
  if (init.trust !== undefined) { r.trust = clamp(init.trust); if (mirror) k.trust = clamp(lerp(k.trust, init.trust, mirror)); }
  if (init.fear !== undefined) r.fear = clamp(init.fear);
  if (init.respect !== undefined) r.respect = clamp(init.respect);
  for (const e of [r, k]) {
    if (e.affection < -20) e.grievance = Math.max(e.grievance, -e.affection * 0.6);
    if (init.locked !== undefined) e.locked = init.locked;
  }
  r.lastContact = k.lastContact = w.week;
}
function assign(r: Relation, kind: RelationKind, atStart: boolean, keepCouple: boolean, affection: number | undefined) {
  if (r.kind === kind) return;
  const structural = STRUCTURAL.includes(kind);
  if (KIN.includes(r.kind)) { if (kind !== 'friend' && kind !== 'acquaintance' && kind !== 'stranger' && kind !== 'ex' && kind !== 'crush') r.role = kind; return; }
  if (keepCouple) { if (structural) r.role = kind; return; }
  if (structural) {
    const agree = affection === undefined || (r.kind === 'friend' || r.kind === 'bestFriend' || r.kind === 'crush' ? affection > 12 : affection < 0);
    if (EMOTIONAL.includes(r.kind) && atStart && agree) { r.role = kind; return; }
    r.role = null;
  } else r.role = kind === 'acquaintance' || kind === 'stranger' ? null : structuralOf(r);
  r.kind = kind;
}

// ---------- Ableiten ----------
/** Kanten aus dem Stammbaum: Eltern, Geschwister, Großeltern, Onkel/Tanten, Cousins. */
function deriveKin(w: World) {
  const all = w.order.map((id) => w.people[id]!).filter(Boolean);
  for (const p of all) {
    for (const id of p.parentIds) { const q = w.people[id]; if (q && (!q.childIds.includes(p.id) || rel(w, p.id, id)?.kind !== 'parent')) makeKin(w, p, q, 'parent'); }
    for (const id of p.childIds) { const q = w.people[id]; if (q && !q.parentIds.includes(p.id)) makeKin(w, q, p, 'parent'); }
  }
  // Ausgangslage: Ehepaar mit Kind, bei dem nur ein Elternteil genannt ist
  if (w.week === 0) {
    for (const p of all) {
      if (p.parentIds.length !== 1) continue;
      const one = w.people[p.parentIds[0]!]!;
      const mate = one.partnerId ? w.people[one.partnerId] : undefined;
      if (mate && rel(w, one.id, mate.id)?.kind === 'spouse' && !rel(w, p.id, mate.id) && age(w, mate) - age(w, p) >= MIN_PARENT_GAP + 3) makeKin(w, p, mate, 'parent');
    }
  }
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]!;
      const b = all[j]!;
      const r = rel(w, a.id, b.id);
      if (isKin(r)) continue;
      if (a.parentIds.some((x) => b.parentIds.includes(x))) makeKin(w, a, b, 'sibling');
      else if ((a.parentIds.length || b.parentIds.length) && related(w, a, b)) makeKin(w, a, b, 'relative');
      else if (!r || r.kind === 'acquaintance' || r.kind === 'stranger') {
        // Schwiegereltern, Schwager, Stiefkinder gehören zur Familie
        const inLaw = (x: Person, y: Person) => {
          const s = x.partnerId ? w.people[x.partnerId] : undefined;
          if (!s || rel(w, x.id, s.id)?.kind !== 'spouse') return false;
          const k = rel(w, s.id, y.id)?.kind;
          return s.id !== y.id && (k === 'parent' || k === 'child' || k === 'sibling');
        };
        if (inLaw(a, b) || inLaw(b, a)) makeKin(w, a, b, 'relative');
      }
    }
  }
}
/** Wer niemanden kennt, kennt ein paar Menschen seiner Umgebung flüchtig. */
function looseTies(c: Ctx) {
  const { w } = c;
  const ps = living(w);
  if (ps.length < 2) return;
  for (const p of ps) {
    if (relsOf(w, p.id).length) continue;
    const near = ps.filter((q) => q !== p).sort((x, y) => Math.abs(x.birthWeek - p.birthWeek) - Math.abs(y.birthWeek - p.birthWeek) || (x.id < y.id ? -1 : 1));
    for (const q of near.slice(0, ps.length <= SMALL_WORLD ? near.length : LOOSE_TIES)) setRelation(w, p.id, q.id, 'acquaintance');
  }
}
/** Nach dem Anlegen von Personen (auch später wiederholbar): fehlende Kanten ableiten. */
export function initSocial(c: Ctx): void {
  deriveKin(c.w);
  syncStructure(c.w);
  looseTies(c);
}
