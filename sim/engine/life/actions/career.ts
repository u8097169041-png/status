/** Gründen, Politik, Nebenjob – Wege nach oben. */
import type { ActionDef } from '../../actions';
import { addEvent, clamp, dev, WEEKS } from '../../core';
import type { Person } from '../../types';
import { jobByKey, jobDef } from '../jobs';
import { feel, flag, gainSkill, need, until } from '../util';
import { giveJob, loseJob } from '../work';
import { A, fail, grown, note, ok, why, working, yrs } from './helpers';

/** Wer eine eigene Streitmacht befehligt, kandidiert nicht für den Stadtrat. */
const COMMAND_MIGHT = 10_000;
const commands = (p: Person) => p.powers.reduce((a, x) => a + x.might * (x.reliability / 100), 0) > COMMAND_MIGHT;

export const CAREER_ACTIONS: ActionDef[] = [
  A({
    key: 'life.found', category: 'work', minAge: 20, effort: 0.8, risk: 0.85, cooldown: 5 * WEEKS,
    label: () => 'Sich selbstständig machen',
    available: (c) => grown(c) && c.w.week > 52 && (c.me.job?.level ?? 0) < 5 && c.w.week - (c.me.job?.sinceWeek ?? 0) > 104 && yrs(c) < 60 && c.me.money > 10000 && (c.me.skills.business > 40 || c.me.traits.ambition > 62) && !c.me.flags['life.held.founder'] && (c.me.occupation === 'employed' || c.me.occupation === 'unemployed') && !c.me.education.track,
    needs: { autonomy: 30, competence: 15, esteem: 12, security: -20 }, values: { freedom: 0.8, achievement: 0.6, safety: -0.9, power: 0.4 }, goals: { wealth: 0.8, career: 0.8, freedom: 0.7, gainPower: 0.4 },
    odds: (c) => clamp(0.35 + dev(c.me.skills.business) * 0.35 + dev(c.me.traits.conscientiousness) * 0.15, 0.1, 0.85),
    reasons: (c) => why([c.me.traits.ambition > 65, 'Will etwas Eigenes aufbauen', 14], [c.me.skills.business > 55, 'Traut sich das Geschäftliche zu', 10], [c.me.traits.neuroticism > 62, 'Die Unsicherheit schreckt ab', -14], [c.me.childIds.length > 0, 'Darf die Familie nicht gefährden', -8]),
    run: (c, r) => {
      const p = c.me;
      const old = jobDef(p);
      const invest = clamp(p.money * 0.4, 3000, 60000);
      p.money -= invest;
      if (p.job) loseJob(c, p, 'quit', undefined, true);
      const title = old && old.field === 'craft' ? 'master' : old && old.field === 'gastro' ? 'innkeeper' : 'founder';
      giveJob(c, p, jobByKey(title), { salary: Math.round(1600 + p.skills.business * 18), level: 3, orgId: null });
      p.occupation = 'selfEmployed';
      p.flags['life.biz'] = clamp(45 + dev(p.skills.business) * 25 + c.rng.normal(0, 12));
      addEvent(c.w, { kind: 'work', title: `${p.firstName} wagt die Selbstständigkeit`, text: `Mit ${Math.round(invest).toLocaleString('de-DE')} € Erspartem beginnt ${p.firstName} als ${p.job!.title}. Ob das gut geht, weiß niemand.`, who: [p.id], importance: 60, valence: 35, why: r });
      return ok('Gründet ein eigenes Geschäft');
    },
  }),
  A({
    key: 'life.politics', category: 'power', minAge: 18, effort: 0.6, risk: 0.35, cooldown: 30,
    label: () => 'Sich politisch engagieren',
    available: (c) => grown(c) && !commands(c.me) && (c.me.values.power > 62 || c.me.values.fairness > 68 || c.me.traits.ambition > 68 || c.me.job?.field === 'politics'),
    needs: { meaning: 18, esteem: 12, belonging: 10, autonomy: 5 }, values: { power: 0.7, fairness: 0.5, achievement: 0.3 }, goals: { gainPower: 1, justice: 0.7, recognition: 0.5, overthrow: 0.3 },
    reasons: (c) => why([c.me.values.power > 65, 'Will mitbestimmen, wo es langgeht', 12], [c.me.values.fairness > 65, 'Manches ist einfach ungerecht', 10], [c.me.traits.extraversion < 38, 'Reden vor Leuten liegt fern', -14], [c.me.traits.charisma > 65, 'Die Leute hören zu', 10]),
    run: (c, r) => {
      const p = c.me;
      gainSkill(p, 'leadership', 1.5); gainSkill(p, 'social', 0.8);
      p.flags['life.politics'] = flag(p, 'life.politics') + 1;
      need(p, 'meaning', 8);
      p.reputation = clamp(p.reputation + dev(p.traits.charisma) * 1.2 + 0.3);
      const held = jobDef(p);
      const step = held?.key === 'councillor' ? 'mayor' : held?.key === 'mayor' ? 'mp' : held?.key === 'mp' ? 'minister' : held?.key === 'minister' ? 'chancellor' : held?.field === 'politics' ? null : 'councillor';
      const needed = { councillor: 10, mayor: 50, mp: 90, minister: 130, chancellor: 180 }[step ?? 'councillor'];
      const base = { councillor: 0.06, mayor: 0.02, mp: 0.015, minister: 0.01, chancellor: 0.005 }[step ?? 'councillor'];
      const chance = base * (1 + dev(p.traits.charisma) * 1.5 + (p.reputation - 55) / 40);
      if (!step || p.flags['life.politics']! < needed || !c.rng.chance(clamp(chance, 0.001, 0.25))) return ok('Besucht Versammlungen und knüpft Kontakte');
      if (p.job) loseJob(c, p, 'quit', undefined, true);
      const job = giveJob(c, p, jobByKey(step));
      addEvent(c.w, { kind: 'power', title: `${p.firstName} wird ${job.title}`, text: `Nach Jahren an Infoständen und in Sitzungen gewinnt ${p.firstName} die Wahl.`, who: [p.id], importance: step === 'councillor' ? 52 : 80, valence: 65, why: r });
      return ok(`Wird zu ${job.title} gewählt`);
    },
  }),
  A({
    key: 'life.sideJob', category: 'work', minAge: 16, effort: 0.6, cooldown: 30,
    label: () => 'Einen Nebenjob annehmen',
    available: (c) => yrs(c) >= 16 && yrs(c) < 70 && c.me.occupation !== 'prisoner' && c.me.money < 3000 && !until(c.w, c.me, 'life.sidejob') && (!c.me.job || c.me.job.hours < 45),
    needs: { security: 16, autonomy: 6, pleasure: -8 }, values: { safety: 0.5, achievement: 0.3 }, goals: { wealth: 0.8, freedom: 0.3, escape: 0.4 },
    reasons: (c) => why([c.me.money < 0, 'Die Schulden drücken', 20], [c.me.income < c.me.expenses, 'Am Monatsende fehlt Geld', 16], [c.me.state.energy < 35, 'Hat dafür keine Kraft', -18]),
    run: (c) => {
      c.me.flags['life.sidejob'] = c.w.week + 40;
      if (!c.me.job) c.me.money += 1500;
      feel(c.me, { energy: -6, stress: 4 });
      gainSkill(c.me, 'practical', 1);
      return ok('Verdient sich etwas dazu');
    },
  }),
  A({
    key: 'life.retireEarly', category: 'leisure', minAge: 60, cooldown: WEEKS,
    label: () => 'Vorzeitig in Rente gehen',
    available: (c) => working(c) && yrs(c) >= 62,
    needs: { autonomy: 20, pleasure: 15, competence: -10 }, values: { freedom: 0.5, pleasure: 0.6, power: -0.5, achievement: -0.3 }, goals: { health: 0.5, family: 0.4 },
    reasons: (c) => why([c.me.state.health < 55, 'Der Körper will nicht mehr', 18], [c.me.job!.satisfaction > 65, 'Die Arbeit fehlt sonst', -18], [c.me.money > 100000, 'Finanziell reicht es', 12]),
    run: (c, r) => {
      loseJob(c, c.me, 'retire', undefined, false, r);
      return ok('Geht früher in Rente');
    },
  }),
  A({
    key: 'life.homemaker', category: 'care', minAge: 18, risk: 0.3, cooldown: 2 * WEEKS,
    label: () => 'Beruflich zurücktreten und sich um die Familie kümmern',
    available: (c) => grown(c) && c.me.occupation === 'employed' && !!c.me.partnerId && c.me.childIds.some((i) => { const k = c.w.people[i]; return !!k?.alive && c.w.week - k.birthWeek < 5 * WEEKS; }) && (c.w.people[c.me.partnerId!]?.income ?? 0) > 2400,
    needs: { belonging: 20, meaning: 12, competence: -8, security: -10 }, values: { benevolence: 0.6, tradition: 0.7, achievement: -0.4 }, goals: { family: 1 },
    reasons: (c) => why([c.me.values.tradition > 60, 'Kinder gehören für sie oder ihn an erste Stelle', 12], [c.me.state.stress > 60, 'Beides zugleich ist zu viel', 10], [c.me.values.achievement > 60, 'Will den Beruf nicht aufgeben', -18]),
    run: (c, r) => {
      loseJob(c, c.me, 'quit', undefined, true);
      c.me.occupation = 'homemaker';
      delete c.me.flags['life.jobless'];
      note(c, 'home', WEEKS, { kind: 'family', title: `${c.me.firstName} bleibt zu Hause`, text: 'Die Familie geht vor, zumindest für eine Weile.', importance: 40, valence: 15 }, r);
      return ok('Kümmert sich vorerst um die Familie');
    },
  }),
  A({
    key: 'life.networking', category: 'work', minAge: 18, effort: 0.35, cooldown: 6,
    label: () => 'Berufliche Kontakte pflegen',
    available: (c) => grown(c) && working(c),
    needs: { esteem: 6, belonging: 6, security: 5 }, values: { power: 0.5, achievement: 0.4 }, goals: { career: 0.7, gainPower: 0.6 },
    odds: (c) => clamp(0.5 + dev(c.me.traits.extraversion) * 0.25),
    reasons: (c) => why([c.me.traits.extraversion > 62, 'Kommt leicht ins Gespräch', 9], [c.me.traits.extraversion < 38, 'Smalltalk kostet Überwindung', -12]),
    run: (c) => {
      gainSkill(c.me, 'social', 0.8);
      if (!c.rng.chance(clamp(0.5 + dev(c.me.traits.charisma) * 0.3))) return fail('Steht am Rand und geht früh');
      c.me.job!.satisfaction = clamp(c.me.job!.satisfaction + 2);
      c.me.reputation = clamp(c.me.reputation + 0.5);
      feel(c.me, { loneliness: -3 });
      return ok('Knüpft nützliche Kontakte');
    },
  }),
];
