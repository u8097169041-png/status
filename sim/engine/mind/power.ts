/** Macht: Ableitung aus Amt, Geld, Ansehen und Gefolgschaft – und was sie mit dem Charakter macht. */
import { clamp, pron, remember, shift } from '../core';
import type { Org, OrgKind, Person, PowerSourceKind, World } from '../types';
import { look, type View } from './view';

/** Macht durch Leitung einer Organisation (bei mittlerer Größe und Kontrolle). */
const OFFICE: Record<OrgKind, number> = { realm: 82, government: 78, party: 62, gang: 58, university: 56, company: 54, school: 48, club: 30 };
const JOB_LEVEL = [6, 13, 21, 31, 43, 56];
/** Gewichte der zweit-, dritt-, … stärksten Machtquelle: Quellen addieren sich nicht einfach. */
const STACK = [1, 0.3, 0.18, 0.12, 0.08];
const INERTIA_UP = 0.1;
const INERTIA_DOWN = 0.18;
/** Ab diesem Abstand unter dem gewohnten Niveau gilt es als Sturz. */
const FALL_GAP = 16;
const ENT_UP = 0.014;
const ENT_DOWN = 0.012;

function officePower(w: World, p: Person, office: Org | null): number {
  let v = p.occupation === 'ruler' ? 80 : 0;
  if (p.job) v = Math.max(v, JOB_LEVEL[clamp(Math.round(p.job.level), 0, 5)]! + (p.job.field === 'politics' ? 8 : 0));
  if (office) {
    let members = 0;
    for (const id of w.order) if (w.people[id]!.alive && w.people[id]!.orgIds.includes(office.id)) members++;
    v = Math.max(v, OFFICE[office.kind] + (50 - office.oversight) * 0.22 + (office.prosperity - 50) * 0.1 + Math.min(8, members));
  }
  return clamp(v, 0, 97);
}
const wealthPower = (money: number) => (money <= 2000 ? 0 : clamp((Math.log10(money) - 3.3) * 12.5, 0, 82));

/** Machtzahl → soziale Macht: 100 Menschen ≈ 22, eine Million ≈ 66, ab rund einer Milliarde praktisch alles. */
const MIGHT_PER_DECADE = 11;
/** Nur Quellen, die nicht schon aus Amt, Geld oder Ansehen stammen – sonst schaukelt sich die Rechnung selbst hoch. */
const OWN_KINDS: readonly PowerSourceKind[] = ['body', 'weapon', 'followers', 'army', 'machines', 'supernatural'];
export function ownMight(p: Person): number {
  if (!p.might.parts.length) return p.might.total;
  let v = 0;
  for (const x of p.might.parts) if (OWN_KINDS.includes(x.kind)) v += x.value;
  return Math.max(1, v);
}
const mightPower = (p: Person) => clamp(Math.log10(Math.max(1, ownMight(p))) * MIGHT_PER_DECADE, 0, 99);

/** Zielwert der Macht, ohne Trägheit. */
export function derivePower(w: World, p: Person, view: View = look(w, p)): number {
  const src = [p.basePower, officePower(w, p, view.office), wealthPower(p.money), clamp((p.reputation - 50) * 0.7), view.follow * 0.45, mightPower(p)];
  src.sort((a, b) => b - a);
  let v = 0;
  for (let i = 0; i < src.length; i++) v += (1 - v / 100) * src[i]! * (STACK[i] ?? 0);
  if (p.money < -5000) v *= 0.94; // Schulden machen erpressbar
  if (p.reputation < 30) v *= 0.85 + p.reputation / 200;
  if (view.age < 18) v *= Math.max(0.08, Math.min(1, (view.age - 4) / 13) ** 1.4);
  else if (view.age > 76) v *= clamp(1 - (view.age - 76) * 0.012, 0.7, 1);
  let ill = 0;
  for (const k of p.conditions) ill = Math.max(ill, k.severity);
  if (ill > 45) v *= 1 - (ill - 45) / 220;
  if (p.state.health < 25) v *= 0.8;
  if (p.prisonUntil !== null) v *= 0.35;
  return clamp(v, 1, 99);
}

/** Gleichgewicht des Anspruchsdenkens: Macht verführt, Gewissen, Kontrolle und ehrliche Freunde bremsen. */
export function entitlementTarget(p: Person, v: View): number {
  const lure = Math.max(0, p.power - 30) * 1.15 + Math.max(0, Math.log10(Math.max(1, ownMight(p))) - 3) * 4;
  const softness = clamp(1.3 - 1.4 * v.conscience, 0.06, 1.1);
  const control = 1 - v.oversight * 0.0055;
  return clamp(6 + lure * softness * control + (50 - p.traits.honesty) * 0.32 + (p.values.power - 50) * 0.14 - v.candid * 14 - v.load * 0.05, 2, 96);
}

/** Wöchentliche Machtpsychologie. Gibt true zurück, wenn die Person gerade einen Machtverlust erlebt. */
export function powerTick(w: World, p: Person, v: View): boolean {
  const target = derivePower(w, p, v);
  p.power = clamp(p.power + (target - p.power) * (target > p.power ? INERTIA_UP : INERTIA_DOWN));
  if (p.prisonUntil !== null && p.basePower > 12) p.basePower -= p.basePower * 0.003;
  const s = p.state;
  const t = entitlementTarget(p, v);
  s.entitlement = clamp(s.entitlement + (t - s.entitlement) * (t > s.entitlement ? ENT_UP : ENT_DOWN));

  // Gewohntes Machtniveau: passt sich über rund ein Jahr an; fällt die Macht schneller, kränkt das.
  const used = p.flags['mind.usedPower'] ?? p.power;
  p.flags['mind.usedPower'] = used + (p.power - used) * (p.power > used ? 0.05 : 0.018);
  const last = p.flags['mind.powerFall'];
  if (used - p.power <= FALL_GAP || used < 40 || (last !== undefined && w.week - last < 60)) return false;
  p.flags['mind.powerFall'] = w.week;
  const hurt = 0.5 + s.entitlement / 100 + p.values.power / 200;
  shift(p, 'selfEsteem', -12 * hurt);
  shift(p, 'mood', -14 * hurt);
  shift(p, 'stress', 13 * hurt);
  shift(p, 'resentment', 15 * hurt * (1.3 - v.conscience));
  s.entitlement = clamp(s.entitlement * 0.78);
  remember(w, p, { text: `${p.firstName} verliert an Einfluss und merkt, wie schnell ${pron(p).dat} andere nicht mehr zuhören.`, valence: -65, intensity: clamp(45 + 25 * hurt), about: [], tag: 'loss' });
  return true;
}
