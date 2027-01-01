/** Entscheidung: Jede Person bewertet alle verfügbaren Handlungen aller Module und wählt probabilistisch (Softmax). */
import type { ActionCtx, ActionDef } from '../actions';
import { clamp, type Ctx, dev, isKin } from '../core';
import * as life from '../life/index';
import * as social from '../social/index';
import { NEEDS, VALUES, type Decision, type GoalKind, type Need, type Person, type Reason, type Relation } from '../types';
import { COPING_ACTIONS } from './acts-coping';
import { POWER_ACTIONS } from './acts-power';
import { WEAK_ACTIONS } from './acts-weak';
import { advanceGoals, kindOf } from './goals';
import { GRABBING, hunger, LETTING_GO } from './hunger';
import { isAbove, isBelow, viewOf, type View } from './view';

export const MIND_ACTIONS: ActionDef[] = [...POWER_ACTIONS, ...WEAK_ACTIONS, ...COPING_ACTIONS];

const TARGETS = 7; // so viele Beziehungen werden als Ziel geprüft
const POOL = 14; // so viele beste Optionen kommen in die Auswahl
const PER_ACTION = 2; // höchstens so viele Ziele je Handlung, damit viele Bekannte nichts verzerren
const MAX_DECISIONS = 40;
const CAP_NEEDS = 24;
const CAP_VALUES = 14;
const CAP_GOALS = 18;
const CAP_REASONS = 34;
const MORAL_WEIGHT = 40;
const NORM_FRICTION = 9; // Gepflogenheiten bremsen auch Skrupellose
const HARM_MEMORY = 8; // so viele letzte Entscheidungen zählen für die Sättigung
const HARM_SATIETY = 5.5; // Abzug je Übergriff darunter: niemand schikaniert pausenlos
const VARIETY_MEMORY = 8; // so viele letzte Entscheidungen zählen für die Abwechslung
const REPEAT_PENALTY = 4.5; // je Wiederholung derselben Handlung
const REPEAT_STEEP = 1.5; // Dauerwiederholung wird rasch langweilig
const CATEGORY_PENALTY = 1.8; // je Handlung derselben Art
const ROMANCE_PULL = 0.7; // Anziehung zieht zu Liebesdingen
/** Bei Menschen ohne viel Macht wird die Allerweltsunternehmung etwas gebremst, damit sie den Alltag nicht beherrscht. */
const ACTIVITY_BRAKE = 6;
const CHILD_CATEGORIES = new Set(['care', 'bond', 'leisure', 'learn', 'coping', 'health', 'conflict']);
const NOT_FOR_CHILDREN = new Set(['social.askAdvice', 'social.gift', 'social.lendMoney', 'social.mentor', 'social.defend', 'mind.reflect', 'life.healthy', 'life.volunteer', 'life.save', 'life.moveHouse']);
const MODERN_ONLY = new Set(['life.vacation', 'life.invest', 'life.rehab', 'life.therapy', 'life.tutoring', 'life.continueEducation', 'life.secondChance', 'life.truant', 'life.study', 'life.retireEarly', 'life.politics', 'life.askRaise', 'life.apply', 'life.sideJob', 'life.volunteer', 'life.sport', 'social.askDate']);

let registry: ActionDef[] | null = null;
const harmful = new Set<string>();
const categoryOf = new Map<string, ActionDef['category']>();
let sources: readonly ActionDef[][] = [];
/** Alle Handlungen; erst beim ersten Gebrauch gesammelt (Module importieren sich gegenseitig). */
export function allActions(): ActionDef[] {
  const now = [MIND_ACTIONS, life.ACTIONS, social.ACTIONS];
  if (!registry || now.some((a, i) => a !== sources[i]) || registry.length !== now[0]!.length + now[1]!.length + now[2]!.length) {
    sources = now;
    registry = now.flat();
    for (const a of registry) { categoryOf.set(a.key, a.category); if ((a.harm ?? 0) >= 0.4) harmful.add(a.key); }
  }
  return registry;
}

