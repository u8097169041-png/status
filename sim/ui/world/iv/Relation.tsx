import { useState } from 'react';
import { living } from '../../../engine/core';
import type { Id, World } from '../../../engine/types';
import { Select } from '../../bits';
import { RelationEdit } from '../RelationEdit';

export function RelationPart({ w, a, done }: { w: World; a: Id; done: () => void }) {
  const others = living(w).filter((p) => p.id !== a);
  const [b, setB] = useState<Id>(others[0]?.id ?? '');
  if (others.length === 0) return <p className="empty">Es gibt niemanden, mit dem eine Beziehung möglich wäre. Füge eine Person hinzu.</p>;
  return (
    <>
      <label className="field"><span>Beziehung zu</span><Select value={b} onChange={setB} options={others.map((p) => ({ value: p.id, label: p.name }))} /></label>
      {w.people[b] && <RelationEdit key={`${a}>${b}`} w={w} a={a} b={b} onDone={done} />}
    </>
  );
}
