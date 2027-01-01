/** Kriege, Pandemien, Hunger, Finanzkrisen, Klima und Durchbrüche. */
import { addEvent, clamp, WEEKS, type Ctx, isOld } from '../core';
import type { Globe } from '../types';
import { NOW, type RegionX } from './data';

export type Crisis = Globe['crises'][number];
export type CrisisKind = 'war' | 'pandemic' | 'famine' | 'finance' | 'climate' | 'resistance' | 'aftermath';
export const kindOf = (c: Crisis) => c.key.split(':')[0] as CrisisKind;

// Jahreswahrscheinlichkeiten bei settings.chance = 1
const WAR_RATE = 0.11;
const PANDEMIC_RATE = 0.035;
const FAMINE_RATE = 0.06;
const FINANCE_RATE = 0.07;
const CLIMATE_RATE = 0.07;
const TECH_RATE = 0.08;
// zusätzliche Sterblichkeit pro Jahr bei Stärke 100
const WAR_DEATHS = 0.006;
const PANDEMIC_DEATHS = 0.004;
const PANDEMIC_OLD = 0.02;
const FAMINE_DEATHS = 0.006;

const regions = (g: Globe) => g.regions as RegionX[];

export function addCrisis(c: Ctx, kind: CrisisKind, label: string, severity: number, weeks: number, regionKeys: string[]): Crisis {
  const cr = { key: `${kind}:${c.w.nextId++}`, label, severity: Math.round(clamp(severity, 1, 100)), until: c.w.week + Math.round(weeks), regionKeys };
  c.w.globe.crises.push(cr);
  return cr;
}
const news = (c: Ctx, title: string, text: string, importance: number, valence: number, who: string[] = []) =>
  addEvent(c.w, { kind: 'society', title, text, who, importance, valence });

const ENDINGS: Record<CrisisKind, string> = { war: 'Die Waffen schweigen', pandemic: 'Die Seuche klingt ab', famine: 'Die Hungersnot endet', finance: 'Die Finanzmärkte erholen sich', climate: '', resistance: '', aftermath: '' };

function spawn(c: Ctx, year: number): void {
  const { w, rng } = c;
  if (isOld(w)) return; // Weltnachrichten von heute passen nicht in eine vormoderne Welt
  const g = w.globe;
  const rs = regions(g);
  const chance = w.settings.chance;
  if (chance <= 0) return;
  const has = (k: CrisisKind) => g.crises.some((x) => kindOf(x) === k);
  const heat = 0.4 + g.tension / 58;
  if (g.crises.filter((x) => kindOf(x) === 'war').length < 2 && rng.yearly(WAR_RATE * heat * chance)) {
    const r = rng.weighted(rs, (x) => Math.max(5, 100 - x.stability) ** 2)!;
    const sev = clamp(rng.normal(40 + g.tension * 0.25, 18), 12, 100);
    const label = `Krieg in ${r.name}`;
    addCrisis(c, 'war', label, sev, rng.range(1, 5) * WEEKS, [r.key]);
    news(c, label, rng.pick([`In ${r.name} bricht ein Krieg aus. Millionen sind auf der Flucht.`, `Ein Grenzkonflikt in ${r.name} eskaliert zum offenen Krieg.`]), 40 + sev * 0.35, -70);
    g.tension = clamp(g.tension + sev * 0.15);
  }
  if (!has('pandemic') && rng.yearly(PANDEMIC_RATE * chance)) {
    const sev = clamp(rng.normal(year < 1900 ? 60 : 38, 20), 10, 100);
    const label = year < 1900 ? rng.pick(['Die Pest zieht um die Welt', 'Eine Seuche breitet sich aus']) : 'Weltweite Pandemie';
    addCrisis(c, 'pandemic', label, sev, rng.range(1, 3) * WEEKS, rs.map((r) => r.key));
    news(c, label, sev > 55 ? 'Eine neue Krankheit verbreitet sich rasend schnell, Krankenhäuser und Städte sind überfordert.' : 'Ein neuer Erreger erreicht alle Kontinente, viele Länder schränken das Leben ein.', 45 + sev * 0.35, -65);
  }
  const poor = rs.filter((r) => r.stability < 50 || r.wealth < 3000);
  if (!has('famine') && poor.length && rng.yearly(FAMINE_RATE * chance * (1 + Math.max(0, g.warming - 1.5) * 0.5))) {
    const r = rng.weighted(poor, (x) => 100 - x.stability + x.war)!;
    const sev = clamp(rng.normal(42, 18), 12, 95);
    addCrisis(c, 'famine', `Hungersnot in ${r.name}`, sev, rng.range(1, 2.5) * WEEKS, [r.key]);
    news(c, `Hungersnot in ${r.name}`, `Missernten und zerstörte Versorgung lassen in ${r.name} Millionen hungern.`, 38 + sev * 0.25, -65);
  }
  if (year >= 1850 && !has('finance') && rng.yearly(FINANCE_RATE * chance)) {
    const sev = clamp(rng.normal(45, 20), 15, 100);
    addCrisis(c, 'finance', 'Weltfinanzkrise', sev, rng.range(1, 3) * WEEKS, rs.map((r) => r.key));
    news(c, 'Finanzkrise erschüttert die Welt', 'Börsen stürzen ab, Banken wanken und weltweit gehen Arbeitsplätze verloren.', 40 + sev * 0.25, -55);
  }
  if (g.warming > 1 && rng.yearly(CLIMATE_RATE * chance * (g.warming - 0.5))) {
    const r = rng.pick(rs);
    const what = rng.pick(['Dürre', 'Flut', 'Hitzewelle', 'Wirbelsturm-Serie']);
    const sev = clamp(rng.normal(20 + g.warming * 14, 12), 10, 90);
    addCrisis(c, 'climate', `${what} in ${r.name}`, sev, rng.range(0.3, 1.2) * WEEKS, [r.key]);
    r.stability = clamp(r.stability - sev * 0.1);
    if (sev > 55) news(c, `${what} verwüstet Teile von ${r.name}`, `Eine ${what} macht in ${r.name} ganze Landstriche unbewohnbar.`, 45, -50);
  }
  if (year >= 1400 && rng.yearly(TECH_RATE * chance)) {
    const finds: [string, string][] = year < 1900
      ? [['Eine Erfindung verändert das Handwerk', 'Neue Maschinen erledigen, wofür früher viele Hände nötig waren.'], ['Neue Wege über die Meere', 'Bessere Schiffe und Karten verbinden ferne Länder.']]
      : [['Durchbruch in der künstlichen Intelligenz', 'Neue Systeme übernehmen Forschung und Planung in ungeahntem Tempo.'], ['Durchbruch in der Medizin', 'Eine neue Therapie heilt Krankheiten, die lange als unheilbar galten.'], ['Energie wird billig', 'Eine neue Technik liefert sauberen Strom zu einem Bruchteil der bisherigen Kosten.'], ['Neue Saaten, volle Speicher', 'Robuste Pflanzen sichern Ernten auch in Dürrejahren.']];
    const [title, text] = rng.pick(finds);
    g.technology *= 1 + rng.range(0.04, 0.12);
    if (title.includes('Medizin')) for (const r of rs) r.lifeExpectancy += 0.8;
    news(c, title, text, 48, 40);
  }
}

