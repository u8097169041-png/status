/** Machtzahl: wie vielen Durchschnittsmenschen wäre jemand mit allem, was ihm gehorcht, gewachsen. */
import { age, clamp, rel, sigmoid } from '../core';
import { UNLIMITED_MIGHT, type Might, type OrgKind, type Person, type PowerSourceKind, type World } from '../types';
import { folkFollowers } from '../folk/groups';
import { claimsWorld } from './rulers';

const MIN_MIGHT = 0.05;
const FITNESS_SPREAD = 0.9; // Fitness 100 ≈ e^0,9 = 2,5-mal so wehrhaft wie Durchschnitt
const COURAGE_SPREAD = 0.15;
const FOLLOWER_WEIGHT = 0.9; // eine völlig treue Person zählt fast wie man selbst
/** Amt nach Berufsfeld und Stufe 0..5 */
const OFFICE_BY_FIELD: Record<string, number[]> = {
  politics: [0, 2, 15, 200, 3000, 2e5],
  security: [1, 2, 4, 30, 300, 5000],
  military: [2, 4, 12, 150, 3000, 5e4],
  crime: [0, 2, 6, 20, 60, 400],
  rule: [10, 50, 200, 1000, 2e4, 5e6],
  business: [0, 0, 1, 5, 40, 500],
};
const OFFICE_DEFAULT = [0, 0, 0, 2, 10, 80];
/** Leitung einer Organisation bei mittlerer Kontrolle */
const LEAD: Record<OrgKind, number> = { realm: 8e6, government: 5e4, party: 3000, gang: 80, university: 600, company: 200, school: 100, club: 12 };
const NATION_TITLE = /(bundeskanzler|staatschef|regierungschef|premierminister|staatspräsident|^präsident(in)?$|präsident(in)? (der|des|von)|diktator)/i;
const NATION_MIGHT = 4e7;
const SUPERPOWER = /(usa|vereinigten staaten|china|russland|indien|großmacht|supermacht)/i;
const SUPERPOWER_MIGHT = 4e8;
const WORLD_SHARE = 0.9; // Weltherrschaft: fast alle gehorchen
const HIRE_COST = 5e4; // € für eine Helferin oder einen Helfer
const HIRE_DAMPING = 0.75;
const INFLUENCE_FROM = 40; // basePower darüber wirkt exponentiell
const INFLUENCE_STEP = 15; // je so viele Punkte das Zehnfache
const PRISON_REACH = 0.1; // Geld und Gefolge aus der Zelle
const PRISON_OFFICE = 0.02; // ein Amt gilt hinter Gittern kaum

/** Regierungs- oder Staatschefin eines ganzen Landes laut Berufsbezeichnung. */
export const leadsNation = (p: Person): boolean => !!p.job && p.job.level >= 4 && NATION_TITLE.test(p.job.title);

function bodyMight(w: World, p: Person): number {
  const a = age(w, p);
  const byAge = a < 18 ? 0.08 + 0.92 * clamp(a / 18, 0, 1) ** 1.6 : a > 55 ? Math.max(0.35, 1 - (a - 55) * 0.017) : 1;
  const fit = Math.exp(((p.state.fitness - 50) / 50) * FITNESS_SPREAD);
  const nerve = 1 + ((p.traits.courage - 50) / 50) * COURAGE_SPREAD;
  return byAge * fit * nerve * (0.4 + 0.6 * clamp(p.state.health / 60, 0, 1));
}
function followerMight(w: World, p: Person): number {
  let sum = 0;
  for (const id of w.order) {
    const o = w.people[id]!;
    if (id === p.id || !o.alive) continue;
    const r = rel(w, id, p.id);
    if (!r) continue;
    const love = r.affection > 25 ? ((r.affection - 25) / 75) * (r.trust / 100) : 0;
    const dread = r.fear > 40 ? ((r.fear - 40) / 60) * 0.7 : 0;
    const a = age(w, o);
    sum += Math.max(love, dread) * FOLLOWER_WEIGHT * (a < 14 ? 0.1 : a < 18 ? 0.5 : 1);
  }
  return sum;
}
function officeMight(w: World, p: Person): { value: number; label: string } {
  let value = 0;
  let label = '';
  const take = (v: number, l: string) => { if (v > value) { value = v; label = l; } };
  const j = p.job;
  if (j) {
    const level = clamp(Math.round(j.level), 0, 5);
    take((OFFICE_BY_FIELD[j.field] ?? OFFICE_DEFAULT)[level]!, `Amt: ${j.title}`);
    if (level >= 4 && NATION_TITLE.test(j.title)) take(SUPERPOWER.test(`${j.title} ${p.bio}`) ? SUPERPOWER_MIGHT : NATION_MIGHT, `Staatsgewalt: ${j.title}`);
  }
  for (const oid of p.orgIds) {
    const o = w.orgs[oid];
    if (!o || o.leaderId !== p.id) continue;
    const grip = 1.5 - o.oversight / 100; // ohne Kontrolle gehorchen mehr
    take(LEAD[o.kind] * grip * (0.6 + o.prosperity / 125), `Leitung: ${o.name}`);
  }
  if (claimsWorld(p) || w.globe.rulerId === p.id) take(w.globe.population * WORLD_SHARE, 'Herrschaft über die Welt');
  return { value, label };
}

