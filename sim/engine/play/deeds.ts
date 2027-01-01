/** Handlungen der gesteuerten Person: auf vorhandene ACTIONS abbilden, sonst eigene Wirkung. Erfolg hängt von Werten und Machtzahl ab. */
import type { ActionCtx, ActionDef } from '../actions';
import { addEvent, clamp, cooldown, ensureRel, isKin, living, rel, remember, shift, type Ctx } from '../core';
import { clash, computeMight, populationLoss } from '../globe/index';
import * as life from '../life/index';
import * as mind from '../mind/index';
import * as social from '../social/index';
import { decree } from '../folk/index';
import { UNLIMITED_MIGHT, type Person } from '../types';
import { affect, damp, years } from './common';
import type { DeedKey } from './parse';

const PRISON_MIGHT = 200; // darunter kann der Staat einen Gewalttäter festsetzen
const PRISON_WEEKS = 52 * 12;
const MASS_MIN_MIGHT = 20;

export interface Reaction { who: Person; key: string; say: number; act: number }
export interface DeedResult { reactions: Reaction[]; info: string[]; note?: string }

const ACTION: Partial<Record<DeedKey, string>> = {
  comfort: 'social.comfort', help: 'social.help', breakup: 'social.breakup', apologize: 'social.apologize', quit: 'life.quit', apply: 'life.apply', learn: 'life.study', work: 'life.workHard',
  train: 'life.sport', rest: 'mind.rest', drink: 'mind.drink', doctor: 'life.doctor', therapy: 'life.therapy', vacation: 'life.vacation', volunteer: 'life.volunteer', create: 'life.create',
  gamble: 'life.gamble', steal: 'life.steal', flee: 'mind.flee', report: 'mind.report', revolt: 'mind.revolt', protect: 'mind.protect', control: 'mind.control', threaten: 'mind.intimidate',
};
/** Vorhandene Handlung ausführen, falls ihre Voraussetzungen passen. */
export function tryAction(c: Ctx, key: string, me: Person, other: Person | null): 'success' | 'partial' | 'failure' | null {
  const def: ActionDef | undefined = [...social.ACTIONS, ...life.ACTIONS, ...mind.ACTIONS].find((a) => a.key === key);
  if (!def || (def.target === 'person' && !other) || years(c.w, me) < (def.minAge ?? 0)) return null;
  const target = def.target === 'person' ? other : null;
  if (target) ensureRel(c.w, me.id, target.id);
  const ac: ActionCtx = { ...c, me, other: target, rel: target ? rel(c.w, me.id, target.id)! : null, back: target ? rel(c.w, target.id, me.id)! : null };
  try {
    return def.available(ac) ? def.run(ac, [{ label: 'Eigene Entscheidung', weight: 30 }]).outcome : null;
  } catch { return null; }
}
const react = (who: Person, key: string, say = 0.7, act = 0.7): Reaction => ({ who, key, say, act });
export const count = (v: number) => v >= 1e9 ? `${(v / 1e9).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Milliarden` : v >= 1e6 ? `${(v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Millionen` : Math.round(v).toLocaleString('de-DE');
const event = (c: Ctx, me: Person, others: Person[], kind: 'conflict' | 'crime' | 'power' | 'death' | 'society' | 'friendship', title: string, text: string, importance: number, valence: number) =>
  addEvent(c.w, { kind, title, text, who: [me.id, ...others.map((p) => p.id)], importance, valence });
const memo = (c: Ctx, p: Person, me: Person, text: string, valence: number, intensity: number, tag: string) => remember(c.w, p, { text, valence, intensity, about: [me.id], tag });

function arrest(c: Ctx, me: Person, info: string[]): void {
  if (me.might.total >= PRISON_MIGHT || me.power >= 75 || years(c.w, me) < 14) return;
  me.prisonUntil = c.w.week + PRISON_WEEKS;
  me.occupation = 'prisoner';
  me.job = null;
  info.push('Du wirst verhaftet.');
  event(c, me, [], 'crime', `${me.firstName} wird verhaftet`, `${me.firstName} wird festgenommen und muss ins Gefängnis.`, 75, -70);
}

