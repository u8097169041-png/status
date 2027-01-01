/** Zustände und Lagen in Worten, aus den Werten abgeleitet. */
import { age, living, rel, relsOf } from '../engine/core';
import { seatOf } from '../engine/seat';
import type { Person, SimEvent, World } from '../engine/types';
import { EDU_LABEL, gradeText, occLabel, relLabel } from './labels';

export const years = (w: World, p: Person) => Math.max(0, Math.floor(age(w, p)));
export function roleText(w: World, p: Person): string {
  if (p.prisonUntil !== null && p.prisonUntil > w.week) return 'im Gefängnis';
  const seat = seatOf(w, p);
  if (seat) return seat.regime === 'Demokratie' || seat.title === 'Weltherrscher' ? seat.title : `${seat.title} (${seat.regime})`;
  if (p.job?.title && p.occupation !== 'retired' && p.occupation !== 'unemployed') return p.job.title;
  if (p.occupation === 'pupil' && p.education.track && p.education.year) return `${occLabel('pupil', p.gender)}, Klasse ${p.education.year}`;
  if ((p.occupation === 'student' || p.occupation === 'apprentice') && p.education.field) return `${occLabel(p.occupation, p.gender)}, ${p.education.field}`;
  return occLabel(p.occupation, p.gender);
}
export const educationText = (p: Person) => {
  const e = p.education;
  const done = EDU_LABEL[e.level];
  return e.track ? `${done}, Schnitt zurzeit ${gradeText(e.grade)}` : e.finalGrade ? `${done}, Note ${gradeText(e.finalGrade)}` : done;
};
export function moodText(p: Person): string {
  const s = p.state;
  if (!p.alive) return 'verstorben';
  if (s.mood < 22) return 'verzweifelt';
  if (s.stress > 78) return 'völlig überlastet';
  if (s.resentment > 68) return 'voller Groll';
  if (s.entitlement > 72) return 'fühlt sich unantastbar';
  if (s.mood < 38) return s.loneliness > 60 ? 'traurig und allein' : 'niedergeschlagen';
  if (s.loneliness > 72) return 'einsam';
  if (s.stress > 62) return 'angespannt';
  if (s.energy < 25) return 'erschöpft';
  if (s.mood > 78) return 'glücklich';
  if (s.mood > 62) return s.stress < 35 ? 'gelöst' : 'guter Dinge';
  if (s.mood < 48) return 'gedämpfter Stimmung';
  return s.stress < 30 ? 'ausgeglichen' : 'zufrieden';
}
/** Ein Satz zur Lage, mit dem auffälligsten Umstand zuerst. */
export function situation(w: World, p: Person): string {
  if (!p.alive) return `${p.firstName} ist mit ${years(w, p)} Jahren gestorben${p.death?.cause ? `. Ursache: ${p.death.cause}` : ''}.`;
  const s = p.state;
  const rs = relsOf(w, p.id);
  const feared = rs.filter((r) => r.fear > 55).sort((a, b) => b.fear - a.fear)[0];
  const hated = rs.filter((r) => r.affection < -50).sort((a, b) => a.affection - b.affection)[0];
  const facts: string[] = [];
  const name = (id: string) => w.people[id]?.firstName ?? 'jemandem';
  if (p.prisonUntil !== null && p.prisonUntil > w.week) facts.push('sitzt im Gefängnis');
  const ill = [...p.conditions].sort((a, b) => b.severity - a.severity)[0];
  if (ill && ill.severity > 30) facts.push(`kämpft mit: ${ill.label}`);
  if (feared) facts.push(`hat Angst vor ${name(feared.b)}`);
  if (p.power > 72) facts.push(s.entitlement > 60 ? 'hat viel Macht und hält sich kaum noch an Regeln' : 'hat viel Macht');
  if (p.money < -500) facts.push('hat Schulden');
  if (hated && hated.b !== feared?.b) facts.push(`kann ${name(hated.b)} nicht ausstehen`);
  if (s.loneliness > 65) facts.push('fühlt sich allein');
  if (p.power < 18 && s.resentment > 45) facts.push('fühlt sich ohnmächtig');
  const partner = p.partnerId ? w.people[p.partnerId] : null;
  if (partner?.alive && facts.length < 2) { const r = rel(w, p.id, partner.id); facts.push(r?.kind === 'spouse' ? `ist mit ${partner.firstName} verheiratet` : `ist mit ${partner.firstName} zusammen`); }
  const a = facts.slice(0, 2).join(' und ');
  const m = moodText(p);
  return `${p.firstName} ${m.startsWith('fühlt') ? m : `ist ${m}`}${a ? ` und ${a}` : ''}.`;
}
export const lastAction = (p: Person) => p.decisions.at(-1) ?? null;

/** Was b für a ist, mit Zweitrolle. */
export function relationText(w: World, a: string, b: string): string {
  const r = rel(w, a, b);
  const g = w.people[b]?.gender ?? 'diverse';
  if (!r) return relLabel('stranger', g);
  return r.role && r.role !== r.kind ? `${relLabel(r.kind, g)}, ${relLabel(r.role, g)}` : relLabel(r.kind, g);
}
/** Ereignis-ids steigen mit der Position: binär suchen. */
export function eventById(w: World, id: number): SimEvent | null {
  let lo = 0;
  let hi = w.events.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    const e = w.events[m]!;
    if (e.id === id) return e;
    if (e.id < id) lo = m + 1; else hi = m - 1;
  }
  return null;
}
export const isTurn = (e: SimEvent) => e.importance >= 60;
/** Lebende zuerst, sonst Anlagereihenfolge. */
export const sortedPeople = (w: World) => [...living(w), ...w.order.map((id) => w.people[id]!).filter((p) => !p.alive)];
