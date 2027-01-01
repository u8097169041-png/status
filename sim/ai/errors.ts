/** Fehler der KI-Anbindung mit verständlichen deutschen Meldungen. */
export class AiError extends Error {
  constructor(public code: string, message: string, /** bis zum Abbruch geschriebener Text */ public partial = '') {
    super(message);
    this.name = 'AiError';
  }
}

const OFF = 'Die KI ist für diese Seite nicht freigegeben. Alles Weitere läuft regelbasiert.';
const MESSAGES: Record<string, string> = {
  unavailable: 'Keine KI verfügbar.',
  not_granted: OFF, sampling_disabled: OFF, not_declared: OFF, capability_disabled: OFF, capability_removed: OFF,
  rate_limited: 'Zu viele KI-Anfragen, oder das Claude-Kontingent ist erreicht. Bitte später erneut versuchen.',
  session_expired: 'Die Anmeldung bei Claude ist abgelaufen. Bitte neu anmelden.',
  refused: 'Die KI hat diese Anfrage abgelehnt. Bitte anders formulieren.',
  invalid_json: 'Die Antwort der KI war unvollständig. Bitte erneut versuchen.',
  empty_completion: 'Die KI hat nichts geantwortet. Bitte erneut versuchen.',
  prompt_too_large: 'Der Text ist zu lang für die KI. Bitte kürzen.',
  cancelled: 'Abgebrochen.',
  timeout: 'Die lokale KI braucht zu lange. Ein kleineres Modell hilft oft.',
  network: 'Ollama ist nicht erreichbar. Läuft das Programm noch?',
  model_unavailable: 'Das gewählte Ollama-Modell ist nicht mehr installiert.',
  upstream_error: 'Die KI hat gerade nicht geantwortet. Bitte erneut versuchen.',
};
/** Fehler, nach denen die Claude-Funktion in dieser Ansicht dauerhaft ausfällt. */
export const PERMANENT = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);

export const aiError = (code: string, partial = ''): AiError => {
  const known = Object.hasOwn(MESSAGES, code) ? code : 'upstream_error';
  return new AiError(known, MESSAGES[known]!, partial);
};
/** Beliebigen Fehler (auch {code,message,text} der Claude-Funktion) vereinheitlichen. */
export function toAiError(e: unknown): AiError {
  if (e instanceof AiError) return e;
  const o = (typeof e === 'object' && e !== null ? e : {}) as { code?: unknown; text?: unknown; name?: unknown };
  if (o.name === 'AbortError') return aiError('cancelled');
  return aiError(typeof o.code === 'string' ? o.code : 'upstream_error', typeof o.text === 'string' ? o.text : '');
}
