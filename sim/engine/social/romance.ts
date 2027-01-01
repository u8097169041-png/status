/** Liebe: Anziehung, Schwärmerei, Paar, Zusammenziehen, Heirat, Krise, Affäre, Trennung, Versöhnung, Verwitwung. */
import { addEvent, age, clamp, dev, isOld, living, rel, relsOf, remember, shift, WEEKS, type Ctx } from '../core';
import type { Person, Reason, Relation, World } from '../types';
import { becomeCouple, endCouple } from './relations';
import { bothAdult, canRomance, chemistry, cohabits, drawnTo, feel, fledFrom, isCouple, isPausedPair, pleasantness, sharedKids, similarity, STRUCTURAL } from './rules';
import { echo, nm, say, span } from './text';

// ---------- Konstanten (Jahreswahrscheinlichkeiten, falls nicht anders gesagt) ----------
const ATTRACT_RATE = 0.06; // Annäherung der Anziehung an ihr Ziel pro Kontaktwoche
const CRUSH_AT = 60; // Anziehung, ab der eine Schwärmerei entsteht
const CRUSH_END = 40;
const PAIR_ATTRACT = 45;
const PAIR_AFFECTION = 18;
const PAIR_RATE = 0.9; // aus beidseitigem Interesse wird ein Paar
const MOVE_IN_RATE = 0.8; // nach einem halben Jahr
const MARRY_RATE = 0.32; // nach anderthalb Jahren, bei guter Beziehung
const SPLIT_MARRIED = 0.016; // Grundrisiko Trennung Verheirateter
const SPLIT_UNMARRIED = 0.05;
const SPLIT_TEEN = 0.5;
const SPLIT_STRAIN = 0.3; // zusätzlich bei maximaler Unzufriedenheit
const AFFAIR_RATE = 0.06;
const STRAIN_SPLIT = 40; // Wochen dauerhafter Zerrüttung, bevor eine Ehe zerbrechen kann
const STRAIN_ACT = 52; // … bevor jemand selbst die Scheidung einreicht
const DISCOVERY_RATE = 0.6;
const RECONCILE_RATE = 0.08;

const ENGAGE_MIN = 20; // Wochen als Paar vor einer Heirat
/** Heiratsbereitschaft nach Alter des jüngeren Teils; in modernen Welten heiratet man im Mittel mit Anfang 30. */
export function marryReady(w: World, a: Person, b: Person): number {
  const y = Math.min(age(w, a), age(w, b));
  if (y < 18) return 0;
  if (isOld(w)) return y < 20 ? 0.5 : 1;
  return y < 22 ? 0.01 : y < 25 ? 0.12 : y < 28 ? 0.45 : y < 32 ? 0.9 : 1;
}
/** Ist eine Ehe lange genug zerrüttet, um sie zu beenden? Vormodern gibt es praktisch keine Scheidung. */
export function mayDivorce(w: World, a: Person, b: Person): boolean {
  if (rel(w, a.id, b.id)?.kind !== 'spouse') return true;
  if (isOld(w)) return false;
  return Math.max(a.flags['social.strainW'] ?? 0, b.flags['social.strainW'] ?? 0) >= STRAIN_ACT;
}
/** Wie stark fühlt sich a höchstens zu b hingezogen? 0..100 */
export function attractionTarget(w: World, a: Person, b: Person): number {
  if (!drawnTo(a, b) || !canRomance(w, a, b, { established: isCouple(rel(w, a.id, b.id)) })) return 0;
  const gap = Math.abs(age(w, a) - age(w, b));
  return clamp(47 + dev(b.traits.attractiveness) * 22 + dev(b.traits.charisma) * 10 + similarity(w, a, b) * 14 + chemistry(a, b, 1) * 28 - Math.max(0, gap - 4) * 2);
}
/** Anziehung bei Kontakt weiterentwickeln; verbotene Konstellationen sind immer 0. */
export function driftAttraction(w: World, a: Person, b: Person, r: Relation, contact: number) {
  if (!canRomance(w, a, b, { established: true })) { r.attraction = 0; return; }
  const t = attractionTarget(w, a, b);
  const bonus = isCouple(r) ? 10 : Math.max(0, r.affection - 30) * 0.15;
  const goal = t ? clamp(t + bonus - r.grievance * 0.4) : 0;
  r.attraction = clamp(r.attraction + (goal - r.attraction) * ATTRACT_RATE * contact);
}

