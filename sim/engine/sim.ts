/** Ablauf eines Simulationsschritts und öffentliche Schnittstelle der Engine. */
import { ctxOf, hash, living, WEEKS } from './core';
import { godlike, godTick } from './god/index';
import { folkTick } from './folk/index';
import { nationsTick } from './nations/index';
import { computeMight, globeTick } from './globe/index';
import { lifeTick, macroTick } from './life/index';
import { decideAndAct, mindTick } from './mind/index';
import { playTick } from './play/index';
import { socialTick } from './social/index';
import type { Person, World } from './types';

const MAX_EVENTS = 6000;

/** Eine Woche simulieren (verändert w). */
export function tick(w: World): void {
  const c = ctxOf(w);
  w.week++;
  globeTick(c); // Weltbevölkerung, Regionen, Krisen
  folkTick(c); // Volksgruppen: Zustimmung, Angst, Proteste, Aufstände
  nationsTick(w); // Länder: Bündnisse, Kriege, Wahlen, Geschichten
  macroTick(c); // Konjunktur, Gesellschaft
  for (const p of living(w)) mindTick(c, p); // Bedürfnisse, Gefühle, Machtpsychologie, Ziele, Macht ableiten
  const order = living(w);
  for (let i = order.length - 1; i > 0; i--) {
    const j = c.rng.int(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  for (const p of order) if (p.alive && p.id !== w.controlledId && !godlike(p) && thinksNow(w, p)) decideAndAct(c, p); // eigenständige Entscheidungen
  socialTick(c); // Alltagskontakte, Beziehungsdynamik, Gerüchte, Gruppen
  for (const p of living(w)) lifeTick(c, p); // Schule, Arbeit, Geld, Gesundheit, Familie, Tod
  for (const p of living(w)) godTick(c, p); // Übermächtige: eigene Taten statt Alltag
  for (const p of living(w)) p.might = computeMight(w, p);
  if (w.controlledId) playTick(c);
  if (w.week % 4 === 0) for (const p of living(w)) p.history.push(sample(p, w.week));
  if (w.week % 13 === 0) w.history.push(worldSample(w));
  if (w.events.length > MAX_EVENTS) prune(w);
}
/**
 * Hauptfiguren entscheiden jede Woche, Nebenfiguren nur jede zweite (abwechselnd verteilt). Das spart viel Rechenzeit.
 * Hauptfigur ist, wer aus deinem Text stammt, herrscht oder mit so jemandem zusammen ist.
 */
function thinksNow(w: World, p: Person): boolean {
  if (p.origin === 'user' || p.occupation === 'ruler') return true;
  if (p.partnerId && w.people[p.partnerId]?.origin === 'user') return true;
  return (w.week + hash(p.id)) % 2 === 0;
}
export function run(w: World, weeks: number): void {
  for (let i = 0; i < weeks; i++) tick(w);
}

const r = (v: number) => Math.round(v * 10) / 10;
export function sample(p: Person, week: number): Person['history'][number] {
  const s = p.state;
  return {
    week, mood: r(s.mood), stress: r(s.stress), health: r(s.health), power: r(p.power), reputation: r(p.reputation), money: Math.round(p.money), income: Math.round(p.income),
    selfEsteem: r(s.selfEsteem), loneliness: r(s.loneliness), entitlement: r(s.entitlement), resentment: r(s.resentment), grade: p.education.track ? r(p.education.grade) : null,
    might: p.might.total, occupation: p.occupation, partnerId: p.partnerId,
  };
}
export function worldSample(w: World): World['history'][number] {
  const ps = living(w);
  const n = Math.max(1, ps.length);
  const avg = (f: (p: Person) => number) => r(ps.reduce((a, p) => a + f(p), 0) / n);
  const pw = ps.map((p) => p.power).sort((a, b) => a - b);
  const sum = pw.reduce((a, b) => a + b, 0) || 1;
  const gini = pw.reduce((a, v, i) => a + (2 * (i + 1) - n - 1) * v, 0) / (n * sum);
  const conflict = w.events.filter((e) => e.week > w.week - WEEKS / 4 && (e.kind === 'conflict' || e.kind === 'crime')).length / n;
  return { week: w.week, avgMood: avg((p) => p.state.mood), avgStress: avg((p) => p.state.stress), avgMoney: Math.round(avg((p) => p.money)), alive: ps.length, powerGini: Math.round(gini * 100) / 100, conflict: r(conflict) };
}
/** Alte Alltagsereignisse entfernen, Wichtiges behalten. */
function prune(w: World): void {
  const limit = w.week - WEEKS;
  for (const min of [25, 40, 55, 70]) {
    if (w.events.length <= MAX_EVENTS * 0.8) return;
    w.events = w.events.filter((e) => e.week > limit || e.importance >= min);
  }
}
