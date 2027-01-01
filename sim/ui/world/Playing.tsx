/** Zugänge zum Selbstspielen: Hinweisleiste und Spielfenster (ui/play, falls vorhanden). */
import { Gamepad2 } from 'lucide-react';
import type { Id, World } from '../../engine/types';
import { control } from '../actions';
import { PlayPanel } from '../play/PlayPanel';
import { setState } from '../store';

const closePlay = () => setState({ playOpen: false });

export function PlayBanner({ w, open }: { w: World; open: boolean }) {
  const p = w.controlledId ? w.people[w.controlledId] : null;
  if (!p) return null;
  return (
    <div className="play-banner">
      <button type="button" className="play-who" onClick={() => setState({ playOpen: !open, personId: null })}><Gamepad2 size={20} aria-hidden="true" />
        <span>Du spielst <strong>{p.firstName}</strong></span><span className="muted">{open ? 'schließen' : 'öffnen'}</span></button>
      <button type="button" className="btn btn-small" onClick={() => control(null)}>Freigeben</button>
    </div>
  );
}
export function PlayArea({ personId, hidden }: { personId: Id; hidden: boolean }) {
  return (
    <aside className="play-area" hidden={hidden} aria-label="Selbst spielen">
      <PlayPanel key={personId} personId={personId} onClose={closePlay} />
    </aside>
  );
}
