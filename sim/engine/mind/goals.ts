/** Ziele: entstehen aus Mangel, Werten, Erinnerungen und Lebensphase, kommen voran, gelingen, scheitern oder werden losgelassen. */
import { addEvent, clamp, type Ctx, dev, isKin, newId, remember, shift } from '../core';
import type { EducationLevel, Goal, GoalKind, Id, Person, Reason, World } from '../types';
import { genitive } from './text';
import { officeOf, pressure, type View } from './view';

const MAX_ACTIVE = 4;
const KEEP_CLOSED = 10;
const REVIEW_EVERY = 4;
/** Ab diesem Drang (0..100) wird aus einem Wunsch ein Ziel. */
const THRESHOLD = 46;
/** So lange bleibt ein Ziel ohne Fortschritt lebendig, bevor es verblasst. */
const PATIENCE_WEEKS = 70;
const LEVELS: EducationLevel[] = ['none', 'primary', 'lower', 'middle', 'upper', 'vocational', 'bachelor', 'master', 'doctorate'];

/** Selbst formulierte Ziele des Nutzers auf bekannte Arten abbilden, damit sie wirken. */
const CUSTOM: [RegExp, GoalKind][] = [
  [/rache|rächen|heimzahl/i, 'revenge'], [/stürz|entmacht|putsch|umsturz/i, 'overthrow'], [/gerecht|anzeig|aufdeck|beweis/i, 'justice'],
  [/flieh|entkomm|weg von|befrei|ausbrech/i, 'escape'], [/frei|unabhäng|reise/i, 'freedom'], [/versöhn|vergeb|wieder gut/i, 'reconcile'],
  [/reich|geld|vermögen|million|schulden|haus/i, 'wealth'], [/macht|herrsch|anführ|präsident|könig|thron|kontroll/i, 'gainPower'],
  [/kind|famili|eltern/i, 'family'], [/lieb|partner|heirat|hochzeit/i, 'love'], [/freund/i, 'friendship'],
  [/abitur|studi|schule|note|lernen|ausbildung|doktor/i, 'education'], [/gesund|abnehm|sport|trocken|nüchtern|therap/i, 'health'],
  [/berühm|anerkenn|star|ruhm/i, 'recognition'], [/buch|musik|band|kunst|malen|schreib|film|album/i, 'creative'], [/beruf|karriere|job|chef|firma|beförder/i, 'career'],
];
const customKinds = new Map<string, GoalKind>();
/** wirksame Art eines Ziels */
export function kindOf(g: Goal): GoalKind {
  if (g.kind !== 'custom') return g.kind;
  let k = customKinds.get(g.label);
  if (!k) { k = CUSTOM.find(([re]) => re.test(g.label))?.[1] ?? 'custom'; customKinds.set(g.label, k); }
  return k;
}

interface Wish { kind: GoalKind; drive: number; label: string; targetId: Id | null }

