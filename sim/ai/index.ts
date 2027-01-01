/** Optionale KI. Ohne KI ist alles regelbasiert nutzbar. Anbieter: Claude-Funktion der Artifact-Seite, lokales Ollama. */
export { AiError } from './errors';
/** detectAi wartet höchstens 2,5 s; meldet sich ein Anbieter später, kommt das über onAiStatus. Löst nie eine Zustimmungsfrage aus. */
export { detectAi, onAiStatus, type AiProvider, type AiStatus } from './provider';
/** Text -> Entwurf per KI, geprüft und mit dem Regelentwurf ergänzt. Wirft AiError. */
export { aiParseWorld } from './world';
/** Freitext-Eingriff -> geprüfte Eingriffe; leer, wenn nichts Umsetzbares erkannt wurde. */
export { aiInterpret } from './interpret';
/** Selbst gespielter Zug mit KI-Texten (nur auf Wunsch); Folgen rechnet die Engine. */
export { aiPlay } from './play';
export { chooseModel, type Route } from './route';
/** aiNarrate: Zeitraum als Erzählung, nur aus simulierten Ereignissen. aiInterview: Gespräch mit einer Person. onText erhält stets den ganzen bisherigen Text. */
export { aiInterview, aiNarrate } from './story';
export { aiDirect } from './director';
