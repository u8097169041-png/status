/** Handlungen im Konflikt: streiten, bloßstellen, mobben, lästern, hintergehen, rächen … */
import type { ActionDef } from '../actions';
import { clamp, relsOf } from '../core';
import { close, edge, event, hostile, M, memo, minor, mood, move, N, social, t, type PairCtx } from './actkit';
import { feel, isCouple } from './rules';
import { echo, say } from './text';

/** Wie hart trifft Abwertung die andere Person? */
const hurt = (c: PairCtx) => clamp(1 + t(c.other, 'neuroticism') * 0.5 - t(c.other, 'resilience') * 0.4 + Math.max(0, edge(c)) * 0.5 + c.back.affection / 250, 0.4, 2);
/** Mittelbar Beteiligte: gleiche Gruppe, kennen beide */
function witnesses(c: PairCtx, max = 4) {
  return relsOf(c.w, c.me.id)
    .filter((r) => r.b !== c.other.id && c.w.people[r.b]!.orgIds.some((o) => c.other.orgIds.includes(o)))
    .slice(0, max);
}
/** Publikum bewertet die Tat; Furcht vor Mächtigen hält manche still. */
function judge(c: PairCtx, weight: number) {
  for (const w of witnesses(c)) {
    const person = c.w.people[w.b]!;
    const seen = c.w.relations[`${person.id}>${c.me.id}`];
    if (!seen) continue;
    if (person.traits.empathy > 45) feel(seen, { affection: -weight * 0.6, respect: -weight * 0.5 });
    if (c.me.power > person.power + 20) feel(seen, { fear: weight * 0.5 });
  }
}

