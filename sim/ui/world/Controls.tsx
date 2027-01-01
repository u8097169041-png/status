/** Steuerleiste: laufen lassen, Tempo, springen, eingreifen. Immer sichtbar. */
import { ChevronUp, Hand, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Segments, Select } from '../bits';
import { dateLabel } from '../labels';
import { cancelJump, jump, jumpToTurn, pause, play, setSpeed } from '../runner';
import { getState, setState, useStore, useWorld } from '../store';

const SPEEDS = [{ value: '1', label: '1 Woche/s' }, { value: 'm', label: '1 Monat/s' }, { value: '52', label: '1 Jahr/s' }, { value: 'x', label: 'Maximum' }] as const;
type S = (typeof SPEEDS)[number]['value'];
const toWeeks: Record<S, number> = { 1: 1, m: 52 / 12, 52: 52, x: Infinity };
const JUMPS = [{ label: '1 Monat', short: '+1 Monat', weeks: 4 }, { label: '1 Jahr', short: '+1 Jahr', weeks: 52 }, { label: '10 Jahre', short: '+10 Jahre', weeks: 520 }];
export const openIntervene = (who = getState().personId) => { pause(); setState({ sheet: { type: 'intervene', who, section: 'text' } }); };

export function Controls({ desktop }: { desktop: boolean }) {
  const run = useStore((s) => s.run);
  const speed = useStore((s) => s.speed);
  const { world: w } = useWorld();
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    addEventListener('pointerdown', out);
    addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', esc); };
  }, [menu]);
  if (run && run.mode !== 'play') {
    const pct = Math.round(((w.week - run.from) / Math.max(1, run.to - run.from)) * 100);
    return (
      <div className="controls is-jump">
        <div className="jump-state" role="status">
          <span>{run.mode === 'turn' ? 'Sucht den nächsten Wendepunkt' : `Springt zu ${dateLabel(w, run.to)}`}</span>
          <progress max={100} value={run.mode === 'turn' ? undefined : pct} aria-label="Fortschritt" />
        </div>
        <button type="button" className="btn" onClick={cancelJump}>Abbrechen</button>
      </div>
    );
  }
  const value = (Object.keys(toWeeks) as S[]).find((k) => toWeeks[k] === speed) ?? 'm';
  const go = (f: () => void) => { setMenu(false); f(); };
  return (
    <div className="controls" role="group" aria-label="Zeit steuern">
      <button type="button" className="play" onClick={() => (run ? pause() : play())} aria-label={run ? 'Anhalten' : 'Laufen lassen'}>{run ? <Pause size={24} /> : <Play size={24} />}</button>
      {desktop
        ? <Segments label="Tempo" value={value} options={[...SPEEDS]} onChange={(v) => setSpeed(toWeeks[v])} />
        : <Select label="Tempo" value={value} options={[...SPEEDS]} onChange={(v) => setSpeed(toWeeks[v])} />}
      {desktop
        ? <div className="jumps">{JUMPS.map((j) => <button type="button" key={j.weeks} className="btn" onClick={() => jump(j.weeks)}>{j.short}</button>)}
          <button type="button" className="btn" onClick={jumpToTurn} title="Läuft, bis etwas Einschneidendes passiert">Nächster Wendepunkt</button></div>
        : <div className="jump-pop" ref={box}>
          <button type="button" className="btn" aria-expanded={menu} onClick={() => setMenu(!menu)}>Springen <ChevronUp size={16} /></button>
          {menu && <div className="pop">{JUMPS.map((j) => <button type="button" key={j.weeks} onClick={() => go(() => jump(j.weeks))}>{j.label} vor</button>)}
            <button type="button" onClick={() => go(jumpToTurn)}>Bis zum nächsten Wendepunkt</button></div>}
        </div>}
      <button type="button" className="btn btn-hand" onClick={() => openIntervene()}><Hand size={18} /> Eingreifen</button>
    </div>
  );
}
