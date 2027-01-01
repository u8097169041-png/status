/** Nachrichten von außen (KI-Weltregie): geprüft und begrenzt auf die Welt anwenden. */
import { addEvent, clamp, shift } from '../core';
import { populationLoss } from '../globe/index';
import type { World } from '../types';
import { endWar, initNations, nationOf, nationPopulation, setRelation, startWar, relationOf } from './index';

export interface WorldNews {
  title: string;
  text: string;
  valence: number;
  importance: number;
  people: string[];
  nations: { key: string; approval?: number; stability?: number; economy?: number; casualties?: number }[];
  war?: [string, string] | null;
  peace?: [string, string] | null;
  relation?: { a: string; b: string; delta: number } | null;
  personEffects: { who: string; stress?: number; mood?: number; health?: number; reputation?: number }[];
}
const d = (v: number | undefined, max: number) => (Number.isFinite(v) ? clamp(v!, -max, max) : 0);

export function applyWorldNews(w: World, news: WorldNews): void {
  const p = w.politics ?? initNations(w);
  for (const e of news.nations) {
    const n = nationOf(p, e.key);
    if (!n) continue;
    n.approval = clamp(n.approval + d(e.approval, 25));
    n.stability = clamp(n.stability + d(e.stability, 25));
    n.economy = clamp(n.economy + d(e.economy, 25));
    if (e.casualties! > 0) populationLoss(w, Math.min(e.casualties!, nationPopulation(w, n) * 0.02), n.regionKey);
  }
  for (const e of news.personEffects) {
    const h = w.people[e.who];
    if (!h?.alive) continue;
    for (const k of ['stress', 'mood', 'health'] as const) if (e[k]) shift(h, k, d(e[k], 30));
    if (e.reputation) h.reputation = clamp(h.reputation + d(e.reputation, 20));
  }
  const who = news.people.filter((id) => w.people[id]);
  addEvent(w, { kind: 'society', who, importance: clamp(news.importance, 20, 90), valence: d(news.valence, 100), title: news.title.slice(0, 120), text: news.text.slice(0, 500) });
  const both = (x: [string, string] | null | undefined) => (x ? ([nationOf(p, x[0]), nationOf(p, x[1])] as const) : null);
  const war = both(news.war);
  if (war?.[0] && war[1]) startWar(w, p, war[0], war[1], news.title);
  const peace = both(news.peace);
  if (peace?.[0] && peace[1]) {
    const x = p.wars.find((q) => [q.a, q.b].includes(peace[0]!.key) && [q.a, q.b].includes(peace[1]!.key));
    if (x) endWar(w, p, x);
  }
  if (news.relation) {
    const a = nationOf(p, news.relation.a), b = nationOf(p, news.relation.b);
    if (a && b && a !== b) setRelation(p, a, b, relationOf(p, a, b) + d(news.relation.delta, 40));
  }
}
