/** Amt und Machtkreis: Wer regiert wo, und ist das eine Demokratie oder eine Diktatur? */
import { areaPopulation, mean } from './folk/groups';
import type { FolkArea, Nation, Person, World } from './types';

export type Regime = 'Demokratie' | 'Autoritär regiert' | 'Diktatur' | 'Monarchie' | 'Fremdherrschaft';
export interface Seat {
  title: string; // „Präsidentin von Frankreich“
  place: string;
  regime: Regime;
  areas: FolkArea[];
  nations: Nation[];
  people: number;
  support: number | null;
}
const bare = (s: string) => s.replace(/^(die|der|das) /i, '');
/** „von der Ukraine“, „von den USA“ */
const from = (land: string) => (/^die (usa)$/i.test(land) ? `von den ${bare(land)}` : /^die niederlande$/i.test(land) ? 'von den Niederlanden' : land.startsWith('die ') ? `von der ${bare(land)}` : `von ${land}`);

export function seatOf(w: World, p: Person): Seat | null {
  if (!p.alive) return null;
  const areas = (w.folk?.areas ?? []).filter((a) => a.rulerId === p.id && a.part > 0);
  const world = w.globe.rulerId === p.id;
  const lands = areas.filter((a) => !a.key.startsWith('region:'));
  const nations = (w.politics?.nations ?? []).filter((n) => n.rulerId === p.id || lands.some((a) => bare(a.name) === n.name));
  if (!world && !areas.length && !nations.length) return null;
  const control = areas.length ? areas.reduce((s, a) => s + (a.policy.control + a.policy.propaganda) / 2, 0) / areas.length : 30;
  const job = p.job?.title ?? '';
  const regime: Regime = /^(könig|kaiser|sultan|fürst|kronprinz)/i.test(job) ? 'Monarchie'
    : areas.length > 0 && areas.every((a) => a.conquered) ? 'Fremdherrschaft'
      : /diktator|machthaber|tyrann/i.test(job) || control > 60 ? 'Diktatur'
        : control > 40 || (nations.length > 0 && nations.every((n) => n.gov === 'autocracy')) ? 'Autoritär regiert' : 'Demokratie';
  const names = [...new Set([...lands.map((a) => a.name), ...nations.map((n) => n.name)])].filter((n, i, all) => all.findIndex((m) => bare(m) === bare(n)) === i);
  // „Reich“ allein sagt nichts: Namen aus der Beschreibung holen
  const realm = /(Königreich|Kaiserreich|Fürstentum)s? (\p{Lu}\p{L}+)/u.exec(`${p.bio} ${w.description}`);
  const named = names.filter((n) => !n.startsWith('Das Land')).map((n) => (n === 'Reich' ? (realm?.[2] ?? n) : n));
  const place = world ? 'die ganze Welt' : named.length ? `${named.slice(0, 3).join(', ')}${named.length > 3 ? ` und ${named.length - 3} weitere Länder` : ''}` : (names[0] ?? areas[0]?.name ?? 'ein Gebiet');
  const office = /(präsident|kanzler|minister|könig|kaiser|diktator|sultan|fürst|kronprinz|führer|herrscher|regierungschef)/i.test(job) ? job.replace(/\s+(von|der|des)\s.*$/i, '') : regime === 'Demokratie' ? 'Regierungsspitze' : 'Machthaber';
  const title = world ? 'Weltherrscher' : named.length ? `${office} ${place === 'Reich' ? 'eines Reiches' : from(place)}` : office;
  const people = areas.reduce((s, a) => s + areaPopulation(w, a), 0);
  const support = areas.length ? Math.round(areas.reduce((s, a) => s + mean(a, 'support') * areaPopulation(w, a), 0) / Math.max(1, people)) : nations.length ? Math.round(nations.reduce((s, n) => s + n.approval, 0) / nations.length) : null;
  return { title, place, regime, areas, nations, people, support };
}
/** Große Macht: ein Amt, ein Imperium oder Kräfte. Darunter spielt sich das Leben im privaten Kreis ab. */
export const isMighty = (w: World, p: Person): boolean => p.alive && (p.might.total >= 10_000 || /mafiaboss/i.test(p.job?.title ?? '') || seatOf(w, p) !== null);
