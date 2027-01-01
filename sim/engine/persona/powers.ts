/** Besondere Machtquellen im Text erkennen und in „Durchschnittsmenschen“ schätzen. */
import { UNLIMITED_MIGHT, type PowerSourceKind } from '../types';
import { marked, tokenAt, type Clauses } from './clauses';
import type { Scan } from './detect';
import { SUPER_MIGHT } from './super';
import { num, quote, rx } from './text';

export interface Found { kind: PowerSourceKind; label: string; might: number; reliability: number }
export interface PowerHit { who: number[]; power: Found; text: string }

const WORLD = 8_200_000_000; // Weltbevölkerung als Maßstab für „die ganze Welt“
const OBEY_RELIABILITY = 95; // „gehorchen ihm“
const KILL_ALL_FACTOR = 10; // „die alles töten können“

const AMOUNT: [string, number][] = [['milliarden', 3e9], ['millionen', 3e6], ['zehntausende|tens of thousands', 30_000], ['hunderttausende', 300_000], ['tausende|tausenden|thousands|tausend', 3000], ['hunderte|hunderten|hundreds|hundert', 300], ['dutzende|dozens', 36]];
const N = '(\\d[\\d.,]{0,14}|milliarden|millionen|zehntausende|hunderttausende|tausende|tausenden|thousands|tausend|hunderte|hunderten|hundreds|hundert|dutzende|dozens)';
function amount(s: string | undefined, fallback: number): number {
  if (!s) return fallback;
  if (/^\d/.test(s)) return num(s);
  return AMOUNT.find(([w]) => new RegExp(`^(${w})$`).test(s))?.[1] ?? fallback;
}

