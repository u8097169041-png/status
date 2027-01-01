/** Wöchentlicher Beziehungsalltag: Kontakt, Entwicklung, Verfall, Heilung, Übergänge, Ansteckung, Dreiecke, Gruppenklima. */
import { addEvent, age, clamp, dev, ensureRel, isKin, living, rel, relsOf, remember, shift, type Ctx } from '../core';
import type { Id, Person, Relation, World } from '../types';
import { gossipTick } from './gossip';
import { newcomerTick } from './newcomers';
import { initSocial } from './relations';
import { coupleBaseline, driftAttraction, romanceTick } from './romance';
import { canRomance, chemistry, fledFrom, householdOf, isCouple, pleasantness, similarity, STRUCTURAL } from './rules';
import { echo, nm, say } from './text';

const DRIFT = 0.018; // Annäherung der Zuneigung an das Grundniveau je Kontaktwoche
const DECAY = 0.004; // Verblassen ohne Kontakt
const FAMILIAR_GAIN = 0.9;
const FAMILIAR_LOSS = 0.1;
const HEAL = 0.012; // Anteil der Verletzung, der je Woche heilt
const FRIEND_ON = 38; const FRIEND_OFF = 22;
const BEST_ON = 64; const BEST_OFF = 50;
const RIVAL_ON = -24; const RIVAL_OFF = -10;
const ENEMY_ON = -52; const ENEMY_OFF = -35;
const MAX_BEST = 2;
const MEET_RATE = 0.12; // Jahreswahrscheinlichkeit, jemanden Unbekannten derselben Welt kennenzulernen

/** Wie häufig und eng ist der Kontakt in dieser Woche? 0 = keiner, 1 = gemeinsamer Haushalt */
function contactLevel(c: Ctx, a: Person, b: Person, ab: Relation, ba: Relation, home: Map<Id, Id>): number {
  if (fledFrom(a, b)) return c.rng.chance(0.01) ? 0.2 : 0;
  if (home.get(a.id) === home.get(b.id)) return 1;
  if (a.occupation === 'prisoner' || b.occupation === 'prisoner') return (isKin(ab) || isCouple(ab)) && c.rng.chance(0.15) ? 0.3 : 0;
  if (isCouple(ab)) return c.rng.chance(0.9) ? 0.8 : 0;
  const kinds = [ab.kind, ab.role];
  if (kinds.some((k) => k === 'classmate' || k === 'colleague' || k === 'teacher' || k === 'pupilOf' || k === 'boss' || k === 'subordinate')) return c.rng.chance(0.75) ? 0.55 : 0;
  const liking = (ab.affection + ba.affection) / 2;
  if (liking < -15) return c.rng.chance(0.04) ? 0.3 : 0;
  let p = 0.12 + Math.max(0, liking) * 0.006 + dev(a.traits.extraversion) * 0.04 + dev(b.traits.extraversion) * 0.04;
  if (isKin(ab)) p += 0.15;
  if (kinds.includes('neighbor')) p += 0.2;
  return c.rng.chance(p) ? 0.45 : 0;
}
/** Wohin sich die Zuneigung von a zu b bei regelmäßigem Umgang entwickelt. */
export function baseline(w: World, a: Person, b: Person, r: Relation): number {
  let x: number;
  if (isCouple(r)) x = coupleBaseline(w, a, b);
  else {
    x = 8 + similarity(w, a, b) * 40 + pleasantness(b) * 28 + chemistry(a, b) * 26 + dev(a.traits.agreeableness) * 10;
    if (isKin(r)) x = x * 0.7 + 38;
    else if (r.kind === 'mentor' || r.kind === 'mentee') x += 14;
    else if (r.kind === 'rival' || r.kind === 'enemy') x -= 8;
    if (r.kind === 'boss' || r.role === 'boss' || r.kind === 'ruler') x -= Math.max(0, b.state.entitlement - 30) * 0.3;
  }
  return clamp(x - r.grievance * 0.75 - r.fear * 0.35, -95, 95);
}
function evolve(c: Ctx, a: Person, b: Person, r: Relation, contact: number) {
  const { w } = c;
  if (contact > 0) {
    const goal = baseline(w, a, b, r);
    const noise = c.rng.normal(0, 0.9) * contact;
    r.affection = clamp(r.affection + (goal - r.affection) * DRIFT * contact + noise, -100);
    const trustGoal = clamp(48 + dev(b.traits.honesty) * 22 + dev(a.traits.agreeableness) * 10 + r.affection * 0.25 - r.grievance * 0.5);
    r.trust = clamp(r.trust + (trustGoal - r.trust) * DRIFT * contact);
    r.familiarity = clamp(r.familiarity + FAMILIAR_GAIN * contact * (1 - r.familiarity / 110));
    r.respect = clamp(r.respect + (50 + dev(b.traits.conscientiousness) * 12 + dev(b.traits.honesty) * 10 + (b.reputation - 50) * 0.3 - r.respect) * 0.008);
    r.lastContact = w.week;
    driftAttraction(w, a, b, r, contact);
  } else if (w.week - r.lastContact > 6) {
    const slow = isKin(r) || isCouple(r) ? 0.25 : r.familiarity > 70 ? 0.6 : 1;
    const stay = isKin(r) ? 25 : 0;
    r.affection += (stay - r.affection) * DECAY * slow;
    r.familiarity = clamp(r.familiarity - FAMILIAR_LOSS * slow);
    r.attraction *= 1 - DECAY * 2;
  }
  // Grenzen gelten auch ohne Kontakt, etwa nach dem 18. Geburtstag
  if (r.attraction > 0 && !canRomance(w, a, b, { established: true })) r.attraction = 0;
  if (r.grievance > 0) {
    const forgive = clamp(1 + dev(a.traits.agreeableness) * 0.8 - dev(a.traits.neuroticism) * 0.4, 0.25, 2);
    r.grievance = Math.max(0, r.grievance - r.grievance * HEAL * forgive - 0.04);
  }
  if (r.fear > 0) r.fear = Math.max(0, r.fear * 0.99 - 0.03);
  r.debt *= 0.995;
}