/** Zufriedenheit von a in der Partnerschaft, 0..100 */
export function satisfaction(w: World, a: Person, b: Person): number {
  const r = rel(w, a.id, b.id);
  if (!r) return 0;
  return clamp(20 + r.affection * 0.65 + r.trust * 0.2 + r.attraction * 0.1 - r.grievance * 0.5 - r.fear * 0.4);
}

function both(c: Ctx, a: Person, b: Person, tag: string, text: string, valence: number, intensity: number) {
  for (const [p, q] of [[a, b], [b, a]] as const) {
    remember(c.w, p, { text, valence, intensity, about: [q.id], tag });
    shift(p, 'mood', valence * 0.18);
  }
}
export function startCouple(c: Ctx, a: Person, b: Person, why?: Reason[]): boolean {
  const { w } = c;
  const was = rel(w, a.id, b.id);
  const again = was?.kind === 'ex';
  if (!becomeCouple(w, a, b)) return false;
  for (const [p, q] of [[a, b], [b, a]] as const) {
    const r = rel(w, p.id, q.id)!;
    r.affection = Math.max(r.affection, 55);
    r.trust = Math.max(r.trust, 55);
    r.attraction = bothAdult(w, a, b) ? Math.max(r.attraction, 55) : r.attraction;
  }
  const teen = !bothAdult(w, a, b);
  const text = teen
    ? say(c, `${nm(w, a)} und ${nm(w, b)} gehen jetzt zusammen.`, `Zwischen ${nm(w, a)} und ${nm(w, b)} ist es offiziell: Sie sind ein Paar.`)
    : again ? `${nm(w, a)} und ${nm(w, b)} geben sich noch eine Chance.`
      : say(c, `${nm(w, a)} und ${nm(w, b)} sind ein Paar.`, `Aus ${nm(w, a)} und ${nm(w, b)} ist mehr geworden als Freundschaft.`, `${nm(w, a)} und ${nm(w, b)} wagen den Versuch und werden ein Paar.`);
  addEvent(w, { kind: 'love', title: `${nm(w, a)} und ${nm(w, b)} sind ein Paar`, text, who: [a.id, b.id], importance: teen ? 45 : 60, valence: 70, why });
  both(c, a, b, 'love', text, 70, 60);
  return true;
}
export function moveIn(c: Ctx, a: Person, b: Person) {
  const { w } = c;
  a.flags['social.cohabit'] = b.flags['social.cohabit'] = w.week;
  addEvent(w, { kind: 'love', title: `${nm(w, a)} und ${nm(w, b)} ziehen zusammen`, text: say(c, `${nm(w, a)} und ${nm(w, b)} ziehen in eine gemeinsame Wohnung.`, `${nm(w, a)} packt Kisten: Ab jetzt wohnt ${nm(w, a)} mit ${nm(w, b)} zusammen.`), who: [a.id, b.id], importance: 40, valence: 40 });
}
export function marry(c: Ctx, a: Person, b: Person, why?: Reason[]): boolean {
  const { w } = c;
  // Nicht am Tag des Kennenlernens und nicht in der Trauerzeit
  if (rel(w, a.id, b.id)?.kind === 'partner' && w.week - (a.flags['social.pairWeek'] ?? w.week) < ENGAGE_MIN) return false;
  if (!bothAdult(w, a, b) || !becomeCouple(w, a, b, 'spouse')) return false;
  a.flags['social.cohabit'] ??= w.week;
  b.flags['social.cohabit'] ??= w.week;
  const since = w.week - (a.flags['social.pairWeek'] ?? w.week);
  const text = `${nm(w, a)} und ${nm(w, b)} heiraten${since > 30 ? ` nach ${span(since)} als Paar` : ''}.`;
  addEvent(w, { kind: 'love', title: `${nm(w, a)} und ${nm(w, b)} heiraten`, text, who: [a.id, b.id], importance: 75, valence: 80, why });
  both(c, a, b, 'love', text, 80, 75);
  return true;
}
function splitReason(w: World, a: Person, b: Person): string {
  const r = rel(w, a.id, b.id)!;
  if (r.fear > 35) return `weil ${nm(w, a)} sich vor ${nm(w, b)} nicht mehr sicher fühlt`;
  if (r.grievance > 35) return 'nachdem sich zu viele Verletzungen angesammelt haben';
  if (r.trust < 35) return 'weil das Vertrauen aufgebraucht ist';
  if (b.state.addiction > 45) return `weil die Abhängigkeit von ${nm(w, b)} alles überschattet`;
  if (a.state.stress > 70) return 'zermürbt vom Dauerstress';
  if (similarity(w, a, b) < -0.2) return 'weil beide zu Verschiedenes vom Leben wollen';
  return 'weil die Gefühle im Alltag leise geworden sind';
}
/** a trennt sich von b; bei Ehen ist es eine Scheidung. */
export function separate(c: Ctx, a: Person, b: Person, why?: Reason[]) {
  const { w } = c;
  const r = rel(w, a.id, b.id);
  if (!r || !isCouple(r)) return;
  const married = r.kind === 'spouse';
  const reason = splitReason(w, a, b);
  const since = w.week - (a.flags['social.pairWeek'] ?? w.week);
  const kids = sharedKids(w, a, b);
  const back = rel(w, b.id, a.id)!;
  const pain = clamp(back.affection * 0.6 + since / WEEKS * 3, 10, 90);
  const text = `${nm(w, a)} ${married ? 'reicht die Scheidung ein' : `trennt sich von ${nm(w, b)}`}${since > 60 ? ` nach ${span(since)}` : ''}, ${reason}.${kids.length ? ' Für die Kinder ändert sich damit vieles.' : ''}`;
  addEvent(w, { kind: 'love', title: married ? `${nm(w, a)} und ${nm(w, b)} lassen sich scheiden` : `${nm(w, a)} und ${nm(w, b)} trennen sich`, text, who: [a.id, b.id], importance: married ? 78 : bothAdult(w, a, b) ? 62 : 40, valence: -60, why });
  endCouple(w, a, b);
  remember(w, a, { text, valence: -35, intensity: 55, about: [b.id], tag: 'breakup' });
  remember(w, b, { text, valence: -pain, intensity: pain, about: [a.id], tag: 'breakup' });
  shift(a, 'mood', -6); shift(a, 'stress', 6);
  shift(b, 'mood', -pain * 0.35); shift(b, 'stress', pain * 0.2); shift(b, 'selfEsteem', -pain * 0.12);
  feel(back, { affection: -18, trust: -12, grievance: 18, attraction: -15 });
  feel(rel(w, a.id, b.id)!, { affection: -8, attraction: -25 });
  for (const k of kids) { shift(k, 'stress', 12); shift(k, 'mood', -10); remember(w, k, { text: `Die Eltern von ${k.firstName} trennen sich.`, valence: -60, intensity: 60, about: [a.id, b.id], tag: 'breakup' }); }
}

