/**
 * Das Volk: Alle Menschen der Erde stecken in Gebieten zu je fünf Gruppen mit eigener Meinung.
 * Zehn Weltregionen decken immer die ganze Menschheit ab; herrscht jemand, wird sein Land oder Machtgebiet daraus herausgelöst.
 * Wenige Dutzend Zahlenreihen statt Milliarden Einzelner, daher kostet es kaum Rechenzeit.
 */
import { godlike } from '../god/index';
import { addEvent, beyondLaw, clamp, type Ctx, hash, isOld, living, shift, sigmoid, WEEKS } from '../core';
import { claimsWorld, conscienceOf } from '../globe/rulers';
import { populationLoss } from '../globe/index';
import { leadsNation, mightNumber } from '../globe/might';
import { topple } from '../mind/upheaval';
import type { FolkArea, FolkGroup, FolkKey, Id, Person, PolicyKey, World } from '../types';
import { findCountry } from './countries';
import { areaPopulation, areasOf, FOLK_KEYS, folkName, mean, NEUTRAL, POLICY_KEYS, POLICY_LABEL, WANTS } from './groups';

export * from './groups';

const SPAN = 4; // Wochen zwischen zwei Auswertungen
const PACE = 0.1; // so schnell nähert sich die Meinung je Auswertung ihrem Ziel
const HISTORY_MAX = 400;
const REACH = 60; // so viele Menschen hält eine bewaffnete Kraft unter Kontrolle
const CONQUEST_STEP = 0.02; // Ausdehnung je Auswertung, Anteil am Ziel
const FREE_WEEKS = 3 * WEEKS;
const CALM_WEEKS = 40; // Mindestabstand zwischen zwei Unruhen im selben Gebiet
const TERM = 4 * WEEKS; // Wahlperiode
const STRANGER = 26; // Ablehnung fremder Herrschaft, lässt über Jahrzehnte nach

const SHARES: [modern: Record<FolkKey, number>, poorLand: Record<FolkKey, number>, old: Record<FolkKey, number>] = [
  { poor: 0.17, workers: 0.4, educated: 0.21, young: 0.16, wealthy: 0.06 },
  { poor: 0.38, workers: 0.28, educated: 0.09, young: 0.22, wealthy: 0.03 },
  { poor: 0.36, workers: 0.42, educated: 0.04, young: 0.15, wealthy: 0.03 },
];

function makeGroups(w: World, key: string, wealth: number, base: number): FolkGroup[] {
  const s = SHARES[isOld(w) ? 2 : wealth > 12000 ? 0 : 1];
  return FOLK_KEYS.map((k) => {
    const lean = (hash(`${w.seed}:${key}:${k}`) % 17) - 8;
    return { key: k, share: s[k], lean, support: clamp(base + lean), fear: 15, mood: 55, anger: 10 };
  });
}
function makeArea(w: World, key: string, name: string, regionKey: string, part: number, rulerId: Id | null, conquered: boolean): FolkArea {
  const r = w.globe.regions.find((x) => x.key === regionKey)!;
  return {
    key, name, regionKey, part, rulerId, sinceWeek: w.week, conquered, policy: rulerId ? { ...NEUTRAL } : homePolicy(r.stability), manual: false,
    groups: makeGroups(w, key, r.wealth, conquered ? 34 : 52), lastUnrest: w.week - CALM_WEEKS, freeUntil: 0, history: [],
  };
}
/** Einheimische Regierungen: je unruhiger die Region, desto härter und knapper. */
const homePolicy = (stability: number): Record<PolicyKey, number> => ({ tax: 42, welfare: clamp(20 + stability * 0.45), control: clamp(70 - stability * 0.65), propaganda: clamp(45 - stability * 0.4) });

/** Aus dem Charakter folgt, wie jemand regiert. */
export function naturalPolicy(p: Person): Record<PolicyKey, number> {
  const good = conscienceOf(p);
  const greed = (p.values.power - 50) * 0.3 + p.state.entitlement * 0.2;
  return {
    tax: clamp(42 + greed - good * 10 + (p.traits.conscientiousness < 35 ? 6 : 0)), welfare: clamp(45 + good * 34 - greed * 0.3),
    control: clamp(28 - good * 32 + greed + (p.traits.neuroticism - 50) * 0.15), propaganda: clamp(16 + (55 - p.traits.honesty) * 0.5 + greed * 0.6),
  };
}