const NEED_WHY: Record<Need, string> = {
  security: 'Sehnt sich nach Sicherheit', belonging: 'Will dazugehören', esteem: 'Braucht Anerkennung', autonomy: 'Will selbst bestimmen',
  competence: 'Will etwas können', pleasure: 'Sehnt sich nach Freude', meaning: 'Sucht etwas, das Sinn gibt',
};
const VALUE_WHY: Record<(typeof VALUES)[number], [string, string]> = {
  power: ['Strebt nach Einfluss', 'Macht reizt wenig'], achievement: ['Will etwas leisten', 'Leistung ist nicht so wichtig'],
  benevolence: ['Will anderen guttun', 'Denkt zuerst an sich'], fairness: ['Hat einen Sinn für Gerechtigkeit', 'Nimmt es mit Fairness nicht genau'],
  tradition: ['Hält an Gewohntem fest', 'Bricht gern mit Gewohntem'], freedom: ['Liebt die Freiheit', 'Braucht keine großen Freiheiten'],
  pleasure: ['Will das Leben genießen', 'Genuss zählt wenig'], safety: ['Geht lieber auf Nummer sicher', 'Scheut das Risiko nicht'],
};

/** Andere Module dürfen kleinere Skalen benutzen (z. B. 0..1 statt Punkte). */
const scaled = (o: Partial<Record<string, number>>, unit: number) => {
  let max = 0;
  for (const k in o) max = Math.max(max, Math.abs(o[k]!));
  return max > unit ? unit / max : 1;
};
const soft = (x: number, cap: number) => cap * Math.tanh(x / cap);

/** Einmal je Handlung vorberechnet: normierte Wirkungen, damit die Bewertung billig bleibt. */
interface Spec { needs: [Need, number][]; values: [(typeof VALUES)[number], number][]; goals: Partial<Record<string, number>> | null }
const specs = new WeakMap<ActionDef, Spec>();
function specOf(def: ActionDef): Spec {
  let s = specs.get(def);
  if (s) return s;
  const nf = def.needs ? (scaled(def.needs, 1) === 1 ? 20 : scaled(def.needs, 50)) : 1;
  const vf = def.values ? scaled(def.values, 1) : 1;
  const gf = def.goals ? scaled(def.goals, 1) : 1;
  s = {
    needs: NEEDS.filter((n) => def.needs?.[n]).map((n) => [n, clamp(def.needs![n]! * nf, -50, 50)]),
    values: VALUES.filter((k) => def.values?.[k]).map((k) => [k, def.values![k]! * vf]),
    goals: def.goals ? Object.fromEntries(Object.entries(def.goals).map(([k, x]) => [k, x! * gf])) : null,
  };
  specs.set(def, s);
  return s;
}

interface Option { def: ActionDef; c: ActionCtx; score: number }
type Add = (label: string, weight: number) => void;

