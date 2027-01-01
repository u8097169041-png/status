/** Mehrstufige Geschichten: Etwas bahnt sich an, spitzt sich zu und geht gut oder böse aus. */
import { addEvent, beyondLaw, clamp, living, shift, WEEKS } from '../core';
import type { Arc, Nation, Person, Politics, World } from '../types';
import { dice, leaderName, nationOf, newLeader, pickOf, SPAN, startWar } from './index';

interface Step { title: string; text: string; importance: number; valence: number; do?: (x: Scene) => void }
interface Story { target: 'nation' | 'ruler'; steps: [Step, Step, Step, Step] } // Anbahnung, Zuspitzung, gutes Ende, böses Ende
interface Scene { w: World; p: Politics; n: Nation; other: Nation; ruler: Person | null; r: () => number }

const hit = (x: Scene, approval: number, stability: number, economy = 0) => {
  x.n.approval = clamp(x.n.approval + approval);
  x.n.stability = clamp(x.n.stability + stability);
  x.n.economy = clamp(x.n.economy + economy);
};
const S = (title: string, text: string, importance: number, valence: number, act?: Step['do']): Step => ({ title, text, importance, valence, do: act });

/** {land} = Land, {nachbar} = zweites Land, {chef} = Regierende, {wer} = Person aus der Simulation. */
export const STORIES: Record<string, Story> = {
  plague: { target: 'nation', steps: [
    S('Rätselhafte Krankheit in {land}', 'Kliniken melden Fälle, die niemand einordnen kann.', 48, -35),
    S('{land} riegelt Städte ab', 'Der Erreger springt über. Flughäfen schließen, Regale leeren sich.', 66, -65, (x) => hit(x, -6, -8, -10)),
    S('Impfstoff aus {land}', 'Forschende stoppen die Seuche in letzter Minute. Das Land wird gefeiert.', 60, 60, (x) => hit(x, 12, 6, 4)),
    S('Die Seuche erreicht {nachbar}', 'Die Eindämmung ist gescheitert. Die Welt hält den Atem an.', 74, -75, (x) => { hit(x, -12, -14, -8); x.other.economy = clamp(x.other.economy - 12); x.other.stability = clamp(x.other.stability - 8); }),
  ] },
  leak: { target: 'nation', steps: [
    S('Gerüchte um geheime Akten in {land}', 'Eine anonyme Quelle kündigt Enthüllungen über {chef} an.', 38, -15),
    S('Das Datenleck von {land}', 'Millionen Dokumente zeigen Bestechung bis ganz nach oben.', 58, -40, (x) => hit(x, -14, -6)),
    S('{land} räumt auf', 'Gerichte ermitteln, Verantwortliche müssen gehen. Das Vertrauen kehrt zurück.', 46, 40, (x) => hit(x, 10, 8)),
    S('Die Zeugin verschwindet', 'In {land} verstummt die wichtigste Quelle. Massen ziehen vor den Regierungssitz.', 64, -55, (x) => hit(x, -12, -14)),
  ] },
  coup: { target: 'nation', steps: [
    S('Unruhe in der Armee von {land}', 'Offiziere treffen sich hinter verschlossenen Türen.', 42, -25),
    S('Panzer in der Hauptstadt von {land}', 'Teile der Armee stellen sich gegen {chef}. Niemand weiß, wer befiehlt.', 72, -60, (x) => hit(x, -4, -20, -5)),
    S('Putsch in {land} gescheitert', 'Die Bevölkerung stellt sich den Panzern in den Weg.', 60, 30, (x) => hit(x, 9, 10)),
    S('Die Generäle übernehmen {land}', 'Ausgangssperre, Zensur, Verhaftungen.', 76, -70, (x) => { if (!x.n.rulerId) { x.n.gov = 'autocracy'; x.n.leader = newLeader(x.r); delete x.n.office; x.n.approval = 35; } hit(x, 0, -8, -6); }),
  ] },
  boom: { target: 'nation', steps: [
    S('Fund in {land}', 'Unter der Erde liegt ein Rohstoff, den die ganze Welt braucht.', 40, 35),
    S('Alle wollen nach {land}', 'Investoren und Gesandte geben sich die Klinke in die Hand.', 44, 30, (x) => hit(x, 6, 0, 14)),
    S('Wohlstand für {land}', 'Schulen, Kliniken, neue Bahnen: Der Reichtum kommt bei vielen an.', 46, 60, (x) => hit(x, 14, 10, 8)),
    S('Streit um die Beute', '{nachbar} erhebt Anspruch auf den Fund in {land}.', 66, -50, (x) => { hit(x, -5, -8); if (x.other.military > 35 && x.p.wars.length < 4 && x.r() < 0.5) startWar(x.w, x.p, x.other, x.n, 'der Streit um einen Rohstofffund'); }),
  ] },
  signal: { target: 'nation', steps: [
    S('Seltsames Signal über {land}', 'Teleskope empfangen ein Muster, das sich wiederholt. Die Fachwelt streitet.', 50, 5),
    S('Das Signal antwortet', 'Auf eine Nachricht aus {land} folgt nach Tagen eine Reaktion. Kirchen füllen sich, Börsen beben.', 72, -10, (x) => { for (const n of x.p.nations) n.stability = clamp(n.stability - 3); }),
    S('Die Welt rückt zusammen', 'Rivalen beschließen, gemeinsam zu forschen.', 62, 55, (x) => { for (const k of Object.keys(x.p.relations)) x.p.relations[k] = Math.round(clamp(x.p.relations[k]! + 15, -100, 100)); }),
    S('Panik in {land}', 'Gerüchte über eine Ankunft lösen Hamsterkäufe und Gewalt aus.', 66, -55, (x) => hit(x, -8, -16, -8)),
  ] },
  attack: { target: 'ruler', steps: [
    S('Verschwörung gegen {wer}', 'Im Verborgenen bereitet jemand etwas vor.', 52, -30),
    S('Anschlag auf {wer}', 'Schüsse bei einem öffentlichen Auftritt. Stundenlang weiß niemand, wie es steht.', 80, -70, (x) => { shift(x.ruler!, 'stress', 20); }),
    S('{wer} überlebt unverletzt', 'Die Bilder gehen um die Welt. Viele halten es für ein Zeichen.', 70, 20, (x) => { x.ruler!.reputation = clamp(x.ruler!.reputation + 10); shift(x.ruler!, 'entitlement', 8); }),
    S('{wer} schwer verletzt', 'Die Macht wankt, Nachfolger bringen sich in Stellung.', 78, -65, (x) => { shift(x.ruler!, 'health', beyondLaw(x.ruler!) ? -5 : -35); x.ruler!.values.safety = clamp(x.ruler!.values.safety + 25); }),
  ] },
};

