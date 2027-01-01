/** Konjunktur, Preise, gesellschaftliche Ereignisse und Organisationen. */
import { addEvent, age, clamp, isOld, dev, living, rel, remember, WEEKS, yearOf, type Ctx } from '../core';
import type { Economy, Org, Person } from '../types';
import { jobDef, titleOf, jobByKey } from './jobs';
import { feel, flag, yearWeek } from './util';
import { loseJob } from './work';

/** Dauer der Phasen in Wochen, Zielwerte für Arbeitslosigkeit (%) und Inflation (%/Jahr) */
const PHASES: Record<Economy['phase'], { min: number; max: number; unemployment: number; inflation: number }> = {
  boom: { min: 80, max: 190, unemployment: 4.6, inflation: 2.9 },
  normal: { min: 110, max: 270, unemployment: 6, inflation: 1.9 },
  recession: { min: 40, max: 95, unemployment: 9, inflation: 1 },
};
const SOCIETY_RATE = 0.3; // seltene gesellschaftliche Ereignisse je Jahr
const INSOLVENCY_BELOW = 12; // prosperity, unter der eine Firma kippen kann
const INSOLVENCY_RATE = 0.45; // pro Jahr unterhalb der Schwelle

export function setPhase(c: Ctx, phase: Economy['phase'], announce = true) {
  const e = c.w.economy;
  if (e.phase === phase) { e.phaseUntil = c.w.week + c.rng.int(PHASES[phase].min, PHASES[phase].max); return; }
  const from = e.phase;
  e.phase = phase;
  e.phaseUntil = c.w.week + c.rng.int(PHASES[phase].min, PHASES[phase].max);
  if (!announce) return;
  const [title, text, valence] = phase === 'recession'
    ? ['Die Wirtschaft rutscht in die Rezession', c.rng.pick(['Aufträge brechen weg, Firmen stellen kaum noch ein. Wer einen unsicheren Arbeitsplatz hat, beginnt zu rechnen.', 'Kurzarbeit und Entlassungen bestimmen die Nachrichten. Viele Haushalte halten ihr Geld zusammen.']), -45]
    : phase === 'boom' ? ['Die Wirtschaft brummt', c.rng.pick(['Überall werden Leute gesucht, Löhne steigen schneller als sonst.', 'Volle Auftragsbücher sorgen für Zuversicht. Wer wechseln will, hat gute Karten.']), 40]
      : [from === 'recession' ? 'Die Wirtschaft erholt sich' : 'Der Aufschwung kühlt ab', from === 'recession' ? 'Die Krise ist überwunden, langsam entstehen wieder neue Stellen.' : 'Nach guten Jahren kehrt Normalität ein.', from === 'recession' ? 25 : -5];
  addEvent(c.w, { kind: 'society', title: title as string, text: text as string, who: [], importance: phase === 'normal' ? 24 : 42, valence: valence as number });
}

