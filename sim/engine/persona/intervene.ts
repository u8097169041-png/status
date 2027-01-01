/** Freitext-Eingriffe: „Mara gewinnt im Lotto“, „setz Viktors Macht auf 10“, „Mara bekommt eine Roboterarmee“. */
import { living } from '../core';
import type { FateKey, Intervention, NumericField } from '../interventions';
import type { Id, Person, World } from '../types';
import { combine, extractAttrs } from './attrs';
import { clauses, marked } from './clauses';
import { scan } from './detect';
import { extractFacts } from './facts';
import { extractPowers } from './powers';
import { rx } from './text';
import { ties } from './ties';

const FATES: [FateKey, RegExp][] = ([
  ['lottery', 'lotto*|lottery|jackpot|gewinnt die lotterie'], ['inheritance', 'erbt|erbschaft|inherits'], ['bankruptcy', 'pleite|bankrott|insolvenz|verliert (all )?(sein|ihr) (geld|vermögen)|bankrupt|goes broke'],
  ['jobLoss', 'verliert .. (job|arbeit|stelle|posten|amt)|wird .. (gefeuert|entlassen|gekündigt)|loses .. job|gets fired|is fired'],
  ['promotion', 'befördert|beförderung|promoted'], ['newJob', 'neuen job|neue stelle|neue arbeit|bekommt .. job|new job'],
  ['accident', 'unfall|verunglückt|angefahren|accident'], ['recovery', 'wird .. gesund|erholt sich|geheilt|genesen|recovers'],
  ['illness', 'wird .. krank|erkrankt|krebs|diagnose|falls ill|gets sick'], ['scandal', 'skandal|enthüllt|fliegt auf|bloßgestellt|scandal|exposed'],
  ['fame', 'wird .. (berühmt|bekannt|viral)|geht viral|becomes famous|goes viral'], ['arrest', 'verhaftet|festgenommen|kommt ins gefängnis|muss ins gefängnis|eingesperrt|arrested|goes to (jail|prison)'],
  ['release', 'entlassen aus .. (gefängnis|haft)|kommt .. frei|freigelassen|released from'], ['betrayal', 'verrät|verraten|betrügt|betrogen|hintergeht|betrays|cheats on'],
  ['breakup', 'trennen sich|trennt sich|schluss gemacht|macht schluss|scheidung|verlässt|break up|breaks up|leaves'], ['fallInLove', 'verliebt|verlieben|falls in love|fall in love'],
  ['reconcile', 'versöhnen|versöhnt|vertragen sich|reconcile*'], ['fight', 'streiten|streitet|streit|prügeln|schlägerei|fight*'],
  ['burglary', 'eingebrochen|einbruch|ausgeraubt|bestohlen|überfallen|robbed|burglar*'], ['schoolChange', 'wechselt .. schule|neue schule|schulwechsel|changes school'],
  ['therapy', 'therapie|psychologe|therapy'], ['pregnancy', 'schwanger|erwartet ein kind|pregnant'], ['death', 'stirbt|ist tot|kommt ums leben|dies'],
  ['recession', 'rezession|wirtschaftskrise|finanzkrise|recession'], ['boom', 'wirtschaftsboom|aufschwung|boom'],
  ['powerGain', 'bekommt( \\w+)? macht|gewinnt .. macht|wird .. (chef|chefin|könig|königin|bürgermeister|präsident|anführer)|gains power'],
  ['powerLoss', 'verliert( \\w+)? (macht|einfluss)|wird .. (gestürzt|abgesetzt|entmachtet)|loses power|overthrown'],
] as [FateKey, string][]).map(([k, p]) => [k, rx(p)]);
const NEEDS_OTHER: FateKey[] = ['betrayal', 'breakup', 'fallInLove', 'reconcile', 'fight'];
const GLOBAL: FateKey[] = ['recession', 'boom'];