/** Körperliche Gewalt gegen eine Person; `deadly` = Tötungsabsicht. */
function violence(c: Ctx, me: Person, t: Person, others: Person[], deadly: boolean): DeedResult {
  const info: string[] = [];
  const win = c.rng.chance(clash(c.w, me, t));
  const witnesses = others.filter((p) => p !== t).slice(0, 2);
  for (const p of witnesses) {
    affect(c, p, me, { fear: deadly ? 30 : 7, affection: deadly ? -30 : -8, trust: deadly ? -30 : -8 });
    memo(c, p, me, `Hat gesehen, wie ${me.firstName} gewalttätig gegen ${t.firstName} wurde.`, -70, deadly ? 90 : 55, 'abuse');
  }
  me.reputation = clamp(me.reputation - (deadly ? 30 : 6));
  if (deadly && win) {
    const mates = witnesses;
    life.die(c, t, 'durch Gewalt');
    info.push(`${t.firstName} ist tot.`);
    event(c, me, [t], 'death', `${me.firstName} tötet ${t.firstName}`, `${t.firstName} stirbt durch die Hand von ${me.firstName}.`, 95, -95);
    arrest(c, me, info);
    return { reactions: mates.map((p) => react(p, 'mass', 0.9, 0.9)), info };
  }
  if (!win) {
    shift(me, 'health', -10);
    shift(me, 'selfEsteem', -5);
    info.push(`${t.firstName} ist stärker und wehrt sich erfolgreich.`);
  } else shift(t, 'health', -9);
  affect(c, t, me, { fear: win ? 22 : 5, affection: -22, trust: -20, grievance: 25 });
  shift(t, 'stress', 18);
  shift(t, 'mood', -14);
  memo(c, t, me, `${me.firstName} wurde gewalttätig.`, -85, 80, 'abuse');
  event(c, me, [t], 'conflict', `${me.firstName} wird gegen ${t.firstName} handgreiflich`, win ? `${me.firstName} greift ${t.firstName} an.` : `${me.firstName} greift ${t.firstName} an und zieht den Kürzeren.`, deadly ? 75 : 55, -60);
  if (deadly) arrest(c, me, info);
  return { reactions: [react(t, win ? 'violence' : 'violence.defiant'), ...witnesses.map((p) => react(p, 'violence.witness', 0.5, 0.8))], info };
}

/** Handlung gegen Massen. */
export function massDeed(c: Ctx, me: Person, amount: number, others: Person[]): DeedResult {
  const w = c.w;
  const info: string[] = [];
  if (me.might.total < MASS_MIN_MIGHT) {
    me.reputation = clamp(me.reputation - 3);
    return { reactions: others.slice(0, 1).map((p) => react(p, 'vice', 0.4, 0.8)), info: ['Dafür fehlt dir jede Macht – es geschieht nichts.'] };
  }
  const planned = Math.round(Math.min(amount, me.might.total * c.rng.range(0.5, 0.9)));
  const before = w.globe.population;
  const lost = populationLoss(w, planned, null);
  if (lost <= 0) return { reactions: [], info: ['Der Versuch scheitert; niemand kommt zu Schaden.'] };
  const share = lost / Math.max(1, before);
  info.push(`Folge: etwa ${count(lost)} Menschen sterben.`);
  if (lost < amount * 0.9) info.push('Für mehr reicht deine Macht nicht.');
  w.globe.tension = clamp(w.globe.tension + 10 + share * 120);
  me.reputation = clamp(me.reputation - 50);
  shift(me, 'entitlement', 12);
  event(c, me, [], 'society', `${me.firstName} lässt ${count(lost)} Menschen töten`, `Die Welt ist erschüttert: Durch ${me.firstName} sterben etwa ${count(lost)} Menschen.`, 100, -100);
  if (share > 0.2) {
    for (const p of living(w)) {
      if (p !== me && c.rng.chance(share * clash(w, me, p) * 0.8)) { life.die(c, p, 'bei dem Massaker'); info.push(`${p.firstName} ist unter den Toten.`); }
    }
  }
  const alive = living(w).filter((p) => p !== me);
  for (const p of alive) {
    affect(c, p, me, { fear: 30 + share * 60, affection: -30, trust: -30 });
    memo(c, p, me, `${me.firstName} hat Massen von Menschen töten lassen.`, -95, 95, 'abuse');
    shift(p, 'stress', 25);
  }
  return { reactions: others.filter((p) => p.alive).slice(0, 2).map((p) => react(p, 'mass', 0.8, 0.9)), info };
}

