/** Textgrundlagen: Zerlegen in Wörter und Sätze, Tippfehler, Mustersprache für das Lexikon. */

export interface Tok {
  o: string; // Original
  t: string; // klein, normalisiert
  s: number; e: number; // Position im Originaltext
  cap: boolean; // großgeschrieben
  sep: string; // Zeichen bis zum nächsten Wort
  first: boolean; // erstes Wort des Satzes
}

/** Abkürzungen, nach denen ein Punkt keinen Satz beendet. */
const ABBREV = new Set(['dr', 'prof', 'z', 'b', 'ca', 'bzw', 'st', 'mr', 'mrs', 'ms', 'd', 'h', 'u', 'a', 'j', 'evtl', 'ggf', 'nr', 'inkl', 'mio', 'mrd', 'jr', 'hr', 'fr', 'dipl', 'ing', 'vs']);
const NUMBER_WORDS: Record<string, string> = {
  zwei: '2', drei: '3', vier: '4', fünf: '5', fuenf: '5', sechs: '6', sieben: '7', acht: '8', neun: '9', zehn: '10', elf: '11', zwölf: '12', zwoelf: '12', dreizehn: '13', vierzehn: '14',
  fünfzehn: '15', sechzehn: '16', siebzehn: '17', achtzehn: '18', neunzehn: '19', zwanzig: '20', dreißig: '30', dreissig: '30', vierzig: '40', fünfzig: '50', sechzig: '60', siebzig: '70', achtzig: '80',
  neunzig: '90', hundert: '100', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15',
  sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19', twenty: '20', thirty: '30', forty: '40', fifty: '50',
};
const UNITS: Record<string, number> = { ein: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };

/** Häufige, oft falsch geschriebene Wörter. Abgleich nur bei kleinem Abstand und gleichem Anfangsbuchstaben. */
const VOCAB = `intelligent intelligenz selbstbewusst selbstbewusstsein manipulativ ehrgeizig ehrgeiz schüchtern freundlich hilfsbereit aggressiv arrogant egoistisch ängstlich
charismatisch gewissenhaft verantwortungsvoll impulsiv sensibel einfühlsam zuverlässig diszipliniert rücksichtslos unterdrückt unterdrücken verheiratet befreundet arbeitslos fleißig fleissig schülerin
schüler gymnasium freundin schwester lehrerin direktorin direktor geschäftsführer geschäftsführerin königin depressiv depression alkoholiker alkoholikerin krankenschwester mitschüler mitschülerin
gefängnis unfassbar unglaublich extrem durchschnittlich grausam brutal skrupellos machthungrig vermögen vermögend überfordert gestresst erfolgreich attraktiv kriminell rebellisch misstrauisch
eifersüchtig narzisstisch introvertiert extrovertiert psychopath professor ingenieur ingenieurin verkäufer verkäuferin polizist polizistin beziehung schikaniert gemobbt mobbt hochbegabt begabt`.split(/\s+/);
const VOCAB_SET = new Set(VOCAB);

