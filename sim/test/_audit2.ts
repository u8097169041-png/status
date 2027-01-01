import { SCENARIOS } from '../ui/scenarios';
import { createWorld, parseWorldText, run, living, age } from '../engine/index';
const titles = new Map<string, number>(); const acts = new Map<string, number>(); let total = 0;
for (let s = 0; s < 5; s++) {
  const w = createWorld(parseWorldText((SCENARIOS as any[])[s].text, 11), 11);
  const t = performance.now();
  for (let y = 0; y < 60; y++) { run(w, 52); if (y % 5 === 0) for (const p of living(w)) for (const d of p.decisions) { acts.set(d.action, (acts.get(d.action) ?? 0) + 1); total++; } }
  const bad = JSON.stringify(w).includes(':null,"stress"') || Object.values(w.people).some((p) => !Number.isFinite(p.money + p.power + p.might.total + p.state.mood));
  const ev = w.events;
  const n = (re: RegExp) => ev.filter((e) => re.test(e.title)).length;
  console.log(s, w.era, 'ms/J', ((performance.now() - t) / 60) | 0, 'bad', bad, 'living', living(w).length, 'all', Object.keys(w.people).length, 'heirat', n(/heiraten$/), 'scheid', n(/scheiden$/), 'abbr', n(/bricht .*(Studium|Ausbildung|Lehre)/), 'sturz', n(/gestürzt|muss gehen/), 'pop', (w.globe.population / 1e9).toFixed(1));
  for (const e of ev) if (e.importance >= 50) { const k = `${e.who[0]}|${e.title}`; titles.set(k, (titles.get(k) ?? 0) + 1); }
}
console.log('wdh', [...titles].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ':' + v).join(' / '));
console.log([...acts].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${((v / total) * 100).toFixed(1)}`).join(', '), 'love', ['social.flirt','social.confess','social.askDate','social.propose'].map((k)=>k+' '+(((acts.get(k)??0)/total)*100).toFixed(2)).join(' '));
