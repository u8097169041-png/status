/** Teilsätze und ihr Subjekt: „Über wen wird hier gesprochen?“ */
import type { Scan, Sent } from './detect';
import { piece, type Piece } from './text';

const CONJ = /^(und|aber|doch|sondern|weil|da|während|obwohl|dass|denn|wenn|wobei|but|and|because|while|although|whereas)$/;
const PREP = /^(von|vom|mit|in|über|vor|auf|an|für|gegen|zu|bei|unter|um|neben|of|with|to|for|at|by)$/;
const OBJ = /^(ihn|ihm|ihnen|him|them|mich|mir)$/;

export interface Clauses {
  id: number[]; // Teilsatznummer je Wort
  subj: number[][]; // Subjekt je Wort
}
const isMention = (s: Sent, i: number) => !!s.ment[i] && s.ment[i]!.type !== 'poss';

export function clauses(scan: Scan): Clauses[] {
  let carry: number[] = scan.people.length === 1 ? [0] : [];
  return scan.sents.map((s) => {
    const ts = s.toks;
    const id: number[] = [];
    let c = 0;
    ts.forEach((k, i) => {
      const prev = ts[i - 1];
      if (prev) {
        const list = (isMention(s, i) || s.skip[i]) && (isMention(s, i - 1) || s.skip[i - 1]);
        const joins = /^(und|and)$/.test(k.t) && isMention(s, i - 1) && (isMention(s, i + 1) || isMention(s, i + 2));
        const joined = /^(und|and)$/.test(prev.t) && isMention(s, i - 2) && isMention(s, i);
        if ((/[,;:()–—]|\s-\s|\n/.test(prev.sep) && !list) || (CONJ.test(k.t) && !joins && !joined)) c++;
      }
      id.push(c);
    });
    const subj: number[][] = [];
    for (let cl = 0; cl <= c; cl++) {
      const at = ts.map((_, i) => i).filter((i) => id[i] === cl);
      const own: number[] = [];
      let lastAt = -9;
      for (const i of at) {
        const m = s.ment[i];
        if (!m || m.type === 'poss' || OBJ.test(ts[i].t)) continue;
        // „von Viktor“, „vor ihrem Vater“ sind keine Subjekte
        let j = i - 1;
        while (j >= 0 && id[j] === cl && /^(ein|eine|einen|einem|der|die|das|den|dem|ihr\w*|sein\w*|mein\w*)$/.test(ts[j].t)) j--;
        if (j >= 0 && id[j] === cl && PREP.test(ts[j].t)) continue;
        const between = ts.slice(lastAt + 1, i).filter((k, x) => !s.skip[lastAt + 1 + x]);
        if (!own.length || between.every((k) => /^(und|and|sowie)$/.test(k.t))) { own.push(...m.p); lastAt = i; }
      }
      if (!own.length) {
        const poss = at.find((i) => s.ment[i]?.type === 'poss');
        const first = ts[at[0]]?.t ?? '';
        if (poss !== undefined && !PREP.test(ts[poss - 1]?.t ?? '') && (poss === at[0] || CONJ.test(first))) own.push(...s.ment[poss]!.p);
      }
      const use = own.length ? [...new Set(own)] : carry;
      if (own.length) carry = use;
      for (const i of at) subj[i] = use;
    }
    return { id, subj };
  });
}

/** Satz als Muster-Text: Personen als ‹Nummer›, mehrere als ‹1›‹2›. */
export function marked(s: Sent): Piece {
  return piece(s.toks, (k) => {
    const i = s.toks.indexOf(k);
    const m = s.ment[i];
    if (m && m.type !== 'poss') return m.p.map((p) => `‹${p}›`).join(' und ');
    if (s.skip[i]) return null;
    // „Macht“ und „Mut“ als Hauptwort von „er macht“ unterscheiden
    if (k.t === 'macht' && (k.cap && !k.first || /^(viel|wenig|keine|kein|große|grosse|unfassbare|absolute|mehr|hat)$/.test(s.toks[i - 1]?.t ?? ''))) return 'machtbesitz';
    return k.t;
  });
}
export const tokenAt = (p: Piece, pos: number) => { let i = 0; while (i + 1 < p.at.length && p.at[i + 1] <= pos) i++; return i; };
