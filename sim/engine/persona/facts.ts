/** Harte Angaben: Alter, Geld, Leiden, Tätigkeit, Ziele. */
import type { GoalKind, Occupation, PersonDraft } from '../types';
import { marked, tokenAt, type Clauses } from './clauses';
import type { Scan } from './detect';
import { num, quote, rx } from './text';

export interface Fact {
  age: number | null; ageText: string; klasse: number | null;
  money: number | null; moneyText: string; moneyExact: boolean; salary: number | null;
  occupation: Occupation | null; occText: string;
  jobTitle: string | null;
  conditions: PersonDraft['conditions'];
  goals: { kind: GoalKind; label: string; target: number | null }[];
  orientation: PersonDraft['orientation'] | null;
}

const AGE_WORDS: [RegExp, number][] = [
  [rx('baby|säugling|neugeboren~'), 1], [rx('kleinkind'), 3], [rx('grundschul*'), 8], [rx('teenager~|teenie|jugendlich~|pubertät|teenage'), 15],
  [rx('junge~ (frau|mann|erwachsene~)|young (man|woman)'), 24], [rx('mittleren alters|middle-aged|midlife*'), 47],
  [rx('rentner*|pensioniert~|in rente|im ruhestand|retired|greis*'), 71], [rx('uralt~'), 86], [rx('alt|alte|alter|alten|old|elderly|betagt~'), 68], [rx('jung|junge[rnms]|young'), 22],
];
const OCC: [RegExp, Occupation][] = ([
  ['arbeitslos~|ohne (job|arbeit)|hat keine arbeit|unemployed|bürgergeld|hartz|(hat|verlor) (seinen|ihren|den) job', 'unemployed'],
  ['im gefängnis|im knast|in haft|sitzt ein|inhaftiert~|in prison|in jail', 'prisoner'],
  ['rentner*|in rente|im ruhestand|pensioniert~|retired', 'retired'],
  ['studiert|studentin|student|an der uni|at university', 'student'],
  ['ausbildung|azubi|lehrling|auszubildende~|in der lehre|apprentice*', 'apprentice'],
  ['(geht|geht noch|kommt) .. (schule|klasse|gymnasium|grundschule|realschule|hauptschule|gesamtschule)|(goes to|in) .. school|schüler|schülerin|grundschüler*|gymnasiast*|pupil|(in|besucht) der \\d+ klasse|in der (schule|klasse)', 'pupil'],
  ['hausfrau|hausmann|zu hause bei den kindern|housewife|homemaker', 'homemaker'],
  ['selbstständig~|selbständig~|(eigene[ns]?|seine|ihre) (firma|unternehmen|laden|geschäft|betrieb|restaurant|praxis|werkstatt)|(besitzt|führt|leitet|gründet|hat)( \\w+){0,3} (eine|ein|einen) (\\w+ )?(bäckerei|metzgerei|kanzlei|hof|kneipe|bar|firma|unternehmen|konzern|laden|restaurant|betrieb)|self-employed|owns a', 'selfEmployed'],
  ['regiert|herrscht (über|mit)|auf dem thron|rules (the|a|over)', 'ruler'],
  ['kriminell~|dealt|verkauft drogen|mitglied .. (gang|mafia|bande)|in einer (gang|bande)', 'criminal'],
  ['arbeitet (als|bei|in|im|für)|works (as|at|for)|angestellt~|hat einen job', 'employed'],
] as [string, Occupation][]).map(([p, o]) => [rx(p), o]);

const CONDITIONS: [RegExp, string, string, number][] = ([
  ['depression(en)?|depressiv~|depressed', 'depression', 'Depression', 60], ['burn-?out|ausgebrannt~|burned out|burnt out', 'burnout', 'Burnout', 55],
  ['krebs|tumor|cancer|leukämie', 'cancer', 'Krebs', 60], ['diabet*|zuckerkrank~', 'diabetes', 'Diabetes', 35], ['asthma*', 'asthma', 'Asthma', 30],
  ['adhs|adhd|ads', 'adhd', 'ADHS', 45], ['angststörung|panikattacken|anxiety disorder', 'anxiety', 'Angststörung', 55], ['herzkrank~|herzprobleme|herzinfarkt|heart disease', 'heart', 'Herzkrankheit', 55],
  ['alkoholiker*|alkoholsucht|alkoholabhängig~|alcoholic|säufer|trinkt (zu |sehr |extrem )?viel', 'alcoholism', 'Alkoholsucht', 60], ['drogenabhängig~|drogensucht|junkie|drug addict', 'drugs', 'Drogensucht', 65],
  ['spielsucht|spielsüchtig~', 'gambling', 'Spielsucht', 55], ['rollstuhl|querschnittsgelähmt~|wheelchair', 'disability', 'Körperliche Behinderung', 55],
  ['autist*|autismus|asperger', 'autism', 'Autismus', 35], ['trauma~|traumatisiert~|ptbs|ptsd', 'trauma', 'Trauma', 55], ['magersucht|magersüchtig~|essstörung|bulimie', 'eating', 'Essstörung', 55],
  ['todkrank~|unheilbar (krank)?|terminally ill', 'terminal', 'Schwere Krankheit', 85],
] as [string, string, string, number][]).map(([p, k, l, s]) => [rx(p), k, l, s]);