const bestCount = (w: World, id: Id) => relsOf(w, id).filter((r) => r.kind === 'bestFriend').length;
function become(r: Relation, kind: Relation['kind'], week: number) {
  if (STRUCTURAL.includes(r.kind)) r.role = r.kind;
  r.kind = kind; r.sinceWeek = week;
}
function calm(r: Relation, week: number) {
  r.kind = r.role && STRUCTURAL.includes(r.role) ? r.role : 'acquaintance';
  r.role = null; r.sinceWeek = week;
}
/** Übergänge Bekannte → Freunde → beste Freunde, Rivalen, Feinde; Ereignis nur beim Wechsel. */
function transition(c: Ctx, a: Person, b: Person, r: Relation, back: Relation) {
  const { w } = c;
  if (r.locked || isCouple(r) || isKin(r) || r.kind === 'ex' || r.kind === 'crush') return;
  const neutral = r.kind === 'acquaintance' || r.kind === 'stranger' || STRUCTURAL.includes(r.kind);
  const x = r.affection;
  const event = (title: string, text: string, importance: number, valence: number) =>
    addEvent(w, { kind: valence > 0 ? 'friendship' : 'conflict', title, text, who: [a.id, b.id], importance, valence });
  if (neutral) {
    if (x >= FRIEND_ON && r.familiarity >= 32 && age(w, a) >= 4) {
      become(r, 'friend', w.week);
      if (back.kind === 'friend' || back.kind === 'bestFriend') event(`${nm(w, a)} und ${nm(w, b)} sind befreundet`, say(c, `${nm(w, a)} und ${nm(w, b)} verbringen immer mehr Zeit miteinander – aus Bekannten werden Freunde.`, `Zwischen ${nm(w, a)} und ${nm(w, b)} ist eine Freundschaft gewachsen.`), 30, 45);
    } else if (x <= RIVAL_ON && r.familiarity >= 20 && age(w, a) >= 6) {
      become(r, 'rival', w.week);
      if (back.kind !== 'rival' && back.kind !== 'enemy') event(`${nm(w, a)} und ${nm(w, b)} geraten in Konkurrenz`, say(c, `${nm(w, a)} sieht in ${nm(w, b)} inzwischen vor allem eine Konkurrenz.`, `${nm(w, a)} kann mit ${nm(w, b)} immer weniger anfangen und geht auf Gegenkurs.`) + echo(w, a, b, -1), 28, -30);
    }
  } else if (r.kind === 'friend') {
    if (x < FRIEND_OFF) {
      calm(r, w.week);
      if (back.kind !== 'friend' && back.kind !== 'bestFriend' && r.familiarity > 30) event(`${nm(w, a)} und ${nm(w, b)} leben sich auseinander`, `Die Freundschaft zwischen ${nm(w, a)} und ${nm(w, b)} ist eingeschlafen.${echo(w, a, b, -1)}`, 26, -25);
    } else if (x >= BEST_ON && r.familiarity >= 60 && r.trust >= 58 && bestCount(w, a.id) < MAX_BEST) {
      become(r, 'bestFriend', w.week);
      if (back.kind === 'bestFriend') event(`${nm(w, a)} und ${nm(w, b)} sind beste Freunde`, `${nm(w, a)} und ${nm(w, b)} erzählen sich inzwischen alles.`, 40, 60);
    }
  } else if (r.kind === 'bestFriend') {
    if (x < BEST_OFF) become(r, 'friend', w.week);
  } else if (r.kind === 'rival') {
    if (x <= ENEMY_ON || (r.grievance > 70 && x < RIVAL_ON)) {
      become(r, 'enemy', w.week);
      if (back.kind !== 'enemy') event(`${nm(w, a)} sieht in ${nm(w, b)} einen Feind`, `Für ${nm(w, a)} ist ${nm(w, b)} zum Feindbild geworden.${echo(w, a, b, -1)}`, 45, -55);
    } else if (x > RIVAL_OFF && r.grievance < 35) calm(r, w.week);
  } else if (r.kind === 'enemy' && x > ENEMY_OFF && r.grievance < 55) become(r, 'rival', w.week);
}

