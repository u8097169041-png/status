/** KI-Weltregie: Die KI schreibt die nächsten Wendungen der Weltlage; die Engine prüft und begrenzt sie. */
import { living } from '../engine/core';
import { applyWorldNews, GROUPS, initNations, leaderName, type WorldNews } from '../engine/nations/index';
import type { World } from '../engine/types';
import { data, DATA_RULE, isBlocked, LIMITS, list, num, obj, str } from './common';
import { askJson } from './provider';
import { ROUTES } from './route';

const MAX_NEWS = 3;
const SYSTEM = `Du bist Spielleiter einer Weltsimulation auf Deutsch. Erfinde die nächsten ein bis ${MAX_NEWS} Ereignisse: spannend, überraschend, aber folgerichtig aus der Lage. Sie bauen aufeinander auf, betreffen Länder, Bevölkerungsgruppen und die genannten fiktiven Menschen und dürfen Gutes wie Schlimmes bringen. Nenne keine wirklichen Personen; sprich von „der Regierung“. Alles ist Spiel, keine Nachricht.
${DATA_RULE}
Antworte NUR mit JSON: {"news":[{"title":"kurze Schlagzeile","text":"2–3 Sätze, was geschieht und wie Gruppen darauf reagieren","valence":-100..100,"importance":30..90,"people":["p1"],"nations":[{"key":"DE","approval":-25..25,"stability":-25..25,"economy":-25..25,"casualties":0}],"war":["RU","PL"]|null,"peace":null,"relation":{"a":"US","b":"CN","delta":-40..40}|null,"personEffects":[{"who":"p1","stress":-30..30,"mood":-30..30,"health":-30..30,"reputation":-20..20}]}]}
${LIMITS}`;

function summary(w: World, wish: string): string {
  const p = w.politics ?? initNations(w);
  const recent = w.events.filter((e) => e.importance >= 45).slice(-10).map((e) => `- ${e.title}: ${e.text.slice(0, 140)}`);
  return data([
    `Jahr ${w.startYear + Math.floor(w.week / 52)}. Wunsch des Nutzers: ${wish || 'keiner, überrasche ihn'}`,
    'Länder (Kürzel Name, Regierung, Chef, Zustimmung/Stabilität/Wirtschaft):',
    ...p.nations.map((n) => `${n.key} ${n.name}, ${n.gov}, ${leaderName(w, n)}, ${Math.round(n.approval)}/${Math.round(n.stability)}/${Math.round(n.economy)}${n.laws?.[0] ? `, zuletzt: ${n.laws[0]}` : ''}`),
    `Unzufriedenste Gruppen: ${p.nations.flatMap((n) => (n.groups ?? []).map((g) => ({ n, g }))).sort((a, b) => a.g.satisfaction - b.g.satisfaction).slice(0, 8).map((x) => `${x.n.key} ${GROUPS.find((q) => q.key === x.g.key)?.name} ${Math.round(x.g.satisfaction)}`).join(', ')}`,
    `Kriege: ${p.wars.map((x) => `${x.a}-${x.b}`).join(', ') || 'keine'}`,
    'Menschen:', ...living(w).slice(0, 14).map((h) => `${h.id} ${h.name}, ${h.job?.title ?? h.occupation}, Machtzahl ${Math.round(h.might.total)}${h.powers.length ? `, Kräfte: ${h.powers.map((x) => x.label).join('; ')}` : ''}`),
    'Zuletzt:', ...recent,
  ].join('\n'));
}

export function validateNews(value: unknown): WorldNews[] {
  const opt = (v: unknown, max: number) => num(v, -max, max) ?? undefined;
  const two = (v: unknown): [string, string] | null => { const a = str(list(v)[0], 4), b = str(list(v)[1], 4); return a && b ? [a, b] : null; };
  return list(obj(value).news).slice(0, MAX_NEWS).flatMap((x): WorldNews[] => {
    const o = obj(x);
    const title = str(o.title, 120), text = str(o.text, 500);
    if (!title || !text || isBlocked(`${title} ${text}`)) return [];
    const rel = obj(o.relation);
    return [{
      title, text, valence: num(o.valence, -100, 100) ?? 0, importance: num(o.importance, 20, 90) ?? 55,
      people: list(o.people).map((v) => str(v, 40)).filter(Boolean),
      nations: list(o.nations).slice(0, 10).map((v) => { const n = obj(v); return { key: str(n.key, 4), approval: opt(n.approval, 25), stability: opt(n.stability, 25), economy: opt(n.economy, 25), casualties: num(n.casualties, 0, 1e9) ?? undefined }; }),
      war: two(o.war), peace: two(o.peace),
      relation: str(rel.a, 4) && str(rel.b, 4) ? { a: str(rel.a, 4), b: str(rel.b, 4), delta: num(rel.delta, -40, 40) ?? 0 } : null,
      personEffects: list(o.personEffects).slice(0, 10).map((v) => { const e = obj(v); return { who: str(e.who, 40), stress: opt(e.stress, 30), mood: opt(e.mood, 30), health: opt(e.health, 30), reputation: opt(e.reputation, 20) }; }),
    }];
  });
}

/** Fragt die KI und wendet das Geprüfte an; liefert die Schlagzeilen. */
export async function aiDirect(w: World, wish: string, signal?: AbortSignal): Promise<WorldNews[]> {
  const { value } = await askJson({ system: SYSTEM, turns: [{ role: 'user', content: summary(w, wish.slice(0, 300)) }], maxTokens: 1600, temperature: 0.9, route: ROUTES.medium, signal }, { type: 'object' });
  const news = validateNews(value);
  for (const n of news) applyWorldNews(w, n);
  return news;
}