const GOALS: [RegExp, GoalKind][] = ([
  ['stürzen|sturz|umstürzen|revolution|overthrow', 'overthrow'], ['rächen|rache|heimzahlen|revenge', 'revenge'], ['versöhn*|wiedergutmachen|reconcile', 'reconcile'],
  ['fliehen|flucht|entkommen|abhauen|weg von|raus aus|ausbrechen|befreien|escape|get away|get out', 'escape'], ['frei sein|freiheit|unabhängig|auf eigenen beinen|free', 'freedom'],
  ['an der macht bleiben|macht (behalten|erhalten|sichern)|keep power', 'keepPower'], ['macht|herrschen|herrscher|könig|königin|kanzler*|präsident*|bürgermeister*|die welt beherrschen|alle kontrollieren|power|rule', 'gainPower'],
  ['reich|geld|millionär*|wohlstand|rich|money', 'wealth'], ['berühmt|star|anerkennung|bekannt werden|respekt|famous|recognition', 'recognition'],
  ['abitur|abi|studieren|studium|abschluss|bessere noten|gute noten|versetzt|graduate|study', 'education'], ['heiraten|kinder|familie|baby|family|married', 'family'],
  ['liebe|verlieben|partnerin|partner|freundin finden|love|girlfriend|boyfriend', 'love'], ['freunde|dazugehören|friends', 'friendship'],
  ['gesund|abnehmen|sport|clean werden|aufhören zu (trinken|rauchen)|healthy', 'health'], ['gerechtigkeit|wahrheit|auffliegen|entlarven|anzeigen|justice', 'justice'],
  ['malen|schreiben|buch|roman|musik|band|kunst|singen|paint|write|music', 'creative'], ['werden|karriere|befördert|beförderung|chef|firma|ärztin|arzt|anwalt|anwältin|career|become', 'career'],
] as [string, GoalKind][]).map(([p, k]) => [rx(p), k]);
const WANT = /(^|\s)(will|möchte|moechte|wil|wünscht sich|träumt davon|traeumt davon|träumt von|plant|hofft|sehnt sich nach|ziel(?: ist| ist es)?:?|wants?(?: to)?|dreams of|hopes to)(?=\s|:)/i;

const RICH: [RegExp, number][] = ([
  ['milliardär*|billionaire', 500000000], ['steinreich~|superreich~|stinkreich~|millionär*|multimillionär*|millionaire|unfassbar reich~|extrem reich~', 5000000], ['sehr reich~|very rich', 1500000],
  ['reich|reiche|reicher|reichen|reiches|vermögend~|wohlhabend~|rich|wealthy|viel geld|geld wie heu', 600000],
  ['bettelarm~|obdachlos~|mittellos~|auf der straße lebt|homeless', 0], ['arm|arme|armer|armen|armes|kein geld|wenig geld|knapp bei kasse|poor|broke|pleite|sozialhilfe|bürgergeld', 300],
  ['(hoch )?verschuldet~|schulden|in debt|debts', -20000],
] as [string, number][]).map(([p, v]) => [rx(p), v]);

const blank = (): Fact => ({ age: null, ageText: '', klasse: null, money: null, moneyText: '', moneyExact: false, salary: null, occupation: null, occText: '', jobTitle: null, conditions: [], goals: [], orientation: null });

