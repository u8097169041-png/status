/** Was Menschen mit Macht tun: bevorzugen, kontrollieren, ausbeuten, unterdrücken – oder schützen, teilen, loslassen. */
import { hunger } from './hunger';
import type { ActionCtx, ActionDef } from '../actions';
import { addEvent, bump, clamp, ensureRel, ready, remember, shift } from '../core';
import type { Reason } from '../types';
import { above, below, done, edge, lure, name, office, once, onceAll, over, rs, view } from './kit';
import { say } from './text';
import { viewOf } from './view';
import { UNLIMITED_MIGHT } from '../types';
import { countAbuse, jail, record, topple, wound } from './upheaval';

const grip = (c: ActionCtx) => c.me.power - c.other!.power;
const intimidateOdds = (c: ActionCtx) => clamp(0.65 + grip(c) / 120 + edge(c) * 0.5 - (c.other!.traits.courage - 50) / 200, 0.1, 0.97);
const dislike = (c: ActionCtx) => Math.max(0, -c.rel!.affection) * 0.2 + c.rel!.grievance * 0.18;
const hasLeverage = (c: ActionCtx) => c.me.power > 28 && c.me.prisonUntil === null;

/** Skandal: Bei starker Kontrolle fliegt Machtmissbrauch auf. */
function exposed(c: ActionCtx, harm: number, why: Reason[]): boolean {
  const v = view(c);
  if (c.w.week - (c.me.flags['mind.exposed'] ?? -999) < 104) return false;
  if (!c.rng.chance(Math.max(0, v.oversight - 35) / 420 * harm * (1.3 - c.me.traits.intelligence / 200))) return false;
  c.me.flags['mind.exposed'] = c.w.week;
  const times = (c.me.flags['mind.scandals'] = (c.me.flags['mind.scandals'] ?? 0) + 1);
  c.me.reputation = clamp(c.me.reputation - 10 * harm - 4);
  c.me.basePower = clamp(c.me.basePower - 5 * harm);
  c.me.flags['mind.watched'] = c.w.week;
  shift(c.me, 'stress', 14);
  const who = c.other ? [c.me.id, c.other.id] : [c.me.id];
  if (times === 3 && v.oversight > 45) {
    c.me.basePower = clamp(c.me.basePower * 0.7);
    c.me.reputation = clamp(c.me.reputation - 15);
    addEvent(c.w, { kind: 'power', title: `Anklage gegen ${c.me.firstName}`, text: `Diesmal bleibt es nicht bei Gerüchten: Die Vorwürfe gegen ${c.me.firstName} landen vor Gericht.`, who, importance: 66, valence: -60, why });
  } else addEvent(c.w, { kind: 'power', title: `Vorwürfe gegen ${c.me.firstName}`, text: say(c, { any: ['Was {n} im Stillen geregelt hat, kommt ans Licht. Plötzlich werden Fragen gestellt.', 'Mehrere Menschen erzählen, wie {n} wirklich mit anderen umgeht.'] }), who, importance: times === 1 ? 52 : 30, valence: -45, why });
  return true;
}

