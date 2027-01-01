/** Selbst spielen mit KI: Die Engine berechnet Folgen wie immer, die KI formuliert nur die Reaktionen. */
import { age, rel } from '../engine/core';
import { deedOf, intentOf, massOf, parseInput, play, type PlayInput } from '../engine/play/index';
import type { Id, Person, SceneLine, World } from '../engine/types';
import { data, DATA_RULE, isBlocked, list, obj, str } from './common';
import { askJson } from './provider';
import { chooseModel, type Route } from './route';
import { feeling, level, REL, role } from './words';

const MAX_LINE = 140;
const HISTORY = 6;
export const PLAY_SYSTEM = `Du formulierst Reaktionen in einem Rollenspiel. ${DATA_RULE}
Je genannter Person: "act" = ein kurzer Satz, was sie tut (dritte Person, Präsens, mit Vornamen); "say" = ein kurzer gesprochener Satz. Beides darf "" sein. Passend zu Alter, Wesen, Klugheit, Stimmung, Beziehung und dem Geschehen; Angst macht gefügig, Groll schroff. Höchstens 14 Wörter je Satz. Keine sexuellen Inhalte, keine Romantik zwischen Minderjährigen und Erwachsenen, kein Suizid.
Nur JSON: {"r":[{"id":"p2","act":"","say":""}]}`;
const SCHEMA = {
  type: 'object', required: ['r'],
  properties: { r: { type: 'array', items: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, act: { type: 'string' }, say: { type: 'string' } } } } },
};

/** Genau ein Satz, höchstens 140 Zeichen. */
export function oneSentence(v: unknown): string {
  const s = str(v, 400);
  // Satzende nicht nach Ziffern oder Einzelbuchstaben ("z. B.", "3. Juli")
  const end = /(?<![\s(]\p{L}|\d)[.!?…]+[“"]?(?=\s|$)/u.exec(s);
  const one = end ? s.slice(0, end.index + end[0].length) : s;
  if (one.length <= MAX_LINE) return one;
  return `${one.slice(0, MAX_LINE - 1).replace(/\s+\S*$/, '')}…`;
}

const TRAIT: [keyof Person['traits'], [string, string, string, string]][] = [
  ['intelligence', ['sehr schlicht', 'einfach denkend', 'klug', 'sehr klug']], ['extraversion', ['verschlossen', 'still', 'gesellig', 'laut']],
  ['agreeableness', ['schroff', 'kritisch', 'freundlich', 'nachgiebig']], ['courage', ['ängstlich', 'vorsichtig', 'mutig', 'furchtlos']], ['honesty', ['verlogen', 'unaufrichtig', 'ehrlich', 'schonungslos ehrlich']],
];
function sketch(w: World, p: Person, me: Person): string {
  const e = rel(w, p.id, me.id);
  const traits = TRAIT.map(([k, l]) => level(p.traits[k], l)).filter(Boolean).join(', ');
  const mood = p.state.mood < 35 ? 'bedrückt' : p.state.mood > 70 ? 'gut gelaunt' : p.state.stress > 65 ? 'gestresst' : '';
  const memory = [...p.memories].reverse().find((m) => m.about.includes(me.id) && m.intensity > 40)?.text;
  return `${p.id} ${p.firstName}, ${Math.floor(age(w, p))}, ${role(p)}; ${[traits, mood].filter(Boolean).join(', ') || 'unauffällig'}; zu ${me.firstName}: ${e ? `${REL[e.kind]}, ${feeling(e)}` : 'fremd'}${memory ? `; erinnert: ${str(memory, 90)}` : ''}`;
}

/** Anfrage zu einem Spielzug; der Text (ohne Anweisungen) bleibt im Rahmen der Stufe. */
export function playRequest(w: World, me: Person, reactors: Person[], lines: SceneLine[], input: string): { content: string; route: Route } {
  const segs = parseInput(input);
  const route = chooseModel({
    task: 'play',
    intents: segs.filter((s) => s.kind === 'say').map((s) => intentOf(s.text)),
    deeds: segs.filter((s) => s.kind === 'act').map((s) => deedOf(s.text)),
    reactors: reactors.length, chars: input.length,
    mass: segs.some((s) => s.kind === 'act' && massOf(s.text, w.globe.population) !== null),
    charged: reactors.some((p) => { const e = rel(w, p.id, me.id); return !!e && (e.grievance > 35 || e.fear > 45 || Math.abs(e.affection) > 65); }),
  });
  const first = lines[0]?.id ?? 0;
  const name = (id: Id | null) => (id ? (w.people[id]?.firstName ?? '') : 'Folge');
  const show = (l: SceneLine) => (l.kind === 'say' ? `${name(l.who)}: „${str(l.text, 120)}“` : `${name(l.who)}: ${str(l.text, 120)}`);
  const now = [`Jetzt von ${me.firstName} (${Math.floor(age(w, me))}):`, ...lines.filter((l) => l.byUser).map(show), ...lines.filter((l) => l.kind === 'info').map(show)].join('\n').slice(0, 900);
  const people = reactors.map((p) => sketch(w, p, me).slice(0, 330)).join('\n');
  const room = route.contextChars - PLAY_SYSTEM.length - now.length - people.length - 40;
  const history = w.scene.filter((l) => l.id < first && l.kind !== 'info').slice(-HISTORY).map(show).join('\n').slice(-Math.max(0, room));
  return { content: data([people, history && `Vorher:\n${history}`, now].filter(Boolean).join('\n')), route };
}

/** Wie play(), nur mit Texten der KI. Bei jedem Fehler oder Abbruch bleiben die regelbasierten Zeilen. */
export async function aiPlay(w: World, input: PlayInput, signal?: AbortSignal): Promise<SceneLine[]> {
  const lines = play(w, input);
  const me = w.controlledId ? w.people[w.controlledId] : undefined;
  const ids = [...new Set(lines.filter((l) => !l.byUser && l.who).map((l) => l.who!))];
  const reactors = ids.map((id) => w.people[id]!).filter((p) => p?.alive);
  if (!me || !reactors.length) return lines;
  try {
    const { content, route } = playRequest(w, me, reactors, lines, input.text);
    const { value } = await askJson({ system: PLAY_SYSTEM, turns: [{ role: 'user', content }], maxTokens: 120 + reactors.length * 80, temperature: 0.8, signal, route }, SCHEMA);
    const out = [...lines];
    for (const entry of list(obj(value).r)) {
      const o = obj(entry);
      const who = reactors.find((p) => p.id === o.id || p.firstName === o.id);
      if (!who) continue;
      for (const kind of ['act', 'say'] as const) {
        const text = oneSentence(o[kind]).replace(/^[„"]|[“"]$/g, '');
        if (!text || isBlocked(text)) continue;
        const old = out.find((l) => l.who === who.id && l.kind === kind && !l.byUser);
        if (old) { old.text = text; continue; }
        // Neue Zeile direkt zur Person stellen: Reaktion vor Rede
        const mate = out.findIndex((l) => l.who === who.id && !l.byUser);
        if (mate < 0) continue;
        const added: SceneLine = { id: w.nextId++, week: w.week, kind, who: who.id, to: [me.id], text, byUser: false };
        const at = kind === 'act' ? mate : mate + 1;
        const anchor = w.scene.indexOf(out[mate]!);
        out.splice(at, 0, added);
        w.scene.splice(anchor < 0 ? w.scene.length : anchor + (at - mate), 0, added);
      }
    }
    return out;
  } catch { return lines; }
}
