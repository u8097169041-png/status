/** Gemeinsames Gerüst der sozialen Handlungen. */
import type { ActionCtx, ActionDef } from '../actions';
import { addEvent, age, clamp, cooldown, dev, ensureRel, isKin, remember, shift } from '../core';
import type { EventKind, Person, Reason, Relation } from '../types';
import { feel, isCouple } from './rules';
import { nm } from './text';

export type Outcome = 'success' | 'partial' | 'failure';
export interface PairCtx extends ActionCtx { other: Person; rel: Relation; back: Relation }
type Delta = Parameters<typeof feel>[1];

export const N = (c: PairCtx) => nm(c.w, c.other);
export const M = (c: PairCtx) => nm(c.w, c.me);
export const t = (p: Person, k: keyof Person['traits']) => dev(p.traits[k]);
/** Machtgefälle zugunsten von me, -1..1 */
export const edge = (c: PairCtx) => clamp((c.me.power - c.other.power) / 60, -1, 1);
export const close = (r: Relation) => isCouple(r) || isKin(r) || r.kind === 'friend' || r.kind === 'bestFriend';
export const hostile = (r: Relation) => r.kind === 'enemy' || r.kind === 'rival' || r.affection < -20;
export const minor = (c: PairCtx, p: Person = c.me) => age(c.w, p) < 18;

interface Spec extends Omit<ActionDef, 'label' | 'available' | 'run' | 'target' | 'odds' | 'reasons'> {
  label: (name: string, c: PairCtx) => string;
  when: (c: PairCtx) => boolean;
  odds?: (c: PairCtx) => number;
  reasons?: (c: PairCtx) => [number, string][];
  run: (c: PairCtx, why: Reason[], ok: Outcome) => string;
  /** Ergebnis ohne Zufall (Handlungen, die immer gelingen) */
  sure?: boolean;
}
const pair = (c: ActionCtx) => c as PairCtx;
const reachable = (c: ActionCtx) =>
  !!c.other?.alive && !!c.rel && !!c.back && c.other !== c.me && (c.me.occupation !== 'prisoner' && c.other.occupation !== 'prisoner' || isKin(c.rel) || isCouple(c.rel));

export function social(s: Spec): ActionDef {
  const odds = (c: ActionCtx) => clamp(s.odds ? s.odds(pair(c)) : 0.85, 0.03, 0.97);
  return {
    ...s,
    target: 'person',
    label: (c) => s.label(N(pair(c)), pair(c)),
    available: (c) => reachable(c) && s.when(pair(c)),
    odds,
    reasons: (c) => (s.reasons ? s.reasons(pair(c)) : []).filter(([w]) => Math.abs(w) >= 3).map(([weight, label]) => ({ label, weight: Math.round(clamp(weight, -30, 30)) })),
    run: (ac, why) => {
      ensureRel(ac.w, ac.me.id, ac.other!.id);
      const c = pair(ac);
      let ok: Outcome = 'success';
      if (!s.sure) {
        const p = odds(c);
        const x = c.rng.next();
        ok = x < p ? 'success' : x < p + (1 - p) * 0.35 ? 'partial' : 'failure';
      }
      const label = s.run(c, why, ok);
      c.rel.lastContact = c.back.lastContact = c.w.week;
      c.rel.familiarity = clamp(c.rel.familiarity + 0.6);
      c.back.familiarity = clamp(c.back.familiarity + 0.6);
      return { outcome: ok, label };
    },
  };
}
/** Gefühle beider Seiten verschieben: mine = me→other, theirs = other→me. */
export function move(c: PairCtx, mine: Delta, theirs: Delta) {
  feel(c.rel, mine);
  feel(c.back, theirs);
}
export function mood(p: Person, mood: number, extra: { stress?: number; selfEsteem?: number; loneliness?: number } = {}) {
  shift(p, 'mood', mood);
  for (const k of Object.keys(extra) as (keyof typeof extra)[]) shift(p, k, extra[k]!);
}
export function memo(c: PairCtx, who: Person, about: Person, tag: string, text: string, valence: number, intensity: number) {
  remember(c.w, who, { text, valence, intensity, about: [about.id], tag });
}
/** Ereignis zwischen beiden; dieselbe Schlagzeile höchstens alle `gap` Wochen, damit Wiederholungen Alltag bleiben. */
export function event(c: PairCtx, kind: EventKind, title: string, text: string, importance: number, valence: number, why: Reason[], gap = 104) {
  if (!cooldown(c.w, c.me, `social.ev:${title}`, gap)) return;
  addEvent(c.w, { kind, title, text, who: [c.me.id, c.other.id], importance, valence, why });
}