const restOf = (areas: FolkArea[], region: string) => areas.find((a) => a.key === `region:${region}`)!;
/** Der Rest einer Region ist immer, was nicht beherrscht wird; so zählt jeder Mensch genau einmal. */
function balance(w: World): void {
  const areas = w.folk!.areas;
  for (const r of w.globe.regions) {
    const own = areas.filter((a) => a.regionKey === r.key && !a.key.startsWith('region:'));
    const used = own.reduce((s, a) => s + a.part, 0);
    if (used > 1) for (const a of own) a.part /= used;
    restOf(areas, r.key).part = Math.max(0, 1 - used);
  }
}

export function initFolk(c: Ctx): void {
  const { w } = c;
  w.folk = { areas: w.globe.regions.map((r) => makeArea(w, `region:${r.key}`, r.name, r.key, 1, null, false)) };
  for (const a of w.folk.areas) for (const g of a.groups) settle(w, a, g, null, 1);
  syncRule(c, true);
}

const ownForce = (p: Person) => p.powers.reduce((s, x) => s + x.might * (x.reliability / 100), 0);
const HOME = 'europe';
/** Gebiete an die tatsächlichen Machtverhältnisse anpassen: Länder, Eroberungen, Weltherrschaft. */
function syncRule(c: Ctx, start = false): void {
  const { w } = c;
  const areas = w.folk!.areas;
  const keep = new Set<string>();
  const assign = (a: FolkArea, id: Id | null) => {
    if (a.rulerId === id) return;
    a.rulerId = id;
    a.sinceWeek = w.week;
    a.manual = false;
  };
  const country = (key: string, p: Person | null, text: string, fallback: string, org?: string) => {
    keep.add(key);
    let a = areas.find((x) => x.key === key);
    if (!a) {
      const land = findCountry(text, isOld(w));
      const pop = w.globe.regions.find((r) => r.key === land.region)!.population;
      a = makeArea(w, key, land.known ? land.name : (org ?? fallback), land.region, clamp(land.population / pop, 0, 0.95), p?.id ?? null, false);
      if (p && start) a.policy = naturalPolicy(p);
      areas.push(a);
      if (!start && p) announce(w, a, p);
    }
    assign(a, p?.id ?? null);
  };
  for (const o of Object.values(w.orgs)) {
    const p = o.leaderId ? (w.people[o.leaderId] ?? null) : null;
    const known = areas.some((a) => a.key === `org:${o.id}`);
    if (o.kind !== 'realm' && !(o.kind === 'government' && (known || (p && leadsNation(p))))) continue;
    country(`org:${o.id}`, p?.alive ? p : null, `${o.name} ${p?.job?.title ?? ''} ${p?.bio ?? ''} ${w.description}`, 'Das Land', o.name);
  }
  for (const p of living(w)) {
    if (p.prisonUntil !== null || areas.some((a) => a.key.startsWith('org:') && a.rulerId === p.id)) continue;
    const warlord = !claimsWorld(p) && p.occupation === 'ruler' && /^machthaber/i.test(p.job?.title ?? '') && ownForce(p) > 1000;
    if (!warlord && (leadsNation(p) || (p.occupation === 'ruler' && !/^wohltäter|^machthaber/i.test(p.job?.title ?? '') && !claimsWorld(p)))) {
      country(`own:${p.id}`, p, `${p.job?.title ?? ''} ${p.bio} ${w.description}`, `Das Land von ${p.firstName}`);
    } else if (warlord && w.globe.rulerId !== p.id) conquer(c, p, keep);
  }
  const world = w.globe.rulerId ? w.people[w.globe.rulerId] : null;
  for (const a of [...areas]) {
    if (a.key.startsWith('region:')) { assign(a, world?.alive && w.week >= a.freeUntil ? world.id : null); a.conquered = a.rulerId !== null; continue; }
    if (keep.has(a.key)) continue;
    const old = a.rulerId ? w.people[a.rulerId] : null;
    if (world?.alive && a.rulerId === world.id && a.key.startsWith('own:')) continue;
    areas.splice(areas.indexOf(a), 1);
    if (old && a.part > 0) addEvent(w, { kind: 'society', who: [old.id], importance: 50, valence: 10, title: `${a.name} ist ohne ${old.firstName}`, text: `Die Herrschaft über ${mightNumber(areaPopulation(w, a))} Menschen ist vorbei, das Land ordnet sich neu.` });
  }
  balance(w);
}
function announce(w: World, a: FolkArea, p: Person): void {
  addEvent(w, { kind: 'society', who: [p.id], importance: 72, valence: a.conquered ? -45 : 15, title: `${p.firstName} herrscht über ${a.name}`, text: `${mightNumber(areaPopulation(w, a))} Menschen leben nun unter dieser Herrschaft. Nicht alle denken dasselbe darüber.` });
}
/** Mit eigener Streitmacht wächst ein Machtgebiet Region für Region, so weit die Kräfte reichen. */
function conquer(c: Ctx, p: Person, keep: Set<string>): void {
  const { w } = c;
  const areas = w.folk!.areas;
  const mine = areas.filter((a) => a.key.startsWith(`own:${p.id}:`));
  for (const a of mine) keep.add(a.key);
  const seized = p.flags['mind.seized'] ?? 0;
  if (!mine.length && seized < 2) return; // erst drohen, dann herrschen
  const goal = Math.min(ownForce(p) * REACH, w.globe.population);
  const now = mine.reduce((s, a) => s + areaPopulation(w, a), 0);
  if (now >= goal) return;
  let more = Math.max(goal * CONQUEST_STEP, mine.length ? 0 : goal * 0.15);
  const order = [...w.globe.regions].sort((a, b) => Number(b.key === HOME) - Number(a.key === HOME) || a.stability - b.stability);
  for (const r of order) {
    const rest = restOf(areas, r.key);
    if (rest.part < 0.005 || w.week < rest.freeUntil) continue;
    const take = Math.min(more, rest.part * r.population);
    let a = mine.find((x) => x.regionKey === r.key);
    if (a) {
      // Neu Unterworfene bringen ihre Ablehnung mit
      const k = take / Math.max(1, take + areaPopulation(w, a));
      a.part += take / r.population;
      for (const g of a.groups) g.support += (36 - g.support) * k;
    } else {
      a = makeArea(w, `own:${p.id}:${r.key}`, `Machtgebiet in ${r.name}`, r.key, take / r.population, p.id, true);
      a.policy = naturalPolicy(p);
      const other = mine[0];
      if (other?.manual) { a.policy = { ...other.policy }; a.manual = true; }
      areas.push(a); mine.push(a); keep.add(a.key);
      announce(w, a, p);
    }
    rest.part -= take / r.population;
    more -= take;
    if (more <= 1) break;
  }
}

