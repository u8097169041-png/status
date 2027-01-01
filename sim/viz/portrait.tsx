/**
 * Gezeichnete Porträts: flächige Büsten aus wenigen Formen, vollständig aus dem Seed abgeleitet.
 * Alles liegt in einem 100er-Raster; der Kopf wird um (0,0) gezeichnet und verschoben.
 */
import { memo, useId, type ReactNode } from 'react';
import { age as ageOf, clamp } from '../engine/core';
import type { Gender, Occupation, Person, World } from '../engine/types';
import { personColor } from './shared';

/** Ab dieser Kantenlänge (px) werden Nase, Falten und Kleidungsdetails gezeichnet. */
const DETAIL_PX = 40;
const SKIN = ['#fbdcc4', '#f4c9a5', '#e6b088', '#cf9367', '#a96f48', '#80502f', '#5c3822'];
const HAIR_LIGHT = ['#2b2320', '#4a3326', '#6d4a30', '#94683f', '#c99a5b', '#e3c17f', '#b0532c', '#3a2a24'];
const HAIR_DARK = ['#1d1817', '#2a1f1b', '#3a2922', '#1d1817'];
const GREY = '#dcdbd6';
const CLOTH = ['#f6efe6', '#173f47', '#26303d', '#fdfdfb', '#e9d3b4', '#5b2f38', '#3c4f45', '#cfdcdc', '#f3c9b2'];
const GOLD = '#f0b93a';

