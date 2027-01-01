/** Soziales Modul: Beziehungen, Liebe, Familie, Konflikte, Gerüchte, Neue von außen. */
import type { ActionDef } from '../actions';
import { BOND } from './actions-bond';
import { CONFLICT } from './actions-conflict';
import { FAMILY } from './actions-family';
import { LOVE } from './actions-love';

export { describeRelation, RELATION_LABEL } from './labels';
export { initSocial, setRelation } from './relations';
export { reactTo, type Reaction, type Tone } from './react';
export { canRomance } from './rules';
export { socialTick } from './tick';
export const ACTIONS: ActionDef[] = [...BOND, ...CONFLICT, ...LOVE, ...FAMILY];
