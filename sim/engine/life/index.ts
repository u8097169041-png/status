import type { ActionDef } from '../actions';
import type { Ctx } from '../core';
import type { Person } from '../types';
/** Konjunktur, Preise, gesellschaftliche Ereignisse – einmal je Woche. */
export function macroTick(_c: Ctx): void {}
/** Schule, Arbeit, Geld, Gesundheit, Familie, Altern, Tod – je Person und Woche. */
export function lifeTick(_c: Ctx, _p: Person): void {}
/** Beim Anlegen einer Person: Job/Gehalt/Schule/Ausgaben/Organisationen stimmig ausfüllen (job/education können schon teilweise gesetzt sein). */
export function initLife(_c: Ctx, _p: Person, _hints: { jobTitle: string | null; jobLevel: number | null; pinned: string[] }): void {}
export const ACTIONS: ActionDef[] = [];