const mix = (a: string, b: string, t: number) => {
  const c = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(c(a, i) + (c(b, i) - c(a, i)) * clamp(t, 0, 1)).toString(16).padStart(2, '0')).join('')}`;
};
/** Unabhängige, stabile Zufallszahl 0..1 je Merkmal (Nummer `n`). */
function roll(seed: number, n: number) {
  let t = Math.imul((seed >>> 0) ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b);
  t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); t ^= t >>> 16;
  return (t >>> 0) / 4294967296;
}
const pick = <T,>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))]!;
export const skinOf = (seed: number) => Math.min(SKIN.length - 1, Math.floor(roll(seed, 1) ** 1.7 * SKIN.length));

type Style = 'crop' | 'side' | 'quiff' | 'buzz' | 'curls' | 'mop' | 'swept' | 'long' | 'longFringe' | 'bob' | 'bobPart' | 'bun' | 'pony' | 'wavy' | 'afro' | 'braids' | 'pixie' | 'ring' | 'bald' | 'tuft' | 'receding';
const MALE: Style[] = ['crop', 'side', 'quiff', 'buzz', 'curls', 'mop', 'swept', 'side', 'crop', 'wavy', 'afro', 'bald'];
const FEMALE: Style[] = ['long', 'longFringe', 'bob', 'bobPart', 'bun', 'pony', 'wavy', 'afro', 'braids', 'pixie', 'long', 'curls'];
const DIVERSE: Style[] = ['mop', 'bob', 'pixie', 'curls', 'swept', 'bun', 'quiff', 'wavy', 'buzz', 'bobPart'];

function styleOf(seed: number, gender: Gender, age: number): Style {
  if (age < 2) return 'tuft';
  const s = pick(gender === 'female' ? FEMALE : gender === 'male' ? MALE : DIVERSE, roll(seed, 2));
  if (age < 18) return s === 'bald' || s === 'buzz' ? 'crop' : s;
  if (gender === 'male' && roll(seed, 3) < 0.45 && s !== 'bald') {
    if (age > 62) return 'ring';
    if (age > 46) return 'receding';
  }
  return gender === 'female' && age > 68 && roll(seed, 3) < 0.5 ? 'curls' : s;
}

/** Haarkappe über dem Kopf: `vol` Höhe über dem Scheitel, `side` Ende an der Schläfe, `line` Haaransatz von rechts nach links. */
function cap(w: number, vol: number, side: number, line: string) {
  const o = w + 1.6;
  const top = -(26 + vol);
  return `M${-o},${side} C${-o - 2},${top + 9} ${-w * 0.62},${top} 0,${top} C${w * 0.62},${top} ${o + 2},${top + 9} ${o},${side} L${w - 1.5},${side} ${line} L${-w + 1.5},${side} Z`;
}
const lines = (w: number) => ({
  high: `C${w - 3},-13 9,-17 0,-17 C-9,-17 ${-w + 3},-13 ${-w + 1.5},-5`,
  fringe: `C${w - 2},-9 9,-9.5 0,-9.5 C-9,-9.5 ${-w + 2},-9 ${-w + 1.5},-4`,
  side: `C${w - 2},-12 6,-12 -8,-20 C-11,-14 ${-w + 4},-12 ${-w + 1.5},-5`,
  part: `C${w - 3},-11 5,-13 0,-21 C-5,-13 ${-w + 3},-11 ${-w + 1.5},-4`,
  receding: `C${w - 3},-14 14,-22 8,-21 C4,-17 -4,-17 -8,-21 C-14,-22 ${-w + 3},-14 ${-w + 1.5},-5`,
});
const dots = (pts: [number, number, number][]) => pts.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />);

function hair(style: Style, w: number): { back: ReactNode; front: ReactNode } {
  const l = lines(w);
  const sheet = (len: number, flare: number) =>
    <path d={`M${-w - 3},-6 C${-w - 6},-36 ${w + 6},-36 ${w + 3},-6 L${w + flare},${len} Q0,${len + 7} ${-w - flare},${len} Z`} />;
  const p = (d: string) => <path d={d} />;
  switch (style) {
    case 'bald': return { back: null, front: null };
    case 'tuft': return { back: null, front: <path d="M-5,-23 C-6,-31 4,-34 7,-29 C4,-30 3,-27 6,-23 Z" /> };
    case 'buzz': return { back: null, front: <g opacity={0.72}>{p(cap(w, 0, -3, l.high))}</g> };
    case 'crop': return { back: null, front: p(cap(w, 3, -2, l.high)) };
    case 'side': return { back: null, front: p(cap(w, 4, 0, l.side)) };
    case 'swept': return { back: null, front: <>{p(cap(w, 2, -3, l.high))}<path d="M-20,-15 C-20,-34 8,-39 24,-27 C22,-20 14,-15 4,-15 C-6,-15 -12,-18 -20,-10 Z" /></> };
    case 'quiff': return { back: null, front: <>{p(cap(w, 2, -3, l.high))}<path d="M-17,-15 C-22,-31 -6,-43 12,-37 C22,-34 21,-24 17,-15 C10,-19 -8,-19 -17,-15 Z" /></> };
    case 'mop': return { back: null, front: <>{p(cap(w, 6, 2, l.fringe))}{dots([[-14, -11, 5.5], [-5, -11, 5.5], [5, -11.5, 5.5], [14, -11, 5.5]])}</> };
    case 'curls': return { back: dots([[-21, -7, 7], [21, -7, 7]]), front: dots([[-20, -15, 7.5], [-14, -24, 8.5], [-4, -28, 9], [7, -28, 9], [16, -22, 8.5], [20.5, -14, 7], [-7, -19, 6], [5, -20, 6.5]]) };
    case 'receding': return { back: null, front: p(cap(w, 1, -1, l.receding)) };
    case 'ring': return { back: null, front: <><path d={`M${-w - 1},5 C${-w - 5},-4 ${-w - 3},-15 ${-w + 2},-16 C${-w + 3},-9 ${-w + 2},-3 ${-w + 1},3 Z`} /><path d={`M${w + 1},5 C${w + 5},-4 ${w + 3},-15 ${w - 2},-16 C${w - 3},-9 ${w - 2},-3 ${w - 1},3 Z`} /></> };
    case 'pixie': return { back: null, front: <>{p(cap(w, 4, 3, l.side))}<path d="M-9,-22 C0,-12 12,-9 21,-6 C23,-17 16,-29 -2,-29 Z" /></> };
    case 'bob': return { back: sheet(17, 4), front: p(cap(w, 4, 4, l.fringe)) };
    case 'bobPart': return { back: sheet(20, 5), front: p(cap(w, 4, 6, l.part)) };
    case 'long': return { back: sheet(44, 7), front: p(cap(w, 4, 8, l.part)) };
    case 'longFringe': return { back: sheet(42, 5), front: p(cap(w, 4, 6, l.fringe)) };
    case 'bun': return { back: <circle cx={0} cy={-34} r={10} />, front: p(cap(w, 2, -1, l.high)) };
    case 'pony': return { back: <path d={`M8,-26 C30,-40 44,-16 34,10 C33,18 27,22 24,17 C30,2 26,-12 12,-16 Z`} />, front: p(cap(w, 3, 0, l.side)) };
    case 'wavy': return { back: <>{sheet(22, 5)}{dots([[-24, 2, 7], [24, 2, 7], [-26, 13, 7.5], [26, 13, 7.5], [-23, 24, 8], [23, 24, 8]])}</>, front: p(cap(w, 5, 5, l.side)) };
    case 'afro': return { back: <circle cx={0} cy={-11} r={w + 12} />, front: p(cap(w, 3, 0, l.high)) };
    case 'braids': return { back: <>{sheet(8, 2)}{dots([[-25, 12, 5.5], [-26, 21, 5.2], [-26, 30, 4.8], [25, 12, 5.5], [26, 21, 5.2], [26, 30, 4.8]])}</>, front: p(cap(w, 3, 4, l.part)) };
  }
}

export interface FaceProps {
  seed: number; age: number; gender: Gender; background: string; skin?: number;
  /** 0..100, in Stufen übergeben, damit sich das Bild selten neu aufbaut */
  mood?: number; stress?: number; occupation?: Occupation; rank?: number; dead?: boolean; detail?: boolean;
}

/** Inhalt im 100er-Raster ohne <svg>, damit auch das Beziehungsnetz ihn einbetten kann. */
export const Face = memo(function Face({ seed, age, gender, background, skin = skinOf(seed), mood = 58, stress = 30, occupation, rank = 0, dead = false, detail = true }: FaceProps) {
  const clip = useId();
  const kid = clamp(1 - age / 17, 0, 1); // 1 = Neugeborenes
  const old = clamp((age - 52) / 32, 0, 1);
  const turnsGrey = 44 + roll(seed, 4) * 16;
  const grey = clamp((age - turnsGrey) / 22, 0, 1);
  const tone = SKIN[skin]!;
  const shade = mix(tone, '#7a2f1c', 0.2);
  const hairColor = mix(pick(skin >= 4 ? HAIR_DARK : HAIR_LIGHT, roll(seed, 5)), GREY, grey * 0.94);
  const style = styleOf(seed, gender, age);
  const w = 19.5 + roll(seed, 6) * 2 + kid * 2;
  const chin = 26 + roll(seed, 7) * 2 - kid * 4;
  const cy = 46 + kid * 8 + old * 1.5;
  const scale = 1 + kid * 0.04;
  const { back, front } = hair(style, w);

  const shoulder = (gender === 'male' ? 37 : gender === 'female' ? 32 : 34) - kid * 13 - old * 2;
  const top = 81 + kid * 3.5 + old * 1.5;
  const prison = occupation === 'prisoner';
  const ruler = occupation === 'ruler';
  const formal = !prison && !ruler && age >= 22 && rank >= 3;
  const cloth = prison ? '#e9e6df' : ruler ? '#8e2435' : formal ? pick(['#26303d', '#173f47', '#3a3436'], roll(seed, 8)) : pick(CLOTH, roll(seed, 8));
  const cloth2 = mix(cloth, parseInt(cloth.slice(1, 3), 16) > 150 ? '#14201f' : '#ffffff', 0.24);
  const cut = Math.floor(roll(seed, 9) * 4);

  const eyeY = 2 + kid * 5;
  const eyeX = 8.2 + kid * 0.8;
  const eyeR = 2.35 + kid * 0.9 - old * 0.25;
  const browY = eyeY - 7.2;
  const tense = clamp((stress - 45) / 45, 0, 1);
  const sad = clamp((45 - mood) / 40, 0, 1);
  const smile = clamp((mood - 50) / 40, -1, 1);
  const mouthY = 15.5 + kid * 0.5 - (smile < 0 ? smile * 1.5 : 0);
  const mouthW = 6.6 - kid * 1.2 - tense * 0.8;
  const beardRoll = gender === 'male' && age >= 22 ? roll(seed, 10) : 1;
  const glasses = age >= 8 && roll(seed, 11) < 0.16 + old * 0.3;
  const ink = '#2a1d1a';
  const browColor = mix(hairColor, skin >= 4 ? '#17100e' : '#4a3326', grey > 0.6 ? 0.15 : 0.45);
  const brow = (s: 1 | -1) => {
    // innen hoch = Kummer, innen tief = Anspannung
    const inner = browY - sad * 2.4 + tense * 2.2;
    const outer = browY + sad * 1.2 - tense * 0.6;
    return <path d={`M${s * (eyeX - 3.6)},${inner} Q${s * eyeX},${Math.min(inner, outer) - 1.2} ${s * (eyeX + 4)},${outer}`} />;
  };

  return (
    <g style={dead ? { filter: 'saturate(0.12) contrast(0.9)' } : undefined}>
      <clipPath id={clip}><circle cx="50" cy="50" r="50" /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="100" height="100" style={{ fill: background }} />
        <g transform={`translate(50 ${cy}) scale(${scale})`} fill={hairColor}>{back}</g>
        {/* Hals und Kleidung */}
        <path d={`M${43 + kid * 1.5},${cy + 12} L${43 + kid * 1.5},${top + 4} Q50,${top + 12} ${57 - kid * 1.5},${top + 4} L${57 - kid * 1.5},${cy + 12} Z`} fill={shade} />
        <path d={`M${50 - shoulder},106 C${50 - shoulder},${top + 7} ${50 - shoulder * 0.62},${top + 3} 42,${top - 1} Q50,${top + 9} 58,${top - 1} C${50 + shoulder * 0.62},${top + 3} ${50 + shoulder},${top + 7} ${50 + shoulder},106 Z`} fill={cloth} />
        {detail && !prison && !ruler && !formal && age >= 2 && (
          cut === 0 ? <path d={`M41.5,${top - 1.5} Q50,${top + 8.5} 58.5,${top - 1.5} L59.5,${top + 1.5} Q50,${top + 13} 40.5,${top + 1.5} Z`} fill={cloth2} />
            : cut === 1 ? <path d={`M42,${top - 2} L50,${top + 8} L44,${top + 14} L37.5,${top + 1} Z M58,${top - 2} L50,${top + 8} L56,${top + 14} L62.5,${top + 1} Z`} fill={cloth2} />
              : cut === 2 ? <path d={`M42.5,${top - 6} Q50,${top - 1} 57.5,${top - 6} L59,${top + 3} Q50,${top + 9} 41,${top + 3} Z`} fill={cloth2} /> : null)}
        {formal && <>
          <path d={`M42,${top - 1} Q50,${top + 7} 58,${top - 1} L52,106 L48,106 Z`} fill="#fdfdfb" />
          {roll(seed, 12) < (gender === 'male' ? 0.75 : 0.15) && <path d={`M48.3,${top + 5} L51.7,${top + 5} L53,106 L47,106 Z`} fill="#b0482f" />}
        </>}
        {prison && <g fill="#5b6b70">{[6, 13, 20].map((y) => <path key={y} d={`M${50 - shoulder},${top + y} Q50,${top + y + 5} ${50 + shoulder},${top + y} l0,3.4 Q50,${top + y + 8.4} ${50 - shoulder},${top + y + 3.4} Z`} />)}</g>}
        {ruler && <>
          <path d={`M36,${top} Q50,${top + 16} 64,${top} L69,${top + 7} Q50,${top + 27} 31,${top + 7} Z`} fill="#fbf7ef" />
          {detail && <g fill={ink}>{[[37, 7], [44, 12.5], [56, 12.5], [63, 7]].map(([x, y]) => <rect key={x} x={x! - 0.8} y={top + y! - 1.5} width="1.6" height="3.4" rx="0.8" />)}</g>}
        </>}
        {/* Kopf */}
        <g transform={`translate(50 ${cy}) scale(${scale})`}>
          <g fill={tone}><circle cx={-w} cy={eyeY + 2} r={4.1} /><circle cx={w} cy={eyeY + 2} r={4.1} /></g>
          <path d={`M${-w},-3 C${-w},-19 ${-w * 0.62},-26 0,-26 C${w * 0.62},-26 ${w},-19 ${w},-3 C${w},${12 + kid * 3} ${w * (0.6 + kid * 0.14)},${chin} 0,${chin} C${-w * (0.6 + kid * 0.14)},${chin} ${-w},${12 + kid * 3} ${-w},-3 Z`} fill={tone} />
          {beardRoll < 0.2 && <path d={`M${-w + 0.2},3 C${-w + 1},16 ${-w * 0.62},${chin + 2.5} 0,${chin + 2.5} C${w * 0.62},${chin + 2.5} ${w - 1},16 ${w - 0.2},3 C${w - 3},10 10,10.5 0,10.5 C-10,10.5 ${-w + 3},10 ${-w + 0.2},3 Z`} fill={hairColor} />}
          {beardRoll >= 0.2 && beardRoll < 0.32 && <path d="M-8.5,14 C-6,9.5 -2,9.8 0,11 C2,9.8 6,9.5 8.5,14 C5,13 -5,13 -8.5,14 Z" fill={hairColor} />}
          {beardRoll >= 0.32 && beardRoll < 0.42 && <path d={`M-6,${chin - 7} Q0,${chin - 5} 6,${chin - 7} Q5,${chin + 2.5} 0,${chin + 2.5} Q-5,${chin + 2.5} -6,${chin - 7} Z`} fill={hairColor} />}
          {(kid > 0.1 || smile > 0.35) && !dead && <g fill="#e0563c" opacity={0.14 + kid * 0.1}><circle cx={-12.5} cy={eyeY + 7.5} r={4} /><circle cx={12.5} cy={eyeY + 7.5} r={4} /></g>}
          {dead ? (
            <g fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round"><path d={`M${-eyeX - 3},${eyeY} q3,2.4 6,0`} /><path d={`M${eyeX - 3},${eyeY} q3,2.4 6,0`} /></g>
          ) : (
            <g fill={ink}>
              <ellipse cx={-eyeX} cy={eyeY} rx={eyeR} ry={eyeR * (1.12 - sad * 0.25)} /><ellipse cx={eyeX} cy={eyeY} rx={eyeR} ry={eyeR * (1.12 - sad * 0.25)} />
              {detail && <g fill="#fff" opacity="0.85"><circle cx={-eyeX + 0.8} cy={eyeY - 0.9} r={0.75} /><circle cx={eyeX + 0.8} cy={eyeY - 0.9} r={0.75} /></g>}
            </g>
          )}
          {age >= 2 && <g fill="none" stroke={browColor} strokeWidth={gender === 'male' ? 2 : 1.6} strokeLinecap="round">{brow(-1)}{brow(1)}</g>}
          {detail && <path d={`M-0.6,${eyeY + 3.5} q3.2,4.2 -1.6,4.6`} fill="none" stroke={shade} strokeWidth="1.5" strokeLinecap="round" />}
          {smile > 0.62 && !dead
            ? <path d={`M${-mouthW},${mouthY - 1.5} Q0,${mouthY - 0.4} ${mouthW},${mouthY - 1.5} Q${mouthW * 0.7},${mouthY + 5} 0,${mouthY + 5} Q${-mouthW * 0.7},${mouthY + 5} ${-mouthW},${mouthY - 1.5} Z`} fill="#fff" stroke={mix(shade, '#5a1d14', 0.45)} strokeWidth="1.3" strokeLinejoin="round" />
            : <path d={`M${-mouthW},${mouthY - smile * 1.6} Q0,${mouthY + (dead ? 0.5 : smile * 5)} ${mouthW},${mouthY - smile * 1.6}`} fill="none" stroke={beardRoll < 0.2 && grey < 0.4 ? mix(tone, '#ffffff', 0.1) : mix(shade, '#5a1d14', 0.5)} strokeWidth="1.9" strokeLinecap="round" />}
          {detail && (old > 0.15 || tense > 0.45) && (
            <g fill="none" stroke={shade} strokeWidth="1.1" strokeLinecap="round" opacity={0.55 + old * 0.45}>
              {old > 0.15 && <path d={`M${-mouthW - 3.6},${eyeY + 8} q-1.6,3.4 -0.4,6.2 M${mouthW + 3.6},${eyeY + 8} q1.6,3.4 0.4,6.2`} />}
              {old > 0.4 && <path d={`M${-eyeX - 4.4},${eyeY - 1} l-2.6,-1.4 M${-eyeX - 4.4},${eyeY + 1} l-2.8,0.5 M${eyeX + 4.4},${eyeY - 1} l2.6,-1.4 M${eyeX + 4.4},${eyeY + 1} l2.8,0.5`} />}
              {(old > 0.55 || tense > 0.45) && <path d={`M${-eyeX - 2.2},${eyeY + 4.6} q2.4,1.4 4.6,0.2 M${eyeX + 2.2},${eyeY + 4.6} q-2.4,1.4 -4.6,0.2`} />}
              {old > 0.3 && (style === 'ring' || style === 'bald' || style === 'receding') && <path d="M-8,-14.5 q8,-2 16,0" />}
            </g>
          )}
          {front && <g fill={hairColor}>{front}</g>}
          {glasses && (
            <g fill="#fff" fillOpacity="0.16" stroke={ink} strokeWidth={detail ? 1.3 : 1.8}>
              <rect x={-eyeX - 5.6} y={eyeY - 4.8} width="11" height="9.8" rx="4.4" /><rect x={eyeX - 5.4} y={eyeY - 4.8} width="11" height="9.8" rx="4.4" />
              <path d={`M${-eyeX + 5.4},${eyeY - 0.5} Q0,${eyeY - 2} ${eyeX - 5.4},${eyeY - 0.5}`} fill="none" />
            </g>
          )}
          {ruler && (
            <g>
              <path d="M-18,-21 L-20.5,-38 L-10.5,-30 L0,-41.5 L10.5,-30 L20.5,-38 L18,-21 Q0,-26 -18,-21 Z" fill={GOLD} stroke={GOLD} strokeWidth="1.6" strokeLinejoin="round" />
              {detail && <g fill="#a8323f"><circle cx="0" cy="-29.5" r="2.1" /><circle cx="-11.5" cy="-27" r="1.5" /><circle cx="11.5" cy="-27" r="1.5" /></g>}
            </g>
          )}
        </g>
      </g>
    </g>
  );
});

/** Nicht vom Nutzer entworfene Personen erben ihren Hautton von den Eltern. */
function inheritedSkin(w: World, p: Person, depth = 0): number {
  const parents = p.origin === 'user' || depth > 4 ? [] : p.parentIds.map((id) => w.people[id]).filter((x): x is Person => !!x);
  if (!parents.length) return skinOf(p.seed);
  const tones = parents.map((x) => inheritedSkin(w, x, depth + 1));
  const lo = Math.min(...tones);
  return Math.round(lo + (Math.max(...tones) - lo) * roll(p.seed, 1));
}
const step = (v: number, s: number) => Math.round(v / s) * s;
/** Gestufte Eigenschaften einer Person für <Face>, damit `memo` greift. */
export function faceProps(world: World, p: Person, sizePx: number): FaceProps {
  const a = ageOf(world, p);
  return {
    seed: p.seed, age: a < 18 ? Math.floor(a) : step(a, 2), gender: p.gender, background: personColor(p), skin: inheritedSkin(world, p),
    mood: step(p.state.mood, 5), stress: step(p.state.stress, 10), occupation: p.occupation, rank: p.job?.level ?? 0, dead: !p.alive, detail: sizePx >= DETAIL_PX,
  };
}

/** Gezeichnetes Porträt: altert sichtbar, Gesichtsausdruck folgt der Stimmung; verstorben = entsättigt. */
export function Portrait({ world, person, size }: { world: World; person: Person; size: number; tick: number }) {
  return (
    <svg className="vz-portrait" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Porträt von ${person.name}`}>
      <Face {...faceProps(world, person, size)} />
    </svg>
  );
}
/** Gleicher Stil für Entwürfe vor dem Start. */
export function DraftPortrait({ seed, age, gender, size }: { seed: number; age: number; gender: Person['gender']; size: number }) {
  return (
    <svg className="vz-portrait" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Porträt des Entwurfs">
      <Face seed={seed} age={age} gender={gender} background="var(--vz-draft)" detail={size >= DETAIL_PX} />
    </svg>
  );
}
