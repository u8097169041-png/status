/** Optionale KI. Ohne KI ist alles regelbasiert nutzbar. Anbieter: Claude-Funktion der Artifact-Seite, lokales Ollama. */
import type { Intervention } from '../engine/interventions';
import type { Id, World, WorldDraft } from '../engine/types';
export type AiProvider = 'claude' | 'ollama';
export interface AiStatus { provider: AiProvider | null; model: string | null; detail: string }
export async function detectAi(): Promise<AiStatus> { return { provider: null, model: null, detail: 'Keine KI gefunden' }; }
/** Text -> Entwurf per KI, geprüft und mit dem Regelentwurf ergänzt. Wirft AiError. */
export async function aiParseWorld(_text: string, _seed: number, _signal?: AbortSignal): Promise<WorldDraft> { throw new AiError('unavailable', 'Keine KI verfügbar.'); }
/** Freitext-Eingriff -> geprüfte Eingriffe. */
export async function aiInterpret(_w: World, _text: string, _focus: Id | null, _signal?: AbortSignal): Promise<Intervention[]> { throw new AiError('unavailable', 'Keine KI verfügbar.'); }
/** Zeitraum als zusammenhängende Erzählung, nur auf Basis der simulierten Ereignisse. */
export async function aiNarrate(_w: World, _fromWeek: number, _focus: Id | null, _onText: (t: string) => void, _signal?: AbortSignal): Promise<string> { throw new AiError('unavailable', 'Keine KI verfügbar.'); }
/** Gespräch mit einer Person, die aus ihrer Lage, ihren Erinnerungen und Werten antwortet. */
export async function aiInterview(_w: World, _who: Id, _history: { role: 'user' | 'assistant'; content: string }[], _onText: (t: string) => void, _signal?: AbortSignal): Promise<string> { throw new AiError('unavailable', 'Keine KI verfügbar.'); }
export class AiError extends Error { constructor(public code: string, message: string) { super(message); } }