/** Verstorbene Partner: Verwitwung bzw. Verlust vermerken. */
function widowhood(c: Ctx, p: Person) {
  const { w } = c;
  if (p.partnerId && w.people[p.partnerId]?.alive) return;
  for (const id of w.order) {
    const q = w.people[id]!;
    if (q.alive) continue;
    const r = rel(w, p.id, id);
    if (!r || !isCouple(r) || p.flags[`social.lost.${id}`]) continue;
    p.flags[`social.lost.${id}`] = w.week;
    const married = r.kind === 'spouse';
    if (p.partnerId === id) p.partnerId = null;
    const handled = p.flags['life.widowed'] !== undefined; // das Lebensmodul hat Trauer und Ereignis schon erfasst
    for (const f of ['cohabit', 'pairWeek', 'marriedWeek', 'crisis', 'affair', 'affairWith']) delete p.flags[`social.${f}`];
    p.flags['social.singleSince'] = w.week;
    if (handled) continue;
    const text = married ? `${nm(w, p)} ist nun verwitwet.` : `${nm(w, p)} hat mit ${nm(w, q)} die Person verloren, mit der das Leben geplant war.`;
    remember(w, p, { text, valence: -90, intensity: 90, about: [id], tag: 'loss' });
    shift(p, 'mood', -25); shift(p, 'stress', 20);
    addEvent(w, { kind: 'family', title: married ? `${nm(w, p)} ist verwitwet` : `${nm(w, p)} trauert`, text, who: [p.id, id], importance: 70, valence: -85 });
  }
}

