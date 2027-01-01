/** Bausteine für die Handlungen des Lebensmoduls. */
import type { ActionCtx, ActionDef } from '../../actions';
import { addEvent, age, cooldown, dev, type EventInput } from '../../core';
import type { Person, Reason } from '../../types';

export type Out = { outcome: 'success' | 'partial' | 'failure'; label: string };
export const ok = (label: string): Out => ({ outcome: 'success', label });
export const part = (label: string): Out => ({ outcome: 'partial', label });
export const fail = (label: string): Out => ({ outcome: 'failure', label });
export const A = (d: Omit<ActionDef, 'target'>): ActionDef => ({ target: 'none', ...d });
export const yrs = (c: ActionCtx) => age(c.w, c.me);
export const grown = (c: ActionCtx) => yrs(c) >= 18 && c.me.occupation !== 'prisoner';
export const working = (c: ActionCtx) => !!c.me.job && (c.me.occupation === 'employed' || c.me.occupation === 'selfEmployed');
export const learning = (c: ActionCtx) => c.me.education.track !== null && c.me.occupation !== 'prisoner';
export const schooling = (c: ActionCtx) => c.me.occupation === 'pupil' && yrs(c) >= 8 && c.w.week % 52 < 30;

/** Gründe nur aufnehmen, wenn sie spürbar sind */
export const why = (...r: [boolean, string, number][]): Reason[] => r.filter((x) => x[0]).map((x) => ({ label: x[1], weight: x[2] }));

export const trait = (c: ActionCtx, k: keyof Person['traits']) => dev(c.me.traits[k]);
/** wichtige Handlung als Ereignis, aber höchstens einmal je `weeks` */
export function note(c: ActionCtx, key: string, weeks: number, e: Omit<EventInput, 'who'>, reasons: Reason[]) {
  if (cooldown(c.w, c.me, `life.note.${key}`, weeks)) addEvent(c.w, { who: [c.me.id], why: reasons, ...e });
}
