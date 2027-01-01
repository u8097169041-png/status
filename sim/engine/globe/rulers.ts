/** Was Menschen mit Machtzahlen in Millionenhöhe mit der Welt machen – und wie sie sich wehrt. */
import { addEvent, clamp, cooldown, living, shift, WEEKS, type Ctx } from '../core';
import type { Person, World } from '../types';
import { addCrisis, kindOf } from './crises';

const GLOBAL_MIGHT = 1e6; // ab hier verändert jemand die Weltlage
const SPAN = 4; // Wochen zwischen zwei Auswertungen
const TENSION_PER_WEIGHT = 1.4; // je Auswertung bei ganz finsterem Charakter
const STABILITY_PER_WEIGHT = 0.5;
const RESIST_RATE = 0.5; // Widerstandswellen pro Jahr gegen einen Weltherrscher

/** -1 rücksichtslos .. 1 gewissenhaft */
export function conscienceOf(p: Person): number {
  const t = (p.traits.honesty + p.traits.empathy + p.values.fairness + p.values.benevolence) / 4;
  return clamp((t - 50) / 35 - Math.max(0, p.state.entitlement - 35) / 60, -1, 1);
}
const WORLD_TITLE = /welt|erde|menschheit|planet/i;
/** Laut Entwurf oder Nutzer Herrscher über die ganze Welt. */
export const claimsWorld = (p: Person) => p.occupation === 'ruler' && WORLD_TITLE.test(`${p.job?.title ?? ''} ${p.powers.map((x) => x.label).join(' ')}`);
function wantsRule(w: World, p: Person): boolean {
  if (p.prisonUntil !== null) return false;
  if (claimsWorld(p)) return true;
  if (p.might.total <= w.globe.population) return false;
  if (p.occupation === 'ruler') return true;
  if (conscienceOf(p) > 0.15) return false; // wer gütig ist, greift nicht nach der Herrschaft
  return p.state.entitlement >= 50 || p.values.power >= 60 || p.goals.some((g) => g.status === 'active' && (g.kind === 'gainPower' || g.kind === 'keepPower'));
}

function updateRuler(c: Ctx, people: Person[]): void {
  const { w } = c;
  const g = w.globe;
  const old = g.rulerId ? w.people[g.rulerId] : null;
  if (old && old.alive && old.prisonUntil === null && (wantsRule(w, old) || old.might.total > w.globe.population)) return;
  const next = people.filter((p) => wantsRule(w, p)).sort((a, b) => b.might.total - a.might.total)[0] ?? null;
  if (old && !next) addEvent(w, { kind: 'society', title: 'Die Weltherrschaft endet', text: `Die Herrschaft von ${old.name} über die Menschheit ist vorbei. Überall wird um eine neue Ordnung gerungen.`, who: [old.id], importance: 90, valence: 20 });
  g.rulerId = next?.id ?? null;
  if (next) {
    const good = conscienceOf(next) > 0.15;
    addEvent(w, { kind: 'society', title: `${next.name} beherrscht die Welt`, text: good ? `Niemand kann sich ${next.name} entgegenstellen. Viele hoffen, dass diese Macht allen nützt.` : `Niemand kann sich ${next.name} entgegenstellen. Regierungen beugen sich, die Angst geht um.`, who: [next.id], importance: 95, valence: good ? 10 : -70 });
  }
}

const NOTICED_MIGHT = 1e4; // eigene Streitmacht dieser Größe bleibt nicht unbemerkt
/** Eigene Armeen, Maschinen oder Kräfte fallen auf: Sorge bei Rücksichtslosen, Hoffnung bei Gütigen. */
function noticed(c: Ctx): void {
  const { w, rng } = c;
  for (const p of living(w)) {
    let own = 0;
    for (const s of p.powers) own += s.might;
    if (own < NOTICED_MIGHT || !rng.chance((0.5 * SPAN) / WEEKS)) continue;
    const good = conscienceOf(p) > 0.15;
    const first = !p.flags['globe.noticed'];
    p.flags['globe.noticed'] = (p.flags['globe.noticed'] ?? 0) + 1;
    if (good) p.reputation = clamp(p.reputation + 4);
    else { p.reputation = clamp(p.reputation - 5); w.globe.tension = clamp(w.globe.tension + 2); shift(p, 'stress', 5); }
    const third = p.flags['globe.noticed'] === 3;
    addEvent(w, {
      kind: 'society', who: [p.id], importance: first || third ? 66 : 24, valence: good ? 35 : -40,
      title: good ? `Hoffnung auf ${p.name}` : third ? `Bündnis gegen ${p.name}` : `Die Welt blickt mit Sorge auf ${p.name}`,
      text: good ? `Es spricht sich herum, was ${p.name} vermag und wofür: Immer mehr Menschen bitten um Schutz.` : third ? `Regierungen schließen sich zusammen, um ${p.name} einzudämmen.` : `Behörden und Nachrichtendienste beobachten ${p.name}: Niemand weiß, was mit dieser Streitmacht geschehen soll.`,
    });
  }
}
export function rulerTick(c: Ctx): void {
  const { w, rng } = c;
  if (w.week % SPAN !== 0) return;
  noticed(c);
  const g = w.globe;
  const strong = living(w).filter((p) => p.might.total >= GLOBAL_MIGHT || claimsWorld(p));
  updateRuler(c, strong);
  for (const p of strong) {
    const weight = clamp(Math.log10(Math.max(1, p.might.total / GLOBAL_MIGHT)) / 3 + 0.25, 0.25, 2) * (p.prisonUntil !== null ? 0.2 : 1);
    const good = conscienceOf(p);
    g.tension = clamp(g.tension - good * weight * TENSION_PER_WEIGHT);
    for (const r of g.regions) r.stability = clamp(r.stability + good * weight * STABILITY_PER_WEIGHT * (g.rulerId === p.id ? 1.6 : 1));
    if (good > -0.2) continue;
    const ruler = g.rulerId === p.id;
    const rate = RESIST_RATE * -good * (ruler ? 1 : 0.5) * w.settings.chance;
    if (g.crises.some((x) => kindOf(x) === 'resistance') || !rng.chance((rate * SPAN) / WEEKS) || !cooldown(w, p, 'globe.resisted', WEEKS)) continue;
    const region = rng.pick(g.regions);
    const beatable = p.might.total < g.population * 0.3;
    const win = beatable && rng.chance(0.4);
    addCrisis(c, 'resistance', `Widerstand gegen ${p.name}`, 35 + -good * 40, rng.range(0.3, 1.5) * WEEKS, ruler ? g.regions.map((r) => r.key) : [region.key]);
    p.reputation = clamp(p.reputation - (win ? 14 : 6));
    shift(p, 'stress', win ? 16 : 6);
    if (win) for (const s of p.powers) if (!s.fixed) s.reliability = clamp(s.reliability - rng.range(10, 25));
    addEvent(w, {
      kind: 'society', title: `Widerstand gegen ${p.name}`, who: [p.id], importance: win ? 78 : 62, valence: win ? -45 : -30,
      text: win ? `In ${region.name} erheben sich Menschen gegen ${p.name}, Teile der Gefolgschaft laufen über.` : beatable ? `In ${region.name} protestieren Massen gegen ${p.name}. Der Aufstand wird niedergeschlagen.` : `In ${region.name} stellen sich Menschen gegen ${p.name}, obwohl gegen diese Macht kaum etwas auszurichten ist.`,
    });
  }
}