/** Nutzen einer Handlung. Liefert die Summe; `add` sammelt nur bei der gewählten Option die Gründe ein. */
function weigh(def: ActionDef, c: ActionCtx, v: View, add: Add | null): number {
  const p = c.me;
  const t = p.traits;
  const spec = specOf(def);
  let score = 0;
  let odds = def.odds ? clamp(def.odds(c), 0, 1) : 0.8;
  // Wer wenig durchschaut und impulsiv ist, überschätzt die eigenen Chancen
  odds = clamp(odds + Math.max(0, 55 - t.intelligence) * t.impulsivity * 0.00006, 0, 1);
  const chance = 0.35 + 0.65 * odds;

  if (spec.needs.length) {
    let raw = 0;
    let pos = 0;
    for (const [n, e] of spec.needs) {
      const lack = (100 - p.needs[n]) / 100;
      const x = e * (0.08 + lack * lack * 1.5);
      raw += x;
      if (x > 0) pos += x;
    }
    const total = soft(raw, CAP_NEEDS) * (raw > 0 ? chance : 1);
    score += total;
    if (add) {
      if (raw > 0) for (const [n, e] of spec.needs) { if (e > 0) add(NEED_WHY[n], (e * (0.08 + ((100 - p.needs[n]) / 100) ** 2 * 1.5) / pos) * total); }
      else add('Hat auch seinen Preis', total);
    }
  }
  for (const [k, e] of spec.values) {
    const x = e * dev(p.values[k]) * CAP_VALUES * 0.8;
    score += x;
    if (add) add(VALUE_WHY[k][x > 0 === e > 0 ? 0 : 1], x);
  }
  if (spec.goals) {
    const foresight = 0.55 + t.intelligence / 150 + t.conscientiousness / 400;
    for (const g of p.goals) {
      if (g.status !== 'active') continue;
      const k = spec.goals[kindOf(g) as GoalKind];
      if (!k) continue;
      const aim = g.targetId && c.other && g.targetId !== c.other.id ? 0.25 : 1;
      const x = soft(k * (g.priority / 100) * CAP_GOALS * foresight * aim, CAP_GOALS) * chance;
      score += x;
      if (add) add(`Ziel: ${g.label}`, x);
    }
  }
  if (def.reasons) {
    const list = def.reasons(c);
    let sum = 0;
    for (const r of list) sum += clamp(r.weight, -30, 30);
    const total = soft(sum, CAP_REASONS);
    score += total;
    if (add) { const k = sum ? total / sum : 1; for (const r of list) add(r.label, clamp(r.weight, -30, 30) * k); }
  }
  const part = (label: string, x: number) => { score += x; if (add) add(label, x); };
  if (def.key === 'social.activity' && p.power < 45) score -= ACTIVITY_BRAKE;
  const habit = p.habits[def.key] ?? 0;
  if (habit > 5) part('Ist zur Gewohnheit geworden', habit * 0.1);
  if (def.category === 'romance' && c.rel && c.rel.attraction > 25) part('Das Herz klopft', (c.rel.attraction - 20) * ROMANCE_PULL);
  const effort = clamp(def.effort ?? 0.2, 0, 1);
  part(p.state.energy < 45 ? 'Dafür fehlt die Kraft' : 'Kostet Mühe', -effort * (4 + (100 - p.state.energy) * 0.18 - dev(t.conscientiousness) * 5));

  const harm = clamp(def.harm ?? 0, -1, 1);
  const risk = clamp(def.risk ?? 0, 0, 1);
  if (risk) {
    let k = 1.45 - t.courage / 125 - t.impulsivity / 220 + Math.max(0, p.values.safety - 50) / 200;
    if (harm > 0) k *= (0.45 + v.oversight / 100) * (1 - p.power / 250);
    part('Scheut das Risiko', -risk * clamp(k, 0.1, 1.8) * (10 + (1 - odds) * 14));
  }
  if (harm > 0) {
    const grudge = c.rel ? c.rel.grievance / 320 + Math.max(0, -c.rel.affection) / 500 : 0;
    const loose = p.state.entitlement / 210 + Math.max(0, p.power - 55) / 250 + grudge + Math.max(0, p.state.stress - 60) / 300 + p.state.addiction / 400;
    const inhibition = clamp(v.conscience * 2.1 - 0.35 - loose + (v.oversight - 55) / 100 + (c.rel ? Math.max(0, c.rel.affection) / 250 : 0), 0.04, 1.6);
    part(v.conscience > 0.45 ? 'Hat dabei Skrupel' : 'Ein leiser Rest von Skrupel', -harm * MORAL_WEIGHT * inhibition);
    if (inhibition < 0.3) part('Kennt kaum Skrupel', harm * 5);
    // Auch Machtgierige halten sich zurück, wenn genau hingesehen wird
    if (v.oversight > 60) part('Man schaut genau hin', -harm * (v.oversight - 60) * 0.4);
    if (harm >= 0.4) {
      let recent = 0;
      for (let i = Math.max(0, p.decisions.length - HARM_MEMORY); i < p.decisions.length; i++) if (harmful.has(p.decisions[i]!.action)) recent++;
      part('Will den Bogen nicht überspannen', -NORM_FRICTION * harm - recent * HARM_SATIETY);
    }
  } else if (harm < 0) part('Fühlt mit anderen', -harm * Math.max(0, t.empathy - 45) * 0.14);

  const greed = hunger(p);
  if (greed && GRABBING.has(def.key)) part('Will so viel Macht, wie nur geht', greed * 32);
  if (greed && LETTING_GO.has(def.key)) part('Gibt keine Macht her', -greed * 60);

  // Abwechslung: gerade Getanes reizt weniger, Gewohnheiten nutzen sich langsamer ab
  let same = 0;
  let kin = 0;
  for (let i = Math.max(0, p.decisions.length - VARIETY_MEMORY); i < p.decisions.length; i++) {
    const a = p.decisions[i]!.action;
    if (a === def.key) same++;
    else if (categoryOf.get(a) === def.category) kin++;
  }
  score -= (same * REPEAT_PENALTY + same * same * REPEAT_STEEP + kin * CATEGORY_PENALTY) * (1 - habit / 160) * (GRABBING.has(def.key) ? 1 - greed * 0.85 : 1);
  return score;
}