/** Stimmung steckt im Haushalt an. */
function contagion(w: World, home: Map<Id, Id>) {
  const groups = new Map<Id, Person[]>();
  for (const [id, key] of home) { const g = groups.get(key); if (g) g.push(w.people[id]!); else groups.set(key, [w.people[id]!]); }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const mood = g.reduce((s, p) => s + p.state.mood, 0) / g.length;
    const stress = g.reduce((s, p) => s + p.state.stress, 0) / g.length;
    for (const p of g) {
      const k = clamp(0.03 + dev(p.traits.empathy) * 0.025, 0, 0.08);
      shift(p, 'mood', (mood - p.state.mood) * k);
      shift(p, 'stress', (stress - p.state.stress) * k);
    }
  }
}
/** Dreiecke: Der Feind meines Freundes wird unsympathisch; Eifersucht in Partnerschaften. */
function triangles(c: Ctx, p: Person) {
  const { w } = c;
  const rels = relsOf(w, p.id);
  if (rels.length < 2) return;
  const close = rels.filter((r) => r.kind === 'friend' || r.kind === 'bestFriend' || isCouple(r));
  if (!close.length) return;
  const f = c.rng.pick(close);
  const third = c.rng.pick(rels);
  if (third.b !== f.b) {
    const theirs = rel(w, f.b, third.b);
    if (theirs && theirs.affection < -30 && !isKin(third) && !isCouple(third)) third.affection = clamp(third.affection - 1.5 * (f.affection / 100), -100);
  }
  const mate = p.partnerId ? w.people[p.partnerId] : undefined;
  if (!mate?.alive) return;
  const m = rel(w, p.id, mate.id);
  if (!m) return;
  for (const o of relsOf(w, mate.id)) {
    if (o.b === p.id || isKin(o) || o.attraction < 55 || w.week - o.lastContact > 2) continue;
    const jealous = clamp(dev(p.traits.neuroticism) + 0.4 - dev(p.state.selfEsteem) * 0.5, 0, 1.5);
    if (!c.rng.chance(0.04 * jealous)) continue;
    m.grievance = clamp(m.grievance + 6); m.trust = clamp(m.trust - 4);
    shift(p, 'stress', 4);
    remember(w, p, { text: `${p.firstName} ist eifersüchtig, weil ${mate.firstName} sich auffällig gut mit ${w.people[o.b]!.firstName} versteht.`, valence: -35, intensity: 30, about: [mate.id, o.b], tag: 'jealousy' });
    return;
  }
}
/** Gelegentlich lernt man jemanden aus derselben Welt neu kennen. */
function meet(c: Ctx, p: Person, ps: Person[]) {
  const { w } = c;
  if (!c.rng.yearly(MEET_RATE * (1 + dev(p.traits.extraversion)))) return;
  const q = c.rng.pick(ps);
  if (q === p || rel(w, p.id, q.id) || age(w, p) < 5 || age(w, q) < 5) return;
  ensureRel(w, p.id, q.id);
}
function orgClimate(w: World) {
  for (const o of Object.values(w.orgs)) {
    const members = living(w).filter((p) => p.orgIds.includes(o.id));
    if (!members.length) continue;
    let sum = 0; let n = 0;
    for (const a of members) for (const b of members) {
      const r = a === b ? undefined : rel(w, a.id, b.id);
      if (r) { sum += r.affection; n++; }
    }
    const leader = o.leaderId ? w.people[o.leaderId] : undefined;
    const goal = clamp(50 + (n ? sum / n : 0) * 0.4 + (leader?.alive ? pleasantness(leader) * 22 : 0) + (o.prosperity - 50) * 0.2);
    o.climate = clamp(o.climate + (goal - o.climate) * 0.1);
  }
}

export function socialTick(c: Ctx): void {
  const { w } = c;
  const monthly = w.week % 4 === 0;
  if (monthly) initSocial(c);
  const home = householdOf(w);
  const ps = living(w);
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i]!;
      const b = ps[j]!;
      const ab = w.relations[`${a.id}>${b.id}`];
      const ba = w.relations[`${b.id}>${a.id}`];
      if (!ab || !ba) continue;
      const level = contactLevel(c, a, b, ab, ba, home);
      evolve(c, a, b, ab, level);
      evolve(c, b, a, ba, level);
      // Gegenseitigkeit: Wer spürt, dass er gemocht oder abgelehnt wird, reagiert darauf
      if (level > 0) {
        const diff = ab.affection - ba.affection;
        if (!isKin(ab)) { ab.affection = clamp(ab.affection - diff * 0.006 * level, -100); ba.affection = clamp(ba.affection + diff * 0.006 * level, -100); }
      }
      if ((w.week + i + j) % 4 === 0) { transition(c, a, b, ab, ba); transition(c, b, a, ba, ab); }
    }
  }
  contagion(w, home);
  if (monthly) {
    for (const p of ps) { triangles(c, p); meet(c, p, ps); }
    orgClimate(w);
  }
  romanceTick(c);
  gossipTick(c);
  if (monthly) newcomerTick(c);
}