/** Wörter für „mach X klüger“ und „setz X Macht auf 10“: Feld, Grundwort, Steigerung, Gegenteil-Steigerung. */
const FIELDS: [NumericField, string, string, string][] = [
  ['traits.intelligence', 'intelligenz|intelligence', 'klüger|schlauer|intelligenter|smarter', 'dümmer|dumber'],
  ['traits.courage', 'mut|courage', 'mutiger|tapferer|braver', 'feiger|ängstlicher'],
  ['traits.empathy', 'empathie|mitgefühl|empathy', 'einfühlsamer|empathischer|mitfühlender', 'kälter|herzloser|gefühlloser'],
  ['traits.agreeableness', 'verträglichkeit|freundlichkeit', 'netter|freundlicher|lieber|nicer', 'gemeiner|fieser|böser|meaner'],
  ['traits.honesty', 'ehrlichkeit|honesty', 'ehrlicher', 'unehrlicher|verlogener|manipulativer'],
  ['traits.ambition', 'ehrgeiz|ambition', 'ehrgeiziger', 'antriebsloser'],
  ['traits.conscientiousness', 'fleiß|disziplin|gewissenhaftigkeit', 'fleißiger|disziplinierter|ordentlicher', 'fauler|chaotischer'],
  ['traits.extraversion', 'extraversion', 'offener|geselliger', 'schüchterner|stiller'],
  ['traits.charisma', 'charisma|ausstrahlung', 'charismatischer|charmanter', 'unscheinbarer'],
  ['traits.attractiveness', 'attraktivität|schönheit|aussehen', 'schöner|hübscher|attraktiver', 'hässlicher'],
  ['traits.impulsivity', 'impulsivität', 'impulsiver|aggressiver', 'beherrschter|ruhiger'],
  ['traits.resilience', 'resilienz|widerstandskraft', 'zäher|widerstandsfähiger', 'empfindlicher|labiler'],
  ['traits.openness', 'offenheit', 'neugieriger|kreativer', 'engstirniger'],
  ['traits.neuroticism', 'neurotizismus|ängstlichkeit', 'nervöser', 'gelassener'],
  ['basePower', 'machtbesitz|macht|power|einfluss', 'mächtiger|einflussreicher', 'machtloser|schwächer'],
  ['reputation', 'ansehen|ruf|reputation', 'beliebter|angesehener', 'unbeliebter'],
  ['money', 'geld|vermögen|money', 'reicher|richer', 'ärmer|poorer'],
  ['state.health', 'gesundheit|health', 'gesünder', 'kränker'],
  ['state.stress', 'stress', 'gestresster', 'entspannter'],
  ['state.mood', 'stimmung|laune|mood', 'glücklicher|fröhlicher|happier', 'trauriger|unglücklicher|sadder'],
  ['state.selfEsteem', 'selbstwert|selbstbewusstsein|selbstvertrauen', 'selbstbewusster|selbstsicherer', 'unsicherer'],
  ['state.fitness', 'fitness|kraft', 'stärker|fitter|sportlicher|stronger', 'unsportlicher'],
  ['state.entitlement', 'anspruchsdenken', 'abgehobener|arroganter', 'bescheidener|demütiger'],
];
const STEP = 18; // Änderung bei „mach X klüger“
const FIELD_RES = FIELDS.map(([field, noun, up, down]) => ({
  field, up: rx(up), down: rx(down),
  set: rx(`(?:${noun}) (?:.. )?(?:auf|to|=|:) (\\d[\\d.]{0,14})|(?:${noun}) (?:ist |is )?(\\d{1,3})`),
  more: rx(`(?:mehr|more) (?:${noun})|(?:${noun}) (?:steigt|wächst|erhöhen)`),
  less: rx(`(?:weniger|less) (?:${noun})|(?:${noun}) (?:sinkt|senken|verringern)`),
}));

const GOOD = rx('gewinnt|glücklich|freut*|erfolg*|bekommt|findet|rettet|gerettet|geschenk|lob|gelobt|befreit|hilft|held|preis|wins|happy|success*|saved|gets');
const BAD = rx('verliert|tot|stirbt|schlimm*|brennt|feuer|krieg|angriff|gedemütigt|ausgelacht|krank|unfall|schock|streit|angst|verletzt|kaputt|katastrophe|weint|entführt|loses|attack*|hurt|fire|war');
const HEAVY = rx('schwer*|schrecklich*|furchtbar*|riesig*|alles|für immer|katastrophe|tot|stirbt|huge|terrible');

