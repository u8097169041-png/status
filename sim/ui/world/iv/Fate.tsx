import { useState } from 'react';
import { living } from '../../../engine/core';
import { FATE_KEYS, type FateKey } from '../../../engine/interventions';
import type { Id, World } from '../../../engine/types';
import { intervene } from '../../actions';
import { ConfirmButton, Select } from '../../bits';
import { fateLabel, PAIR_FATES, WORLD_FATES } from '../names';

export function FatePart({ w, who, done }: { w: World; who: Id; done: () => void }) {
  const others = living(w).filter((p) => p.id !== who);
  const [other, setOther] = useState<Id>('');
  const o = others.some((p) => p.id === other) ? other : (others[0]?.id ?? '');
  const go = (key: FateKey) => { if (intervene([{ type: 'fate', key, who, ...(PAIR_FATES.includes(key) ? { other: o } : {}) }])) done(); };
  const button = (k: FateKey) => k === 'death'
    ? <ConfirmButton key={k} className="btn btn-quiet" question={`${w.people[who]!.firstName} wirklich sterben lassen?`} yes="Ja, sterben lassen" onConfirm={() => go(k)}>{fateLabel(k)}</ConfirmButton>
    : <button type="button" key={k} className="btn" onClick={() => go(k)}>{fateLabel(k)}</button>;
  return (
    <>
      <div className="fate-grid">{FATE_KEYS.filter((k) => !PAIR_FATES.includes(k) && !WORLD_FATES.includes(k)).map(button)}</div>
      {others.length > 0 && (
        <>
          <h3>Zwischen zwei Menschen</h3>
          <label className="field"><span>Mit wem?</span><Select value={o} onChange={setOther} options={others.map((p) => ({ value: p.id, label: p.name }))} /></label>
          <div className="fate-grid">{PAIR_FATES.map(button)}</div>
        </>
      )}
      <h3>Für alle</h3>
      <div className="fate-grid">{WORLD_FATES.map(button)}</div>
    </>
  );
}
