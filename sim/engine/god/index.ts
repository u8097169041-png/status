/**
 * Übermächtige leben kein Alltagsleben: keine Krankheit, kein Gefängnis, keine Geldsorgen, kein Chef.
 * Statt der gewöhnlichen Entscheidungen handeln sie selbst an Imperium, Ländern und Menschen.
 */
import { addEvent, age, clamp, type Ctx, hash, living, shift } from '../core';
import { addFollowers } from './reach';
import { dice, endWar, leaderName, pickOf, relationOf, setRelation } from '../nations/index';
import { ABILITIES, GODLIKE_TEXT, MAFIA_TEXT, REALITY } from '../persona/godlike';
import type { Nation, Person, Politics, World } from '../types';

const MIGHT = 1e11;
export const godlike = (p: Person): boolean => p.powers.reduce((a, x) => a + (x.kind === 'supernatural' ? x.might : 0), 0) >= MIGHT;
const FORTUNE = 2e12; // mehr als jeder andere Mensch

/** Aus der Beschreibung nachtragen, was in älteren Welten noch fehlt. Nichts wird entfernt. */
function awaken(p: Person, adult: boolean, week: number): void {
  if (p.flags['god.read']) return;
  p.flags['god.read'] = 1;
  if (!GODLIKE_TEXT.test(p.bio)) return;
  const add = (x: Omit<Person['powers'][number], 'id' | 'sinceWeek'>) => { if (!p.powers.some((y) => y.label === x.label)) p.powers.push({ ...x, id: `${p.id}-g${p.powers.length}`, sinceWeek: week }); };
  add({ ...REALITY });
  for (const [re, label, might] of ABILITIES) if (re.test(p.bio)) add({ kind: 'supernatural', label, might, reliability: 95 });
  if (adult && MAFIA_TEXT.test(p.bio)) add({ kind: 'followers', label: 'Weltweites Syndikat', might: 2e6, reliability: 90 });
}

function sustain(p: Person): void {
  p.state.health = 100;
  p.state.stress = Math.min(p.state.stress, 15);
  p.state.mood = Math.max(p.state.mood, 55);
  p.state.selfEsteem = Math.max(p.state.selfEsteem, 85);
  p.conditions = [];
  p.prisonUntil = null;
  p.money = Math.max(p.money, FORTUNE);
}

/** Ob jemand eher schützt oder unterwirft, folgt aus dem Charakter. */
const kind = (p: Person) => p.traits.empathy + p.values.fairness - p.values.power > 45;

interface Deed { id: string; when: (x: Scene) => boolean; run: (x: Scene) => [title: string, text: string, importance: number, valence: number] }
interface Scene { w: World; p: Person; pol: Politics; r: () => number; mine: Nation[]; free: Nation[]; good: boolean }