interface Rule { re: RegExp; kind: PowerSourceKind; label: string; might: (n: string | undefined) => number; reliability: number }
const R = (pattern: string, kind: PowerSourceKind, label: string, might: number | ((n: string | undefined) => number), reliability = 80): Rule => {
  const strength = kind === 'supernatural' ? (SUPER_MIGHT[label] ?? might) : might;
  return { re: rx(pattern), kind, label, might: typeof strength === 'number' ? () => strength : strength, reliability };
};
const ARMY = '(?:mann|männern?|söldnern?|soldaten|kämpfern?|leuten|men|soldiers)';
const HAS = '(?:hat|haben|besitzt|beherrscht|kann|nutzt|verfügt über|mit|has|wields|controls|uses)';
/** Genauere Wendungen zuerst; je Art und Textstelle zählt nur der erste Treffer. */
const RULES: Rule[] = [
  R('unendliche~ (?:machtbesitz|macht|kräfte|kraft|stärke)|unbegrenzte~ (?:machtbesitz|macht|kräfte)|grenzenlose~ (?:machtbesitz|macht|kräfte)|allmächtig~|allmacht|gottgleich~|(?:ist|bin) (?:ein )?gott|infinite power|unlimited power|omnipotent|godlike|is a god', 'supernatural', 'Unbegrenzte Macht', UNLIMITED_MIGHT, 98),
  R('(?:kann|can) .. (?:die )?realität (?:verändern|verbiegen|umschreiben)|reality warp*', 'supernatural', 'Verändert die Wirklichkeit', UNLIMITED_MIGHT, 90),
  R('(?:kann|can) .. (?:die )?(?:welt|erde|planeten|menschheit) .. (?:zerstören|vernichten|auslöschen)|destroy the world', 'supernatural', 'Kann die Welt auslöschen', 2 * WORLD, 85),
  R('halbgott|halbgöttin|demigod', 'supernatural', 'Halbgott', 1e8, 85),
  R('(?:kann|can) .. (?:die )?zeit (?:anhalten|kontrollieren|zurückdrehen|manipulieren)|(?:stop|control) time', 'supernatural', 'Herrschaft über die Zeit', 1e9, 85),
  R('(?:kann|can) .. gedanken .. (?:kontrollieren|steuern|manipulieren|beeinflussen)|gedankenkontrolle|mind control', 'supernatural', 'Gedankenkontrolle', 1e6, 80),
  R('(?:kann|can) .. gedanken lesen|liest .. gedanken|gedankenleser*|telepath*|read~ minds?', 'supernatural', 'Liest Gedanken', 30, 85),
  R('(?:beherrscht|regiert|kontrolliert|herrscht über) (?:die )?(?:ganze|gesamte) (?:welt|erde|menschheit)|(?:machtbesitz|macht|herrschaft) über (?:alles|alle menschen|die (?:ganze )?welt)|weltherrscher*|rules the world|controls the whole world', 'office', 'Herrschaft über die ganze Welt', WORLD, 70),
  R(`(?:${N} )?(?:kampf|killer|militär)?(?:robotern?|roboterarmee|roboter-armee|drohnen|drohnenarmee|androiden|robots?|drones?|robot army)`, 'machines', 'Gehorsame Maschinen', (n) => amount(n, 3000) * 10, 75),
  R('atomwaffen|atombomben?|atomarsenal|atomknopf|nuclear weapons?|nukes', 'weapon', 'Atomwaffen', 5e8, 70),
  R('biowaffen?|killervirus|tödliche~ virus|bioweapons?', 'weapon', 'Biowaffe', 1e9, 50),
  R(`(?:${N} )?(?:bomben|sprengstoff)`, 'weapon', 'Sprengstoff', 200, 60),
  R(`(?:armee|heer|truppe|miliz|army) (?:von|aus|mit|of) ${N}(?: ${ARMY})?`, 'army', 'Eigene Armee', (n) => amount(n, 1000) * 1.5, 80),
  R(`${N} (?:söldnern?|soldaten|bewaffnete~|soldiers|mercenaries)`, 'army', 'Bewaffnete unter Befehl', (n) => amount(n, 300) * 1.5, 80),
  R('privatarmee|private~ armee|söldnerarmee|söldnertruppe|private army', 'army', 'Privatarmee', 750, 80),
  R(`${HAS} .. (?:eine )?(?:große~ |riesige~ )?armee|befehligt .. armee|commands? .. army`, 'army', 'Armee', 100_000, 70),
  R(`(?:${N} )?(?:leibwächtern?|bodyguards?)`, 'followers', 'Leibwächter', (n) => amount(n, 8) * 3, 85),
  R(`${N} (?:treue~ |fanatische~ )?(?:anhängern?|jüngern?|gefolgsleuten?|followers of|sektenmitglieder)`, 'followers', 'Treue Anhänger', (n) => amount(n, 300) * 0.5, 65),
  R(`${N} (?:follower|followern|abonnenten|fans|subscribers)`, 'influence', 'Große Reichweite', (n) => amount(n, 3000) * 0.01, 60),
  R(`(?:kann|can) .. ${N} (?:menschen|männer[n]?|leute|gegner|soldaten|men|people) .. (?:besiegen|töten|ausschalten|fertig ?machen|verprügeln|kill|beat|defeat)`, 'body', 'Kampfkraft', (n) => amount(n, 10), 85),
  R(`(?:so )?stark wie ${N} (?:männer|menschen)|kraft von ${N} (?:männern|menschen)|strength of ${N} men`, 'body', 'Übermenschliche Stärke', (n) => amount(n, 10), 90),
  R('unverwundbar~|unbesiegbar~|invincible|invulnerable', 'supernatural', 'Unverwundbar', 100_000, 90),
  R('unsterblich~(?! (?:in|verliebt))|immortal|kann nicht sterben', 'supernatural', 'Unsterblich', 1000, 95),
  R(`(?:mächtigste~|mächtige~|starke~|powerful) (?:magier|magierin|zauberer|zauberin|hexe|hexenmeister|magie|wizard|witch|sorcerer)`, 'supernatural', 'Mächtige Magie', 10_000, 80),
  R(`magier|magierin|zauberer|zauberin|hexenmeister|wizard|sorcerer|sorceress|magische~ (?:kräfte|fähigkeiten|gaben)|magic powers?|(?:kann|can) (?:.. )?(?:zaubern|hexen|do magic)|${HAS} (?:die )?(?:magie|magic)|(?:ist|is) (?:eine )?(?:hexe|witch)`, 'supernatural', 'Magie', 500, 75),
  R('superkräfte|superheld|superheldin|übernatürliche~ (?:kräfte|fähigkeiten)|superpowers?|supernatural powers?', 'supernatural', 'Übernatürliche Kräfte', 2000, 80),
  R('telekinese|(?:kann|can) .. (?:feuer|wasser|wetter|blitze|dinge) .. (?:kontrollieren|beherrschen|steuern|bewegen|control)', 'supernatural', 'Beherrscht Elemente', 1500, 75),
  R('vampir|vampirin|werwolf|vampire|werewolf', 'supernatural', 'Übermenschlicher Körper', 25, 85),
  R('dämon|dämonin|demon', 'supernatural', 'Dämonische Kräfte', 5000, 70),
  R(`(?:hat|besitzt|reitet|befehligt) .. (?:einen )?drachen`, 'supernatural', 'Ein Drache gehorcht', 50_000, 70),
  R('sturmgewehr|maschinengewehr|waffenarsenal|waffenlager', 'weapon', 'Schwere Waffen', 15, 75),
  R(`(?:hat|besitzt|trägt|has|carries) .. (?:pistole|waffe|gewehr|revolver|gun)`, 'weapon', 'Bewaffnet', 4, 75),
  R('kampfsport*|kampfkunst|boxer|boxerin|karate*|kickbox*|martial art*|nahkampf*', 'body', 'Kampfausbildung', 3, 85),
];

