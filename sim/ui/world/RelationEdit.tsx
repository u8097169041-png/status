/** Beziehung zweier Menschen in der laufenden Welt ändern; nur Geändertes wird zum Eingriff. */
import { useState } from 'react';
import { inverseKind, rel } from '../../engine/core';
import type { Id, World } from '../../engine/types';
import { intervene } from '../actions';
import type { Intervention } from '../../engine/index';
import { RelationFields, type RelValues } from '../create/RelationFields';
import { KIND_START } from '../create/draft';
import { relationSentence } from './names';

const current = (w: World, a: Id, b: Id): RelValues => {
  const r = rel(w, a, b);
  return r ? { kind: r.kind, affection: Math.round(r.affection), trust: Math.round(r.trust), fear: Math.round(r.fear) } : { kind: 'stranger', affection: 0, trust: 30, fear: 0 };
};
export function RelationEdit({ w, a, b, onDone }: { w: World; a: Id; b: Id; onDone?: () => void }) {
  const [start] = useState(() => ({ ab: current(w, a, b), ba: current(w, b, a) }));
  const [ab, setAb] = useState(start.ab);
  const [ba, setBa] = useState(start.ba);
  const pa = w.people[a]!;
  const pb = w.people[b]!;
  const change = (dir: 'ab' | 'ba', p: Partial<RelValues>) => {
    const patch = p.kind ? { ...KIND_START[p.kind], ...p } : p;
    (dir === 'ab' ? setAb : setBa)((v) => ({ ...v, ...patch }));
    if (p.kind) (dir === 'ab' ? setBa : setAb)((v) => ({ ...v, kind: inverseKind(p.kind!) }));
  };
  const diff = (x: Id, y: Id, from: RelValues, to: RelValues): Intervention | null => {
    const d: Partial<RelValues> = Object.fromEntries((Object.keys(to) as (keyof RelValues)[]).filter((k) => to[k] !== from[k]).map((k) => [k, to[k]]));
    return Object.keys(d).length ? { type: 'relation', a: x, b: y, ...d } : null;
  };
  const list = [diff(a, b, start.ab, ab), diff(b, a, start.ba, ba)].filter((x) => x !== null);
  return (
    <div className="rel-live">
      {rel(w, a, b) && <p>{relationSentence(w, a, b)}</p>}
      {rel(w, b, a) && <p>{relationSentence(w, b, a)}</p>}
      <RelationFields from={pa} to={pb} value={ab} onChange={(p) => change('ab', p)} />
      <RelationFields from={pb} to={pa} value={ba} onChange={(p) => change('ba', p)} />
      <button type="button" className="btn btn-primary" disabled={list.length === 0} onClick={() => { if (intervene(list, `Beziehung zwischen ${pa.firstName} und ${pb.firstName} geändert.`)) onDone?.(); }}>Beziehung übernehmen</button>
    </div>
  );
}
