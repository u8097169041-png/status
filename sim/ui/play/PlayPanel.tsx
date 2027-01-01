/** Selbst spielen: Szenenverlauf auf dunkler Fläche, Eingabe unten. Gesprochenes hell und kräftig, Beschreibungen gedämpft. */
import { SendHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { aiPlay } from '../../ai/index';
import { play, present, recap, run, takeControl, type Id, type Person, type SceneLine, type World } from '../../engine/index';
import { Portrait } from '../../viz/index';
import { control } from '../actions';
import { dateLabel } from '../labels';
import { pause } from '../runner';
import { mutateWorld, useStore, useWorld } from '../store';
import './play.css';
import { useTypingFrame } from './useTypingFrame';

type Mode = 'auto' | 'say' | 'do';
const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'auto', label: 'Auto', hint: 'Sag oder tu etwas …' },
  { value: 'say', label: 'Sagen', hint: 'Was sagst du?' },
  { value: 'do', label: 'Tun', hint: 'Was tust du?' },
];
const MODE_KEY = 'parallelleben.spielmodus';
const AI_KEY = 'parallelleben.spiel-ki';
const SHOWN = 120; // so viele Zeilen zeigt der Verlauf
const CHIPS = 12;

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* ohne Speicher gilt die Wahl nur jetzt */ } };
/** Der Umschalter setzt die Zeichen, die die Engine versteht; eigene Zeichen im Text gehen vor. */
const marked = (text: string, mode: Mode) => (mode === 'auto' || /[*„"«»]/.test(text) ? text : mode === 'say' ? `„${text}“` : `*${text}*`);

function Line({ w, l, me, tick }: { w: World; l: SceneLine; me: Id; tick: number }) {
  const p = l.who ? w.people[l.who] : undefined;
  if (l.kind === 'info') return <p className="pl-info">{l.text}</p>;
  const own = l.byUser;
  const name = own ? (l.who === me ? 'Du' : p?.firstName) : p?.firstName;
  if (l.kind === 'act') return <p className={`pl-act${own ? ' pl-own' : ''}`}>{own && <span className="pl-sr">{name}: </span>}{l.text}</p>;
  return (
    <div className={`pl-say${own ? ' pl-own' : ''}`}>
      {!own && p && <Portrait world={w} person={p} size={32} tick={tick} />}
      <p><span className="pl-name">{name}</span>{l.text}</p>
    </div>
  );
}

export function PlayPanel({ personId, onClose }: { personId: Id; onClose: () => void }) {
  const { world: w, rev } = useWorld();
  const ai = useStore((s) => s.ai);
  const me: Person | undefined = w.people[personId];
  const [text, setText] = useState('');
  const [to, setTo] = useState<Id | null>(null);
  const [mode, setMode] = useState<Mode>(() => MODES.find((m) => m.value === read(MODE_KEY))?.value ?? 'auto');
  const [useAi, setUseAi] = useState(() => read(AI_KEY) === '1');
  /** Läuft eine KI-Antwort: ab dieser Nummer werden fremde Zeilen noch zurückgehalten. */
  const [waiting, setWaiting] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const [typing, setTyping] = useState(false);
  const frame = useTypingFrame(typing);

  useEffect(() => {
    if (w.controlledId !== personId && w.people[personId]?.alive) mutateWorld((x) => takeControl(x, personId));
  }, [w, personId]);
  useEffect(() => () => abort.current?.abort(), []);
  const lines = w.scene.slice(-SHOWN).filter((l) => waiting === null || l.byUser || l.id < waiting);
  const last = lines.at(-1)?.id;
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [last, waiting, frame?.height]);

  if (!me) return null;
  const near = me.alive ? present(w, me) : [];
  const chips = [...near, ...w.order.map((id) => w.people[id]!).filter((p) => p.alive && p.id !== personId && !near.includes(p))].slice(0, CHIPS);
  const target = to && w.people[to]?.alive ? to : null;

  async function send(e: FormEvent) {
    e.preventDefault();
    const said = text.trim();
    if (!said || waiting !== null || !me?.alive) return;
    pause();
    setText('');
    const input = { text: marked(said, mode), to: target };
    if (!useAi || !ai?.provider) { mutateWorld((x) => { takeControl(x, personId); play(x, input); }); return; }
    abort.current = new AbortController();
    setWaiting(w.nextId);
    // Die Engine rechnet sofort, nur die Texte kommen nach
    const done = mutateWorld((x) => { takeControl(x, personId); return aiPlay(x, input, abort.current!.signal); });
    try { await done; } finally { setWaiting(null); mutateWorld(() => {}); }
  }
  function pass(weeks: number) {
    pause();
    mutateWorld((x) => {
      const since = x.nextId - 1;
      run(x, weeks);
      recap(x, since);
    });
  }
  const release = () => { control(null); onClose(); };

  return (
    <div className={`pl${frame ? ' pl-typing' : ''}`} style={frame}>
      <header className="pl-head">
        <Portrait world={w} person={me} size={40} tick={rev} />
        <div className="pl-title"><h2>Du bist {me.firstName}</h2><p>{dateLabel(w, w.week)}</p></div>
        <button type="button" className="pl-btn" onClick={release}>Freigeben</button>
        <button type="button" className="pl-btn pl-icon" onClick={onClose} aria-label="Spielfenster schließen"><X size={22} /></button>
      </header>
      <div className="pl-log" ref={log} role="log" aria-live="polite" aria-label="Szene">
        {!lines.length && <p className="pl-empty">Schreib, was {me.firstName} sagt oder tut. Die anderen reagieren von selbst.</p>}
        {lines.map((l, i) => (
          <div key={l.id}>
            {l.week !== lines[i - 1]?.week && <p className="pl-when">{dateLabel(w, l.week)}</p>}
            <Line w={w} l={l} me={personId} tick={rev} />
          </div>
        ))}
      </div>
      {!me.alive ? <p className="pl-empty">{me.firstName} lebt nicht mehr.</p> : (
        <footer className="pl-foot">
        <p className="pl-wait" role="status">{waiting !== null && <><span>Antwort kommt …</span> <button type="button" className="pl-link" onClick={() => abort.current?.abort()}>Nicht warten</button></>}</p>
          <div className="pl-chips" role="group" aria-label="An wen?" onMouseDown={(e) => e.preventDefault()}>
            <button type="button" className="pl-chip" aria-pressed={!target} onClick={() => setTo(null)}>Von selbst</button>
            {chips.map((p) => (
              <button type="button" className="pl-chip" key={p.id} aria-pressed={target === p.id} onClick={() => setTo(target === p.id ? null : p.id)}>
                <Portrait world={w} person={p} size={28} tick={rev} />{p.firstName}
              </button>
            ))}
          </div>
          <form className="pl-form" onSubmit={send}>
            <input type="text" value={text} maxLength={600} enterKeyHint="send" autoComplete="off" aria-label="Deine Eingabe" placeholder={MODES.find((m) => m.value === mode)!.hint} onChange={(e) => setText(e.target.value)} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} />
            <button type="submit" className="pl-send" onPointerDown={(e) => e.preventDefault()} aria-label="Senden" aria-disabled={!text.trim() || waiting !== null}><SendHorizontal size={22} /></button>
          </form>
          <div className="pl-tools">
            <div className="pl-seg" role="group" aria-label="Eingabe deuten als" onMouseDown={(e) => e.preventDefault()}>
              {MODES.map((m) => <button type="button" key={m.value} aria-pressed={mode === m.value} onClick={() => { setMode(m.value); write(MODE_KEY, m.value); }}>{m.label}</button>)}
            </div>
            <div className="pl-time" role="group" aria-label="Zeit vergehen lassen">
              <span>Zeit</span>
              <button type="button" className="pl-btn" disabled={waiting !== null} onClick={() => pass(1)}>+1 Woche</button>
              <button type="button" className="pl-btn" disabled={waiting !== null} onClick={() => pass(4)}>+1 Monat</button>
            </div>
            {ai?.provider && (
              <label className="pl-ai"><input type="checkbox" checked={useAi} onChange={(e) => { setUseAi(e.target.checked); write(AI_KEY, e.target.checked ? '1' : '0'); }} />KI-Antworten (sparsam)</label>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