/** Eine Gruppe nähert sich dem, was die Lage nahelegt. */
function settle(w: World, a: FolkArea, g: FolkGroup, ruler: Person | null, pace: number): void {
  const r = w.globe.regions.find((x) => x.key === a.regionKey)!;
  let want = 52 + g.lean;
  for (const k of POLICY_KEYS) want += (a.policy[k] - NEUTRAL[k]) * WANTS[g.key][k];
  let hard = 0;
  for (const x of w.globe.crises) if (x.regionKeys.includes(a.regionKey)) hard += x.severity * (/^(famine|finance|pandemic)/.test(x.key) ? 0.14 : 0.05);
  hard *= g.key === 'poor' ? 1.4 : g.key === 'wealthy' ? 0.6 : 1;
  want += (r.stability - 55) * 0.25 - r.war * 0.15 - hard;
  if (ruler) {
    want += (ruler.reputation - 50) * 0.18 + (ruler.traits.charisma - 50) * 0.1 + (ruler.traits.intelligence + ruler.skills.leadership - 100) * 0.06;
    if (a.conquered) want -= STRANGER * Math.exp(-(w.week - a.sinceWeek) / (25 * WEEKS)) * (1 - Math.max(0, conscienceOf(ruler)) * 0.6);
  }
  const fear = a.policy.control * 0.7 + (ruler && beyondLaw(ruler) && conscienceOf(ruler) < 0.15 ? 20 : 0);
  g.support = clamp(g.support + (clamp(want, 2, 98) - g.support) * pace);
  g.fear = clamp(g.fear + (clamp(fear) - g.fear) * pace);
  const mood = 50 + (g.support - 50) * 0.35 + (r.stability - 55) * 0.35 - Math.max(0, g.fear - 20) * 0.25 - hard - r.war * 0.15;
  g.mood = clamp(g.mood + (clamp(mood) - g.mood) * pace);
  const bold = g.key === 'young' ? 1.25 : g.key === 'wealthy' ? 0.6 : 1;
  const anger = (Math.max(0, 46 - g.support) * 2.1 + Math.max(0, 42 - g.mood) * 0.6) * bold * (1 - g.fear / 170);
  g.anger = clamp(g.anger + (clamp(anger) - g.anger) * pace);
}

