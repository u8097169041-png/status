/** Eingriffe des Nutzers in eine laufende Simulation. */
import { addEvent, age, bump, clamp, ctxOf, ensureRel, euro, newId, rel, remember, type Ctx } from './core';
import { computeMight, formatMight } from './globe/index';
import { addCondition, die, giveJob, insolvency, jobByKey, loseJob, pickJob, setPhase, startPregnancy, succeed } from './life/index';
import { initMind } from './mind/index';
import { addPersonFromDraft } from './setup';
import { sample } from './sim';
import { canRomance, initSocial, setRelation } from './social/index';
import { UNLIMITED_MIGHT, type Goal, type Id, type Need, type Person, type PersonDraft, type PowerSourceKind, type RelationKind, type Skill, type State, type Trait, type Value, type World } from './types';

/** Fertige Schicksalsereignisse, auslösbar per Knopf oder Freitext. */
export const FATE_KEYS = [
  'lottery', 'inheritance', 'bankruptcy', 'jobLoss', 'promotion', 'newJob', 'accident', 'illness', 'recovery', 'scandal', 'fame', 'arrest', 'release',
  'betrayal', 'breakup', 'fallInLove', 'reconcile', 'fight', 'powerGain', 'powerLoss', 'burglary', 'schoolChange', 'therapy', 'pregnancy', 'death', 'recession', 'boom',
] as const;
export type FateKey = (typeof FATE_KEYS)[number];
export type NumericField = `traits.${Trait}` | `state.${State}` | `needs.${Need}` | `skills.${Skill}` | `values.${Value}` | 'basePower' | 'reputation' | 'money';
export type Intervention =
  | { type: 'set'; who: Id; field: NumericField; value: number }
  | { type: 'identity'; who: Id; patch: { name?: string; bio?: string } }
  | { type: 'fate'; key: FateKey; who: Id; other?: Id }
  | { type: 'relation'; a: Id; b: Id; kind?: RelationKind; affection?: number; trust?: number; fear?: number; locked?: boolean; mutual?: boolean }
  | { type: 'goal'; who: Id; kind: Goal['kind']; label: string; targetId?: Id | null }
  | { type: 'dropGoal'; who: Id; goalId: Id }
  | { type: 'addPerson'; draft: PersonDraft; relations: { other: Id; kind: RelationKind; affection: number; trust: number; fear: number }[] } // kind: was other für die neue Person ist
  | { type: 'addPower'; who: Id; kind: PowerSourceKind; label: string; might: number; reliability?: number }
  | { type: 'removePower'; who: Id; powerId: Id }
  | { type: 'custom'; who: Id[]; title: string; text: string; valence: number; intensity: number; effects: { who: Id; field: NumericField; delta: number }[] };

type Tone = 'good' | 'bad' | 'mixed';
const L = (label: string, tone: Tone, needsOther = false) => ({ label, tone, needsOther });
export const FATE_LABEL: Record<FateKey, { label: string; needsOther: boolean; tone: Tone }> = {
  lottery: L('Lottogewinn', 'good'), inheritance: L('Erbschaft', 'mixed'), bankruptcy: L('Pleite', 'bad'), jobLoss: L('Job verlieren', 'bad'), promotion: L('Beförderung', 'good'),
  newJob: L('Neue Stelle', 'mixed'), accident: L('Unfall', 'bad'), illness: L('Schwere Krankheit', 'bad'), recovery: L('Genesung', 'good'), scandal: L('Skandal', 'bad'),
  fame: L('Plötzliche Berühmtheit', 'mixed'), arrest: L('Verhaftung', 'bad'), release: L('Haftentlassung', 'good'), betrayal: L('Verrat durch …', 'bad', true), breakup: L('Trennung', 'bad'),
  fallInLove: L('Sich verlieben in …', 'mixed', true), reconcile: L('Versöhnung mit …', 'good', true), fight: L('Heftiger Streit mit …', 'bad', true), powerGain: L('Machtzuwachs', 'mixed'),
  powerLoss: L('Machtverlust', 'bad'), burglary: L('Einbruch', 'bad'), schoolChange: L('Schulwechsel', 'mixed'), therapy: L('Therapie beginnen', 'good'), pregnancy: L('Nachwuchs', 'mixed'),
  death: L('Tod', 'bad'), recession: L('Wirtschaftskrise', 'bad'), boom: L('Wirtschaftsboom', 'good'),
};

