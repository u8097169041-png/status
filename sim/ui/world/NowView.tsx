/** Kernansicht: das Beziehungsnetz als Bühne, daneben die laufende Chronik. */
import { useRef, useState } from 'react';
import { living } from '../../engine/core';
import type { SimEvent } from '../../engine/types';
import { RelationGraph } from '../../viz/index';
import { useHeight } from '../hooks';
import { setState, useStore, useWorld } from '../store';
import { lastAction } from '../words';
import { EventItem } from './EventItem';

const FEED = 40;
export function NowView() {
  const { world: w, rev } = useWorld();
  const personId = useStore((s) => s.personId);
  const eventId = useStore((s) => s.eventId);
  const [daily, setDaily] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const height = useHeight(stage, 380);
  const feed: SimEvent[] = [];
  for (let i = w.events.length - 1; i >= 0 && feed.length < FEED; i--) if (daily || w.events[i]!.importance >= 25) feed.push(w.events[i]!);
  const doing = living(w).map((p) => ({ p, d: lastAction(p) })).filter((x) => x.d && w.week - x.d.week < 5).sort((a, b) => b.d!.week - a.d!.week).slice(0, 4);
  return (
    <>
      <div className="stage" ref={stage}>
        <RelationGraph world={w} tick={rev} height={height} selectedId={personId} onSelect={(id) => setState({ personId: id })} onSelectPair={(a, b) => setState({ sheet: { type: 'relation', a, b } })} />
      </div>
      <section className="feed" aria-label="Was gerade passiert">
        {doing.length > 0 && (
          <div className="doing"><h2>Gerade</h2>
            <ul className="plain-list">{doing.map(({ p, d }) => <li key={p.id}><button type="button" onClick={() => setState({ personId: p.id })}><strong>{p.firstName}</strong> {lower(d!.label, p.firstName)}</button></li>)}</ul></div>
        )}
        <div className="feed-head"><h2>Chronik</h2><label className="check check-small"><input type="checkbox" checked={daily} onChange={(e) => setDaily(e.target.checked)} /><span>Alltag zeigen</span></label></div>
        {feed.length === 0
          ? <p className="empty">{w.week === 0 ? 'Alles steht bereit. Tippe auf Start, dann treffen alle ihre eigenen Entscheidungen.' : 'Bisher ist nichts Nennenswertes passiert. Lass die Zeit weiterlaufen oder zeige auch den Alltag.'}</p>
          : <ol className="plain-list events">{feed.map((e) => <EventItem key={e.id} w={w} e={e} marked={e.id === eventId} startOpen={e.id === eventId} />)}</ol>}
      </section>
    </>
  );
}
/** „Stellt Mara bloß“ → „stellt Mara bloß“; ein vorangestellter eigener Name entfällt. */
export function lower(label: string, own = ''): string {
  const s = own && label.startsWith(`${own} `) ? label.slice(own.length + 1) : label;
  return s.charAt(0).toLowerCase() + s.slice(1);
}
