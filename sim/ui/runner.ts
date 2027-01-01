/** Simulation in Zeitscheiben auf dem Hauptthread: läuft, springt, hält an. */
import { sample, tick } from '../engine/sim';
import { living } from '../engine/core';
import { autosave, flushSave } from './actions';
import { errorText, getState, setState, toast, touch, type Baseline } from './store';

const SLICE_MS = 12; // höchstens so lange je Bild rechnen
const JUMP_SLICE_MS = 45; // beim Springen zählt Tempo, nicht flüssige Bewegung
const RENDER_MS = 170; // Ansichten höchstens ~6-mal je Sekunde
const JUMP_RENDER_MS = 700;
const MAX_STEP_S = 0.25; // nach Pausen (Hintergrund-Tab) nicht nachholen
export const TURN_IMPORTANCE = 60;
const TURN_LIMIT = 52 * 20;

let token = 0;
let lastTurnId = 0;
let base: Baseline | null = null;

/** Nächstes Bild; Zeitgeber als Rückfall, falls der Rahmen gerade keine Bilder liefert. */
function nextFrame(f: () => void) {
  let done = false;
  const go = () => { if (!done) { done = true; f(); } };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
  setTimeout(go, 120);
}
export function makeBaseline(): Baseline {
  const w = getState().world!;
  const people: Baseline['people'] = {};
  for (const id of w.order) { const p = w.people[id]!; people[id] = { ...sample(p, w.week), alive: p.alive }; }
  return { week: w.week, eventId: w.events.at(-1)?.id ?? 0, people };
}

export function pause() {
  token++;
  if (!getState().run) return;
  touch({ run: null });
  void flushSave();
}
/** Sprung abbrechen: zeigt, was bis dahin passiert ist. */
export function cancelJump() {
  const w = getState().world;
  pause();
  if (w && base && w.week - base.week >= 4) setState({ sheet: { type: 'recap', base, until: w.week } });
}
export const setSpeed = (speed: number) => setState({ speed });
export const play = () => start('play', Infinity);
export const jump = (weeks: number) => start('jump', getState().world!.week + weeks);
export const jumpToTurn = () => start('turn', getState().world!.week + TURN_LIMIT);

function start(mode: 'play' | 'jump' | 'turn', to: number) {
  const w = getState().world;
  if (!w) return;
  if (w.order.length > 0 && living(w).length === 0) { toast('In dieser Welt lebt niemand mehr. Füge über „Eingreifen“ eine neue Person hinzu.'); return; }
  const my = ++token;
  base = makeBaseline();
  const from = w.week;
  lastTurnId = base.eventId;
  setState({ run: { mode, from, to }, sheet: null });
  let last = performance.now();
  let credit = 1;
  let rendered = last;
  const frame = () => {
    if (my !== token || getState().world !== w) return;
    const t0 = performance.now();
    const speed = mode === 'play' ? getState().speed : Infinity;
    credit = speed === Infinity ? Infinity : Math.min((credit === Infinity ? 0 : credit) + Math.min(MAX_STEP_S, (t0 - last) / 1000) * speed, Math.max(1, speed));
    last = t0;
    let end = false;
    let found: number | null = null;
    let moved = false;
    try {
      while (credit >= 1 && performance.now() - t0 < (speed === Infinity ? JUMP_SLICE_MS : SLICE_MS)) {
        tick(w);
        credit--;
        moved = true;
        if (mode === 'turn') found = findTurn();
        if (w.week >= to || found !== null) { end = true; break; }
        if (w.order.length > 0 && !w.order.some((id) => w.people[id]!.alive)) { end = true; break; }
      }
    } catch (e) {
      console.error(e);
      token++;
      touch({ run: null });
      toast(`Die Simulation wurde angehalten: ${errorText(e, 'unerwarteter Fehler')}. Tippe noch einmal auf Start oder lade die Seite neu.`, { tone: 'bad' });
      return;
    }
    if (end) { finish(mode, found); return; }
    if (moved && t0 - rendered >= (mode === 'play' ? RENDER_MS : JUMP_RENDER_MS)) { rendered = t0; touch(); autosave(); }
    nextFrame(frame);
  };
  nextFrame(frame);
}
function findTurn(): number | null {
  const ev = getState().world!.events;
  let found: number | null = null;
  for (let i = ev.length - 1; i >= 0 && ev[i]!.id > lastTurnId; i--) if (ev[i]!.importance >= TURN_IMPORTANCE && ev[i]!.kind !== 'intervention') found = ev[i]!.id;
  lastTurnId = ev.at(-1)?.id ?? lastTurnId;
  return found;
}
function finish(mode: string, found: number | null) {
  token++;
  const w = getState().world!;
  const dead = w.order.length > 0 && !w.order.some((id) => w.people[id]!.alive);
  touch({ run: null, eventId: found, ...(mode === 'play' ? {} : { sheet: { type: 'recap' as const, base: base!, until: w.week } }) });
  if (dead) toast('Nun lebt niemand mehr. Füge über „Eingreifen“ eine neue Person hinzu, oder sieh dir die Chronik an.');
  else if (mode === 'turn' && found === null) toast('In 20 Jahren gab es keinen Wendepunkt.');
  void flushSave();
}