interface Shock { title: string; text: string; valence: number; weight: number; run: (c: Ctx) => void }
const all = (c: Ctx, f: (p: Person) => void) => { for (const p of living(c.w)) f(p); };
const SHOCKS: Shock[] = [
  { title: 'Eine schwere Grippewelle geht um', text: 'Praxen und Kliniken sind überlastet, vor allem Ältere und Vorerkrankte trifft es hart.', valence: -35, weight: 1.2, run: (c) => all(c, (p) => { if (c.rng.chance(0.3)) { feel(p, { health: age(c.w, p) > 65 ? -9 : -4, energy: -10 }); p.flags['life.sick'] = c.w.week + 2; } }) },
  { title: 'Ein neues Virus legt das Land lahm', text: 'Schulen und Lokale schließen für Monate. Viele Menschen sitzen allein zu Hause, manche fürchten um ihre Existenz.', valence: -65, weight: 0.15, run: (c) => { all(c, (p) => feel(p, { loneliness: 14, stress: 9, mood: -8, health: age(c.w, p) > 65 ? -8 : -2 })); setPhase(c, 'recession'); } },
  { title: 'Die Energiepreise schießen in die Höhe', text: 'Heizen und Tanken werden zum Luxus. Besonders Haushalte mit wenig Geld geraten unter Druck.', valence: -40, weight: 0.8, run: (c) => { c.w.economy.inflation += 4; all(c, (p) => { if (age(c.w, p) > 17) feel(p, { stress: p.money < 5000 ? 9 : 2 }); }); } },
  { title: 'Hochwasser in der Region', text: 'Nach tagelangem Regen stehen Keller und Straßen unter Wasser. Nachbarn schleppen gemeinsam Sandsäcke.', valence: -35, weight: 0.6, run: (c) => all(c, (p) => { if (age(c.w, p) >= 18 && p.money > 3000 && c.rng.chance(0.2)) { p.money -= c.rng.range(1000, 3000); feel(p, { stress: 10, loneliness: -5 }); } }) },
  { title: 'Ein Rekordsommer lässt alle aufatmen', text: 'Freibäder und Parks sind voll, die Stimmung ist gelöst.', valence: 30, weight: 1, run: (c) => all(c, (p) => feel(p, { mood: 4, loneliness: -3 })) },
  { title: 'Große Streiks im ganzen Land', text: 'Beschäftigte setzen höhere Löhne durch. Bis dahin bleiben Züge, Kitas und Ämter wochenlang geschlossen.', valence: 5, weight: 0.8, run: (c) => all(c, (p) => { if (p.occupation === 'employed' && p.job) { p.job.salary *= 1.02; p.job.satisfaction = clamp(p.job.satisfaction + 2); } else feel(p, { stress: 2 }); }) },
  { title: 'Das Land feiert ein großes Turnier', text: 'Wochenlang stehen Leinwände auf den Plätzen. Fremde liegen sich in den Armen.', valence: 35, weight: 1, run: (c) => all(c, (p) => feel(p, { mood: 4, loneliness: -4 })) },
  { title: 'Ein Technikschub verändert viele Berufe', text: 'Neue Software übernimmt Routinearbeit. Einige Stellen fallen weg, andere entstehen.', valence: -5, weight: 0.7, run: (c) => all(c, (p) => { const d = jobDef(p); if (p.occupation !== 'employed' || !d) return; if (['office', 'finance', 'trade', 'media'].includes(d.field) && d.level < 3 && c.rng.chance(0.06)) loseJob(c, p, 'automation'); else if (d.field === 'it') p.job!.salary *= 1.03; }) },
];

export function macro(c: Ctx): void {
  const { w, rng } = c;
  if (isOld(w)) { if (w.week % 4 === 0) for (const id of Object.keys(w.orgs)) orgMonth(c, w.orgs[id]!); return; }
  const e = w.economy;
  const ph = PHASES[e.phase];
  if (w.week >= e.phaseUntil) setPhase(c, e.phase === 'normal' ? (rng.chance(0.55) ? 'boom' : 'recession') : e.phase === 'boom' ? (rng.chance(0.45) ? 'recession' : 'normal') : 'normal');
  // Weltlage drückt auf die Wirtschaft
  const strain = Math.max(0, w.globe.tension - 40) / 20 + w.globe.crises.reduce((a, x) => a + x.severity, 0) / 60;
  if (e.phase !== 'recession' && strain > 2 && rng.yearly(Math.min(0.5, (strain - 2) * 0.08))) setPhase(c, 'recession');
  e.unemployment = clamp(e.unemployment + (ph.unemployment + Math.min(6, strain * 0.6) - e.unemployment) * 0.025 + rng.normal(0, 0.05), 2, 20);
  e.inflation = clamp(e.inflation + (ph.inflation + Math.min(4, strain * 0.4) - e.inflation) * 0.02 + rng.normal(0, 0.06), -1, 12);
  e.priceIndex *= 1 + e.inflation / 100 / WEEKS;
  if (rng.yearly(Math.min(0.9, SOCIETY_RATE * w.settings.chance))) {
    const s = rng.weighted(SHOCKS, (x) => x.weight)!;
    addEvent(w, { kind: 'society', title: s.title, text: s.text, who: [], importance: Math.abs(s.valence) > 60 ? 70 : 38, valence: s.valence });
    s.run(c);
  }
  if (yearWeek(w) === 38 && yearOf(w) % 4 === 1) {
    addEvent(w, { kind: 'society', title: 'Bundestagswahl', text: rng.pick(['Die Regierung wird knapp bestätigt.', 'Nach der Wahl übernimmt ein neues Bündnis die Regierung.', 'Wochenlange Verhandlungen folgen, ehe eine Regierung steht.']), who: [], importance: 22, valence: 0 });
  }
  if (w.week % 4 === 0) for (const id of Object.keys(w.orgs)) orgMonth(c, w.orgs[id]!);
}