/** Alle vier Wochen: Meinung, Regierungsstil, Unruhen, Wahlen. */
export function folkTick(c: Ctx): void {
  const { w } = c;
  if (!w.folk) initFolk(c);
  if (w.week % SPAN !== 0) return;
  syncRule(c);
  for (const a of [...w.folk!.areas]) {
    if (a.part <= 0) continue;
    const ruler = a.rulerId ? (w.people[a.rulerId] ?? null) : null;
    const aim = ruler ? naturalPolicy(ruler) : homePolicy(w.globe.regions.find((r) => r.key === a.regionKey)!.stability);
    if (!a.manual && !(ruler && w.controlledId === ruler.id)) for (const k of POLICY_KEYS) a.policy[k] += (aim[k] - a.policy[k]) * 0.05;
    for (const g of a.groups) settle(w, a, g, ruler, PACE);
    if (w.week % WEEKS === 0) { a.history.push({ week: w.week, support: Math.round(mean(a, 'support')), anger: Math.round(mean(a, 'anger')) }); if (a.history.length > HISTORY_MAX) a.history.splice(1, 1); }
    unrest(c, a, ruler);
  }
  for (const p of living(w)) {
    const mine = areasOf(w, p.id);
    if (!mine.length) continue;
    const all = mine.reduce((s, a) => s + areaPopulation(w, a), 0) || 1;
    const avg = (f: 'support' | 'anger') => mine.reduce((s, a) => s + mean(a, f) * areaPopulation(w, a), 0) / all;
    p.reputation = clamp(p.reputation + (avg('support') - p.reputation) * 0.03);
    const anger = avg('anger');
    if (anger > 25) shift(p, 'stress', (anger - 25) * 0.05);
    vote(c, p, mine, avg('support'));
  }
}

function vote(c: Ctx, p: Person, mine: FolkArea[], support: number): void {
  const { w, rng } = c;
  const title = p.job?.title ?? '';
  const since = w.week - mine[0]!.sinceWeek;
  if (isOld(w) || !leadsNation(p) || /diktator|machthaber/i.test(title) || since < TERM || since % TERM >= SPAN) return;
  const land = mine[0]!;
  if (land.policy.control > 75) return; // wer alles kontrolliert, lässt keine echte Wahl zu
  const win = rng.chance(sigmoid((support + land.policy.propaganda * 0.1 - 47) / 4));
  const best = [...land.groups].sort((a, b) => b.support - a.support);
  addEvent(w, {
    kind: 'society', who: [p.id], importance: win ? 62 : 84, valence: win ? 50 : -60, title: win ? `${p.firstName} gewinnt die Wahl` : `${p.firstName} verliert die Wahl`,
    text: win ? `Den Ausschlag gaben: ${folkName(w, best[0]!.key)}.` : `Vor allem eine Gruppe hat sich abgewandt: ${folkName(w, best.at(-1)!.key)}.`,
  });
  if (!win) topple(c, p, null, 'resign', [{ label: 'Hat die Wahl verloren', weight: 30 }]);
}

