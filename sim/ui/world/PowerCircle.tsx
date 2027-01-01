/** Machtkreis: Amt, Land, Regierungsform und Lage. */
import { mightNumber } from '../../engine/globe/index';
import { moodOf, warsOf } from '../../engine/nations/index';
import { seatOf } from '../../engine/seat';
import type { Person, World } from '../../engine/types';
import { Meter } from '../bits';
import { setState } from '../store';

export function PowerCircle({ w, p }: { w: World; p: Person }) {
  const s = seatOf(w, p);
  if (!s) return null;
  const wars = w.politics ? s.nations.flatMap((n) => warsOf(w.politics!, n.key).map((x) => w.politics!.nations.find((q) => q.key === (x.a === n.key ? x.b : x.a))?.name)) : [];
  const nations = s.nations;
  const avg = (f: (n: (typeof nations)[number]) => number) => nations.reduce((a, n) => a + f(n), 0) / nations.length;
  return (
    <div className="nat-card">
      <h4>Machtkreis</h4>
      <p><strong>{s.title}</strong></p>
      <p className="muted">{s.regime}{s.people > 0 ? ` · ${mightNumber(s.people)} Menschen` : ''}</p>
      <div className="meters">
        {s.support !== null && <Meter label={`Rückhalt: Das Volk ist ${moodOf(s.support)}`} value={s.support} tone={s.support >= 48 ? 'good' : 'bad'} />}
        {s.nations.length > 0 && <Meter label="Stabilität" value={avg((n) => n.stability)} tone={avg((n) => n.stability) >= 50 ? 'good' : 'bad'} />}
        {s.nations.length > 0 && <Meter label="Wirtschaft" value={avg((n) => n.economy)} />}
      </div>
      <p>{wars.length ? `Im Krieg mit: ${[...new Set(wars)].join(', ')}` : 'Zurzeit kein Krieg.'}</p>
      <button type="button" className="btn btn-small" onClick={() => setState({ personId: null, tab: 'globe' })}>Länder und Volk ansehen</button>
    </div>
  );
}
