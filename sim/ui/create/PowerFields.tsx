/** Besondere Kräfte: Liste zum Ändern und Entfernen, dazu eine neue anlegen. Im Entwurf und beim Eingreifen. */
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { POWER_SOURCE_KINDS, UNLIMITED_MIGHT, type PersonDraft, type PowerSourceKind } from '../../engine/types';
import { NumberInput, Select, Slider } from '../bits';

export type PowerInput = NonNullable<PersonDraft['powers']>[number];
export const KIND_LABEL: Record<PowerSourceKind, string> = {
  body: 'Körperkraft', weapon: 'Waffen', followers: 'Anhänger', army: 'Armee', machines: 'Maschinen und Roboter', office: 'Amt', wealth: 'Reichtum', influence: 'Einfluss', supernatural: 'Übernatürliches',
};
const QUICK = [[5, '5'], [100, '100'], [10_000, '10.000'], [1_000_000, '1 Mio.'], [8_200_000_000, 'alle Menschen'], [UNLIMITED_MIGHT, 'unbegrenzt']] as const;
const EMPTY: PowerInput = { kind: 'supernatural', label: '', might: 100, reliability: 90 };
export const mightText = (v: number) => v >= UNLIMITED_MIGHT ? 'unbegrenzt stark' : `so stark wie ${Math.round(v).toLocaleString('de-DE')} ${v === 1 ? 'Mensch' : 'Menschen'}`;

function One({ value, onChange }: { value: PowerInput; onChange: (p: Partial<PowerInput>) => void }) {
  return (
    <div className="power-fields">
      <label className="field"><span>Bezeichnung</span><input type="text" maxLength={80} value={value.label} placeholder="Zum Beispiel: Heer gehorsamer Roboter" onChange={(e) => onChange({ label: e.target.value })} /></label>
      <label className="field"><span>Art</span><Select<PowerSourceKind> value={value.kind} onChange={(kind) => onChange({ kind })} options={POWER_SOURCE_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} /></label>
      <label className="field"><span>Stärke in Menschen: {mightText(value.might)}</span><NumberInput className="wide" label="Stärke in Durchschnittsmenschen" value={value.might} min={1} max={UNLIMITED_MIGHT} onChange={(might) => onChange({ might })} /></label>
      <div className="segments" role="group" aria-label="Stärke schnell wählen">{QUICK.map(([v, l]) => <button type="button" key={l} aria-pressed={value.might === v} onClick={() => onChange({ might: v })}>{l}</button>)}</div>
      <Slider label="Gehorsam" word={value.reliability > 85 ? 'verlässlich' : value.reliability > 50 ? 'meistens' : 'unberechenbar'} value={value.reliability} onChange={(reliability) => onChange({ reliability })} />
    </div>
  );
}
export function PowerList({ list, onChange, onRemove, onAdd }: { list: PowerInput[]; onChange?: (i: number, p: Partial<PowerInput>) => void; onRemove: (i: number) => void; onAdd: (p: PowerInput) => void }) {
  const [neu, setNeu] = useState<PowerInput | null>(null);
  return (
    <div className="powers">
      {list.length === 0 && !neu && <p className="muted">Keine besonderen Kräfte. Das kann eine Privatarmee sein, Magie oder Unsterblichkeit.</p>}
      {list.map((x, i) => (
        <div key={i} className="power-item">
          {onChange ? <One value={x} onChange={(p) => onChange(i, p)} /> : <p><strong>{x.label}</strong><br /><span className="muted">{KIND_LABEL[x.kind]}, {mightText(x.might)}</span></p>}
          <button type="button" className="btn btn-quiet" onClick={() => onRemove(i)}><Trash2 size={18} /> Kraft entfernen</button>
        </div>
      ))}
      {neu ? (
        <div className="power-item">
          <One value={neu} onChange={(p) => setNeu({ ...neu, ...p })} />
          <div className="row wrap">
            <button type="button" className="btn btn-primary" disabled={!neu.label.trim()} onClick={() => { onAdd({ ...neu, label: neu.label.trim() }); setNeu(null); }}>Kraft geben</button>
            <button type="button" className="btn" onClick={() => setNeu(null)}>Abbrechen</button>
          </div>
        </div>
      ) : <button type="button" className="btn" onClick={() => setNeu({ ...EMPTY })}><Plus size={18} /> Besondere Kraft hinzufügen</button>}
    </div>
  );
}
