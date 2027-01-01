/** Bewältigung und Selbstreflexion: ablenken, grübeln, trinken, schreiben, um Hilfe bitten, Hobby, Ruhe, Klartext reden. */
import type { ActionDef } from '../actions';
import { addEvent, bump, clamp, dev, ensureRel, isKin, isOld, remember, shift } from '../core';
import { done, name, once, rs } from './kit';
import { say } from './text';
import { viewOf } from './view';

export const COPING_ACTIONS: ActionDef[] = [
  {
    key: 'mind.distract', category: 'leisure', target: 'none', minAge: 6, effort: 0.05,
    label: () => 'sich ablenken', needs: { pleasure: 16, competence: -2 }, values: { pleasure: 0.6 },
    available: () => true,
    reasons: (c) => rs(['Will den Kopf frei bekommen', (c.me.state.stress - 45) * 0.16], ['Folgt gern dem nächsten Reiz', (c.me.traits.impulsivity - 50) * 0.1]),
    run: (c) => { shift(c.me, 'stress', -3); shift(c.me, 'mood', 2); return done(c, say(c, isOld(c.w) ? ['Sitzt bei Würfeln und Bier', 'Lauscht den Geschichten am Feuer', 'Streift ziellos durch die Gassen'] : c.w.week - c.me.birthWeek < 624 ? ['Vertieft sich ins Spielen', 'Tobt draußen herum', 'Sieht Trickfilme'] : ['Lässt sich mit Serien berieseln', 'Scrollt stundenlang am Handy', 'Spielt, um abzuschalten', 'Streift ziellos durch die Stadt'])); },
  },
  {
    key: 'mind.ruminate', category: 'coping', target: 'none', minAge: 9, effort: 0.05,
    label: () => 'über das Geschehene grübeln', needs: { pleasure: -8 }, values: { safety: 0.2 },
    available: (c) => (c.me.flags['mind.rumination'] ?? 0) > 12,
    reasons: (c) => rs(['Kommt von einem Gedanken nicht los', (c.me.flags['mind.rumination'] ?? 0) * 0.35], ['Neigt zum Sorgen', (c.me.traits.neuroticism - 55) * 0.25]),
    run: (c) => {
      shift(c.me, 'mood', -3); shift(c.me, 'stress', 2); shift(c.me, 'energy', -2);
      return done(c, say(c, ['Wälzt nachts dieselben Gedanken', 'Spielt eine alte Szene wieder und wieder durch', 'Hängt trüben Gedanken nach']), 'partial');
    },
  },
  {
    key: 'mind.drink', category: 'coping', target: 'none', minAge: 15, effort: 0.05, risk: 0.25, harm: 0.05,
    label: () => 'zur Flasche greifen', needs: { pleasure: 20, belonging: 4, competence: -4 }, values: { pleasure: 0.7, safety: -0.6, tradition: -0.2 },
    available: (c) => c.me.prisonUntil === null,
    reasons: (c) => rs(['Will den Druck betäuben', (c.me.state.stress - 55) * 0.25], ['Das Verlangen ist stark', c.me.state.addiction * 0.35], ['Fühlt sich schlecht', (45 - c.me.state.mood) * 0.15], ['Weiß, dass es schadet', -6 - (c.me.traits.conscientiousness - 45) * 0.2 - (viewOf(c.w, c.me).age < 18 ? 8 : 0)]),
    run: (c, why) => {
      const before = c.me.state.addiction;
      shift(c.me, 'stress', -7); shift(c.me, 'mood', 4);
      shift(c.me, 'addiction', 1.2 + Math.max(0, c.me.traits.impulsivity - 50) * 0.02 + Math.max(0, c.me.traits.neuroticism - 50) * 0.01);
      shift(c.me, 'health', -0.4); shift(c.me, 'fitness', -0.4); shift(c.me, 'energy', -3);
      c.me.money -= 30;
      c.me.flags['mind.lastDrink'] = c.w.week;
      if (before < 45 && c.me.state.addiction >= 45 && once(c, 'addicted', 150)) addEvent(c.w, { kind: 'health', title: `${c.me.firstName} verliert die Kontrolle über das Trinken`, text: `Aus dem Feierabendglas ist etwas geworden, ohne das ${c.me.firstName} kaum noch durch die Woche kommt.`, who: [c.me.id], importance: 55, valence: -60, why });
      return done(c, say(c, ['Trinkt mehr, als guttut', 'Betäubt den Abend mit Alkohol', 'Lässt den Tag bei ein paar Gläsern verschwimmen']));
    },
  },
  {
    key: 'mind.reflect', category: 'coping', target: 'none', minAge: 12, cooldown: 2, effort: 0.25,
    label: () => 'in Ruhe nachdenken und schreiben', needs: { meaning: 10, competence: 4, autonomy: 3 }, values: { fairness: 0.2, freedom: 0.2, pleasure: -0.2 }, goals: { health: 0.2, creative: 0.3, reconcile: 0.2 },
    available: () => true,
    reasons: (c) => rs(['Denkt gern über sich nach', (c.me.traits.openness - 55) * 0.18 + dev(c.me.traits.intelligence) * 4], ['Muss etwas verarbeiten', (c.me.flags['mind.rumination'] ?? 0) * 0.18]),
    run: (c) => {
      c.me.flags['mind.rumination'] = (c.me.flags['mind.rumination'] ?? 0) * 0.7;
      shift(c.me, 'stress', -3); shift(c.me, 'resentment', -1);
      c.me.state.entitlement *= 1 - 0.015 * viewOf(c.w, c.me).conscience;
      for (const m of c.me.memories) if (m.valence < 0) m.intensity *= 0.985;
      return done(c, say(c, [isOld(c.w) ? 'Bespricht im Gebet, was drückt' : 'Schreibt ins Tagebuch', 'Ordnet auf einem langen Spaziergang die Gedanken', 'Hält inne und prüft das eigene Verhalten']));
    },
  },
  {
    key: 'mind.seekHelp', category: 'care', target: 'person', minAge: 6, cooldown: 5, effort: 0.35, risk: 0.1,
    label: name('{o} das Herz ausschütten'), needs: { belonging: 18, security: 9, pleasure: 3 }, values: { benevolence: 0.4, tradition: 0.2 }, goals: { health: 0.5, friendship: 0.4 },
    available: (c) => c.rel!.affection > 18 && c.rel!.trust > 40 && c.rel!.fear < 30 && (c.me.state.stress > 45 || c.me.state.mood < 48 || c.me.state.loneliness > 45),
    reasons: (c) => rs(['Braucht jemanden zum Reden', (c.me.state.stress - 50) * 0.2 + (c.me.state.loneliness - 45) * 0.16], ['Vertraut {o}'.replace('{o}', c.other!.firstName), (c.rel!.trust - 50) * 0.2], ['Will niemandem zur Last fallen', -(50 - c.me.traits.extraversion) * 0.15]),
    odds: (c) => clamp(0.35 + c.rel!.trust / 200 + c.other!.traits.empathy / 250, 0.2, 0.95),
    run: (c) => {
      const o = c.other!;
      const back = ensureRel(c.w, o.id, c.me.id);
      if (c.rng.chance(0.25 + back.affection / 250 + o.traits.empathy / 160)) {
        shift(c.me, 'stress', -8); shift(c.me, 'mood', 5); shift(c.me, 'loneliness', -8);
        bump(c.rel!, { trust: 4, affection: 4, familiarity: 3, debt: 5 }); bump(back, { trust: 3, affection: 2, familiarity: 4 });
        c.rel!.lastContact = back.lastContact = c.w.week;
        c.me.flags['mind.helpless'] = (c.me.flags['mind.helpless'] ?? 0) * 0.93;
        return done(c, say(c, c.w.week - c.me.birthWeek < 624 ? ['Sucht bei {o} Trost', 'Klettert zu {o} auf den Schoß und erzählt'] : ['Schüttet {o} das Herz aus', 'Holt sich bei {o} Rat und Trost']));
      }
      bump(c.rel!, { trust: -5, affection: -3 }); shift(c.me, 'mood', -4);
      return done(c, 'Sucht bei {o} Trost und fühlt sich abgewiesen', 'failure');
    },
  },
  {
    key: 'mind.hobby', category: 'leisure', target: 'none', minAge: 6, effort: 0.35,
    label: () => 'einem Hobby nachgehen', needs: { pleasure: 13, competence: 11, meaning: 7 }, values: { pleasure: 0.4, achievement: 0.3, freedom: 0.3 }, goals: { creative: 1, health: 0.3, recognition: 0.2 },
    available: (c) => c.me.prisonUntil === null,
    reasons: (c) => rs(['Hat Freude daran, Neues auszuprobieren', (c.me.traits.openness - 55) * 0.18], ['Kann dabei etwas gut', (c.me.skills.creative - 55) * 0.12]),
    run: (c) => {
      const creative = c.me.traits.openness + c.me.skills.creative > 95;
      const k = creative ? 'creative' : 'practical';
      c.me.skills[k] = clamp(c.me.skills[k] + 0.4);
      shift(c.me, 'stress', -4); shift(c.me, 'mood', 3);
      return done(c, say(c, creative ? ['Malt und verliert dabei die Zeit', 'Übt am Instrument', 'Schreibt an einem eigenen Text'] : ['Werkelt an etwas herum', 'Kocht etwas Neues', 'Kümmert sich um Pflanzen', 'Trifft sich zum Spielen']));
    },
  },
  {
    key: 'mind.rest', category: 'health', target: 'none', minAge: 6, effort: 0,
    label: () => 'sich ausruhen', needs: { pleasure: 8, security: 3 }, values: { safety: 0.3, pleasure: 0.2, achievement: -0.3 }, goals: { health: 0.5 },
    available: () => true,
    reasons: (c) => rs(['Ist erschöpft', (52 - c.me.state.energy) * 0.4], ['Der Körper braucht Schonung', (60 - c.me.state.health) * 0.2]),
    run: (c) => { shift(c.me, 'energy', 12); shift(c.me, 'stress', -4); shift(c.me, 'health', 0.3); return done(c, say(c, ['Gönnt sich ein ruhiges Wochenende', 'Schläft endlich aus', 'Zieht sich für eine Weile zurück'])); },
  },
  {
    key: 'mind.truth', category: 'care', target: 'person', minAge: 10, cooldown: 20, effort: 0.4, risk: 0.35, harm: -0.2,
    label: name('{o} offen die Meinung sagen'), needs: { meaning: 10, autonomy: 5 }, values: { fairness: 0.6, benevolence: 0.5, safety: -0.3 }, goals: { reconcile: 0.3 },
    available: (c) => c.rel!.affection > 15 && c.rel!.fear < 40 && c.other!.state.entitlement > 38,
    reasons: (c) => rs(['Macht sich Sorgen, wie {o} sich verändert'.replace('{o}', c.other!.firstName), (c.other!.state.entitlement - 40) * 0.3], ['Sagt, was Sache ist', (c.me.traits.honesty - 55) * 0.3 + (c.me.traits.courage - 55) * 0.15]),
    odds: (c) => clamp(0.3 + ensureRel(c.w, c.other!.id, c.me.id).trust / 200, 0.1, 0.85),
    run: (c, why) => {
      const o = c.other!;
      const back = ensureRel(c.w, o.id, c.me.id);
      if (c.rng.chance(0.15 + back.trust / 200 + o.traits.agreeableness / 400 + o.traits.honesty / 300)) {
        o.state.entitlement = clamp(o.state.entitlement - 7);
        bump(back, { respect: 5, trust: 3 });
        if (once(c, 'truth', 80)) { remember(c.w, o, { text: `${c.me.firstName} sagt ${o.firstName} unbequeme Wahrheiten.`, valence: -10, intensity: 45, about: [c.me.id], tag: 'help' }); addEvent(c.w, { kind: 'friendship', title: `${c.me.firstName} redet ${o.firstName} ins Gewissen`, text: `${o.firstName} hört es nicht gern, denkt aber darüber nach.`, who: [c.me.id, o.id], importance: 26, valence: 15, why }); }
        return done(c, 'Redet {o} ins Gewissen');
      }
      bump(back, { affection: -8, grievance: 10, trust: -4 });
      return done(c, 'Sagt {o} die Meinung und erntet Ärger', isKin(c.rel!) ? 'partial' : 'failure');
    },
  },
];