/** Redewendungen und Wunschdenken, die keine Kraft sind. */
const FIGURATIVE = /(hält|halten|fühlt) sich (wie|für)( \S+)?( ein| eine)? $|(wie|als ob|als wäre|like) (ein |eine |a )?$|(träumt|möchte|will|wünscht|wants|dreams)( \S+){0,4} $/;
const NEGATED = /(^| )(nicht|nie|kein|keine|keinen|ohne|weder|no|not|never|without)( \S+){0,2} $/;

export function extractPowers(scan: Scan, cls: Clauses[], src: string): PowerHit[] {
  const out: PowerHit[] = [];
  scan.sents.forEach((s, si) => {
    const p = marked(s);
    const used: [number, number][] = [];
    for (const rule of RULES) {
      const m = rule.re.exec(p.text);
      if (!m) continue;
      const a = m.index;
      const b = a + m[0].length;
      const before = p.text.slice(0, a);
      if (used.some(([x, y]) => a < y && b > x) || NEGATED.test(before) || / (nicht|kein\w*|ohne|no|not) /.test(m[0]) || FIGURATIVE.test(before)) continue;
      if (/^ (nicht|verliebt)/.test(p.text.slice(b))) continue;
      used.push([a, b]);
      const tok = s.toks.indexOf(p.toks[tokenAt(p, a)]);
      const end = s.toks.indexOf(p.toks[tokenAt(p, b - 1)]);
      const named = s.ment.slice(tok, end + 1).find((x) => x && x.type !== 'poss');
      const who = named?.p ?? cls[si].subj[tok] ?? [];
      let might = rule.might(m.slice(1).find((g) => g !== undefined));
      let reliability = rule.reliability;
      if (rule.kind === 'machines' || rule.kind === 'army' || rule.kind === 'followers') {
        if (/gehorch|befehl|hören auf|obey|loyal|treu/.test(p.text)) reliability = OBEY_RELIABILITY;
        if (/(alles|alle|jeden) (\S+ )?(töten|vernichten|zerstören)|kill (everything|everyone|anyone)/.test(p.text)) might *= KILL_ALL_FACTOR;
      }
      out.push({ who, power: { kind: rule.kind, label: rule.label, might: Math.min(might, UNLIMITED_MIGHT), reliability }, text: quote(p, src, a, b) });
    }
  });
  return out;
}
