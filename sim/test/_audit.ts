/** Prüfwerkzeug: npx tsx sim/test/_audit.ts <Szenario 0-4 oder Text> <Jahre> – gibt Verlauf und Endstand aus. */
import { SCENARIOS } from '../ui/scenarios';
import { createWorld, parseWorldText, run, living, age, formatMight } from '../engine/index';
const which = process.argv[2]!;
const years = Number(process.argv[3] ?? 10);
const sc = SCENARIOS[Number(which)];
const text = sc ? sc.text : which;
const w = createWorld(parseWorldText(text, 7), 7);
console.log('#', sc?.name ?? '', text);
for (const p of living(w)) console.log(p.name, age(w, p).toFixed(0), p.occupation, p.job?.title ?? '', 'IQ', p.traits.intelligence | 0, 'ehrl', p.traits.honesty | 0, 'emp', p.traits.empathy | 0, 'Macht', p.power | 0, formatMight(p.might.total, w), 'Note', p.education.track ? p.education.grade.toFixed(1) : '-');
const t = performance.now();
run(w, years * 52);
console.log('ms', (performance.now() - t) | 0, 'events', w.events.length, 'welt', (w.globe.population / 1e9).toFixed(2));
for (const e of w.events.filter((e) => e.importance >= 50).slice(0, 45)) console.log(`J${(e.week / 52).toFixed(1)} [${e.importance | 0}] ${e.title} — ${e.text}`);
console.log('---');
for (const p of Object.values(w.people)) {
  const top: Record<string, number> = {};
  for (const d of p.decisions) top[d.label] = (top[d.label] ?? 0) + 1;
  console.log(p.name, p.alive ? '' : 'TOT', p.origin, age(w, p).toFixed(0), p.occupation, p.job?.title ?? '', 'M', p.power | 0, 'mood', p.state.mood | 0, 'stress', p.state.stress | 0, 'groll', p.state.resentment | 0, 'rausch', p.state.entitlement | 0, '€', p.money | 0, '|', p.decisions.slice(-5).map((d) => d.label).join('; '));
}
