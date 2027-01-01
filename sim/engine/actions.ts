/**
 * Handlungen: einheitliche Schnittstelle. mind/, life/ und social/ liefern je eine Liste (ACTIONS),
 * mind/decide.ts bewertet alle verfügbaren und wählt probabilistisch (Softmax).
 */
import type { Ctx } from './core';
import type { Goal, Need, Person, Reason, Relation, Value } from './types';

export interface ActionCtx extends Ctx {
  me: Person;
  /** Zielperson, nur bei Handlungen mit target: 'person' */
  other: Person | null;
  rel: Relation | null; // me > other
  back: Relation | null; // other > me
}
export interface ActionDef {
  key: string; // 'social.humiliate'
  /** kurze Infinitiv-Form für Alternativen: "Mara bloßstellen" */
  label: (c: ActionCtx) => string;
  target: 'none' | 'person';
  category: 'care' | 'bond' | 'work' | 'learn' | 'leisure' | 'conflict' | 'power' | 'escape' | 'crime' | 'health' | 'romance' | 'coping';
  minAge?: number;
  /** harte Voraussetzungen (günstig halten, wird sehr oft aufgerufen) */
  available: (c: ActionCtx) => boolean;
  /** erwartete Bedürfniswirkung bei Erfolg, in Punkten (-50..50); mind gewichtet nach Mangel */
  needs?: Partial<Record<Need, number>>;
  /** Vereinbarkeit mit Werten, -1..1 */
  values?: Partial<Record<Value, number>>;
  /** Ziele, die vorangebracht werden, 0..1 */
  goals?: Partial<Record<Goal['kind'], number>>;
  /** -1..1: wie moralisch verwerflich (1 = schwere Schädigung anderer). mind hemmt nach Ehrlichkeit/Empathie, Macht enthemmt. */
  harm?: number;
  /** 0..1: Risiko für den Handelnden; mind gewichtet nach Mut, Macht, Kontrolle */
  risk?: number;
  /** 0..1: Anstrengung/Energie */
  effort?: number;
  /** geschätzte Erfolgswahrscheinlichkeit aus Sicht der Person, 0..1 */
  odds?: (c: ActionCtx) => number;
  /** situative Zusatzgründe (Persönlichkeit, Beziehung, Lage); weight grob -30..30 */
  reasons?: (c: ActionCtx) => Reason[];
  /** Abklingzeit in Wochen (pro Person, bzw. pro Person+Ziel) */
  cooldown?: number;
  /**
   * Ausführen: Zustände, Beziehungen, Erinnerungen ändern und bei Bedarf Ereignisse schreiben (addEvent).
   * `why` sind die Entscheidungsgründe und sollen an wichtige Ereignisse weitergereicht werden.
   * Rückgabe: Ergebnis und konkreter Satz für das Entscheidungsprotokoll.
   */
  run: (c: ActionCtx, why: Reason[]) => { outcome: 'success' | 'partial' | 'failure'; label: string };
}
