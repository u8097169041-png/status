/** Kleine Sprachhilfen der Denk- und Machthandlungen. */
import type { ActionCtx } from '../actions';
import { isKin, rel } from '../core';
import type { Person, World } from '../types';
import { ageOf } from './view';

export const genitive = (name: string) => (/[sxzß]$/i.test(name) ? `${name}’` : `${name}s`);

export type Scene = 'school' | 'work' | 'realm' | 'gang' | 'family' | 'couple' | 'public';
/** In welchem Lebensbereich begegnen sich die beiden vor allem? */
export function sceneOf(w: World, a: Person, b: Person): Scene {
  if (a.partnerId === b.id) return 'couple';
  const r = rel(w, a.id, b.id);
  const kinds = r ? [r.kind, r.role] : [];
  if (isKin(r)) return 'family';
  if (kinds.includes('ruler') || kinds.includes('subject')) return 'realm';
  if (kinds.includes('teacher') || kinds.includes('pupilOf') || kinds.includes('classmate')) return 'school';
  let found: Scene | null = null;
  for (const id of a.orgIds) {
    if (!b.orgIds.includes(id)) continue;
    const k = w.orgs[id]?.kind;
    if (k === 'realm') return 'realm';
    found ??= k === 'gang' ? 'gang' : k === 'school' || k === 'university' ? 'school' : 'work';
  }
  if (found) return found;
  if (kinds.includes('boss') || kinds.includes('subordinate') || kinds.includes('colleague')) return 'work';
  return ageOf(w, a) < 18 && ageOf(w, b) < 18 ? 'school' : 'public';
}
export const scene = (c: ActionCtx): Scene => (c.other ? sceneOf(c.w, c.me, c.other) : 'public');

type Variants = readonly string[];
/** Passende Variante für den Lebensbereich wählen; {n} = Handelnde Person, {o} = Ziel, {os} = Ziel im Genitiv. */
export function say(c: ActionCtx, v: Variants | Partial<Record<Scene, Variants>> & { any: Variants }, sc?: Scene): string {
  const list = Array.isArray(v) ? (v as Variants) : ((v as Partial<Record<Scene, Variants>>)[sc ?? scene(c)] ?? (v as { any: Variants }).any);
  return fill(c, c.rng.pick(list));
}
export const fill = (c: ActionCtx, s: string) =>
  s.replaceAll('{n}', c.me.firstName).replaceAll('{ns}', genitive(c.me.firstName)).replaceAll('{o}', c.other?.firstName ?? '').replaceAll('{os}', c.other ? genitive(c.other.firstName) : '');