/** Damerau-Levenshtein mit Abbruch über `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let pp: number[] = [];
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      c[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    pp = p;
    p = c;
  }
  return p[b.length];
}
const ENDINGS = ['', 'e', 'er', 'es', 'en', 'em', 'n', 's', 'in'];
function correct(t: string): string {
  if (t.length < 7 || VOCAB_SET.has(t) || /\d/.test(t)) return t;
  // gebeugte Formen bekannter Wörter sind keine Fehler
  for (const e of ENDINGS) if (e && t.endsWith(e) && VOCAB_SET.has(t.slice(0, -e.length))) return t;
  const max = t.length >= 10 ? 2 : 1;
  let best = t;
  let bd = max + 1;
  for (const v of VOCAB) {
    if (v.length < 7 || v[0] !== t[0]) continue;
    for (const e of ENDINGS) {
      const d = distance(t, v + e, max);
      if (d < bd) { bd = d; best = v + e; }
    }
  }
  return best;
}
function numberWord(t: string): string {
  if (NUMBER_WORDS[t]) return NUMBER_WORDS[t];
  const m = /^(ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun)und(zwanzig|dreißig|dreissig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig)$/.exec(t);
  return m ? String(UNITS[m[1]] + Number(NUMBER_WORDS[m[2]])) : t;
}

const TOKEN = /\d+\s?-?\s?(?:jährig|jaehrig|jahrig)\p{L}*|\p{L}+(?:jährig|jaehrig)\p{L}*|\d+[- ]years?[- ]old|\d+[a-g](?![\p{L}\d])|\d+(?:[.,]\d+)*|\p{L}(?:[\p{L}'’\-\u00ad]*\p{L})?/gu;

/** Zerlegt in Sätze aus Wörtern. Überlange Texte werden gekürzt, damit die Oberfläche flüssig bleibt. */
export const MAX_TEXT = 40000;
export function sentences(text: string): Tok[][] {
  const src = text.slice(0, MAX_TEXT);
  const all: Tok[] = [];
  for (const m of src.matchAll(TOKEN)) {
    const o = m[0];
    let t = o.toLowerCase().replace(/’/g, "'").replace(/\u00ad/g, '').normalize('NFC');
    const aged = /^(\d+|\p{L}+?)\s?-?\s?(?:jährig|jaehrig|jahrig|years?)/u.exec(t) ?? /^(\d+)[- ]years?/.exec(t);
    if (aged && /\d/.test(numberWord(aged[1]))) t = `${numberWord(aged[1])}-jährig`;
    else t = correct(numberWord(t));
    all.push({ o, t, s: m.index, e: m.index + o.length, cap: /^\p{Lu}/u.test(o), sep: '', first: false });
  }
  const out: Tok[][] = [];
  let cur: Tok[] = [];
  for (let i = 0; i < all.length; i++) {
    const k = all[i];
    const n = all[i + 1];
    k.sep = src.slice(k.e, n ? n.s : src.length);
    k.first = cur.length === 0;
    cur.push(k);
    const dot = /[.!?…\n;]/.test(k.sep);
    const soft = /^\.\s*$/.test(k.sep) && !/\n/.test(k.sep) && !!n
      && ((/^\d+$/.test(k.t) && (/^\p{Ll}/u.test(n.o) || /^(Klasse|Klässler|Jahrgang|Stufe|Schuljahr|Semester|Lebensjahr|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)/.test(n.o))) || ABBREV.has(k.t));
    if (dot && !soft) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

/**
 * Mustersprache: `~` Beugung und Steigerung, `*` beliebige Buchstaben, ` .. ` bis zu drei Wörter Lücke, `|` Alternativen, `(…)` Gruppen.
 * Umlaute dürfen als ae/oe/ue oder ohne Punkte geschrieben sein (außer in Wörtern, die dann etwas anderes bedeuten).
 */
const L = 'a-zäöüßéèáó0-9';
const STRICT = /schön|drück|fördert|hätte|würde/g;
export function rx(src: string, flags = ''): RegExp {
  const hold: string[] = [];
  const body = src
    .replace(STRICT, (m) => { hold.push(m.replace(/ö/g, '(?:ö|oe)').replace(/ü/g, '(?:ü|ue)').replace(/ä/g, '(?:ä|ae)')); return `§${hold.length - 1}¶`; })
    .replace(/ä/g, '(?:ä|ae|a)').replace(/ö/g, '(?:ö|oe|o)').replace(/ü/g, '(?:ü|ue|u)').replace(/ss|ß/g, '(?:ß|ss)')
    .replace(/~/g, '(?:e[rnms]?|ste[rnms]?|este[rnms]?|ere[rnms]?)?')
    .replace(/ \.\. /g, '(?: [^ ]+){0,3} ')
    .replace(/(?<!\.)\*/g, `[${L}]*`)
    .replace(/§(\d+)¶/g, (_, i: string) => hold[Number(i)]);
  return new RegExp(`(?<![${L}])(?:${body})(?![${L}])`, flags);
}

/** Textstück aus Wörtern mit Rückweg in den Originaltext. */
export interface Piece { text: string; toks: Tok[]; at: number[] }
export function piece(toks: Tok[], sub?: (t: Tok) => string | null): Piece {
  let text = '';
  const at: number[] = [];
  const kept: Tok[] = [];
  for (const k of toks) {
    const w = sub ? sub(k) : k.t;
    if (w === null) continue;
    if (text) text += ' ';
    at.push(text.length);
    kept.push(k);
    text += w;
    if (/^\s*\//.test(k.sep)) text += ' /';
    if (/^\s*%/.test(k.sep)) text += ' %';
    if (/^\s*[€$]/.test(k.sep)) text += ' euro';
  }
  return { text, toks: kept, at };
}
/** Originalzitat für die Zeichen from..to eines Textstücks. */
export function quote(p: Piece, src: string, from: number, to: number): string {
  let a = 0;
  let b = 0;
  for (let i = 0; i < p.at.length; i++) { if (p.at[i] <= from) a = i; if (p.at[i] < to) b = i; }
  if (!p.toks[a]) return '';
  const q = src.slice(p.toks[a].s, p.toks[Math.max(a, b)].e).replace(/\s+/g, ' ').trim();
  return `„${q.length > 90 ? `${q.slice(0, 88)}…` : q}“`;
}
/** Zahl in deutscher oder englischer Schreibweise. */
export function num(s: string): number {
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''));
  return Number(s.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.'));
}
