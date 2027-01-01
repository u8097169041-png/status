/** Geld, Gesundheit, Freizeit, Wohnen, Familie und Straftaten ohne Opferperson. */
import type { ActionDef } from '../../actions';
import { addEvent, clamp, dev, WEEKS, beyondLaw } from '../../core';
import { addCondition } from '../health';
import { cond, feel, flag, gainSkill, need, parentsOf, sev, until } from '../util';
import { loseJob } from '../work';
import { A, fail, grown, note, ok, part, why, yrs } from './helpers';

const addict = (c: Parameters<ActionDef['available']>[0], d: number) => { c.me.state.addiction = clamp(c.me.state.addiction + d); };

export const LIVING_ACTIONS: ActionDef[] = [
  A({
    key: 'life.save', category: 'work', minAge: 18, effort: 0.25, cooldown: 26,
    label: () => 'Eisern sparen',
    available: (c) => grown(c) && c.me.income > 900 && !until(c.w, c.me, 'life.frugal'),
    needs: { security: 16, pleasure: -10 }, values: { safety: 0.8, pleasure: -0.6 }, goals: { wealth: 0.8, freedom: 0.3 },
    reasons: (c) => why([c.me.money < 0, 'Die Schulden müssen weg', 22], [c.me.money < 1500, 'Es gibt keine Rücklagen', 12], [c.me.traits.impulsivity > 65, 'Verzichten fällt schwer', -14]),
    run: (c) => {
      c.me.flags['life.frugal'] = c.w.week + 26;
      need(c.me, 'security', 10);
      return ok('Streicht alle unnötigen Ausgaben');
    },
  }),
  A({
    key: 'life.treat', category: 'leisure', minAge: 14, cooldown: 8,
    label: () => 'Sich etwas gönnen',
    available: (c) => c.me.money > 200 && c.me.occupation !== 'prisoner',
    needs: { pleasure: 18, autonomy: 4, esteem: 3 }, values: { pleasure: 0.8, safety: -0.3 },
    reasons: (c) => why([c.me.state.mood < 40, 'Braucht dringend einen Lichtblick', 12], [c.me.traits.impulsivity > 62, 'Kauft gern aus dem Bauch heraus', 9], [c.me.money < 1000, 'Eigentlich ist dafür kein Geld da', -10]),
    run: (c) => {
      c.me.money -= Math.round(clamp(c.me.money * 0.03, 20, 3000));
      feel(c.me, { mood: 5, stress: -3 });
      return ok(c.rng.pick(['Leistet sich etwas Schönes', 'Geht gut essen', 'Bestellt, was schon lange auf der Liste stand']));
    },
  }),
  A({
    key: 'life.vacation', category: 'leisure', minAge: 18, cooldown: 40,
    label: () => 'Verreisen',
    available: (c) => grown(c) && c.me.money > 2500,
    needs: { pleasure: 25, autonomy: 12, belonging: 5, security: -3 }, values: { pleasure: 0.7, freedom: 0.6 }, goals: { health: 0.3 },
    reasons: (c) => why([c.me.state.stress > 60, 'Muss dringend raus', 16], [c.me.traits.openness > 65, 'Will Neues sehen', 10]),
    run: (c) => {
      c.me.money -= Math.round(c.rng.range(900, 2200));
      feel(c.me, { stress: -18, mood: 9, energy: 14 });
      return ok('Macht Urlaub und atmet durch');
    },
  }),
  A({
    key: 'life.invest', category: 'work', minAge: 18, risk: 0.4, cooldown: 26,
    label: () => 'Geld anlegen',
    available: (c) => grown(c) && c.me.money > 5000,
    needs: { security: 6, competence: 5, esteem: 3 }, values: { achievement: 0.3, safety: -0.2, power: 0.2 }, goals: { wealth: 1 },
    odds: (c) => clamp(0.6 + dev(c.me.skills.business) * 0.2),
    reasons: (c) => why([c.me.skills.business > 55, 'Versteht etwas von Finanzen', 10], [c.me.values.safety > 65, 'Will nichts riskieren', -10]),
    run: (c) => {
      const sum = c.me.money * 0.2;
      const eco = c.w.economy.phase === 'boom' ? 0.07 : c.w.economy.phase === 'recession' ? -0.08 : 0.025;
      const gain = Math.round(sum * clamp(c.rng.normal(eco + dev(c.me.skills.business) * 0.03, 0.12), -0.5, 0.5));
      c.me.money += gain;
      gainSkill(c.me, 'business', 0.8);
      return gain >= 0 ? ok(`Legt Geld an und gewinnt ${gain.toLocaleString('de-DE')} €`) : fail(`Verliert mit der Anlage ${(-gain).toLocaleString('de-DE')} €`);
    },
  }),
  A({
    key: 'life.gamble', category: 'coping', minAge: 18, risk: 0.75, harm: 0.15, cooldown: 3,
    label: () => 'Beim Glücksspiel zocken',
    available: (c) => grown(c) && c.me.money > 100 && (c.me.traits.impulsivity > 55 || c.me.state.addiction > 25 || !!c.me.habits['life.gamble']),
    needs: { pleasure: 16, autonomy: 4 }, values: { pleasure: 0.5, safety: -0.9 }, goals: { wealth: 0.25 },
    reasons: (c) => why([c.me.traits.impulsivity > 68, 'Der Nervenkitzel lockt', 14], [c.me.state.addiction > 40, 'Kann nicht mehr aufhören', 22], [c.me.money < 0, 'Hofft, alles zurückzugewinnen', 8], [c.me.traits.conscientiousness > 60, 'Hält das für rausgeworfenes Geld', -20]),
    run: (c, r) => {
      const stake = Math.round(clamp(c.me.money * c.rng.range(0.05, 0.25), 20, 20000));
      addict(c, 2.5);
      if (c.rng.chance(0.28)) { const win = Math.round(stake * c.rng.range(1, 3)); c.me.money += win; feel(c.me, { mood: 8 }); return ok(`Gewinnt ${win.toLocaleString('de-DE')} €`); }
      c.me.money -= stake;
      feel(c.me, { mood: -6, stress: 5 });
      if (stake > 2000) note(c, 'gamble', 26, { kind: 'money', title: `${c.me.firstName} verzockt viel Geld`, text: `${stake.toLocaleString('de-DE')} € sind in einer Nacht weg.`, importance: 42, valence: -45 }, r);
      return fail(`Verspielt ${stake.toLocaleString('de-DE')} €`);
    },
  }),
  A({
    key: 'life.sport', category: 'health', minAge: 8, effort: 0.45, cooldown: 1,
    label: () => 'Sport treiben',
    available: (c) => c.me.occupation !== 'infant' && c.me.state.health > 25 && sev(c.me, 'injury') < 30,
    needs: { pleasure: 8, competence: 6, esteem: 4 }, values: { achievement: 0.3, pleasure: 0.2, safety: 0.2 }, goals: { health: 1 },
    reasons: (c) => why([c.me.state.stress > 60, 'Braucht Bewegung gegen den Stress', 10], [c.me.state.fitness > 65, 'Gehört einfach zum Leben', 8], [c.me.state.energy < 35, 'Ist zu müde', -14], [c.me.traits.conscientiousness < 35, 'Das Sofa ist näher', -8]),
    run: (c) => {
      c.me.state.fitness = clamp(c.me.state.fitness + 3 * (1 - c.me.state.fitness / 110));
      feel(c.me, { stress: -5, mood: 3, energy: -3 });
      if (c.rng.chance(0.006)) { addCondition(c, c.me, 'injury'); return part('Verletzt sich beim Training'); }
      return ok(c.rng.pick(['Geht laufen', 'Trainiert eine Runde', 'Schwingt sich aufs Rad', 'Spielt mit im Verein']));
    },
  }),
  A({
    key: 'life.healthy', category: 'health', minAge: 16, effort: 0.35, cooldown: 12,
    label: () => 'Gesünder leben',
    available: (c) => c.me.occupation !== 'prisoner' && (c.me.state.health < 75 || c.me.state.fitness < 45 || c.me.conditions.length > 0),
    needs: { security: 12, competence: 4, pleasure: -5 }, values: { safety: 0.7, pleasure: -0.3 }, goals: { health: 1, family: 0.2 },
    reasons: (c) => why([c.me.state.health < 55, 'Der Körper sendet Warnzeichen', 18], [c.me.childIds.length > 0, 'Will noch lange für die Kinder da sein', 6], [c.me.traits.impulsivity > 65, 'Gute Vorsätze halten selten', -9]),
    run: (c) => {
      feel(c.me, { health: 3, fitness: 2, energy: 3 });
      addict(c, -2);
      return ok('Achtet auf Essen und Schlaf');
    },
  }),
  A({
    key: 'life.doctor', category: 'health', minAge: 16, effort: 0.2, cooldown: 12,
    label: () => 'Zum Arzt gehen',
    available: (c) => (c.me.conditions.some((k) => k.key !== 'depression' && k.key !== 'burnout') || c.me.state.health < 45) && !until(c.w, c.me, 'life.treated'),
    needs: { security: 20 }, values: { safety: 0.8 }, goals: { health: 1 },
    reasons: (c) => why([c.me.state.health < 45, 'So kann es nicht weitergehen', 20], [c.me.conditions.some((k) => k.severity > 45), 'Die Beschwerden sind kaum auszuhalten', 18], [c.me.traits.neuroticism > 62, 'Macht sich große Sorgen', 8], [c.me.traits.courage < 35, 'Fürchtet die Diagnose', -10]),
    run: (c) => {
      c.me.flags['life.treated'] = c.w.week + (c.me.conditions.some((k) => k.chronic) ? 104 : 30);
      feel(c.me, { health: 2, stress: -2 });
      return ok('Lässt sich untersuchen und behandeln');
    },
  }),
  A({
    key: 'life.therapy', category: 'health', minAge: 14, effort: 0.45, cooldown: 30,
    label: () => 'Eine Therapie beginnen',
    available: (c) => !until(c.w, c.me, 'life.therapy') && (!!cond(c.me, 'depression') || !!cond(c.me, 'burnout') || c.me.state.mood < 30 || c.me.state.stress > 75),
    needs: { security: 14, meaning: 10, autonomy: 5 }, values: { safety: 0.5, tradition: -0.2 }, goals: { health: 1, reconcile: 0.2 },
    reasons: (c) => why([!!cond(c.me, 'depression') || !!cond(c.me, 'burnout'), 'Allein kommt da niemand mehr heraus', 22], [c.me.traits.openness > 60, 'Ist bereit, sich zu öffnen', 8], [c.me.values.tradition > 65, 'Über so etwas spricht man nicht', -14]),
    run: (c, r) => {
      c.me.flags['life.therapy'] = c.w.week + 40;
      feel(c.me, { stress: -5, mood: 3, loneliness: -4 });
      note(c, 'therapy', WEEKS, { kind: 'health', title: `${c.me.firstName} beginnt eine Therapie`, text: 'Einmal die Woche alles aussprechen dürfen: Das ist anfangs ungewohnt.', importance: 36, valence: 30 }, r);
      return ok('Beginnt eine Therapie');
    },
  }),
  A({
    key: 'life.rehab', category: 'health', minAge: 16, effort: 0.85, cooldown: WEEKS,
    label: () => 'Einen Entzug machen',
    available: (c) => c.me.state.addiction > 40 && c.me.occupation !== 'prisoner',
    needs: { autonomy: 15, security: 12, meaning: 10, pleasure: -18 }, values: { safety: 0.6, benevolence: 0.3 }, goals: { health: 1, family: 0.5, freedom: 0.4 },
    odds: (c) => clamp(0.4 + dev(c.me.traits.conscientiousness) * 0.25 + dev(c.me.traits.resilience) * 0.2, 0.1, 0.8),
    reasons: (c) => why([c.me.state.addiction > 65, 'Die Sucht bestimmt längst alles', 18], [c.me.childIds.length > 0, 'Will es für die Familie schaffen', 10], [c.me.traits.courage < 40, 'Hat Angst vor dem Entzug', -10]),
    run: (c, r) => {
      const good = c.rng.chance(clamp(0.45 + dev(c.me.traits.conscientiousness) * 0.25 + dev(c.me.traits.resilience) * 0.2, 0.1, 0.85));
      c.me.state.addiction = good ? c.me.state.addiction * 0.3 : c.me.state.addiction * 0.85;
      if (good) { c.me.flags['life.therapy'] = c.w.week + 30; delete c.me.habits['mind.drink']; delete c.me.habits['life.gamble']; }
      note(c, 'rehab', WEEKS, { kind: 'health', title: good ? `${c.me.firstName} schafft den Entzug` : `${c.me.firstName} wird rückfällig`, text: good ? 'Wochen in der Klinik, und zum ersten Mal seit Langem ein klarer Kopf.' : 'Der Vorsatz war ernst, doch der Druck war stärker.', importance: 52, valence: good ? 55 : -45 }, r);
      return good ? ok('Übersteht den Entzug') : fail('Bricht den Entzug ab');
    },
  }),
  A({
    key: 'life.volunteer', category: 'care', minAge: 14, effort: 0.4, cooldown: 6,
    label: () => 'Ehrenamtlich helfen',
    available: (c) => c.me.occupation !== 'prisoner' && (c.me.values.benevolence > 48 || c.me.traits.empathy > 55),
    needs: { meaning: 20, belonging: 10, esteem: 7 }, values: { benevolence: 1, fairness: 0.4, power: -0.2 }, goals: { friendship: 0.4, recognition: 0.4, justice: 0.3 },
    reasons: (c) => why([c.me.traits.empathy > 65, 'Kann nicht wegsehen, wenn jemand Hilfe braucht', 12], [c.me.state.loneliness > 55, 'Sucht Anschluss', 8], [c.me.traits.empathy < 38, 'Hat genug eigene Sorgen', -12]),
    run: (c) => {
      feel(c.me, { mood: 4, loneliness: -5 });
      need(c.me, 'meaning', 10);
      c.me.reputation = clamp(c.me.reputation + 0.8);
      gainSkill(c.me, 'social', 0.8);
      return ok(c.rng.pick(['Hilft bei der Tafel', 'Trainiert ehrenamtlich die Jugend', 'Besucht Menschen im Pflegeheim', 'Packt bei der Nachbarschaftshilfe an']));
    },
  }),
  A({
    key: 'life.create', category: 'leisure', minAge: 7, effort: 0.35, cooldown: 2,
    label: () => 'An etwas Eigenem schaffen',
    available: (c) => c.me.traits.openness > 45 || c.me.skills.creative > 40,
    needs: { meaning: 14, competence: 10, autonomy: 8 }, values: { freedom: 0.6, pleasure: 0.4, achievement: 0.2 }, goals: { creative: 1, recognition: 0.4 },
    odds: (c) => clamp(c.me.skills.creative / 100),
    reasons: (c) => why([c.me.traits.openness > 65, 'Im Kopf warten lauter Ideen', 11], [c.me.skills.creative > 60, 'Darin steckt echtes Talent', 8], [c.me.traits.openness < 35, 'Mit Kunst wenig am Hut', -16]),
    run: (c, r) => {
      gainSkill(c.me, 'creative', 1.4);
      need(c.me, 'meaning', 8);
      feel(c.me, { stress: -3, mood: 2 });
      if (c.me.skills.creative > 60 && c.rng.chance(0.012 * (1 + dev(c.me.traits.charisma)))) {
        c.me.reputation = clamp(c.me.reputation + c.rng.range(5, 15));
        note(c, 'work-of-art', WEEKS, { kind: 'life', title: `${c.me.firstName} feiert einen kreativen Erfolg`, text: 'Was im Stillen entstand, findet plötzlich Publikum.', importance: 55, valence: 70 }, r);
        return ok('Erntet Anerkennung für das eigene Werk');
      }
      return ok(c.rng.pick(['Schreibt an einer Geschichte', 'Übt am Instrument', 'Bastelt an einem Projekt', 'Zeichnet stundenlang']));
    },
  }),
  A({
    key: 'life.steal', category: 'crime', minAge: 14, harm: 0.6, risk: 0.7, cooldown: 12,
    label: () => 'Etwas stehlen',
    available: (c) => c.me.occupation !== 'prisoner' && c.me.traits.honesty < 55 && (c.me.money < 1500 || c.me.traits.impulsivity > 70 || c.me.occupation === 'criminal'),
    needs: { security: 10, pleasure: 10, autonomy: 5 }, values: { fairness: -0.8, tradition: -0.5, pleasure: 0.2 }, goals: { wealth: 0.4 },
    odds: (c) => clamp(0.55 + dev(c.me.skills.streetwise) * 0.3, 0.1, 0.9),
    reasons: (c) => why([c.me.money < 0, 'Weiß nicht, wie sonst die Rechnungen bezahlt werden sollen', 16], [c.me.traits.honesty < 30, 'Skrupel sind Nebensache', 12], [c.me.traits.impulsivity > 70, 'Der Reiz ist größer als die Vernunft', 10], [c.me.traits.honesty > 45, 'Das Gewissen meldet sich', -16]),
    run: (c, r) => crime(c, r, { loot: [30, 900], caught: 0.16, prison: 0.15, fine: 600, what: 'beim Diebstahl', ok: 'Lässt unbemerkt etwas mitgehen' }),
  }),
  A({
    key: 'life.fraud', category: 'crime', minAge: 18, harm: 0.75, risk: 0.8, cooldown: 26,
    label: () => 'Bei Geld und Abrechnungen betrügen',
    available: (c) => grown(c) && c.me.traits.honesty < 42 && (!!c.me.job || c.me.money < 0),
    needs: { security: 12, esteem: 6, autonomy: 4 }, values: { power: 0.4, fairness: -0.9 }, goals: { wealth: 0.9 },
    odds: (c) => clamp(0.4 + dev(c.me.traits.intelligence) * 0.35 + dev(c.me.skills.business) * 0.2, 0.1, 0.92),
    reasons: (c) => why([c.me.traits.honesty < 25, 'Wer nicht trickst, ist selber schuld', 14], [c.me.state.entitlement > 55, 'Regeln gelten für andere', 14], [c.me.money < -5000, 'Steht mit dem Rücken zur Wand', 14], [c.me.traits.conscientiousness > 60, 'Das Risiko wäre zu groß', -14]),
    run: (c, r) => crime(c, r, { loot: [500, 12000], caught: 0.12 - dev(c.me.traits.intelligence) * 0.07, prison: 0.4, fine: 4000, what: 'mit gefälschten Abrechnungen', ok: 'Zweigt Geld ab' }),
  }),
  A({
    key: 'life.moveHouse', category: 'escape', minAge: 18, effort: 0.6, risk: 0.3, cooldown: 2 * WEEKS,
    label: () => 'Umziehen und neu anfangen',
    available: (c) => grown(c) && c.me.money > 2000 && (c.me.state.mood < 45 || c.me.state.loneliness > 55 || c.me.state.stress > 60),
    needs: { autonomy: 20, pleasure: 8, belonging: -8, security: -6 }, values: { freedom: 0.8, safety: -0.4, tradition: -0.5 }, goals: { escape: 1, freedom: 0.6 },
    reasons: (c) => why([c.me.state.mood < 30, 'Alles hier erinnert an das Falsche', 12], [c.me.traits.openness > 62, 'Veränderung reizt', 9], [c.me.childIds.length > 0, 'Die Kinder sind hier zu Hause', -14]),
    run: (c, r) => {
      c.me.money -= Math.round(c.rng.range(1200, 3000));
      c.me.flags['life.ownHome'] = 1;
      feel(c.me, { stress: -8, mood: 7, loneliness: 6 });
      addEvent(c.w, { kind: 'life', title: `${c.me.firstName} zieht um`, text: 'Neue Wände, neue Wege, ein bisschen auch ein neues Ich.', who: [c.me.id], importance: 42, valence: 20, why: r });
      return ok('Zieht in eine neue Wohnung');
    },
  }),
  A({
    key: 'life.wishChild', category: 'romance', minAge: 22, cooldown: WEEKS,
    label: () => 'Ein Kind bekommen wollen',
    available: (c) => { const q = c.me.partnerId ? c.w.people[c.me.partnerId] : null; return grown(c) && yrs(c) < 45 && !!q?.alive && c.w.week - q.birthWeek >= 18 * WEEKS && !c.me.pregnancy && c.w.settings.newcomers && !until(c.w, c.me, 'life.wantsChild'); },
    needs: { meaning: 20, belonging: 15, security: -5, autonomy: -5 }, values: { tradition: 0.6, benevolence: 0.5, freedom: -0.3 }, goals: { family: 1, love: 0.3 },
    reasons: (c) => why([c.me.childIds.length === 0 && yrs(c) > 30, 'Die Zeit dafür wird knapper', 14], [c.me.values.tradition > 60, 'Eine Familie gehört zum Leben', 10], [c.me.childIds.length >= 2, 'Die Familie ist groß genug', -22], [c.me.money < 0, 'Erst müssen die Finanzen stimmen', -14]),
    run: (c) => {
      c.me.flags['life.wantsChild'] = c.w.week + WEEKS;
      delete c.me.flags['life.noChild'];
      return ok('Spricht den Wunsch nach einem Kind an');
    },
  }),
  A({
    key: 'life.askParentsMoney', category: 'care', minAge: 16, risk: 0.15, cooldown: 26,
    label: () => 'Die Eltern um Geld bitten',
    available: (c) => c.me.money < 300 && parentsOf(c.w, c.me).some((q) => q.money > 3000),
    needs: { security: 15, autonomy: -12, esteem: -8 }, values: { safety: 0.3, freedom: -0.4 },
    reasons: (c) => why([c.me.money < -2000, 'Anders ist das Loch nicht zu stopfen', 18], [c.me.traits.honesty > 65, 'Bittet ungern um etwas', -10]),
    run: (c) => {
      const q = parentsOf(c.w, c.me).find((x) => x.money > 3000)!;
      const x = c.w.relations[`${q.id}>${c.me.id}`];
      if (!c.rng.chance(clamp(0.55 + (x?.affection ?? 0) / 200))) { feel(c.me, { mood: -7, selfEsteem: -4 }); return fail(`${q.firstName} lehnt ab`); }
      const sum = Math.round(clamp(q.money * 0.08, 200, 5000));
      q.money -= sum; c.me.money += sum;
      return ok(`Bekommt ${sum.toLocaleString('de-DE')} € von ${q.firstName}`);
    },
  }),
];

