/** Synthetische Welt nur für Demo und Tests: 12 Personen, 20 Jahre. Keine Engine. */
import { Rng, clamp, ensureRel } from '../engine/core';
import { computeMight, createGlobe, globeTick } from '../engine/globe/index';
import { NEEDS, SKILLS, STATES, TRAITS, UNLIMITED_MIGHT, VALUES, type PowerSource, type Occupation, type Person, type World } from '../engine/types';

const FIRST = ['Mara', 'Viktor', 'Lena', 'Jonas', 'Aylin', 'Paul', 'Greta', 'Emil', 'Sofia', 'Noah', 'Helga', 'Deniz'];
const LAST = ['Berger', 'Kron', 'Weiß', 'Adler', 'Demir', 'Fuchs', 'Berger', 'Adler', 'Rossi', 'Kron', 'Weiß', 'Yilmaz'];
/** Besondere Machtquellen für einige Figuren, damit die Skala weit reicht. */
const DEMO_POWERS: Record<number, { kind: PowerSource['kind']; label: string; might: number }> = {
  1: { kind: 'machines', label: 'Tausende gehorsame Kampfroboter', might: 60000 },
  6: { kind: 'supernatural', label: 'Herrin der Zeit', might: UNLIMITED_MIGHT },
  8: { kind: 'supernatural', label: 'Gedankenkontrolle', might: 1.4e10 },
  3: { kind: 'army', label: 'Private Schutztruppe', might: 900 },
};
const AGES = [14, 52, 34, 29, 41, 8, 63, 19, 25, 3, 74, 46];