function unrest(c: Ctx, a: FolkArea, ruler: Person | null): void {
  const { w, rng } = c;
  const anger = mean(a, 'anger');
  if (w.week - a.lastUnrest < CALM_WEEKS || anger < 24 || !rng.chance(((anger - 20) / 420) * w.settings.chance)) return;
  a.lastUnrest = w.week;
  const top = a.groups.reduce((x, g) => (g.anger * g.share ** 0.3 > x.anger * x.share ** 0.3 ? g : x));
  const who = ruler ? [ruler.id] : [];
  const pop = areaPopulation(w, a);
  const rebels = a.groups.reduce((s, g) => s + g.share * (g.anger / 100), 0) * pop * 0.02;
  const crowd = mightNumber(Math.max(100, rebels));
  const name = folkName(w, top.key);
  const where = ruler ? a.name : `Teile von ${a.name}`;
  if (anger < 40) {
    const title = `Proteste: ${name}`;
    const text = ruler ? `In ${a.name} gehen etwa ${crowd} Menschen gegen ${ruler.firstName} auf die Straße.` : `In ${a.name} gehen etwa ${crowd} Menschen gegen ihre Regierungen auf die Straße.`;
    addEvent(w, { kind: 'society', title, text, who, importance: ruler ? 56 : 22, valence: -25 });
    if (!ruler || w.controlledId === ruler.id || a.manual) return; // am Steuer entscheidet der Nutzer über die Antwort
    const harsh = rng.chance(clamp(a.policy.control / 110 + ruler.state.entitlement / 300 - conscienceOf(ruler) * 0.3, 0.03, 0.95));
    answer(c, a, ruler, harsh);
    return;
  }
  const loyal = pop * 0.004 * (mean(a, 'support') / 50);
  const force = (ruler ? ownForce(ruler) * 3 : 0) + loyal;
  const untouchable = !!ruler && godlike(ruler); // gegen Übermächtige siegt kein Aufstand
  const win = rng.chance(clamp(sigmoid(1.5 * Math.log(rebels / Math.max(1, force))), 0.01, 0.95)) && !untouchable;
  const dead = Math.round(rebels * rng.range(0.002, 0.02) * (ruler && conscienceOf(ruler) < 0 ? 2 : 1));
  populationLoss(w, dead, a.regionKey);
  if (!ruler) {
    addEvent(w, { kind: 'society', who, importance: 26, valence: -40, title: `Unruhen in ${a.name}`, text: win ? `In ${where} stürzen Aufständische ihre Regierung. Neue Leute versprechen einen Neuanfang.` : `Ein Aufstand in ${where} wird niedergeschlagen.` });
    for (const g of a.groups) { g.anger *= win ? 0.4 : 0.7; g.support = clamp(g.support + (win ? 12 : -2)); }
    return;
  }
  addEvent(w, {
    kind: 'society', who, importance: 86, valence: win ? -80 : -50, title: win ? (a.conquered ? `${a.name} befreit sich von ${ruler.firstName}` : `Das Volk stürzt ${ruler.firstName}`) : `Aufstand gegen ${ruler.firstName} gescheitert`,
    text: win ? `${crowd} Menschen erheben sich in ${a.name}, und die Ordnungskräfte weichen zurück. Angeführt haben es: ${name}.` : `${crowd} Menschen erheben sich in ${a.name}, ${mightNumber(Math.max(1, dead))} sterben. ${ruler.firstName} bleibt an der Macht.`,
  });
  if (!win) { for (const g of a.groups) { g.fear = clamp(g.fear + 25); g.anger *= 0.6; g.support = clamp(g.support - 5); } return; }
  for (const g of a.groups) { g.anger *= 0.3; g.support = 55; g.fear *= 0.5; }
  if (a.conquered) {
    restOf(w.folk!.areas, a.regionKey).freeUntil = w.week + FREE_WEEKS;
    if (a.key.startsWith('region:')) { a.rulerId = null; a.sinceWeek = w.week; a.conquered = false; } else { a.part = 0; w.folk!.areas.splice(w.folk!.areas.indexOf(a), 1); balance(w); }
    shift(ruler, 'stress', 18); shift(ruler, 'selfEsteem', -10);
  } else topple(c, ruler, null, 'revolt', [{ label: 'Das Volk hat genug', weight: 34 }]);
}

/** Antwort der Herrschenden auf Proteste. */
function answer(c: Ctx, a: FolkArea, ruler: Person, harsh: boolean): void {
  const { w } = c;
  if (harsh) { a.policy.control = clamp(a.policy.control + 9); for (const g of a.groups) { g.fear = clamp(g.fear + 14); g.support = clamp(g.support - 4); g.anger *= 0.8; } } else {
    a.policy.control = clamp(a.policy.control - 6); a.policy.welfare = clamp(a.policy.welfare + 7);
    for (const g of a.groups) { g.support = clamp(g.support + 4); g.anger *= 0.6; }
  }
  addEvent(w, {
    kind: 'power', who: [ruler.id], importance: 46, valence: harsh ? -45 : 30, title: harsh ? `${ruler.firstName} lässt Proteste niederschlagen` : `${ruler.firstName} kommt den Protesten entgegen`,
    text: harsh ? 'Es wird stiller auf den Straßen, aber niemand hat vergessen.' : 'Es gibt mehr Unterstützung und weniger Verbote. Viele gehen wieder nach Hause.',
  });
}

// ---------- Eingriffe und Selbstspielen ----------
/** Regierungsstil festlegen; gilt für alle Gebiete dieser Person. null = wieder selbst entscheiden lassen. */
export function setPolicy(w: World, ruler: Id, policy: Partial<Record<PolicyKey, number>> | null): void {
  for (const a of areasOf(w, ruler)) {
    a.manual = policy !== null;
    if (policy) for (const k of POLICY_KEYS) { const v = policy[k]; if (v !== undefined && Number.isFinite(v)) a.policy[k] = clamp(v); }
  }
}