const rule = (x: Scene, n: Nation, approval: number) => {
  n.rulerId = x.p.id;
  x.p.flags[`god.land.${n.key}`] = 1;
  n.approval = approval;
};
const DEEDS: Deed[] = [
  { id: 'empire', when: () => true, run: (x) => {
    x.p.money += Math.round(2e10 + x.r() * 2e11);
    const where = pickOf(x.r, x.pol.nations);
    where.economy = clamp(where.economy + (x.good ? 8 : -2));
    addFollowers(x.p, 'Weltweites Syndikat', 5e4 + x.r() * 5e5, x.w.week);
    return [`${x.p.firstName}s Imperium wächst in ${where.name}`, x.good ? `Neue Firmen, Arbeitsplätze und stille Hilfen: ${x.p.firstName} kauft sich Loyalität.` : `Häfen, Banken und Behörden in ${where.name} gehorchen jetzt im Verborgenen ${x.p.firstName}.`, 46, x.good ? 30 : -30];
  } },
  { id: 'shadow', when: (x) => x.free.length > 0, run: (x) => {
    const n = pickOf(x.r, x.free);
    const old = leaderName(x.w, n);
    rule(x, n, x.good ? 68 : 38);
    n.stability = clamp(n.stability + (x.good ? 10 : -10));
    return [`${x.p.firstName} übernimmt ${n.name}`, x.good ? `${old} tritt nach einem einzigen Gespräch zurück. Viele atmen auf.` : `${old} erwacht und merkt: Armee, Gerichte und Konten hören nicht mehr auf die Regierung.`, 80, x.good ? 25 : -55];
  } },
  { id: 'peace', when: (x) => x.pol.wars.length > 0 && x.good, run: (x) => {
    const war = pickOf(x.r, x.pol.wars);
    const names = [war.a, war.b].map((k) => x.pol.nations.find((n) => n.key === k)!.name);
    endWar(x.w, x.pol, war, `Alle Waffen in ${names.join(' und ')} heben sich gleichzeitig in die Luft und zerfallen zu Staub.`);
    x.p.reputation = clamp(x.p.reputation + 6);
    return [`${x.p.firstName} beendet einen Krieg mit bloßen Gedanken`, `${names.join(' und ')} stehen ohne Waffen da. Die Welt weiß nicht, ob sie jubeln oder zittern soll.`, 85, 60];
  } },
  { id: 'heal', when: (x) => x.good, run: (x) => {
    const n = pickOf(x.r, x.pol.nations);
    n.economy = clamp(n.economy + 12);
    n.stability = clamp(n.stability + 10);
    n.approval = clamp(n.approval + 8);
    return [`Wunder in ${n.name}`, `Über Nacht sind Kliniken leer, Felder grün und Brücken repariert. Gerüchte nennen ${x.p.firstName}.`, 62, 70];
  } },
  { id: 'punish', when: (x) => !x.good && x.pol.nations.some((q) => q.rulerId !== x.p.id), run: (x) => {
    const n = pickOf(x.r, x.pol.nations.filter((q) => q.rulerId !== x.p.id));
    n.stability = clamp(n.stability - 20);
    n.economy = clamp(n.economy - 12);
    for (const q of x.mine) setRelation(x.pol, q, n, relationOf(x.pol, q, n) - 40);
    return [`${n.name} legt sich mit ${x.p.firstName} an`, `Als Antwort schwebt das Regierungsviertel hundert Meter über dem Boden. Nach drei Tagen kommt die Entschuldigung.`, 74, -60];
  } },
  { id: 'giant', when: () => true, run: (x) => {
    const n = pickOf(x.r, x.pol.nations);
    for (const q of x.pol.nations) q.stability = clamp(q.stability - 4);
    return [`Ein Gigant vor der Küste von ${n.name}`, `Höher als jeder Wolkenkratzer steht eine Kreatur im Meer und verschwindet dann spurlos. Nur wenige wissen, dass es ${x.p.firstName} war.`, 68, -20];
  } },
  { id: 'secret', when: (x) => !x.p.flags['god.known'], run: (x) => {
    if (x.r() < 0.35) {
      x.p.flags['god.known'] = 1;
      for (const q of x.pol.nations) q.stability = clamp(q.stability - (x.good ? 3 : 12));
      return [`Die Welt erfährt, wer ${x.p.name} ist`, 'Aufnahmen lassen keinen Zweifel. Regierungen tagen in Bunkern, Menschen bauen Altäre oder fliehen.', 90, x.good ? 20 : -45];
    }
    return [`Ein Geheimdienst jagt ${x.p.firstName}`, `Die Akte wächst. Dann wechselt ${x.p.firstName} Gesicht und Namen, und die Ermittler verhören sich gegenseitig.`, 55, -10];
  } },
  { id: 'world', when: (x) => x.mine.length >= 8 && !x.w.globe.rulerId && !!x.p.flags['god.known'], run: (x) => {
    x.w.globe.rulerId = x.p.id;
    for (const n of x.pol.nations) rule(x, n, x.good ? 62 : 35);
    for (const war of [...x.pol.wars]) endWar(x.w, x.pol, war);
    return [`${x.p.name} herrscht über die ganze Welt`, 'Keine Regierung widersetzt sich mehr. Was nun geschieht, entscheidet ein einziger Wille.', 90, x.good ? 30 : -50];
  } },
  { id: 'family', when: (x) => living(x.w).some((o) => o.id !== x.p.id), run: (x) => {
    const o = pickOf(x.r, living(x.w).filter((h) => h.id !== x.p.id));
    shift(o, 'health', 100);
    o.money += x.good ? 5e6 : 5e5;
    shift(o, 'mood', 15);
    return [`${x.p.firstName} greift in das Leben von ${o.firstName} ein`, `Schulden weg, Krankheit weg, Bedrohung weg. ${o.firstName} fragt sich, was das kosten wird.`, 50, 35];
  } },
];

const PACE = 8; // alle acht Wochen eine Tat
export function godTick(c: Ctx, p: Person): void {
  const { w } = c;
  const adult = age(w, p) >= 16;
  awaken(p, adult, w.week);
  if (!godlike(p)) return;
  sustain(p);
  const pol = w.politics;
  if (!pol || !adult || w.controlledId === p.id || (w.week + hash(p.id)) % PACE !== 0) return;
  // Übernommene Länder bleiben übernommen
  const mine = pol.nations.filter((n) => p.flags[`god.land.${n.key}`]);
  for (const n of mine) { n.rulerId = p.id; n.approval = clamp(n.approval + (kind(p) ? 2 : -0.5)); }
  const x: Scene = { w, p, pol, r: dice(w, `god${p.id}`), mine, free: pol.nations.filter((n) => !n.rulerId && (p.values.power > 55 || n.stability < 40)), good: kind(p) };
  const done = p.flags['god.last'] ?? -1;
  const open = DEEDS.map((d, i) => [d, i] as const).filter(([d, i]) => i !== done && d.when(x));
  if (!open.length) return;
  const [deed, i] = pickOf(x.r, open);
  p.flags['god.last'] = i;
  const [title, text, importance, valence] = deed.run(x);
  addEvent(w, { kind: 'power', who: [p.id], title, text, importance, valence });
}