export function demoWorld(years = 20, count = 12): World {
  const weeks = years * 52;
  const w: World = {
    version: 1, id: `demo-${years}-${count}`, name: 'Demo', description: '', createdAt: '', updatedAt: '', seed: 7, rng: 7, week: 0, startYear: 2027,
    settings: { chance: 1, newcomers: true, maxPeople: 40 }, economy: { phase: 'normal', phaseUntil: 99, unemployment: 6, inflation: 2, priceIndex: 1 },
    people: {}, order: [], relations: {}, orgs: {}, events: [], nextId: 1, history: [],
    globe: createGlobe(2027), controlledId: null, scene: [],
  };
  // Weltverlauf zuerst, damit Machtzahlen gegen die aktuelle Bevölkerung stehen.
  for (let wk = 1; wk <= weeks; wk++) { w.week = wk; globeTick({ w, rng: new Rng(w) }); }
  const r = new Rng(w);
  const rec = <K extends string>(keys: readonly K[], f: () => number) => Object.fromEntries(keys.map((k) => [k, f()])) as Record<K, number>;
  const occAt = (age: number, ruler: boolean): Occupation => (age < 6 ? 'infant' : age < 19 ? 'pupil' : ruler ? 'ruler' : age < 24 ? 'student' : age < 66 ? 'employed' : 'retired');
  for (let i = 0; i < count; i++) {
    const id = `p${i}`;
    const startAge = AGES[i % AGES.length]!;
    const first = FIRST[i % FIRST.length]!;
    const female = [0, 2, 4, 6, 8, 10].includes(i % 12);
    const ruler = i === 1;
    const dies = i === 10 ? 11 * 52 : null;
    const p: Person = {
      id, name: `${first} ${LAST[i % LAST.length]}${i >= 12 ? ' II' : ''}`, firstName: first, gender: i === 11 ? 'diverse' : female ? 'female' : 'male', birthWeek: -startAge * 52 - r.int(0, 50),
      origin: 'user', bio: '', seed: 1000 + i * 7919, color: i, alive: !dies, death: dies ? { week: dies, cause: 'Herzleiden' } : null,
      traits: rec(TRAITS, () => r.int(20, 85)), state: rec(STATES, () => r.int(15, 80)), needs: rec(NEEDS, () => r.int(12, 95)), values: rec(VALUES, () => r.int(20, 85)), skills: rec(SKILLS, () => r.int(10, 80)),
      power: ruler ? 92 : r.int(8, 65), basePower: ruler ? 70 : 20, might: { total: 1, parts: [] },
      powers: DEMO_POWERS[i] ? [{ ...DEMO_POWERS[i]!, id: `m${i}`, reliability: 90, sinceWeek: 0 }] : [], reputation: r.int(20, 80), money: r.int(-2000, 90000), income: 2000, expenses: 1500,
      occupation: 'employed', job: ruler ? { title: 'Konzernchef', field: 'business', orgId: null, level: 5, salary: 20000, performance: 60, satisfaction: 60, sinceWeek: 0, hours: 55 } : null,
      education: { level: 'middle', track: startAge + years < 19 || startAge < 19 ? 'upper' : null, field: null, grade: r.range(1.3, 4.2), year: 8, progress: 40, orgId: null, finalGrade: null },
      orgIds: [], conditions: [], partnerId: null, parentIds: [], childIds: [], orientation: 'hetero', pregnancy: null, prisonUntil: null,
      goals: [], memories: [], decisions: [], habits: {}, flags: {}, history: [],
    };
    const end = dies ?? weeks;
    let mood = p.state.mood; let stress = p.state.stress; let power = ruler ? 55 : p.power; let money = p.money; let health = 85; let grade: number = p.education.grade;
    for (let wk = 0; wk <= end; wk += 4) {
      const age = (wk - p.birthWeek) / 52;
      mood = clamp(mood + r.normal(0, 4) + (55 - mood) * 0.05); stress = clamp(stress + r.normal(0, 4) + (45 - stress) * 0.05);
      power = clamp(power + r.normal(ruler ? 0.2 : 0, 1.6)); money += r.normal(ruler ? 2500 : 250, 900); health = clamp(health - 0.06 + r.normal(0, 1));
      grade = clamp(grade + r.normal(0, 0.08), 1, 6);
      let occ = occAt(age, ruler);
      if (i === 3 && wk > 200 && wk < 330) occ = 'unemployed';
      if (i === 11 && wk > 500 && wk < 640) occ = 'prisoner';
      const partner = (i === 2 && wk > 150 && wk < 700) ? 'p3' : (i === 3 && wk > 150 && wk < 700) ? 'p2' : i === 4 && wk > 300 ? 'p8' : i === 8 && wk > 300 ? 'p4' : null;
      p.history.push({
        week: wk, mood, stress, health, power, reputation: p.reputation, money, income: 2000, selfEsteem: clamp(mood + 5), loneliness: clamp(70 - mood), entitlement: ruler ? clamp(power - 15) : 20,
        resentment: p.state.resentment, grade: occ === 'pupil' ? grade : null, occupation: occ, partnerId: partner && Number(partner.slice(1)) < count ? partner : null,
      });
    }
    const s = p.history[p.history.length - 1]!;
    p.occupation = s.occupation; p.partnerId = s.partnerId; p.power = s.power; p.money = s.money;
    p.state.mood = s.mood; p.state.stress = s.stress; p.state.health = s.health; p.state.entitlement = s.entitlement; p.education.grade = grade;
    if (s.occupation !== 'pupil') p.education.track = null;
    w.people[id] = p; w.order.push(id);
  }
  const tie = (a: string, b: string, kind: Parameters<typeof ensureRel>[3], aff: number, fear = 0, fam = 60) => {
    if (!w.people[a] || !w.people[b]) return;
    ensureRel(w, a, b, kind, { affection: aff, familiarity: fam, fear });
    w.relations[`${b}>${a}`]!.affection = aff * 0.8; w.relations[`${b}>${a}`]!.familiarity = fam;
  };
  tie('p0', 'p1', 'parent', -55, 70, 85); tie('p0', 'p2', 'parent', 70, 0, 90); tie('p1', 'p2', 'ex', -40); tie('p2', 'p3', 'partner', 75, 0, 80);
  tie('p3', 'p1', 'boss', -30, 55); tie('p4', 'p1', 'boss', -65, 45); tie('p4', 'p8', 'spouse', 80, 0, 90); tie('p5', 'p4', 'parent', 85, 0, 90);
  tie('p6', 'p1', 'child', 35); tie('p7', 'p0', 'friend', 60); tie('p7', 'p3', 'rival', -35); tie('p8', 'p2', 'bestFriend', 70, 0, 75);
  tie('p9', 'p8', 'parent', 80, 0, 90); tie('p10', 'p6', 'friend', 55); tie('p11', 'p1', 'enemy', -80, 20); tie('p11', 'p7', 'acquaintance', 15, 0, 25);
  for (let i = 12; i < count; i++) { tie(`p${i}`, `p${r.int(0, i - 1)}`, 'friend', r.int(-60, 70), 0, r.int(20, 80)); tie(`p${i}`, `p${r.int(0, i - 1)}`, 'acquaintance', r.int(-30, 40), 0, r.int(15, 50)); }
  for (const id of w.order) {
    const p = w.people[id]!;
    p.might = computeMight(w, p);
    p.history.forEach((s, i) => { s.might = Math.min(UNLIMITED_MIGHT, p.might.total * (0.35 + (0.65 * (i + 1)) / p.history.length)); });
  }
  const ev = (week: number, who: string[], title: string, importance: number, valence: number) => {
    if (week <= weeks && w.people[who[0]!]) w.events.push({ id: w.nextId++, week, kind: 'life', title, text: title, who, importance, valence });
  };
  ev(100, ['p1'], 'Viktor übernimmt den Konzern', 80, 60); ev(150, ['p2', 'p3'], 'Lena und Jonas werden ein Paar', 65, 70); ev(200, ['p3'], 'Jonas verliert die Stelle', 70, -60);
  ev(310, ['p0'], 'Mara besteht das Abitur', 72, 80); ev(520, ['p11', 'p1'], 'Deniz wird verhaftet', 88, -80); ev(572, ['p10'], 'Helga stirbt', 90, -90);
  ev(700, ['p2', 'p3'], 'Lena verlässt Jonas', 75, -55); ev(820, ['p4'], 'Aylin kündigt und gründet', 62, 30);
  for (let y = 0; y <= years; y++) w.history.push({ week: y * 52, avgMood: 55 + r.normal(0, 6), avgStress: 42 + r.normal(0, 6), avgMoney: 20000 + y * 2600 + r.normal(0, 2000), alive: y < 11 ? count : count - 1, powerGini: 0.3 + y * 0.008 + r.normal(0, 0.02), conflict: Math.max(0, Math.round(r.normal(5, 3))) });
  return w;
}
