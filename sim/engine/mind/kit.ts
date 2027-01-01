/** Gemeinsames Werkzeug der eigenen Handlungen. */
import type { ActionCtx, ActionDef } from '../actions';
import { clamp, cooldown, dev, sigmoid } from '../core';
import type { Person, Reason } from '../types';
import { fill } from './text';
import { clash } from '../globe/index';
import { ownMight } from './power';
import { isAbove, isBelow, officeOf, pressure, viewOf } from './view';

export type Result = ReturnType<ActionDef['run']>;
export const done = (c: ActionCtx, text: string, outcome: Result['outcome'] = 'success'): Result => ({ outcome, label: fill(c, text) });
export const name = (s: string) => (c: ActionCtx) => fill(c, s);

/** Gründe nur aufnehmen, wenn sie wirklich ins Gewicht fallen. */
export const rs = (...list: [string, number][]): Reason[] => list.filter(([, w]) => Math.abs(w) >= 1.5).map(([label, w]) => ({ label, weight: Math.round(clamp(w, -30, 30)) }));

export const view = (c: ActionCtx) => viewOf(c.w, c.me);
export const office = (c: ActionCtx) => officeOf(c.w, c.me);
export const below = (c: ActionCtx) => !!c.other && isBelow(c.w, c.me, c.other, c.rel ?? undefined);
export const above = (c: ActionCtx) => !!c.other && isAbove(c.w, c.me, c.other, c.rel ?? undefined);
/** Habe ich Zugriff auf die andere Person (Rolle oder deutliches Machtgefälle)? */
export const over = (c: ActionCtx) => !!c.other && !above(c) && (below(c) || (c.me.power > 40 && c.me.power - c.other.power > 20));
/** Wie sehr lastet das Gegenüber auf mir? */
export const press = (c: ActionCtx) => (c.other && c.rel ? pressure(c.w, c.me, c.other, c.rel) : 0);
export const oppressed = (c: ActionCtx) => press(c) > 14;
/** Mein ärgster Bedränger ist genau diese Person. */
export const isFoe = (c: ActionCtx) => !!c.other && view(c).foe?.id === c.other.id;

/** Reiz der Macht 0..~30: Anspruchsdenken und Machtgefälle machen Übergriffe verlockend. */
export const lure = (c: ActionCtx) => Math.max(0, c.me.state.entitlement - 20) * 0.28 + Math.max(0, c.me.power - 55) * 0.12;
export const planning = (p: Person) => dev(p.traits.intelligence) * 0.6 + dev(p.traits.conscientiousness) * 0.4;
export const odds = (x: number) => sigmoid(x);
export const once = (c: ActionCtx, key: string, weeks: number) => cooldown(c.w, c.me, `mind.ev.${key}${c.other ? `.${c.other.id}` : ''}`, weeks);
/** Wie `once`, aber über alle Betroffenen hinweg: die Chronik soll nicht von Wiederholungen überlaufen. */
export const onceAll = (c: ActionCtx, key: string, weeks: number) => cooldown(c.w, c.me, `mind.ev.any.${key}`, weeks);
/** Kräfteverhältnis aus den Machtzahlen: -0.5 (chancenlos) .. 0.5 (haushoch überlegen). */
export const edge = (c: ActionCtx) => (c.other ? clamp(clash(c.w, c.me, c.other), 0, 1) - 0.5 : 0);
/** Wie erdrückend die eigenen Machtmittel des Gegenübers sind (Armee, Roboter, Übernatürliches), 0..1. */
export const overwhelm = (c: ActionCtx) => (c.other ? clamp((Math.log10(ownMight(c.other) / Math.max(1, ownMight(c.me))) - 1) / 3, 0, 1) : 0);
