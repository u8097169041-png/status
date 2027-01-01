/** Eingriffe des Nutzers in eine laufende Simulation. */
import type { Goal, Id, Need, PersonDraft, RelationKind, Skill, State, Trait, Value, World } from './types';

/** Fertige Schicksalsereignisse, auslösbar per Knopf oder Freitext. */
export const FATE_KEYS = [
  'lottery', 'inheritance', 'bankruptcy', 'jobLoss', 'promotion', 'newJob', 'accident', 'illness', 'recovery', 'scandal', 'fame', 'arrest', 'release',
  'betrayal', 'breakup', 'fallInLove', 'reconcile', 'fight', 'powerGain', 'powerLoss', 'burglary', 'schoolChange', 'therapy', 'pregnancy', 'death', 'recession', 'boom',
] as const;
export type FateKey = (typeof FATE_KEYS)[number];
export type NumericField = `traits.${Trait}` | `state.${State}` | `needs.${Need}` | `skills.${Skill}` | `values.${Value}` | 'basePower' | 'reputation' | 'money';
export type Intervention =
  | { type: 'set'; who: Id; field: NumericField; value: number }
  | { type: 'identity'; who: Id; patch: { name?: string; bio?: string } }
  | { type: 'fate'; key: FateKey; who: Id; other?: Id }
  | { type: 'relation'; a: Id; b: Id; kind?: RelationKind; affection?: number; trust?: number; fear?: number; locked?: boolean; mutual?: boolean }
  | { type: 'goal'; who: Id; kind: Goal['kind']; label: string; targetId?: Id | null }
  | { type: 'dropGoal'; who: Id; goalId: Id }
  | { type: 'addPerson'; draft: PersonDraft; relations: { other: Id; kind: RelationKind; affection: number; trust: number; fear: number }[] } // kind: was other für die neue Person ist
  | { type: 'custom'; who: Id[]; title: string; text: string; valence: number; intensity: number; effects: { who: Id; field: NumericField; delta: number }[] };

/** Anwenden; schreibt ein Ereignis (kind 'intervention') und liefert eine kurze deutsche Bestätigung. */
export function applyIntervention(_w: World, _iv: Intervention): string { return ''; }