/** Schwärmereien entstehen und vergehen (einseitig). */
function crushes(c: Ctx, p: Person, rels: Relation[]) {
  const { w } = c;
  if (p.id === w.controlledId) return; // Gefühle und Schritte der gespielten Person bestimmt der Mensch davor
  let current: Relation | null = null;
  for (const r of rels) {
    if (r.kind !== 'crush') continue;
    if (r.attraction < CRUSH_END || r.affection < 5 || !canRomance(w, p, w.people[r.b]!)) { r.kind = r.affection > 35 ? 'friend' : r.role && STRUCTURAL.includes(r.role) ? r.role : 'acquaintance'; r.role = null; } else current = r;
  }
  if (current || p.orientation === 'ace' || (p.partnerId && satisfaction(w, p, w.people[p.partnerId]!) > 45)) return;
  let best: Relation | null = null;
  for (const r of rels) {
    if (r.locked || r.attraction < CRUSH_AT || r.affection < 15 || r.familiarity < 15 || r.grievance > 30) continue;
    if (!['acquaintance', 'friend', 'bestFriend', ...STRUCTURAL].includes(r.kind)) continue;
    if (!canRomance(w, p, w.people[r.b]!)) continue;
    if (fledFrom(p, w.people[r.b]!)) continue;
    if (!best || r.attraction > best.attraction) best = r;
  }
  if (!best || !c.rng.yearly(0.7)) return;
  const q = w.people[best.b]!;
  best.role = STRUCTURAL.includes(best.kind) ? best.kind : best.role;
  best.kind = 'crush';
  if (age(w, p) < 18) addEvent(w, { kind: 'love', title: `${nm(w, p)} schwärmt für ${nm(w, q)}`, text: say(c, `${nm(w, p)} wird rot, sobald ${nm(w, q)} in der Nähe ist.`, `${nm(w, p)} denkt auffallend oft an ${nm(w, q)}.`), who: [p.id, q.id], importance: 28, valence: 35 });
}

/** Aus beidseitigem Interesse wird ein Paar – auch ohne großes Geständnis. */
function pairUp(c: Ctx, p: Person, rels: Relation[]) {
  const { w } = c;
  if (p.partnerId || p.id === w.controlledId) return;
  for (const r of rels) {
    const q = w.people[r.b]!;
    if (r.a > r.b || q.partnerId || q.id === w.controlledId || r.locked || r.attraction < PAIR_ATTRACT || r.affection < PAIR_AFFECTION || r.familiarity < 22) continue;
    const k = rel(w, q.id, p.id);
    if (!k || k.attraction < PAIR_ATTRACT || k.affection < PAIR_AFFECTION || fledFrom(p, q) || !canRomance(w, p, q)) continue;
    const ex = r.kind === 'ex';
    const recent = ex && w.week - r.sinceWeek < 26;
    if (!recent && c.rng.yearly(ex ? RECONCILE_RATE : PAIR_RATE)) { startCouple(c, p, q); return; }
  }
}