const DECREES: [RegExp, Partial<Record<PolicyKey, number>>, string][] = [
  [/steuer\p{L}*[^.]*(senk|runter|halbier|abschaff|streich)|(senk|halbier|streich)\p{L}* [^.]*(steuer|abgaben)/iu, { tax: -18 }, 'Du senkst die Steuern.'],
  [/(steuer|abgaben)\p{L}*[^.]*(erhöh|verdoppel|rauf)|(erhöh|verdoppel)\p{L}* [^.]*(steuer|abgaben)/iu, { tax: 18 }, 'Du erhöhst die Steuern.'],
  [/(niederschlag|schlage?|verbiet|verbot|auflös|löse|verhaft|zensier|überwach)\p{L}* ?[^.]*(protest|demonstr|aufst|volk|opposition|kritiker|presse|zeitung|internet|bürger|versammlung)|(protest|demonstr|aufst|opposition|presse|kritiker)\p{L}* [^.]*(niederschlag|verbiet|verhaft|auflös)/iu, { control: 18 }, 'Du greifst hart durch.'],
  [/(pressefreiheit|meinungsfreiheit|freie wahlen|verfassung|bürgerrechte|politische\p{L}* gefangene\p{L}*)|(gebe?|schenke?)\p{L}* [^.]*(volk|bürger|menschen|leute)\p{L}* [^.]*freiheit/iu, { control: -18 }, 'Du gibst den Menschen mehr Freiheit.'],
  [/(baue?|verteil|spende|gebe?|schenke?|finanzier|versorg)\p{L}* [^.]*(schulen|krankenh|wohnungen|brot|essen|nahrung|lebensmittel|volk|armen|bürger|medizin)/iu, { welfare: 18 }, 'Du lässt das Volk besser versorgen.'],
  [/(kürz|streich)\p{L}* [^.]*(sozial|hilfe|renten|unterstützung|versorgung)/iu, { welfare: -18 }, 'Du kürzt die Hilfen.'],
  [/(rede|ansprache|propaganda|wende mich|spreche)\p{L}*[^.]*(volk|nation|bürger|land|welt|menschen|menge)|(halte?|gebe?) [^.]*(rede|ansprache)/iu, {}, 'Du sprichst zum Volk.'],
];
/** Anordnung im Klartext („Ich senke die Steuern“). null = keine Anordnung oder niemand, der gehorcht. */
export function decree(c: Ctx, me: Person, text: string): string[] | null {
  const { w } = c;
  const hit = DECREES.find(([re]) => re.test(text));
  const mine = areasOf(w, me.id);
  if (!hit || !mine.length) return null;
  const [, change, head] = hit;
  const main = mine.reduce((x, a) => (areaPopulation(w, a) > areaPopulation(w, x) ? a : x));
  const before = main.groups.map((g) => g.support);
  const speech = Object.keys(change).length === 0;
  // Wiederholte Reden nutzen sich ab
  const fresh = w.week - (me.flags['folk.speech'] ?? -999) >= 8 ? 1 : 0.2;
  const charm = ((me.traits.charisma + me.skills.leadership) / 2 - 42) * 0.2 * fresh;
  for (const a of mine) {
    for (const k of POLICY_KEYS) a.policy[k] = clamp(a.policy[k] + (change[k] ?? 0));
    for (const g of a.groups) {
      // Ein Teil der Wirkung kommt sofort, der Rest in den nächsten Monaten
      let d = speech ? charm + c.rng.normal(0, 1) : 0;
      for (const k of POLICY_KEYS) d += (change[k] ?? 0) * WANTS[g.key][k] * 0.5;
      g.support = clamp(g.support + d);
      if (change.control) g.fear = clamp(g.fear + change.control * 0.6);
      g.anger = clamp(g.anger - d * 1.5);
    }
  }
  if (speech) me.flags['folk.speech'] = w.week;
  const diff = main.groups.map((g, i) => ({ g, d: g.support - before[i]! })).sort((a, b) => b.d - a.d);
  const say = (x: (typeof diff)[number]) => `${folkName(w, x.g.key)} ${Math.round(x.g.support)} % (${x.d >= 0 ? '+' : '−'}${Math.abs(Math.round(x.d))})`;
  return [head, `Zustimmung in ${main.name}: ${say(diff[0]!)}, ${say(diff.at(-1)!)}.`];
}
export { POLICY_LABEL };
