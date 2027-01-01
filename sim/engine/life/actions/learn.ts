/** Lernen, Ausbildung und Beruf. */
import type { ActionDef } from '../../actions';
import { clamp, dev, WEEKS } from '../../core';
import { eligible, jobDef } from '../jobs';
import { afterSchool } from '../school';
import { startApprenticeship, startUniversity } from '../training';
import { eduRank, feel, flag, gainSkill, need, parentsOf, raiseEdu, until } from '../util';
import { apply, hireOdds, loseJob, pickJob } from '../work';
import { A, fail, grown, learning, note, ok, part, schooling, why, working, yrs } from './helpers';

export const LEARN_ACTIONS: ActionDef[] = [
  A({
    key: 'life.study', category: 'learn', minAge: 8, effort: 0.55, cooldown: 1,
    label: () => 'Für die Schule oder Prüfung lernen',
    available: (c) => learning(c) && yrs(c) >= 8,
    needs: { competence: 10, esteem: 4, pleasure: -6 }, values: { achievement: 0.8, safety: 0.3, pleasure: -0.4 }, goals: { education: 1, career: 0.4, recognition: 0.3 },
    reasons: (c) => why([c.me.education.grade > 3.5, 'Die Noten machen Sorgen', 14], [c.me.traits.conscientiousness > 62, 'Pflichten schiebt man nicht auf', 10], [c.me.traits.conscientiousness < 38, 'Hat wenig Lust auf Bücher', -12], [flag(c.me, 'life.motivation') < 35, 'Alles Lernen wirkt sinnlos', -12], [c.me.traits.ambition > 65, 'Will es zu etwas bringen', 9]),
    run: (c) => {
      c.me.flags['life.study'] = clamp(flag(c.me, 'life.study') + 14);
      gainSkill(c.me, 'academic', 0.5);
      feel(c.me, { energy: -4, stress: 1 });
      need(c.me, 'competence', 5);
      return ok('Setzt sich hin und lernt');
    },
  }),
  A({
    key: 'life.truant', category: 'escape', minAge: 11, risk: 0.35, harm: 0.15, cooldown: 2,
    label: () => 'Die Schule schwänzen',
    available: (c) => schooling(c) && yrs(c) >= 11,
    needs: { pleasure: 14, autonomy: 12, competence: -4 }, values: { freedom: 0.6, pleasure: 0.6, achievement: -0.7, tradition: -0.5 },
    reasons: (c) => why([flag(c.me, 'life.bullied') > 10, 'Angst vor der Klasse', 28], [c.me.education.grade > 4.2, 'In der Schule wartet nur der nächste Misserfolg', 12], [c.me.traits.impulsivity > 65, 'Folgt der Laune', 10], [c.me.traits.conscientiousness > 55, 'Das macht man nicht', -20]),
    run: (c, r) => {
      c.me.flags['life.truant'] = clamp(flag(c.me, 'life.truant') + 16);
      feel(c.me, { stress: -4, mood: 3 });
      if (c.rng.chance(0.25)) {
        feel(c.me, { stress: 8 });
        for (const q of parentsOf(c.w, c.me)) { const x = c.w.relations[`${c.me.id}>${q.id}`]; if (x) x.grievance = clamp(x.grievance + 3); }
        note(c, 'truant', 26, { kind: 'school', title: `${c.me.firstName} beim Schwänzen erwischt`, text: 'Ein Anruf der Schule, ein langes Gespräch am Küchentisch.', importance: 30, valence: -30 }, r);
        return fail('Schwänzt und wird erwischt');
      }
      return ok('Bleibt dem Unterricht fern');
    },
  }),
  A({
    key: 'life.tutoring', category: 'learn', minAge: 10, effort: 0.35, cooldown: 30,
    label: () => 'Nachhilfe nehmen',
    available: (c) => learning(c) && c.me.education.grade > 3.2 && !until(c.w, c.me, 'life.tutoring') && (c.me.money > 600 || parentsOf(c.w, c.me).some((q) => q.money > 2000)),
    needs: { competence: 10, security: 6 }, values: { achievement: 0.6, safety: 0.4 }, goals: { education: 0.9 },
    reasons: (c) => why([c.me.education.grade > 4, 'Das Schuljahr steht auf der Kippe', 20], [c.me.traits.intelligence > 55, 'Weiß, dass Hilfe viel bringen kann', 5]),
    run: (c) => {
      const payer = parentsOf(c.w, c.me).find((q) => q.money > 2000) ?? c.me;
      payer.money -= 700;
      c.me.flags['life.tutoring'] = c.w.week + 26;
      return ok('Beginnt mit der Nachhilfe');
    },
  }),
  A({
    key: 'life.continueEducation', category: 'learn', minAge: 20, effort: 0.6, cooldown: WEEKS,
    label: () => 'Sich weiterbilden',
    available: (c) => grown(c) && working(c) && c.me.money > 800,
    needs: { competence: 18, esteem: 8, pleasure: -4 }, values: { achievement: 0.7, power: 0.2 }, goals: { career: 1, gainPower: 0.3, wealth: 0.4, education: 0.7 },
    reasons: (c) => why([c.me.traits.openness > 62, 'Neugier auf Neues', 10], [c.me.traits.ambition > 62, 'Will beruflich vorankommen', 12], [c.me.job!.performance < 45, 'Fühlt sich im Beruf abgehängt', 8], [c.me.state.energy < 40, 'Ist abends zu erschöpft dafür', -14]),
    run: (c, r) => {
      const d = jobDef(c.me)!;
      for (const k of d.skills) gainSkill(c.me, k, 4);
      c.me.money -= 600;
      c.me.job!.performance = clamp(c.me.job!.performance + 5);
      need(c.me, 'competence', 15);
      note(c, 'course', 2 * WEEKS, { kind: 'work', title: `${c.me.firstName} bildet sich weiter`, text: 'Abendkurse und Fachbücher: Das Zertifikat soll Türen öffnen.', importance: 26, valence: 30 }, r);
      return ok('Macht eine Fortbildung');
    },
  }),
  A({
    key: 'life.secondChance', category: 'learn', minAge: 18, effort: 0.8, risk: 0.3, cooldown: 3 * WEEKS,
    label: (c) => (eduRank(c.me.education.level) < 3 ? 'Den Schulabschluss nachholen' : eduRank(c.me.education.level) === 4 && c.me.education.level === 'upper' ? 'Noch studieren' : 'Auf dem zweiten Bildungsweg neu anfangen'),
    available: (c) => grown(c) && !c.me.education.track && yrs(c) < 40 && eduRank(c.me.education.level) < 6 && (!c.me.job || c.me.job.salary < 2600),
    needs: { competence: 25, meaning: 18, esteem: 12, security: -10 }, values: { achievement: 0.8, freedom: 0.3, safety: -0.3 }, goals: { education: 1, career: 0.7, escape: 0.6, freedom: 0.4 },
    odds: (c) => clamp(0.4 + dev(c.me.traits.intelligence) * 0.35 + dev(c.me.traits.conscientiousness) * 0.25, 0.05, 0.95),
    reasons: (c) => why([c.me.occupation === 'unemployed', 'Ohne Abschluss geht es nicht weiter', 14], [c.me.traits.intelligence > 58, 'Spürt, dass mehr möglich wäre', 12], [c.me.traits.ambition > 65, 'Will sich nicht abfinden', 12], [yrs(c) > 30, 'Fühlt sich zu alt für die Schulbank', -14], [c.me.money < 0, 'Kann sich das kaum leisten', -10]),
    run: (c, r) => {
      const p = c.me;
      const rank = eduRank(p.education.level);
      if (rank < 3) {
        if (!c.rng.chance(clamp(0.5 + dev(p.traits.conscientiousness) * 0.35 + dev(p.traits.intelligence) * 0.25, 0.1, 0.9))) return fail('Beginnt einen Abendschulkurs und gibt wieder auf');
        raiseEdu(p, rank < 2 ? 'lower' : 'middle');
        note(c, 'second', WEEKS, { kind: 'school', title: `${p.firstName} holt den Abschluss nach`, text: 'Abendschule neben allem anderen, und am Ende ein Zeugnis, auf das niemand mehr gewettet hatte.', importance: 54, valence: 55 }, r);
        return ok('Holt den Schulabschluss nach');
      }
      if (p.job) loseJob(c, p, 'quit', undefined, true);
      if (p.education.level === 'upper' ? startUniversity(c, p) : startApprenticeship(c, p)) return ok('Fängt noch einmal neu an');
      afterSchool(c, p);
      return part('Sucht einen neuen Weg');
    },
  }),
  A({
    key: 'life.workHard', category: 'work', effort: 0.7, cooldown: 4,
    label: () => 'Sich bei der Arbeit richtig reinhängen',
    available: (c) => working(c),
    needs: { esteem: 10, competence: 12, security: 6, pleasure: -8 }, values: { achievement: 0.8, power: 0.3, pleasure: -0.4 }, goals: { career: 1, recognition: 0.7, gainPower: 0.5, wealth: 0.4 },
    reasons: (c) => why([c.me.traits.conscientiousness > 62, 'Halbe Sachen liegen nicht drin', 10], [c.me.traits.ambition > 62, 'Will auffallen', 11], [c.me.job!.satisfaction < 35, 'Der Job frustriert nur noch', -14], [c.me.state.stress > 70, 'Ist schon am Limit', -16]),
    run: (c) => {
      c.me.flags['life.effort'] = c.w.week + 8;
      feel(c.me, { stress: 5, energy: -8 });
      need(c.me, 'competence', 6);
      return ok('Macht Überstunden und gibt alles');
    },
  }),
  A({
    key: 'life.slack', category: 'coping', effort: 0.05, risk: 0.2, harm: 0.1, cooldown: 8,
    label: () => 'Nur noch Dienst nach Vorschrift machen',
    available: (c) => working(c) && c.me.occupation === 'employed',
    needs: { pleasure: 8, autonomy: 8, esteem: -4 }, values: { pleasure: 0.5, freedom: 0.3, achievement: -0.6 }, goals: { health: 0.4 },
    reasons: (c) => why([c.me.job!.satisfaction < 40, 'Die Arbeit macht keine Freude mehr', 18], [c.me.state.stress > 65, 'Muss mit den Kräften haushalten', 14], [c.me.traits.conscientiousness > 60, 'Kann schlecht etwas liegen lassen', -18]),
    run: (c) => {
      c.me.flags['life.slack'] = c.w.week + 10;
      feel(c.me, { stress: -7, energy: 5 });
      return ok('Fährt den Einsatz zurück');
    },
  }),
  A({
    key: 'life.askRaise', category: 'work', minAge: 18, risk: 0.3, cooldown: WEEKS,
    label: () => 'Um mehr Gehalt verhandeln',
    available: (c) => grown(c) && c.me.occupation === 'employed' && !!c.me.job && c.w.week - c.me.job.sinceWeek > 26,
    needs: { esteem: 14, security: 10 }, values: { achievement: 0.4, power: 0.4, fairness: 0.2 }, goals: { wealth: 1, career: 0.5, recognition: 0.5 },
    odds: (c) => clamp(0.35 + (c.me.job!.performance - 50) / 80 + dev(c.me.traits.charisma) * 0.2, 0.05, 0.9),
    reasons: (c) => why([c.me.job!.performance > 65, 'Weiß, was die eigene Arbeit wert ist', 16], [c.me.money < 500, 'Das Geld reicht kaum', 12], [c.me.traits.agreeableness > 65, 'Will niemandem zur Last fallen', -10]),
    run: (c, r) => {
      const job = c.me.job!;
      if (c.rng.chance(clamp(0.3 + (job.performance - 50) / 80 + dev(c.me.traits.charisma) * 0.2 + (c.w.economy.phase === 'boom' ? 0.15 : 0), 0.05, 0.9))) {
        job.salary = Math.round(job.salary * c.rng.range(1.04, 1.1));
        feel(c.me, { mood: 8, selfEsteem: 5 });
        note(c, 'raise', 2 * WEEKS, { kind: 'money', title: `${c.me.firstName} bekommt mehr Gehalt`, text: 'Das Gespräch hat sich gelohnt.', importance: 30, valence: 40 }, r);
        return ok('Verhandelt erfolgreich mehr Gehalt');
      }
      feel(c.me, { mood: -6, selfEsteem: -3, resentment: 3 });
      return fail('Bekommt beim Gehalt eine Absage');
    },
  }),
  A({
    key: 'life.quit', category: 'escape', minAge: 18, risk: 0.7, effort: 0.2, cooldown: 2 * WEEKS,
    label: () => 'Den Job kündigen',
    available: (c) => grown(c) && c.me.occupation === 'employed' && !!c.me.job && c.me.job.satisfaction < 45,
    needs: { autonomy: 22, pleasure: 10, security: -25 }, values: { freedom: 0.8, safety: -0.8 }, goals: { escape: 0.8, freedom: 0.8, health: 0.3 },
    reasons: (c) => why([c.me.job!.satisfaction < 28, 'Hält es dort nicht mehr aus', 22], [c.me.money > 15000, 'Das Ersparte gibt Rückhalt', 10], [c.me.money < 2000, 'Ohne Polster wäre das gefährlich', -20], [c.me.childIds.length > 0, 'Die Familie braucht das Einkommen', -12], [c.me.traits.impulsivity > 65, 'Will endlich Schluss machen', 10]),
    run: (c, r) => {
      loseJob(c, c.me, 'quit', undefined, false, r);
      feel(c.me, { stress: -8, mood: 5 });
      return ok('Reicht die Kündigung ein');
    },
  }),
  A({
    key: 'life.apply', category: 'work', minAge: 16, effort: 0.4, risk: 0.1, cooldown: 6,
    label: () => 'Sich auf eine Stelle bewerben',
    available: (c) => c.me.occupation === 'unemployed' || c.me.occupation === 'homemaker' || (c.me.occupation === 'employed' && !!c.me.job && c.me.job.satisfaction < 50),
    needs: { security: 18, competence: 10, esteem: 6 }, values: { achievement: 0.4, safety: 0.6 }, goals: { career: 0.9, wealth: 0.5, escape: 0.5 },
    odds: (c) => clamp(0.4 + dev(c.me.traits.charisma) * 0.2 + dev(c.me.traits.conscientiousness) * 0.15, 0.1, 0.8),
    reasons: (c) => why([c.me.occupation === 'unemployed', 'Braucht wieder ein Einkommen', 20], [c.me.occupation === 'employed', 'Sucht etwas Besseres', 10], [flag(c.me, 'life.rejections') > 4, 'Die vielen Absagen haben mürbe gemacht', -14]),
    run: (c, r) => {
      const d = pickJob(c, c.me);
      if (!d || !eligible(c.me, d)) return fail('Findet keine passende Ausschreibung');
      return apply(c, c.me, d, r) ? ok('Bekommt die Zusage') : hireOdds(c.w, c.me, d) > 0.5 ? part('Kommt in die engere Wahl, mehr nicht') : fail('Erhält eine Absage');
    },
  }),
];
