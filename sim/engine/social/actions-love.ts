/** Romantische Handlungen. Alle Grenzen laufen über canRomance. */
import type { ActionDef } from '../actions';
import { age, clamp, isOld } from '../core';
import { event, M, memo, mood, move, N, social, t, type PairCtx } from './actkit';
import { marry, marryReady, mayDivorce, satisfaction, separate, startAffair, startCouple } from './romance';
import { bothAdult, canRomance, drawnTo, isCouple, sharedKids } from './rules';
import { echo, say, span } from './text';

const may = (c: PairCtx) => canRomance(c.w, c.me, c.other, { established: isCouple(c.rel) });
const interested = (c: PairCtx) => (c.rel.attraction > 45 || c.rel.kind === 'crush') && drawnTo(c.me, c.other) && may(c);
const chance = (c: PairCtx) => 0.05 + Math.max(0, c.back.attraction - 30) * 0.011 + c.back.affection / 300 + t(c.me, 'charisma') * 0.15 - (c.other.partnerId ? 0.35 : 0);
const single = (c: PairCtx) => !c.me.partnerId;

function reject(c: PairCtx, what: string) {
  move(c, { attraction: -14, affection: -4 }, { affection: -2 });
  mood(c.me, -10, { selfEsteem: -7, stress: 5 });
  memo(c, c.me, c.other, 'rejection', `${N(c)} hat ${M(c)} einen Korb gegeben.`, -55, 50);
  return `${N(c)} weist ${M(c)} ${what} ab`;
}