function wishes(w: World, p: Person, v: View): Wish[] {
  const out: Wish[] = [];
  const { traits: t, values: val, needs: n, state: s } = p;
  const add = (kind: GoalKind, drive: number, label: string, targetId: Id | null = null) => { if (drive > THRESHOLD) out.push({ kind, drive: clamp(drive), label, targetId }); };
  const planner = dev(t.intelligence) * 8 + dev(t.conscientiousness) * 6;
  const helpless = p.flags['mind.helpless'] ?? 0;
  if (v.age < 6) return out;
  if (v.foe) {
    const o = w.people[v.foe.id]!;
    const g = genitive(o.firstName);
    const sc = v.foe.score;
    add('escape', sc * 1.15 + 10 + dev(val.freedom) * 10 - helpless * 0.35, `Sich aus ${g} Einfluss befreien`, o.id);
    const fightable = officeOf(w, o, p) ?? (o.occupation === 'ruler' || o.power > 60 ? officeOf(w, o) : null);
    if ((fightable || o.occupation === 'ruler') && v.age >= 15) add('overthrow', sc * 0.55 + s.resentment * 0.45 + dev(t.courage) * 16 + dev(val.fairness) * 9 + v.support * 0.2 - helpless * 0.45 - 8, `${o.firstName} die Macht entreißen`, o.id);
    add('justice', sc * 0.45 + val.fairness * 0.35 + dev(t.honesty) * 10 + dev(t.intelligence) * 8 - helpless * 0.3, `${g} Verhalten soll Folgen haben`, o.id);
  }
  for (const r of v.rels) {
    if (r.grievance > 55 && r.affection < 0 && v.age >= 11) add('revenge', r.grievance * 0.6 - r.affection * 0.25 - dev(t.agreeableness) * 20 - dev(t.honesty) * 12 + dev(t.impulsivity) * 6 - r.fear * 0.12, `Es ${w.people[r.b]!.firstName} heimzahlen`, r.b);
    if (r.grievance > 22 && r.affection > 12 && (isKin(r) || r.kind === 'friend' || r.kind === 'bestFriend' || r.kind === 'ex' || r.b === p.partnerId)) add('reconcile', 30 + r.affection * 0.3 + dev(t.agreeableness) * 14 + dev(val.benevolence) * 8 - r.fear * 0.3, `Sich mit ${w.people[r.b]!.firstName} aussöhnen`, r.b);
  }
  if (v.age >= 12 && p.prisonUntil === null) {
    add('gainPower', t.ambition * 0.45 + val.power * 0.45 + p.power * 0.08 - dev(t.agreeableness) * 6 - 8, v.age < 18 ? 'In der Gruppe das Sagen haben' : 'Mehr Einfluss gewinnen');
    if (p.power > 58) add('keepPower', p.power * 0.45 + val.power * 0.35 + s.entitlement * 0.15 - 8, v.office ? `Die Leitung behalten (${v.office.name})` : 'Die eigene Stellung sichern');
  }
  const adult = v.age >= 18;
  if (adult && v.age < 63 && p.occupation !== 'homemaker' && p.occupation !== 'ruler' && (!p.job || p.job.level < 5)) add('career', t.ambition * 0.5 + val.achievement * 0.4 + planner + (p.occupation === 'unemployed' ? 22 : 0) - 8, p.occupation === 'unemployed' ? 'Wieder Arbeit finden' : 'Beruflich weiterkommen');
  if (adult && v.age < 72) add('wealth', 24 + (p.money < 0 ? 28 : 0) + Math.max(0, 50 - n.security) * 0.6 + val.power * 0.16 + t.ambition * 0.16 - dev(val.benevolence) * 6, p.money < 0 ? 'Schuldenfrei werden' : 'Ein finanzielles Polster aufbauen');
  if (v.age < 30 && (p.education.track || (adult && p.education.level !== 'master' && p.education.level !== 'doctorate'))) add('education', t.intelligence * 0.3 + val.achievement * 0.34 + t.conscientiousness * 0.24 + (p.education.track ? 12 : -14) + (v.foe ? dev(t.intelligence) * 10 : 0), p.education.track ? 'Einen guten Abschluss schaffen' : 'Noch einmal einen Abschluss machen');
  if (v.age >= 15 && v.age < 70 && !p.partnerId && p.orientation !== 'ace') add('love', 28 + Math.max(0, 60 - n.belonging) * 0.5 + s.loneliness * 0.22 + (v.age > 22 && v.age < 40 ? 10 : 0), v.age < 18 ? 'Die erste Liebe finden' : 'Jemanden fürs Leben finden');
  if (v.age >= 24 && v.age < 42 && p.partnerId && p.childIds.length < 2) add('family', 34 + dev(val.tradition) * 16 + dev(val.benevolence) * 10 + (v.age > 28 ? 10 : 0) - p.childIds.length * 14, p.childIds.length ? 'Noch ein Kind bekommen' : 'Eine Familie gründen');
  add('friendship', 12 + s.loneliness * 0.55 + Math.max(0, 50 - n.belonging) * 0.5 + dev(t.extraversion) * 8, 'Echte Freunde finden');
  if (s.health < 58 || s.addiction > 35 || s.stress > 72) add('health', 36 + (60 - s.health) * 0.5 + s.addiction * 0.25 + dev(t.conscientiousness) * 14 + dev(t.intelligence) * 6, s.addiction > 35 ? 'Von der Sucht loskommen' : 'Wieder zu Kräften kommen');
  add('recognition', 18 + Math.max(0, 56 - n.esteem) * 0.8 + t.ambition * 0.22 + dev(t.extraversion) * 6, 'Endlich gesehen werden');
  add('creative', t.openness * 0.35 + p.skills.creative * 0.45 + Math.max(0, 50 - n.meaning) * 0.3 - 12, 'Etwas Eigenes erschaffen');
  if (v.age >= 15) add('freedom', val.freedom * 0.5 + Math.max(0, 52 - n.autonomy) * 0.8 - (p.partnerId ? 6 : 0) - 2, v.age < 19 ? 'Auf eigenen Beinen stehen' : 'Selbstbestimmter leben');
  return out;
}

