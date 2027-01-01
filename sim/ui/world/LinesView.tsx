import { LifeLines } from '../../viz/index';
import { setState, useWorld } from '../store';
import { eventById } from '../words';
import { Sheet } from '../bits';
import { useState } from 'react';
import { EventItem } from './EventItem';

/** Lebenslinien aller Personen; Marken öffnen das Ereignis. */
export function LinesView() {
  const { world: w, rev } = useWorld();
  const [id, setId] = useState<number | null>(null);
  const e = id === null ? null : eventById(w, id);
  return (
    <>
      <div className="view-head"><h2>Lebenslinien</h2></div>
      {w.week < 26 && <p className="muted">Die Linien wachsen mit der Zeit. Nach einem Jahr siehst du hier schon mehr.</p>}
      <LifeLines world={w} tick={rev} onSelect={(p) => setState({ personId: p })} onEvent={setId} />
      {e && <Sheet title="Wendepunkt" onClose={() => setId(null)}><ol className="plain-list events"><EventItem w={w} e={e} startOpen /></ol></Sheet>}
    </>
  );
}
