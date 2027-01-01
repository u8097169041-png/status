/** Selbst spielen: Eingabe deuten, Folgen anwenden, kurz reagieren. Je Person höchstens ein Satz Reaktion und ein Satz Rede. */
import { addEvent, clamp, cooldown, ctxOf, living, rel, remember, shift, type Ctx } from '../core';
import { canRomance, reactTo, type Tone } from '../social/index';
import type { Id, Person, SceneLine, World } from '../types';
import { affect, damp, line, present, shiftNote, snap, type Delta } from './common';
import { doDeed, massDeed, NO_ROMANCE, romanceForbidden, type Reaction } from './deeds';
import { deedOf, intentOf, isBanned, massOf, parseInput, type Intent } from './parse';
import { actLine, answer, sayLine, stanceOf } from './voice';

export { present } from './common';
export { deedOf, intentOf, massOf, parseInput } from './parse';
export function takeControl(w: World, id: Id | null): void { w.controlledId = id; }
export interface PlayInput { text: string; /** angesprochene Person; null = aus dem Text erkennen */ to: Id | null }

const MAX_REACTORS = 3;
const TALK_CHANCE = 0.08; // pro Woche, dass jemand von sich aus spricht
const TALK_GAP = 20; // Wochen Abstand je Person
const REFUSED = 'Das wird in dieser Simulation nicht dargestellt.';