// ---------- Werte setzen ----------
function readField(p: Person, field: NumericField): number {
  if (field === 'basePower' || field === 'reputation' || field === 'money') return p[field];
  const [group, key] = field.split('.') as ['traits', Trait];
  return (p[group] as Record<string, number>)[key] ?? NaN;
}
function writeField(p: Person, field: NumericField, value: number): boolean {
  if (!Number.isFinite(value)) return false;
  if (field === 'money') p.money = Math.round(Math.max(-1e7, Math.min(1e9, value)));
  else if (field === 'reputation') p.reputation = clamp(value);
  else if (field === 'basePower') {
    const v = clamp(value);
    p.power = clamp(p.power + (v - p.basePower) * 0.9);
    p.basePower = v;
  } else {
    const [group, key] = field.split('.') as ['traits', Trait];
    const bag = p[group] as Record<string, number> | undefined;
    if (!bag || bag[key] === undefined) return false;
    bag[key] = clamp(value);
    if (group === ('state' as string)) p.flags[`mind.last.${key}`] = bag[key]!;
  }
  return true;
}
const FIELD_NAME: Record<string, string> = {
  basePower: 'Macht', reputation: 'Ansehen', money: 'Vermögen', intelligence: 'Intelligenz', openness: 'Offenheit', conscientiousness: 'Gewissenhaftigkeit', extraversion: 'Extraversion',
  agreeableness: 'Verträglichkeit', neuroticism: 'Ängstlichkeit', honesty: 'Ehrlichkeit', empathy: 'Empathie', ambition: 'Ehrgeiz', impulsivity: 'Impulsivität', courage: 'Mut',
  resilience: 'Widerstandskraft', charisma: 'Charisma', attractiveness: 'Attraktivität', health: 'Gesundheit', energy: 'Energie', stress: 'Stress', mood: 'Stimmung',
  selfEsteem: 'Selbstwert', loneliness: 'Einsamkeit', fitness: 'Fitness', addiction: 'Sucht', entitlement: 'Machtrausch', resentment: 'Groll',
};
const fieldName = (f: NumericField) => FIELD_NAME[f.split('.').pop()!] ?? f.split('.').pop()!;

// ---------- Hilfen ----------
const note = (w: World, who: Id[], title: string, text: string, valence = 0, importance = 45) => addEvent(w, { kind: 'intervention', title, text, who, importance, valence });
const alive = (w: World, id: Id | undefined | null): Person | null => { const p = id ? w.people[id] : undefined; return p?.alive ? p : null; };
const gone = (w: World, id: Id) => (w.people[id] ? `${w.people[id]!.firstName} lebt nicht mehr. Daran lässt sich nichts mehr ändern.` : 'Diese Person gibt es nicht.');
const feelings = (p: Person, d: Partial<Record<State, number>>) => { for (const [k, v] of Object.entries(d)) { p.state[k as State] = clamp(p.state[k as State] + v); if (p.flags[`mind.last.${k}`] !== undefined) p.flags[`mind.last.${k}`] = p.state[k as State]; } };
const memo = (w: World, p: Person, text: string, valence: number, about: Id[] = [], tag = 'loss') => remember(w, p, { text, valence, intensity: clamp(40 + Math.abs(valence) / 2), about, tag });
const firstNames = (ps: Person[]) => ps.map((p) => p.firstName).join(' und ');

// ---------- Schicksal ----------
interface Fate { c: Ctx; w: World; p: Person; o: Person | null; a: number }
type Handler = (f: Fate) => string;
const done = (f: Fate, title: string, text: string, valence: number, importance = 55) => {
  note(f.w, f.o ? [f.p.id, f.o.id] : [f.p.id], title, text, valence, importance);
  return `${title}.`;
};
const n = (f: Fate) => f.p.firstName;