export const CONFLICT: ActionDef[] = [
  social({
    key: 'social.boundary', category: 'conflict', cooldown: 8, effort: 0.35, risk: 0.4, harm: -0.05, values: { freedom: 0.6, fairness: 0.4 }, needs: { autonomy: 20, esteem: 10 }, goals: { freedom: 0.5 },
    label: (n) => `${n} eine Grenze setzen`, when: (c) => c.rel.grievance > 20 || c.rel.fear > 25,
    odds: (c) => 0.4 + t(c.me, 'courage') * 0.25 + edge(c) * 0.2 + t(c.other, 'empathy') * 0.2,
    reasons: (c) => [[c.rel.grievance / 5, 'Will das nicht länger hinnehmen'], [t(c.me, 'courage') * 14, 'Traut sich'], [-c.rel.fear / 6, 'Fürchtet die Reaktion']],
    run: (c, why, ok) => {
      if (ok === 'failure') { move(c, { grievance: 8, fear: 4 }, { affection: -6 }); mood(c.me, -5, { selfEsteem: -4, stress: 7 }); return `${N(c)} übergeht die Grenze einfach`; }
      move(c, { grievance: -12, fear: -10 }, { affection: -3, respect: 8 }); mood(c.me, 5, { selfEsteem: 6 });
      if (c.rel.grievance > 25 || c.other.power > c.me.power + 20) event(c, 'conflict', `${M(c)} sagt ${N(c)} deutlich Nein`, `${M(c)} macht ${N(c)} klar, wo Schluss ist.${echo(c.w, c.me, c.other, -1)}`, 30, 20, why);
      return `Setzt ${N(c)} eine Grenze`;
    },
  }),
  social({
    key: 'social.argue', category: 'conflict', cooldown: 4, effort: 0.3, risk: 0.3, harm: 0.25, needs: { autonomy: 6, esteem: 4 },
    label: (n) => `Mit ${n} streiten`, when: (c) => c.rel.grievance > 12 || c.rel.affection < -10 || (isCouple(c.rel) && c.me.state.stress > 55),
    odds: (c) => 0.45 + edge(c) * 0.25 + t(c.me, 'charisma') * 0.15,
    reasons: (c) => [[c.rel.grievance / 4, 'Es hat sich etwas angestaut'], [t(c.me, 'impulsivity') * 12, 'Fährt schnell aus der Haut'], [-t(c.me, 'agreeableness') * 16, 'Scheut keine Konfrontation'], [c.me.state.stress / 8 - 5, 'Die Nerven liegen blank']],
    run: (c, why, ok) => {
      const h = hurt(c);
      move(c, { affection: -4, grievance: ok === 'success' ? -8 : 6 }, { affection: -4 * h, grievance: 8 * h });
      mood(c.me, ok === 'success' ? 0 : -4, { stress: 5 }); mood(c.other, -4 * h, { stress: 6 });
      if (ok === 'partial') move(c, { trust: 2, grievance: -6 }, { trust: 2, grievance: -6 });
      if (c.rel.affection < -20 || c.back.grievance > 35) {
        memo(c, c.other, c.me, 'quarrel', `${M(c)} und ${N(c)} haben heftig gestritten.`, -40, 35);
        event(c, 'conflict', `Streit zwischen ${M(c)} und ${N(c)}`, `${say(c, `Zwischen ${M(c)} und ${N(c)} fliegen die Fetzen.`, `${M(c)} und ${N(c)} geraten lautstark aneinander.`, `Ein alter Vorwurf kommt hoch, und ${M(c)} und ${N(c)} werden laut.`)}${echo(c.w, c.other, c.me, -1)}`, 28, -35, why);
      }
      return `Streitet mit ${N(c)}`;
    },
  }),
  social({
    key: 'social.criticize', category: 'conflict', cooldown: 5, effort: 0.15, risk: 0.2, harm: 0.15, needs: { competence: 4, esteem: 4 },
    label: (n) => `${n} kritisieren`, when: (c) => c.rel.respect < 55 || c.rel.grievance > 10,
    odds: (c) => 0.4 + t(c.other, 'openness') * 0.2 + t(c.me, 'empathy') * 0.2,
    reasons: (c) => [[(50 - c.rel.respect) / 4, 'Hält die Leistung für schwach'], [t(c.me, 'conscientiousness') * 10, 'Hat hohe Ansprüche']],
    run: (c, _w, ok) => {
      if (ok === 'success') { c.other.skills.practical = clamp(c.other.skills.practical + 0.4); move(c, {}, { affection: -1, respect: 2 }); return `Gibt ${N(c)} deutliche Rückmeldung`; }
      const h = hurt(c);
      move(c, {}, { affection: -4 * h, grievance: 6 * h }); mood(c.other, -3 * h, { selfEsteem: -2 * h });
      return `Kritisiert ${N(c)} und trifft einen wunden Punkt`;
    },
  }),
  social({
    key: 'social.humiliate', category: 'conflict', cooldown: 10, effort: 0.2, risk: 0.4, harm: 0.8, values: { power: 0.6, benevolence: -0.8, fairness: -0.6 }, needs: { esteem: 16, autonomy: 6 },
    label: (n) => `${n} vor anderen bloßstellen`, minAge: 8, when: (c) => (hostile(c.rel) || c.me.power > c.other.power + 20 || c.me.state.entitlement > 55) && !close(c.rel),
    odds: (c) => 0.6 + edge(c) * 0.25 + t(c.me, 'charisma') * 0.15 - t(c.other, 'courage') * 0.15,
    reasons: (c) => [[-t(c.me, 'empathy') * 18, 'Kümmert sich wenig um Gefühle anderer'], [edge(c) * 14, 'Fühlt sich überlegen'], [-c.rel.affection / 6, 'Kann die Person nicht leiden'], [c.me.state.entitlement / 6 - 5, 'Glaubt, sich alles erlauben zu können']],
    run: (c, why, ok) => {
      if (ok === 'failure') {
        move(c, { grievance: 10 }, { affection: -10, grievance: 14, respect: -8 });
        c.me.reputation = clamp(c.me.reputation - 5); mood(c.me, -7, { selfEsteem: -4 });
        event(c, 'conflict', `${N(c)} pariert einen Angriff von ${M(c)}`, `${M(c)} will ${N(c)} vorführen, steht am Ende aber selbst schlecht da.`, 36, -20, why);
        return `Blamiert sich beim Versuch, ${N(c)} bloßzustellen`;
      }
      const h = hurt(c);
      move(c, { respect: -6 }, { affection: -18 * h, grievance: 24 * h, trust: -14 * h, fear: Math.max(2, edge(c) * 24) });
      mood(c.other, -12 * h, { selfEsteem: -8 * h, stress: 10 * h }); mood(c.me, 3, { selfEsteem: 2 });
      c.other.state.resentment = clamp(c.other.state.resentment + 6 * h);
      memo(c, c.other, c.me, 'humiliation', `${M(c)} hat ${N(c)} vor anderen bloßgestellt.`, -70, clamp(45 + 20 * h));
      judge(c, 8);
      event(c, 'conflict', `${M(c)} stellt ${N(c)} bloß`, `${say(c, `${M(c)} macht ${N(c)} vor versammelter Runde lächerlich.`, `Mit ein paar gezielten Sätzen führt ${M(c)} ${N(c)} vor allen vor.`, `${M(c)} breitet vor anderen einen Fehler von ${N(c)} aus.`)}${echo(c.w, c.other, c.me, -1)}`, clamp(35 + 10 * h, 35, 55), -55, why);
      return `Stellt ${N(c)} bloß`;
    },
  }),
  social({
    key: 'social.bully', category: 'conflict', cooldown: 6, effort: 0.25, risk: 0.35, harm: 0.9, values: { power: 0.6, benevolence: -0.8 }, needs: { esteem: 12, belonging: 8 },
    label: (n) => `${n} ausgrenzen`, minAge: 7, when: (c) => c.rel.affection < 10 && !close(c.rel) && c.me.orgIds.some((o) => c.other.orgIds.includes(o)),
    odds: (c) => 0.5 + edge(c) * 0.25 + t(c.me, 'charisma') * 0.2 - t(c.other, 'courage') * 0.2,
    reasons: (c) => [[-t(c.me, 'empathy') * 18, 'Fühlt mit dem Gegenüber nicht mit'], [-c.rel.affection / 5, 'Die Person stört'], [-(c.me.state.selfEsteem - 50) / 8, 'Will sich auf Kosten anderer stärken']],
    run: (c, why, ok) => {
      if (ok === 'failure') { c.me.reputation = clamp(c.me.reputation - 3); move(c, {}, { affection: -6, grievance: 8 }); return `Die anderen machen beim Ausgrenzen von ${N(c)} nicht mit`; }
      const h = hurt(c);
      move(c, {}, { affection: -10 * h, fear: 10 * h, grievance: 12 * h });
      mood(c.other, -8 * h, { selfEsteem: -6 * h, stress: 9 * h, loneliness: 14 });
      memo(c, c.other, c.me, 'bullying', `${M(c)} hat ${N(c)} gezielt ausgegrenzt.`, -65, clamp(40 + 20 * h));
      judge(c, 5);
      if (c.other.flags['social.bullied'] === undefined || c.w.week - c.other.flags['social.bullied'] > 40) {
        c.other.flags['social.bullied'] = c.w.week;
        event(c, 'conflict', `${N(c)} wird ausgegrenzt`, `${M(c)} sorgt dafür, dass ${N(c)} immer öfter allein dasteht: übersehen, ausgelacht, nicht eingeladen.`, 45, -55, why);
      }
      return `Grenzt ${N(c)} aus`;
    },
  }),
  social({
    key: 'social.gossip', category: 'conflict', cooldown: 5, effort: 0.05, risk: 0.15, harm: 0.3, needs: { belonging: 8, esteem: 5 },
    label: (n) => `Über ${n} lästern`, minAge: 8, when: (c) => c.rel.affection < 5,
    odds: (c) => 0.8 + t(c.me, 'charisma') * 0.1,
    reasons: (c) => [[-t(c.me, 'honesty') * 14, 'Redet gern hinter dem Rücken anderer'], [-c.rel.affection / 6, 'Muss Ärger loswerden']],
    run: (c, _w, ok) => {
      const pals = relsOf(c.w, c.me.id).filter((r) => r.b !== c.other.id && r.affection > 25).slice(0, 2);
      for (const p of pals) { const r = c.w.relations[`${p.b}>${c.other.id}`]; if (r) feel(r, { affection: -3, respect: -3 }); }
      c.other.reputation = clamp(c.other.reputation - pals.length * 0.4);
      if (ok === 'failure') { move(c, {}, { affection: -8, trust: -10, grievance: 10 }); return `${N(c)} bekommt die Lästerei mit`; }
      return `Lästert über ${N(c)}`;
    },
  }),
  social({
    key: 'social.rumor', category: 'conflict', cooldown: 26, effort: 0.25, risk: 0.45, harm: 0.75, values: { power: 0.4, fairness: -0.8 }, needs: { esteem: 10, autonomy: 6 }, goals: { revenge: 0.7, gainPower: 0.4 },
    label: (n) => `Ein Gerücht über ${n} streuen`, minAge: 10, when: (c) => hostile(c.rel) || c.rel.grievance > 35,
    odds: (c) => 0.45 + t(c.me, 'charisma') * 0.25 + t(c.me, 'intelligence') * 0.15,
    reasons: (c) => [[-t(c.me, 'honesty') * 18, 'Hat wenig Skrupel zu lügen'], [c.rel.grievance / 5, 'Will es heimzahlen'], [-edge(c) * 8, 'Offen hätte es keine Chance']],
    run: (c, why, ok) => {
      if (ok === 'failure') {
        c.me.reputation = clamp(c.me.reputation - 8); move(c, {}, { affection: -20, grievance: 22, trust: -20 });
        event(c, 'conflict', `${M(c)} wird beim Gerüchtestreuen ertappt`, `Es kommt heraus, dass ${M(c)} Falsches über ${N(c)} verbreitet hat.`, 42, -40, why);
        return `Wird als Quelle eines Gerüchts über ${N(c)} entlarvt`;
      }
      c.other.reputation = clamp(c.other.reputation - 7);
      for (const p of relsOf(c.w, c.me.id).slice(0, 5)) { const r = c.w.relations[`${p.b}>${c.other.id}`]; if (r && p.b !== c.other.id) feel(r, { affection: -6, trust: -8 }); }
      memo(c, c.other, c.me, 'slander', `Jemand streut Gerüchte über ${N(c)}; vieles deutet auf ${M(c)}.`, -50, 45);
      event(c, 'society', `Gerüchte über ${N(c)}`, `Über ${N(c)} kursiert eine unschöne Geschichte. Gestreut hat sie ${M(c)}.`, 40, -45, why);
      return `Streut ein Gerücht über ${N(c)}`;
    },
  }),
  social({
    key: 'social.backstab', category: 'conflict', cooldown: 52, effort: 0.35, risk: 0.5, harm: 0.85, values: { power: 0.7, achievement: 0.4, fairness: -0.8, benevolence: -0.7 }, needs: { esteem: 12, security: 8 }, goals: { gainPower: 0.8, career: 0.6, wealth: 0.3 },
    label: (n) => `${n} hintergehen`, minAge: 14, when: (c) => c.back.trust > 40 && c.rel.affection < 30,
    odds: (c) => 0.45 + t(c.me, 'intelligence') * 0.25 + c.back.trust / 400,
    reasons: (c) => [[c.me.traits.ambition / 5 - 10, 'Der eigene Vorteil geht vor'], [-t(c.me, 'honesty') * 18, 'Nimmt es mit Loyalität nicht genau'], [-c.rel.affection / 8, 'Schuldet der Person nichts']],
    run: (c, why, ok) => {
      if (ok === 'success') c.me.reputation = clamp(c.me.reputation + 2);
      if (ok !== 'success') {
        move(c, {}, { affection: -28, trust: -40, grievance: 40 });
        memo(c, c.other, c.me, 'betrayal', `${M(c)} hat ${N(c)} hintergangen.`, -75, 70);
        event(c, 'conflict', `${M(c)} hintergeht ${N(c)}`, `${N(c)} merkt, dass ${M(c)} hinter dem Rücken gegen ${c.other.firstName} gearbeitet hat.${echo(c.w, c.other, c.me, 1)}`, 55, -65, why);
        return `Wird beim Hintergehen von ${N(c)} erwischt`;
      }
      mood(c.other, -6, { stress: 8 }); c.other.reputation = clamp(c.other.reputation - 4);
      event(c, 'conflict', `${M(c)} arbeitet gegen ${N(c)}`, `${M(c)} verschafft sich auf Kosten von ${N(c)} einen Vorteil, ohne dass ${N(c)} weiß, von wem der Schlag kam.`, 40, -45, why);
      return `Hintergeht ${N(c)} unbemerkt`;
    },
  }),
  social({
    key: 'social.revealSecret', category: 'conflict', cooldown: 52, effort: 0.2, risk: 0.4, harm: 0.7, values: { fairness: -0.4, benevolence: -0.7 }, needs: { esteem: 8, belonging: 5 }, goals: { revenge: 0.6 },
    label: (n) => `Ein Geheimnis von ${n} verraten`, minAge: 8, when: (c) => c.rel.familiarity > 55 && (c.rel.grievance > 20 || c.me.traits.honesty < 30),
    sure: true,
    reasons: (c) => [[c.rel.grievance / 5, 'Ist gekränkt'], [t(c.me, 'impulsivity') * 12, 'Kann nichts für sich behalten'], [-c.rel.affection / 8, 'Loyalität zählt nicht mehr']],
    run: (c, why) => {
      move(c, {}, { affection: -30, trust: -45, grievance: 35 }); mood(c.other, -9, { stress: 10, selfEsteem: -4 });
      memo(c, c.other, c.me, 'betrayal', `${M(c)} hat ein Geheimnis von ${N(c)} weitererzählt.`, -70, 65);
      event(c, 'conflict', `${M(c)} verrät ein Geheimnis`, `Was ${N(c)} nur ${M(c)} anvertraut hatte, wissen plötzlich auch andere.`, 52, -65, why);
      return `Verrät ein Geheimnis von ${N(c)}`;
    },
  }),
  social({
    key: 'social.revenge', category: 'conflict', cooldown: 40, effort: 0.6, risk: 0.65, harm: 0.8, values: { power: 0.5, fairness: 0.1, safety: -0.4 }, needs: { esteem: 18, autonomy: 10 }, goals: { revenge: 1, justice: 0.3 },
    label: (n) => `Sich an ${n} rächen`, minAge: 12, when: (c) => c.rel.grievance > 45,
    odds: (c) => 0.4 + t(c.me, 'intelligence') * 0.2 + edge(c) * 0.25,
    reasons: (c) => [[c.rel.grievance / 4, 'Kann nicht vergessen, was war'], [-t(c.me, 'agreeableness') * 14, 'Vergibt nicht leicht'], [t(c.me, 'courage') * 8, 'Nimmt das Risiko in Kauf'], [-c.rel.fear / 6, 'Hat Angst vor den Folgen']],
    run: (c, why, ok) => {
      if (ok === 'failure') {
        move(c, { grievance: 5, fear: 8 }, { affection: -20, grievance: 30 }); mood(c.me, -8, { stress: 10 }); c.me.reputation = clamp(c.me.reputation - 6);
        event(c, 'conflict', `Die Rache von ${M(c)} misslingt`, `${M(c)} will es ${N(c)} heimzahlen und macht alles nur schlimmer.${echo(c.w, c.me, c.other, -1)}`, 45, -50, why);
        return `Scheitert mit der Rache an ${N(c)}`;
      }
      move(c, { grievance: -c.rel.grievance * 0.6 }, { affection: -22, grievance: 35, fear: 8 });
      c.other.reputation = clamp(c.other.reputation - 5); mood(c.other, -10, { stress: 12 }); mood(c.me, 5);
      memo(c, c.other, c.me, 'humiliation', `${M(c)} hat sich an ${N(c)} gerächt.`, -60, 60);
      event(c, 'conflict', `${M(c)} rächt sich an ${N(c)}`, `${M(c)} hat lange gewartet und schlägt nun gezielt zurück.${echo(c.w, c.me, c.other, -1)}`, 55, -45, why);
      return `Rächt sich an ${N(c)}`;
    },
  }),
  social({
    key: 'social.avoid', category: 'coping', cooldown: 4, effort: 0.05, values: { safety: 0.6 }, needs: { security: 12, autonomy: 5 },
    label: (n) => `${n} aus dem Weg gehen`, when: (c) => c.rel.affection < -15 || c.rel.fear > 30, sure: true,
    reasons: (c) => [[c.rel.fear / 4, 'Hat Angst vor der Begegnung'], [t(c.me, 'neuroticism') * 10, 'Will sich die Aufregung ersparen'], [-t(c.me, 'courage') * 10, 'Meidet Konfrontationen'], [minor(c) ? 4 : 0, 'Weiß sich nicht anders zu helfen']],
    run: (c) => {
      move(c, { grievance: -2, fear: -2, familiarity: -2 }, { familiarity: -2 }); mood(c.me, 1, { stress: -3 });
      return `Geht ${N(c)} aus dem Weg`;
    },
  }),
];
