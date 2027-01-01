import { useEffect, useRef, useState } from 'react';
import { aiInterpret } from '../../../ai/index';
import { interpretIntervention, type Intervention } from '../../../engine/index';
import type { Id, World } from '../../../engine/types';
import { intervene } from '../../actions';
import { AiBusy } from '../../bits';
import { errorText, useStore } from '../../store';
import { describeIv } from '../names';

export function TextPart({ w, focus, done }: { w: World; focus: Id; done: () => void }) {
  const ai = useStore((s) => s.ai);
  const [text, setText] = useState('');
  const [list, setList] = useState<Intervention[] | null>(null);
  const [busy, setBusy] = useState<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<AbortController | null>(null);
  useEffect(() => () => ref.current?.abort(), []);
  const simple = () => {
    setError(null);
    try { setList(interpretIntervention(w, text, focus)); } catch (e) { console.error(e); setList([]); }
  };
  const smart = async () => {
    const c = new AbortController();
    ref.current = c;
    setError(null); setList(null); setBusy(c);
    try {
      const r = await aiInterpret(w, text, focus, c.signal);
      if (!c.signal.aborted) setList(r);
    } catch (e) {
      if (!c.signal.aborted) { simple(); setError(`Die KI hat nicht geantwortet: ${errorText(e, 'keine Verbindung')} Der Text wurde ohne KI gelesen.`); }
    } finally { setBusy(null); }
  };
  return (
    <>
      <label className="field"><span>Was soll passieren?</span>
        <textarea rows={3} value={text} placeholder="Zum Beispiel: Mara gewinnt im Lotto." onChange={(e) => { setText(e.target.value); setList(null); }} /></label>
      <div className="row wrap">
        <button type="button" className={list?.length ? 'btn' : 'btn btn-primary'} disabled={!text.trim() || !!busy} onClick={simple}>Vorschau zeigen</button>
        {ai?.provider && <button type="button" className="btn" disabled={!text.trim() || !!busy} onClick={() => void smart()}>Mit KI verstehen</button>}
      </div>
      {busy && <AiBusy text="Die KI überlegt, was sich ändert." onCancel={() => { busy.abort(); setBusy(null); }} />}
      {error && <p className="error" role="status">{error}</p>}
      {list && list.length === 0 && <p className="error" role="status">Darin wurde kein Eingriff erkannt. Nenne den Namen und was geschieht, etwa „Viktor verliert seinen Job“, oder nimm „Schicksal“.</p>}
      {list && list.length > 0 && (
        <div className="preview" role="status">
          <h3>Das würde passieren</h3>
          <ul>{list.map((iv, i) => <li key={i}>{describeIv(w, iv)}</li>)}</ul>
          <div className="row wrap">
            <button type="button" className="btn btn-primary" onClick={() => { if (intervene(list)) done(); }}>So geschehen lassen</button>
            <button type="button" className="btn" onClick={() => setList(null)}>Verwerfen</button>
          </div>
        </div>
      )}
    </>
  );
}