export const membersOf = (c: Ctx, o: Org) => living(c.w).filter((p) => p.orgIds.includes(o.id) || p.job?.orgId === o.id || p.education.orgId === o.id);

function orgMonth(c: Ctx, o: Org) {
  const { w, rng } = c;
  const leader = o.leaderId ? w.people[o.leaderId] : undefined;
  if (leader && !leader.alive) succeed(c, o, leader, 'death');
  const members = membersOf(c, o);
  const l = o.leaderId ? w.people[o.leaderId] : undefined;
  if (!members.length && !l) return;
  const skill = l ? dev(l.skills.leadership) * 0.5 + dev(l.skills.business) * (o.kind === 'company' ? 0.5 : 0.2) + dev(l.traits.intelligence) * 0.3 - Math.max(0, l.state.entitlement - 50) / 120 : 0;
  const eco = w.economy.phase === 'boom' ? 0.5 : w.economy.phase === 'recession' ? -0.9 : 0;
  const weight = o.kind === 'company' ? 1 : 0.35;
  o.prosperity = clamp(o.prosperity + (50 + 28 * skill + eco * 16 * weight + dev(o.climate) * 8 - o.prosperity) * 0.03 + rng.normal(0, 2.1) * weight);
  let target = 50 + (o.prosperity - 50) * 0.3;
  const others = members.filter((p) => p.id !== o.leaderId);
  if (l && others.length) {
    let s = 0;
    for (const p of others) { const r = rel(w, p.id, l.id); s += r ? r.affection * 0.35 + (r.respect - 50) * 0.2 - r.fear * 0.3 - r.grievance * 0.35 : 0; }
    target += s / others.length;
  }
  o.climate = clamp(o.climate + (target - o.climate) * 0.1 + rng.normal(0, 1));
  for (const p of others) if (p.job?.orgId === o.id) p.job.satisfaction = clamp(p.job.satisfaction + (o.climate - 50) * 0.02);
  if (o.kind === 'company' && o.prosperity < INSOLVENCY_BELOW && rng.chance(INSOLVENCY_RATE / 13)) insolvency(c, o, others, l);
}

export function insolvency(c: Ctx, o: Org, staff: Person[], leader: Person | undefined) {
  const { w } = c;
  const ev = addEvent(w, { kind: 'work', title: `${o.name} ist pleite`, text: leader ? `${leader.name} muss Insolvenz anmelden. ${staff.length ? 'Die Beschäftigten stehen ohne Arbeit da.' : 'Jahre der Arbeit sind dahin.'}` : 'Die Firma meldet Insolvenz an, der Betrieb wird eingestellt.', who: [...(leader ? [leader.id] : []), ...staff.map((p) => p.id)], importance: 68, valence: -70 });
  for (const p of staff) { p.orgIds = p.orgIds.filter((i) => i !== o.id); if (p.job?.orgId === o.id) loseJob(c, p, 'insolvency', ev.id); }
  if (leader) {
    leader.orgIds = leader.orgIds.filter((i) => i !== o.id);
    leader.money = leader.money > 0 ? leader.money * 0.25 - c.rng.range(5000, 40000) : leader.money - c.rng.range(5000, 30000);
    leader.reputation = clamp(leader.reputation - 12);
    feel(leader, { mood: -25, selfEsteem: -18, stress: 20 });
    remember(w, leader, { text: `${o.name} ist pleitegegangen`, valence: -80, intensity: 80, about: [], tag: 'loss' });
    if (leader.job) loseJob(c, leader, 'insolvency', ev.id, true);
  }
  o.leaderId = null;
  o.prosperity = 0;
}

