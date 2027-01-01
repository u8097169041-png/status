/** Beziehungen aus Rollen („ihr Chef“) und Verben („hasst“, „ist verliebt in“). Kind = was b für a ist. */
import { inverseKind } from '../core';
import type { RelationDraft, RelationKind } from '../types';
import { marked, tokenAt, type Clauses } from './clauses';
import type { Scan } from './detect';
import { rx } from './text';

interface Fx { kind?: RelationKind; affection?: number; trust?: number; fear?: number }
export interface Verb {
  re: RegExp;
  s?: Fx; // Kante Subjekt > Objekt
  o?: Fx; // Kante Objekt > Subjekt
  mutual?: boolean; // gilt für beide gleich
}
export interface Edge { a: number; b: number; kind: RelationKind | null; affection: number; trust: number; fear: number; note: string }

const V = (src: string, fx: Omit<Verb, 're'>): Verb => ({ re: rx(src, 'g'), ...fx });
const victim: Fx = { kind: 'enemy', affection: -50, trust: 8, fear: 65 };
/** Reihenfolge zählt: die genauere Wendung zuerst. */
export const VERBS: Verb[] = [
  V('beste[n]? freund*|allerbeste[n]? freund*|best friends?|bffs?|unzertrennlich*', { mutual: true, s: { kind: 'bestFriend', affection: 75, trust: 85 } }),
  V('verheiratet|ehepaar|married|heiraten|heiratet|husband and wife', { mutual: true, s: { kind: 'spouse', affection: 55, trust: 70 } }),
  V('geschieden|getrennt|trennen sich|trennt sich von|lassen sich scheiden|broke up|divorced|exfreund*', { mutual: true, s: { kind: 'ex', affection: -20, trust: 25 } }),
  V('verlieben sich|ineinander verliebt|(sind|kommen)( \\w+)? zusammen|ein paar|in einer beziehung|lieben sich|love each other|a couple|dating', { mutual: true, s: { kind: 'partner', affection: 70, trust: 70 } }),
  V('in ‹\\d+› (heimlich )?(verliebt|verknallt|verschossen)|für ‹\\d+› schwärmt|auf ‹\\d+› steht', { s: { kind: 'crush', affection: 60, trust: 55 } }),
  V('vor ‹\\d+›( \\w+)? angst', { s: { affection: -30, trust: 15, fear: 70 } }),
  V('verliebt sich in|verliebt in|verknallt in|schwärmt für|steht (heimlich )?auf|in love with|has a crush on', { s: { kind: 'crush', affection: 60, trust: 55 } }),
  V('hassen sich|sich( \\w+)? hassen|sind( \\w+)? (verfeindet|feinde|todfeinde)|erzfeinde|enemies|hate each other', { mutual: true, s: { kind: 'enemy', affection: -70, trust: 8 } }),
  V('zerstritten|streiten|streitet|verkracht|rivalen|konkurrieren|konkurriert|rivals|fight all the time', { mutual: true, s: { kind: 'rival', affection: -35, trust: 20 } }),
  V('befreundet|sind( \\w+)? freunde[n]?|freunden sich( \\w+)? an|are friends', { mutual: true, s: { kind: 'friend', affection: 55, trust: 65 } }),
  V('versöhnen sich|vertragen sich', { mutual: true, s: { affection: 35, trust: 50 } }),
  V('(hat|haben)( \\w+){0,2} angst vor|fürchtet sich vor|fürchtet|is afraid of|fears|zittert vor', { s: { affection: -30, trust: 15, fear: 70 } }),
  V('unterdrück*|unterdrueckt|tyrannisier*|terrorisier*|schikanier*|quält|quälen|misshandel*|erpress*|beutet( \\w+){0,3} aus|ausbeutet|kontrolliert|beherrscht|demütigt|erniedrigt|macht ‹\\d+› das leben (zur hölle|schwer)|oppresses|controls|abuses|blackmails', { o: victim, s: { affection: -20, trust: 20 } }),
  V('mobb*|hänselt|bullies|bully|lacht ‹\\d+› aus|macht ‹\\d+› fertig', { o: victim, s: { kind: 'enemy', affection: -35, trust: 20 } }),
  V('schlägt|verprügelt|prügelt|bedroht|droht|beats|threatens', { o: { ...victim, fear: 75 }, s: { affection: -35, trust: 20 } }),
  V('betrügt|betrog|hintergeht|hintergangen|verraten|verrät|belügt|cheats on|cheated on|betrayed', { o: { affection: -35, trust: 12 }, s: { affection: -5, trust: 40 } }),
  V('manipulier*|benutzt|nutzt ‹\\d+› aus|manipulates|uses', { s: { affection: -5, trust: 35 }, o: { affection: 15, trust: 45 } }),
  V('hasst|hassen|verabscheut|verachtet|hates|despises', { s: { kind: 'enemy', affection: -75, trust: 10 } }),
  V('geht ‹\\d+› auf die nerven|nervt|kann ‹\\d+› nicht (leiden|ausstehen)|mag ‹\\d+› (gar )?nicht|kann nicht leiden|dislikes|sauer auf|wütend auf|böse auf|streit mit', { s: { kind: 'rival', affection: -45, trust: 20 } }),
  V('eifersüchtig auf|neidisch auf|beneidet|jealous of|envies', { s: { kind: 'rival', affection: -30, trust: 25 } }),
  V('misstraut|traut ‹\\d+› nicht|vertraut ‹\\d+› nicht|distrusts', { s: { affection: -15, trust: 10 } }),
  V('vertraut|trusts', { s: { affection: 40, trust: 85 } }),
  V('bewundert|verehrt|respektiert|himmelt|vergöttert|admires|looks up to', { s: { affection: 55, trust: 65 } }),
  V('hilft|unterstützt|kümmert sich( \\w+)? um|beschützt|pflegt|steht zu|sorgt für|helps|supports|protects|takes care of', { s: { affection: 55, trust: 60 }, o: { affection: 40, trust: 65 } }),
  V('liebt|lieben|loves|vermisst|misses', { s: { affection: 78, trust: 65 } }),
  V('mag|mögen|hat ‹\\d+› gern|likes|versteht sich( \\w+){0,2} mit|verstehen sich', { s: { kind: 'friend', affection: 45, trust: 55 } }),
  V('kennt|kennen sich|knows', { s: { kind: 'acquaintance', affection: 5, trust: 40 } }),
];