export const LOVE: ActionDef[] = [
  social({
    key: 'social.flirt', category: 'romance', minAge: 14, cooldown: 3, effort: 0.15, risk: 0.2, needs: { esteem: 10, pleasure: 10, belonging: 6 }, goals: { love: 0.6 },
    label: (n) => `Mit ${n} flirten`, when: (c) => !isCouple(c.rel) && interested(c), odds: chance,
    reasons: (c) => [[(c.rel.attraction - 45) / 3, 'Fühlt sich angezogen'], [t(c.me, 'extraversion') * 12, 'Geht offen auf andere zu'], [c.me.partnerId ? -c.me.traits.honesty / 4 : 4, c.me.partnerId ? 'Ist eigentlich vergeben' : 'Ist offen für Neues']],
    run: (c, why, ok) => {
      if (ok === 'failure') { move(c, { attraction: -4 }, { affection: -2 }); mood(c.me, -3, { selfEsteem: -2 }); return `${N(c)} geht auf den Flirt nicht ein`; }
      move(c, { affection: 3, attraction: 3 }, { affection: 3, attraction: drawnTo(c.other, c.me) ? 7 : 0, familiarity: 3 });
      mood(c.me, 4, { selfEsteem: 2 });
      const mate = c.me.partnerId ? c.w.people[c.me.partnerId] : undefined;
      if (mate?.alive && c.back.attraction > 55 && ok === 'success' && bothAdult(c.w, c.me, c.other) && satisfaction(c.w, c.me, mate) < 45 && c.rng.chance(0.15)) { startAffair(c, c.me, c.other); }
      return `Flirtet mit ${N(c)}`;
    },
  }),
  social({
    key: 'social.confess', category: 'romance', minAge: 14, cooldown: 30, effort: 0.4, risk: 0.65, needs: { belonging: 25, esteem: 12 }, goals: { love: 1 },
    label: (n) => `${n} die Gefühle gestehen`, when: (c) => single(c) && !isCouple(c.rel) && interested(c) && c.rel.affection > 25 && (c.rel.kind === 'crush' || c.rel.attraction > 60),
    odds: (c) => chance(c),
    reasons: (c) => [[t(c.me, 'courage') * 18, 'Fasst sich ein Herz'], [(c.rel.attraction - 55) / 3, 'Kann die Gefühle nicht mehr verbergen'], [(c.back.attraction - 40) / 4, 'Glaubt, Zeichen zu sehen'], [-t(c.me, 'neuroticism') * 12, 'Fürchtet die Zurückweisung']],
    run: (c, why, ok) => {
      if (ok === 'success' && !c.other.partnerId && startCouple(c, c.me, c.other, why)) return `Gesteht ${N(c)} die Liebe – mit Erfolg`;
      if (ok === 'partial') { move(c, {}, { affection: 5, attraction: 8 }); mood(c.me, 1); return `${N(c)} erbittet Bedenkzeit`; }
      const out = reject(c, 'freundlich');
      event(c, 'love', `${N(c)} weist ${M(c)} ab`, `${M(c)} gesteht ${N(c)} die eigenen Gefühle, doch ${say(c, 'sie werden nicht erwidert', `${N(c)} empfindet nicht dasselbe`)}.`, 35, -45, why);
      return out;
    },
  }),
  social({
    key: 'social.askDate', category: 'romance', minAge: 14, cooldown: 16, effort: 0.3, risk: 0.4, needs: { belonging: 18, pleasure: 10 }, goals: { love: 0.8 },
    label: (n) => `${n} um ein Date bitten`, when: (c) => single(c) && !isCouple(c.rel) && interested(c),
    odds: (c) => chance(c) + 0.15,
    reasons: (c) => [[(c.rel.attraction - 45) / 3, 'Würde die Person gern näher kennenlernen'], [t(c.me, 'courage') * 12, 'Traut sich zu fragen'], [c.me.state.loneliness / 6 - 6, 'Will nicht mehr allein sein']],
    run: (c, why, ok) => {
      if (ok === 'failure') return reject(c, 'beim Date-Wunsch');
      const good = ok === 'success';
      move(c, { affection: good ? 8 : 2, familiarity: 8, attraction: good ? 6 : -3 }, { affection: good ? 8 : 1, familiarity: 8, attraction: good && drawnTo(c.other, c.me) ? 12 : 0 });
      mood(c.me, good ? 7 : 0);
      if (good && !c.other.partnerId && c.back.attraction > 50 && c.back.affection > 30 && c.rel.affection > 30 && c.rng.chance(0.4)) startCouple(c, c.me, c.other, why);
      else if (good) event(c, 'love', `${M(c)} und ${N(c)} haben ein Date`, `${M(c)} trifft sich mit ${N(c)}, und der Abend vergeht viel zu schnell.`, 27, 45, why);
      return good ? `Hat ein schönes Date mit ${N(c)}` : `Das Date mit ${N(c)} bleibt verhalten`;
    },
  }),
  social({
    key: 'social.propose', category: 'romance', minAge: 18, cooldown: 60, effort: 0.4, risk: 0.5, values: { tradition: 0.8, safety: 0.3 }, needs: { belonging: 25, security: 18, meaning: 12 }, goals: { love: 0.8, family: 0.9 },
    label: (n) => `${n} einen Heiratsantrag machen`, when: (c) => c.rel.kind === 'partner' && marryReady(c.w, c.me, c.other) > 0.3 && c.w.week - (c.me.flags['social.pairWeek'] ?? c.w.week) > (isOld(c.w) ? 26 : 104) && c.rel.affection > 55,
    odds: (c) => clamp(satisfaction(c.w, c.other, c.me) / 100 + 0.15 + (c.other.values.tradition - 50) / 200, 0, 1),
    reasons: (c) => [[(c.rel.affection - 60) / 3, 'Will ein Leben lang zusammenbleiben'], [(c.me.values.tradition - 50) / 3, 'Die Ehe bedeutet viel'], [age(c.w, c.me) > 30 ? 6 : 0, 'Fühlt sich bereit']],
    run: (c, why, ok) => {
      if (ok === 'success' && marry(c, c.me, c.other, why)) return `Macht ${N(c)} einen Antrag – Ja!`;
      move(c, { affection: -6, trust: -4 }, { affection: -2 }); mood(c.me, ok === 'partial' ? -4 : -12, { selfEsteem: -5 });
      event(c, 'love', `${N(c)} sagt noch nicht Ja`, `${M(c)} macht ${N(c)} einen Antrag, doch ${N(c)} ${ok === 'partial' ? 'bittet um Zeit' : 'lehnt ab'}.`, 48, -40, why);
      return `${N(c)} nimmt den Antrag nicht an`;
    },
  }),
  social({
    key: 'social.couplework', category: 'care', minAge: 14, cooldown: 6, effort: 0.4, harm: -0.2, values: { benevolence: 0.4, tradition: 0.3 }, needs: { belonging: 18, security: 10 }, goals: { love: 0.5, family: 0.5 },
    label: (n) => `Sich Zeit für die Beziehung mit ${n} nehmen`, when: (c) => isCouple(c.rel) && (c.rel.affection < 72 || c.rel.grievance > 10),
    odds: (c) => 0.55 + t(c.me, 'empathy') * 0.2 + t(c.other, 'agreeableness') * 0.2,
    reasons: (c) => [[(70 - c.rel.affection) / 4, 'Spürt die Distanz'], [t(c.me, 'conscientiousness') * 10, 'Beziehung ist Arbeit'], [sharedKids(c.w, c.me, c.other).length * 5, 'Will die Familie zusammenhalten']],
    run: (c, _w, ok) => {
      if (ok === 'failure') { move(c, { affection: -2 }, { grievance: 4 }); return `Das Gespräch mit ${N(c)} endet im Streit`; }
      const k = ok === 'success' ? 1 : 0.5;
      move(c, { affection: 6 * k, grievance: -10 * k, trust: 4 * k }, { affection: 6 * k, grievance: -10 * k, trust: 4 * k });
      mood(c.me, 3, { stress: -3 }); mood(c.other, 3, { stress: -3 });
      return `Pflegt die Beziehung zu ${N(c)}`;
    },
  }),
  social({
    key: 'social.breakup', category: 'romance', minAge: 14, cooldown: 40, effort: 0.5, risk: 0.45, harm: 0.3, values: { freedom: 0.6, tradition: -0.6 }, needs: { autonomy: 22 }, goals: { freedom: 0.6, escape: 0.6 },
    label: (n) => `Sich von ${n} trennen`, when: (c) => mayDivorce(c.w, c.me, c.other) && isCouple(c.rel) && !c.rel.locked && (satisfaction(c.w, c.me, c.other) < 42 || c.rel.fear > 40), sure: true,
    reasons: (c) => [[(40 - satisfaction(c.w, c.me, c.other)) / 2, 'Ist in der Beziehung unglücklich'], [c.rel.fear / 4, 'Fühlt sich nicht sicher'], [-sharedKids(c.w, c.me, c.other).length * 8, 'Denkt an die Kinder'], [-(c.me.values.tradition - 50) / 4, 'Will nicht an etwas Totem festhalten']],
    run: (c, why) => { separate(c, c.me, c.other, why); return `Trennt sich von ${N(c)}`; },
  }),
  social({
    key: 'social.cheat', category: 'romance', minAge: 18, cooldown: 40, effort: 0.3, risk: 0.6, harm: 0.7, values: { pleasure: 0.6, fairness: -0.6, tradition: -0.6 }, needs: { pleasure: 22, esteem: 12 },
    label: (n) => `Mit ${n} fremdgehen`, when: (c) => !!c.me.partnerId && c.me.partnerId !== c.other.id && c.me.flags['social.affairWith'] === undefined && bothAdult(c.w, c.me, c.other) && interested(c) && c.back.attraction > 45,
    odds: chance,
    reasons: (c) => [[-t(c.me, 'honesty') * 20, 'Nimmt es mit der Treue nicht genau'], [t(c.me, 'impulsivity') * 14, 'Gibt der Versuchung nach'], [(c.rel.attraction - 55) / 3, 'Die Anziehung ist stark']],
    run: (c, why, ok) => {
      if (ok === 'failure') return reject(c, 'wegen der bestehenden Beziehung');
      startAffair(c, c.me, c.other);
      return `Beginnt eine Affäre mit ${N(c)}`;
    },
  }),
  social({
    key: 'social.exTalk', category: 'romance', minAge: 14, cooldown: 30, effort: 0.35, risk: 0.5, needs: { belonging: 20 }, goals: { love: 0.5, reconcile: 0.8 },
    label: (n) => `Es noch einmal mit ${n} versuchen`, when: (c) => c.rel.kind === 'ex' && single(c) && !c.other.partnerId && c.rel.affection > 25 && may(c) && c.w.week - c.rel.sinceWeek > 16,
    odds: (c) => 0.05 + c.back.affection / 150 - c.back.grievance / 200,
    reasons: (c) => [[c.rel.affection / 6, 'Hängt noch an der Vergangenheit'], [c.me.state.loneliness / 5 - 8, 'Fühlt sich allein']],
    run: (c, why, ok) => {
      if (ok === 'success') {
        const gap = c.w.week - c.rel.sinceWeek;
        if (startCouple(c, c.me, c.other, why)) { event(c, 'love', `${M(c)} und ${N(c)} sind wieder zusammen`, `Nach ${span(gap)} Trennung wagen ${M(c)} und ${N(c)} einen Neuanfang.${echo(c.w, c.me, c.other, -1)}`, 55, 60, why); return `Kommt wieder mit ${N(c)} zusammen`; }
      }
      return reject(c, 'beim Neuanfang');
    },
  }),
];
