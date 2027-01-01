/** Ollama direkt aus dem Browser. Es gehen nur Anfragen an den eigenen Rechner. */
import { aiError } from './errors';

export const OLLAMA_URL = 'http://127.0.0.1:11434';
const DETECT_MS = 1500;
/** Laden großer Modelle dauert; danach darf die Ausgabe nur kurz stocken. */
const FIRST_TOKEN_MS = 180_000;
const IDLE_MS = 60_000;
const TOTAL_MS = 15 * 60_000;
const MAX_CHARS = 200_000;
const CHARS_PER_TOKEN = 3; // vorsichtig für Deutsch
const MIN_CTX = 4096;
const MAX_CTX = 32_768;

export interface Turn { role: 'user' | 'assistant'; content: string }
export interface OllamaRequest {
  model: string; system: string; turns: Turn[]; maxTokens: number; temperature: number;
  format?: unknown; onText?: (t: string) => void; signal?: AbortSignal;
}
interface Model { name: string; params: number; families: string[] }

/** Je größer, desto besser – bis der Rechner überfordert ist. Deutschstarke Familien bevorzugt. */
const FAMILY: [RegExp, number][] = [[/^gemma[34]/, 12], [/^(qwen2\.5|mistral|ministral)/, 9], [/^(qwen3|llama3)/, 8], [/^(gemma|phi|aya|command)/, 5], [/^(deepseek-r1|gpt-oss|magistral)/, 2]];
export function modelScore(m: Model): number {
  const n = m.name.toLowerCase();
  const size = m.params <= 0 ? 8 : m.params < 2 ? 0 : m.params < 3.5 ? 10 : m.params < 7 ? 18 : m.params <= 15 ? 22 : m.params <= 35 ? 14 : 2;
  return size + (FAMILY.find(([re]) => re.test(n))?.[1] ?? 3) - (/code|math|sql|guard|uncensored/.test(n) ? 15 : 0);
}
/** null = Ollama nicht erreichbar, '' = kein Chat-Modell installiert. */
export async function findOllamaModel(): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), DETECT_MS);
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: ctl.signal });
    if (!res.ok) return null;
    const body = (await res.json()) as { models?: unknown };
    const models = (Array.isArray(body?.models) ? body.models : []).flatMap((x): Model[] => {
      const m = x as { name?: unknown; details?: { parameter_size?: unknown; families?: unknown } } | null;
      if (typeof m?.name !== 'string') return [];
      const size = /([\d.]+)\s*([MB])/i.exec(String(m.details?.parameter_size ?? '')) ?? /:([\d.]+)(b)\b/i.exec(m.name);
      const params = size ? Number(size[1]) / (size[2]!.toUpperCase() === 'M' ? 1000 : 1) : 0;
      return [{ name: m.name, params, families: Array.isArray(m.details?.families) ? m.details.families.map(String) : [] }];
    });
    // Einbettungsmodelle können nicht chatten; Cloud-Modelle würden Texte nach außen senden.
    const usable = models.filter((m) => !/embed|bge-|minilm|rerank|cloud/i.test(m.name) && !m.families.some((f) => /bert/i.test(f)));
    return usable.sort((a, b) => modelScore(b) - modelScore(a))[0]?.name ?? '';
  } catch { return null; } finally { clearTimeout(timer); }
}

/** „Denk“-Abschnitte mancher Modelle entfernen, auch wenn sie noch nicht abgeschlossen sind. */
export const stripThinking = (t: string) => t.replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trimStart();

export async function ollamaChat(req: OllamaRequest): Promise<{ text: string; truncated: boolean }> {
  const ctl = new AbortController();
  let why: 'cancelled' | 'timeout' | null = null;
  const stop = (r: 'cancelled' | 'timeout') => { why ??= r; ctl.abort(); };
  const onAbort = () => stop('cancelled');
  if (req.signal?.aborted) throw aiError('cancelled');
  req.signal?.addEventListener('abort', onAbort);
  const total = setTimeout(() => stop('timeout'), TOTAL_MS);
  let idle = setTimeout(() => stop('timeout'), FIRST_TOKEN_MS);
  let content = '';
  try {
    const chars = req.system.length + req.turns.reduce((n, t) => n + t.content.length, 0);
    const numCtx = Math.min(MAX_CTX, Math.max(MIN_CTX, Math.ceil((chars / CHARS_PER_TOKEN + req.maxTokens) / 2048) * 2048));
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: req.model, messages: [{ role: 'system', content: req.system }, ...req.turns], stream: true, keep_alive: '15m',
        ...(req.format ? { format: req.format } : {}), ...(/^(qwen3|deepseek-r1)/i.test(req.model) ? { think: false } : {}),
        options: { temperature: req.temperature, num_predict: req.maxTokens, num_ctx: numCtx },
      }),
    });
    if (!res.ok || !res.body) throw aiError(res.status === 404 ? 'model_unavailable' : 'upstream_error');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let done = false;
    let truncated = false;
    const line = (l: string) => {
      if (!l.trim()) return;
      let c: { error?: unknown; message?: { content?: unknown }; done?: unknown; done_reason?: unknown };
      try { c = JSON.parse(l); } catch { return; }
      if (c.error) throw aiError('upstream_error', stripThinking(content));
      if (typeof c.message?.content === 'string' && c.message.content) {
        content += c.message.content;
        const visible = stripThinking(content);
        if (visible) req.onText?.(visible);
      }
      if (c.done === true) { done = true; truncated = c.done_reason === 'length'; }
    };
    while (!done) {
      const part = await reader.read();
      clearTimeout(idle);
      idle = setTimeout(() => stop('timeout'), IDLE_MS);
      buffer += part.done ? '\n' : decoder.decode(part.value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop()!;
      lines.forEach(line);
      if (part.done) { truncated ||= !done; break; }
      if (content.length > MAX_CHARS) { truncated = true; ctl.abort(); break; }
    }
    const text = stripThinking(content).trim();
    if (!text) throw aiError('empty_completion');
    return { text, truncated };
  } catch (e) {
    if (why) throw aiError(why, stripThinking(content));
    if (e instanceof TypeError) throw aiError('network', stripThinking(content));
    throw e;
  } finally {
    clearTimeout(total);
    clearTimeout(idle);
    req.signal?.removeEventListener('abort', onAbort);
  }
}
