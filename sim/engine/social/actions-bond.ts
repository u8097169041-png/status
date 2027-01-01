/** Handlungen der Zuwendung: reden, helfen, trösten, versöhnen … */
import type { ActionDef } from '../actions';
import { clamp } from '../core';
import { close, edge, event, hostile, M, memo, mood, move, N, social, t } from './actkit';
import { isCouple } from './rules';
import { echo, memoryOf, say } from './text';

const liking = (a: number) => clamp(0.6 + a / 200, 0.2, 0.95);

export const BOND: ActionDef[] = [
  social({
    key: 'social.chat', category: 'bond', cooldown: 2, effort: 0.05, needs: { belonging: 10, pleasure: 3 },
    label: (n) => `Mit ${n} plaudern`, when: (c) => c.rel.affection > -20,
    odds: (c) => liking(c.back.affection) + t(c.me, 'charisma') * 0.1,
    reasons: (c) => [[t(c.me, 'extraversion') * 14, 'Redet gern mit anderen'], [c.me.state.loneliness / 5 - 6, 'Sehnt sich nach Gesellschaft'], [c.rel.affection / 8, 'Mag die Gesellschaft']],
    run: (c, _w, ok) => {
      move(c, { affection: ok === 'failure' ? -0.5 : 1.2, familiarity: 2 }, { affection: ok === 'failure' ? -0.5 : 1.2, familiarity: 2 });
      mood(c.me, ok === 'failure' ? -0.5 : 1.5, { loneliness: -3 }); mood(c.other, 1, { loneliness: -2 });
      return `Plaudert mit ${N(c)}`;
    },
  }),
  social({
    key: 'social.activity', category: 'leisure', cooldown: 3, effort: 0.25, needs: { belonging: 14, pleasure: 14 }, values: { pleasure: 0.4 },
    label: (n) => `Etwas mit ${n} unternehmen`, when: (c) => c.rel.affection > 5, odds: (c) => liking(c.back.affection),
    reasons: (c) => [[c.rel.affection / 6, 'Verbringt gern Zeit zusammen'], [t(c.me, 'openness') * 8, 'Hat Lust auf Neues'], [c.me.state.stress / 8 - 4, 'Braucht Abwechslung']],
    run: (c, _w, ok) => {
      const good = ok !== 'failure';
      move(c, { affection: good ? 3 : -1, familiarity: 3, trust: good ? 1.5 : 0 }, { affection: good ? 3 : -2, familiarity: 3, trust: good ? 1.5 : 0 });
      mood(c.me, good ? 4 : -1, { stress: -3, loneliness: -4 }); mood(c.other, good ? 4 : -1, { loneliness: -3 });
      return good ? `Unternimmt etwas mit ${N(c)}` : `Der Ausflug mit ${N(c)} geht schief`;
    },
  }),
  social({
    key: 'social.deepTalk', category: 'bond', cooldown: 8, effort: 0.2, risk: 0.2, needs: { belonging: 20, meaning: 8 },
    label: (n) => `Sich ${n} anvertrauen`, when: (c) => c.rel.trust > 45 && c.rel.affection > 15,
    odds: (c) => 0.4 + c.back.affection / 250 + t(c.other, 'empathy') * 0.3,
    reasons: (c) => [[(c.rel.trust - 55) / 3, 'Vertraut dieser Person'], [c.me.state.stress / 6 - 6, 'Muss sich etwas von der Seele reden'], [t(c.me, 'openness') * 8, 'Spricht offen über Gefühle']],
    run: (c, why, ok) => {
      if (ok === 'failure') {
        move(c, { affection: -3, trust: -6 }, { familiarity: 3 });
        mood(c.me, -4, { selfEsteem: -2 });
        return `${N(c)} hört nur mit halbem Ohr zu`;
      }
      move(c, { affection: 4, trust: 6, familiarity: 6 }, { affection: 3, trust: 5, familiarity: 6 });
      mood(c.me, 4, { stress: -6, loneliness: -6 });
      memo(c, c.me, c.other, 'comfort', `${M(c)} hat sich ${N(c)} anvertraut und sich verstanden gefühlt.`, 45, 35);
      if (c.back.affection > 70) event(c, 'friendship', `${M(c)} vertraut sich ${N(c)} an`, say(c, `${M(c)} und ${N(c)} reden bis tief in die Nacht über das, was sie wirklich beschäftigt.`, `${M(c)} erzählt ${N(c)} etwas, das sonst niemand weiß.`), 27, 40, why, 2000);
      return `Führt ein tiefes Gespräch mit ${N(c)}`;
    },
  }),
  social({
    key: 'social.help', category: 'care', cooldown: 6, effort: 0.4, harm: -0.3, values: { benevolence: 0.8, power: -0.1 }, needs: { meaning: 14, belonging: 8, competence: 6 },
    label: (n) => `${n} Hilfe anbieten`, when: (c) => c.rel.affection > -5 && (c.other.state.stress > 50 || c.other.state.mood < 45 || c.other.state.health < 55),
    odds: (c) => 0.55 + c.back.trust / 250,
    reasons: (c) => [[t(c.me, 'empathy') * 16, 'Kann nicht wegsehen'], [c.rel.affection / 7, 'Sorgt sich um diese Person'], [c.rel.debt / 5, 'Will sich revanchieren']],
    run: (c, why, ok) => {
      if (ok === 'failure') { move(c, { affection: -1 }, { affection: -2 }); return `${N(c)} lehnt die Hilfe ab`; }
      move(c, { affection: 2, debt: -8 }, { affection: 6, trust: 7, debt: 18, grievance: -6 });
      mood(c.other, 5, { stress: -7 }); mood(c.me, 2, { selfEsteem: 2 });
      memo(c, c.other, c.me, 'help', `${M(c)} hat ${N(c)} in einer schweren Phase geholfen.`, 55, 50);
      if (c.other.state.stress > 70 || c.other.state.mood < 30) event(c, 'friendship', `${M(c)} steht ${N(c)} bei`, `${say(c, `${M(c)} packt mit an, als ${N(c)} nicht mehr weiterweiß.`, `${M(c)} nimmt ${N(c)} einen großen Teil der Last ab.`)}${echo(c.w, c.me, c.other, 1)}`, 32, 50, why);
      return `Hilft ${N(c)}`;
    },
  }),
  social({
    key: 'social.askAdvice', category: 'bond', cooldown: 10, effort: 0.1, needs: { competence: 10, security: 6, belonging: 6 },
    label: (n) => `${n} um Rat fragen`, when: (c) => c.rel.respect > 55 && c.rel.affection > 0,
    odds: (c) => liking(c.back.affection),
    reasons: (c) => [[(c.rel.respect - 55) / 3, 'Hält viel vom Urteil dieser Person'], [c.me.state.stress / 8 - 4, 'Ist ratlos']],
    run: (c, _w, ok) => {
      if (ok === 'failure') { move(c, { respect: -3, affection: -1 }, {}); return `${N(c)} weiß auch keinen Rat`; }
      move(c, { respect: 2, trust: 3 }, { affection: 2 }); mood(c.me, 2, { stress: -4 });
      c.me.skills.social = clamp(c.me.skills.social + 0.3);
      return `Holt sich Rat bei ${N(c)}`;
    },
  }),
  social({
    key: 'social.praise', category: 'care', cooldown: 6, effort: 0.05, harm: -0.15, needs: { belonging: 6 }, values: { benevolence: 0.4 },
    label: (n) => `${n} loben`, when: (c) => c.rel.affection > -10,
    odds: (c) => 0.75 + t(c.me, 'honesty') * 0.15,
    reasons: (c) => [[t(c.me, 'agreeableness') * 12, 'Sieht das Gute in anderen'], [c.rel.respect / 8 - 6, 'Ist beeindruckt']],
    run: (c, _w, ok) => {
      if (ok === 'failure') { move(c, {}, { trust: -2 }); return `Das Lob an ${N(c)} klingt aufgesetzt`; }
      move(c, { affection: 0.5 }, { affection: 2.5 }); mood(c.other, 2, { selfEsteem: 2 });
      return `Lobt ${N(c)}`;
    },
  }),
  social({
    key: 'social.gift', category: 'care', cooldown: 20, effort: 0.15, values: { benevolence: 0.4 }, needs: { belonging: 10, meaning: 4 },
    label: (n) => `${n} etwas schenken`, when: (c) => c.rel.affection > 20 && c.me.money > 50,
    odds: (c) => liking(c.back.affection),
    reasons: (c) => [[c.rel.affection / 7, 'Will eine Freude machen'], [c.rel.debt / 6, 'Möchte Danke sagen']],
    run: (c, _w, ok) => {
      c.me.money -= Math.min(c.me.money, 40 + c.me.income * 0.02);
      move(c, { debt: -5 }, { affection: ok === 'failure' ? -1 : 4, debt: 8 }); mood(c.other, ok === 'failure' ? 0 : 3);
      return ok === 'failure' ? `Das Geschenk an ${N(c)} kommt nicht gut an` : `Macht ${N(c)} ein Geschenk`;
    },
  }),
  social({
    key: 'social.comfort', category: 'care', cooldown: 4, effort: 0.25, harm: -0.3, values: { benevolence: 0.7 }, needs: { meaning: 10, belonging: 10 },
    label: (n) => `${n} trösten`, when: (c) => c.rel.affection > 5 && (c.other.state.mood < 40 || c.other.state.stress > 70),
    odds: (c) => 0.5 + t(c.me, 'empathy') * 0.35 + c.back.trust / 300,
    reasons: (c) => [[t(c.me, 'empathy') * 18, 'Spürt, wie schlecht es geht'], [c.rel.affection / 6, 'Hängt an dieser Person']],
    run: (c, _w, ok) => {
      if (ok === 'failure') { move(c, {}, { affection: -1 }); return `Findet bei ${N(c)} nicht die richtigen Worte`; }
      move(c, { affection: 2 }, { affection: 5, trust: 5, debt: 8 }); mood(c.other, 7, { stress: -6, loneliness: -6 });
      memo(c, c.other, c.me, 'comfort', `${M(c)} hat ${N(c)} getröstet.`, 50, 40);
      return `Tröstet ${N(c)}`;
    },
  }),
  social({
    key: 'social.lendMoney', category: 'care', cooldown: 30, effort: 0.1, risk: 0.35, harm: -0.25, values: { benevolence: 0.6, safety: -0.3 }, needs: { meaning: 8 },
    label: (n) => `${n} Geld leihen`, when: (c) => c.me.money > 1500 && c.other.money < 300 && c.rel.affection > 20 && !isCouple(c.rel),
    odds: (c) => 0.4 + t(c.other, 'conscientiousness') * 0.3 + t(c.other, 'honesty') * 0.25,
    reasons: (c) => [[c.rel.affection / 6, 'Will nicht zusehen'], [(c.rel.trust - 50) / 4, 'Glaubt an die Rückzahlung'], [-t(c.me, 'conscientiousness') * 6, 'Ist großzügig mit Geld']],
    run: (c, why, ok) => {
      const sum = Math.round(Math.min(c.me.money * 0.2, 1500));
      c.me.money -= sum; c.other.money += sum;
      if (ok === 'failure') {
        move(c, { affection: -8, trust: -18, grievance: 20 }, { debt: 10, affection: -3 });
        memo(c, c.me, c.other, 'betrayal', `${N(c)} hat das geliehene Geld nie zurückgezahlt.`, -50, 50);
        event(c, 'money', `Geld zwischen ${M(c)} und ${N(c)} sorgt für Ärger`, `${M(c)} hat ${N(c)} Geld geliehen und sieht es nicht wieder.`, 35, -40, why);
        return `Verliert geliehenes Geld an ${N(c)}`;
      }
      if (ok === 'success') { c.me.money += sum; c.other.money -= sum; move(c, { trust: 4 }, { affection: 5, trust: 5, debt: 12 }); }
      else move(c, { trust: -4 }, { affection: 3, debt: 25 });
      memo(c, c.other, c.me, 'help', `${M(c)} hat ${N(c)} mit Geld ausgeholfen.`, 55, 45);
      return `Leiht ${N(c)} Geld`;
    },
  }),
  social({
    key: 'social.mentor', category: 'care', cooldown: 12, effort: 0.4, harm: -0.25, values: { benevolence: 0.5, achievement: 0.3 }, needs: { meaning: 16, competence: 10 },
    label: (n) => `${n} fördern`, minAge: 25, when: (c) => c.me.birthWeek + 52 * 8 < c.other.birthWeek && c.rel.affection > 15 && c.me.skills.leadership + c.me.skills.academic > 80,
    odds: (c) => 0.5 + t(c.other, 'openness') * 0.2 + c.back.respect / 300,
    reasons: (c) => [[t(c.me, 'empathy') * 8 + 4, 'Will Wissen weitergeben'], [c.rel.respect / 8 - 6, 'Sieht Potenzial']],
    run: (c, why, ok) => {
      if (ok === 'failure') { move(c, { respect: -3 }, { affection: -2 }); return `${N(c)} will keinen Rat annehmen`; }
      c.other.skills.leadership = clamp(c.other.skills.leadership + 1.5); c.other.skills.academic = clamp(c.other.skills.academic + 0.8);
      move(c, { affection: 3 }, { affection: 4, respect: 6, trust: 4, debt: 10 }); mood(c.other, 3, { selfEsteem: 4 });
      if (c.rel.kind !== 'mentee' && !close(c.rel) && c.rel.affection > 35) {
        c.rel.role = 'mentee'; c.back.role = 'mentor';
        event(c, 'life', `${M(c)} nimmt ${N(c)} unter die Fittiche`, `${M(c)} sieht etwas in ${N(c)} und beginnt, gezielt zu fördern.`, 38, 50, why);
      }
      return `Fördert ${N(c)}`;
    },
  }),
  social({
    key: 'social.apologize', category: 'care', cooldown: 10, effort: 0.35, risk: 0.3, harm: -0.4, values: { fairness: 0.6, benevolence: 0.4 }, needs: { belonging: 12, meaning: 6 }, goals: { reconcile: 0.7 },
    label: (n) => `Sich bei ${n} entschuldigen`, when: (c) => c.back.grievance > 18,
    odds: (c) => 0.3 + t(c.other, 'agreeableness') * 0.3 + c.back.affection / 250 - c.back.grievance / 400 + t(c.me, 'honesty') * 0.1,
    reasons: (c) => [[t(c.me, 'honesty') * 14 + t(c.me, 'empathy') * 10, 'Plagt ein schlechtes Gewissen'], [c.rel.affection / 7, 'Will die Beziehung retten'], [-c.me.state.entitlement / 5, 'Sieht keinen Grund nachzugeben']],
    run: (c, why, ok) => {
      if (ok === 'failure') {
        move(c, { affection: -3 }, { trust: -2 }); mood(c.me, -5, { selfEsteem: -3 });
        return `${N(c)} nimmt die Entschuldigung nicht an`;
      }
      const heal = ok === 'success' ? 1 : 0.5;
      move(c, { affection: 4, grievance: -15 }, { grievance: -c.back.grievance * 0.65 * heal, affection: 8 * heal, trust: 4 * heal });
      mood(c.me, 3, { stress: -4 });
      if (c.back.affection > 10) event(c, 'friendship', `${M(c)} entschuldigt sich bei ${N(c)}`, `${M(c)} bittet ${N(c)} um Verzeihung${ok === 'success' ? ', und es wird angenommen' : ' – ganz vergessen ist noch nichts'}.${echo(c.w, c.other, c.me, -1)}`, 28, 30, why);
      return `Entschuldigt sich bei ${N(c)}`;
    },
  }),
  social({
    key: 'social.reconcile', category: 'bond', cooldown: 26, effort: 0.45, risk: 0.35, harm: -0.4, values: { benevolence: 0.5 }, needs: { belonging: 18, meaning: 10 }, goals: { reconcile: 1 },
    label: (n) => `Sich mit ${n} versöhnen`, when: (c) => (hostile(c.rel) || c.rel.grievance > 30) && c.rel.fear < 40 && (close(c.rel) || !!memoryOf(c.me, c.other, 1) || c.rel.familiarity > 40),
    odds: (c) => 0.25 + t(c.other, 'agreeableness') * 0.25 + c.back.affection / 200 + t(c.me, 'charisma') * 0.1,
    reasons: (c) => [[t(c.me, 'agreeableness') * 14, 'Hält Streit schlecht aus'], [c.me.values.benevolence / 8 - 6, 'Familie und Freundschaft gehen vor'], [-c.rel.grievance / 5, 'Die Verletzung sitzt noch']],
    run: (c, why, ok) => {
      if (ok === 'failure') { move(c, { affection: -3, grievance: 5 }, { affection: -2 }); mood(c.me, -4); return `Die Aussprache mit ${N(c)} scheitert`; }
      const k = ok === 'success' ? 1 : 0.5;
      move(c, { affection: 18 * k, grievance: -30 * k, trust: 8 * k }, { affection: 18 * k, grievance: -30 * k, trust: 8 * k });
      mood(c.me, 7 * k, { stress: -5 }); mood(c.other, 7 * k, { stress: -5 });
      event(c, 'friendship', `${M(c)} und ${N(c)} sprechen sich aus`, `${say(c, `Nach langer Funkstille reden ${M(c)} und ${N(c)} wieder miteinander.`, `${M(c)} und ${N(c)} räumen aus, was zwischen ihnen stand.`)}${echo(c.w, c.me, c.other, -1)}`, ok === 'success' ? 45 : 30, 55, why);
      return `Versöhnt sich mit ${N(c)}`;
    },
  }),
  social({
    key: 'social.reconnect', category: 'bond', cooldown: 30, effort: 0.25, risk: 0.15, needs: { belonging: 16 }, goals: { friendship: 0.7 },
    label: (n) => `Sich wieder bei ${n} melden`, when: (c) => c.w.week - c.rel.lastContact > 20 && c.rel.affection > 10 && c.rel.familiarity > 20,
    odds: (c) => 0.4 + c.back.affection / 150,
    reasons: (c) => [[c.me.state.loneliness / 5 - 6, 'Vermisst alte Vertraute'], [c.rel.affection / 7, 'Denkt gern zurück']],
    run: (c, why, ok) => {
      if (ok === 'failure') { mood(c.me, -3); return `${N(c)} meldet sich nicht zurück`; }
      move(c, { affection: 4 }, { affection: 4 }); mood(c.me, 5, { loneliness: -6 }); mood(c.other, 4, { loneliness: -4 });
      if (c.rel.familiarity > 45) event(c, 'friendship', `${M(c)} meldet sich wieder bei ${N(c)}`, `Nach längerer Zeit nehmen ${M(c)} und ${N(c)} den Faden wieder auf.${echo(c.w, c.me, c.other, 1)}`, 26, 35, why);
      return `Nimmt wieder Kontakt zu ${N(c)} auf`;
    },
  }),
  social({
    key: 'social.defend', category: 'care', cooldown: 6, effort: 0.4, risk: 0.55, harm: -0.5, values: { fairness: 0.9, benevolence: 0.5, safety: -0.3 }, needs: { meaning: 20, esteem: 8 }, goals: { justice: 0.7 },
    label: (n) => `${n} verteidigen`, when: (c) => c.rel.affection > 0 && c.other.memories.some((m) => c.w.week - m.week < 3 && m.valence < -30 && (m.tag === 'bullying' || m.tag === 'humiliation' || m.tag === 'abuse')),
    odds: (c) => 0.45 + t(c.me, 'courage') * 0.25 + edge(c) * 0.2 + c.me.power / 400,
    reasons: (c) => [[t(c.me, 'courage') * 16, 'Hat den Mut, dazwischenzugehen'], [c.me.values.fairness / 5 - 10, 'Erträgt Ungerechtigkeit nicht'], [c.rel.affection / 7, 'Steht zu dieser Person']],
    run: (c, why, ok) => {
      const m = c.other.memories.filter((x) => x.tag === 'bullying' || x.tag === 'humiliation' || x.tag === 'abuse').at(-1);
      const foe = c.w.people[m?.about[0] ?? ''];
      move(c, { affection: 3 }, { affection: 12, trust: 12, debt: 22 });
      mood(c.other, 6, { selfEsteem: 4, loneliness: -6 });
      memo(c, c.other, c.me, 'defended', `${M(c)} hat sich vor ${N(c)} gestellt.`, 65, 60);
      const fr = foe && foe !== c.me ? c.w.relations[`${foe.id}>${c.me.id}`] : undefined;
      if (fr) { fr.affection = clamp(fr.affection - 12, -100); fr.grievance = clamp(fr.grievance + 15); }
      if (ok !== 'failure' && foe) foe.reputation = clamp(foe.reputation - 3);
      else mood(c.me, -5, { stress: 8 });
      event(c, 'conflict', `${M(c)} stellt sich vor ${N(c)}`, `${M(c)} ergreift offen Partei für ${N(c)}${foe ? ` gegen ${foe.firstName}` : ''}${ok === 'failure' ? ' und bekommt dafür selbst den Ärger ab' : ''}.`, 42, 35, why, 156);
      return `Verteidigt ${N(c)}`;
    },
  }),
];
