/** Auswege der Schwächeren: sich fügen, schmeicheln, Verbündete und Beweise sammeln, Hilfe holen, widerstehen, fliehen, aufbegehren, aufgeben. */
import type { ActionCtx, ActionDef } from '../actions';
import { bump, clamp, dev, ensureRel, isKin, isOld, remember, shift } from '../core';
import { UNLIMITED_MIGHT } from '../types';
import { advanceGoals } from './goals';
import { above, done, edge, isFoe, name, odds, onceAll, oppressed, overwhelm, planning, press, rs, view } from './kit';
import { genitive, say } from './text';
import { cutTies, jail, record, rebuke, retaliate, topple, toppleable } from './upheaval';
import { entrenched, leads, truce, viewOf } from './view';

const foeId = (c: ActionCtx) => view(c).foe?.id ?? null;
const evidence = (c: ActionCtx) => c.me.flags[`mind.evidence.${c.other!.id}`] ?? 0;
const helpless = (c: ActionCtx) => c.me.flags['mind.helpless'] ?? 0;
const recentlyFailed = (c: ActionCtx) => c.w.week - (c.me.flags[`mind.failed.${c.other!.id}`] ?? -999) < 30;
const dread = (c: ActionCtx) => c.rel!.fear;
const plotYears = (c: ActionCtx) => (c.w.week - (c.me.flags[`mind.plotSince.${c.other!.id}`] ?? c.w.week)) / 52;
/** Gegen festsitzende Herrschaft zählen Jahre der Vorbereitung, Verbündete, Beweise und Kräfteverhältnis. */
const revoltOdds = (c: ActionCtx) => {
  if (!entrenched(c.w, c.other!)) return odds(revoltX(c));
  const years = plotYears(c);
  if (years < 2) return 0.01;
  return clamp(0.02 + view(c).support / 400 + evidence(c) / 800 + Math.min(8, years - 2) * 0.025 + edge(c) * 0.15 + planning(c.me) * 0.06, 0.01, 0.4);
};
const smart = (c: ActionCtx, k: number): [string, number] => ['Denkt mehrere Schritte voraus', planning(c.me) * k];

/** Ehrliche Einschätzung der Lage beim offenen Aufstand. */
const revoltX = (c: ActionCtx) => {
  const v = view(c);
  return (v.support - 30) / 17 + dev(c.me.traits.courage) * 0.6 + planning(c.me) * 0.5 + dev(c.me.traits.charisma) * 0.3 + (c.me.power - c.other!.power) / 35 + (viewOf(c.w, c.other!).oversight - 50) / 40 + edge(c) * 2 - overwhelm(c) * 3 - 1.5;
};
/** Die größte Machtquelle, an der man von außen überhaupt ansetzen kann. */
const weakSpot = (c: ActionCtx) => [...c.other!.powers].filter((s) => s.kind !== 'body' && s.reliability > 5 && (s.kind !== 'supernatural' || c.me.traits.intelligence > 70)).sort((a, b) => b.might - a.might)[0];
const sabotageX = (c: ActionCtx) => planning(c.me) * 1.5 + view(c).support / 40 - (weakSpot(c)?.reliability ?? 100) / 60 + dev(c.me.traits.courage) * 0.4 - (weakSpot(c)?.kind === 'supernatural' ? 1.2 : 0);
const fleeX = (c: ActionCtx) => 1 + planning(c.me) + Math.min(1, c.me.money / 10000) - c.other!.power / 60 + view(c).support / 60 + edge(c) - overwhelm(c);
const reportX = (c: ActionCtx) => {
  const guard = viewOf(c.w, c.other!).oversight;
  return (guard - 55) / 16 - (guard < 25 ? 1.6 : 0) + (evidence(c) - 30) / 20 + view(c).support / 45 + planning(c.me) * 0.6 - Math.max(0, c.other!.power - 55) / 40;
};

