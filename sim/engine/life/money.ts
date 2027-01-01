/** Geld: Einnahmen, Lebenshaltung, Sparen, Schulden, Erbe. Beträge in heutiger Kaufkraft; p.income/expenses je Monat. */
import { addEvent, age, clamp, cooldown, euro, WEEKS, type Ctx } from '../core';
import type { Person, World } from '../types';
import { childrenOf, feel, flag, gen, household, minorKids, parentsOf, siblingsOf, until } from './util';

const KINDERGELD = 255;
const CHILD_COST = 520; // je Kind und Monat, wird im Haushalt geteilt
const LIVE_ALONE = 1150;
const LIVE_SHARED = 850; // je Partner im gemeinsamen Haushalt
const LIVE_HOME = 280; // noch bei den Eltern
const BENEFIT = 1060; // Bürgergeld samt Miete
const WEALTH_SPEND = 0.003; // Anteil des Vermögens, der monatlich zusätzlich ausgegeben wird
const DEBT_INTEREST = 0.006; // je Monat
const BANKRUPT_AT = -45000;

export function incomeOf(w: World, p: Person): number {
  const a = age(w, p);
  const kids = minorKids(w, p).length;
  const perParent = kids ? (KINDERGELD * kids) / (household(w, p) ? 2 : 1) : 0;
  switch (p.occupation) {
    case 'infant': return 0;
    case 'pupil': return a >= 14 ? Math.round(30 + (a - 14) * 25) : a >= 6 ? 15 : 0;
    case 'prisoner': return 60;
    case 'student': return (p.flags['life.ownHome'] ? 1050 : 450) + perParent;
    case 'retired': return (p.flags['life.pension'] ??= 1350) + perParent;
    case 'unemployed': {
      const alg = until(w, p, 'life.alg') ? flag(p, 'life.lastSalary') * 0.6 : 0;
      return Math.max(alg, a >= 18 ? (household(w, p) && (household(w, p)!.income > 2500) ? 0 : BENEFIT) : 0) + perParent;
    }
    case 'homemaker': return perParent;
    default: return (p.job?.salary ?? 0) + perParent + (p.job && flag(p, 'life.sidejob') > w.week ? 450 : 0);
  }
}

/** Monatliche Ausgaben; Lebensstil richtet sich nach Charakter, Einkommen und Vermögen. */
export function expensesOf(w: World, p: Person, income: number): number {
  const a = age(w, p);
  if (a < 18) return a >= 14 ? Math.round(income * 0.7) : Math.round(income * 0.5);
  if (p.occupation === 'prisoner') return 40;
  const hh = household(w, p);
  const base = p.flags['life.ownHome'] ? (hh ? LIVE_SHARED : LIVE_ALONE) : LIVE_HOME;
  const kids = minorKids(w, p).length * (hh ? CHILD_COST / 2 : CHILD_COST * 0.8);
  const t = p.traits;
  let share = 0.8 + (t.impulsivity - 50) * 0.0028 - (t.conscientiousness - 50) * 0.0026 - (p.values.safety - 50) * 0.0012 + (p.values.pleasure - 50) * 0.0015 + p.state.addiction * 0.0025;
  if (until(w, p, 'life.frugal')) share -= 0.25;
  share = clamp(share, 0.45, 1.12);
  if (income > 8000) share *= 0.85;
  const free = income - base - kids;
  const lifestyle = Math.max(0, free) * share;
  const price = 1 + clamp(w.economy.inflation - 2, 0, 8) * 0.012;
  return Math.round((base * price + kids + lifestyle + Math.max(0, p.money) * WEALTH_SPEND));
}

export function moneyTick(c: Ctx, p: Person): void {
  const { w } = c;
  p.income = Math.round(incomeOf(w, p));
  p.expenses = expensesOf(w, p, p.income);
  if (w.week % 4 !== p.seed % 4) return;
  const month = 12 / 13; // 13 Vierwochenblöcke je Jahr
  p.money += (p.income - p.expenses) * month;
  if (age(w, p) < 18) return;
  if (p.money < 0) {
    p.money *= 1 + DEBT_INTEREST * month;
    feel(p, { stress: p.money < -8000 ? 2.4 : 1 });
    if (p.money < BANKRUPT_AT && p.income < 4000 && cooldown(w, p, 'life.insolvent', 7 * WEEKS)) {
      addEvent(w, { kind: 'money', title: `${p.firstName} meldet Privatinsolvenz an`, text: `Die Schulden von ${euro(-p.money)} sind nicht mehr zu stemmen. Nun folgen Jahre am Existenzminimum.`, who: [p.id], importance: 66, valence: -65 });
      p.money = 0; p.reputation = clamp(p.reputation - 10);
      p.flags['life.frugal'] = w.week + 3 * WEEKS;
    } else if (p.money < -10000 && cooldown(w, p, 'life.debtWarn', 2 * WEEKS)) {
      addEvent(w, { kind: 'money', title: `${p.firstName} versinkt in Schulden`, text: `Mahnungen stapeln sich, ${euro(-p.money)} stehen offen.`, who: [p.id], importance: 46, valence: -55 });
    }
    // Schulden zwingen zum Sparen
    if (p.money < -3000 && !until(w, p, 'life.frugal') && c.rng.chance(0.1 + p.traits.conscientiousness / 300)) p.flags['life.frugal'] = w.week + WEEKS;
  }
  if (p.money > 0 && p.money < 500 && p.income < p.expenses) feel(p, { stress: 1 });
  p.money = Math.max(-200000, Math.min(5e8, p.money));
}

/** Nachlass verteilen: Partner die Hälfte, Kinder den Rest; sonst Eltern und Geschwister. Schulden verfallen. */
export function inherit(c: Ctx, dead: Person): void {
  const { w } = c;
  const estate = Math.round(Math.max(0, dead.money) * 0.92);
  dead.money = 0;
  if (estate < 500) return;
  const spouse = dead.partnerId ? w.people[dead.partnerId] : undefined;
  const kids = childrenOf(w, dead);
  const shares: [Person, number][] = [];
  if (spouse?.alive) { shares.push([spouse, kids.length ? 0.5 : 1]); for (const k of kids) shares.push([k, 0.5 / kids.length]); }
  else if (kids.length) for (const k of kids) shares.push([k, 1 / kids.length]);
  else { const h = [...parentsOf(w, dead), ...siblingsOf(w, dead)]; for (const q of h) shares.push([q, 1 / h.length]); }
  for (const [q, s] of shares) {
    const sum = Math.round(estate * s);
    q.money += sum;
    if (sum >= 5000) addEvent(w, { kind: 'money', title: `${q.firstName} erbt`, text: `Aus ${gen(dead.firstName)} Nachlass gehen ${euro(sum)} an ${q.firstName}. Freude will dabei kaum aufkommen.`, who: [q.id, dead.id], importance: sum > 100000 ? 58 : 34, valence: 15 });
  }
}