export const ROLE_FEEL: Partial<Record<RelationKind, [number, number, number]>> = {
  parent: [55, 65, 5], child: [70, 60, 0], sibling: [35, 55, 0], relative: [35, 55, 0], spouse: [55, 70, 0], partner: [60, 65, 0], ex: [-20, 25, 0],
  friend: [50, 65, 0], bestFriend: [75, 85, 0], boss: [0, 40, 15], subordinate: [5, 45, 0], teacher: [5, 50, 5], pupilOf: [10, 45, 0], ruler: [-5, 30, 30],
  subject: [-5, 25, 0], enemy: [-65, 10, 10], rival: [-30, 25, 0], colleague: [10, 45, 0], classmate: [10, 40, 0], neighbor: [10, 45, 0], mentor: [45, 70, 0], mentee: [40, 55, 0],
};
const STRUCTURE: RelationKind[] = ['parent', 'child', 'sibling', 'relative', 'spouse', 'boss', 'subordinate', 'teacher', 'pupilOf', 'ruler', 'subject', 'colleague', 'classmate', 'neighbor', 'mentor', 'mentee'];

export class Graph {
  edges = new Map<string, Edge>();
  /** Gefühle aus Verben überschreiben Rollen-Vorgaben; Struktur (Mutter, Chef) bleibt als Art erhalten. */
  add(a: number, b: number, fx: Fx, note: string, fromVerb: boolean) {
    if (a === b) return;
    const back = this.edges.get(`${b}>${a}`);
    const feel = ROLE_FEEL[fx.kind ?? 'acquaintance'] ?? [0, 40, 0];
    let e = this.edges.get(`${a}>${b}`);
    if (!e) {
      // Art aus der Gegenkante übernehmen, wenn sie strukturell ist
      const kind = back?.kind && STRUCTURE.includes(back.kind) ? inverseKind(back.kind) : (fx.kind ?? null);
      const base = kind ? (ROLE_FEEL[kind] ?? feel) : feel;
      e = { a, b, kind, affection: base[0], trust: base[1], fear: base[2], note };
      this.edges.set(`${a}>${b}`, e);
    } else if (fx.kind && (!e.kind || (STRUCTURE.includes(fx.kind) && !STRUCTURE.includes(e.kind)))) e.kind = fx.kind;
    if (fromVerb) {
      e.affection = fx.affection ?? e.affection;
      e.trust = fx.trust ?? e.trust;
      e.fear = Math.max(e.fear, fx.fear ?? 0);
      e.note = note;
    }
  }
  drafts(key: (i: number) => string): RelationDraft[] {
    const out: RelationDraft[] = [];
    const done = new Set<string>();
    for (const e of this.edges.values()) {
      const back = this.edges.get(`${e.b}>${e.a}`);
      // reine Gegenkante ohne eigenen Inhalt weglassen
      if (back && done.has(`${e.b}>${e.a}`) && back.affection === e.affection && back.trust === e.trust && back.fear === e.fear && (e.kind ?? 'acquaintance') === inverseKind(back.kind ?? 'acquaintance')) continue;
      done.add(`${e.a}>${e.b}`);
      out.push({ a: key(e.a), b: key(e.b), kind: e.kind ?? 'acquaintance', affection: e.affection, trust: e.trust, fear: e.fear, note: e.note });
    }
    return out;
  }
}

