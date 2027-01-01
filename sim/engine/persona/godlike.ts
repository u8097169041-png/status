/** Wesen jenseits des Menschlichen: im Text erkennen, auch in älteren Welten. */
import { UNLIMITED_MIGHT } from '../types';

/** Wendungen, nach denen jemand die Wirklichkeit selbst beherrscht. */
export const GODLIKE_TEXT = /kontrolle über die realität|realität (?:verändern|kontrollieren)|infinity[- ]?(?:stein|stone)|thanos|menschliche[rn]? (?:gestalt|form)|alles, was ich mir vorstelle/i;
export const MAFIA_TEXT = /mafia[- ]?boss/i;
export const REALITY = { kind: 'supernatural' as const, label: 'Beherrscht die Wirklichkeit', might: UNLIMITED_MIGHT, reliability: 99 };
/** Einzelne Fähigkeiten, die genannt werden. */
export const ABILITIES: [RegExp, string, number][] = [
  [/teleport/i, 'Teleportation', 1e10],
  [/shape[- ]?shift|gestaltwandl|gestalt .{0,30}verändern/i, 'Gestaltwandlung', 1e10],
  [/godzilla/i, 'Verwandlung in einen Giganten', 1e11],
  [/ant[- ]?man|körpergröße/i, 'Freie Körpergröße', 1e9],
  [/gedankenmacht|darth vader|schweben lassen/i, 'Gedankenmacht', 1e11],
];
