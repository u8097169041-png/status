/** Öffentliche Schnittstelle des Denkens: Fühlen, Wollen, Macht, Entscheiden. */
import type { ActionDef } from '../actions';
import { clamp, type Ctx } from '../core';
import { NEEDS, type Person, type World } from '../types';
import { decide, MIND_ACTIONS } from './decide';
import { driftTick, feelingsTick, needsTick, needTargets } from './feelings';
import { goalsTick } from './goals';
import { derivePower as powerOf, entitlementTarget, powerTick } from './power';
import { look } from './view';

export function mindTick(c: Ctx, p: Person): void {
  if (!p.alive) return;
  const v = look(c.w, p);
  needsTick(c.w, p, v);
  feelingsTick(c, p, v);
  powerTick(c.w, p, v);
  goalsTick(c, p, v);
  driftTick(c, p, v);
}
export function decideAndAct(c: Ctx, p: Person): void {
  decide(c, p);
}
/** Aktuelle Macht 0..100 aus basePower, Amt/Organisation, Geld, Ansehen, Gefolgschaft. */
export function derivePower(w: World, p: Person): number { return powerOf(w, p); }
/** Anfangsbedürfnisse, Ziele und Gewohnheiten aus Anlagen und Lage bestimmen (nach initLife/initSocial). */
export function initMind(c: Ctx, p: Person): void {
  const v = look(c.w, p);
  const targets = needTargets(c.w, p, v);
  for (const n of NEEDS) p.needs[n] = clamp(targets[n], 8, 95);
  if (v.age >= 14) p.state.entitlement = clamp((p.state.entitlement + entitlementTarget(p, v)) / 2);
  p.flags['mind.usedPower'] = p.power;
  p.flags['mind.helpless'] = clamp((v.load - 35) * 0.5);
  const t = p.traits;
  const habit = (key: string, value: number) => { if (value > 8) p.habits[key] = clamp(value, 0, 70); };
  if (v.age >= 15) habit('mind.drink', (p.state.addiction - 10) * 0.9);
  if (v.age >= 12) habit('mind.ruminate', (t.neuroticism - 55) * 0.8);
  if (v.age >= 12) habit('mind.reflect', (t.openness - 60) * 0.6);
  if (v.age >= 6) habit('mind.hobby', (t.openness - 45) * 0.6);
  goalsTick(c, p, v, true);
}
export const ACTIONS: ActionDef[] = MIND_ACTIONS;
