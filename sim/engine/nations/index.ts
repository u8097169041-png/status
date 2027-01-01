/**
 * Länderpolitik: Regierungen, Bündnisse, Kriege, Wahlen, Umstürze. Gerechnet alle vier Wochen.
 * Eigener Zufallsstrom, damit die Personen sich dadurch nicht anders entscheiden.
 */
import { addEvent, beyondLaw, clamp, hash, living, shift, WEEKS } from '../core';
import { areaPopulation, mean } from '../folk/groups';
import { populationLoss } from '../globe/index';
import type { Id, Politics, Nation, Person, War, World } from '../types';
import { LEADERS, NATIONS } from './data';
import { arcsTick } from './arcs';
import { groupApproval, groupTick, lawTick, makeGroups } from './society';
import { TODAY } from './today';

export * from './society';

export * from './news';
export const SPAN = 4;

/** Reiner Zufall aus Welt, Woche und Anlass; verändert den Zustand der Welt nicht. */
export function dice(w: World, salt: string): () => number {
  let s = hash(`${w.seed}:${w.week}:${salt}`);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pickOf = <T>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;

export const nationOf = (p: Politics, key: string) => p.nations.find((n) => n.key === key);
export const nationPopulation = (w: World, n: Nation) => (w.globe.regions.find((r) => r.key === n.regionKey)?.population ?? 0) * n.part;
const pair = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const baseline = (a: Nation, b: Nation) => (a.bloc === 'free' || b.bloc === 'free' ? 0 : a.bloc === b.bloc ? 45 : -35);
export const relationOf = (p: Politics, a: Nation, b: Nation) => p.relations[pair(a.key, b.key)] ?? baseline(a, b);
export function setRelation(p: Politics, a: Nation, b: Nation, value: number) { p.relations[pair(a.key, b.key)] = Math.round(clamp(value, -100, 100)); }
export const warsOf = (p: Politics, key: string) => p.wars.filter((x) => x.a === key || x.b === key);
export const newLeader = (r: () => number) => pickOf(r, LEADERS);

export function initNations(w: World): Politics {
  const r = dice(w, 'init');
  const people2025 = (region: string) => NATIONS.filter((n) => n[2] === region).reduce((s, n) => s + n[3], 0);
  const nations = NATIONS.map(([key, name, regionKey, mio, gov, bloc, military]): Nation => {
    const region = w.globe.regions.find((x) => x.key === regionKey)!;
    // Anteil an der Region heute; bleibt so auch in anderen Startjahren stimmig
    const part = Math.min((mio * 1e6) / Math.max(region.population, people2025(regionKey) * 1.05e6), 0.97);
    return { key, name, regionKey, part, gov, bloc, military, leader: newLeader(r), rulerId: null, approval: Math.round(40 + r() * 20), stability: Math.round(clamp(region.stability + (gov === 'democracy' ? 6 : -4) + r() * 10 - 5)), economy: Math.round(45 + r() * 12) };
  });
  const pol: Politics = (w.politics = { nations, relations: {}, wars: [], arcs: [] });
  // Neue, heutige Welt: wirkliche Ausgangslage statt erfundener Werte
  const today = w.week === 0 && w.startYear === 2027 && w.era === 'modern';
  for (const n of nations) {
    const t = TODAY.find((x) => x[0] === n.key)!;
    n.lean = today ? t[2] : Math.round(r() * 4 - 2);
    if (today) { n.office = t[1]; n.approval = t[4]; if (t[3] !== null) n.nextVote = t[3]; }
    n.groups = makeGroups(n, r);
    if (today) n.approval = Math.round(groupApproval(n));
  }
  if (today) {
    const at = (k: string) => nationOf(pol, k)!;
    for (const [a, b, v] of [['US', 'IR', -85], ['IL', 'IR', -90], ['US', 'CN', -55], ['IN', 'PK', -65], ['KP', 'KR', -75], ['RU', 'DE', -70], ['CN', 'JP', -50], ['US', 'IL', 60]] as const) setRelation(pol, at(a), at(b), v);
    pol.wars.push({ a: 'RU', b: 'UA', since: -254, intensity: 65, reason: 'der russische Angriff auf die Ukraine seit Februar 2022' });
    setRelation(pol, at('RU'), at('UA'), -95);
  }
  return pol;
}

/** Wer von den simulierten Menschen regiert welches Land? */
function syncRulers(w: World, p: Politics) {
  const world = w.globe.rulerId ? w.people[w.globe.rulerId] : null;
  for (const n of p.nations) {
    const land = w.folk?.areas.find((a) => a.rulerId && a.part > 0 && a.name.replace(/^(die|der|das) /i, '') === n.name);
    const ruler = land?.rulerId ? w.people[land.rulerId] : world;
    const id = ruler?.alive ? ruler.id : null;
    if (!id && n.rulerId) { n.leader = newLeader(dice(w, n.key)); n.approval = 50; }
    n.rulerId = id;
    const area = land ?? (id ? w.folk?.areas.find((a) => a.key === `region:${n.regionKey}`) : undefined);
    if (id && area && areaPopulation(w, area) > 0) n.approval = Math.round(mean(area, 'support'));
  }
}
/** Wirklichen Personen wird nichts Erfundenes zugeschrieben: Ereignisse sprechen dann von „die Regierung“. */
export const leaderName = (w: World, n: Nation): string => (n.rulerId ? (w.people[n.rulerId]?.name ?? n.leader) : n.office ? `die Regierung von ${n.name}` : n.leader);

export function endWar(w: World, p: Politics, war: War, text?: string) {
  const a = nationOf(p, war.a)!, b = nationOf(p, war.b)!;
  p.wars.splice(p.wars.indexOf(war), 1);
  setRelation(p, a, b, -40);
  addEvent(w, { kind: 'society', who: [], importance: 60, valence: 45, title: `Waffenruhe: ${a.name} und ${b.name}`, text: text ?? `Nach ${Math.max(1, Math.round((w.week - war.since) / 4))} Monaten schweigen die Waffen. Viele Städte liegen in Trümmern.` });
}
export function startWar(w: World, p: Politics, a: Nation, b: Nation, reason: string): boolean {
  if (a.key === b.key || p.wars.some((x) => pair(x.a, x.b) === pair(a.key, b.key)) || (a.rulerId && a.rulerId === b.rulerId)) return false;
  p.wars.push({ a: a.key, b: b.key, since: w.week, intensity: Math.round(30 + dice(w, a.key + b.key)() * 50), reason });
  setRelation(p, a, b, -90);
  addEvent(w, { kind: 'society', who: [a, b].flatMap((n) => (n.rulerId ? [n.rulerId] : [])), importance: 78, valence: -80, title: `Krieg: ${a.name} gegen ${b.name}`, text: `${leaderName(w, a)} lässt angreifen. Anlass: ${reason}.` });
  return true;
}

function warTick(w: World, p: Politics) {
  for (const war of [...p.wars]) {
    const r = dice(w, `war${war.a}${war.b}`);
    const both = [nationOf(p, war.a)!, nationOf(p, war.b)!];
    for (const n of both) {
      n.stability = clamp(n.stability - war.intensity / 60);
      n.economy = clamp(n.economy - war.intensity / 55);
      n.approval = clamp(n.approval - (w.week - war.since > 26 ? 1.2 : -0.6));
      populationLoss(w, nationPopulation(w, n) * war.intensity * 2e-7, n.regionKey);
    }
    war.intensity = clamp(war.intensity + r() * 14 - 7, 10, 100);
    const [a, b] = both as [Nation, Nation];
    if (w.week - war.since >= 12 && r() < 0.03 + (100 - Math.min(a.approval, b.approval)) / 2500) endWar(w, p, war);
    else if (w.week - war.since > 20 && r() < 0.04) {
      const win = a.military + r() * 40 > b.military + r() * 40 ? a : b;
      const lose = win === a ? b : a;
      win.approval = clamp(win.approval + 8);
      lose.approval = clamp(lose.approval - 12);
      addEvent(w, { kind: 'society', who: [], importance: 56, valence: -45, title: `Durchbruch für ${win.name}`, text: `Die Front von ${lose.name} bricht ein. Hunderttausende fliehen.` });
    }
  }
}

function diplomacyTick(w: World, p: Politics) {
  const r = dice(w, 'diplomacy');
  if (r() > 0.35 * w.settings.chance) return;
  const a = pickOf(r, p.nations);
  const others = p.nations.filter((n) => n !== a).sort((x, y) => relationOf(p, a, x) - relationOf(p, a, y));
  const tense = r() < 0.6;
  const b = tense ? pickOf(r, others.slice(0, 4)) : pickOf(r, others);
  const now = relationOf(p, a, b);
  if (tense && now < -55 && a.gov !== 'democracy' && a.military > 35 && p.wars.length < 4 && r() < 0.22) {
    startWar(w, p, a, b, pickOf(r, ['ein umstrittenes Grenzgebiet', 'ein Zwischenfall auf See', 'Streit um Wasser und Rohstoffe', 'der Schutz einer Minderheit', 'ein Anschlag, für den niemand die Verantwortung übernimmt']));
    return;
  }
  const delta = tense ? -(8 + r() * 20) : 10 + r() * 18;
  setRelation(p, a, b, now + delta);
  const hot = now + delta < -60;
  const what = tense
    ? pickOf(r, ['Truppen an der Grenze', 'Sanktionen und Gegensanktionen', 'ein Spionageskandal', 'ein schwerer Cyberangriff', 'ausgewiesene Botschafter'])
    : pickOf(r, ['ein Handelsabkommen', 'ein Beistandspakt', 'gemeinsame Manöver', 'ein historischer Staatsbesuch', 'Milliardenhilfen']);
  if (!tense && now + delta > 55 && a.bloc === 'free' && b.bloc !== 'free') a.bloc = b.bloc;
  a.economy = clamp(a.economy + (tense ? -2 : 2));
  addEvent(w, { kind: 'society', who: [], importance: hot ? 52 : 30, valence: tense ? -30 : 25, title: `${a.name} und ${b.name}: ${what}`, text: tense ? `${leaderName(w, a)} verschärft den Ton gegenüber ${b.name}.` : `${leaderName(w, a)} sucht die Nähe zu ${b.name}.` });
}

function homeTick(w: World, p: Politics, n: Nation) {
  const r = dice(w, n.key);
  const region = w.globe.regions.find((x) => x.key === n.regionKey)!;
  n.economy = clamp(n.economy + (50 - n.economy) * 0.03 + (r() - 0.5) * 4 * w.settings.chance);
  n.lean ??= Math.round(r() * 4 - 2);
  n.groups ??= makeGroups(n, r);
  groupTick(w, n, warsOf(p, n.key).length > 0, r);
  if (!n.rulerId) n.approval = clamp(groupApproval(n));
  n.stability = clamp(n.stability + (region.stability + (n.approval - 50) * 0.4 - n.stability) * 0.05);
  lawTick(w, p, n, r, n.rulerId ? (w.people[n.rulerId]?.name ?? n.leader) : n.office ? 'Die Regierung' : n.leader);
  if (n.rulerId) return;
  const term = n.nextVote !== undefined ? w.week >= n.nextVote : (w.week + hash(n.key)) % (4 * WEEKS) < SPAN;
  if (n.gov === 'democracy' && term && w.week > 26) {
    const stays = r() < 1 / (1 + Math.exp((48 - n.approval) / 6));
    const old = n.office ? 'Die bisherige Regierung' : n.leader;
    if (n.nextVote !== undefined) n.nextVote += 4 * WEEKS;
    if (!stays) {
      n.leader = newLeader(r);
      delete n.office;
      n.lean = clamp(n.lean! + (n.lean! > 0 ? -1 : n.lean! < 0 ? 1 : r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 2)), -2, 2);
      for (const g of n.groups!) g.satisfaction = clamp(g.satisfaction + 14);
      n.approval = clamp(groupApproval(n));
      if (r() < 0.15) n.bloc = pickOf(r, ['west', 'east', 'free'] as const);
    }
    addEvent(w, { kind: 'society', who: [], importance: stays ? 24 : 44, valence: 10, title: `Wahl in ${n.name}`, text: stays ? `${old} wird im Amt bestätigt.` : `${old} wird abgewählt. ${n.leader} bildet eine neue Regierung ${['weit links', 'links der Mitte', 'der Mitte', 'rechts der Mitte', 'weit rechts'][n.lean! + 2]}.` });
  } else if (n.approval < 34 && n.stability < 42 && r() < 0.06 * w.settings.chance) {
    const old = n.office ? 'Die bisherige Regierung' : n.leader;
    delete n.office;
    n.leader = newLeader(r);
    n.gov = n.gov === 'democracy' ? 'autocracy' : r() < 0.55 ? 'democracy' : 'autocracy';
    n.approval = 55;
    n.stability = clamp(n.stability - 12);
    addEvent(w, { kind: 'society', who: [], importance: 68, valence: -35, title: `Umsturz in ${n.name}`, text: `${old} wird gestürzt. ${n.leader} übernimmt die Macht${n.gov === 'democracy' ? ' und verspricht freie Wahlen' : ' und verhängt das Kriegsrecht'}.` });
    for (const x of warsOf(p, n.key)) endWar(w, p, x, `Die neue Führung in ${n.name} stellt den Kampf ein.`);
  }
}

/** Herrschende aus der Simulation spüren, was in ihrem Reich geschieht. */
function burden(w: World, p: Politics) {
  for (const h of living(w)) {
    const mine = p.nations.filter((n) => n.rulerId === h.id);
    if (!mine.length) continue;
    const fights = mine.some((n) => warsOf(p, n.key).length);
    if (fights) shift(h, 'stress', beyondLaw(h) ? 1 : 3);
  }
}

export function nationsTick(w: World): void {
  if (w.era === 'premodern') return; // heutige Staaten passen nicht in ein Königreich von früher
  if (!w.politics) initNations(w);
  if (w.week % SPAN !== 0) return;
  const p = w.politics!;
  syncRulers(w, p);
  for (const n of p.nations) homeTick(w, p, n);
  warTick(w, p);
  diplomacyTick(w, p);
  arcsTick(w, p);
  burden(w, p);
}
export type { Person, Id };
