/** Machtleiter und Vergleichstabelle. */
import { useState } from 'react';
import { WEEKS, clamp } from '../engine/core';
import { mightNumber } from '../engine/globe/index';
import type { Id, Person, World } from '../engine/types';
import { grade, money, num, occupationText, yearsOld } from './labels';
import { Portrait } from './portrait';
import { peopleOf, personColor, type Base, type OnSelect } from './shared';

const RUSH = 45; // ab hier wird Machtrausch genannt
/** Macht vor einem Jahr; null, wenn es noch keinen früheren Messpunkt gibt. */
function powerBefore(w: World, p: Person): number | null {
  const target = w.week - WEEKS;
  let found: number | null = null;
  for (const s of p.history) { if (s.week > target) break; found = s.power; }
  const first = p.history[0];
  return found ?? (first && first.week < w.week ? first.power : null);
}

export function PowerLadder({ world, tick, onSelect }: Base & { onSelect: OnSelect }) {
  const list = peopleOf(world).filter((p) => p.alive).sort((a, b) => b.power - a.power);
  if (!list.length) return <p className="vz vz-empty">Noch niemand auf der Leiter.</p>;
  return (
    <ol className="vz vz-ladder">
      {list.map((p, i) => {
        const before = powerBefore(world, p);
        const d = before === null ? 0 : Math.round(p.power - before);
        const rush = p.state.entitlement >= RUSH;
        return (
          <li key={p.id}>
            <button type="button" onClick={() => onSelect(p.id)}>
              <span className="vz-rank">{i + 1}</span>
              <Portrait world={world} person={p} size={36} tick={tick} />
              <span className="vz-who"><b>{p.name}</b><small>{occupationText(p)}</small></span>
              <span className="vz-value">{num(p.power)}</span>
              <span className={`vz-delta${d > 0 ? ' is-up' : d < 0 ? ' is-down' : ''}`} title="Veränderung gegenüber vor einem Jahr">
                {before === null ? 'neu' : d === 0 ? '±0' : `${d > 0 ? '▲' : '▼'} ${num(Math.abs(d))}`}
              </span>
              <span className="vz-track"><i style={{ width: `${clamp(p.power)}%`, background: personColor(p) }} /></span>
              {rush && <span className="vz-rush">⚠ Machtrausch {num(p.state.entitlement)}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

interface Col { key: string; label: string; get: (p: Person, w: World) => number | null; text?: (v: number) => string }
const COLS: Col[] = [
  { key: 'age', label: 'Alter', get: (p, w) => yearsOld(p, p.death?.week ?? w.week) },
  { key: 'power', label: 'Macht', get: (p) => p.power },
  { key: 'might', label: 'Machtzahl', get: (p) => p.might.total, text: mightNumber },
  { key: 'mood', label: 'Stimmung', get: (p) => p.state.mood },
  { key: 'stress', label: 'Stress', get: (p) => p.state.stress },
  { key: 'health', label: 'Gesundheit', get: (p) => p.state.health },
  { key: 'reputation', label: 'Ansehen', get: (p) => p.reputation },
  { key: 'money', label: 'Vermögen', get: (p) => p.money, text: money },
  { key: 'intelligence', label: 'Intelligenz', get: (p) => p.traits.intelligence },
  { key: 'entitlement', label: 'Machtrausch', get: (p) => p.state.entitlement },
  { key: 'resentment', label: 'Groll', get: (p) => p.state.resentment },
  { key: 'grade', label: 'Note', get: (p) => (p.education.track && p.education.track !== 'primary' ? p.education.grade : null), text: grade },
];

export function CompareTable({ world, people, onSelect, tick }: Base & { people: Id[]; onSelect: OnSelect }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: 'power', dir: -1 });
  const persons = people.map((id) => world.people[id]).filter((p): p is Person => !!p);
  if (!persons.length) return <p className="vz vz-empty">Keine Personen ausgewählt.</p>;
  const col = COLS.find((c) => c.key === sort.key);
  const rows = [...persons].sort((a, b) => {
    if (!col) return sort.dir * a.name.localeCompare(b.name, 'de');
    const x = col.get(a, world);
    const y = col.get(b, world);
    return x === null ? (y === null ? 0 : 1) : y === null ? -1 : sort.dir * (x - y);
  });
  const head = (key: string, label: string) => (
    <th key={key} scope="col" aria-sort={sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : key === 'name' ? 1 : -1 })}>
        {label}<span aria-hidden="true">{sort.key === key ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</span>
      </button>
    </th>
  );
  return (
    <div className="vz vz-table-wrap">
      <table className="vz-table">
        <thead><tr>{head('name', 'Name')}{COLS.map((c) => head(c.key, c.label))}</tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <th scope="row">
                <button type="button" onClick={() => onSelect(p.id)}><Portrait world={world} person={p} size={26} tick={tick} /><span>{p.name}{p.alive ? '' : ' †'}</span></button>
              </th>
              {COLS.map((c) => { const v = c.get(p, world); return <td key={c.key}>{v === null ? '–' : (c.text ?? num)(v)}</td>; })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