const friends = (v: View) => v.rels.reduce((a, r) => a + (r.affection > 38 && r.trust > 52 && !isKin(r) ? 1 : 0), 0);
/** Ausgangswert, an dem messbarer Fortschritt gemessen wird. */
function baseline(p: Person, kind: GoalKind, v: View): number {
  switch (kind) {
    case 'gainPower': case 'keepPower': return p.power;
    case 'career': return p.job ? p.job.level : -1;
    case 'wealth': return p.money;
    case 'education': return LEVELS.indexOf(p.education.level);
    case 'family': return p.childIds.length;
    case 'friendship': return friends(v);
    case 'health': return Math.min(p.state.health - p.state.addiction * 0.5, 60);
    case 'recognition': return p.reputation;
    default: return 0;
  }
}
/** Messbarer Stand 0..100 oder null, wenn nur eigenes Handeln zählt. */
function measure(w: World, p: Person, g: Goal, v: View): number | null {
  const b = p.flags[`mind.goal.${g.id}`] ?? baseline(p, kindOf(g), v);
  const r = g.targetId ? w.relations[`${p.id}>${g.targetId}`] : undefined;
  const target = g.targetId ? w.people[g.targetId] : undefined;
  switch (kindOf(g)) {
    case 'gainPower': return ((p.power - b) / 15) * 100;
    case 'keepPower': return ((w.week - g.sinceWeek) / (52 * 6)) * 100;
    case 'career': return p.job && p.job.level > b ? 100 : p.job ? clamp(p.job.performance * 0.7, 0, 80) : 0;
    case 'wealth': return b < 0 ? (p.money >= 0 ? 100 : (1 - p.money / b) * 100) : ((p.money - b) / Math.max(15000, b)) * 100;
    case 'education': return LEVELS.indexOf(p.education.level) > b ? 100 : null;
    case 'love': return p.partnerId ? 100 : null;
    case 'family': return p.childIds.length > b ? 100 : p.pregnancy ? 80 : null;
    case 'friendship': return friends(v) > b ? 100 : null;
    case 'health': return ((p.state.health - p.state.addiction * 0.5 - b) / 16) * 100;
    case 'recognition': return ((p.reputation - b) / 14) * 100;
    case 'escape': case 'freedom':
      if (target && r) return pressure(w, p, target, r) < 11 ? 100 : null;
      return p.needs.autonomy > 72 ? 100 : null;
    case 'overthrow': return target && !officeOf(w, target) && target.occupation !== 'ruler' && (target.power < 45 || target.prisonUntil !== null) ? 100 : null;
    case 'reconcile': return r ? (r.grievance < 10 && r.affection > 20 ? 100 : null) : null;
    default: return null;
  }
}