function affair(c: Ctx, p: Person, mate: Person, rels: Relation[]) {
  const { w } = c;
  const idx = p.flags['social.affairWith'];
  const lover = idx === undefined ? undefined : w.people[w.order[idx] ?? ''];
  if (idx !== undefined) {
    if (!lover?.alive || !canRomance(w, p, lover) || c.rng.yearly(0.7)) { delete p.flags['social.affairWith']; delete p.flags['social.affair']; return; }
    if (!c.rng.yearly(DISCOVERY_RATE)) return;
    const k = rel(w, mate.id, p.id)!;
    feel(k, { affection: -35, trust: -45, grievance: 50 });
    const text = `${nm(w, mate)} erfährt, dass ${nm(w, p)} seit einiger Zeit eine Affäre mit ${nm(w, lover)} hat.${echo(w, mate, p, 1)}`;
    addEvent(w, { kind: 'love', title: `Die Affäre von ${nm(w, p)} fliegt auf`, text, who: [mate.id, p.id, lover.id], importance: 72, valence: -75 });
    remember(w, mate, { text, valence: -85, intensity: 85, about: [p.id, lover.id], tag: 'betrayal' });
    shift(mate, 'mood', -20); shift(mate, 'selfEsteem', -8);
    p.reputation = clamp(p.reputation - 4);
    delete p.flags['social.affairWith']; delete p.flags['social.affair'];
    return;
  }
  if (p.id === w.controlledId || !bothAdult(w, p, mate) || satisfaction(w, p, mate) > 55) return;
  const chance = AFFAIR_RATE * clamp(1 - dev(p.traits.honesty) * 1.4 + dev(p.traits.impulsivity) * 0.6, 0, 2.5);
  const third = rels.find((r) => r.b !== mate.id && r.b !== w.controlledId && r.attraction > 55 && canRomance(w, p, w.people[r.b]!) && bothAdult(w, p, w.people[r.b]!) && (rel(w, r.b, p.id)?.attraction ?? 0) > 45);
  if (third && c.rng.yearly(chance)) startAffair(c, p, w.people[third.b]!);
}
export function startAffair(c: Ctx, p: Person, lover: Person) {
  const { w } = c;
  p.flags['social.affairWith'] = w.order.indexOf(lover.id);
  p.flags['social.affair'] = w.week;
  for (const [x, y] of [[p, lover], [lover, p]] as const) {
    feel(rel(w, x.id, y.id)!, { affection: 10, attraction: 8, familiarity: 6 });
    remember(w, x, { text: `${x.firstName} hat eine heimliche Affäre mit ${y.firstName}.`, valence: 15, intensity: 55, about: [y.id], tag: 'love' });
  }
  addEvent(w, { kind: 'love', title: `${nm(w, p)} beginnt eine Affäre`, text: `${nm(w, p)} trifft sich heimlich mit ${nm(w, lover)}.`, who: [p.id, lover.id], importance: 55, valence: -20 });
}