/** Die wenigen Menschen, die gerade zählen. */
function targetsOf(c: Ctx, p: Person, v: View): Relation[] {
  const goalIds = new Set(p.goals.filter((g) => g.status === 'active' && g.targetId).map((g) => g.targetId!));
  const scored: [Relation, number][] = [];
  for (let i = 0; i < v.rels.length; i++) {
    const r = v.rels[i]!;
    const o = c.w.people[r.b]!;
    if (!o.alive) continue;
    let s = Math.abs(r.affection) * 0.5 + r.grievance * 0.6 + r.fear * 0.6 + r.familiarity * 0.3 + r.attraction * 0.3 + Math.max(0, 20 - (c.w.week - r.lastContact));
    if (r.b === p.partnerId) s += 60;
    if (isKin(r)) s += 20;
    if (isAbove(c.w, p, o, r) || isBelow(c.w, p, o, r)) s += 22;
    if (r.b === v.foe?.id) s += 100;
    if (goalIds.has(r.b)) s += 80;
    scored.push([r, s + c.rng.next() * 30]);
  }
  scored.sort((a, b) => b[1] - a[1]);
  const out = scored.slice(0, TARGETS - 1).map((x) => x[0]);
  let crush: Relation | null = null;
  for (const [r] of scored) if (r.attraction > 30 && r.attraction > (crush?.attraction ?? 0)) crush = r;
  if (crush && !out.includes(crush)) out[out.length - 1] = crush;
  if (scored.length >= TARGETS) out.push(c.rng.pick(scored.slice(TARGETS - 1))[0]);
  return out;
}

// Schlüssel einmal bauen und merken: Sonst setzt jede Bewertung jede Woche tausende Texte neu zusammen.
const cdKeys = new WeakMap<ActionDef, Map<string, string>>();
function cdKey(def: ActionDef, other: Person | null): string {
  let byId = cdKeys.get(def);
  if (!byId) cdKeys.set(def, (byId = new Map()));
  const id = other?.id ?? '';
  let key = byId.get(id);
  if (key === undefined) byId.set(id, (key = `mind.cd.${def.key}${id ? `.${id}` : ''}`));
  return key;
}

function options(c: Ctx, p: Person, v: View): Option[] {
  const targets = targetsOf(c, p, v);
  const out: Option[] = [];
  for (const def of allActions()) {
    if (v.age < (def.minAge ?? 6)) continue;
    if (v.age < 12 && (!CHILD_CATEGORIES.has(def.category) || NOT_FOR_CHILDREN.has(def.key))) continue;
    if (c.w.era === 'premodern' && MODERN_ONLY.has(def.key)) continue;
    if (p.flags['mind.deposed'] !== undefined && def.category === 'work') continue;
    if (p.flags['mind.might'] !== undefined && (def.category === 'work' || def.category === 'learn')) continue;
    const n = def.target === 'person' ? targets.length : 1;
    const start = out.length;
    for (let i = 0; i < n; i++) {
      const r = def.target === 'person' ? targets[i]! : null;
      const other = r ? c.w.people[r.b]! : null;
      if (def.cooldown) {
        const used = p.flags[cdKey(def, other)];
        if (used !== undefined && c.w.week - used < def.cooldown * (GRABBING.has(def.key) ? 1 - hunger(p) * 0.6 : 1)) continue;
      }
      const ctx: ActionCtx = { w: c.w, rng: c.rng, me: p, other, rel: r, back: r ? (c.w.relations[`${r.b}>${p.id}`] ?? null) : null };
      if (!def.available(ctx)) continue;
      out.push({ def, c: ctx, score: weigh(def, ctx, v, null) });
    }
    if (out.length - start > PER_ACTION) {
      const best = out.splice(start).sort((a, b) => b.score - a.score);
      out.push(...best.slice(0, PER_ACTION));
    }
  }
  return out;
}

/** Wie viele Dinge nimmt sich jemand diese Woche vor? */
function actionCount(c: Ctx, p: Person, v: View): number {
  if (v.age < 6) return 0;
  if (v.age < 12 || p.prisonUntil !== null) return 1;
  let n = 1;
  if (c.rng.chance(clamp((p.state.energy - 30) / 75, 0, 0.9))) n++;
  if (c.rng.chance(clamp((p.traits.extraversion + p.traits.ambition - 85) / 160 + (v.age > 75 ? -0.3 : 0), 0, 0.6))) n++;
  return n;
}