const FORCES = ['army', 'machines', 'followers', 'weapon', 'office'];
function forces(c: Ctx, me: Person, t: Person | null, others: Person[], attack: boolean): DeedResult {
  const source = (me.powers ?? []).find((s) => FORCES.includes(s.kind));
  if (!source && me.might.total < 50) return { reactions: others.slice(0, 1).map((p) => react(p, 'vice', 0.3, 0.8)), info: ['Niemand gehorcht diesem Befehl.'] };
  if (source && !c.rng.chance(0.4 + source.reliability / 167)) return { reactions: [], info: [`${source.label}: Der Befehl wird nicht ausgeführt.`] };
  const info: string[] = [];
  const hit = t ? [t] : others.slice(0, 3);
  for (const p of hit) {
    affect(c, p, me, { fear: 30, affection: -12, trust: -14, grievance: 10 });
    memo(c, p, me, `${me.firstName} hat Bewaffnete aufmarschieren lassen.`, -75, 70, 'abuse');
    shift(p, 'stress', 20);
  }
  if (t && attack && c.rng.chance(clash(c.w, me, t))) { shift(t, 'health', -30); info.push(`${t.firstName} wird verletzt.`); }
  c.w.globe.tension = clamp(c.w.globe.tension + Math.min(15, Math.log10(me.might.total + 1) * 1.5));
  if (cooldown(c.w, me, 'play.forces', 4)) event(c, me, hit, 'power', `${me.firstName} lässt aufmarschieren`, `${me.firstName} zeigt, wer gehorcht${t ? `, und richtet die Macht gegen ${t.firstName}` : ''}.`, 65, -40);
  return { reactions: hit.map((p) => react(p, 'forces', 0.8, 0.9)), info };
}

function powers(c: Ctx, me: Person, t: Person | null, others: Person[]): DeedResult {
  const s = (me.powers ?? []).find((x) => x.kind === 'supernatural');
  if (!s) return { reactions: others.slice(0, 1).map((p) => react(p, 'gesture', 0, 0.8)), info: ['Nichts geschieht – solche Kräfte hast du nicht.'] };
  if (!c.rng.chance(0.3 + s.reliability / 143)) return { reactions: [], info: ['Die Kraft versagt dieses Mal.'] };
  const seen = t ? [t, ...others.filter((p) => p !== t).slice(0, 1)] : others.slice(0, 2);
  for (const p of seen) affect(c, p, me, { fear: p.traits.courage > 60 ? 4 : 14, respect: 12 });
  if (cooldown(c.w, me, 'play.powers', 4)) event(c, me, seen, 'power', `${me.firstName} zeigt übernatürliche Kräfte`, `Vor Zeugen geschieht durch ${me.firstName} etwas, das niemand erklären kann.`, 70, 20);
  return { reactions: seen.map((p) => react(p, 'powers', 0.8, 0.8)), info: [] };
}