function couple(c: Ctx, p: Person, q: Person, rels: Relation[]) {
  const { w } = c;
  const r = rel(w, p.id, q.id);
  const k = rel(w, q.id, p.id);
  if (!r || !k || !isCouple(r)) return;
  if (isPausedPair(w, p, q)) { r.attraction = k.attraction = 0; }
  affair(c, p, q, rels);
  if (p.id > q.id) return; // Paar-Entscheidungen nur einmal je Paar
  p.flags['social.pairWeek'] ??= w.week;
  const since = w.week - p.flags['social.pairWeek']!;
  const sat = Math.min(satisfaction(w, p, q), satisfaction(w, q, p));
  const adult = bothAdult(w, p, q);
  const married = r.kind === 'spouse';

  const strained = p.flags['social.strainW'] ?? 0;
  p.flags['social.strainW'] = sat < 40 ? strained + 1 : Math.max(0, strained - 2);
  if (married && isOld(w) && strained > 104 && c.rng.yearly(0.3)) addEvent(w, { kind: 'love', title: `${nm(w, p)} und ${nm(w, q)} leben sich fremd`, text: `${nm(w, p)} und ${nm(w, q)} teilen noch das Haus, aber kaum mehr ein Wort. Eine Trennung kommt nicht in Frage.`, who: [p.id, q.id], importance: 42, valence: -40 });
  // Krise: erkennen und überwinden
  const crisis = p.flags['social.crisis'];
  if (crisis === undefined && sat < 38 && c.rng.yearly(1.5)) {
    p.flags['social.crisis'] = w.week;
    addEvent(w, { kind: 'love', title: `Krise zwischen ${nm(w, p)} und ${nm(w, q)}`, text: say(c, `${nm(w, p)} und ${nm(w, q)} reden kaum noch miteinander, ohne zu streiten.`, `Bei ${nm(w, p)} und ${nm(w, q)} hängt der Haussegen schief.`) + echo(w, p, q, -1), who: [p.id, q.id], importance: 40, valence: -40 });
  } else if (crisis !== undefined && sat > 52 && w.week - crisis > 8) {
    delete p.flags['social.crisis'];
    addEvent(w, { kind: 'love', title: `${nm(w, p)} und ${nm(w, q)} finden wieder zueinander`, text: `${nm(w, p)} und ${nm(w, q)} haben die schwierige Zeit hinter sich gelassen.`, who: [p.id, q.id], importance: 35, valence: 45 });
  }
  const strain = clamp((55 - sat) / 45, 0, 1);
  const base = !adult ? SPLIT_TEEN : married ? SPLIT_MARRIED : SPLIT_UNMARRIED;
  const hold = 1 + dev(p.values.tradition) * 0.4 + (sharedKids(w, p, q).length ? 0.35 : 0);
  let risk = base + strain * strain * SPLIT_STRAIN;
  if (married) risk = isOld(w) ? 0 : strained >= STRAIN_SPLIT ? risk : since > 104 ? SPLIT_MARRIED : 0;
  if (!r.locked && risk > 0 && c.rng.yearly(risk / Math.max(0.5, hold))) {
    let leaver = satisfaction(w, p, q) <= satisfaction(w, q, p) ? p : q;
    if (leaver.id === w.controlledId) leaver = leaver === p ? q : p;
    if (satisfaction(w, leaver, leaver === p ? q : p) > 60 && (p.id === w.controlledId || q.id === w.controlledId)) return; // wer zufrieden ist, geht nicht
    separate(c, leaver, leaver === p ? q : p);
    return;
  }
  if (!adult || married || p.id === w.controlledId || q.id === w.controlledId) return;
  if (!cohabits(w, p) && since > 26 && sat > 50 && !isOld(w) && c.rng.yearly(MOVE_IN_RATE)) moveIn(c, p, q);
  else if (since > (isOld(w) ? 26 : 78) && sat > 52 && c.rng.yearly((isOld(w) ? 0.8 : MARRY_RATE) * marryReady(w, p, q) * clamp(1 + dev(p.values.tradition) * 0.8 + dev(q.values.tradition) * 0.8, 0.15, 2.5))) marry(c, p, q);
}

/** Wöchentlicher Liebes-Schritt. */
export function romanceTick(c: Ctx) {
  const { w } = c;
  for (const p of living(w)) {
    widowhood(c, p);
    const mate = p.partnerId ? w.people[p.partnerId] : undefined;
    // Regeln gelten bei jedem Altersschritt neu
    if (mate?.alive && isCouple(rel(w, p.id, mate.id)) && !canRomance(w, p, mate, { established: true }) && !isPausedPair(w, p, mate)) endCouple(w, p, mate);
    if (age(w, p) < 14) continue;
    const rels = relsOf(w, p.id);
    if (mate?.alive) couple(c, p, mate, rels);
    crushes(c, p, rels);
    pairUp(c, p, rels);
  }
}
/** Partnerschaftliches Grundniveau der Zuneigung (für die Alltagsentwicklung). */
export function coupleBaseline(w: World, a: Person, b: Person): number {
  const years = (w.week - (a.flags['social.pairWeek'] ?? w.week)) / WEEKS;
  const money = a.money < -5000 ? 6 : 0;
  const kids = sharedKids(w, a, b).some((k) => age(w, k) < 4) ? 7 : 0;
  return 62 + similarity(w, a, b) * 18 + pleasantness(b) * 24 + chemistry(a, b, 5) * 16 - Math.min(8, years * 1.5) - money - kids - Math.max(0, a.state.stress - 55) * 0.2;
}
