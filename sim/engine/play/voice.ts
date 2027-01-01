/** Wie jemand reagiert: Haltung zur gesteuerten Person, Variantenwahl ohne Wiederholung, Antworten aus dem Zustand. */
import { age, isKin, rel, type Ctx } from '../core';
import type { Person, Relation, World } from '../types';
import { ACT, SAY, type Stance } from './lines';

const RECENT = 24; // so viele letzte Zeilen sind für Wiederholungen gesperrt
const FEAR_AFRAID = 50;
const MIGHT_GAP = 40; // ab diesem Vielfachen der Machtzahl reicht schon wenig Furcht

export function stanceOf(w: World, r: Person, me: Person): Stance {
  const e = rel(w, r.id, me.id);
  const fear = e?.fear ?? 0;
  const ratio = me.might.total / Math.max(0.05, r.might.total);
  if (fear > FEAR_AFRAID || (ratio > MIGHT_GAP && fear > 20) || (me.power - r.power > 45 && r.traits.courage < 45 && fear > 15)) return 'afraid';
  if ((e?.grievance ?? 0) > 35 && r.traits.courage > 55) return 'defiant';
  if ((e?.affection ?? 0) < -15 || (e?.grievance ?? 0) > 45) return 'cold';
  if (age(w, r) < 11) return 'kid';
  if ((e?.affection ?? 0) > 35) return 'warm';
  if (r.power - me.power > 35 && r.traits.empathy < 45) return 'superior';
  return 'neutral';
}
/** Siezen: Fremde und Vorgesetzte unter Erwachsenen. Dann nur Varianten ohne „du“. */
export function formal(w: World, r: Person, me: Person): boolean {
  const e = rel(w, r.id, me.id);
  if (age(w, r) < 16 || age(w, me) < 16 || isKin(e)) return false;
  return !e || e.kind === 'stranger' || e.kind === 'boss' || e.kind === 'ruler';
}
const DU = /\b(du|dir|dich|dein\w*)\b/i;

const FALLBACK: Record<Stance, Stance[]> = {
  warm: ['warm', 'neutral'], neutral: ['neutral', 'warm'], cold: ['cold', 'neutral'], afraid: ['afraid', 'neutral'], defiant: ['defiant', 'cold', 'neutral'],
  superior: ['superior', 'cold', 'neutral'], kid: ['kid', 'warm', 'neutral'],
};
function recent(w: World): Set<string> {
  return new Set(w.scene.slice(-RECENT).map((l) => l.text));
}
/** Beliebige Variante, die zuletzt nicht fiel; sind alle gefallen, die am längsten zurückliegende. */
export function choose(c: Ctx, variants: string[]): string {
  const used = recent(c.w);
  const fresh = variants.filter((v) => !used.has(v));
  if (fresh.length) return c.rng.pick(fresh);
  const last = (v: string) => c.w.scene.map((l) => l.text).lastIndexOf(v);
  return [...variants].sort((a, b) => last(a) - last(b))[0]!;
}
export interface Vars { n: string; o: string; x?: string }
export const fill = (s: string, v: Vars) => s.replace(/\{(\w)\}/g, (_m, k: keyof Vars) => v[k] ?? '');

function bank(table: Record<string, string[]>, key: string, stance: Stance): string[] {
  for (const s of FALLBACK[stance]) if (table[`${key}.${s}`]) return table[`${key}.${s}`]!;
  return [];
}
/** Gesprochener Satz oder null, wenn es für diese Lage keinen gibt. */
export function sayLine(c: Ctx, key: string, r: Person, me: Person, stance = stanceOf(c.w, r, me)): string | null {
  let list = SAY[key] ?? bank(SAY, key, stance);
  if (stance === 'neutral' || stance === 'warm') {
    const extra = r.traits.intelligence > 68 ? SAY[`${key}.smart`] : r.traits.intelligence < 35 ? SAY[`${key}.simple`] : undefined;
    if (extra && c.rng.chance(0.45)) list = extra;
  }
  if (formal(c.w, r, me)) {
    const polite = list.filter((s) => !DU.test(s));
    list = polite.length ? polite : ['Verstehe.', 'Nun gut.', 'Wenn es so ist.'];
  }
  if (!list.length) return null;
  const vars = { n: r.firstName, o: me.firstName };
  return choose(c, list.map((s) => fill(s, vars)));
}
export function actLine(c: Ctx, key: string, r: Person, me: Person, stance = stanceOf(c.w, r, me)): string | null {
  const list = ACT[key] ?? bank(ACT, key, stance);
  if (!list.length) return null;
  return choose(c, list.map((s) => fill(s, { n: r.firstName, o: me.firstName })));
}

