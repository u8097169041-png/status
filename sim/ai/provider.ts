/** Anbieterwahl und einheitlicher Aufruf: Claude-Funktion der Artifact-Seite oder lokales Ollama. */
import { aiError, AiError, PERMANENT, toAiError } from './errors';
import { parseLoose, type ParsedJson } from './json';
import { findOllamaModel, ollamaChat, type Turn } from './ollama';
import { ROUTES, type Route } from './route';

export type AiProvider = 'claude' | 'ollama';
export interface AiStatus { provider: AiProvider | null; model: string | null; detail: string }
type SampleOpts = { onText?: (u: { text: string; delta: string }) => void; signal?: AbortSignal; cache: false; model?: string; modelTier: Route['modelTier']; effort?: Route['effort'] };
type SampleFn = ((input: Turn[], o: SampleOpts) => Promise<{ text: string; truncated: boolean }>) & { json?: (input: Turn[], o: SampleOpts) => Promise<unknown> };

/** So lange wartet die Oberfläche höchstens; ein späteres Ergebnis kommt über onAiStatus. */
const DETECT_WAIT_MS = 2500;
const NONE: AiStatus = { provider: null, model: null, detail: 'Keine KI gefunden. Alles läuft regelbasiert.' };
const PENDING: AiStatus = { provider: null, model: null, detail: 'Es wird noch nach einer KI gesucht.' };

let sample: SampleFn | null = null;
let blocked = false; // Zustimmung verweigert oder abgeschaltet
let status: AiStatus | null = null;
let running: Promise<AiStatus> | null = null;
const listeners = new Set<(s: AiStatus) => void>();

