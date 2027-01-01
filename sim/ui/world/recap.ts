/** Rechnet aus, was sich seit einem Vergleichsstand getan hat. */
import type { SimEvent, World } from '../../engine/types';
import { euros, occLabel, signed } from '../labels';
import type { Baseline } from '../store';

const METRICS = [
  ['mood', 'Stimmung'], ['power', 'Macht'], ['stress', 'Stress'], ['health', 'Gesundheit'], ['reputation', 'Ansehen'], ['selfEsteem', 'Selbstwert'],
  ['loneliness', 'Einsamkeit'], ['entitlement', 'Machtrausch'], ['resentment', 'Groll'],
] as const;
export function recap(w: World, base: Baseline) {
  const since = w.events.filter((e) => e.id > base.eventId && e.kind !== 'intervention');
  const top = (min: number) => since.filter((e) => e.importance >= min).sort((a, b) => b.importance - a.importance).slice(0, 8);
  let events: SimEvent[] = top(40);
  if (events.length < 3) events = top(20);
  events.sort((a, b) => a.id - b.id);
  const people = w.order.map((id) => {
    const p = w.people[id]!;
    const b = base.people[id];
    const lines: string[] = [];
    let score = 0;
    if (!b) return p.alive ? { p, lines: ['neu dazugekommen'], score: 50 } : null;
    if (!p.alive) return b.alive ? { p, lines: ['gestorben'], score: 1000 } : null;
    if (p.occupation !== b.occupation) { lines.push(`jetzt ${occLabel(p.occupation, p.gender)}`); score += 40; }
    if (p.partnerId !== b.partnerId) { lines.push(p.partnerId ? `neu mit ${w.people[p.partnerId]?.firstName}` : 'nicht mehr in einer Partnerschaft'); score += 40; }
    const now = { ...p.state, power: p.power, reputation: p.reputation };
    const deltas = METRICS.map(([k, label]) => ({ label, d: now[k] - b[k] })).filter((x) => Math.abs(x.d) >= 8).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 3);
    for (const x of deltas) { lines.push(`${x.label} ${signed(x.d)}`); score += Math.abs(x.d); }
    const money = p.money - b.money;
    if (Math.abs(money) >= 2000) { lines.push(`Vermögen ${money > 0 ? '+' : '−'}${euros(Math.abs(money))}`); score += 15; }
    return lines.length ? { p, lines, score } : null;
  }).filter((x) => x !== null).sort((a, b) => b.score - a.score);
  return { events, people };
}