const HANDLERS: Record<FateKey, Handler> = {
  lottery: (f) => {
    const sum = Math.round(f.c.rng.range(60, 2500)) * 1000;
    f.p.money += sum;
    feelings(f.p, { mood: 30, stress: -20, entitlement: f.p.traits.honesty < 50 ? 12 : 5 });
    memo(f.w, f.p, 'Im Lotto gewonnen', 80, [], 'success');
    return done(f, `${n(f)} gewinnt im Lotto`, `${euro(sum)} – von einem Tag auf den anderen sieht vieles anders aus. Auch manche Bekannte melden sich plötzlich.`, 70, 75);
  },
  inheritance: (f) => {
    const sum = Math.round(f.c.rng.range(20, 400)) * 1000;
    f.p.money += sum;
    feelings(f.p, { mood: 3 });
    return done(f, `${n(f)} erbt ${euro(sum)}`, 'Ein entfernter Verwandter ist gestorben und hat an niemand anderen gedacht.', 30);
  },
  bankruptcy: (f) => {
    const org = Object.values(f.w.orgs).find((o) => o.kind === 'company' && o.leaderId === f.p.id);
    if (org) insolvency(f.c, org, Object.values(f.w.people).filter((q) => q.alive && q.id !== f.p.id && q.job?.orgId === org.id), f.p);
    else if (f.p.occupation === 'selfEmployed') loseJob(f.c, f.p, 'insolvency', undefined, true);
    f.p.money = Math.min(Math.round(f.p.money * 0.05), -Math.round(f.c.rng.range(8000, 40000)));
    f.p.reputation = clamp(f.p.reputation - 12);
    feelings(f.p, { mood: -25, stress: 25, selfEsteem: -15 });
    memo(f.w, f.p, 'Alles Geld verloren', -80);
    return done(f, `${n(f)} ist pleite`, 'Die Konten sind leer, die Schulden hoch. Nun zählt jeder Euro.', -75, 70);
  },
  jobLoss: (f) => {
    if (!f.p.job || f.p.occupation === 'apprentice') {
      if (f.p.occupation !== 'apprentice') return `${n(f)} hat gar keine Stelle, die verloren gehen könnte.`;
      f.p.education.track = null;
    }
    const title = f.p.job!.title;
    const high = f.p.occupation === 'ruler' || f.p.job!.field === 'politics';
    loseJob(f.c, f.p, high ? 'fall' : 'fired', undefined, true);
    return done(f, `${n(f)} verliert den Posten`, `Die Zeit als ${title} endet abrupt.`, -65, high ? 80 : 60);
  },
  promotion: (f) => {
    const job = f.p.job;
    if (!job || f.p.occupation === 'apprentice') return `${n(f)} hat keine Stelle, auf der eine Beförderung möglich wäre.`;
    job.level = Math.min(5, job.level + 1);
    job.salary = Math.round(job.salary * 1.2);
    job.sinceWeek = f.w.week;
    feelings(f.p, { mood: 12, selfEsteem: 10, stress: 5 });
    f.p.power = clamp(f.p.power + 5);
    memo(f.w, f.p, 'Befördert worden', 65, [], 'success');
    return done(f, `${n(f)} wird befördert`, `Als ${job.title} gibt es nun mehr Verantwortung und ${euro(job.salary)} im Monat.`, 60);
  },
  newJob: (f) => {
    if (f.a < 15) return `${n(f)} ist noch ein Kind und kann nicht arbeiten.`;
    if (f.p.occupation === 'prisoner') return `${n(f)} sitzt in Haft. Eine neue Stelle ist erst nach der Entlassung möglich.`;
    const d = pickJob(f.c, f.p) ?? jobByKey('clerk');
    f.p.education.track = null;
    const job = giveJob(f.c, f.p, d);
    feelings(f.p, { mood: 8, stress: 4 });
    return done(f, `${n(f)} fängt als ${job.title} an`, 'Unverhofft öffnet sich eine Tür, und ein neuer Abschnitt beginnt.', 40);
  },
  accident: (f) => {
    addCondition(f.c, f.p, 'injury', 70, true);
    feelings(f.p, { health: -22, mood: -14, stress: 16, fitness: -12 });
    memo(f.w, f.p, 'Ein schwerer Unfall', -70);
    return done(f, `${n(f)} hat einen schweren Unfall`, 'Ein Moment Unachtsamkeit, dann Blaulicht. Die Genesung wird dauern.', -70, 68);
  },
  illness: (f) => {
    const key = f.a < 12 ? 'flu' : f.a < 45 ? f.c.rng.pick(['diabetes', 'depression', 'cancer']) : f.c.rng.pick(['cancer', 'heart', 'diabetes']);
    addCondition(f.c, f.p, key, 60, true);
    feelings(f.p, { health: -18, mood: -18, stress: 18 });
    const label = f.p.conditions.find((x) => x.key === key)!.label;
    memo(f.w, f.p, `Diagnose ${label}`, -75);
    return done(f, `${n(f)} erkrankt: ${label}`, 'Die Diagnose stellt den Alltag auf den Kopf.', -70, 70);
  },
  recovery: (f) => {
    f.p.conditions = [];
    feelings(f.p, { health: 25, mood: 14, stress: -14, energy: 20, fitness: 8, addiction: -f.p.state.addiction * 0.7 });
    return done(f, `${n(f)} erholt sich`, 'Die Beschwerden sind wie weggeblasen. Neue Kraft kehrt zurück.', 60);
  },
  scandal: (f) => {
    f.p.reputation = clamp(f.p.reputation - 30);
    writeField(f.p, 'basePower', f.p.basePower * 0.75);
    feelings(f.p, { stress: 25, mood: -20, selfEsteem: -10 });
    memo(f.w, f.p, 'Öffentlich bloßgestellt worden', -75, [], 'humiliation');
    return done(f, `Skandal um ${n(f)}`, 'Vorwürfe machen die Runde. Wer gestern noch freundlich grüßte, schaut heute weg.', -70, 70);
  },
  fame: (f) => {
    f.p.reputation = clamp(f.p.reputation + 28);
    writeField(f.p, 'basePower', f.p.basePower + 10);
    feelings(f.p, { mood: 15, selfEsteem: 12, stress: 10, entitlement: f.p.traits.honesty < 55 ? 14 : 5 });
    return done(f, `${n(f)} wird plötzlich bekannt`, 'Ein Auftritt geht um die Welt. Fremde erkennen das Gesicht, Türen öffnen sich.', 55, 68);
  },
  arrest: (f) => {
    if (f.a < 14) return `${n(f)} ist noch strafunmündig und kann nicht verhaftet werden.`;
    if (f.p.prisonUntil !== null) return `${n(f)} sitzt bereits in Haft.`;
    f.p.prisonUntil = f.w.week + f.c.rng.int(26, 150);
    if (f.p.job) loseJob(f.c, f.p, 'prison', undefined, true);
    for (const o of Object.values(f.w.orgs)) if (o.leaderId === f.p.id) succeed(f.c, o, f.p, 'prison');
    f.p.occupation = 'prisoner';
    f.p.education.track = null;
    f.p.flags['life.record'] = 1;
    f.p.reputation = clamp(f.p.reputation - 22);
    feelings(f.p, { stress: 25, mood: -25 });
    memo(f.w, f.p, 'Verhaftet worden', -80);
    return done(f, `${n(f)} wird verhaftet`, 'Handschellen, Verhöre, eine Zelle. Die Freiheit ist vorerst vorbei.', -80, 85);
  },
  release: (f) => {
    if (f.p.prisonUntil === null && f.p.occupation !== 'prisoner') return `${n(f)} ist gar nicht in Haft.`;
    f.p.prisonUntil = null;
    f.p.occupation = 'unemployed';
    f.p.flags['life.jobless'] = f.w.week;
    feelings(f.p, { mood: 20, stress: -10 });
    return done(f, `${n(f)} kommt frei`, 'Das Tor öffnet sich früher als erwartet.', 60, 65);
  },
  betrayal: (f) => {
    const o = f.o!;
    const r = ensureRel(f.w, f.p.id, o.id);
    bump(r, { trust: -55, affection: -40, grievance: 55 });
    feelings(f.p, { mood: -18, stress: 14, resentment: 12 });
    memo(f.w, f.p, `Von ${o.firstName} verraten worden`, -80, [o.id], 'betrayal');
    return done(f, `${o.firstName} verrät ${n(f)}`, `Was ${n(f)} anvertraut hat, wird gegen ${f.p.gender === 'female' ? 'sie' : f.p.gender === 'male' ? 'ihn' : n(f)} verwendet.`, -70, 65);
  },
  breakup: (f) => {
    const o = f.o ?? alive(f.w, f.p.partnerId);
    if (!o || f.p.partnerId !== o.id) return `${n(f)} ist ${o ? `nicht mit ${o.firstName}` : 'gerade mit niemandem'} zusammen.`;
    setRelation(f.w, f.p.id, o.id, 'ex', {});
    if (f.p.partnerId === o.id) { f.p.partnerId = null; o.partnerId = null; }
    for (const q of [f.p, o]) { feelings(q, { mood: -18, loneliness: 20, stress: 10 }); memo(f.w, q, 'Die Beziehung ist zerbrochen', -65, [q === o ? f.p.id : o.id]); }
    f.o = o;
    return done(f, `${n(f)} und ${o.firstName} trennen sich`, 'Nach langem Ringen bleibt nur noch der Schlussstrich.', -60, 66);
  },
  fallInLove: (f) => {
    const o = f.o!;
    if (!canRomance(f.w, f.p, o)) return `Zwischen ${firstNames([f.p, o])} ist keine Romanze möglich (Alter oder Verwandtschaft).`;
    if (f.p.partnerId !== o.id) setRelation(f.w, f.p.id, o.id, 'crush', {});
    const r = ensureRel(f.w, f.p.id, o.id);
    const young = Math.min(f.a, age(f.w, o)) < 18;
    bump(r, { affection: 30, attraction: young ? 30 : 60 });
    feelings(f.p, { mood: 10, stress: 4 });
    memo(f.w, f.p, `Sich in ${o.firstName} verliebt`, 55, [o.id], 'love');
    return done(f, `${n(f)} verliebt sich in ${o.firstName}`, young ? 'Herzklopfen auf dem Schulhof und ständig dieses Lächeln.' : 'Auf einmal drehen sich alle Gedanken um einen Menschen.', 55);
  },
  reconcile: (f) => {
    const o = f.o!;
    for (const [x, y] of [[f.p, o], [o, f.p]] as const) {
      const r = ensureRel(f.w, x.id, y.id);
      r.grievance = Math.min(r.grievance, 8);
      r.fear *= 0.5;
      bump(r, { affection: 35, trust: 22 });
      if ((r.kind === 'enemy' || r.kind === 'rival') && !r.locked) r.kind = 'acquaintance';
      feelings(x, { mood: 8, resentment: -15, stress: -6 });
      memo(f.w, x, `Mit ${y.firstName} versöhnt`, 55, [y.id], 'help');
    }
    return done(f, `${firstNames([f.p, o])} versöhnen sich`, 'Ein langes, ehrliches Gespräch räumt vieles aus dem Weg.', 60);
  },
  fight: (f) => {
    const o = f.o!;
    for (const [x, y] of [[f.p, o], [o, f.p]] as const) {
      bump(ensureRel(f.w, x.id, y.id), { grievance: 30, affection: -22, trust: -12 });
      feelings(x, { mood: -10, stress: 10 });
      memo(f.w, x, `Heftiger Streit mit ${y.firstName}`, -55, [y.id], 'conflict');
    }
    return done(f, `Heftiger Streit zwischen ${firstNames([f.p, o])}`, 'Worte fallen, die sich nicht so leicht zurücknehmen lassen.', -50);
  },
  powerGain: (f) => {
    writeField(f.p, 'basePower', f.p.basePower + 22);
    feelings(f.p, { selfEsteem: 8, entitlement: f.p.traits.honesty < 55 ? 12 : 4 });
    return done(f, `${n(f)} gewinnt an Macht`, 'Neue Verbindungen und neue Befugnisse: Das Wort hat plötzlich Gewicht.', 40, 62);
  },
  powerLoss: (f) => {
    writeField(f.p, 'basePower', f.p.basePower - 28);
    for (const o of Object.values(f.w.orgs)) if (o.leaderId === f.p.id) succeed(f.c, o, f.p, 'fall');
    if (f.p.job && (f.p.occupation === 'ruler' || f.p.job.field === 'politics' || f.p.job.level >= 4)) loseJob(f.c, f.p, 'fall', undefined, true);
    f.p.power = clamp(f.p.power * 0.6);
    f.p.reputation = clamp(f.p.reputation - 8);
    feelings(f.p, { mood: -18, selfEsteem: -16, resentment: 20, entitlement: -8 });
    memo(f.w, f.p, 'Die Macht verloren', -75, [], 'humiliation');
    return done(f, `${n(f)} verliert an Einfluss`, 'Was gestern noch selbstverständlich gehorcht hat, zögert heute.', -60, 72);
  },
  burglary: (f) => {
    const loss = Math.round(clamp(Math.max(0, f.p.money) * 0.15 + 800, 500, 30000));
    f.p.money -= loss;
    feelings(f.p, { stress: 18, mood: -10 });
    f.p.needs.security = clamp(f.p.needs.security - 30);
    memo(f.w, f.p, 'Bei uns wurde eingebrochen', -60);
    return done(f, `Einbruch bei ${n(f)}`, `Die Schubladen durchwühlt, Werte im Umfang von ${euro(loss)} fehlen. Das Gefühl der Sicherheit auch.`, -55);
  },
  schoolChange: (f) => {
    const ed = f.p.education;
    if (f.p.occupation !== 'pupil') return `${n(f)} geht nicht zur Schule.`;
    const other = Object.values(f.w.orgs).find((o) => o.kind === 'school' && o.id !== ed.orgId);
    if (ed.orgId) f.p.orgIds = f.p.orgIds.filter((i) => i !== ed.orgId);
    ed.orgId = other?.id ?? null;
    if (other) f.p.orgIds.push(other.id);
    f.p.flags['life.bullied'] = 0;
    f.p.flags['life.motivation'] = clamp((f.p.flags['life.motivation'] ?? 50) + 10);
    feelings(f.p, { loneliness: 14, stress: 6 });
    return done(f, `${n(f)} wechselt die Schule`, 'Neue Flure, neue Gesichter und die Chance, noch einmal anders anzufangen.', 5);
  },
  therapy: (f) => {
    if (f.a < 6) return `${n(f)} ist noch zu klein für eine Therapie.`;
    f.p.flags['life.therapy'] = f.w.week + 52;
    feelings(f.p, { stress: -8, mood: 5 });
    return done(f, `${n(f)} beginnt eine Therapie`, 'Einmal in der Woche ist Raum für alles, was sonst liegen bleibt.', 35, 40);
  },
  pregnancy: (f) => {
    if (f.a < 18) return `${n(f)} ist minderjährig. Nachwuchs wird nicht simuliert.`;
    const partner = f.o ?? alive(f.w, f.p.partnerId);
    if (partner && age(f.w, partner) < 18) return `${partner.firstName} ist minderjährig. Nachwuchs wird nicht simuliert.`;
    if (partner && rel(f.w, f.p.id, partner.id) && ['parent', 'child', 'sibling', 'relative'].includes(rel(f.w, f.p.id, partner.id)!.kind)) return 'Zwischen Verwandten wird kein Nachwuchs simuliert.';
    const mother = f.p.gender === 'female' || !partner || partner.gender !== 'female' ? f.p : partner;
    const other = mother === f.p ? partner : f.p;
    if (mother.gender !== 'female') return `Dafür braucht es eine Frau in der Partnerschaft. ${n(f)} könnte zunächst eine Partnerin finden.`;
    if (mother.pregnancy) return `${mother.firstName} erwartet bereits ein Kind.`;
    if (!f.w.settings.newcomers) return 'Neue Personen sind in den Einstellungen abgeschaltet.';
    if (!startPregnancy(f.c, mother, other, true)) return `${mother.firstName} kann in diesem Alter kein Kind mehr bekommen.`;
    f.o = other === f.p ? mother : other;
    return done(f, `${mother.firstName} erwartet ein Kind`, 'Die Nachricht verändert alle Pläne.', 45, 66);
  },
  death: (f) => {
    die(f.c, f.p);
    note(f.w, [f.p.id], `Schicksalsschlag: ${n(f)}`, 'Das Leben endet plötzlich.', -90, 60);
    return `${n(f)} ist gestorben.`;
  },
  recession: (f) => { setPhase(f.c, 'recession'); note(f.w, [], 'Wirtschaftskrise', 'Die Konjunktur bricht ein.', -50); return 'Eine Wirtschaftskrise beginnt.'; },
  boom: (f) => { setPhase(f.c, 'boom'); note(f.w, [], 'Aufschwung', 'Die Wirtschaft zieht kräftig an.', 40); return 'Ein Wirtschaftsboom beginnt.'; },
};