export function computeMight(w: World, p: Person): Might {
  const parts: Might['parts'] = [];
  const push = (kind: PowerSourceKind, label: string, value: number) => { if (value >= MIN_MIGHT) parts.push({ kind, label, value }); };
  const jailed = p.prisonUntil !== null;
  const reach = jailed ? PRISON_REACH : 1;

  // Krankheit, Verletzung, Bewusstlosigkeit
  let severity = 0;
  let out = p.state.health <= 5;
  for (const k of p.conditions) { severity = Math.max(severity, k.severity); if (/coma|koma|unconscious|bewusstlos/i.test(`${k.key} ${k.label}`)) out = true; }
  const able = out ? 0.1 : (severity > 45 ? 1 - (severity - 45) / 110 : 1) * (p.state.health < 25 ? 0.7 : 1);
  const a = age(w, p);
  const grown = clamp((a - 8) / 10, 0.05, 1); // Kindern gehorcht man seltener

  push('body', 'Körper und Mut', bodyMight(w, p) * able);
  push('followers', 'Treue Gefolgschaft', followerMight(w, p) * reach * able);
  push('followers', 'Anhänger im Volk', folkFollowers(w, p.id) * reach * able);
  const office = officeMight(w, p);
  push('office', office.label, office.value * (jailed ? PRISON_OFFICE : 1) * able * grown);
  if (p.money > HIRE_COST / 5) push('wealth', 'Vermögen (kaufbare Mittel)', (p.money / HIRE_COST) ** HIRE_DAMPING * reach * able * grown);
  const fame = p.reputation > 55 ? ((p.reputation - 55) / 45) ** 2 * 10 ** (p.reputation / 50) * 0.5 : 0;
  const standing = p.basePower > INFLUENCE_FROM ? 10 ** ((p.basePower - INFLUENCE_FROM) / INFLUENCE_STEP) - 1 : 0;
  push('influence', 'Einfluss und Ansehen', (fame + standing) * reach * able * grown);

  let unlimited = false;
  for (const s of p.powers) {
    const rely = clamp(s.reliability) / 100;
    const lock = jailed ? (s.kind === 'supernatural' || s.kind === 'machines' ? 0.8 : PRISON_REACH) : 1;
    const dazed = out ? (s.kind === 'machines' || s.kind === 'army' ? 0.5 : 0.1) : able < 1 ? 0.5 + able / 2 : 1;
    const endless = s.might >= UNLIMITED_MIGHT * 0.99 && rely >= 0.5 && !out;
    unlimited ||= endless;
    push(s.kind, s.label, endless ? UNLIMITED_MIGHT : Math.max(0, s.might) * rely * lock * dazed);
  }
  parts.sort((x, y) => y.value - x.value);
  const sum = parts.reduce((s, x) => s + x.value, 0);
  const total = unlimited ? UNLIMITED_MIGHT : clamp(sum, MIN_MIGHT, UNLIMITED_MIGHT);
  return { total: total < 100 ? Math.round(total * 100) / 100 : Math.round(total), parts };
}

const de = (v: number, d = 0) => v.toLocaleString('de-DE', { maximumFractionDigits: d });
/** Nur die Zahl, kurz: "0,4", "450", "12.000", "30 Mio.", "8,2 Mrd." */
export function mightNumber(v: number): string {
  if (v >= UNLIMITED_MIGHT * 0.99) return '∞';
  if (v >= 1e12) return `${de(v / 1e12, 1)} Bio.`;
  if (v >= 1e9) return `${de(v / 1e9, 1)} Mrd.`;
  if (v >= 1e6) return `${de(v / 1e6, v < 1e7 ? 1 : 0)} Mio.`;
  if (v >= 1e4) return de(Math.round(v / 100) * 100);
  return de(v, v < 10 ? 1 : 0);
}
export function formatMight(v: number, w: World): string {
  if (v >= UNLIMITED_MIGHT * 0.99) return 'unbegrenzt';
  const pop = w.globe.population;
  if (v < 0.85) return `${mightNumber(v)} Menschen – weniger als ein Erwachsener`;
  if (v < 1.25) return 'etwa 1 Mensch';
  const n = `${v < 1e6 ? 'etwa ' : ''}${mightNumber(v)} Menschen`;
  if (v >= pop * 1.15) return `${n} – mehr als die ganze Menschheit`;
  if (v >= pop * 0.85) return `${n} – die ganze Menschheit`;
  if (v >= pop * 0.1) return `${n} – ein großer Teil der Menschheit`;
  const like = v >= 5e7 ? 'eine Großmacht' : v >= 2e6 ? 'ein ganzes Land' : v >= 5e4 ? 'eine Stadt' : v >= 400 ? 'ein Dorf' : v >= 20 ? 'eine Schulklasse' : '';
  return like ? `${n} – wie ${like}` : n;
}

const CLASH_SLOPE = 2.6; // Steilheit je Zehnerpotenz Übermacht
const WIT = 1.2; // Intelligenz- und Planungsvorsprung
const SURPRISE = 0.6; // Unterschätzte, die klug sind, überraschen
/** Chance 0..1, dass a sich gegen b durchsetzt, wenn beide ihre Mittel einsetzen. */
export function clash(w: World, a: Person, b: Person): number {
  const ma = computeMight(w, a).total;
  const mb = computeMight(w, b).total;
  const ua = ma >= UNLIMITED_MIGHT * 0.99;
  const ub = mb >= UNLIMITED_MIGHT * 0.99;
  if (ua !== ub) return ua ? 0.999 : 0.001;
  const wit = (p: Person) => (p.traits.intelligence * 0.75 + p.traits.conscientiousness * 0.25) / 50;
  const edge = wit(a) - wit(b);
  const gap = Math.log10(Math.max(MIN_MIGHT, ma)) - Math.log10(Math.max(MIN_MIGHT, mb));
  let x = CLASH_SLOPE * gap + WIT * edge;
  if (gap < 0 && edge > 0) x += SURPRISE * edge;
  else if (gap > 0 && edge < 0) x += SURPRISE * edge;
  return clamp(sigmoid(x), 0.001, 0.999);
}