const DONE: Partial<Record<GoalKind, [string, string][]>> = {
  escape: [['{n} ist frei', '{n} hat es geschafft: Niemand bestimmt mehr über diesen Teil des Lebens. Es fühlt sich ungewohnt leicht an.']],
  overthrow: [['{n} sieht {o} fallen', 'Was lange undenkbar schien, ist geschehen: {o} hat nichts mehr zu befehlen. {n} spürt Genugtuung – und die Frage, was nun kommt.']],
  justice: [['{n} bekommt Recht', 'Das Unrecht ist nicht länger ein Geheimnis. {n} kann zum ersten Mal seit Langem durchatmen.']],
  creative: [['{n} vollendet ein eigenes Werk', 'Nach vielen Anläufen ist es fertig. {n} zeigt es erst nur wenigen – und ist stolz darauf.']],
  recognition: [['{n} wird endlich gesehen', 'Andere kennen und schätzen {n} inzwischen. Der alte Hunger nach Anerkennung wird leiser.']],
};
function close(c: Ctx, p: Person, g: Goal, status: 'done' | 'failed' | 'dropped'): void {
  const { w, rng } = c;
  g.status = status;
  g.priority = Math.round(g.priority);
  p.flags[`mind.goalEnd.${g.kind}`] = w.week;
  delete p.flags[`mind.goal.${g.id}`];
  const big = g.priority > 62 || !!g.fixed;
  const other = g.targetId ? w.people[g.targetId] : undefined;
  const why: Reason[] = [{ label: `Ziel: ${g.label}`, weight: Math.round(g.priority / 4) }];
  const who = other ? [p.id, other.id] : [p.id];
  if (status === 'done') {
    shift(p, 'mood', 8 + g.priority * 0.08);
    shift(p, 'selfEsteem', 4 + g.priority * 0.05);
    p.needs.meaning = clamp(p.needs.meaning + 10);
    p.needs.competence = clamp(p.needs.competence + 8);
    p.flags['mind.helpless'] = (p.flags['mind.helpless'] ?? 0) * 0.6;
    remember(w, p, { text: `${p.firstName} erreicht das Ziel „${g.label}“.`, valence: 60, intensity: 30 + g.priority * 0.3, about: who.slice(1), tag: 'success' });
    const d = DONE[kindOf(g)];
    if (d) {
      const [title, text] = rng.pick(d).map((x) => x.replaceAll('{n}', p.firstName).replaceAll('{o}', other?.firstName ?? 'Die alte Macht')) as [string, string];
      addEvent(w, { kind: 'mind', title, text, who, importance: big ? 48 : 34, valence: 60, why });
    } else if (g.fixed) addEvent(w, { kind: 'mind', title: `${p.firstName} erreicht ein großes Ziel`, text: `„${g.label}“ – das hat sich ${p.firstName} lange vorgenommen. Jetzt ist es Wirklichkeit.`, who, importance: 55, valence: 65, why });
  } else if (status === 'failed') {
    shift(p, 'mood', -7 - g.priority * 0.08);
    shift(p, 'selfEsteem', -5);
    if (big) addEvent(w, { kind: 'mind', title: `${p.firstName} scheitert an einem Ziel`, text: `„${g.label}“ ist vorerst unerreichbar. ${p.firstName} muss sich neu sortieren.`, who, importance: 36, valence: -45, why });
    remember(w, p, { text: `${p.firstName} scheitert an „${g.label}“.`, valence: -50, intensity: 25 + g.priority * 0.3, about: who.slice(1), tag: 'failure' });
  } else if (big && g.priority > 45) {
    shift(p, 'mood', -3);
    addEvent(w, { kind: 'mind', title: `${p.firstName} lässt ein Ziel los`, text: rng.pick([`„${g.label}“ – daran glaubt ${p.firstName} nicht mehr. Es ist ein stiller Abschied, keine große Szene.`, `Nach langem Bemühen gibt ${p.firstName} „${g.label}“ auf. Darin liegt Enttäuschung, aber auch etwas Ruhe.`]), who, importance: 28, valence: -25, why });
  }
}