function fate(w: World, key: FateKey, who: Id, other?: Id): string {
  const c = ctxOf(w);
  const handler = HANDLERS[key];
  if (!handler) return 'Dieses Ereignis ist unbekannt.';
  const global = key === 'recession' || key === 'boom';
  const p = global ? (alive(w, who) ?? Object.values(w.people)[0]!) : alive(w, who);
  if (!p) return gone(w, who);
  let o: Person | null = null;
  if (other && other !== who) {
    o = alive(w, other);
    if (!o) return gone(w, other);
  }
  if (FATE_LABEL[key].needsOther && !o) return `Für „${FATE_LABEL[key].label}“ muss eine zweite Person gewählt werden.`;
  return handler({ c, w, p, o, a: global ? 0 : age(w, p) });
}

// ---------- Beziehungen, Ziele, neue Personen ----------
const ROMANTIC: readonly RelationKind[] = ['partner', 'spouse', 'crush'];
function relation(w: World, iv: Extract<Intervention, { type: 'relation' }>): string {
  const a = alive(w, iv.a);
  const b = alive(w, iv.b);
  if (!a) return gone(w, iv.a);
  if (!b) return gone(w, iv.b);
  if (a === b) return 'Eine Beziehung braucht zwei verschiedene Personen.';
  if (iv.kind && ROMANTIC.includes(iv.kind)) {
    const young = Math.min(age(w, a), age(w, b)) < 18;
    if (!canRomance(w, a, b, { established: true }) || (young && iv.kind === 'spouse')) return `Zwischen ${firstNames([a, b])} ist diese romantische Beziehung nicht möglich (Alter oder Verwandtschaft).`;
  }
  if (iv.kind) setRelation(w, a.id, b.id, iv.kind, { affection: iv.affection, trust: iv.trust, fear: iv.fear, locked: iv.locked });
  const edges = [ensureRel(w, a.id, b.id)];
  if (iv.mutual) edges.push(ensureRel(w, b.id, a.id));
  for (const r of edges) {
    if (iv.affection !== undefined) r.affection = Math.max(-100, Math.min(100, iv.affection));
    if (iv.trust !== undefined) r.trust = clamp(iv.trust);
    if (iv.fear !== undefined) r.fear = clamp(iv.fear);
    if (iv.locked !== undefined) r.locked = iv.locked;
  }
  note(w, [a.id, b.id], `Beziehung angepasst: ${firstNames([a, b])}`, `Zwischen ${a.firstName} und ${b.firstName} verschiebt sich etwas.`, 0, 30);
  return `Beziehung zwischen ${firstNames([a, b])} angepasst.`;
}

