import type { ActionDef } from '../actions';
import type { Ctx } from '../core';
import type { Id, RelationKind, World } from '../types';
export function socialTick(_c: Ctx): void {}
/** Beziehungsart setzen und beide Kanten stimmig initialisieren (Verwandtschaft -> parentIds/childIds, Partner -> partnerId). */
export function setRelation(_w: World, _a: Id, _b: Id, _kind: RelationKind, _init: { affection?: number; trust?: number; fear?: number; respect?: number; locked?: boolean } = {}): void {}
/** Nach dem Anlegen aller Personen: fehlende Kanten ableiten (Geschwister, gleiche Schule/Firma, Nachbarschaft). */
export function initSocial(_c: Ctx): void {}
export const ACTIONS: ActionDef[] = [];
