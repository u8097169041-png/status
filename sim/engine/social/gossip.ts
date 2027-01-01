/** Gerüchte: Wer Schlimmes erlebt, erzählt davon; der Ruf der Verursacher leidet. */
import { addEvent, clamp, dev, living, rel, relsOf, remember, type Ctx } from '../core';
import type { Person } from '../types';
import { feel, isCouple } from './rules';
import { nm } from './text';

const TELL_TAGS = ['abuse', 'humiliation', 'betrayal', 'bullying'];
const MIN_INTENSITY = 40;
const TELL_P = 0.35; // Grundwahrscheinlichkeit, sich jemandem anzuvertrauen
const MAX_LISTENERS = 4;
const REP_PER_LISTENER = 1.1;

export function gossipTick(c: Ctx) {
  const { w } = c;
  for (const victim of living(w)) {
    if (victim.id === w.controlledId) continue; // Weitererzählen ist eine eigene Entscheidung
    for (const m of victim.memories) {
      if (m.week !== w.week || m.valence > -40 || m.intensity < MIN_INTENSITY || !TELL_TAGS.includes(m.tag)) continue;
      const doer = w.people[m.about[0] ?? ''];
      if (!doer?.alive || doer === victim) continue;
      spread(c, victim, doer, m.intensity);
    }
  }
}
function spread(c: Ctx, victim: Person, doer: Person, intensity: number) {
  const { w } = c;
  const fear = rel(w, victim.id, doer.id)?.fear ?? 0;
  const p = TELL_P + dev(victim.traits.extraversion) * 0.15 + dev(victim.traits.courage) * 0.15 - fear * 0.003;
  if (!c.rng.chance(p)) return;
  const listeners = relsOf(w, victim.id)
    .filter((r) => r.b !== doer.id && r.affection > 20 && r.trust > 40)
    .sort((a, b) => b.trust - a.trust)
    .slice(0, MAX_LISTENERS);
  let moved = 0;
  for (const l of listeners) {
    const hearer = w.people[l.b]!;
    const own = rel(w, hearer.id, doer.id);
    const toVictim = rel(w, hearer.id, victim.id);
    if (!toVictim || toVictim.affection < 5) continue;
    // Wer dem Verursacher eng verbunden ist, glaubt es nicht so leicht
    if (own && (own.affection > 55 || isCouple(own)) && own.affection > toVictim.affection) continue;
    if (own) feel(own, { affection: -intensity * 0.09, trust: -intensity * 0.11, respect: -intensity * 0.08 });
    moved++;
  }
  if (!moved) return;
  doer.reputation = clamp(doer.reputation - moved * REP_PER_LISTENER * (intensity / 60));
  if (moved >= 3 && intensity > 60) {
    addEvent(w, { kind: 'society', title: `Es wird über ${nm(w, doer)} geredet`, text: `Was ${nm(w, victim)} erzählt, macht die Runde: ${nm(w, doer)} steht plötzlich in keinem guten Licht.`, who: [doer.id, victim.id], importance: 42, valence: -35 });
    remember(w, doer, { text: `Über ${doer.firstName} wird hinter vorgehaltener Hand geredet.`, valence: -35, intensity: 35, about: [victim.id], tag: 'slander' });
  }
}