function addPerson(w: World, iv: Extract<Intervention, { type: 'addPerson' }>): string {
  const c = ctxOf(w);
  const p = addPersonFromDraft(w, iv.draft, 'user');
  for (const r of iv.relations) if (alive(w, r.other)) setRelation(w, p.id, r.other, r.kind, { affection: r.affection, trust: r.trust, fear: r.fear });
  initSocial(c);
  for (const g of iv.draft.goals) p.goals.push({ id: newId(w, 'g'), kind: g.kind, label: g.label, targetId: g.targetKey && w.people[g.targetKey] ? g.targetKey : null, priority: 75, progress: 0, sinceWeek: w.week, status: 'active', fixed: true });
  initMind(c, p);
  p.history.push(sample(p, w.week));
  note(w, [p.id, ...iv.relations.map((r) => r.other).filter((i) => alive(w, i))], `${p.name} tritt in die Geschichte ein`, p.bio || `${p.firstName} ist neu dazugekommen.`, 10, 55);
  return `${p.name} wurde hinzugefügt.`;
}

function custom(w: World, iv: Extract<Intervention, { type: 'custom' }>): string {
  const who = iv.who.map((i) => alive(w, i)).filter((p): p is Person => !!p);
  if (iv.who.length && !who.length) return 'Keine der genannten Personen lebt noch.';
  for (const e of iv.effects) {
    const p = alive(w, e.who);
    if (!p) continue;
    const old = readField(p, e.field);
    if (Number.isFinite(old)) writeField(p, e.field, old + e.delta);
  }
  for (const p of who) remember(w, p, { text: iv.title, valence: Math.max(-100, Math.min(100, iv.valence)), intensity: clamp(iv.intensity), about: who.filter((q) => q !== p).map((q) => q.id), tag: iv.valence < 0 ? 'loss' : 'success' });
  note(w, who.map((p) => p.id), iv.title, iv.text, iv.valence, Math.max(30, iv.intensity));
  return `„${iv.title}“ ist geschehen.`;
}

