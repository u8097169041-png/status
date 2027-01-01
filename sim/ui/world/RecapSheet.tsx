/** „Was ist passiert“ nach einem Sprung. */
import { useEffect, useRef, useState } from 'react';
import { aiNarrate } from '../../ai/index';
import { Portrait } from '../../viz/index';
import { AiBusy, Sheet } from '../bits';
import { dateLabel, spanLabel } from '../labels';
import { errorText, setState, useStore, useWorld, type Baseline } from '../store';
import { EventItem } from './EventItem';
import { recap } from './recap';

export function RecapSheet({ base, onClose }: { base: Baseline; onClose: () => void }) {
  const { world: w } = useWorld();
  const ai = useStore((s) => s.ai);
  const [story, setStory] = useState('');
  const [busy, setBusy] = useState<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<AbortController | null>(null);
  useEffect(() => () => ref.current?.abort(), []);
  const { events, people } = recap(w, base);
  const narrate = async () => {
    const c = new AbortController();
    ref.current = c;
    setError(null); setBusy(c);
    try { await aiNarrate(w, base.week, null, (t) => { if (!c.signal.aborted) setStory(t); }, c.signal); }
    catch (e) { if (!c.signal.aborted) setError(errorText(e, 'Die KI hat nicht geantwortet. Versuche es noch einmal.')); }
    finally { setBusy(null); }
  };
  return (
    <Sheet title="Was ist passiert" onClose={onClose} wide footer={<button type="button" className="btn btn-primary" onClick={onClose}>Weiter</button>}>
      <p className="lede">{spanLabel(w.week - base.week)} {/^1 /.test(spanLabel(w.week - base.week)) ? 'ist' : 'sind'} vergangen, jetzt ist {dateLabel(w, w.week)}.</p>
      {ai?.provider && !busy && !story && <button type="button" className="btn" onClick={() => void narrate()}>Erzählen lassen</button>}
      {busy && <AiBusy text="Die KI erzählt." onCancel={() => { busy.abort(); setBusy(null); }} />}
      {story && <div className="story" aria-live="polite">{story.split(/\n+/).map((t, i) => <p key={i}>{t}</p>)}</div>}
      {error && <p className="error" role="alert">{error}</p>}
      <h3>Wichtigste Ereignisse</h3>
      {events.length === 0 ? <p className="muted">Nichts Großes. Das Leben lief seinen Gang.</p> : <ol className="plain-list events">{events.map((e) => <EventItem key={e.id} w={w} e={e} />)}</ol>}
      <h3>Wer sich verändert hat</h3>
      {people.length === 0 ? <p className="muted">Bei niemandem hat sich viel verschoben.</p> : (
        <ul className="plain-list rels">{people.slice(0, 12).map(({ p, lines }) => (
          <li key={p.id}><button type="button" onClick={() => setState({ personId: p.id, sheet: null })}>
            <Portrait world={w} person={p} size={40} tick={w.week} />
            <span className="grow"><strong>{p.firstName}</strong><small>{lines.join(', ')}</small></span>
          </button></li>))}</ul>
      )}
    </Sheet>
  );
}