export const POWER_ACTIONS: ActionDef[] = [
  {
    key: 'mind.favor', category: 'power', target: 'person', minAge: 10, cooldown: 10, harm: 0.25, effort: 0.1, risk: 0.1,
    label: name('{o} bevorzugen'), needs: { belonging: 12, esteem: 8 }, values: { benevolence: 0.2, fairness: -0.8, tradition: 0.2, power: 0.3 }, goals: { keepPower: 0.4, friendship: 0.3 },
    available: (c) => hasLeverage(c) && c.me.power > 45 && c.rel!.affection > 30 && !above(c),
    reasons: (c) => rs(['Will den eigenen Leuten etwas Gutes tun', c.rel!.affection / 7], ['Findet, dass einem das zusteht', lure(c) * 0.5]),
    run: (c) => {
      const o = c.other!;
      bump(ensureRel(c.w, o.id, c.me.id), { affection: 7, trust: 4, debt: 14 });
      o.reputation = clamp(o.reputation + 1);
      if (o.job) o.job.satisfaction = clamp(o.job.satisfaction + 6);
      o.basePower = clamp(o.basePower + 0.6, 0, Math.max(o.basePower, c.me.power - 15));
      countAbuse(c, c.me, 0.25);
      for (const r of view(c).rels) {
        const p = c.w.people[r.b]!;
        if (r.b !== o.id && over({ ...c, other: p, rel: r }) && p.values.fairness > 48) bump(ensureRel(c.w, r.b, c.me.id), { grievance: 3, respect: -2 });
      }
      return done(c, say(c, { any: ['Schanzt {o} einen Vorteil zu', 'Zieht {o} den anderen vor'], family: ['Nimmt {o} vor den anderen in Schutz und bevorzugt {o}'], school: ['Behandelt {o} sichtbar besser als den Rest'] }));
    },
  },
  {
    key: 'mind.control', category: 'power', target: 'person', minAge: 14, cooldown: 4, harm: 0.55, effort: 0.25, risk: 0.15,
    label: name('{o} stärker kontrollieren'), needs: { security: 12, esteem: 7, competence: 5 }, values: { power: 0.9, safety: 0.3, freedom: -0.6, tradition: 0.2 }, goals: { keepPower: 0.8, gainPower: 0.4 },
    available: (c) => hasLeverage(c) ? over(c) || (c.other!.id === c.me.partnerId && grip(c) > 5) : over(c) && below(c),
    reasons: (c) => rs(['Will nichts aus der Hand geben', lure(c) * 0.5], ['Traut niemandem so recht', (c.me.traits.neuroticism - 55) * 0.2], ['Misstraut {o}'.replace('{o}', c.other!.firstName), (45 - c.rel!.trust) * 0.15], ['Will bestimmen, was geschieht', (c.me.values.power - 50) * 0.22]),
    run: (c, why) => {
      const o = c.other!;
      wound(c, c.me, o, { autonomy: -14, grievance: 5, affection: -3, fear: 4, stress: 4 }, { text: `${c.me.firstName} schreibt ${o.firstName} immer mehr vor.`, valence: -40, intensity: 34, tag: 'abuse' });
      countAbuse(c, c.me, 0.5, o);
      if (onceAll(c, 'control', 52)) record(c, c.me, o, { kind: 'power', title: `${c.me.firstName} zieht die Zügel an`, text: say(c, { any: ['{n} will über alles Bescheid wissen, was {o} tut, und redet überall hinein.'], family: ['{n} verbietet, fragt nach, prüft. {o} bleibt kaum noch etwas Eigenes.'], couple: ['{n} will wissen, wo {o} ist und mit wem. Aus Sorge wird Überwachung.'], work: ['{n} lässt {o} jeden Schritt abzeichnen und ändert Absprachen nach Belieben.'] }), importance: 30, valence: 10, why });
      return done(c, 'Kontrolliert {o} enger und schreibt mehr vor');
    },
  },
  {
    key: 'mind.exploit', category: 'power', target: 'person', minAge: 16, cooldown: 5, harm: 0.75, effort: 0.15, risk: 0.3,
    label: name('{o} für sich ausnutzen'), needs: { pleasure: 14, competence: 6, security: 6, esteem: 5 }, values: { power: 0.6, achievement: 0.3, pleasure: 0.5, fairness: -0.9, benevolence: -0.8 }, goals: { wealth: 0.7, career: 0.4, gainPower: 0.3 },
    available: (c) => hasLeverage(c) && over(c),
    reasons: (c) => rs(['Findet, dass andere für einen da zu sein haben', lure(c) * 0.7], ['Sieht den eigenen Vorteil', (50 - c.me.traits.honesty) * 0.24], ['Hält wenig von {o}'.replace('{o}', c.other!.firstName), dislike(c) * 0.4]),
    run: (c, why) => {
      const o = c.other!;
      const gain = c.other!.job ? Math.min(900, o.job!.salary * 0.15) : 40;
      c.me.money += gain;
      o.money -= Math.min(gain * 0.4, Math.max(0, o.money));
      wound(c, c.me, o, { grievance: 11, affection: -7, trust: -7, respect: -4, stress: 9, energy: -10, self: -3, autonomy: -7 }, { text: `${c.me.firstName} nutzt ${o.firstName} aus.`, valence: -55, intensity: 48, tag: 'abuse' });
      countAbuse(c, c.me, 1, o);
      if (!exposed(c, 0.8, why) && onceAll(c, 'exploit', 42)) record(c, c.me, o, { kind: 'power', title: `${c.me.firstName} nutzt ${o.firstName} aus`, text: say(c, { any: ['{n} lässt {o} die Arbeit machen und streicht selbst den Nutzen ein.'], work: ['{n} lädt {o} Überstunden und unliebsame Aufgaben auf und verkauft das Ergebnis als eigenes.'], realm: ['{n} verlangt von {o} Abgaben und Dienste, weil niemand es verbieten kann.'], school: ['{n} lässt {o} die eigenen Aufgaben erledigen und verlangt Gefälligkeiten.'] }), importance: 34, valence: 15, why });
      return done(c, 'Lässt {o} für sich schuften und nimmt den Gewinn');
    },
  },
  {
    key: 'mind.intimidate', category: 'power', target: 'person', minAge: 9, cooldown: 5, harm: 0.75, effort: 0.3, risk: 0.35,
    label: name('{o} einschüchtern'), needs: { security: 10, esteem: 12 }, values: { power: 0.8, benevolence: -0.9, fairness: -0.4 }, goals: { keepPower: 0.6, gainPower: 0.5, revenge: 0.7 },
    available: (c) => (over(c) || (c.me.power - c.other!.power > 8 && c.rel!.grievance > 20)) && (c.rel!.affection < 25 || c.rel!.grievance > 25 || c.me.traits.honesty < 35),
    reasons: (c) => rs(['Will, dass {o} Respekt hat'.replace('{o}', c.other!.firstName), lure(c) * 0.5 + (40 - c.rel!.respect) * 0.1], ['Sieht {o} als Gegner'.replace('{o}', c.other!.firstName), dislike(c)], ['Braust leicht auf', (c.me.traits.impulsivity - 55) * 0.18]),
    odds: (c) => intimidateOdds(c),
    run: (c, why) => {
      const o = c.other!;
      const ok = c.rng.chance(intimidateOdds(c));
      wound(c, c.me, o, { fear: ok ? 16 : 4, grievance: 12, affection: -10, trust: -10, stress: 12, self: ok ? -6 : -1, security: -12 }, { text: say(c, { any: ['{n} droht {o} unmissverständlich.'], school: ['{n} macht {o} vor den anderen klein.'] }), valence: -65, intensity: ok ? 58 : 38, tag: 'abuse' });
      countAbuse(c, c.me, 0.9, o);
      if (!exposed(c, 0.8, why) && onceAll(c, 'intimidate', 32)) record(c, c.me, o, { kind: 'conflict', title: `${c.me.firstName} schüchtert ${o.firstName} ein`, text: say(c, { any: ['{n} macht {o} klar, was passiert, wenn {o} nicht spurt.'], school: ['{n} baut sich vor {o} auf und droht. Die anderen schauen weg.'] }) + (ok ? '' : ' Doch die Drohung verfängt nicht recht.'), importance: 33, valence: -10, why });
      return done(c, 'Schüchtert {o} ein', ok ? 'success' : 'partial');
    },
  },
  {
    key: 'mind.sideline', category: 'power', target: 'person', minAge: 12, cooldown: 26, harm: 0.6, effort: 0.35, risk: 0.3,
    label: name('{o} kaltstellen'), needs: { security: 14, esteem: 5 }, values: { power: 0.8, achievement: 0.3, fairness: -0.8 }, goals: { keepPower: 1, gainPower: 0.8, revenge: 0.6, career: 0.4 },
    available: (c) => hasLeverage(c) && c.me.power > 40 && !above(c) && grip(c) > 10 && (c.rel!.affection < 5 || c.rel!.grievance > 25 || c.other!.traits.ambition > 65),
    reasons: (c) => rs(['{o} könnte gefährlich werden'.replace('{o}', c.other!.firstName), (c.other!.traits.ambition - 55) * 0.22 + (c.other!.power - 40) * 0.1], ['Trägt {o} etwas nach'.replace('{o}', c.other!.firstName), dislike(c) * 0.7]),
    run: (c, why) => {
      const o = c.other!;
      o.reputation = clamp(o.reputation - 5);
      o.basePower = clamp(o.basePower * 0.85);
      if (o.job) { o.job.satisfaction = clamp(o.job.satisfaction - 18); o.job.performance = clamp(o.job.performance - 8); }
      wound(c, c.me, o, { grievance: 20, affection: -14, trust: -16, stress: 12, self: -9 }, { text: `${c.me.firstName} drängt ${o.firstName} an den Rand.`, valence: -68, intensity: 62, tag: 'abuse' });
      countAbuse(c, c.me, 0.8, o);
      if (!exposed(c, 0.6, why) && onceAll(c, 'sideline', 52)) record(c, c.me, o, { kind: 'power', title: `${c.me.firstName} stellt ${o.firstName} kalt`, text: say(c, { any: ['{n} sorgt dafür, dass {o} nicht mehr gefragt und nicht mehr eingeladen wird.'], work: ['{n} entzieht {o} Aufgaben und Zuständigkeiten, Stück für Stück.'], realm: ['{n} verbannt {o} aus dem inneren Kreis.'] }), importance: 44, valence: -15, why });
      return done(c, 'Drängt {o} aus dem Spiel');
    },
  },
  {
    key: 'mind.silence', category: 'power', target: 'person', minAge: 18, cooldown: 30, harm: 0.9, effort: 0.35, risk: 0.5,
    label: name('{o} mundtot machen'), needs: { security: 22 }, values: { power: 0.9, freedom: -0.9, fairness: -0.9, benevolence: -0.6 }, goals: { keepPower: 1 },
    available: (c) => c.me.power > 58 && ready(c.w, c.me, 'mind.silenced', 20) && !above(c) && grip(c) > 20 && view(c).oversight < 72 && (c.rel!.grievance > 15 || c.other!.flags[`mind.evidence.${c.me.id}`]! > 10 || (ensureRel(c.w, c.other!.id, c.me.id).grievance > 45)),
    reasons: (c) => rs(['Fürchtet, dass {o} Dinge ans Licht bringt'.replace('{o}', c.other!.firstName), (c.other!.flags[`mind.evidence.${c.me.id}`] ?? 0) * 0.25], ['Duldet keinen Widerspruch', lure(c) * 0.6 + (ensureRel(c.w, c.other!.id, c.me.id).grievance - 40) * 0.1]),
    run: (c, why) => {
      const o = c.other!;
      const v = view(c);
      c.me.flags['mind.silenced'] = c.w.week;
      const prison = (c.me.occupation === 'ruler' || office(c)?.kind === 'realm') && v.oversight < 40 && c.rng.chance(0.4);
      wound(c, c.me, o, { fear: 28, grievance: 22, affection: -22, trust: -25, stress: 22, mood: -15, autonomy: -18, security: -20 }, { text: `${c.me.firstName} bringt ${o.firstName} mit Druck zum Schweigen.`, valence: -82, intensity: 82, tag: 'abuse' });
      countAbuse(c, c.me, 1.6, o);
      o.flags[`mind.evidence.${c.me.id}`] = (o.flags[`mind.evidence.${c.me.id}`] ?? 0) * 0.5;
      if (prison) jail(c, o, c.rng.int(30, 150));
      if (!exposed(c, 1, why) && (prison || onceAll(c, 'silence', 78))) record(c, c.me, o, { kind: 'power', title: `${c.me.firstName} bringt ${o.firstName} zum Schweigen`, text: prison ? `${c.me.firstName} lässt ${o.firstName} wegen angeblicher Aufwiegelei einsperren.` : `${c.me.firstName} droht ${o.firstName} mit Folgen für Arbeit, Ruf und Familie, falls weiter Kritik laut wird.`, importance: prison ? 72 : 52, valence: -30, why });
      return done(c, 'Bringt {o} zum Schweigen');
    },
  },
  {
    key: 'mind.bendRules', category: 'power', target: 'none', minAge: 16, cooldown: 8, harm: 0.45, effort: 0.1, risk: 0.5,
    label: () => 'Regeln für sich beugen', needs: { pleasure: 12, security: 7, esteem: 4 }, values: { power: 0.5, pleasure: 0.5, fairness: -0.9, tradition: -0.4, freedom: 0.2 }, goals: { wealth: 0.8, keepPower: 0.2 },
    available: (c) => hasLeverage(c) && c.me.power > 45,
    reasons: (c) => rs(['Glaubt, dass Regeln vor allem für andere gelten', lure(c)], ['Nimmt es mit der Wahrheit nicht so genau', (48 - c.me.traits.honesty) * 0.25]),
    run: (c, why) => {
      countAbuse(c, c.me, 0.6);
      if (exposed(c, 1, why)) return done(c, 'Beugt die Regeln und wird erwischt', 'failure');
      c.me.money += Math.round((c.me.power - 35) ** 2 * c.rng.range(0.3, 1.6));
      return done(c, say(c, ['Verschafft sich an den Regeln vorbei einen Vorteil', 'Regelt eine Sache über die eigenen Kontakte, am Verfahren vorbei', 'Nimmt sich eine Ausnahme, die anderen verwehrt bliebe']));
    },
  },
  {
    key: 'mind.expand', category: 'power', target: 'none', minAge: 16, cooldown: 8, effort: 0.6, risk: 0.2, harm: 0.1,
    label: () => 'den eigenen Einfluss ausbauen', needs: { esteem: 10, competence: 10, autonomy: 5 }, values: { power: 1, achievement: 0.6 }, goals: { gainPower: 1, keepPower: 0.7, career: 0.5, recognition: 0.5 },
    available: (c) => c.me.power > 30 && c.me.prisonUntil === null,
    reasons: (c) => rs(['Will noch höher hinaus', (c.me.traits.ambition - 55) * 0.25]),
    odds: (c) => clamp(0.4 + c.me.skills.leadership / 300 + c.me.traits.charisma / 400, 0.2, 0.85),
    run: (c, why) => {
      if (!c.rng.chance(0.4 + c.me.skills.leadership / 300 + c.me.traits.charisma / 400)) { shift(c.me, 'stress', 4); return done(c, 'Wirbt um mehr Einfluss, ohne viel zu erreichen', 'failure'); }
      c.me.basePower = clamp(c.me.basePower + (100 - c.me.basePower) * 0.025 * (1 + 3 * hunger(c.me)), 0, 99);
      c.me.skills.leadership = clamp(c.me.skills.leadership + 0.5);
      c.me.reputation = clamp(c.me.reputation + 0.5);
      const o = office(c);
      if (o && c.me.traits.honesty < 42) {
        o.oversight = clamp(o.oversight - 3, 2, 96);
        if (once(c, 'expand', 52)) addEvent(c.w, { kind: 'power', title: `${c.me.firstName} sichert sich mehr Befugnisse`, text: `In ${o.name} gibt es nun weniger Stellen, die ${c.me.firstName} widersprechen können.`, who: [c.me.id], importance: 40, valence: 20, why });
      }
      return done(c, say(c, ['Knüpft Fäden und sichert sich mehr Einfluss', 'Übernimmt eine weitere Zuständigkeit', 'Gewinnt neue Unterstützung für sich']));
    },
  },
  {
    key: 'mind.growPower', category: 'power', target: 'none', minAge: 10, cooldown: 6, effort: 0.55, risk: 0.15, harm: 0.15,
    label: () => 'die eigene Machtquelle ausbauen', needs: { competence: 12, security: 10, esteem: 6 }, values: { power: 0.9, achievement: 0.5, safety: 0.2 }, goals: { gainPower: 1, keepPower: 0.8 },
    available: (c) => c.me.powers.length > 0 && c.me.prisonUntil === null,
    reasons: (c) => rs(['Will die eigenen Kräfte mehren', (c.me.traits.ambition - 50) * 0.22], ['Fühlt sich noch angreifbar', view(c).load * 0.2]),
    odds: (c) => clamp(0.45 + c.me.traits.conscientiousness / 300 + c.me.traits.intelligence / 400, 0.3, 0.9),
    run: (c, why) => {
      const src = [...c.me.powers].sort((a, b) => b.might - a.might)[0]!;
      if (!c.rng.chance(0.45 + c.me.traits.conscientiousness / 300 + c.me.traits.intelligence / 400)) return done(c, 'Müht sich, die eigenen Kräfte zu mehren, ohne Erfolg', 'failure');
      const before = src.might;
      // Nur Übernatürliches darf über die Menschheit hinauswachsen
      const cap = src.kind === 'supernatural' ? UNLIMITED_MIGHT : Math.max(before, c.w.globe.population);
      const greed = hunger(c.me);
      // Übernatürliches wächst bei Machthungrigen ins Unvorstellbare
      const factor = src.kind === 'body' ? 1.02 : src.kind === 'supernatural' ? c.rng.range(1.1, 1.3 + 3 * greed) : c.rng.range(1.03, 1.1) ** (1 + 4 * greed);
      src.might = Math.min(cap, before * factor);
      src.reliability = clamp(src.reliability + 1.5);
      if (Math.floor(Math.log10(Math.max(1, src.might))) > Math.floor(Math.log10(Math.max(1, before))) && src.might >= 100 && onceAll(c, 'grow', 52)) addEvent(c.w, { kind: 'power', title: `${c.me.firstName} wird mächtiger`, text: `Was ${c.me.firstName} gehorcht, erreicht eine neue Größenordnung: ${src.label}.`, who: [c.me.id], importance: 50, valence: 25, why });
      return done(c, src.kind === 'supernatural' || src.kind === 'body' ? 'Übt und vertieft die eigenen Kräfte' : 'Baut die eigene Machtbasis weiter aus');
    },
  },
  {
    key: 'mind.share', category: 'power', target: 'none', minAge: 16, cooldown: 30, effort: 0.3, harm: -0.4,
    label: () => 'Macht und Verantwortung teilen', needs: { belonging: 9, meaning: 14 }, values: { fairness: 0.9, benevolence: 0.6, freedom: 0.4, power: -0.8 }, goals: { health: 0.3, reconcile: 0.4 },
    available: (c) => c.me.power > 45 && view(c).below > 0,
    reasons: (c) => rs(['Will nicht allein entscheiden', (view(c).conscience * 100 - 55) * 0.4], ['Will Last abgeben', (c.me.state.stress - 60) * 0.2]),
    run: (c, why) => {
      const o = office(c);
      c.me.state.entitlement *= 0.92;
      c.me.reputation = clamp(c.me.reputation + 2);
      if (o) { o.oversight = clamp(o.oversight + 3, 2, 96); o.climate = clamp(o.climate + 5); }
      for (const r of view(c).rels) if (over({ ...c, other: c.w.people[r.b]!, rel: r })) { bump(ensureRel(c.w, r.b, c.me.id), { respect: 4, trust: 4, fear: -5, grievance: -4 }); c.w.people[r.b]!.needs.autonomy = clamp(c.w.people[r.b]!.needs.autonomy + 6); }
      if (once(c, 'share', 60)) addEvent(c.w, { kind: 'power', title: `${c.me.firstName} gibt anderen mehr Mitsprache`, text: `${c.me.firstName} lässt andere mitentscheiden, statt alles selbst in der Hand zu behalten.`, who: [c.me.id], importance: 34, valence: 35, why });
      return done(c, 'Überlässt anderen Entscheidungen');
    },
  },
  {
    key: 'mind.protect', category: 'care', target: 'person', minAge: 9, cooldown: 6, harm: -0.7, effort: 0.35, risk: 0.2,
    label: name('{o} schützen'), needs: { meaning: 16, belonging: 7, competence: 7 }, values: { benevolence: 1, fairness: 0.7, power: -0.1 }, goals: { friendship: 0.5, justice: 0.3 },
    available: (c) => c.me.power > 28 && c.me.power - c.other!.power > 8 && (c.rel!.affection > -10) && (c.other!.state.stress > 48 || c.other!.state.selfEsteem < 42 || c.other!.flags['mind.helpless']! > 12 || (viewLoad(c) > 20)),
    reasons: (c) => rs(['Sieht, dass {o} Hilfe braucht'.replace('{o}', c.other!.firstName), (c.other!.state.stress - 45) * 0.25 + viewLoad(c) * 0.12], ['Kann Unrecht nicht mit ansehen', (c.me.traits.empathy - 55) * 0.3 + (c.me.values.fairness - 55) * 0.15], ['Fühlt sich verantwortlich', below(c) ? c.me.traits.honesty / 12 - 2 : 0]),
    run: (c, why) => {
      const o = c.other!;
      shift(o, 'stress', -8); shift(o, 'selfEsteem', 4); o.needs.security = clamp(o.needs.security + 10);
      o.flags['mind.helpless'] = (o.flags['mind.helpless'] ?? 0) * 0.85;
      bump(ensureRel(c.w, o.id, c.me.id), { affection: 7, trust: 7, respect: 5, debt: 8, fear: -5 });
      bump(c.rel!, { affection: 3, familiarity: 3 });
      c.me.reputation = clamp(c.me.reputation + 0.5);
      const oppressor = c.w.people[viewFoe(c) ?? ''];
      if (oppressor && oppressor.id !== c.me.id && c.me.power > oppressor.power + 5) {
        ensureRel(c.w, o.id, oppressor.id).fear *= 0.75;
        bump(ensureRel(c.w, oppressor.id, c.me.id), { grievance: 10, respect: 3 });
        shift(oppressor, 'stress', 5);
        if (once(c, 'protect', 26)) { remember(c.w, o, { text: `${c.me.firstName} stellt sich vor ${o.firstName}.`, valence: 70, intensity: 60, about: [c.me.id, oppressor.id], tag: 'help' }); record(c, c.me, o, { kind: 'power', title: `${c.me.firstName} stellt sich vor ${o.firstName}`, text: `${c.me.firstName} lässt nicht zu, dass ${oppressor.firstName} ${o.firstName} weiter so behandelt.`, who: [c.me.id, o.id, oppressor.id], importance: 44, valence: 45, why }); }
      } else if (once(c, 'protect', 52)) remember(c.w, o, { text: `${c.me.firstName} steht ${o.firstName} bei.`, valence: 55, intensity: 45, about: [c.me.id], tag: 'help' });
      return done(c, say(c, ['Stellt sich schützend vor {o}', 'Nimmt {o} Druck ab', 'Sorgt dafür, dass {o} in Ruhe gelassen wird']));
    },
  },
  {
    key: 'mind.bind', category: 'power', target: 'none', minAge: 18, cooldown: 40, effort: 0.35, harm: -0.3,
    label: () => 'sich selbst an Regeln binden', needs: { meaning: 10, security: 6 }, values: { fairness: 1, tradition: 0.3, safety: 0.3, power: -0.6 },
    available: (c) => !!office(c) && office(c)!.oversight < 80,
    reasons: (c) => rs(['Traut der eigenen Macht nicht ganz', (view(c).conscience * 100 - 58) * 0.5], ['Hat gemerkt, wie Macht verändert', (c.me.state.entitlement - 35) * 0.2 * (view(c).conscience - 0.5) * 4]),
    run: (c, why) => {
      const o = office(c)!;
      o.oversight = clamp(o.oversight + 8, 2, 96);
      o.climate = clamp(o.climate + 4);
      c.me.state.entitlement *= 0.9;
      c.me.reputation = clamp(c.me.reputation + 3);
      addEvent(c.w, { kind: 'power', title: `${c.me.firstName} unterwirft sich Kontrolle`, text: `${c.me.firstName} führt in ${o.name} Regeln ein, an die auch die Leitung gebunden ist.`, who: [c.me.id], importance: 46, valence: 40, why });
      return done(c, 'Führt Regeln ein, die auch für die Spitze gelten');
    },
  },
  {
    key: 'mind.listen', category: 'care', target: 'none', minAge: 16, cooldown: 6, effort: 0.35, harm: -0.3,
    label: () => 'den Anliegen der anderen zuhören', needs: { belonging: 9, meaning: 8, competence: 6 }, values: { benevolence: 0.8, fairness: 0.6 }, goals: { keepPower: 0.4, recognition: 0.4 },
    available: (c) => !!office(c) || view(c).below > 1,
    reasons: (c) => rs(['Will wissen, wie es den anderen geht', (c.me.traits.empathy - 52) * 0.3]),
    run: (c) => {
      const o = office(c);
      if (o) o.climate = clamp(o.climate + 3);
      for (const r of view(c).rels) if (over({ ...c, other: c.w.people[r.b]!, rel: r })) bump(ensureRel(c.w, r.b, c.me.id), { trust: 2, affection: 2, grievance: -3 });
      return done(c, 'Hört sich die Sorgen der anderen an');
    },
  },
  {
    key: 'mind.seize', category: 'power', target: 'none', minAge: 18, cooldown: 60, effort: 0.5, risk: 0.3, harm: 0.5,
    label: () => 'nach mehr Macht greifen', needs: { esteem: 20, competence: 12, security: 8 }, values: { power: 1, fairness: -0.8, benevolence: -0.7 }, goals: { gainPower: 1, keepPower: 0.6 },
    available: (c) => c.me.job?.title.startsWith('Machthaber') === true && c.me.prisonUntil === null,
    reasons: (c) => rs(['Will, dass sich alle beugen', 8 + c.me.state.entitlement * 0.15]),
    run: (c, why) => {
      countAbuse(c, c.me, 1);
      const steps = (c.me.flags['mind.seized'] = (c.me.flags['mind.seized'] ?? 0) + 1);
      c.me.basePower = clamp(c.me.basePower + (100 - c.me.basePower) * 0.05, 0, 96);
      c.w.globe.tension = clamp(c.w.globe.tension + 1.5);
      const titles = [['erpresst die Stadt', 'Mit der eigenen Streitmacht im Rücken diktiert {n} den Behörden Bedingungen.'], ['unterwirft die Region', 'Wo {n} auftaucht, räumen Polizei und Verwaltung das Feld.'], ['fordert die Regierung heraus', '{n} stellt der Regierung ein Ultimatum.'], ['dehnt die Herrschaft aus', 'Ein weiterer Landstrich gehorcht jetzt {n}.']] as const;
      const [head, body] = titles[Math.min(titles.length - 1, steps - 1)]!;
      addEvent(c.w, { kind: 'power', title: `${c.me.firstName} ${head}`, text: say(c, { any: [body] }), who: [c.me.id], importance: steps <= 3 ? 70 : 24, valence: -55, why });
      return done(c, say(c, ['Dehnt den eigenen Herrschaftsbereich aus', 'Zwingt andere unter den eigenen Willen', 'Lässt die eigene Streitmacht aufmarschieren']));
    },
  },
  {
    key: 'mind.aid', category: 'care', target: 'none', minAge: 18, cooldown: 12, effort: 0.4, harm: -0.6,
    label: () => 'mit der eigenen Macht helfen', needs: { meaning: 22, belonging: 10 }, values: { benevolence: 1, fairness: 0.7 }, goals: { justice: 1 },
    available: (c) => c.me.job?.title.startsWith('Wohltäter') === true && c.me.prisonUntil === null,
    reasons: (c) => rs(['Kann helfen, wo sonst niemand hilft', 10 + (c.me.traits.empathy - 60) * 0.2]),
    run: (c, why) => {
      c.me.reputation = clamp(c.me.reputation + 2);
      c.w.globe.tension = clamp(c.w.globe.tension - 1);
      const deed = c.rng.pick([['rettet Menschen aus einer Katastrophe', 'Wo andere nur zusehen können, greift {n} ein.'], ['stoppt ein Blutvergießen', '{n} stellt sich zwischen die Fronten, und die Waffen schweigen.'], ['baut ein zerstörtes Dorf wieder auf', 'In wenigen Tagen haben die Menschen dank {n} wieder ein Dach über dem Kopf.']] as const);
      addEvent(c.w, { kind: 'power', title: `${c.me.firstName} ${deed[0]}`, text: say(c, { any: [deed[1]] }), who: [c.me.id], importance: 55, valence: 70, why });
      return done(c, say(c, ['Hilft Menschen in Not', 'Nutzt die eigene Macht, um andere zu schützen']));
    },
  },
  {
    key: 'mind.comeback', category: 'power', target: 'none', minAge: 18, cooldown: 104, effort: 0.7, risk: 0.9,
    label: () => 'die Rückkehr an die Macht planen', needs: { esteem: 25, autonomy: 20, meaning: 12 }, values: { power: 1, safety: -0.5 }, goals: { gainPower: 1, revenge: 0.6 },
    available: (c) => c.w.week - (c.me.flags['mind.deposed'] ?? c.w.week) > 104 && c.me.prisonUntil === null,
    reasons: (c) => rs(['Kann den Verlust nicht hinnehmen', (c.me.values.power - 45) * 0.25 + c.me.state.resentment * 0.1]),
    odds: (c) => clamp(0.05 + view(c).support / 400 + c.me.traits.charisma / 900, 0.03, 0.3),
    run: (c, why) => {
      const o = c.w.orgs[c.w.order.length ? (c.me.orgIds[0] ?? '') : ''] ?? Object.values(c.w.orgs).find((x) => x.kind === 'realm');
      const ok = !!o && c.rng.chance(clamp(0.05 + view(c).support / 400 + c.me.traits.charisma / 900, 0.03, 0.3));
      if (ok) {
        delete c.me.flags['mind.deposed'];
        o.leaderId = c.me.id; o.oversight = clamp(o.oversight - 15, 2, 96);
        if (!c.me.orgIds.includes(o.id)) c.me.orgIds.push(o.id);
        c.me.occupation = 'ruler'; c.me.basePower = clamp(c.me.basePower + 30);
        addEvent(c.w, { kind: 'power', title: `${c.me.firstName} kehrt an die Macht zurück`, text: `Mit alten Getreuen holt sich ${c.me.firstName} zurück, was verloren schien.`, who: [c.me.id], importance: 90, valence: 60, why });
        return done(c, 'Kehrt an die Macht zurück');
      }
      jail(c, c.me, c.rng.int(60, 250));
      addEvent(c.w, { kind: 'power', title: `Der Rückkehrversuch von ${c.me.firstName} scheitert`, text: `Die Verschwörung fliegt auf, ${c.me.firstName} wird festgesetzt.`, who: [c.me.id], importance: 72, valence: -70, why });
      return done(c, 'Scheitert beim Griff nach der alten Macht', 'failure');
    },
  },
  {
    key: 'mind.abdicate', category: 'power', target: 'none', minAge: 18, cooldown: 200, effort: 0.3, risk: 0.3,
    label: () => 'das Amt niederlegen', needs: { autonomy: 20, pleasure: 12, meaning: 4 }, values: { power: -1, freedom: 0.6, benevolence: 0.2 }, goals: { health: 0.6, freedom: 0.8, family: 0.3 },
    available: (c) => (!!office(c) || c.me.occupation === 'ruler') && c.w.week - (c.me.flags['mind.rose'] ?? -999) > 52,
    reasons: (c) => {
      const a = view(c).age;
      return rs(['Die Verantwortung wird zu schwer', (c.me.state.stress - 68) * 0.5], ['Fühlt sich zu alt für das Amt', (a - 68) * 0.9], ['Hängt nicht an der Macht', (45 - c.me.values.power) * 0.2], ['Will die Macht nicht aus der Hand geben', -8 - c.me.values.power * 0.14 - c.me.state.entitlement * 0.14]);
    },
    run: (c, why) => { topple(c, c.me, null, 'resign', why); return done(c, 'Legt das Amt nieder'); },
  },
];
const viewFoe = (c: ActionCtx) => foeOf(c)?.id;
const viewLoad = (c: ActionCtx) => foeOf(c)?.score ?? 0;
function foeOf(c: ActionCtx) { return c.other ? viewOf(c.w, c.other).foe : null; }