const edit = (a: string, b: string) => {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return 2;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) ? 1 : 2;
};

/** Namen im Text auch bei Kleinschreibung und kleinen Tippfehlern auf die richtige Schreibweise bringen. */
function normalizeNames(text: string, people: Person[]): string {
  return text.replace(/\p{L}+/gu, (word) => {
    const low = word.toLowerCase();
    for (const p of people) {
      const n = p.firstName.toLowerCase();
      if (low === n) return p.firstName;
      if (low === `${n}s`) return `${p.firstName}s`;
    }
    if (low.length >= 5 && /^\p{Lu}/u.test(word)) for (const p of people) if (edit(low, p.firstName.toLowerCase()) === 1) return p.firstName;
    return word;
  });
}

export function interpretIntervention(w: World, text: string, focus: Id | null): Intervention[] {
  const raw = text.trim();
  if (!raw) return [];
  const people = living(w);
  const src = normalizeNames(raw, people);
  const s = scan(src, people.map((p) => ({ key: p.id, name: p.firstName })));
  const cls = clauses(s);
  const focused = focus && w.people[focus]?.alive ? focus : null;

  // Welche erkannten Personen gibt es in der Welt?
  const ids: (Id | null)[] = s.people.map((f) => f.external ?? null);
  s.people.forEach((f, i) => { if (!ids[i] && !f.first && f.roles.length === 0) ids[i] = focused; });
  const named: Id[] = [];
  for (const sent of s.sents) for (const m of sent.ment) for (const k of m?.p ?? []) if (ids[k] && !named.includes(ids[k]!)) named.push(ids[k]!);
  if (!named.length && focused) named.push(focused);
  const first = named[0] ?? null;
  const lower = s.sents.map((x) => marked(x).text).join(' . ');
  const plain = src.toLowerCase();
  const out: Intervention[] = [];

  // 1. Machtquellen bekommen oder verlieren
  const losing = /(verliert|verlieren|nimm\w*|entzieh\w*|loses?|ohne)\b.*?(kräfte|kraft|magie|macht ?quelle|roboter\w*|armee|drohnen|waffen|unsterblich\w*|fähigkeit\w*|superkr\w*|powers?|army|magic)/.exec(plain);
  if (losing && first) {
    const p = w.people[first]!;
    const what = losing[2];
    const kinds = /robot|drohn/.test(what) ? ['machines'] : /armee|army/.test(what) ? ['army'] : /waffen/.test(what) ? ['weapon'] : /magie|magic|kräfte|unsterb|superkr|fähig|powers?/.test(what) ? ['supernatural'] : null;
    for (const source of p.powers ?? []) if (!kinds || kinds.includes(source.kind)) out.push({ type: 'removePower', who: first, powerId: source.id });
    if (out.length) return out;
  } else {
    for (const hit of extractPowers(s, cls, src)) {
      const who = hit.who.map((k) => ids[k]).filter((x): x is Id => !!x);
      for (const id of who.length ? who : first ? [first] : []) out.push({ type: 'addPower', who: id, ...hit.power });
    }
    if (out.length) return out;
  }

  // 2. Werte ändern
  const command = /(^|\s)(mach\w*|setz\w*|stell\w*|gib|ändere|erhöhe?|senke?|make|set|give)(\s|$)/.test(plain);
  for (const f of FIELD_RES) {
    for (const id of named) {
      const p = w.people[id]!;
      const current = f.field === 'basePower' ? p.basePower : f.field === 'reputation' ? p.reputation : f.field === 'money' ? p.money
        : f.field.startsWith('traits.') ? p.traits[f.field.slice(7) as keyof Person['traits']] : p.state[f.field.slice(6) as keyof Person['state']];
      const set = f.set.exec(lower);
      const clamp = (v: number) => (f.field === 'money' ? Math.round(v) : Math.max(0, Math.min(100, Math.round(v))));
      let value: number | null = null;
      if (set) value = Number((set[1] ?? set[2]).replace(/\./g, ''));
      else if (f.up.test(lower) || f.more.test(lower)) value = f.field === 'money' ? current + Math.max(10_000, Math.abs(current)) : current + STEP;
      else if (f.down.test(lower) || f.less.test(lower)) value = f.field === 'money' ? current / 4 : current - STEP;
      if (value !== null && (command || set || /\b(wird|werde|wirkt|becomes?|gets)\b/.test(plain))) out.push({ type: 'set', who: id, field: f.field, value: clamp(value) });
    }
  }
  if (out.length) return out;

  // 3. Ziele
  const facts = extractFacts(s, cls, src);
  facts.forEach((f, i) => {
    const who = ids[i] ?? first;
    for (const g of f.goals) if (who) out.push({ type: 'goal', who, kind: g.kind, label: g.label, ...(g.target !== null && ids[g.target] ? { targetId: ids[g.target] } : {}) });
  });
  if (out.length) return out;

  // 4. Schicksal
  const young = (id: Id) => (w.week - w.people[id]!.birthWeek) / 52 < 18;
  const fate = FATES.find(([, re]) => re.test(lower));
  if (fate) {
    const key = fate[0];
    const other = named[1];
    if (NEEDS_OTHER.includes(key)) {
      // Keine Romantik zwischen Erwachsenen und Minderjährigen
      if (key === 'fallInLove' && first && other && young(first) !== young(other)) return [];
      if (first) {
        out.push({ type: 'fate', key, who: first, ...(other ? { other } : {}) });
        return out;
      }
    } else if (GLOBAL.includes(key)) {
      const who = first ?? people[0]?.id;
      return who ? [{ type: 'fate', key, who }] : [];
    } else if (named.length) return named.map((who) => ({ type: 'fate', key, who }));
  }

  // 5. Beziehungen
  const graph = ties(s, cls, src);
  for (const e of graph.edges.values()) {
    const a = ids[e.a];
    const b = ids[e.b];
    if (!a || !b || a === b) continue;
    const romantic = e.kind === 'crush' || e.kind === 'partner' || e.kind === 'spouse';
    if (romantic && young(a) !== young(b)) continue;
    const back = out.find((x) => x.type === 'relation' && x.a === b && x.b === a);
    if (back && back.type === 'relation' && back.affection === e.affection && back.fear === e.fear) { back.mutual = true; continue; }
    out.push({ type: 'relation', a, b, ...(e.kind ? { kind: e.kind } : {}), affection: e.affection, trust: e.trust, fear: e.fear });
  }
  if (out.length) return out;

  // 6. Beschreibung eines Wesenszugs: „Mara ist jetzt sehr mutig“
  const attrs = extractAttrs(s, cls, src);
  attrs.forEach((a, i) => {
    const who = ids[i] ?? first;
    if (!who) return;
    const seen = new Set<string>();
    for (const [field, hit] of [...a.exact, ...[...a.hits].filter(([, h]) => h.some((x) => x.w === 1)).map(([k, h]) => [k, combine(h)] as const)]) {
      if (seen.has(field) || !/\b(ist|wird|hat|is|becomes|has)\b/.test(plain)) continue;
      seen.add(field);
      const path = field === 'power' ? 'basePower' : field === 'reputation' ? field : field.startsWith('v.') ? `values.${field.slice(2)}` : field.startsWith('s.') ? `skills.${field.slice(2)}`
        : field in w.people[who]!.traits ? `traits.${field}` : `state.${field}`;
      out.push({ type: 'set', who, field: path as NumericField, value: Math.round(hit.value) });
    }
  });
  if (out.length) return out;

  // 7. Alles andere: freies Ereignis
  if (!named.length) return [];
  const valence = (BAD.test(plain) ? -45 : 0) + (GOOD.test(plain) ? 40 : 0);
  const intensity = HEAVY.test(plain) ? 75 : 45;
  const title = raw.replace(/[.!?\s]+$/, '');
  return [{
    type: 'custom', who: named, title: title.length > 60 ? `${title.slice(0, 58)}…` : title, text: raw, valence, intensity,
    effects: named.flatMap((who) => [
      { who, field: 'state.mood' as const, delta: Math.round((valence * intensity) / 250) },
      { who, field: 'state.stress' as const, delta: Math.round((valence < 0 ? intensity : intensity / 3) / 4) * (valence > 0 ? -1 : 1) },
    ]),
  }];
}
