/** Eigenschaften aus dem Text: Lexikon mit Verstärkern und Verneinung sowie ausdrückliche Zahlen. */
import { clamp } from '../core';
import { marked, tokenAt, type Clauses } from './clauses';
import type { Scan, Sent } from './detect';
import { BOOST, LEXICON, LITTLE, MIDDLE, MUCH, NEGATION, NONE, SOFT_NEGATION, type Entry } from './lexicon';
import { quote, rx, type Piece } from './text';

export interface Hit { value: number; w: number; text: string }
export interface Attrs {
  hits: Map<string, Hit[]>; // Feld -> Belege
  exact: Map<string, Hit>; // ausdrückliche Zahlen
}
const TARGET_MIN = 2;
const TARGET_MAX = 98;

/** Hauptwörter, hinter oder vor denen eine Zahl stehen darf. */
const NUMBER_FIELDS: [string, string][] = [
  ['intelligence', 'intelligenz(wert)?|intelligence|klugheit'], ['power', 'machtbesitz|macht(wert|level)?|power|einfluss'], ['empathy', 'empathie|mitgefühl|empathy'],
  ['ambition', 'ehrgeiz|ambition'], ['courage', 'mut|courage'], ['honesty', 'ehrlichkeit|honesty'], ['charisma', 'charisma|ausstrahlung'], ['openness', 'offenheit|openness'],
  ['conscientiousness', 'gewissenhaftigkeit|fleiß|disziplin|conscientiousness|discipline'], ['extraversion', 'extraversion|extrovertiertheit'], ['agreeableness', 'verträglichkeit|freundlichkeit|agreeableness'],
  ['neuroticism', 'neurotizismus|neuroticism|ängstlichkeit'], ['impulsivity', 'impulsivität|impulsivity'], ['resilience', 'resilienz|widerstandskraft|resilience'],
  ['attractiveness', 'attraktivität|schönheit|aussehen|attractiveness|looks'], ['selfEsteem', 'selbstwert(gefühl)?|selbstbewusstsein|selbstvertrauen|confidence|self-esteem'],
  ['stress', 'stress'], ['mood', 'stimmung|mood'], ['health', 'gesundheit|health'], ['fitness', 'fitness|stärke|kraft|strength'], ['energy', 'energie|energy'],
  ['loneliness', 'einsamkeit|loneliness'], ['resentment', 'groll|resentment'], ['entitlement', 'anspruchsdenken|machtrausch|entitlement'], ['addiction', 'sucht(wert)?|addiction'],
  ['reputation', 'ansehen|ruf|reputation'], ['s.social', 'soziale (kompetenz|fähigkeiten)'], ['s.business', 'geschäftssinn'], ['s.leadership', 'führung(skompetenz)?'],
  ['s.creative', 'kreativität|creativity'], ['s.academic', 'schulwissen'],
];
const FILL = '(?: (?:ist|liegt|beträgt|hat|von|bei|auf|nur|etwa|ungefähr|ca|circa|genau|=|of|is|at|wert|level|score|just|only)){0,3}';
const NUMBER_RES = NUMBER_FIELDS.map(([field, raw]) => [field, raw.replace(/\((?!\?)/g, '(?:')]).map(([field, words]) => ({
  field,
  after: rx(`(?:${words})${FILL} (\\d{1,3})(?! jahr)(?!-jährig)(?:(?: / | von | aus | out of )(100|10)| %)?`, 'g'),
  before: rx(`(\\d{1,3})(?:(?: / | von | aus | out of )(100|10)| %)(?: (?:an|in|bei))? (?:${words})`, 'g'),
}));
const IQ = rx(`iq${FILL} (\\d{2,3})`, 'g');

function affix(s: Sent, cl: Clauses, i: number, p: Piece): { before: string; after: string } {
  const words = (from: number, to: number) => p.toks.slice(Math.max(0, from), to).filter((k) => cl.id[s.toks.indexOf(k)] === cl.id[s.toks.indexOf(p.toks[i])]).map((k) => (k.t === 'macht' ? 'machtbesitz' : k.t)).join(' ');
  return { before: words(i - 4, i), after: words(i + 1, i + 5) };
}
const test = (re: RegExp, s: string) => { re.lastIndex = 0; return re.test(s); };

/** Wert nach Abwandlung; null = Aussage ohne verwertbare Richtung. */
function modify(e: Entry, target: number, matched: string, before: string, after: string): number | null {
  let dev = target - 50;
  const near = before.split(' ').slice(-3).join(' ');
  const ctx = `${near} ${matched}`;
  let boost = 1;
  for (const [re, f] of BOOST) if (test(re, near)) { boost = f; break; }
  const high = /(^| )(ist |sind )?(sehr |extrem |ziemlich )?(hoch|groß|enorm|gewaltig|riesig|unbegrenzt|high)( |$)/.test(after);
  const low = /(^| )(sehr |extrem |ziemlich )?(niedrig|gering|klein|schwach|low|wenig)( |$)/.test(after);
  if (e.noun) {
    if (test(MIDDLE, ctx)) return 50;
    if (test(NONE, near)) return 50 - dev * 1.2;
    if (test(LITTLE, near) || low) dev = -dev;
    else if (!(test(MUCH, near) || high || boost > 1 || /(^| )(hat|haben|besitzt|besitzen|voller|mit|has|with|bekommt)( |$)/.test(near))) return null;
    return 50 + dev * boost;
  }
  if (test(MIDDLE, near)) return 50;
  if (test(SOFT_NEGATION, near)) return 50 - dev * 0.5;
  if (test(NEGATION, near)) return 50 - dev * 0.75;
  return 50 + dev * boost;
}

export function extractAttrs(scan: Scan, cls: Clauses[], src: string): Attrs[] {
  const out: Attrs[] = scan.people.map(() => ({ hits: new Map(), exact: new Map() }));
  scan.sents.forEach((s, si) => {
    const p = marked(s);
    const cl = cls[si];
    const tokIndex = (pos: number) => s.toks.indexOf(p.toks[tokenAt(p, pos)]);
    const used: [number, number][] = [];
    const free = (a: number, b: number) => used.every(([x, y]) => b <= x || a >= y);
    /** Wem gilt die Aussage, die bei Wort i..j steht? */
    const whom = (i: number, j: number): number[] => {
      for (let x = j + 1; x <= j + 3 && x < s.toks.length; x++) {
        if (/[,.;:]/.test(s.toks[x - 1].sep)) break;
        const m = s.ment[x];
        if (m && m.type !== 'poss') return m.p;
        // Nur weitere Beiwörter dürfen dazwischen stehen, kein neuer Artikel oder Besitzer
        if (/^(ihr\w*|sein\w*|mein\w*|der|die|das|den|dem|ein\w*)$/.test(s.toks[x].t) || !/^(und|aber|\p{L}+(e|er|es|en|em))$/u.test(s.toks[x].t)) break;
      }
      return cl.subj[i] ?? [];
    };
    const exact = (who: number[], field: string, value: number, text: string) => {
      for (const k of who) out[k]?.exact.set(field, { value: clamp(value), w: 1, text });
    };
    for (const m of p.text.matchAll(IQ)) {
      const q = quote(p, src, m.index, m.index + m[0].length);
      exact(whom(tokIndex(m.index), tokIndex(m.index + m[0].length - 1)), 'intelligence', 50 + (Number(m[1]) - 100) / 0.9, q);
      used.push([m.index, m.index + m[0].length]);
    }
    for (const { field, after, before } of NUMBER_RES) {
      for (const [re, noNum] of [[before, true], [after, false]] as const) {
        for (const m of p.text.matchAll(re)) {
          const a = m.index;
          const b = a + m[0].length;
          if (!free(a, b)) continue;
          let v = Number(m[1]);
          if (m[2] === '10') v *= 10;
          if (v > 100 || (noNum && !m[2] && !m[0].includes('%'))) continue;
          // „Mara, 15, …“ nach dem Wort ist ein Alter, keine Wertung
          exact(whom(tokIndex(a), tokIndex(b - 1)), field, v, quote(p, src, a, b));
          used.push([a, b]);
        }
      }
    }
    const found: { a: number; b: number; e: Entry; m: string }[] = [];
    for (const e of LEXICON) {
      e.re.lastIndex = 0; // matchAll beginnt sonst dort, wo die letzte Suche aufgehört hat
      for (const m of p.text.matchAll(e.re)) found.push({ a: m.index, b: m.index + m[0].length, e, m: m[0] });
    }
    found.sort((x, y) => x.a - y.a || y.b - x.b);
    for (const f of found) {
      if (!free(f.a, f.b)) continue;
      const rest = p.text.slice(f.b);
      // „böse auf ihn“, „ich liebe ihn“ sind keine Eigenschaften
      if (/^ (auf|zu) ‹/.test(rest) && /^(böse|bösen|sauer|wütend|stolz|neidisch|eifersüchtig)/.test(f.m)) continue;
      if (/^liebe/.test(f.m) && /^ (‹|zu |für |in )/.test(rest)) continue;
      // „will ein berühmter Musiker werden“ beschreibt einen Wunsch, keinen Zustand
      if (/(^| )(will|möchte|wants|dreams|träumt|hofft)( |$)/.test(p.text.slice(0, f.a)) && /(werden|become)( |$)/.test(p.text)) continue;
      used.push([f.a, f.b]);
      const i = tokenAt(p, f.a);
      const j = tokenAt(p, f.b - 1);
      const { before } = affix(s, cl, i, p);
      const { after } = affix(s, cl, j, p);
      const who = whom(s.toks.indexOf(p.toks[i]), s.toks.indexOf(p.toks[j]));
      if (!who.length) continue;
      const from = before.split(' ').slice(-2).join(' ');
      const start = from && (BOOST.some(([re]) => test(re, from)) || test(NEGATION, from) || test(MUCH, from) || test(LITTLE, from)) ? p.at[Math.max(0, i - 2)] : f.a;
      const text = quote(p, src, start, f.b);
      for (const fx of f.e.fx) {
        const v = modify(f.e, fx.target, f.m, before, after);
        if (v === null) continue;
        for (const k of who) {
          const list = out[k].hits.get(fx.field) ?? [];
          list.push({ value: clamp(v, TARGET_MIN, TARGET_MAX), w: fx.w, text });
          out[k].hits.set(fx.field, list);
        }
      }
    }
  });
  return out;
}

/** Mehrere Belege: Kernaussagen zählen mehr, starke Aussagen mehr als schwache. */
export function combine(list: Hit[], base = 50): { value: number; text: string } {
  const main = list.some((h) => h.w === 1) ? list.filter((h) => h.w === 1) : list;
  let sum = 0;
  let weight = 0;
  for (const h of main) { const w = h.w * (1 + Math.abs(h.value - base) / 25); sum += h.value * w; weight += w; }
  let v = sum / weight;
  // reine Nebenbedeutungen wirken nur teilweise
  if (main[0].w < 1) v = base + (v - base) * 0.65;
  return { value: clamp(v, TARGET_MIN, TARGET_MAX), text: [...new Set(main.map((h) => h.text))].slice(0, 3).join(', ') };
}
