/** Personen finden: Namen, unbenannte Rollen, Pronomen. Ergebnis: jedes Wort, das eine Person meint, ist markiert. */
import type { Gender, RelationKind } from '../types';
import { genitiveBase, isFirstName, isNounWord, isSafeLowerName, isSurname, nameGender } from './names';
import { LEXICON } from './lexicon';
import { findRole, pluralRole, type Role } from './roles';
import { sentences, type Tok } from './text';

export interface Found {
  first: string; // '' = noch unbenannt
  surname: string;
  title: string; // „König“, „Frau“
  gender: Gender | null;
  roles: Role[];
  /** Bezugsmensch je Rolle (für das Alter) */
  owner: number | null;
  sents: Set<number>;
  narrator: boolean;
  /** Schlüssel einer schon vorhandenen Person */
  external?: string;
}
export interface Mention { p: number[]; type: 'name' | 'role' | 'pron' | 'poss' }
export interface Sent { toks: Tok[]; ment: (Mention | null)[]; skip: boolean[] }
/** b ist für a: kind */
export interface Link { a: number; b: number; kind: RelationKind; best?: boolean; note: string }
export interface Scan { people: Found[]; sents: Sent[]; links: Link[] }

const DET = /^(ein|eine|einen|einem|einer|eines|der|die|das|den|dem|des|a|an|the|dieser|diese|diesen|diesem|einziger|einzige)$/;
const INDEF = /^(ein|eine|einen|einem|einer|eines|a|an)$/;
const POSS = /^(mein|dein|sein|ihr|my|his|her|their|dessen|deren)(e|en|em|er|es)?$/;
const COPULA = /^(ist|war|bin|sei|wird|wurde|bleibt|als|is|was|am|as|namens|sind|waren)$/;
const PREP = /^(von|vom|mit|in|über|vor|auf|an|für|gegen|zu|bei|unter|of|with|to|for)$/;
const NAME_VERB = /^(ist|hat|war|will|möchte|liebt|hasst|geht|arbeitet|lebt|wohnt|kann|hatte|studiert|wird|und|mag|kennt|is|has|was|wants|loves|hates|works|lives|muss|macht|fühlt|spielt|leitet|besitzt|regiert|herrscht|mobbt|unterdrückt|leidet|träumt)$/;
const NOT_NAME = new Set(`gleichzeitig zusätzlich außerdem dazu meine mein niemand alles ich du er sie es wir ihr man mir mich ihm ihn ihnen der die das den dem ein eine einer und oder aber doch denn weil wenn als wie auch noch nur schon sehr nicht kein mit von in an auf zu bei aus für gegen ohne um bis seit vor nach über unter alle beide jeder jemand niemand sein seine ihre mein meine dann da dort hier jetzt heute früher später oft immer nie manchmal eigentlich außerdem trotzdem so gerade ganz was wer wo warum dies diese dieser jedoch obwohl während seitdem danach davor zwar nämlich sogar bloß einfach halt eben mal total echt voll mega super he she they it the a an and but or his her their my is was has had there this that when because if jeden jede name alter hallo bitte erstelle erstell mach simuliere gib neue neuer neues person personen charakter figur`.split(' '));

