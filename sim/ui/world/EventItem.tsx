/** Ein Ereignis der Chronik, aufklappbar mit Gründen und Ursache. */
import { ChevronDown } from 'lucide-react';
import { memo, useState } from 'react';
import type { Reason, SimEvent, World } from '../../engine/types';
import { dateLabel, EVENT_LABEL } from '../labels';
import { setState } from '../store';
import { eventById, isTurn } from '../words';

export const EventItem = memo(function EventItem({ w, e, startOpen = false, marked = false, hideDate = false }: { w: World; e: SimEvent; startOpen?: boolean; marked?: boolean; hideDate?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const people = e.who.map((id) => w.people[id]).filter((p) => p !== undefined);
  const cause = open && e.causeId !== undefined ? eventById(w, e.causeId) : null;
  return (
    <li className={`event${isTurn(e) ? ' is-turn' : ''}${e.kind === 'intervention' ? ' is-iv' : ''}${marked ? ' is-marked' : ''}`}>
      <button type="button" className="event-main" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="grow">
          <small>{hideDate ? '' : `${dateLabel(w, e.week)}, `}{EVENT_LABEL[e.kind]}</small>
          <strong>{e.title}</strong>
          <span className={open || isTurn(e) ? 'event-text' : 'event-text clip'}>{e.text}</span>
        </span>
        <ChevronDown size={18} className="chev" />
      </button>
      {open && (
        <div className="event-more">
          {e.why && e.why.length > 0 && <><h4>Warum es dazu kam</h4><Reasons list={e.why} /></>}
          {cause && <><h4>Was vorausging</h4><p><span className="muted">{dateLabel(w, cause.week)}:</span> {cause.title}. {cause.text}</p></>}
          {!e.why?.length && !cause && <p className="muted">Dazu ist kein besonderer Grund festgehalten.</p>}
          {people.length > 0 && <div className="row wrap">{people.map((p) => <button type="button" key={p.id} className="btn btn-small" onClick={() => setState({ personId: p.id, sheet: null })}>{p.firstName} ansehen</button>)}</div>}
        </div>
      )}
    </li>
  );
});
export function Reasons({ list }: { list: Reason[] }) {
  const max = Math.max(1, ...list.map((r) => Math.abs(r.weight)));
  return (
    <ul className="reasons">
      {list.slice(0, 6).map((r, i) => (
        <li key={i}><span>{r.label}{r.weight < 0 && <span className="muted"> (sprach dagegen)</span>}</span><i aria-hidden="true"><b className={r.weight < 0 ? 'bad' : 'plain'} style={{ width: `${(Math.abs(r.weight) / max) * 100}%` }} /></i></li>
      ))}
    </ul>
  );
}
