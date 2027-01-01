/** Statistische Plausibilität über mehrere Seeds und Szenarien. */
import { describe, expect, it } from 'vitest';
import { age, beyondLaw, createWorld, living, parseWorldText, run } from '../engine/index';
import { SCENARIOS } from '../ui/scenarios';
import type { World } from '../engine/types';

const scenario = (i: number, seed: number) => createWorld(parseWorldText((SCENARIOS as { text: string }[])[i]!.text, seed), seed);
const story = (text: string, seed = 7) => createWorld(parseWorldText(text, seed), seed);
const count = (ws: World[], re: RegExp) => ws.reduce((n, w) => n + w.events.filter((e) => re.test(e.title)).length, 0);

const kingdom = [1, 2, 3].map((s) => scenario(3, s));
const modern = [1, 2, 3].map((s) => scenario(0, s));
const firstYear = kingdom.map((w) => { run(w, 52); return { w, ruler: w.people[w.order[0]!]!.occupation, events: w.events.slice() }; });
for (const w of kingdom) run(w, 52 * 9);
for (const w of modern) run(w, 52 * 15);

describe('Epoche', () => {
  it('erkennt vormoderne und moderne Welten', () => {
    expect(kingdom[0]!.era).toBe('premodern');
    expect(modern[0]!.era).toBe('modern');
    expect(story('Viktor ist 60, Diktator eines Landes. Er hat ein Smartphone und eine Partei.').era).toBe('modern');
  });
  it('kennt im Königreich keine heutigen Berufe, Abschlüsse oder Scheidungen', () => {
    for (const w of kingdom) {
      const jobs = Object.values(w.people).map((p) => p.job?.title ?? '').join(' ');
      expect(jobs).not.toMatch(/Flugbegleit|informatik|Stadtrat|Stadträtin|Callcenter|Software|Azubi/i);
      expect(w.events.map((e) => e.title).join(' ')).not.toMatch(/Abitur|Studium|scheiden/);
    }
  });
});

describe('Tempo und Wiederholung', () => {
  it('stürzt einen unkontrollierten König nicht im ersten Jahr und scheidet nicht sofort', () => {
    for (const f of firstYear) expect(f.ruler).toBe('ruler');
    expect(firstYear.flatMap((f) => f.events).filter((e) => /gestürzt|scheiden/.test(e.title))).toHaveLength(0);
  });
  it('macht aus derselben Schlagzeile nicht immer wieder einen Wendepunkt', () => {
    for (const w of [...kingdom, ...modern]) {
      const seen = new Map<string, number>();
      for (const e of w.events) if (e.importance >= 50 && e.who.length && !['death', 'birth', 'society'].includes(e.kind)) seen.set(`${e.who[0]}|${e.title}`, (seen.get(`${e.who[0]}|${e.title}`) ?? 0) + 1);
      expect(Math.max(0, ...seen.values())).toBeLessThanOrEqual(3);
    }
  });
  it('heiratet in modernen Welten selten unter 22', () => {
    const ages = modern.flatMap((w) => w.events.filter((e) => / heiraten$/.test(e.title)).map((e) => Math.min(...e.who.map((id) => (e.week - w.people[id]!.birthWeek) / 52))));
    expect(ages.length).toBeGreaterThan(0);
    expect(ages.filter((a) => a < 22).length).toBeLessThanOrEqual(ages.length * 0.1);
    expect(ages.reduce((a, b) => a + b, 0) / ages.length).toBeGreaterThan(24);
  });
});

describe('Fähigkeiten und Alter', () => {
  it('lässt kluge, fleißige Menschen selten abbrechen', () => {
    for (const w of modern) {
      const jonas = Object.values(w.people).find((p) => p.name === 'Jonas Weber')!;
      expect(w.events.filter((e) => e.who[0] === jonas.id && /bricht .* ab/.test(e.title)).length).toBeLessThanOrEqual(1);
      expect(jonas.job?.title ?? '').not.toMatch(/^(Verkäufer|Bäcker|Reinigungskraft)/);
    }
  });
  it('gibt Kindern wenig Macht', () => {
    const w = story('Anna ist 34 und Lehrerin. Paul ist 6 Jahre alt, der Sohn von Anna.');
    run(w, 52);
    const paul = living(w).find((p) => p.firstName === 'Paul')!;
    expect(age(w, paul)).toBeLessThan(8);
    expect(paul.power).toBeLessThan(20);
  });
});

describe('Extremfälle', () => {
  it('gibt dem Herrn einer Roboterarmee eine eigene Rolle, und die Welt reagiert', () => {
    const w = story('Max hat tausende Roboter, die alles töten können und ihm gehorchen. Er ist größenwahnsinnig.');
    const max = w.people[w.order[0]!]!;
    expect(max.job?.title).toMatch(/Machthaber/);
    run(w, 52 * 8);
    expect(max.might.total).toBeGreaterThan(1e4);
    expect(count([w], /Sorge auf Max|Bündnis gegen|Widerstand gegen/)).toBeGreaterThan(0);
    expect(max.decisions.every((d) => !/Überstunden/.test(d.label))).toBe(true);
    expect(w.globe.population).toBeGreaterThan(7e9);
    expect(w.globe.population).toBeLessThan(11e9);
  });
  it('lässt gütige Allmacht schützen', () => {
    const w = story('Lia ist gottgleich und unendlich mächtig, aber gütig.');
    const lia = w.people[w.order[0]!]!;
    expect(lia.job?.title).toMatch(/Wohltäter/);
    run(w, 52 * 5);
    expect(lia.alive).toBe(true);
    expect(count([w], /Hoffnung auf|rettet|Blutvergießen|Dorf/)).toBeGreaterThan(0);
  });
  it('übersteht eine Person allein lange Zeit', () => {
    const w = story('Ida ist 30 und lebt allein.');
    run(w, 52 * 30);
    for (const p of Object.values(w.people)) expect(Number.isFinite(p.money + p.power + p.might.total + p.state.mood)).toBe(true);
  });
});

describe('Streitmacht steht über dem Gesetz', () => {
  it('wer tausende gehorsame Roboter hat, wird nicht einfach verhaftet oder abgesetzt', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const w = createWorld(parseWorldText('Max ist 30 und hat tausende Roboter, die alles töten können und ihm gehorchen. Er ist größenwahnsinnig. Nina ist 29, sehr klug, seine Schwester, arm und hat Angst vor ihm.', seed), seed);
      const max = Object.values(w.people).find((p) => p.firstName === 'Max')!;
      for (let i = 0; i < 5 * 52; i++) {
        run(w, 1);
        if (beyondLaw(max)) expect(max.occupation, `Seed ${seed}, Woche ${w.week}`).not.toBe('prisoner');
      }
    }
  });
});