// ---------- Antworten aus dem Zustand ----------
const feel = (e: Relation | undefined) => ({ aff: e?.affection ?? 0, trust: e?.trust ?? 35, fear: e?.fear ?? 0, grief: e?.grievance ?? 0 });
const grade = (g: number) => g.toFixed(1).replace('.', ',');

function howAreYou(c: Ctx, r: Person, me: Person): string[] {
  const s = r.state;
  const e = feel(rel(c.w, r.id, me.id));
  if (e.fear > FEAR_AFRAID) return ['Gut, alles gut, wirklich.', 'Bestens, danke der Nachfrage.', 'Kein Grund zur Sorge, ehrlich.'];
  if (e.trust < 30 || e.aff < -15) return ['Geht schon.', 'Gut genug.', 'Wie soll’s schon gehen.', 'Passt.'];
  const ill = r.conditions.find((x) => x.severity > 35);
  if (ill) return [`Nicht so gut, ${ill.label} macht mir zu schaffen.`, `Ehrlich? ${ill.label} – ich hatte bessere Tage.`];
  if (s.stress > 68) return ['Mir wächst gerade alles über den Kopf.', 'Total gestresst, frag lieber nicht.', 'Ich komme kaum zum Durchatmen.'];
  if (s.mood < 32) return ['Nicht gut, ehrlich gesagt.', 'Irgendwie ist gerade alles schwer.', 'Schlecht, aber lieb, dass du fragst.'];
  if (s.loneliness > 68) return ['Ein bisschen einsam in letzter Zeit.', 'Besser, jetzt wo jemand fragt.'];
  if (s.energy < 30) return ['Todmüde.', 'Ich könnte auf der Stelle einschlafen.'];
  if (s.mood > 70) return ['Richtig gut, danke!', 'Bestens, könnte ewig so weitergehen.', 'Gerade läuft es einfach.'];
  return ['Ganz okay, und dir?', 'Kann nicht klagen.', 'So weit alles gut.', 'Durchwachsen, aber es geht.'];
}
function work(r: Person): string[] {
  const ed = r.education;
  if (ed.track) {
    const what = ed.track === 'university' ? 'Das Studium' : ed.track === 'vocational' ? 'Die Ausbildung' : 'Die Schule';
    if (ed.grade < 2.3) return [`${what} läuft super, Schnitt ${grade(ed.grade)}.`, `Gut, ich stehe bei ${grade(ed.grade)}.`];
    if (ed.grade > 3.8) return [`${what}? Frag nicht, Schnitt ${grade(ed.grade)}.`, 'Ich komme einfach nicht hinterher.'];
    return [`${what} läuft so mittel, ${grade(ed.grade)} im Schnitt.`, 'Geht schon, könnte besser sein.'];
  }
  if (r.job) {
    const t = r.job.title;
    if (r.job.satisfaction > 65) return [`Als ${t} bin ich gerade richtig zufrieden.`, 'Macht Spaß, ehrlich.'];
    if (r.job.satisfaction < 35) return [`Als ${t} reicht es mir langsam.`, 'Ich würde am liebsten hinschmeißen.'];
    return [`Als ${t} gibt es immer was zu tun.`, 'Der übliche Trott.'];
  }
  return r.occupation === 'unemployed' ? ['Ich suche noch, es ist zäh.', 'Noch nichts, leider.'] : r.occupation === 'retired' ? ['Rente, endlich Ruhe.'] : ['Nichts Besonderes, der Alltag.'];
}
function plans(c: Ctx, r: Person, me: Person): string[] {
  const e = feel(rel(c.w, r.id, me.id));
  const goal = r.goals.filter((g) => g.status === 'active').sort((a, b) => b.priority - a.priority)[0];
  const secret = goal && (goal.targetId === me.id && ['revenge', 'overthrow', 'escape'].includes(goal.kind) || e.fear > FEAR_AFRAID || e.trust < 25);
  if (secret) return ['Nichts Besonderes.', 'Ach, dies und das.', 'Warum willst du das wissen?'];
  if (!goal) return ['Gerade nichts Großes, mal sehen.', 'Keine Pläne, ich lasse es auf mich zukommen.'];
  const label = goal.label.replace(/^Sich /, 'mich ').replace(/^(Einen|Eine|Ein|Den|Die|Das|Der|Endlich|Wieder|Mehr) /, (m) => m.toLowerCase()).replace(/[.!]$/, '');
  const head = label.charAt(0).toUpperCase() + label.slice(1);
  return [`Vor allem eins: ${label}.`, `${head}, das ist gerade mein Ziel.`, `Ich denke oft an eins: ${label}.`];
}
function opinion(c: Ctx, r: Person, me: Person, x: Person): string[] {
  const e = feel(rel(c.w, r.id, x.id));
  const toMe = feel(rel(c.w, r.id, me.id));
  const n = x.firstName;
  const meX = feel(rel(c.w, me.id, x.id));
  if (toMe.fear > FEAR_AFRAID) return meX.aff < 0 ? [`${n}? Da sehe ich es wie du.`, `Von ${n} halte ich nichts, wenn du nichts davon hältst.`] : [`${n} ist in Ordnung, denke ich.`];
  if (toMe.trust < 30) return [`Über ${n} sage ich lieber nichts.`, `${n}? Das bleibt bei mir.`];
  if (!rel(c.w, r.id, x.id)) return [`${n}? Kenne ich kaum.`, `Mit ${n} hatte ich noch nicht viel zu tun.`];
  if (e.fear > 40) return [`Vor ${n} habe ich ehrlich gesagt Angst.`, `Sei vorsichtig mit ${n}.`];
  if (e.aff < -40) return [`${n} kann mir gestohlen bleiben.`, `Hör mir auf mit ${n}.`];
  if (e.aff < -10 || e.grief > 35) return [`Mit ${n} habe ich so meine Probleme.`, `${n} und ich, das ist schwierig.`];
  if (e.aff > 55) return [`${n} ist mir richtig wichtig.`, `Auf ${n} lasse ich nichts kommen.`];
  if (e.aff > 20) return [`Ich mag ${n}.`, `${n} ist echt in Ordnung.`, `Mit ${n} komme ich gut klar.`];
  return [`${n}? Ganz okay, glaube ich.`, `Zu ${n} habe ich keine große Meinung.`];
}
function relationQ(c: Ctx, intent: string, r: Person, me: Person): string[] {
  const e = feel(rel(c.w, r.id, me.id));
  const scared = e.fear > FEAR_AFRAID;
  switch (intent) {
    case 'loveQ': return scared ? ['Ja … natürlich.'] : e.aff > 60 ? ['Ja, sehr sogar.', 'Mehr, als du denkst.'] : e.aff > 25 ? ['Ich hab dich gern, aber das ist ein großes Wort.'] : ['Nein, das kann ich nicht behaupten.', 'Nicht so, wie du es meinst.'];
    case 'trustQ': return scared ? ['Selbstverständlich.'] : e.trust > 65 ? ['Blind.', 'Ja, das tue ich.'] : e.trust > 35 ? ['Meistens.', 'Im Großen und Ganzen, ja.'] : ['Ehrlich gesagt: nein.', 'Noch nicht wieder.'];
    case 'fearQ': return e.fear > 70 ? ['Nein … nein, warum sollte ich?'] : e.fear > 30 ? ['Ein bisschen, ja.', 'Manchmal schon.'] : ['Vor dir? Nein.', 'Warum sollte ich?'];
    case 'angryQ': return scared ? ['Nein, überhaupt nicht.'] : e.grief > 45 || e.aff < -20 ? ['Ja, und du weißt, warum.', 'Das kannst du wohl sagen.'] : e.grief > 20 ? ['Ein bisschen schon noch.', 'Ich bin noch nicht ganz drüber weg.'] : ['Nein, alles gut.', 'Quatsch, wieso denn?'];
    default: return scared ? ['Ja, natürlich mag ich dich.'] : e.aff > 45 ? ['Na klar, was für eine Frage.', 'Sehr sogar.'] : e.aff > 5 ? ['Du bist schon in Ordnung.', 'Ja, ich mag dich.'] : e.aff > -25 ? ['Ich kenne dich ja kaum richtig.', 'Das wird sich zeigen.'] : ['Nicht besonders, ehrlich.', 'Nein.'];
  }
}
/** Antwort auf eine Frage, die sich aus dem Zustand beantworten lässt; sonst null. */
export function answer(c: Ctx, intent: string, r: Person, me: Person, about: Person | null): string | null {
  let list: string[] | null = null;
  if (intent === 'howAreYou') list = howAreYou(c, r, me);
  else if (intent === 'work') list = work(r);
  else if (intent === 'doing') list = work(r);
  else if (intent === 'plans') list = plans(c, r, me);
  else if (intent === 'age') list = [`${Math.floor(age(c.w, r))}.`, `Ich bin ${Math.floor(age(c.w, r))}.`];
  else if (intent === 'where') list = about && about !== r ? [`Keine Ahnung, wo ${about.firstName} gerade steckt.`, `${about.firstName} war vorhin noch hier, glaube ich.`, `Frag mich nicht, ich habe ${about.firstName} heute nicht gesehen.`] : null;
  else if (intent === 'opinion') list = about && about !== r ? opinion(c, r, me, about) : null;
  else if (['loveQ', 'trustQ', 'fearQ', 'angryQ', 'likeQ'].includes(intent)) list = relationQ(c, intent, r, me);
  if (!list) return null;
  if (formal(c.w, r, me)) {
    const polite = list.filter((s) => !DU.test(s));
    list = polite.length ? polite : ['Darüber möchte ich lieber nicht sprechen.'];
  }
  return choose(c, list);
}