function topReasons(parts: Reason[]): Reason[] {
  const sum = new Map<string, number>();
  for (const r of parts) sum.set(r.label, (sum.get(r.label) ?? 0) + r.weight);
  const all = [...sum].map(([label, weight]) => ({ label, weight: Math.round(weight) })).filter((r) => r.weight !== 0);
  all.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
  if (!all.length) return [{ label: 'Es bietet sich gerade an', weight: 1 }];
  const top = all.slice(0, 5);
  // Mindestens ein Grund dafür gehört in die Begründung
  const pro = all.find((r) => r.weight > 0);
  if (pro && !top.some((r) => r.weight > 0)) top[top.length - 1] = pro;
  return top.sort((a, b) => Number(b.weight > 0) - Number(a.weight > 0) || Math.abs(b.weight) - Math.abs(a.weight));
}

/** Eine Auswahlrunde aus den einmal je Woche bewerteten Optionen. */
function choose(c: Ctx, p: Person, v: View, all: Option[]): Option | null {
  // Intelligenz bestimmt, wie treffsicher der Nutzen eingeschätzt wird
  const noise = 1 + (100 - p.traits.intelligence) * 0.065;
  const felt: [Option, number][] = [];
  for (const o of all) {
    const s = o.score + c.rng.normal(0, noise);
    if (felt.length < POOL) felt.push([o, s]);
    else if (s > felt[POOL - 1]![1]) felt[POOL - 1] = [o, s];
    else continue;
    for (let i = felt.length - 1; i > 0 && felt[i]![1] > felt[i - 1]![1]; i--) [felt[i - 1], felt[i]] = [felt[i]!, felt[i - 1]!];
  }
  const temp = 3.5 + p.traits.impulsivity / 16;
  const max = felt[0]![1];
  const weights = felt.map(([, s]) => Math.exp((s - max) / temp));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = c.rng.next() * total;
  let idx = 0;
  while (idx < felt.length - 1 && (r -= weights[idx]!) > 0) idx++;
  const pick = felt[idx]![0];
  const { def, c: ctx } = pick;
  // Seit der Bewertung kann sich die Lage geändert haben
  if ((ctx.other && !ctx.other.alive) || !def.available(ctx)) return pick;
  const parts: Reason[] = [];
  weigh(def, ctx, v, (label, weight) => { if (weight) parts.push({ label, weight }); });
  const why = topReasons(parts);
  const alternatives: Decision['alternatives'] = [];
  for (let i = 0; i < felt.length && alternatives.length < 3; i++) {
    if (i === idx) continue;
    alternatives.push({ label: felt[i]![0].def.label(felt[i]![0].c), p: Math.round((weights[i]! / total) * 100) / 100 });
  }
  const result = def.run(ctx, why);
  apply(c, p, def, ctx, result.outcome);
  p.decisions.push({ week: c.w.week, action: def.key, label: result.label, targetId: ctx.other?.id ?? null, reasons: why, alternatives, p: Math.round((weights[idx]! / total) * 100) / 100, outcome: result.outcome });
  if (p.decisions.length > MAX_DECISIONS) p.decisions.splice(0, p.decisions.length - MAX_DECISIONS);
  return pick;
}

/** Wirkung auf einen selbst: Bedürfnisse, Ziele, Gewohnheit, Abklingzeit, Kontakt. */
function apply(c: Ctx, p: Person, def: ActionDef, ctx: ActionCtx, outcome: 'success' | 'partial' | 'failure'): void {
  const k = outcome === 'success' ? 1 : outcome === 'partial' ? 0.5 : 0;
  // Erfüllung sättigt: Wer schon zufrieden ist, gewinnt kaum etwas hinzu
  for (const [n, e] of specOf(def).needs) p.needs[n] = clamp(p.needs[n] + e * (e > 0 ? 0.3 * k * Math.max(0, 90 - p.needs[n]) / 90 : 0.25), 4, 97);
  if (def.goals && k) advanceGoals(p, def.goals, 2.5 * k * (0.7 + p.traits.intelligence / 170), ctx.other?.id ?? null);
  const h = p.habits[def.key] ?? 0;
  p.habits[def.key] = h + (100 - h) * (def.category === 'coping' || def.category === 'leisure' || def.category === 'health' ? 0.05 : 0.025);
  if (def.cooldown) p.flags[cdKey(def, ctx.other)] = c.w.week;
  if (ctx.rel) ctx.rel.lastContact = c.w.week;
}

export function decide(c: Ctx, p: Person): void {
  if (!p.alive) return;
  const v = viewOf(c.w, p);
  const n = actionCount(c, p, v);
  if (!n) return;
  let all = options(c, p, v);
  for (let i = 0; i < n && p.alive && all.length; i++) {
    const done = choose(c, p, v, all);
    all = all.filter((o) => o.def.key !== done!.def.key);
  }
}