function rule(c: Ctx, me: Person, others: Person[]): DeedResult {
  const w = c.w;
  const world = me.might.total >= w.globe.population * 0.3;
  if (!world && me.occupation !== 'ruler' && me.power < 65 && me.might.total < 1000) {
    return { reactions: others.slice(0, 1).map((p) => react(p, 'rule', 0.8, 0.4)), info: ['Niemand hält sich daran.'] };
  }
  const info: string[] = [];
  for (const p of others.slice(0, 3)) affect(c, p, me, { fear: world ? 25 : 8, affection: -4, grievance: p.values.freedom > 55 ? 8 : 2 });
  shift(me, 'entitlement', 5);
  if (world && w.globe.rulerId !== me.id) {
    w.globe.rulerId = me.id;
    me.basePower = me.power = 100;
    me.occupation = 'ruler';
    info.push('Niemand kann sich dir widersetzen: Du herrschst nun über die Welt.');
    event(c, me, [], 'society', `${me.firstName} übernimmt die Weltherrschaft`, `Keine Macht der Erde kann sich ${me.firstName} noch entgegenstellen.`, 100, 30);
  } else if (cooldown(w, me, 'play.rule', 4)) event(c, me, [], 'power', `${me.firstName} erlässt einen Befehl`, `${me.firstName} bestimmt, und die anderen haben sich zu fügen.`, 45, 0);
  return { reactions: others.slice(0, 2).map((p) => react(p, 'rule', 0.6, 0.6)), info };
}

export function romanceForbidden(c: Ctx, a: Person, b: Person): boolean {
  const x = years(c.w, a);
  const y = years(c.w, b);
  return Math.min(x, y) < 14 || x < 18 !== y < 18 || isKin(rel(c.w, a.id, b.id));
}
export const NO_ROMANCE = 'So etwas wird zwischen diesen beiden nicht dargestellt.';

function money(c: Ctx, me: Person, t: Person | null, text: string): DeedResult {
  if (!t) return { reactions: [], info: [] };
  const m = /(\d[\d.]*)/.exec(text);
  const sum = m ? Number(m[1]!.replace(/\./g, '')) : 50;
  if (!Number.isFinite(sum) || sum > me.money) return { reactions: [react(t, 'gesture', 0, 0.5)], info: ['So viel Geld hast du nicht.'] };
  me.money -= sum;
  t.money += sum;
  const size = clamp(Math.log10(sum + 1) * 3 - 2, 1, 14) * damp(c.w, me, `money.${t.id}`);
  affect(c, t, me, { affection: size * 0.7, trust: size * 0.4, debt: size * 2 });
  if (sum >= 1000) event(c, me, [t], 'friendship', `${me.firstName} gibt ${t.firstName} Geld`, `${t.firstName} bekommt von ${me.firstName} ${sum.toLocaleString('de-DE')} Euro.`, 35, 30);
  return { reactions: [react(t, 'help', 0.9, 0.3)], info: [] };
}