/** Welche Wirkung social/reactTo für eine Absicht berechnet. */
const TONE: Partial<Record<Intent, Tone>> = {
  greet: 'neutral', bye: 'neutral', statement: 'neutral', news: 'neutral', goodnews: 'neutral', badnews: 'neutral', thanks: 'kind', comfort: 'kind', love: 'kind', praise: 'praise', insult: 'rude',
  threat: 'threat', apology: 'apology', flirt: 'flirt', command: 'demand',
};
const MIGHT_OVER = 20; // ab diesem Vielfachen der Machtzahl fühlt sich jemand haushoch überlegen
const quoteShort = (s: string) => (s.length > 60 ? `${s.slice(0, 57).trimEnd()}…` : s);
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Im Text genannte lebende Personen in der Reihenfolge ihres Auftretens. */
function namedIn(w: World, me: Person, text: string): Person[] {
  const at = (p: Person) => {
    const n = p.firstName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![\\p{L}])${n}(?:s|’s)?(?![\\p{L}])`, 'iu').exec(text)?.index ?? -1;
  };
  return living(w).filter((p) => p !== me && at(p) >= 0).sort((a, b) => at(a) - at(b));
}
function lastAddressed(w: World, me: Person): Person | null {
  for (let i = w.scene.length - 1; i >= 0; i--) {
    const l = w.scene[i]!;
    if (l.byUser && l.who === me.id && l.to.length === 1 && w.people[l.to[0]!]?.alive) return w.people[l.to[0]!]!;
    if (!l.byUser && l.who && l.to.includes(me.id) && w.people[l.who]?.alive) return w.people[l.who]!;
  }
  return null;
}

interface Spoken { key: string | null; say: number; act: number; info?: string; text?: string }

/** Wirkung eines Satzes auf eine zuhörende Person und die passende Art der Antwort. */
function hear(c: Ctx, intent: Intent, r: Person, me: Person, text: string): Spoken {
  const w = c.w;
  const e = rel(w, r.id, me.id);
  const aff = e?.affection ?? 0;
  const trust = e?.trust ?? 35;
  const fear = e?.fear ?? 0;
  const grief = e?.grievance ?? 0;
  const stance = stanceOf(w, r, me);
  const f = damp(w, me, `${intent}.${r.id}`);
  const move = (d: Delta) => affect(c, r, me, d, f);
  const tone = TONE[intent];
  // Wiederholtes zählt nach dem zweiten Mal nicht mehr; Unzulässiges (Flirt) gar nicht
  if (tone && f >= 0.5 && !(intent === 'flirt' && romanceForbidden(c, me, r))) reactTo(w, me.id, r.id, tone);
  const headline = (title: string, valence: number, importance: number) => {
    if (cooldown(w, me, `play.ev.${intent}.${r.id}`, 6)) addEvent(w, { kind: valence < 0 ? 'conflict' : 'friendship', title, text: `${me.firstName} sagt: „${quoteShort(text)}“`, who: [me.id, r.id], importance, valence });
  };
  const big = (title: string, memory: string, valence: number, intensity: number, tag: string, importance: number) => {
    remember(w, r, { text: memory, valence, intensity, about: [me.id], tag });
    headline(title, valence, importance);
  };
  switch (intent) {
    case 'greet': return { key: 'greet', say: 0.95, act: 0.2 };
    case 'bye': return { key: 'bye', say: 0.9, act: 0.1 };
    case 'thanks': return { key: 'thanks', say: 0.9, act: 0.05 };
    case 'praise': return { key: 'praise', say: 0.9, act: 0.35 };
    case 'insult':
      if (grief <= 30) remember(w, r, { text: `${me.firstName} hat mich beleidigt: „${quoteShort(text)}“`, valence: -55, intensity: 45, about: [me.id], tag: 'humiliation' });
      headline(`${me.firstName} beleidigt ${r.firstName}`, -55, 28);
      return { key: 'insult', say: 0.85, act: 0.6 };
    case 'plea': {
      // Wer Mitgefühl hat, lässt nach; wer sich für überlegen hält oder kalt ist, genießt die Oberhand.
      const care = r.traits.empathy * 0.5 + r.traits.agreeableness * 0.3 + aff * 0.3 - r.state.entitlement * 0.4;
      const over = r.power - me.power > 20 || r.might.total > me.might.total * MIGHT_OVER;
      if (care > 30) { move({ affection: 2, grievance: -3 }); shift(r, 'entitlement', -2 * f); } else move({ respect: -5 });
      return { key: care > 30 ? (aff > 20 ? 'stopit.warm' : 'stopit.neutral') : over ? 'stopit.superior' : stance === 'afraid' || stance === 'kid' ? `stopit.${stance}` : 'stopit.cold', say: 0.95, act: 0.6 };
    }
    case 'threat':
      move({ fear: 6 });
      headline(`${me.firstName} bedroht ${r.firstName}`, -75, 45);
      return { key: 'threat', say: 0.9, act: 0.65 };
    case 'apology': {
      const ready = grief < 45 || r.traits.agreeableness > 55;
      if (grief > 25) big(`${me.firstName} entschuldigt sich`, `${me.firstName} hat sich entschuldigt.`, 35, 40, 'help', 28);
      return { key: ready || stance === 'afraid' ? 'apology' : 'apology.cold', say: 0.95, act: 0.5 };
    }
    case 'comfort': shift(r, 'mood', 4 * f); return { key: 'comfort', say: 0.9, act: 0.15 };
    case 'love':
      if (!romanceForbidden(c, me, r) && aff > 0) move({ affection: 4 });
      big(`${me.firstName} spricht Gefühle aus`, `${me.firstName} hat mir gesagt, wie wichtig ich bin.`, aff > 0 ? 60 : -5, 55, 'love', 35);
      return { key: 'love', say: 0.95, act: 0.55 };
    case 'flirt': {
      if (romanceForbidden(c, me, r)) return { key: null, say: 0, act: 0, info: NO_ROMANCE };
      const couple = me.partnerId === r.id;
      const taken = !couple && !!r.partnerId;
      const yes = !taken && (couple || canRomance(w, r, me)) && aff > 15 && (e?.attraction ?? 0) + aff > 55;
      if (yes) big(`${me.firstName} und ${r.firstName} flirten`, `Mit ${me.firstName} hat es geknistert.`, 45, 40, 'love', 30);
      if (stance === 'afraid') return { key: 'flirt.afraid', say: 0.9, act: 0.3 };
      return { key: yes ? 'flirt.yes' : taken ? 'flirt.taken' : 'flirt.no', say: 0.95, act: 0.4 };
    }
    case 'confession':
      move({ trust: -10, affection: aff > 40 ? -3 : -7, grievance: 8 });
      big(`${me.firstName} legt ein Geständnis ab`, `${me.firstName} hat mir etwas gestanden: „${quoteShort(text)}“`, -45, 60, 'betrayal', 42);
      return { key: 'confession', say: 0.95, act: 0.6 };
    case 'claim': {
      const believes = trust + me.traits.charisma / 4 - grief / 2 + (r.traits.intelligence < 40 ? 12 : 0) > 55;
      return { key: believes ? 'claim.trust' : 'claim.doubt', say: 0.95, act: 0.25 };
    }
    case 'offer': {
      const yes = trust + aff / 2 > 35 && grief < 35;
      if (yes) move({ affection: 3, trust: 1 });
      return { key: stance === 'afraid' ? 'offer.afraid' : yes ? 'offer.yes' : 'offer.no', say: 0.95, act: 0.1 };
    }
    case 'request': {
      const yes = c.rng.chance(clamp(0.5 + aff / 160 + (r.traits.agreeableness - 50) / 150 + fear / 150 - grief / 120, 0.03, 0.97));
      if (yes) move({ familiarity: 1, debt: -4 });
      return { key: stance === 'afraid' && yes ? 'request.afraid' : yes ? 'request.yes' : 'request.no', say: 0.95, act: 0.25 };
    }
    case 'command': {
      const power = clamp(fear / 90 + (me.power - r.power) / 110 + aff / 250 + (r.traits.agreeableness - 50) / 200 - (r.traits.courage - 50) / 250 + 0.25, 0.02, 0.98);
      if (!c.rng.chance(power)) return { key: 'command.no', say: 0.9, act: 0.35 };
      return { key: fear > 25 || me.power > r.power + 30 ? 'command.obey' : aff > 35 ? 'command.warm' : 'command.grumble', say: 0.85, act: 0.45 };
    }
    case 'goodnews': case 'badnews': return { key: intent, say: stance === 'cold' ? 0.6 : 1, act: 0.15 };
    case 'question': return { key: 'question', say: 0.92, act: 0.08 };
    case 'statement': case 'news': {
      const talk = clamp(0.5 + r.traits.extraversion / 200 + (aff > 20 ? 0.15 : 0) - (stance === 'cold' ? 0.4 : 0), 0.15, 0.95);
      return { key: intent, say: talk, act: 0.05 };
    }
    default: {
      // Fragen, die sich aus dem Zustand beantworten lassen
      move({ familiarity: 1 });
      return { key: `?${intent}`, say: stance === 'cold' ? 0.8 : 1, act: 0.08 };
    }
  }
}

interface Slot { act: string | null; say: string | null }

/** Eingabe der gesteuerten Person ausführen: Gesprochenes und Handlungen erkennen, Folgen anwenden, kurze Reaktionen erzeugen. Liefert die neuen Zeilen. */
export function play(w: World, input: PlayInput): SceneLine[] {
  const me = w.controlledId ? w.people[w.controlledId] : undefined;
  const segs = me?.alive ? parseInput(input.text) : [];
  if (!me?.alive || !segs.length) return [];
  const out: SceneLine[] = [];
  if (isBanned(input.text)) return [line(w, 'info', null, [me.id], REFUSED)];
  const c = ctxOf(w);
  const text = clean(input.text);
  const named = namedIn(w, me, text);
  const chosen = input.to && input.to !== me.id && w.people[input.to]?.alive ? w.people[input.to]! : null;
  const opinion = segs.some((s) => s.kind === 'say' && ['opinion', 'where'].includes(intentOf(s.text)));
  const vocative = named.find((p) => new RegExp(`(^|[„"*]\\s*)${p.firstName}\\s*[,:!?]|,\\s*${p.firstName}\\s*[.!?“"]*$|\\b(zu|an)\\s+${p.firstName}\\s*:`, 'i').test(text));
  const prev = lastAddressed(w, me);
  const near = present(w, me);
  const about = opinion ? (named.find((p) => p !== chosen && p !== vocative) ?? null) : null;
  const first = (list: (Person | null | undefined)[]) => list.find((p): p is Person => !!p && p !== about) ?? null;
  const target = first([chosen, vocative, opinion ? null : named[0], prev, ...near]);
  const group = !chosen && /(^|[\s„"])(alle(?! menschen)|ihr|euch|leute)\b/i.test(text);
  const listeners = group ? near.slice(0, MAX_REACTORS) : target ? [target] : [];

  const slots = new Map<Id, Slot>();
  const infos: string[] = [];
  const before = new Map(living(w).map((p) => [p.id, snap(w, p, me)]));
  const slot = (p: Person) => {
    let s = slots.get(p.id);
    if (!s && slots.size < MAX_REACTORS) slots.set(p.id, (s = { act: null, say: null }));
    return s;
  };
  const voice = (r: Reaction | (Spoken & { who: Person })) => {
    const p = r.who;
    if (!p.alive || !r.key) return;
    const s = slot(p);
    if (!s) return;
    const key = r.key;
    const dot = key.indexOf('.');
    const [base, stance] = dot > 0 ? [key.slice(0, dot), key.slice(dot + 1) as ReturnType<typeof stanceOf>] : [key, stanceOf(w, p, me)];
    // Schlüssel mit fester Endung (claim.doubt, flirt.yes …) stehen genau so im Vorrat
    const exact = dot > 0 && !['warm', 'neutral', 'cold', 'afraid', 'defiant', 'superior', 'kid'].includes(key.slice(dot + 1));
    if (c.rng.chance(r.say)) {
      const said = key.startsWith('?') ? (answer(c, key.slice(1), p, me, about) ?? sayLine(c, 'question', p, me)) : exact ? sayLine(c, key, p, me) : sayLine(c, base, p, me, stance);
      if (said) s.say = said;
    }
    if (!key.startsWith('?') && c.rng.chance(r.act)) s.act = (exact ? actLine(c, key, p, me) : actLine(c, base, p, me, stance)) ?? s.act;
    if (!s.say && !s.act && r.say > 0) s.act = actLine(c, 'silent', p, me);
  };

  for (const seg of segs) {
    const body = clean(seg.text);
    if (seg.kind === 'say') {
      const to = listeners.map((p) => p.id);
      out.push(line(w, 'say', me.id, to, body, true));
      if (!listeners.length) { infos.push('Niemand ist da, der dich hört.'); continue; }
      const intent = intentOf(body);
      for (const p of listeners) {
        const h = hear(c, intent, p, me, body);
        if (h.info) infos.push(h.info);
        voice({ ...h, who: p });
      }
    } else {
      const key = deedOf(body);
      const inSeg = namedIn(w, me, body);
      // Aufmärsche, Kräfte und Befehle treffen nur, wer ausdrücklich gemeint ist
      const broad = ['forces', 'attack', 'powers', 'rule'].includes(key);
      const pointed = /\b(ihn|ihm|sie|dich|dir)\b/i.test(body) || ['hug', 'kiss', 'hit', 'gift', 'money', 'comfort'].includes(key);
      const t = inSeg[0] ?? (broad ? (pointed ? target : null) : (chosen ?? (pointed ? target : null)));
      const mass = ['kill', 'attack', 'forces', 'powers', 'other'].includes(key) && !inSeg.length
        ? (massOf(body, w.globe.population) ?? (key === 'kill' && /\balle\b/i.test(body) ? (me.might.total > 1000 ? w.globe.population : null) : null))
        : null;
      out.push(line(w, 'act', me.id, t ? [t.id] : [], body.charAt(0).toUpperCase() + body.slice(1), true));
      const res = mass !== null && key !== 'other' ? massDeed(c, me, mass, near) : doDeed(c, key, body, me, t, near);
      infos.push(...res.info);
      res.reactions.forEach(voice);
    }
  }

  for (const [id, s] of slots) {
    const p = w.people[id]!;
    if (!p.alive) continue;
    if (s.act) out.push(line(w, 'act', id, [me.id], s.act));
    if (s.say) out.push(line(w, 'say', id, [me.id], s.say));
    const note = shiftNote(p.firstName, before.get(id) ?? snap(w, p, me), snap(w, p, me));
    if (note) infos.push(note);
  }
  for (const t of [...new Set(infos)].slice(0, 3)) out.push(line(w, 'info', null, [me.id], t));
  return out;
}

/** Nach vergangener Zeit: höchstens drei Folge-Zeilen über das, was der gesteuerten Person geschehen ist. */
export function recap(w: World, sinceEventId: number): SceneLine[] {
  const id = w.controlledId;
  if (!id) return [];
  const mine = [];
  for (let i = w.events.length - 1; i >= 0 && w.events[i]!.id > sinceEventId; i--) if (w.events[i]!.who.includes(id) && w.events[i]!.importance >= 25) mine.push(w.events[i]!);
  return mine.sort((a, b) => b.importance - a.importance).slice(0, 3).sort((a, b) => a.id - b.id).map((e) => line(w, 'info', null, [id], `${e.title}.`));
}

/** Wöchentlich: andere sprechen die gesteuerte Person von sich aus an (selten, ein Satz). */
export function playTick(c: Ctx): void {
  const w = c.w;
  const me = w.controlledId ? w.people[w.controlledId] : undefined;
  if (!me?.alive || !c.rng.chance(TALK_CHANCE)) return;
  const options: { p: Person; key: string; weight: number }[] = [];
  for (const p of living(w)) {
    const e = p === me ? undefined : rel(w, p.id, me.id);
    if (!e || years(w, p) < 4) continue;
    const add = (key: string, weight: number) => options.push({ p, key, weight });
    if (e.grievance > 35 && e.fear < 40) add('blame', e.grievance);
    if (e.affection > 35 && w.week - e.lastContact >= 2) add('check.warm', e.affection / 2);
    if (p.money < 0 && me.money > 1000 && e.affection > 15 && years(w, p) >= 18) add('borrow', 15);
    if (e.fear > 55) add('plea', 10);
    if (e.familiarity > 50 && e.affection > 0) add('check.neutral', 8);
    if (e.affection > 15 && e.trust > 40 && (p.state.stress > 65 || p.state.mood < 35)) add('vent', 14);
    if (e.affection > 15 && p.state.mood > 72) add('glad', 8);
  }
  const pick = c.rng.weighted(options, (o) => o.weight);
  if (!pick || !cooldown(w, pick.p, 'play.talk', TALK_GAP)) return;
  const text = sayLine(c, pick.key.split('.')[0]!, pick.p, me, pick.key.endsWith('warm') ? 'warm' : 'neutral');
  if (text) line(w, 'say', pick.p.id, [me.id], text);
}
const years = (w: World, p: Person) => (w.week - p.birthWeek) / 52;
