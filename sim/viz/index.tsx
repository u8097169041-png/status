/** Visualisierungen. Reine Darstellung: lesen die Welt, ändern nichts. Farben über CSS-Variablen aus ui/styles.css. */
import type { Decision, Id, Person, PersonSample, Trait, Value, World } from '../engine/types';

export type Metric = Exclude<keyof PersonSample, 'week' | 'occupation' | 'partnerId'>;
export type OnSelect = (id: Id) => void;
/** `tick` = world.week (+ Revisionszähler), erzwingt Neuzeichnen, da die Welt in place verändert wird. */
interface Base { world: World; tick: number }

/** Gezeichnetes Porträt: altert sichtbar, Gesichtsausdruck folgt der Stimmung; verstorben = entsättigt. */
export function Portrait(_p: { world: World; person: Person; size: number; tick: number }) { return null; }
/** Gleicher Stil für Entwürfe vor dem Start. */
export function DraftPortrait(_p: { seed: number; age: number; gender: Person['gender']; size: number }) { return null; }
/** Kernbild: lebendiges Beziehungsnetz (Kraftlayout, stabil über Ticks, ziehbar, zoombar, Touch). Knotengröße = Macht, Kanten = Art/Zuneigung/Furcht. */
export function RelationGraph(_p: Base & { selectedId: Id | null; onSelect: OnSelect; onSelectPair?: (a: Id, b: Id) => void; height?: number }) { return null; }
/** Lebenslinien: eine Bahn je Person über die Zeit, gefärbt nach Lebensphase, Wendepunkte als Marken, Partnerschaften als Verbindung. */
export function LifeLines(_p: Base & { onSelect: OnSelect; onEvent?: (eventId: number) => void }) { return null; }
/** Verlauf einer Kennzahl für mehrere Personen, mit Fadenkreuz und Ereignismarken. */
export function TrendChart(_p: Base & { people: Id[]; metric: Metric; weeks?: number; height?: number }) { return null; }
/** Machtleiter: wer steht oben, wer unten, wer steigt/fällt (Veränderung gegenüber vor einem Jahr). */
export function PowerLadder(_p: Base & { onSelect: OnSelect }) { return null; }
/** Persönlichkeitsprofil als Abweichung vom Durchschnitt (50), mit deutschen Bezeichnungen. */
export function TraitProfile(_p: { traits: Record<Trait, number>; values?: Record<Value, number> }) { return null; }
/** Bedürfnisse als kompakte Messleisten. */
export function NeedsBars(_p: { person: Person; tick: number }) { return null; }
/** Warum so entschieden: Gründe (+/-) als divergierende Balken, verworfene Alternativen mit Wahrscheinlichkeit. */
export function DecisionExplain(_p: { world: World; decision: Decision }) { return null; }
/** Gesellschaft: Stimmung, Stress, Vermögen, Konflikte, Machtungleichheit als kleine Mehrfachdiagramme. */
export function SocietyCharts(_p: Base) { return null; }
/** Kleine Linie ohne Achsen für Karten. */
export function Sparkline(_p: { values: number[]; width?: number; height?: number; label: string }) { return null; }
/** Wertetabelle als zugängliche Alternative. */
export function CompareTable(_p: Base & { people: Id[]; onSelect: OnSelect }) { return null; }

export const METRIC_LABEL: Record<Metric, string> = {
  mood: 'Stimmung', stress: 'Stress', health: 'Gesundheit', power: 'Macht', reputation: 'Ansehen', money: 'Vermögen', income: 'Einkommen', selfEsteem: 'Selbstwert',
  loneliness: 'Einsamkeit', entitlement: 'Machtrausch', resentment: 'Groll', grade: 'Schulnote',
};