/** Laufende Krisen abarbeiten, neue würfeln. Liefert die zusätzliche Sterblichkeit je Region. */
export function crisisTick(c: Ctx, year: number): Map<string, { all: number; old: number }> {
  const { w } = c;
  const g = w.globe;
  spawn(c, year);
  const dt = 1 / WEEKS;
  const extra = new Map<string, { all: number; old: number }>();
  const add = (key: string, all: number, old = 0) => {
    const e = extra.get(key) ?? { all: 0, old: 0 };
    e.all += all; e.old += old; extra.set(key, e);
  };
  const medicine = year >= NOW ? 100 / Math.max(100, g.technology) : 1;
  const keep: Crisis[] = [];
  for (const cr of g.crises) {
    const kind = kindOf(cr);
    const s = cr.severity / 100;
    if (w.week >= cr.until) {
      if (ENDINGS[kind] && cr.severity >= 30) news(c, ENDINGS[kind], `${cr.label}: Das Schlimmste ist überstanden, der Wiederaufbau beginnt.`, 35, 35);
      continue;
    }
    keep.push(cr);
    for (const r of regions(g)) {
      if (!cr.regionKeys.includes(r.key)) continue;
      if (kind === 'war') { r.war = Math.max(r.war, cr.severity); r.stability = clamp(r.stability - s * 14 * dt); r.wealth *= 1 - s * 0.07 * dt; add(r.key, s * s * WAR_DEATHS); }
      else if (kind === 'pandemic') { add(r.key, s * s * PANDEMIC_DEATHS * medicine, s * s * PANDEMIC_OLD * medicine); r.stability = clamp(r.stability - s * 4 * dt); r.wealth *= 1 - s * 0.03 * dt; }
      else if (kind === 'famine') { add(r.key, s * s * FAMINE_DEATHS * medicine); r.stability = clamp(r.stability - s * 9 * dt); }
      else if (kind === 'finance') { r.wealth *= 1 - s * 0.06 * dt; r.stability = clamp(r.stability - s * 5 * dt); }
      else if (kind === 'resistance') r.stability = clamp(r.stability - s * 10 * dt);
    }
  }
  g.crises = keep;
  return extra;
}
