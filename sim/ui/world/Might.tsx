/** Machtzahl in Worten, mit aufklappbarer Zusammensetzung. */
import * as globe from '../../engine/globe/index';
import { UNLIMITED_MIGHT, type Person, type World } from '../../engine/types';

const format = (v: number, w: World) => (v >= UNLIMITED_MIGHT ? 'unbegrenzt' : globe.formatMight(v, w));
export function mightSentence(w: World, p: Person): string {
  const v = p.might?.total ?? 1;
  if (v >= UNLIMITED_MIGHT) return 'Macht ohne Grenzen';
  const [amount, note] = format(v, w).split(' – ');
  return `Kann es mit ${amount!.replace('etwa 1 Mensch', 'etwa einem Menschen')} aufnehmen${note ? ` (${note})` : ''}`;
}
export function MightBlock({ w, p }: { w: World; p: Person }) {
  const parts = p.might?.parts ?? [];
  return (
    <div className="might">
      <p className="might-big">{mightSentence(w, p)}</p>
      <p className="muted">Gemessen an durchschnittlichen Menschen.</p>
      {parts.length > 0 && (
        <details>
          <summary>Woraus sich das zusammensetzt</summary>
          <ul className="plain-list">{parts.map((x, i) => <li key={i}><span>{x.label}</span><b>{format(x.value, w)}</b></li>)}</ul>
        </details>
      )}
    </div>
  );
}
