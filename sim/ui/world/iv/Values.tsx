import { useState } from 'react';
import type { NumericField } from '../../../engine/interventions';
import { SKILLS, STATES, TRAITS, VALUES, type Person, type World } from '../../../engine/types';
import { intervene } from '../../actions';
import { NumberInput, Slider } from '../../bits';
import { SKILL_LABEL, STATE_LABEL, TRAIT_LABEL, VALUE_LABEL } from '../../labels';

export function ValuesPart({ p, done }: { w: World; p: Person; done: () => void }) {
  const [changed, setChanged] = useState<Partial<Record<NumericField, number>>>({});
  const slider = (field: NumericField, label: string, now: number) => (
    <Slider key={field} label={label} value={changed[field] ?? now} onChange={(v) => setChanged((c) => ({ ...c, [field]: v }))} />
  );
  const entries = Object.entries(changed) as [NumericField, number][];
  return (
    <>
      <div className="sliders">
        {slider('traits.intelligence', 'Intelligenz', p.traits.intelligence)}
        {slider('basePower', 'Macht unabhängig vom Beruf', p.basePower)}
        {slider('reputation', 'Ansehen', p.reputation)}
        <div className="slider"><span>Geld in €</span><NumberInput label="Geld in Euro" value={changed.money ?? Math.round(p.money)} min={-10_000_000} max={2_000_000_000} onChange={(v) => setChanged((c) => ({ ...c, money: v }))} /></div>
      </div>
      <details className="pblock"><summary><h3>Wie es gerade geht</h3></summary><div className="sliders">{STATES.map((k) => slider(`state.${k}`, STATE_LABEL[k], p.state[k]))}</div></details>
      <details className="pblock"><summary><h3>Anlagen</h3></summary><div className="sliders">{TRAITS.filter((k) => k !== 'intelligence').map((k) => slider(`traits.${k}`, TRAIT_LABEL[k], p.traits[k]))}</div></details>
      <details className="pblock"><summary><h3>Was wichtig ist</h3></summary><div className="sliders">{VALUES.map((k) => slider(`values.${k}`, VALUE_LABEL[k], p.values[k]))}</div></details>
      <details className="pblock"><summary><h3>Fähigkeiten</h3></summary><div className="sliders">{SKILLS.map((k) => slider(`skills.${k}`, SKILL_LABEL[k], p.skills[k]))}</div></details>
      <div className="sticky-actions">
        <button type="button" className="btn btn-primary" disabled={entries.length === 0}
          onClick={() => { if (intervene(entries.map(([field, value]) => ({ type: 'set', who: p.id, field, value })), `Werte von ${p.firstName} angepasst.`)) done(); }}>
          {entries.length > 1 ? `${entries.length} Änderungen übernehmen` : 'Änderung übernehmen'}
        </button>
      </div>
    </>
  );
}
