/** Gespräch mit einer Person (nur mit KI). Ändert nichts an der Simulation. */
import { Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { aiInterview } from '../../ai/index';
import type { Person } from '../../engine/types';
import { AiBusy } from '../bits';
import { pause } from '../runner';
import { errorText, getState } from '../store';

type Turn = { role: 'user' | 'assistant'; content: string };
export function Interview({ p }: { p: Person }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<AbortController | null>(null);
  useEffect(() => () => ref.current?.abort(), []);
  const send = async () => {
    const q = input.trim();
    if (!q || busy) return;
    pause();
    const history: Turn[] = [...turns, { role: 'user', content: q }];
    const c = new AbortController();
    ref.current = c;
    setTurns(history); setInput(''); setAnswer(''); setError(null); setBusy(c);
    try {
      const text = await aiInterview(getState().world!, p.id, history, (t) => { if (!c.signal.aborted) setAnswer(t); }, c.signal);
      if (!c.signal.aborted) setTurns([...history, { role: 'assistant', content: text }]);
    } catch (e) {
      if (!c.signal.aborted) { setError(errorText(e, 'Keine Antwort. Versuche es noch einmal.')); setTurns(turns); setInput(q); }
    } finally { if (ref.current === c) { setBusy(null); setAnswer(''); } }
  };
  return (
    <div className="interview">
      {turns.map((t, i) => <p key={i} className={`bubble ${t.role}`}>{t.content}</p>)}
      {answer && <p className="bubble assistant" aria-live="polite">{answer}</p>}
      {busy && <AiBusy text={`${p.firstName} denkt nach.`} onCancel={() => { busy.abort(); setBusy(null); setAnswer(''); setTurns(turns.slice(0, -1)); }} />}
      {error && <p className="error" role="alert">{error}</p>}
      <form className="ask" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input type="text" value={input} maxLength={500} aria-label={`Frage an ${p.firstName}`} placeholder="Was möchtest du wissen?" onChange={(e) => setInput(e.target.value)} />
        <button type="submit" className="btn" disabled={!input.trim() || !!busy}><Send size={18} /> Fragen</button>
      </form>
    </div>
  );
}