/** Fremde Machtquelle sabotieren: Köpfchen und Glück gegen Wachsamkeit. Wird man erwischt, hat das Folgen. */
function sabotage(c: Ctx, me: Person, t: Person | null, others: Person[]): DeedResult {
  const owner = [t, ...others].find((p): p is Person => !!p && p.powers.length > 0);
  const src = owner?.powers.reduce((a, b) => (b.might > a.might ? b : a));
  if (!owner || !src) return { reactions: [], info: ['Hier gibt es nichts, was du lahmlegen könntest.'] };
  const e = rel(c.w, owner.id, me.id);
  const skill = me.traits.intelligence * 0.45 + me.skills.practical * 0.3 + me.skills.streetwise * 0.15 + (e?.trust ?? 20) * 0.1;
  const guard = owner.traits.intelligence * 0.35 + src.reliability * 0.35 + (src.kind === 'supernatural' ? 30 : 8);
  const ok = c.rng.chance(clamp(0.35 + (skill - guard) / 90, 0.04, 0.85));
  const caught = c.rng.chance(ok ? 0.25 : 0.6);
  const info: string[] = [];
  if (ok) {
    src.reliability = clamp(src.reliability - c.rng.range(15, 35));
    if (src.might < UNLIMITED_MIGHT) src.might = Math.max(1, src.might * c.rng.range(0.5, 0.8));
    owner.might = computeMight(c.w, owner);
    info.push(`Ein Teil fällt aus: ${owner.firstName} hat nun eine Machtzahl von ${count(owner.might.total)}.`);
  } else info.push('Der Versuch misslingt.');
  if (!caught) { info.push('Niemand hat dich bemerkt.'); return { reactions: [], info }; }
  affect(c, owner, me, { trust: -30, affection: -20, grievance: 30 });
  memo(c, owner, me, `${me.firstName} wollte mir die Grundlage meiner Macht nehmen.`, -75, 75, 'betrayal');
  event(c, me, [owner], 'power', `${me.firstName} sabotiert ${owner.firstName}`, `${owner.firstName} ertappt ${me.firstName} ${ok ? 'erst, als der Schaden schon da ist' : 'auf frischer Tat'}.`, 62, ok ? 10 : -50);
  return { reactions: [react(owner, 'sabotage', 0.95, 0.9)], info };
}
/** Freie Vorhaben ohne eigene Regel: das Gelingen hängt von der passenden Stärke ab, das Ergebnis ist immer sichtbar. */
const ATTEMPT = /(?<!\p{L})(versuch\p{L}*|probier\p{L}*|überred\p{L}*|überzeug\p{L}*|versteck\p{L}*|schleich\p{L}*|find\p{L}*|such\p{L}*|belausch\p{L}*|täusch\p{L}*|knack\p{L}*|öffne\p{L}*|kletter\p{L}*|reparier\p{L}*|plan\p{L}*|organisier\p{L}*)(?!\p{L})/iu;
function attempt(c: Ctx, me: Person, t: Person | null, text: string): DeedResult {
  const social = /überred|überzeug|täusch|organisier/i.test(text);
  const body = /kletter|schleich|renn|heb|spring/i.test(text);
  const base = social ? (me.traits.charisma + me.skills.social) / 2 : body ? (me.state.fitness + me.traits.courage) / 2 : (me.traits.intelligence + me.skills.practical) / 2;
  const against = t ? (social ? (rel(c.w, t.id, me.id)?.trust ?? 35) - 45 : 40 - t.traits.intelligence) * 0.4 : 0;
  const p = clamp(0.5 + (base - 50) / 110 + against / 100, 0.08, 0.92);
  const r = c.rng.next();
  const grade = r < p * 0.75 ? 2 : r < p + 0.12 ? 1 : 0;
  shift(me, 'selfEsteem', grade === 2 ? 2 : grade === 0 ? -2 : 0);
  const info = grade === 2 ? c.rng.pick(['Es gelingt dir.', 'Es klappt wie geplant.']) : grade === 1 ? c.rng.pick(['Es gelingt nur zum Teil.', 'Ein Anfang ist gemacht, mehr nicht.']) : c.rng.pick(['Es misslingt.', 'Das geht schief.']);
  return { reactions: t ? [react(t, 'gesture', 0, 0.5)] : [], info: [info] };
}