interface Crime { loot: [number, number]; caught: number; prison: number; fine: number; what: string; ok: string }
function crime(c: Parameters<ActionDef['run']>[0], reasons: Parameters<ActionDef['run']>[1], k: Crime) {
  const p = c.me;
  gainSkill(p, 'streetwise', 1);
  if (!c.rng.chance(clamp(k.caught - dev(p.skills.streetwise) * 0.08, 0.04, 0.5))) {
    p.money += Math.round(c.rng.range(...k.loot));
    feel(p, { stress: 4 });
    return ok(k.ok);
  }
  const repeat = flag(p, 'life.record') === 1;
  p.flags['life.record'] = 1;
  p.reputation = clamp(p.reputation - 14);
  feel(p, { stress: 18, mood: -14, selfEsteem: -7 });
  if (yrs(c) >= 18 && !beyondLaw(p) && c.rng.chance(clamp(k.prison * (repeat ? 2 : 0.6), 0, 0.85))) {
    p.prisonUntil = c.w.week + c.rng.int(26, 130);
    const ev = addEvent(c.w, { kind: 'crime', title: `${p.firstName} muss ins Gefängnis`, text: `${p.firstName} wird ${k.what} erwischt und zu einer Haftstrafe verurteilt.`, who: [p.id], importance: 82, valence: -85, why: reasons });
    if (p.job) loseJob(c, p, 'prison', ev.id, true);
    p.occupation = 'prisoner';
    p.education.track = null;
    return fail('Wird erwischt und muss in Haft');
  }
  p.money -= k.fine;
  addEvent(c.w, { kind: 'crime', title: `${p.firstName} wird ${k.what} erwischt`, text: `Anzeige, Verfahren, eine Strafe von ${k.fine.toLocaleString('de-DE')} €. Das spricht sich herum.`, who: [p.id], importance: 56, valence: -60, why: reasons });
  return fail(`Wird ${k.what} erwischt`);
}
