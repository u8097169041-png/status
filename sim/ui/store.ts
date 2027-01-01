/**
 * Kleiner Zustandsspeicher. Die Welt wird in place verändert; `rev` zeigt an, dass sich darin etwas getan hat.
 *
 * Für andere Module (z. B. ui/play):
 * - useWorld() liefert { world, rev } und zeichnet bei jeder Änderung neu.
 * - mutateWorld((w) => …) ändert die offene Welt, zeichnet neu und speichert. Gibt das Ergebnis der Funktion zurück
 *   (undefined ohne offene Welt). Die Zeit hält dabei nicht an; wer das will, ruft vorher pause() aus ./runner.
 * - toast(text, { tone: 'bad' }) zeigt eine Meldung.
 */
import { useSyncExternalStore } from 'react';
import type { AiStatus } from '../ai/index';
import type { PersonSample, WorldDraft, WorldSettings, Id, World } from '../engine/types';
import type { WorldMeta } from './storage';

export type Tab = 'now' | 'globe' | 'people' | 'trends' | 'lines' | 'chronicle';
export type IvSection = 'text' | 'fate' | 'values' | 'powers' | 'relation' | 'goals' | 'person';
export interface Baseline { week: number; eventId: number; people: Record<Id, PersonSample & { alive: boolean }> }
export type SheetState =
  | { type: 'intervene'; who: Id | null; section: IvSection }
  | { type: 'relation'; a: Id; b: Id }
  | { type: 'recap'; base: Baseline; until: number }
  | { type: 'menu' };
export interface RunState { mode: 'play' | 'jump' | 'turn'; from: number; to: number }
export interface Toast { id: number; text: string; tone: 'info' | 'bad'; undo?: boolean }
export interface CreateState { text: string; draft: WorldDraft | null; settings: WorldSettings; seed: number }
export interface AppState {
  screen: 'home' | 'create' | 'world';
  world: World | null;
  rev: number;
  tab: Tab;
  personId: Id | null;
  eventId: number | null; // in der Chronik hervorgehoben
  sheet: SheetState | null;
  playOpen: boolean; // Spielfenster für die gesteuerte Person
  run: RunState | null;
  speed: number; // Wochen je Sekunde, Infinity = so schnell es geht
  toast: Toast | null;
  undo: { world: World; label: string } | null;
  ai: AiStatus | null;
  saveError: string | null;
  worlds: WorldMeta[] | null;
  create: CreateState;
}

const DRAFT_KEY = 'parallelleben.entwurf';
export const DEFAULT_SETTINGS: WorldSettings = { chance: 1, newcomers: true, maxPeople: 40 };
export const newSeed = () => Math.floor(Math.random() * 2 ** 31);
export const emptyCreate = (): CreateState => ({ text: '', draft: null, settings: { ...DEFAULT_SETTINGS }, seed: newSeed() });
function readDraft(): CreateState {
  try {
    const v = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as CreateState | null;
    if (v && typeof v.text === 'string' && (v.draft === null || Array.isArray(v.draft?.people))) return { ...emptyCreate(), ...v, settings: { ...DEFAULT_SETTINGS, ...v.settings } };
  } catch { /* kein Speicher oder unlesbar: leer anfangen */ }
  return emptyCreate();
}

let state: AppState = {
  screen: 'home', world: null, rev: 0, tab: 'now', personId: null, eventId: null, sheet: null, playOpen: false, run: null, speed: 52 / 12, toast: null, undo: null, ai: null, saveError: null,
  worlds: null, create: readDraft(),
};
const subs = new Set<() => void>();
export const getState = () => state;
export function setState(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}
/** Welt hat sich geändert: Ansichten neu zeichnen. */
export const touch = (patch: Partial<AppState> = {}) => setState({ ...patch, rev: state.rev + 1 });
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
let saver: () => void = () => {};
export const setSaver = (f: () => void) => { saver = f; };
export function mutateWorld<T>(change: (w: World) => T): T | undefined {
  const w = state.world;
  if (!w) return undefined;
  try { return change(w); } finally { touch({ undo: null }); saver(); } // ein alter Schnappschuss würde Gespieltes verwerfen
}
/** Auswahl muss stabile Referenzen liefern (Felder des Zustands, keine neuen Objekte). */
export function useStore<T>(select: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(state));
}
/** Welt samt Revision: abonniert jede Änderung. */
export function useWorld(): { world: World; rev: number } {
  const world = useStore((s) => s.world);
  const rev = useStore((s) => s.rev);
  return { world: world!, rev };
}

let draftTimer: ReturnType<typeof setTimeout> | undefined;
export function writeDraft() {
  clearTimeout(draftTimer);
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state.create)); } catch { /* ohne Speicher bleibt der Entwurf nur in diesem Fenster */ }
}
export function setCreate(patch: Partial<CreateState>) {
  setState({ create: { ...state.create, ...patch } });
  clearTimeout(draftTimer);
  draftTimer = setTimeout(writeDraft, 300);
}

let toastId = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string, opts: { tone?: Toast['tone']; undo?: boolean } = {}) {
  clearTimeout(toastTimer);
  setState({ toast: { id: ++toastId, text, tone: opts.tone ?? 'info', undo: opts.undo } });
  toastTimer = setTimeout(() => setState({ toast: null }), opts.undo || opts.tone === 'bad' ? 9000 : 5000);
}
export const errorText = (e: unknown, fallback: string) => e instanceof Error && e.message && e.message !== 'TODO' ? e.message : fallback;