export function extractFacts(scan: Scan, cls: Clauses[], src: string): Fact[] {
  const out = scan.people.map(blank);
  scan.sents.forEach((s, si) => {
    const p = marked(s);
    const subjAt = (pos: number) => cls[si].subj[s.toks.indexOf(p.toks[tokenAt(p, pos)])] ?? [];
    const each = (pos: number, fn: (f: Fact) => void) => { for (const k of subjAt(pos)) if (out[k]) fn(out[k]); };
    const setAge = (who: number[], age: number, text: string, sure = false) => {
      for (const k of who) if (out[k] && (sure || out[k].age === null) && age >= 0 && age <= 110) { out[k].age = age; out[k].ageText = text; }
    };
    // Zahlen, die ein Alter meinen
    s.toks.forEach((k, i) => {
      const prev = s.toks[i - 1];
      const next = s.toks[i + 1];
      const near = s.ment.slice(i + 1, i + 4).find((m) => m && m.type !== 'poss');
      let m = /^(\d+)-jährig$/.exec(k.t);
      if (m) return setAge(near?.p ?? cls[si].subj[i] ?? [], Number(m[1]), `„${k.o}“`, true);
      m = /^(\d{1,3})$/.exec(k.t);
      const klasse = (next && /^(klasse|klässler|klaessler|jahrgangsstufe|grade)/.test(next.t)) || (prev && /^(klasse|grade|stufe)$/.test(prev.t));
      const suffixed = /^(\d+)[a-g]$/.exec(k.t);
      if ((m && klasse) || (suffixed && prev && /^(klasse|in|die|der)$/.test(prev.t))) {
        const n = Number((m ?? suffixed)![1]);
        if (n >= 1 && n <= 13) for (const x of cls[si].subj[i] ?? []) if (out[x]) { out[x].klasse = n; out[x].occupation ??= 'pupil'; out[x].occText ||= `„${n}. Klasse“`; }
        return;
      }
      if (!m) return;
      const v = Number(m[1]);
      if (next && /^(jahre?n?|j|years?|yo)$/.test(next.t) && !/^(seit|vor|für|nach|in|alle)$/.test(prev?.t ?? '') && !/^(lang|verheiratet|zusammen|her|später)$/.test(s.toks[i + 2]?.t ?? '')) return setAge(cls[si].subj[i] ?? [], v, `„${k.o} ${next.o}“`, true);
      const listed = /^\s*,/.test(k.sep);
      if (v < 1 || v > 105 || (next && !listed && /^(aus|von|prozent|punkte|euro|kinder|mitarbeiter|schüler|\/)$/.test(next.t)) || /^\s*[/%€]/.test(k.sep)) return;
      if (prev && /^(alter|age|aged|ist|is|bin|mit|gerade|jetzt|fast|erst|schon)$/.test(prev.t) && (!next || listed || /^(und|alt|jahre|aber|geworden)$/.test(next.t) || /^\s*[,.;)!?\n]/.test(k.sep) || k.sep === '')) {
        if (prev.t === 'mit' && next && !/^(alt|jahren)$/.test(next.t) && !/^\s*[,.)]/.test(k.sep)) return;
        return setAge(cls[si].subj[i] ?? [], v, `„${prev.o} ${k.o}“`, true);
      }
      // „… ein ganz normaler Junge, 15, …“
      if (v >= 3 && /,\s*$/.test(s.toks[i - 1]?.sep ?? '') && /^\s*,/.test(k.sep)) setAge(cls[si].subj[i] ?? [], v, `„${k.o}“`);
      // „Mara, 15, …“ und „Vater Klaus (45)“
      let j = i - 1;
      while (j >= 0 && s.skip[j]) j--;
      if (j >= 0 && s.ment[j] && /[,(]\s*$/.test(s.toks[i - 1].sep) && /^\s*([,).;\n]|$)/.test(k.sep)) setAge(s.ment[j]!.p, v, `„${k.o}“`, true);
    });
    for (const [re, age] of AGE_WORDS) {
      const m = re.exec(p.text);
      if (!m) continue;
      const tok = s.toks.indexOf(p.toks[tokenAt(p, m.index)]);
      const near = s.ment.slice(tok, tok + 3).find((x) => x && x.type !== 'poss');
      if (age === 22 && /^junge[rns]?$/.test(s.toks[tok].t) && s.toks[tok].cap) { setAge(near?.p ?? subjAt(m.index), 11, `„${s.toks[tok].o}“`); continue; }
      setAge(/^(jung|alt)/.test(m[0]) && near ? near.p : subjAt(m.index), age, quote(p, src, m.index, m.index + m[0].length));
    }
    for (const [re, occ] of OCC) {
      const m = re.exec(p.text);
      if (m) each(m.index, (f) => { if (!f.occupation) { f.occupation = occ; f.occText = quote(p, src, m.index, m.index + m[0].length); } });
    }
    for (const [re, key, label, sev] of CONDITIONS) {
      const m = re.exec(p.text);
      if (!m || /(^| )(kein|keine|nicht|not|no) $/.test(p.text.slice(0, m.index))) continue;
      each(m.index, (f) => { if (!f.conditions.some((c) => c.key === key)) f.conditions.push({ key, label, severity: sev }); });
    }
    // Geld
    for (const m of p.text.matchAll(/(\d[\d.,]*)( k| tsd| tausend| mio\.?| million(?:en)?| milliarden?| mrd)?( euro| eur| dollar)/g)) {
      const unit = m[2]?.trim() ?? '';
      const v = num(m[1]) * (/^(k|tsd|tausend)$/.test(unit) ? 1e3 : /^mi/.test(unit) && unit !== 'mrd' ? 1e6 : /^(milliard|mrd)/.test(unit) ? 1e9 : 1);
      const around = p.text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 20);
      const q = quote(p, src, m.index, m.index + m[0].length);
      if (/verdien|gehalt|einkommen|im monat|pro monat|monatlich|earns|salary/.test(around)) each(m.index, (f) => { f.salary = v; });
      else each(m.index, (f) => { f.money = /schulden|debt/.test(around) ? -v : v; f.moneyText = q; f.moneyExact = true; });
    }
    for (const [re, v] of RICH) {
      const m = re.exec(p.text);
      if (!m) continue;
      const word = s.toks[s.toks.indexOf(p.toks[tokenAt(p, m.index)])];
      // „der Arm“, „das Reich“ sind keine Vermögensangaben
      if (/^(arm|reich)/.test(m[0]) && word.cap && !word.first) continue;
      const neg = /(^| )(nicht|kein|keine|not) (\w+ )?$/.test(p.text.slice(0, m.index));
      each(m.index, (f) => { if (f.money === null) { f.money = neg ? 8000 : v; f.moneyText = quote(p, src, m.index, m.index + m[0].length); } });
    }
    const homo = /(^| )(schwul|lesbisch|gay|lesbian|homosexuell)/.exec(p.text);
    if (homo) each(homo.index + homo[1].length, (f) => { f.orientation = 'homo'; });
    const other = /(^| )(bisexuell|bisexual|asexuell|asexual)/.exec(p.text);
    if (other) each(other.index + other[1].length, (f) => { f.orientation = other[2].startsWith('b') ? 'bi' : 'ace'; });
    // Ziele
    if (!s.toks.length) return;
    const raw = src.slice(s.toks[0].s, s.toks[s.toks.length - 1].e);
    const w = WANT.exec(raw);
    if (w) {
      const at = s.toks[0].s + w.index + w[1].length;
      const i = Math.max(0, s.toks.findIndex((k) => k.s >= at));
      const rest = src.slice(at + w[2].length, s.toks[s.toks.length - 1].e).replace(/^(\s*(aber|auch|heimlich|unbedingt|endlich|jetzt|nur|eigentlich|later|to)\b)+/i, '').split(/[;\n]| aber | und (?=er |sie )| weil | but /)[0].replace(/^[\s:,]+/, '').replace(/\s+/g, ' ').trim();
      const hit = GOALS.find(([re]) => re.test(rest.toLowerCase()));
      if (rest.length > 2 && !/^(nicht|keine?|nichts|not)\b/i.test(rest)) {
        const target = s.ment.slice(i + 1).find((m) => m && m.type !== 'poss' && m.p[0] !== cls[si].subj[i]?.[0])?.p[0] ?? null;
        const verb = /^wants|^dreams|^hopes/i.test(w[2]) ? w[2] : /^(träumt|traeumt)/i.test(w[2]) ? 'Träumt davon,' : /^ziel/i.test(w[2]) ? 'Ziel:' : /^hofft/i.test(w[2]) ? 'Hofft:' : /^plant/i.test(w[2]) ? 'Plant:' : /nach$/.test(w[2]) ? 'Sehnt sich nach' : 'Will';
        for (const k of cls[si].subj[i] ?? []) out[k]?.goals.push({ kind: hit?.[1] ?? 'custom', label: `${verb} ${rest}`.slice(0, 90), target });
      }
    }
  });
  return out;
}