const fill = (s: string, x: Scene) => s.replaceAll('{land}', x.n.name).replaceAll('{nachbar}', x.other.name).replaceAll('{chef}', leaderName(x.w, x.n)).replaceAll('{wer}', x.ruler?.name ?? '');
function tell(x: Scene, step: Step) {
  step.do?.(x);
  addEvent(x.w, { kind: 'society', who: x.ruler ? [x.ruler.id] : [], importance: step.importance, valence: step.valence, title: fill(step.title, x), text: fill(step.text, x) });
}
function scene(w: World, p: Politics, a: Arc, r: () => number): Scene | null {
  const n = nationOf(p, a.nation), other = nationOf(p, a.other);
  const ruler = a.ruler ? w.people[a.ruler] : null;
  return n && other && STORIES[a.story] && (!a.ruler || ruler?.alive) ? { w, p, n, other, ruler: ruler ?? null, r } : null;
}

const PER_YEAR = 2.5; // neue Geschichten je Jahr
const MAX_OPEN = 3;
export function arcsTick(w: World, p: Politics): void {
  for (const a of [...p.arcs]) {
    if (w.week < a.next) continue;
    const r = dice(w, `arc${a.story}${a.nation}`);
    const x = scene(w, p, a, r);
    const story = STORIES[a.story];
    if (!x || !story) { p.arcs.splice(p.arcs.indexOf(a), 1); continue; }
    if (a.stage === 0) { tell(x, story.steps[1]); a.stage = 1; a.next = w.week + 8; continue; }
    const good = r() < 0.35 + (x.ruler ? (beyondLaw(x.ruler) ? 0.4 : 0.15) : x.n.stability / 250);
    tell(x, story.steps[good ? 2 : 3]);
    p.arcs.splice(p.arcs.indexOf(a), 1);
  }
  const r = dice(w, 'newarc');
  if (p.arcs.length >= MAX_OPEN || r() > (PER_YEAR * SPAN * w.settings.chance) / WEEKS) return;
  const rulers = living(w).filter((h) => p.nations.some((n) => n.rulerId === h.id));
  const open = new Set(p.arcs.map((a) => a.story));
  const key = pickOf(r, Object.keys(STORIES).filter((k) => !open.has(k) && (STORIES[k]!.target === 'nation' || rulers.length)));
  if (!key) return;
  const ruler = STORIES[key]!.target === 'ruler' ? pickOf(r, rulers) : null;
  const n = ruler ? pickOf(r, p.nations.filter((x) => x.rulerId === ruler.id)) : pickOf(r, p.nations);
  const arc: Arc = { story: key, nation: n.key, other: pickOf(r, p.nations.filter((x) => x !== n)).key, ruler: ruler?.id ?? null, stage: 0, next: w.week + 8 };
  p.arcs.push(arc);
  tell(scene(w, p, arc, r)!, STORIES[key]!.steps[0]);
}
