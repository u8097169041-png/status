/** Welches Modell eine Anfrage braucht. Reine Funktion ohne KI: eingestuft wird allein nach Merkmalen der Aufgabe. */
export type Level = 'light' | 'medium' | 'hard';
export interface Route {
  level: Level;
  model: 'claude-haiku-5-5' | 'claude-sonnet-5-6';
  modelTier: 'quick' | 'default';
  effort: 'low' | 'medium';
  /** Obergrenze für den mitgeschickten Text in Zeichen (etwa 3,6 Zeichen je Token) */
  contextChars: number;
}
export const ROUTES: Record<Level, Route> = {
  light: { level: 'light', model: 'claude-haiku-5-5', modelTier: 'quick', effort: 'low', contextChars: 1800 },
  medium: { level: 'medium', model: 'claude-sonnet-5-6', modelTier: 'default', effort: 'low', contextChars: 3200 },
  hard: { level: 'hard', model: 'claude-sonnet-5-6', modelTier: 'default', effort: 'medium', contextChars: 12_000 },
};

export type Task =
  | { task: 'play'; intents: string[]; deeds: string[]; reactors: number; chars: number; charged: boolean; mass: boolean }
  | { task: 'interpret'; text: string }
  | { task: 'parse'; chars: number; people: number }
  | { task: 'narrate'; weeks: number }
  | { task: 'interview' };

const HEAVY_INTENTS = ['confession', 'threat', 'claim', 'offer'];
const HEAVY_DEEDS = ['hit', 'kill', 'attack', 'forces', 'threaten', 'powers', 'rule'];
const LONG_INPUT = 160;
const LONG_TEXT = 500;
const LONG_SPAN_WEEKS = 104;
const VAGUE = /\b(irgendwie|irgendwas|irgendwann|vielleicht|eher|oder so|mal sehen|etwas anders)\b/i;

export function chooseModel(s: Task): Route {
  switch (s.task) {
    case 'play':
      return s.mass || s.charged || s.reactors > 1 || s.chars > LONG_INPUT || s.intents.some((i) => HEAVY_INTENTS.includes(i)) || s.deeds.some((d) => HEAVY_DEEDS.includes(d))
        ? ROUTES.medium : ROUTES.light;
    case 'interpret':
      return VAGUE.test(s.text) || s.text.length > LONG_TEXT ? ROUTES.hard : s.text.length > LONG_INPUT ? ROUTES.medium : ROUTES.light;
    case 'parse': return s.people > 1 || s.chars > LONG_TEXT ? ROUTES.hard : ROUTES.medium;
    case 'narrate': return s.weeks > LONG_SPAN_WEEKS ? ROUTES.hard : ROUTES.medium;
    case 'interview': return ROUTES.medium;
  }
}
