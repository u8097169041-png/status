/** Vollständige Chronik mit Filtern und Jahresgruppen. */
import { useState } from 'react';
import { yearOf } from '../../engine/core';
import type { EventKind, SimEvent } from '../../engine/types';
import { Select } from '../bits';
import { EVENT_LABEL } from '../labels';
import { makeBaseline } from '../runner';
import { setState, useStore, useWorld, type Baseline } from '../store';
import { sortedPeople } from '../words';
import { EventItem } from './EventItem';

const PAGE = 60;
type Level = '0' | '25' | '60';
export function ChronicleView() {
  const { world: w } = useWorld();
  const eventId = useStore((s) => s.eventId);
  const [who, setWho] = useState('');
  const [kind, setKind] = useState<EventKind | ''>('');
  const [level, setLevel] = useState<Level>('25');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const needle = q.trim().toLowerCase();
  const list: SimEvent[] = [];
  let more = false;
  for (let i = w.events.length - 1; i >= 0; i--) {
    const e = w.events[i]!;
    if (e.importance < Number(level) || (who && !e.who.includes(who)) || (kind && e.kind !== kind) || (needle && !`${e.title} ${e.text}`.toLowerCase().includes(needle))) continue;
    if (list.length >= limit) { more = true; break; }
    list.push(e);
  }
  const groups: { year: number; events: SimEvent[] }[] = [];
  for (const e of list) { const y = yearOf(w, e.week); if (groups.at(-1)?.year !== y) groups.push({ year: y, events: [] }); groups.at(-1)!.events.push(e); }
  const set = <T,>(f: (v: T) => void) => (v: T) => { f(v); setLimit(PAGE); };
  return (
    <>
      <div className="filters">
        <input type="search" aria-label="In der Chronik suchen" placeholder="Suchen" value={q} onChange={(e) => set(setQ)(e.target.value)} />
        <Select<string> label="Person" value={who} onChange={set(setWho)} options={[{ value: '', label: 'Alle Personen' }, ...sortedPeople(w).map((p) => ({ value: p.id, label: p.name }))]} />
        <Select<EventKind | ''> label="Art" value={kind} onChange={set(setKind)} options={[{ value: '', label: 'Alle Themen' }, ...(Object.keys(EVENT_LABEL) as EventKind[]).map((k) => ({ value: k, label: EVENT_LABEL[k] }))]} />
        <Select<Level> label="Wichtigkeit" value={level} onChange={set(setLevel)} options={[{ value: '60', label: 'Nur Wendepunkte' }, { value: '25', label: 'Erwähnenswertes' }, { value: '0', label: 'Auch Alltag' }]} />
      </div>
      {w.week >= 12 && <button type="button" className="btn" onClick={() => setState({ sheet: { type: 'recap', base: lastYear(), until: w.week } })}>Letztes Jahr zusammenfassen</button>}
      {list.length === 0 && <p className="empty">{w.events.length === 0 ? 'Noch ist nichts passiert. Lass die Zeit laufen.' : 'Kein Eintrag passt zu dieser Auswahl. Lockere die Filter oben.'}</p>}
      {groups.map((g) => <section key={g.year}><h3 className="year">{g.year}</h3><ol className="plain-list events">{g.events.map((e) => <EventItem key={e.id} w={w} e={e} marked={e.id === eventId} />)}</ol></section>)}
      {more && <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>Ältere Einträge laden</button>}
    </>
  );
  /** Vergleichsstand von vor einem Jahr aus den monatlichen Messpunkten. */
  function lastYear(): Baseline {
    const from = Math.max(0, w.week - 52);
    const now = makeBaseline();
    const people: Baseline['people'] = {};
    for (const id of w.order) {
      const p = w.people[id]!;
      const s = [...p.history].reverse().find((h) => h.week <= from);
      if (s) people[id] = { ...s, alive: !p.death || p.death.week > from };
    }
    let lastId = 0;
    for (const e of w.events) { if (e.week > from) break; lastId = e.id; }
    return { ...now, week: from, eventId: lastId, people };
  }
}