/** Nachfolge, wenn eine Leitung stirbt, geht, stürzt oder in Haft kommt. */
export function succeed(c: Ctx, o: Org, old: Person, how: 'death' | 'retire' | 'fall' | 'prison'): Person | null {
  const { w, rng } = c;
  const ms = membersOf(c, o).filter((p) => p.id !== old.id && p.occupation !== 'prisoner' && age(w, p) >= 18);
  const fam = old.childIds.map((i) => w.people[i]).filter((p): p is Person => !!p?.alive && p.occupation !== 'prisoner').sort((a, b) => a.birthWeek - b.birthWeek);
  const spouse = old.partnerId ? w.people[old.partnerId] : undefined;
  const strength = (p: Person) => p.power * 0.5 + p.skills.leadership * 0.4 + p.traits.ambition * 0.3 + p.traits.charisma * 0.15 + (rel(w, old.id, p.id)?.trust ?? 30) * 0.15 + rng.normal(0, 6);
  const strongest = ms.map((p) => ({ p, s: strength(p) })).sort((a, b) => b.s - a.s)[0]?.p ?? null;
  let heir: Person | null = null;
  if (o.kind === 'realm') heir = fam[0] ?? (spouse?.alive ? spouse : null) ?? strongest;
  else if (o.kind === 'company') heir = fam.find((p) => age(w, p) >= 22 && (o.id === p.job?.orgId || p.skills.business > 50)) ?? strongest;
  else if (o.kind === 'gang') heir = strongest;
  else heir = strongest && strongest.skills.leadership > 42 && o.kind !== 'school' && o.kind !== 'university' ? strongest : null;
  o.leaderId = heir?.id ?? null;
  const since = { death: `Nach dem Tod von ${old.name}`, retire: `Nach dem Rückzug von ${old.name}`, fall: `Nach dem Sturz von ${old.name}`, prison: `Während ${old.name} in Haft sitzt,` }[how];
  const link = how === 'prison' ? 'übernimmt' : 'übernimmt';
  if (!heir) {
    o.climate = clamp(o.climate - 6);
    addEvent(w, { kind: 'power', title: `${o.name} sucht eine neue Spitze`, text: `${since} ${how === 'prison' ? 'fehlt' : 'fehlt'} eine naheliegende Nachfolge. Jemand von außen führt ${o.name} kommissarisch.`, who: [old.id], importance: 42, valence: -15 });
    return null;
  }
  if (!heir.orgIds.includes(o.id)) heir.orgIds.push(o.id);
  const def = o.kind === 'realm' ? (jobDef(old)?.field === 'rule' ? jobDef(old)! : jobByKey('king')) : o.kind === 'gang' ? jobByKey('mafiaboss') : o.kind === 'company' ? jobByKey('ceo') : null;
  const before = heir.basePower;
  if (o.kind === 'realm' || o.kind === 'gang') heir.basePower = clamp(Math.max(heir.basePower, old.basePower * 0.85));
  else heir.basePower = clamp(heir.basePower + 6);
  heir.power = clamp(heir.power + (heir.basePower - before) * 0.8 + 10);
  if (def && age(w, heir) >= (o.kind === 'realm' ? 6 : 18)) {
    const salary = Math.max(def.key === 'ceo' ? (heir.job?.salary ?? 0) * 1.35 : def.net * 0.7, old.job?.orgId === o.id ? old.job.salary * 0.8 : 0, heir.job?.salary ?? 0);
    heir.job = { title: titleOf(def, heir), field: def.field, orgId: o.id, level: 5, salary: Math.min(salary, 60000), performance: 50, satisfaction: 65, sinceWeek: w.week, hours: def.hours };
    if (heir.education.track && o.kind !== 'realm') heir.education.track = null;
    heir.occupation = o.kind === 'realm' ? 'ruler' : o.kind === 'gang' ? 'criminal' : 'employed';
  }
  const young = age(w, heir) < 18;
  addEvent(w, {
    kind: 'power', title: `${heir.name} übernimmt ${o.name}`,
    text: `${since} ${link} ${heir.firstName} die Führung${young ? ', obwohl noch nicht einmal volljährig' : ''}. ${flag(heir, 'life.held.ceo') ? '' : rng.pick(['Viele beobachten genau, was sich nun ändert.', 'Nicht alle trauen der neuen Spitze.', 'Manche hoffen auf einen Neuanfang.'])}`.trim(),
    who: [heir.id, old.id], importance: o.kind === 'realm' ? 88 : 68, valence: 30,
  });
  remember(w, heir, { text: `Führung von ${o.name} übernommen`, valence: 55, intensity: 75, about: [old.id], tag: 'success' });
  feel(heir, { selfEsteem: 10, stress: 12 });
  return heir;
}