/** Anwenden; schreibt ein Ereignis (kind 'intervention') und liefert eine kurze deutsche Bestätigung. */
export function applyIntervention(w: World, iv: Intervention): string {
  switch (iv.type) {
    case 'set': {
      const p = alive(w, iv.who);
      if (!p) return gone(w, iv.who);
      if (!writeField(p, iv.field, iv.value)) return 'Dieser Wert lässt sich nicht setzen.';
      const now = readField(p, iv.field);
      const shown = iv.field === 'money' ? euro(now) : String(Math.round(now));
      note(w, [p.id], `${p.firstName}: ${fieldName(iv.field)} geändert`, `${fieldName(iv.field)} steht nun bei ${shown}.`, 0, 22);
      return `${fieldName(iv.field)} von ${p.firstName} auf ${shown} gesetzt.`;
    }
    case 'identity': {
      const p = w.people[iv.who];
      if (!p) return gone(w, iv.who);
      const name = iv.patch.name?.trim();
      const old = p.firstName;
      if (name) { p.name = name; p.firstName = name.split(/\s+/)[0]!; }
      if (iv.patch.bio !== undefined) p.bio = iv.patch.bio;
      note(w, [p.id], name && old !== p.firstName ? `${old} heißt jetzt ${p.firstName}` : `${p.firstName}: Beschreibung angepasst`, 'Die Angaben zur Person wurden geändert.', 0, 20);
      return `Angaben zu ${p.firstName} geändert.`;
    }
    case 'fate': return fate(w, iv.key, iv.who, iv.other);
    case 'relation': return relation(w, iv);
    case 'goal': {
      const p = alive(w, iv.who);
      if (!p) return gone(w, iv.who);
      const label = iv.label.trim();
      if (!label) return 'Ein Ziel braucht eine Beschreibung.';
      p.goals.push({ id: newId(w, 'g'), kind: iv.kind, label, targetId: alive(w, iv.targetId)?.id ?? null, priority: 85, progress: 0, sinceWeek: w.week, status: 'active', fixed: true });
      note(w, [p.id], `${p.firstName} hat ein neues Ziel`, label, 10, 32);
      return `Neues Ziel für ${p.firstName}: ${label}`;
    }
    case 'dropGoal': {
      const p = w.people[iv.who];
      const g = p?.goals.find((x) => x.id === iv.goalId);
      if (!p || !g) return 'Dieses Ziel gibt es nicht.';
      g.status = 'dropped';
      g.fixed = false;
      note(w, [p.id], `${p.firstName} lässt ein Ziel los`, g.label, 0, 25);
      return `Ziel „${g.label}“ gestrichen.`;
    }
    case 'addPerson': return addPerson(w, iv);
    case 'custom': return custom(w, iv);
    case 'addPower': {
      const p = alive(w, iv.who);
      if (!p) return gone(w, iv.who);
      const label = iv.label.trim();
      if (!label || !Number.isFinite(iv.might)) return 'Eine Machtquelle braucht eine Beschreibung und eine Stärke.';
      p.powers.push({ id: newId(w, 'pw'), kind: iv.kind, label, might: Math.max(0, Math.min(UNLIMITED_MIGHT, iv.might)), reliability: clamp(iv.reliability ?? 90), sinceWeek: w.week, fixed: true });
      p.might = computeMight(w, p);
      note(w, [p.id], `${p.firstName} verfügt über neue Macht`, `${label}. Machtzahl: ${formatMight(p.might.total, w)}.`, 20, 62);
      return `${p.firstName} hat nun: ${label}.`;
    }
    case 'removePower': {
      const p = w.people[iv.who];
      const src = p?.powers.find((x) => x.id === iv.powerId);
      if (!p || !src) return 'Diese Machtquelle gibt es nicht.';
      p.powers = p.powers.filter((x) => x !== src);
      p.might = computeMight(w, p);
      note(w, [p.id], `${p.firstName} verliert eine Machtquelle`, `${src.label} steht nicht mehr zur Verfügung.`, -30, 55);
      return `„${src.label}“ wurde entfernt.`;
    }
  }
}
