import type { ActionDef } from '../actions';
import type { Ctx } from '../core';
import type { Person, World } from '../types';
export function mindTick(_c: Ctx, _p: Person): void {}
export function decideAndAct(_c: Ctx, _p: Person): void {}
/** Aktuelle Macht 0..100 aus basePower, Amt/Organisation, Geld, Ansehen, Gefolgschaft. */
export function derivePower(_w: World, p: Person): number { return p.basePower; }
/** Anfangsbedürfnisse, Ziele und Gewohnheiten aus Anlagen und Lage bestimmen (nach initLife/initSocial). */
export function initMind(_c: Ctx, _p: Person): void {}
export const ACTIONS: ActionDef[] = [];