export function doDeed(c: Ctx, key: DeedKey, text: string, me: Person, t: Person | null, others: Person[]): DeedResult {
  const near = t ? [t, ...others.filter((p) => p !== t)] : others;
  const one = (k: string, say = 0.6, act = 0.6): DeedResult => ({ reactions: near.slice(0, 1).map((p) => react(p, k, say, act)), info: [] });
  const run = ACTION[key];
  const order = t ? null : decree(c, me, text);
  if (order) return { reactions: near.slice(0, 1).map((p) => react(p, 'gesture', 0, 0.4)), info: order };
  switch (key) {
    case 'hit': case 'kill': return t ? violence(c, me, t, others, key === 'kill') : one('vice', 0.3, 0.8);
    case 'attack': return t ? ((me.powers?.length ?? 0) > 0 || me.might.total > 50 ? forces(c, me, t, others, true) : violence(c, me, t, others, false)) : forces(c, me, null, others, true);
    case 'forces': return forces(c, me, t, others, /angreif|töten|losschlag|schlag/i.test(text));
    case 'powers': return powers(c, me, t, others);
    case 'rule': return rule(c, me, near);
    case 'sabotage': return sabotage(c, me, t, near);
    case 'other': return ATTEMPT.test(text) ? attempt(c, me, t, text) : one('gesture', 0, 0.5);
    case 'money': case 'gift': return money(c, me, t, text);
    case 'kiss': case 'hug': {
      if (!t) return one('gesture', 0, 0.6);
      if (key === 'kiss' && romanceForbidden(c, me, t) && !isKin(rel(c.w, me.id, t.id))) return { reactions: [], info: [NO_ROMANCE] };
      const e = rel(c.w, t.id, me.id);
      const welcome = (e?.affection ?? 0) > (key === 'kiss' && !isKin(e) ? 35 : 0) && (e?.grievance ?? 0) < 40;
      const f = damp(c.w, me, `hug.${t.id}`);
      affect(c, t, me, welcome ? { affection: 5, trust: 2 } : { affection: -4, trust: -2 }, f);
      if (welcome) shift(t, 'loneliness', -8 * f);
      return { reactions: [react(t, welcome ? 'affection.warm' : e && e.fear > 40 ? 'affection.afraid' : (e?.affection ?? 0) < 0 ? 'affection.cold' : 'affection.neutral', 0.5, 0.9)], info: [] };
    }
    case 'gesture': {
      if (t) affect(c, t, me, { affection: 1 }, damp(c.w, me, `gesture.${t.id}`));
      return one('gesture', 0.1, 0.8);
    }
    case 'ignore': {
      if (t) affect(c, t, me, { affection: -4, trust: -2 }, damp(c.w, me, `ignore.${t.id}`));
      return one('leave', 0.4, 0.6);
    }
    case 'leave': shift(me, 'stress', -3); return one('leave', 0.5, 0.6);
    case 'approach': return one('reach', 0.9, 0.1);
    case 'cry': {
      shift(me, 'stress', -4);
      return one('cry', 0.8, 0);
    }
    default: {
      if (!run) return one('gesture', 0, 0.4);
      const ok = tryAction(c, run, me, t);
      const info: string[] = [];
      if (ok === null) {
        if (key === 'quit') {
          if (me.job) { life.loseJob(c, me, 'quit', undefined, true); info.push('Du hast gekündigt.'); } else return { reactions: [], info: ['Du hast gerade keine Stelle.'] };
        } else if (key === 'learn') {
          const gain = me.traits.intelligence / 100;
          me.skills.academic = clamp(me.skills.academic + gain * 0.8);
          if (me.education.track) me.education.grade = clamp(me.education.grade - gain * 0.08, 1, 6);
        } else if (key === 'work' && me.job) { me.job.performance = clamp(me.job.performance + 2); shift(me, 'stress', 3); }
        else if (key === 'train') shift(me, 'fitness', 3);
        else if (key === 'rest' || key === 'vacation') { shift(me, 'energy', 14); shift(me, 'stress', -8); }
        else if (key === 'help' && t) affect(c, t, me, { affection: 6, trust: 4, debt: 8 }, damp(c.w, me, `help.${t.id}`));
        else if (key === 'comfort' && t) { shift(t, 'mood', 6); affect(c, t, me, { affection: 4, trust: 2 }, damp(c.w, me, `comfort.${t.id}`)); }
        else if (key === 'apologize' && t) affect(c, t, me, { grievance: -10, affection: 3 }, damp(c.w, me, `apology.${t.id}`));
        else if (key === 'work' || key === 'apply') info.push('Dazu hast du gerade keine Gelegenheit.');
        else if (key !== 'create' && key !== 'help' && key !== 'comfort') info.push('Das geht gerade nicht.');
      } else if (ok === 'failure') info.push('Es gelingt nicht so, wie du wolltest.');
      if (key === 'quit') return { ...one('quit', 0.9, 0.3), info };
      if (key === 'work' || key === 'learn' || key === 'train' || key === 'apply') return { ...one('work', 0.35, 0.15), info };
      if (key === 'drink' || key === 'gamble') return { ...one('vice', 0.6, 0.5), info };
      if (key === 'steal') return { ...one('crime', 0.7, 0.4), info };
      if (key === 'help' || key === 'comfort' || key === 'protect') return { ...one('help', 0.8, 0.4), info };
      if (key === 'apologize') return { ...one('apology', 0.9, 0.3), info };
      if (key === 'threaten' || key === 'control') return { ...one('threat', 0.8, 0.6), info };
      if (key === 'breakup') return { ...one('insult.warm', 0.9, 0.6), info };
      return { ...one('gesture', 0, 0.35), info };
    }
  }
}