/** Alle vier Wochen: Fortschritt messen, abschließen, loslassen, Neues wollen. */
export function goalsTick(c: Ctx, p: Person, v: View, force = false): void {
  const { w, rng } = c;
  if (!force && (w.week + p.seed) % REVIEW_EVERY !== 0) return;
  const found = wishes(w, p, v);
  let active = 0;
  for (const g of p.goals) {
    if (g.status !== 'active') continue;
    const fk = `mind.goal.${g.id}`;
    p.flags[fk] ??= baseline(p, kindOf(g), v);
    const before = g.progress;
    const m = measure(w, p, g, v);
    // Zu Beginn schon erfüllte Messwerte (z. B. vom Nutzer gesetztes Ziel) erst nach einer Weile werten
    if (m !== null && w.week - g.sinceWeek >= REVIEW_EVERY) g.progress = m >= 100 ? 100 : clamp(Math.max(g.progress * 0.985, m), 0, 95);
    if (g.progress > before + 1.5) p.flags[`${fk}.move`] = w.week;
    const target = g.targetId ? w.people[g.targetId] : undefined;
    const end = (s: 'done' | 'failed' | 'dropped') => { close(c, p, g, s); delete p.flags[`${fk}.move`]; };
    if (g.progress >= 100) { end('done'); continue; }
    if (target && !target.alive && !(g.fixed && g.kind === 'custom')) { end(kindOf(g) === 'reconcile' || kindOf(g) === 'love' ? 'failed' : 'dropped'); continue; }
    if (!g.fixed && w.controlledId !== p.id) {
      if (kindOf(g) === 'keepPower' && p.power < (p.flags[fk] ?? 0) - 22) { end('failed'); continue; }
      const wish = found.find((x) => x.kind === g.kind && x.targetId === g.targetId);
      g.priority = clamp(g.priority + ((wish?.drive ?? 22) - g.priority) * 0.1);
      const still = w.week - (p.flags[`${fk}.move`] ?? g.sinceWeek);
      const patience = PATIENCE_WEEKS * (0.6 + p.traits.conscientiousness / 80 + p.traits.ambition / 160);
      if (still > patience) g.priority *= 0.93;
      if (g.priority < 30) { end(still > patience && g.progress < 40 ? 'failed' : 'dropped'); continue; }
    }
    active++;
  }
  // Wer vom Nutzer gespielt wird, bekommt keine neuen Vorsätze angedichtet
  const limit = w.controlledId === p.id ? 0 : v.age < 12 ? 2 : MAX_ACTIVE;
  for (const x of found.sort((a, b) => b.drive - a.drive)) {
    if (active >= limit) break;
    if (p.goals.some((g) => g.status === 'active' && kindOf(g) === x.kind)) continue;
    const ended = p.flags[`mind.goalEnd.${x.kind}`];
    if (ended !== undefined && w.week - ended < 60 && x.drive < 75) continue;
    if (!force && !rng.chance(0.1 + (x.drive - THRESHOLD) / 110)) continue;
    const g: Goal = { id: newId(w, 'g'), kind: x.kind, label: x.label, targetId: x.targetId, priority: clamp(x.drive), progress: 0, sinceWeek: w.week, status: 'active' };
    p.goals.push(g);
    p.flags[`mind.goal.${g.id}`] = baseline(p, x.kind, v);
    active++;
  }
  let closed = p.goals.reduce((a, g) => a + (g.status === 'active' ? 0 : 1), 0);
  if (closed > KEEP_CLOSED) p.goals = p.goals.filter((g) => g.status === 'active' || closed-- <= KEEP_CLOSED);
}

/** Fortschritt durch eigenes Handeln. */
export function advanceGoals(p: Person, weights: Partial<Record<GoalKind, number>>, gain: number, targetId: Id | null): void {
  for (const g of p.goals) {
    if (g.status !== 'active') continue;
    const k = weights[kindOf(g)];
    if (!k) continue;
    const aim = g.targetId && targetId && g.targetId !== targetId ? 0.3 : 1;
    const cap = kindOf(g) === 'justice' || kindOf(g) === 'revenge' || kindOf(g) === 'creative' || kindOf(g) === 'custom' ? 100 : 92;
    if (g.progress < cap) g.progress = clamp(g.progress + k * gain * aim, 0, cap);
  }
}