export const WEAK_ACTIONS: ActionDef[] = [
  {
    key: 'mind.comply', category: 'escape', target: 'person', minAge: 6, cooldown: 2, effort: 0.15,
    label: name('sich {o} fügen'), needs: { security: 16, autonomy: -10, esteem: -5 }, values: { safety: 0.8, tradition: 0.5, freedom: -0.7 },
    available: (c) => oppressed(c),
    reasons: (c) => rs(['Hat Angst vor {os} Reaktion'.replace('{os}', genitive(c.other!.firstName)), dread(c) * 0.2], ['Will keinen Ärger', (c.me.traits.agreeableness - 50) * 0.18], ['Sieht keinen Ausweg', helpless(c) * 0.14], ['Beugt sich der Übermacht', overwhelm(c) * c.me.traits.intelligence * 0.14], ['Will sich nicht mehr verbiegen', -(c.me.traits.courage - 50) * 0.18 - (c.me.state.resentment - 30) * 0.12]),
    run: (c) => {
      c.rel!.fear *= 0.98;
      shift(c.me, 'stress', -3); shift(c.me, 'selfEsteem', -2); shift(c.me, 'resentment', 1.5);
      bump(ensureRel(c.w, c.other!.id, c.me.id), { grievance: -6, affection: 2, respect: -1 });
      return done(c, say(c, ['Gibt nach und tut, was {o} will', 'Schluckt den Ärger und fügt sich', 'Macht sich vor {o} möglichst unsichtbar']));
    },
  },
  {
    key: 'mind.flatter', category: 'escape', target: 'person', minAge: 10, cooldown: 4, effort: 0.25, harm: 0.15, risk: 0.05,
    label: name('{o} schmeicheln'), needs: { security: 12, esteem: 2 }, values: { achievement: 0.3, safety: 0.4, power: 0.3, fairness: -0.2 }, goals: { career: 0.5, gainPower: 0.4 },
    available: (c) => (above(c) || c.other!.power - c.me.power > 22) && c.rel!.affection < 60,
    reasons: (c) => rs(['Weiß, dass {o} sich gern bewundern lässt'.replace('{o}', c.other!.firstName), c.other!.state.entitlement * 0.08], ['Verspricht sich Vorteile', (c.me.traits.ambition - 50) * 0.18], ['Verstellt sich ungern', -(c.me.traits.honesty - 45) * 0.32], ['Will sich gut stellen', press(c) * 0.12]),
    odds: (c) => clamp(0.4 + c.me.skills.social / 250 + c.other!.state.entitlement / 400, 0.2, 0.9),
    run: (c) => {
      const ok = c.rng.chance(0.4 + c.me.skills.social / 250 + c.other!.state.entitlement / 400);
      const back = ensureRel(c.w, c.other!.id, c.me.id);
      if (ok) bump(back, { affection: 5, trust: 3, grievance: -8 }); else bump(back, { respect: -4, trust: -3 });
      if (ok) { c.rel!.fear *= 0.97; if (c.me.job) c.me.job.performance = clamp(c.me.job.performance + 0.5); }
      return done(c, ok ? 'Schmeichelt {o} und sammelt Wohlwollen' : 'Schmeichelt {o}, doch es wirkt durchschaubar', ok ? 'success' : 'failure');
    },
  },
  {
    key: 'mind.ally', category: 'escape', target: 'person', minAge: 7, cooldown: 3, effort: 0.4, risk: 0.2,
    label: name('{o} auf die eigene Seite ziehen'), needs: { security: 12, belonging: 10, autonomy: 8 }, values: { fairness: 0.7, freedom: 0.5, benevolence: 0.2 }, goals: { escape: 0.7, overthrow: 1, justice: 0.7, freedom: 0.4 },
    available: (c) => {
      const f = foeId(c);
      return !!f && f !== c.other!.id && (c.rel!.trust > 38 || c.rel!.familiarity > 45) && c.rel!.affection > -5 && (c.me.flags[`mind.ally.${c.other!.id}`] ?? 0) < 80 && (c.w.relations[`${c.other!.id}>${f}`]?.affection ?? 0) <= 45;
    },
    reasons: (c) => {
      const theirs = c.w.relations[`${c.other!.id}>${foeId(c)}`];
      return rs(['{o} leidet unter derselben Person'.replace('{o}', c.other!.firstName), theirs ? theirs.grievance * 0.15 + theirs.fear * 0.1 : 0], ['Vertraut {o}'.replace('{o}', c.other!.firstName), (c.rel!.trust - 50) * 0.2], smart(c, 14), ['Gemeinsam ist man weniger angreifbar', view(c).load * 0.12], ['Allein ist gegen diese Übermacht nichts auszurichten', view(c).foe ? overwhelm({ ...c, other: c.w.people[view(c).foe!.id]! }) * c.me.traits.intelligence * 0.16 : 0]);
    },
    odds: (c) => odds((c.rel!.trust - 45) / 15 + dev(c.me.traits.charisma) + (c.w.relations[`${c.other!.id}>${foeId(c)}`]?.grievance ?? 0) / 40 - 0.2),
    run: (c, why) => {
      const o = c.other!;
      const foe = c.w.people[foeId(c)!]!;
      const theirs = c.w.relations[`${o.id}>${foe.id}`];
      const back = ensureRel(c.w, o.id, c.me.id);
      const p = odds((back.trust - 45) / 15 + back.affection / 50 + dev(c.me.traits.charisma) + (theirs?.grievance ?? 0) / 40 + dev(o.traits.courage) * 0.5 - (theirs?.affection ?? 0) / 25);
      if (!c.rng.chance(p)) {
        bump(c.rel!, { trust: -4 });
        if (theirs && theirs.affection > 20 && c.rng.chance(0.4)) { bump(ensureRel(c.w, foe.id, c.me.id), { grievance: 14, trust: -14 }); shift(c.me, 'stress', 8); return done(c, 'Vertraut sich {o} an, doch es dringt nach außen', 'failure'); }
        return done(c, 'Sucht bei {o} Rückhalt, doch {o} hält sich heraus', 'failure');
      }
      const key = `mind.ally.${o.id}`;
      if (!c.me.flags[key]) c.me.flags['mind.allies'] = (c.me.flags['mind.allies'] ?? 0) + 1;
      const first = !c.me.flags[`mind.plot.${foe.id}`];
      c.me.flags[key] = clamp((c.me.flags[key] ?? 0) + 30 + back.trust * 0.2);
      c.me.flags[`mind.plot.${foe.id}`] = c.w.week;
      c.me.flags[`mind.plotSince.${foe.id}`] ??= c.w.week;
      if (!o.flags[`mind.ally.${c.me.id}`]) o.flags['mind.allies'] = (o.flags['mind.allies'] ?? 0) + 1;
      o.flags[`mind.ally.${c.me.id}`] = clamp((o.flags[`mind.ally.${c.me.id}`] ?? 0) + 20);
      bump(c.rel!, { trust: 8, affection: 5, familiarity: 6 }); bump(back, { trust: 6, affection: 4, familiarity: 6 });
      c.me.flags['mind.helpless'] = helpless(c) * 0.9;
      if (first) record(c, c.me, foe, { kind: 'power', title: `${c.me.firstName} sucht Verbündete`, text: `${c.me.firstName} spricht mit ${o.firstName} offen über ${foe.firstName}. Zum ersten Mal steht ${c.me.firstName} damit nicht mehr allein.`, who: [c.me.id, o.id, foe.id], importance: 40, valence: 25, why });
      return done(c, 'Zieht {o} auf die eigene Seite');
    },
  },
  {
    key: 'mind.gather', category: 'escape', target: 'person', minAge: 11, cooldown: 3, effort: 0.4, risk: 0.25,
    label: name('Beweise gegen {o} sammeln'), needs: { competence: 9, security: 8, autonomy: 8 }, values: { fairness: 0.9, safety: 0.2 }, goals: { justice: 1, overthrow: 0.7, escape: 0.4, revenge: 0.5 },
    available: (c) => isFoe(c) && (c.other!.flags['mind.abuse']! > 0 || c.rel!.grievance > 25) && evidence(c) < 92,
    reasons: (c) => rs(smart(c, 20), ['Will handfest belegen, was geschieht', (c.me.traits.conscientiousness - 50) * 0.2 + press(c) * 0.12], ['Bleibt lieber besonnen', (50 - c.me.traits.impulsivity) * 0.12]),
    odds: (c) => clamp(0.6 + planning(c.me) * 0.25, 0.2, 0.95),
    run: (c) => {
      const o = c.other!;
      const ok = c.rng.chance(0.6 + planning(c.me) * 0.25);
      if (ok) c.me.flags[`mind.evidence.${o.id}`] = clamp(evidence(c) + (8 + c.me.traits.intelligence / 9) * (o.flags['mind.abuse'] ? 1 : 0.5));
      else if (c.rng.chance(0.25)) { bump(ensureRel(c.w, o.id, c.me.id), { grievance: 14, trust: -15 }); shift(c.me, 'stress', 8); return done(c, 'Wird beim Nachforschen von {o} ertappt', 'failure'); }
      c.me.flags[`mind.plot.${o.id}`] = c.w.week;
      c.me.flags[`mind.plotSince.${o.id}`] ??= c.w.week;
      return done(c, ok ? say(c, ['Hält Vorfälle mit {o} genau fest', 'Sichert Belege für {os} Verhalten', 'Merkt sich Daten und Zeugen']) : 'Sucht Belege, findet aber nichts Greifbares', ok ? 'success' : 'partial');
    },
  },
  {
    key: 'mind.report', category: 'escape', target: 'person', minAge: 7, cooldown: 14, effort: 0.5, risk: 0.5,
    label: name('Hilfe gegen {o} holen'), needs: { security: 20, autonomy: 12, esteem: 6 }, values: { fairness: 1, safety: 0.3, tradition: -0.2 }, goals: { justice: 1, escape: 0.6, overthrow: 0.6 },
    available: (c) => isFoe(c) && press(c) > 20 && !truce(c.w, c.me, c.other!) && !(entrenched(c.w, c.other!) && c.rng.chance(0.85)),
    reasons: (c) => rs(['Hat Belege in der Hand', (evidence(c) - 20) * 0.25], ['Vertraut darauf, dass jemand eingreift', (viewOf(c.w, c.other!).oversight - 58) * 0.25], ['Will nicht länger schweigen', (c.me.traits.courage - 50) * 0.2 + press(c) * 0.15], ['Fürchtet, dass alles schlimmer wird', -dread(c) * 0.14 - (recentlyFailed(c) ? 14 : 0)], smart(c, 6)),
    odds: (c) => odds(reportX(c)),
    run: (c, why) => {
      const o = c.other!;
      const child = view(c).age < 16;
      const ev = evidence(c);
      if (c.rng.chance(odds(reportX(c)))) {
        const strength = clamp(ev / 100 + view(c).support / 200, 0.1, 1) * (entrenched(c.w, o) ? 0.3 : 1);
        c.me.flags[`mind.truce.${o.id}`] = c.w.week;
        if (!child && ev > 55 && toppleable(c, o, c.me) && viewOf(c.w, o).oversight > 40) { topple(c, o, c.me, 'legal', why, ev); return done(c, 'Bringt die Belege vor – {o} muss gehen'); }
        rebuke(c, o, c.me, strength);
        remember(c.w, c.me, { text: `${c.me.firstName} holt Hilfe gegen ${o.firstName} und wird gehört.`, valence: 60, intensity: 58, about: [o.id], tag: 'success' });
        record(c, c.me, o, { kind: 'power', title: `${c.me.firstName} bekommt Rückendeckung`, text: say(c, { any: ['{n} wendet sich an die zuständigen Stellen. {o} wird in die Schranken gewiesen.'], school: ['{n} vertraut sich Erwachsenen an. {o} wird zur Rede gestellt und steht nun unter Beobachtung.'], family: ['{n} holt sich Hilfe von außen. Endlich schaut jemand genau hin, was {o} tut.'] }), importance: 55, valence: 55, why });
        return done(c, 'Holt Hilfe, und {o} wird gebremst');
      }
      const r = retaliate(c, o, c.me, 0.5);
      record(c, c.me, o, { kind: 'conflict', title: `${c.me.firstName} stößt auf taube Ohren`, text: `${c.me.firstName} beschwert sich über ${o.firstName}, doch niemand unternimmt etwas.${r !== 'none' ? ` ${o.firstName} lässt ${c.me.firstName} das spüren.` : ''}`, importance: 42, valence: -45, why });
      return done(c, 'Beschwert sich über {o} ohne Erfolg', 'failure');
    },
  },
  {
    key: 'mind.sabotage', category: 'escape', target: 'person', minAge: 9, cooldown: 4, effort: 0.25, risk: 0.35, harm: 0.25,
    label: name('sich {o} heimlich widersetzen'), needs: { autonomy: 18, pleasure: 6, esteem: 5 }, values: { freedom: 0.8, fairness: 0.2, tradition: -0.6 }, goals: { escape: 0.3, revenge: 0.8, freedom: 0.4 },
    available: (c) => oppressed(c),
    reasons: (c) => rs(['Will sich nicht alles gefallen lassen', c.me.state.resentment * 0.16 + dev(c.me.values.freedom) * 6], ['Offen zu widersprechen wäre zu gefährlich', dread(c) * 0.1], ['Handelt aus dem Bauch heraus', (c.me.traits.impulsivity - 55) * 0.15], ['Nur mit List ist etwas zu erreichen', overwhelm(c) * c.me.traits.intelligence * 0.12]),
    odds: (c) => clamp(0.7 + planning(c.me) * 0.2, 0.3, 0.95),
    run: (c, why) => {
      const o = c.other!;
      if (c.rng.chance(0.7 + planning(c.me) * 0.2)) {
        shift(c.me, 'resentment', -3); shift(c.me, 'selfEsteem', 2); shift(o, 'stress', 3);
        return done(c, say(c, { any: ['Unterläuft heimlich {os} Anweisungen', 'Gibt sich gehorsam und macht doch etwas anderes'], school: ['Spielt {o} heimlich einen Streich'], work: ['Arbeitet für {o} absichtlich langsamer'] }));
      }
      const r = retaliate(c, o, c.me, 0.45);
      if (r !== 'none' && onceAll(c, 'caught', 78)) record(c, c.me, o, { kind: 'conflict', title: `${c.me.firstName} fliegt auf`, text: `${o.firstName} merkt, dass ${c.me.firstName} heimlich nicht mitspielt, und reagiert.`, importance: 30, valence: -40, why });
      return done(c, 'Wird beim heimlichen Widerstand erwischt', 'failure');
    },
  },
  {
    key: 'mind.revolt', category: 'conflict', target: 'person', minAge: 10, cooldown: 16, effort: 0.7, risk: 0.9, harm: 0.15,
    label: name('offen gegen {o} aufbegehren'), needs: { autonomy: 30, esteem: 18, meaning: 8 }, values: { freedom: 1, fairness: 0.7, safety: -0.8, tradition: -0.6 }, goals: { overthrow: 1, escape: 0.4, revenge: 0.7, freedom: 0.6 },
    available: (c) => {
      if (!oppressed(c) || !isFoe(c) || truce(c.w, c.me, c.other!)) return false;
      // Gegen eine Übermacht allein anzutreten braucht einen schweren Grund
      if (overwhelm(c) > 0.5 && c.rel!.grievance < 45 && view(c).support < 30) return false;
      // Gegen eine festsitzende Herrschaft erhebt sich kaum jemand ohne lange Vorbereitung
      return !entrenched(c.w, c.other!) || plotYears(c) >= 2 || (c.me.traits.impulsivity > 70 && c.me.traits.courage > 65);
    },
    reasons: (c) => {
      const t = c.me.traits;
      return rs(['Die Wut lässt sich nicht mehr zurückhalten', Math.max(0, c.me.state.resentment - 30) * (0.08 + t.impulsivity / 420)], ['Ist mutig genug', (t.courage - 55) * 0.25], ['Weiß Verbündete hinter sich', (view(c).support - 20) * 0.3], ['Ohne Rückhalt wäre das leichtsinnig', -Math.max(0, 35 - view(c).support) * (0.1 + Math.max(0, planning(c.me)) * 0.35)], ['Hat Angst vor den Folgen', -dread(c) * 0.16 - (recentlyFailed(c) ? 14 : 0)], ['Handelt, ohne lange nachzudenken', (t.impulsivity - 55) * 0.22], ['Gegen diese Übermacht wäre ein offener Kampf sinnlos', -overwhelm(c) * (6 + t.intelligence * 0.34)]);
    },
    odds: (c) => revoltOdds(c),
    run: (c, why) => {
      const o = c.other!;
      const v = view(c);
      if (c.rng.chance(revoltOdds(c))) {
        c.me.flags[`mind.truce.${o.id}`] = c.w.week;
        remember(c.w, c.me, { text: `${c.me.firstName} steht gegen ${o.firstName} auf und gewinnt.`, valence: 80, intensity: 80, about: [o.id], tag: 'power' });
        c.me.flags['mind.helpless'] = helpless(c) * 0.3;
        if (v.support > 20 && toppleable(c, o, c.me)) { topple(c, o, c.me, 'revolt', why, evidence(c)); return done(c, 'Führt den Aufstand an – und {o} fällt'); }
        rebuke(c, o, c.me, clamp(0.4 + v.support / 150, 0, 1));
        record(c, c.me, o, { kind: 'conflict', title: `${c.me.firstName} bietet ${o.firstName} die Stirn`, text: say(c, ['{n} sagt {o} vor allen, dass es so nicht weitergeht – und {o} weicht zurück.', '{n} wehrt sich offen. {o} hat damit nicht gerechnet und lenkt ein.']), importance: 55, valence: 50, why });
        return done(c, 'Bietet {o} offen die Stirn');
      }
      const r = retaliate(c, o, c.me, 0.9);
      remember(c.w, c.me, { text: `Der Aufstand gegen ${o.firstName} scheitert.`, valence: -70, intensity: 70, about: [o.id], tag: 'humiliation' });
      if (entrenched(c.w, o) && r !== 'jail' && c.rng.chance(0.3)) jail(c, c.me, c.rng.int(40, 200));
      record(c, c.me, o, { kind: 'conflict', title: `${c.me.firstName} unterliegt ${o.firstName}`, text: `${c.me.firstName} begehrt offen gegen ${o.firstName} auf und verliert.${r === 'jail' ? ` ${c.me.firstName} kommt in Haft.` : r === 'hard' ? ' Die Vergeltung ist hart.' : ''}`, importance: r === 'jail' ? 78 : 56, valence: -65, why });
      return done(c, 'Begehrt gegen {o} auf und unterliegt', 'failure');
    },
  },
  {
    key: 'mind.flee', category: 'escape', target: 'person', minAge: 16, cooldown: 26, effort: 0.75, risk: 0.45,
    label: name('den Kontakt zu {o} abbrechen'), needs: { autonomy: 35, security: 10, pleasure: 6 }, values: { freedom: 0.9, safety: 0.2, tradition: -0.7 }, goals: { escape: 1, freedom: 0.9 },
    available: (c) => oppressed(c) && press(c) > 22 && c.me.prisonUntil === null && c.me.flags[`mind.fled.${c.other!.id}`] === undefined && (c.me.partnerId !== c.other!.id || c.w.week - (c.me.flags[`mind.afraid.${c.other!.id}`] ??= c.w.week) > (isOld(c.w) ? 104 : 30)),
    reasons: (c) => rs(['Hält es nicht mehr aus', (press(c) - 25) * 0.35 + (c.me.state.stress - 60) * 0.15], ['Will nur noch weg', (c.me.traits.impulsivity - 50) * 0.16 + dread(c) * 0.06], ['Hat zu wenig Rücklagen für einen Neuanfang', c.me.money < 3000 ? -10 : 0], ['Hängt trotz allem noch an {o}'.replace('{o}', c.other!.firstName), -Math.max(0, c.rel!.affection) * 0.25]),
    odds: (c) => odds(fleeX(c)),
    run: (c, why) => {
      const o = c.other!;
      const ok = c.rng.chance(odds(fleeX(c)));
      if (!ok) { retaliate(c, o, c.me, 0.6); return done(c, 'Versucht zu entkommen, wird aber zurückgeholt', 'failure'); }
      const me = c.me;
      if (me.partnerId === o.id) { me.partnerId = null; o.partnerId = null; cutTies(c, me.id, o.id, 'ex'); }
      else if (!isKin(c.rel!)) cutTies(c, me.id, o.id, 'acquaintance');
      if (leads(c.w, o, me)) {
        const gone = me.orgIds.filter((x) => c.w.orgs[x]?.leaderId === o.id);
        me.orgIds = me.orgIds.filter((x) => !gone.includes(x));
        if (me.job && (!me.job.orgId || gone.includes(me.job.orgId))) { me.job = null; me.occupation = 'unemployed'; }
      }
      me.flags[`mind.fled.${o.id}`] = c.w.week;
      c.rel!.fear *= 0.5; c.rel!.lastContact = c.w.week;
      me.money -= Math.min(Math.max(0, me.money) * 0.35, 4000);
      shift(me, 'stress', -8); shift(me, 'selfEsteem', 5); shift(o, 'mood', -12); shift(o, 'stress', 8);
      bump(ensureRel(c.w, o.id, me.id), { grievance: 25, affection: -10 });
      me.flags['mind.helpless'] = helpless(c) * 0.4;
      remember(c.w, me, { text: `${me.firstName} bricht mit ${o.firstName} und fängt neu an.`, valence: 45, intensity: 78, about: [o.id], tag: 'power' });
      record(c, me, o, { kind: 'life', title: `${me.firstName} bricht mit ${o.firstName}`, text: `${me.firstName} zieht einen Schlussstrich und entzieht sich ${o.firstName}. Leicht ist das nicht, aber endgültig.`, importance: 68, valence: 35, why });
      return done(c, 'Entzieht sich {o} endgültig');
    },
  },
  {
    key: 'mind.skillUp', category: 'learn', target: 'none', minAge: 12, cooldown: 2, effort: 0.65,
    label: () => 'sich durch Können unabhängiger machen', needs: { competence: 18, autonomy: 10, meaning: 5 }, values: { achievement: 0.8, freedom: 0.4 }, goals: { escape: 0.6, freedom: 0.6, education: 0.5, career: 0.6, gainPower: 0.3 },
    available: (c) => !!view(c).foe || c.me.goals.some((g) => g.status === 'active' && (g.kind === 'escape' || g.kind === 'freedom')),
    reasons: (c) => rs(['Bildung ist ein Weg hinaus', view(c).load * 0.12 + planning(c.me) * 14], ['Lernt nur mit Mühe', (c.me.traits.intelligence - 50) * 0.14]),
    odds: (c) => clamp(0.4 + c.me.traits.intelligence / 200 + c.me.traits.conscientiousness / 400, 0.2, 0.95),
    run: (c) => {
      const ok = c.rng.chance(0.4 + c.me.traits.intelligence / 200 + c.me.traits.conscientiousness / 400);
      if (ok) {
        const k = c.me.traits.intelligence > 55 ? 'academic' : 'practical';
        c.me.skills[k] = clamp(c.me.skills[k] + 1);
        c.me.basePower = clamp(c.me.basePower + Math.max(0, 55 - c.me.basePower) * 0.02);
        advanceGoals(c.me, { escape: 1, freedom: 1 }, 1.5, null);
      }
      return done(c, ok ? 'Arbeitet an Fähigkeiten, die unabhängig machen' : 'Müht sich mit dem Lernen ab', ok ? 'success' : 'partial');
    },
  },
  {
    key: 'mind.sabotagePower', category: 'conflict', target: 'person', minAge: 14, cooldown: 20, effort: 0.7, risk: 0.75, harm: 0.15,
    label: name('{os} Machtquelle sabotieren'), needs: { autonomy: 24, security: 16, meaning: 10 }, values: { freedom: 0.8, fairness: 0.7, safety: -0.6 }, goals: { overthrow: 1, escape: 0.5, justice: 0.4, revenge: 0.6 },
    available: (c) => !!weakSpot(c) && (oppressed(c) || isFoe(c) || c.rel!.grievance > 40) && (overwhelm(c) < 0.5 || c.rel!.grievance > 45 || view(c).support >= 30),
    reasons: (c) => rs(['Ohne dieses Machtmittel wäre {o} verwundbar'.replace('{o}', c.other!.firstName), overwhelm(c) * (4 + c.me.traits.intelligence * 0.2)], smart(c, 10), ['Traut sich das Wagnis zu', (c.me.traits.courage - 55) * 0.2], ['Fürchtet, erwischt zu werden', -dread(c) * 0.15]),
    odds: (c) => odds(sabotageX(c)),
    run: (c, why) => {
      const o = c.other!;
      const src = weakSpot(c)!;
      if (c.rng.chance(odds(sabotageX(c)))) {
        src.reliability = clamp(src.reliability - c.rng.range(12, 30));
        if (src.might < UNLIMITED_MIGHT) src.might = Math.max(1, src.might * c.rng.range(0.6, 0.85));
        shift(o, 'stress', 12); shift(c.me, 'selfEsteem', 6);
        c.me.flags['mind.helpless'] = helpless(c) * 0.6;
        record(c, c.me, o, { kind: 'power', title: `${genitive(o.firstName)} Macht bekommt Risse`, text: `${c.me.firstName} setzt heimlich an der Stelle an, auf die ${o.firstName} sich verlässt: ${src.label}. Nicht alles gehorcht mehr wie zuvor.`, importance: 58, valence: 40, why });
        return done(c, 'Sabotiert {os} Machtquelle');
      }
      const r = retaliate(c, o, c.me, 0.8);
      record(c, c.me, o, { kind: 'conflict', title: `${c.me.firstName} scheitert an ${genitive(o.firstName)} Übermacht`, text: `Der Versuch, ${o.firstName} die Grundlage der Macht zu nehmen, fliegt auf.${r === 'jail' ? ` ${c.me.firstName} kommt in Haft.` : ''}`, importance: 52, valence: -55, why });
      return done(c, 'Scheitert beim Sabotageversuch gegen {o}', 'failure');
    },
  },
  {
    key: 'mind.giveUp', category: 'coping', target: 'none', minAge: 10, cooldown: 3, effort: 0,
    label: () => 'alles über sich ergehen lassen', needs: { security: 5, pleasure: 3, meaning: -10, autonomy: -6 }, values: { safety: 0.3, achievement: -0.6, freedom: -0.5 },
    available: (c) => (c.me.flags['mind.helpless'] ?? 0) > 22,
    reasons: (c) => rs(['Glaubt, dass sich ohnehin nichts ändert', helpless(c) * 0.4], ['Ist erschöpft', (45 - c.me.state.energy) * 0.25], ['Gibt nicht so leicht auf', -(c.me.traits.resilience - 45) * 0.3]),
    run: (c) => {
      shift(c.me, 'mood', -3); shift(c.me, 'resentment', -2);
      c.me.flags['mind.helpless'] = clamp(helpless(c) + 1.5);
      return done(c, say(c, ['Lässt die Dinge einfach laufen', 'Wehrt sich nicht mehr und wartet, dass es vorbeigeht']));
    },
  },
];