/** Meldet spätere Änderungen (Claude-Funktion antwortet erst nach der Wartezeit, Zustimmung verweigert). Liefert die Abmeldung. */
export function onAiStatus(cb: (s: AiStatus) => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
function setStatus(s: AiStatus): AiStatus {
  const changed = status?.provider !== s.provider || status?.model !== s.model || status?.detail !== s.detail;
  status = s;
  if (changed) for (const cb of [...listeners]) cb(s);
  return s;
}
export function isLocalPage(loc: { protocol: string; hostname: string } | undefined = globalThis.location): boolean {
  return !!loc && (loc.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(loc.hostname));
}

async function search(): Promise<AiStatus> {
  const claude = (globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  if (!blocked && typeof claude?.use === 'function') {
    sample = (await claude.use('sample').catch(() => null)) as SampleFn | null;
    if (sample) return { provider: 'claude', model: null, detail: 'Claude über das eigene Konto. Beim ersten Aufruf wird um Erlaubnis gefragt.' };
  }
  if (!isLocalPage()) return blocked ? { ...NONE, detail: aiError('not_granted').message } : NONE;
  const model = await findOllamaModel();
  if (model) return { provider: 'ollama', model, detail: `Ollama auf diesem Rechner, Modell ${model}` };
  if (model === '') return { ...NONE, detail: 'Ollama läuft, aber es ist kein passendes Modell installiert (z. B. „ollama pull gemma3:4b“).' };
  return location.protocol === 'file:' ? { ...NONE, detail: 'Keine KI gefunden. Für Ollama die App über „simulation-starten.bat“ öffnen.' } : NONE;
}
function resolveProvider(): Promise<AiStatus> {
  if (status?.provider) return Promise.resolve(status);
  running ??= search().catch(() => NONE).then(setStatus).finally(() => { running = null; });
  return running;
}
export async function detectAi(): Promise<AiStatus> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = new Promise<AiStatus>((r) => { timer = setTimeout(() => r(PENDING), DETECT_WAIT_MS); });
  try { return await Promise.race([resolveProvider(), wait]); } finally { clearTimeout(timer); }
}
/** Nur für Tests. */
export function resetAi(): void { sample = null; blocked = false; status = null; running = null; listeners.clear(); }

export interface AiRequest {
  system: string; turns: Turn[]; maxTokens: number; temperature: number;
  /** Modellstufe für Claude (route.ts); ohne Angabe die mittlere */
  route?: Route;
  onText?: (t: string) => void; signal?: AbortSignal;
}
const aborted = (signal?: AbortSignal) => new Promise<never>((_, no) => signal?.addEventListener('abort', () => no(aiError('cancelled')), { once: true }));

/** Anbieter feststellen, bevor der Prompt gebaut wird (kleine lokale Modelle bekommen weniger Kontext). */
export async function needProvider(signal?: AbortSignal): Promise<AiProvider> {
  if (signal?.aborted) throw aiError('cancelled');
  const s = await Promise.race([resolveProvider(), aborted(signal)]);
  if (!s.provider) throw new AiError('unavailable', s.detail);
  return s.provider;
}
function fail(e: unknown): AiError {
  const err = toAiError(e);
  if (status?.provider === 'claude' && PERMANENT.has(err.code)) {
    blocked = true;
    sample = null;
    setStatus({ ...NONE, detail: err.message });
  } else if (err.code === 'network' || err.code === 'model_unavailable') setStatus({ ...NONE, detail: err.message });
  return err;
}
/** Die Claude-Funktion kennt keine System-Rolle: Anweisungen stehen vor der ersten Nutzerfrage, die Rollen bleiben abwechselnd. */
const claudeInput = (r: AiRequest): Turn[] => {
  const [first, ...rest] = r.turns;
  return first?.role === 'user' ? [{ role: 'user', content: `${r.system}\n\n${first.content}` }, ...rest] : [{ role: 'user', content: r.system }, ...r.turns];
};
/** `pinned`: mit ausdrücklichem Modell und Aufwand; sonst nur die Stufe. */
const claudeOpts = (r: AiRequest, pinned: boolean): SampleOpts => {
  const { model, modelTier, effort } = r.route ?? ROUTES.medium;
  return { cache: false, modelTier, ...(pinned ? { model, effort } : {}), ...(r.signal ? { signal: r.signal } : {}), ...(r.onText ? { onText: ({ text }) => r.onText!(text) } : {}) };
};
/** Ist das Modell nicht nutzbar, genau ein zweiter Versuch nur mit der Stufe. */
async function onClaude<T>(r: AiRequest, call: (o: SampleOpts) => Promise<T>): Promise<T> {
  try { return await call(claudeOpts(r, true)); } catch (e) {
    const { code } = toAiError(e);
    if (r.signal?.aborted || (code !== 'upstream_error' && code !== 'model_unavailable')) throw e;
    return call(claudeOpts(r, false));
  }
}

export async function askText(r: AiRequest): Promise<{ text: string; truncated: boolean }> {
  const provider = await needProvider(r.signal);
  try {
    if (provider === 'ollama') return await ollamaChat({ ...r, model: status!.model! });
    const res = await onClaude(r, (o) => sample!(claudeInput(r), o));
    return { text: String(res.text), truncated: res.truncated === true };
  } catch (e) { throw fail(e); }
}
export async function askJson(r: AiRequest, schema: unknown): Promise<ParsedJson> {
  const provider = await needProvider(r.signal);
  let raw: string;
  let truncated = false;
  try {
    if (provider === 'claude' && sample!.json) return { value: await onClaude(r, (o) => sample!.json!(claudeInput(r), o)), cut: false };
    const res = provider === 'claude' ? await onClaude(r, (o) => sample!(claudeInput(r), o)) : await ollamaChat({ ...r, model: status!.model!, format: schema });
    raw = res.text;
    truncated = res.truncated;
  } catch (e) {
    const err = fail(e);
    if (err.code !== 'invalid_json' || !err.partial) throw err;
    raw = err.partial;
  }
  const parsed = parseLoose(raw);
  if (!parsed) throw aiError('invalid_json', raw);
  return { value: parsed.value, cut: parsed.cut || truncated };
}
