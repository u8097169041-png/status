/** Eltern-Kind-Handlungen. */
import type { ActionDef } from '../actions';
import { age, clamp } from '../core';
import { event, M, memo, mood, move, N, social, t, type PairCtx } from './actkit';
import { echo, say } from './text';

const toChild = (c: PairCtx) => c.rel.kind === 'child' && age(c.w, c.other) < 19;
const toParent = (c: PairCtx) => c.rel.kind === 'parent' && age(c.w, c.me) >= 5;
const grade = (c: PairCtx) => (c.other.education.track ? c.other.education.grade : 3);

export const FAMILY: ActionDef[] = [
  social({
    key: 'social.raise', category: 'care', minAge: 18, cooldown: 5, effort: 0.35, harm: -0.1, values: { tradition: 0.4, benevolence: 0.4 }, needs: { meaning: 12, competence: 6 }, goals: { family: 0.6 },
    label: (n) => `${n} erziehen`, when: (c) => toChild(c) && age(c.w, c.other) >= 2,
    odds: (c) => 0.5 + t(c.me, 'conscientiousness') * 0.15 + t(c.me, 'empathy') * 0.2 - t(c.other, 'impulsivity') * 0.2,
    reasons: (c) => [[t(c.me, 'conscientiousness') * 12 + 5, 'Will klare Regeln'], [c.other.traits.impulsivity / 6 - 8, 'Das Kind testet Grenzen']],
    run: (c, _w, ok) => {
      if (ok === 'failure') { move(c, {}, { affection: -3, grievance: 6 }); mood(c.me, -3, { stress: 5 }); return `Gerät mit ${N(c)} über Regeln aneinander`; }
      move(c, {}, { respect: 2, trust: 1 }); c.other.skills.social = clamp(c.other.skills.social + 0.4);
      return `Erzieht ${N(c)} mit Geduld`;
    },
  }),
  social({
    key: 'social.supportChild', category: 'care', minAge: 18, cooldown: 4, effort: 0.4, harm: -0.4, values: { benevolence: 0.9 }, needs: { meaning: 20, belonging: 14 }, goals: { family: 0.9 },
    label: (n) => `${n} unterstützen`, when: (c) => c.rel.kind === 'child',
    odds: (c) => 0.7 + c.back.trust / 400,
    reasons: (c) => [[c.rel.affection / 5, 'Liebt das eigene Kind'], [c.other.state.stress / 6 - 7, 'Das Kind hat es schwer'], [grade(c) > 3.5 ? 8 : 0, 'Sorgt sich um die Schule']],
    run: (c, why, ok) => {
      move(c, { affection: 2 }, { affection: ok === 'failure' ? 0 : 3, trust: 2, grievance: -3 });
      mood(c.other, ok === 'failure' ? 1 : 5, { stress: -4, selfEsteem: 2 });
      c.other.skills.academic = clamp(c.other.skills.academic + 0.5);
      if (ok === 'success' && (c.other.state.mood < 35 || grade(c) > 4.2)) {
        memo(c, c.other, c.me, 'help', `${M(c)} hat ${N(c)} in einer schweren Zeit den Rücken gestärkt.`, 60, 45);
        event(c, 'family', `${M(c)} steht hinter ${N(c)}`, say(c, `${M(c)} setzt sich mit ${N(c)} hin, hört zu und sucht gemeinsam nach einem Weg.`, `${M(c)} macht ${N(c)} klar, dass ein schlechter Lauf nichts am Rückhalt ändert.`), 27, 45, why, 260);
      }
      return `Unterstützt ${N(c)}`;
    },
  }),
  social({
    key: 'social.pressure', category: 'power', minAge: 18, cooldown: 8, effort: 0.25, risk: 0.2, harm: 0.45, values: { achievement: 0.8, power: 0.4, freedom: -0.5 }, needs: { security: 8, esteem: 6 },
    label: (n) => `${n} unter Druck setzen`, when: (c) => toChild(c) && age(c.w, c.other) >= 7,
    odds: (c) => 0.35 + t(c.other, 'conscientiousness') * 0.25 + t(c.other, 'resilience') * 0.15,
    reasons: (c) => [[(c.me.values.achievement - 55) / 3, 'Erwartet Leistung'], [(grade(c) - 2.8) * 6, 'Die Noten reichen nicht'], [-t(c.me, 'empathy') * 14, 'Merkt nicht, wie viel das ist'], [t(c.me, 'neuroticism') * 8, 'Hat Zukunftsangst']],
    run: (c, why, ok) => {
      mood(c.other, -4, { stress: 10, selfEsteem: ok === 'success' ? 0 : -4 });
      move(c, {}, { affection: -4, fear: 6, grievance: ok === 'failure' ? 9 : 4 });
      if (ok === 'success') c.other.skills.academic = clamp(c.other.skills.academic + 1);
      if (c.back.grievance > 30 && ok === 'failure') {
        memo(c, c.other, c.me, 'quarrel', `${M(c)} hat ${N(c)} mit Erwartungen erdrückt.`, -45, 45);
        event(c, 'family', `${M(c)} macht ${N(c)} Druck`, `${N(c)} bekommt von ${M(c)} wieder nur zu hören, was nicht reicht.${echo(c.w, c.other, c.me, -1)}`, 30, -40, why);
      }
      return `Macht ${N(c)} Druck`;
    },
  }),
  social({
    key: 'social.neglect', category: 'coping', minAge: 18, cooldown: 10, effort: 0, harm: 0.6, values: { pleasure: 0.4, benevolence: -0.8 }, needs: { autonomy: 14, pleasure: 8 },
    label: (n) => `Sich nicht um ${n} kümmern`, when: (c) => toChild(c) && (c.me.state.stress > 55 || c.me.state.addiction > 30 || c.me.traits.empathy < 35), sure: true,
    reasons: (c) => [[c.me.state.stress / 5 - 12, 'Ist völlig überlastet'], [c.me.state.addiction / 4, 'Die Sucht frisst alle Kraft'], [-t(c.me, 'conscientiousness') * 14, 'Lässt Dinge schleifen'], [-c.rel.affection / 5, 'Das Band ist schwach']],
    run: (c, why) => {
      move(c, {}, { affection: -5, trust: -6, grievance: 8 }); mood(c.other, -5, { loneliness: 12, selfEsteem: -3 });
      if (c.me.flags['social.neglected'] === undefined || c.w.week - c.me.flags['social.neglected'] > 52) {
        c.me.flags['social.neglected'] = c.w.week;
        memo(c, c.other, c.me, 'abuse', `${N(c)} fühlt sich von ${M(c)} alleingelassen.`, -55, 50);
        event(c, 'family', `${N(c)} bleibt sich selbst überlassen`, `${M(c)} hat kaum noch Aufmerksamkeit für ${N(c)}; vieles bleibt liegen.`, 40, -55, why);
      }
      return `Vernachlässigt ${N(c)}`;
    },
  }),
  social({
    key: 'social.defy', category: 'conflict', minAge: 4, cooldown: 5, effort: 0.25, risk: 0.35, harm: 0.15, values: { freedom: 0.8, tradition: -0.6 }, needs: { autonomy: 22 }, goals: { freedom: 0.8 },
    label: (n) => `${n} trotzen`, when: (c) => toParent(c) && age(c.w, c.me) < 22,
    odds: (c) => 0.35 + t(c.me, 'courage') * 0.2 + (age(c.w, c.me) - 12) * 0.03,
    reasons: (c) => [[age(c.w, c.me) > 12 && age(c.w, c.me) < 18 ? 10 : 0, 'Will selbst entscheiden'], [c.rel.grievance / 4, 'Fühlt sich ungerecht behandelt'], [-t(c.me, 'agreeableness') * 14, 'Ordnet sich ungern unter'], [-c.rel.fear / 5, 'Traut sich nicht recht']],
    run: (c, why, ok) => {
      move(c, { grievance: ok === 'success' ? -6 : 8 }, { affection: -2, grievance: 5 });
      mood(c.me, ok === 'success' ? 4 : -4, { stress: 4 }); mood(c.other, -3, { stress: 5 });
      if (c.rel.grievance > 30) event(c, 'family', `${M(c)} rebelliert gegen ${N(c)}`, `${say(c, `${M(c)} knallt die Tür: So nicht mehr.`, `${M(c)} setzt sich offen über die Regeln von ${N(c)} hinweg.`)}${echo(c.w, c.me, c.other, -1)}`, 28, -25, why);
      return `Trotzt ${N(c)}`;
    },
  }),
  social({
    key: 'social.seekCloseness', category: 'bond', cooldown: 4, effort: 0.15, needs: { belonging: 24, security: 16 },
    label: (n) => `Die Nähe von ${n} suchen`, when: toParent,
    odds: (c) => 0.5 + c.back.affection / 250 - (c.other.state.stress - 50) / 200,
    reasons: (c) => [[c.me.state.loneliness / 5 - 6, 'Fühlt sich allein'], [c.me.state.stress / 7 - 4, 'Braucht Halt'], [c.rel.affection / 8, 'Hängt sehr daran'], [-c.rel.fear / 4, 'Traut sich kaum']],
    run: (c, _w, ok) => {
      if (ok === 'failure') { move(c, { affection: -3, grievance: 4 }, {}); mood(c.me, -6, { loneliness: 6 }); return `${N(c)} hat gerade keine Zeit`; }
      move(c, { affection: 3, trust: 3 }, { affection: 3 }); mood(c.me, 5, { stress: -5, loneliness: -7 });
      return `Sucht die Nähe von ${N(c)}`;
    },
  }),
];
