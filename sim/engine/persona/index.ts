import type { Intervention } from '../interventions';
import type { Id, PersonDraft, RelationDraft, World, WorldDraft } from '../types';
/** Beliebiger deutscher (oder englischer) Text -> eine oder mehrere Personen samt Beziehungen. Wirft nie, liefert mindestens eine Person. */
export function parseWorldText(_text: string, _seed: number): WorldDraft { throw new Error('TODO'); }
/** Text -> genau eine Person. existing: schon vorhandene Personen, damit "Bruder von Mara" erkannt wird. */
export function parsePersonText(_text: string, _seed: number, _existing: { key: string; name: string }[] = []): { person: PersonDraft; relations: RelationDraft[] } { throw new Error('TODO'); }
/** Leere Durchschnittsperson mit zufälligen, aber realistischen Anlagen (korreliert, Normalverteilung). */
export function randomDraft(_seed: number, _hints: Partial<PersonDraft> = {}): PersonDraft { throw new Error('TODO'); }
/** Freitext-Eingriff ("Mara gewinnt im Lotto", "Viktor verliert seinen Job") -> Eingriffe; leer, wenn nichts erkannt. */
export function interpretIntervention(_w: World, _text: string, _focus: Id | null): Intervention[] { return []; }