const ACC = /‹(\d+)›/g;

export function ties(scan: Scan, cls: Clauses[], src: string): Graph {
  const g = new Graph();
  for (const l of scan.links) g.add(l.a, l.b, { kind: l.kind }, l.note, false);
  scan.sents.forEach((s, si) => {
    const p = marked(s);
    const used: [number, number][] = [];
    const sentence = s.toks.length ? src.slice(s.toks[0].s, s.toks[s.toks.length - 1].e).replace(/\s+/g, ' ').slice(0, 120) : '';
    const mentions = [...p.text.matchAll(ACC)].map((m) => ({ at: m.index, p: Number(m[1]), tok: s.toks.indexOf(p.toks[tokenAt(p, m.index)]) }));
    for (const verb of VERBS) {
      for (const m of p.text.matchAll(verb.re)) {
        const a = m.index;
        const b = a + m[0].length;
        if (used.some(([x, y]) => a < y && b > x)) continue;
        used.push([a, b]);
        const tok = s.toks.indexOf(p.toks[tokenAt(p, a)]);
        const before = p.text.slice(0, a).split(' ').slice(-4).join(' ');
        // „nicht verheiratet“
        if (/(^| )(nicht|kein|keine|nie|never|not)( \w+)? ?$/.test(before) || /^( ‹\d+›)? (nicht|nie|not)( |$)/.test(p.text.slice(b))) continue;
        let subj = [...(cls[si].subj[tok] ?? [])];
        const here = cls[si].id[tok];
        const inClause = mentions.filter((x) => cls[si].id[x.tok] === here);
        // „mit seiner Kollegin“ ist kein Objekt des Verbs
        const byPrep = (x: { tok: number }) => [1, 2].some((d) => /^(mit|bei|wegen|with)$/.test(s.toks[x.tok - d]?.t ?? ''));
        const objTok = (x: { tok: number }) => /^(ihn|ihm|ihnen|him|them|den|dem)$/.test(s.toks[x.tok]?.t ?? '') || /^(den|dem|ihren|seinen|ihrem|seinem)$/.test(s.toks[x.tok - 1]?.t ?? '');
        const inner = [...m[0].matchAll(ACC)].map((x) => Number(x[1]));
        if (verb.mutual) {
          const all = [...new Set([...subj, ...inClause.map((x) => x.p)])];
          const partner = inClause.filter((x) => /^(mit|with|von)$/.test(s.toks[x.tok - 1]?.t ?? '') && x.at < b && x.at > a - 40);
          const pair = partner.length && subj.length ? [...new Set([subj[0], partner[partner.length - 1].p])] : [];
          const group = pair.length === 2 ? pair : all.length >= 2 ? all : [...new Set([...subj, ...mentions.map((x) => x.p)])];
          // „Mara und Tom sind befreundet“ alle Paare; „Mara ist mit Tom und … verheiratet“ genauso
          for (let i = 0; i < group.length && i < 6; i++) for (let j = i + 1; j < group.length && j < 6; j++) g.add(group[i], group[j], verb.s!, sentence, true);
          continue;
        }
        const accusative = inClause.find((x) => objTok(x) && x.at < a);
        let obj = inner.length ? inner : inClause.filter((x) => x.at >= b && !byPrep(x)).map((x) => x.p);
        if (!obj.length) obj = accusative ? [accusative.p] : inClause.filter((x) => x.at < a && !subj.includes(x.p)).map((x) => x.p);
        if (!obj.length) obj = mentions.filter((x) => x.at >= b && !byPrep(x)).slice(0, 1).map((x) => x.p);
        if (!obj.length) obj = mentions.filter((x) => x.at < a && !subj.includes(x.p)).slice(-1).map((x) => x.p);
        const agent = /(^| )(von|by) (\w+ )?‹(\d+)›/.exec(p.text);
        if (agent && /(^| )(wird|werden|wurde|is|gets|being)( |$)/.test(p.text)) {
          const who = Number(agent[4]);
          obj = [...new Set([...subj, ...mentions.map((x) => x.p)])].filter((x) => x !== who).slice(0, 1);
          subj = [who];
        } else if (obj.some((o) => subj.includes(o))) {
          // Objekt vor dem Verb („Tom wird Mara hassen“, Relativsätze)
          if (obj.length === 1) subj = [...mentions.filter((x) => x.p !== obj[0]).slice(-1).map((x) => x.p)];
          else subj = subj.filter((x) => !obj.includes(x));
        }
        for (const x of subj) for (const y of obj) {
          if (x === y) continue;
          if (verb.s) g.add(x, y, verb.s, sentence, true);
          if (verb.o) g.add(y, x, verb.o, sentence, true);
        }
      }
    }
  });
  return g;
}