const looksAdjective = (t: string) => LEXICON.some((e) => { e.re.lastIndex = 0; const m = e.re.exec(t); e.re.lastIndex = 0; return !!m && m[0] === t; });
const comma = (k: Tok | undefined) => !!k && /[,(–:]|\s-\s/.test(k.sep);

/** Ist das Wort an dieser Stelle ein Eigenname? */
function asName(ts: Tok[], i: number, known: Set<string>): string | null {
  const k = ts[i];
  const t = k.t;
  if (NOT_NAME.has(t) || /\d/.test(t) || t.length < 2) return null;
  const gen = genitiveBase(t);
  const next = ts[i + 1];
  const prev = ts[i - 1];
  if (known.has(t)) return t;
  if (gen && (known.has(gen) || (isFirstName(gen) && !isFirstName(t)))) return gen;
  if (isFirstName(t)) {
    if (k.cap) return /^(will|may|mark|art|bill)$/.test(t) && !(next && NAME_VERB.test(next.t)) && !comma(k) ? null : t;
    return isSafeLowerName(t) ? t : null;
  }
  if (!k.cap) return null;
  if (prev && /^(heißt|heisst|heißen|namens|name|named|called|nennen|genannt)$/.test(prev.t)) return t;
  if (prev && /^(dr|prof|könig|königin|kaiser|lord|lady|prinz|prinzessin|onkel|tante|oma|opa|diktator|diktatorin|warlord|graf|gräfin|fürst|captain|kapitän|general|kommissar)$/.test(prev.t) && !findRole(t, true) && !isNounWord(t) && !looksAdjective(t)) return t;
  if (findRole(t, true) || pluralRole(t) || isNounWord(t) || looksAdjective(t)) return null;
  if (prev && (DET.test(prev.t) || POSS.test(prev.t) || PREP.test(prev.t)) && !(PREP.test(prev.t) && known.size > 0 && /^(von|mit|of|with)$/.test(prev.t))) return null;
  // unbekannter Name nur mit deutlichem Zusammenhang
  if (k.first && next && (NAME_VERB.test(next.t) || (comma(k) && /^(\d|ein|eine|der|die)/.test(next.t)))) return t;
  if (comma(k) && next && /^\d{1,3}$/.test(next.t)) return t;
  return null;
}

export function scan(text: string, existing: { key: string; name: string }[] = []): Scan {
  const sents: Sent[] = sentences(text).map((toks) => ({ toks, ment: toks.map(() => null), skip: toks.map(() => false) }));
  const people: Found[] = [];
  const links: Link[] = [];
  const known = new Set<string>();
  const make = (o: Partial<Found>): number => {
    people.push({ first: '', surname: '', title: '', gender: null, roles: [], owner: null, sents: new Set(), narrator: false, ...o });
    return people.length - 1;
  };
  const byName = new Map<string, number>();
  const ext = new Map(existing.map((e) => [e.name.split(/\s+/)[0].toLowerCase(), e]));
  for (const n of ext.keys()) known.add(n);
  const display = (t: string, k: Tok) => {
    const o = k.o.toLowerCase().startsWith(t) ? k.o.slice(0, t.length) : t;
    return o.replace(/^./, (c) => c.toUpperCase());
  };
  const named = (t: string, k: Tok): number => {
    let p = byName.get(t);
    if (p === undefined) {
      const e = ext.get(t);
      p = make({ first: e ? e.name.split(/\s+/)[0] : display(t, k), gender: nameGender(t), external: e?.key });
      byName.set(t, p);
      known.add(t);
    }
    return p;
  };
  // Erste Runde: alle sicheren Namen sammeln, damit spätere und frühere Nennungen zusammenfinden
  for (const s of sents) s.toks.forEach((_, i) => { const n = asName(s.toks, i, known); if (n) known.add(n); });

  const mates = new Map<number, number>();
  // Zweite Runde in Lesereihenfolge
  let last: number[] = []; // zuletzt genannte Personen, neueste hinten
  const touch = (p: number, si: number) => {
    last = last.filter((x) => x !== p);
    last.push(p);
    people[p].sents.add(si);
  };
  let subject: number | null = null;
  const recent = (g: Gender, not?: number) => {
    if (subject !== null && subject !== not && people[subject].gender === g) return subject;
    for (let i = last.length - 1; i >= 0; i--) if (last[i] !== not && people[last[i]].gender === g) return last[i];
    for (let i = last.length - 1; i >= 0; i--) if (last[i] !== not && people[last[i]].gender === null) { people[last[i]].gender = g; return last[i]; }
    return null;
  };
  let narrator: number | null = null;
  const me = () => (narrator ??= make({ narrator: true }));

  sents.forEach((s, si) => {
    const ts = s.toks;
    let sentSubject: number | null = null;
    let pending: { role: Role; owner: number | null } | null = null; // Aufzählung „Kinder: A, B und C“
    let clauseSubject: number | undefined;
    let titled: { role: Role; of: number | null; note: string } | null = null; // „der Direktor Herr Braun“
    const set = (i: number, p: number[], type: Mention['type']) => {
      s.ment[i] = { p, type };
      for (const x of p) touch(x, si);
      if (type !== 'poss' && sentSubject === null && !PREP.test(ts[i - 1]?.t ?? '') && !/^(ihn|ihm|ihnen|him|them)$/.test(ts[i].t)) { sentSubject = p[0]; subject = p[0]; clauseSubject ??= p[0]; }
    };
    const give = (p: number, role: Role, owner: number | null, note: string) => {
      const P = people[p];
      P.roles.push(role);
      P.gender ??= role.gender;
      if (owner !== null && owner !== p) {
        P.owner ??= owner;
        let kind = role.kind;
        const near = note.toLowerCase();
        if (kind === 'friend' && /\b(beste[rn]?|best)\b/.test(near)) kind = 'bestFriend';
        else if (kind === 'friend' && /^(ihr|sein|mein|her|his|my)e?n? (freund|freundin|friend)/.test(near) && role.gender !== people[owner].gender) kind = 'partner';
        if (kind) links.push({ a: owner, b: p, kind, note });
      }
    };
    /** Wer ist mit „sein/ihr …“ oder „Maras …“ gemeint? */
    const ownerAt = (i: number): { owner: number | null; det: number } => {
      for (let j = i - 1; j >= Math.max(0, i - 4); j--) {
        const w = ts[j].t;
        if (/[.,;:]/.test(ts[j].sep)) break;
        const m = s.ment[j];
        if (m && m.type === 'poss') return { owner: m.p[0], det: j };
        if (m && m.type === 'name' && genitiveBase(w)) return { owner: m.p[0], det: j };
        if (POSS.test(w) || DET.test(w)) return { owner: null, det: j };
        if (m) break;
      }
      return { owner: null, det: -1 };
    };

    for (let i = 0; i < ts.length; i++) {
      if (s.skip[i]) continue;
      const k = ts[i];
      const t = k.t;
      const prev = ts[i - 1];
      const next = ts[i + 1];
      if (prev && /[,;:]/.test(prev.sep)) clauseSubject = undefined;

      // Pronomen
      if (/^(ich|mir|mich|i)$/.test(t) && (t !== 'i' || k.o === 'I')) { set(i, [me()], 'pron'); continue; }
      if (/^(mein|meine|meinen|meinem|meiner|my)$/.test(t)) { set(i, [me()], 'poss'); continue; }
      const plural = /^(sie|they|beide)$/.test(t) && !!(next && /^(sind|haben|waren|hatten|are|have|were|beide|sich)$/.test(next.t));
      if (plural || /^(beide|beiden|they)$/.test(t)) {
        if (last.length >= 2 && !s.ment.slice(0, i).some((m) => m && m.type === 'name')) set(i, last.slice(-2), 'pron');
        continue;
      }
      let g: Gender | null = null;
      let poss = false;
      if (/^(er|ihn|ihm|he|him)$/.test(t)) g = 'male';
      else if (/^(sein|seine|seinen|seinem|seiner|seines|his|dessen)$/.test(t) && !(t === 'sein' && (!next || !next.cap))) { g = 'male'; poss = true; }
      else if (/^(ihre|ihren|ihrem|ihrer|ihres|her|deren)$/.test(t)) { g = 'female'; poss = true; }
      else if (t === 'ihr') { g = 'female'; poss = !!next && (next.cap || !!findRole(next.t, false) || !!findRole(ts[i + 2]?.t ?? '', !!ts[i + 2]?.cap)); }
      else if (/^(sie|she)$/.test(t)) g = 'female';
      if (g) {
        let p = /^(ihn|ihm|him)$/.test(t) || (t === 'ihr' && !poss) ? (recent(g, clauseSubject) ?? recent(g)) : recent(g);
        if (p === null && !(people.length && (poss || t === 'sie'))) p = make({ gender: g });
        if (p === null && poss) p = last[last.length - 1] ?? make({ gender: g });
        if (p !== null) set(i, [p], poss ? 'poss' : 'pron');
        continue;
      }

      // Name
      const n = asName(ts, i, known);
      if (n) {
        const p = named(n, k);
        const P = people[p];
        const genitive = n !== t && !!next && (!!findRole(next.t, next.cap) || !!pluralRole(next.t) || isNounWord(next.t) || !!findRole(ts[i + 2]?.t ?? '', !!ts[i + 2]?.cap));
        set(i, [p], genitive ? 'poss' : 'name');
        if (ts.some((x) => /^(verheiratet|married)$/.test(x.t))) {
          const other = [...last].reverse().find((x) => x !== p && s.ment.some((m) => m?.p.includes(x)));
          if (other !== undefined) { mates.set(p, other); mates.set(other, p); }
        }
        if (pending && (comma(prev) || pluralRole(prev?.t ?? '') || /^(und|and|namens|heißen|heisst|sind)$/.test(prev?.t ?? '') || /:/.test(prev?.sep ?? ''))) give(p, { ...pending.role, plural: false }, pending.owner, k.o);
        // Nachname direkt dahinter
        if (next && next.cap && /^\s+$/.test(k.sep) && (isSurname(next.t) || (!isNounWord(next.t) && !findRole(next.t, true) && !isFirstName(next.t) && !NOT_NAME.has(next.t) && !looksAdjective(next.t) && !NAME_VERB.test(next.t) && /^\p{Lu}\p{Ll}+/u.test(next.o) && (!ts[i + 2] || NAME_VERB.test(ts[i + 2].t))))) {
          P.surname ||= next.o;
          s.skip[i + 1] = true;
        }
        continue;
      }

      // Herr / Frau Nachname
      if (/^(herr|herrn|frau|mr|mrs|ms)$/.test(t) && k.cap && next && next.cap && !isFirstName(next.t) && !findRole(next.t, true) && (isSurname(next.t) || (!isNounWord(next.t) && !looksAdjective(next.t) && !NOT_NAME.has(next.t)))) {
        const key = `${t.startsWith('h') || t === 'mr' ? 'm' : 'f'}:${next.t}`;
        let p = byName.get(key) ?? people.findIndex((x) => x.surname.toLowerCase() === next.t && x.gender === (key[0] === 'm' ? 'male' : 'female'));
        if (p < 0) p = make({ surname: next.o, title: k.o.replace(/n$/, ''), gender: key[0] === 'm' ? 'male' : 'female' });
        byName.set(key, p);
        set(i, [p], 'name');
        s.skip[i + 1] = true;
        if (titled) give(p, titled.role, titled.of, titled.note);
        titled = null;
        continue;
      }

      // Rollen
      const many = k.cap || /^(eltern|kinder|geschwister|freunde)$/.test(t) ? pluralRole(t) : null;
      let role = findRole(t, k.cap);
      const at = ownerAt(i);
      const det = at.det;
      let owner = at.owner;
      // „Mara hat einen Bruder“
      if (owner === null && det >= 0 && INDEF.test(ts[det].t) && ts.slice(Math.max(0, det - 3), det).some((x) => /^(hat|haben|habe|has|have|hatte)$/.test(x.t))) owner = clauseSubject ?? sentSubject;
      const count = /^(zwei|beiden|beide|2|two)$/.test(prev?.t ?? '') ? 2 : /^(3|drei|three)$/.test(prev?.t ?? '') ? 3 : 0;
      if (many && !(count && role) && (!role || /^(ihre|seine|die|zwei|drei|vier|meine|\d)/.test(prev?.t ?? ''))) {
        const who = owner;
        if (/^(kinder|kindern|söhne|töchter)$/.test(t)) pending = { role: { ...many, kind: 'child', rel: -29 }, owner: who };
        else if (/^(geschwister|brüder|schwestern)$/.test(t)) pending = { role: { ...many, kind: 'sibling' }, owner: who };
        else pending = { role: many, owner: who };
        if (t === 'eltern' && who !== null && !(next && (asName(ts, i + 1, known) || /^(von)$/.test(next.t)))) {
          const pair = (['female', 'male'] as Gender[]).map((gg) => {
            let p = people.findIndex((x) => x.owner === who && x.gender === gg && x.roles.some((r) => r.kind === 'parent'));
            if (p < 0) { p = make({ gender: gg }); give(p, { ...findRole(gg === 'female' ? 'mutter' : 'vater', true)! }, who, `${prev?.o ?? ''} Eltern`); }
            return p;
          });
          set(i, pair, 'role');
        } else if (who === null && /^(die|alle|seine|ihre)$/.test(prev?.t ?? '')) { /* Gruppe ohne Einzelpersonen */ }
        continue;
      }
      if (!role) continue;
      if (!k.cap && (!/^[a-zäöüß-]+$/.test(t) || (det < 0 && owner === null && !/^(mutter|mama|vater|papa|oma|opa|bruder|schwester|chef|chefin|lehrer|lehrerin|freund|freundin)$/.test(t)))) continue;
      // „der Junge“ ja, „junge Frau“ nein; „Frau/Mann“ nur mit Begleiter als Person
      if (/^(mann|frau|man|woman)$/.test(role.id) && det >= 0 && (POSS.test(ts[det].t) || ts[det].t.endsWith('s')) && owner !== null) role = { ...role, kind: 'spouse', rel: 1 };
      if (t === 'kind' && det >= 0 && /^(als|as)$/.test(ts[det - 1]?.t ?? '')) continue;
      if (/^(als|as)$/.test(prev?.t ?? '') && t === 'kind') continue;
      const note = ts.slice(Math.max(0, det), i + 1).map((x) => x.o).join(' ');
      // „will Musiker werden“ ist ein Wunsch, keine Person
      if (ts.slice(i + 1, i + 3).some((x) => /^(werden|become)$/.test(x.t)) || ts.slice(Math.max(0, i - 3), i).some((x) => /^(become|werden)$/.test(x.t))) continue;
      // „zwei Brüder“, „beiden Stiefschwestern“
      if (count && /(n|er|ren|rn|s|öhne|üder|äter)$/.test(t) && !asName(ts, i + 1, known)) {
        const group = Array.from({ length: count }, () => { const p = make({ gender: role!.gender }); give(p, role!, owner ?? clauseSubject ?? sentSubject, note); return p; });
        set(i, group, 'role');
        continue;
      }

      // „Chef von Mara“, „die Schwester des Königs“
      let of: number | null = owner;
      const also: number[] = []; // „der Sohn von Martin und Claudia“
      if (next && /^(von|vom|of)$/.test(next.t)) {
        const j = ts[i + 2] && (DET.test(ts[i + 2].t) || POSS.test(ts[i + 2].t)) ? i + 3 : i + 2;
        const nm = ts[j] ? asName(ts, j, known) : null;
        if (nm) {
          of = named(nm, ts[j]);
          for (let x = j + 1; x + 1 < ts.length; x += 2) {
            if (ts[x].cap && isSurname(ts[x].t)) x++;
            const more = /^(und|and)$/.test(ts[x]?.t ?? '') && ts[x + 1] ? asName(ts, x + 1, known) : null;
            if (!more) break;
            also.push(named(more, ts[x + 1]));
          }
        }
        else if (ts[j] && /^(ihm|ihr)$/.test(ts[j].t)) of = recent(ts[j].t === 'ihm' ? 'male' : 'female');
      }

      // „Berater des Königs“: ein schon bekannter Mensch, keine Aussage über das Subjekt
      if (det >= 0 && ts[det].t === 'des' && det > 0 && findRole(ts[det - 1].t, ts[det - 1].cap)) {
        const known = people.findIndex((x) => x.roles.some((r) => r.id === role!.id));
        if (known >= 0) { s.ment[i] = { p: [known], type: 'poss' }; continue; }
      }
      // Name direkt daneben: „ihr Chef Viktor“, „König Aldric“, „Viktor, ihr Chef“
      if (next && /^(herr|herrn|frau)$/.test(next.t) && ts[i + 2]?.cap && !isFirstName(ts[i + 2].t) && !findRole(ts[i + 2].t, true)) {
        titled = { role, of, note };
        s.skip[i] = true;
        continue;
      }
      const at2 = next && /^(namens|heißt|heisst|named|called)$/.test(next.t) ? i + 2 : i + 1;
      if (ts[at2] && /^[\s(,:]*$/.test(k.sep)) {
        const nm = asName(ts, at2, known);
        if (nm && (nm === ts[at2].t || !genitiveBase(ts[at2].t))) {
          const p = named(nm, ts[at2]);
          set(at2, [p], 'name');
          if (at2 > i + 1) s.skip[i + 1] = true;
          people[p].title ||= /^(könig|königin|kaiser|prinz|prinzessin|lord|lady|onkel|tante|oma|opa)$/.test(t) ? k.o : '';
          give(p, role, of, note);
          s.skip[i] = true;
          continue;
        }
      }
      // Prädikat oder Beisatz zu einer schon genannten Person
      let target: number | null = null;
      for (let j = (det >= 0 ? det : i) - 1; j >= 0 && j >= (det >= 0 ? det : i) - 12; j--) {
        const w = ts[j].t;
        if (COPULA.test(w)) {
          let before: number | null = null;
          for (let x = j - 1; x >= 0; x--) { const m = s.ment[x]; if (m && m.type !== 'poss') { before = m.p[0]; break; } }
          if (before === null) for (let x = j + 1; x < i; x++) { const m = s.ment[x]; if (m && m.type !== 'poss') { before = m.p[0]; break; } }
          target = before ?? sentSubject ?? subject;
          break;
        }
        // „Jan, 19, der Bruder von Mara“: das Alter dazwischen überspringen
        const behind = /^\d+$/.test(ts[(det >= 0 ? det : i) - 1]?.t ?? '') ? 2 : 1;
        if (comma(ts[j]) && j === (det >= 0 ? det : i) - behind && s.ment[j]?.type === 'name') { target = s.ment[j]!.p[0]; break; }
        // „… ist 12 und der Bruder von X“ gehört noch zum selben Prädikat
        if (/^(aber|dass|weil)$/.test(w) || (/^(und|and)$/.test(w) && j !== (det >= 0 ? det : i) - 1 && !(s.ment[j - 1] && s.ment[j + 1]))) break;
      }
      // „Mara, 30, Lehrerin“
      if (target === null && det < 0 && comma(prev) && sentSubject !== null) target = sentSubject;
      if (target !== null && target !== of && (role.gender === null || people[target].gender === null || people[target].gender === role.gender)) {
        give(target, role, of, note);
        for (const o of also) give(target, role, o, note);
        continue;
      }
      // „Er ist ihr Chef“ ohne passende Person: nichts Neues erfinden, wenn Bezug und Person gleich wären
      let p = people.findIndex((x) => (x.owner === of || of === null) && x.roles.some((r) => r.id === role!.id && r.gender === role!.gender));
      if (det >= 0 && INDEF.test(ts[det].t)) p = -1;
      // „ihren Mann“: wer schon als Ehepartner genannt wurde
      else if (of !== null && /^(spouse|partner)$/.test(role.kind ?? '')) p = mates.get(of) ?? p;
      if (p < 0) {
        p = make({ gender: role.gender });
        give(p, role, of, note);
      } else if (of !== null) give(p, role, of, note);
      set(i, [p], 'role');
    }
  });

  // Englisch/Umgangssprache ohne jede Person: eine unbenannte
  if (!people.length) {
    make({});
    people[0].sents = new Set(sents.map((_, i) => i));
  }
  return { people, sents, links };
}
