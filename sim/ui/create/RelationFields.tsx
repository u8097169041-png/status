/** Beziehung in beide Richtungen bearbeiten. Genutzt im Entwurf und in der laufenden Welt. */
import { Slider } from '../bits';
import { affectionWord, relLabel } from '../labels';
import { RELATION_KINDS, type Gender, type RelationKind } from '../../engine/types';

export interface RelValues { kind: RelationKind; affection: number; trust: number; fear: number }
interface Side { name: string; gender: Gender }
export function RelationFields({ from, to, value, onChange, showKind = true }: { from: Side; to: Side; value: RelValues; onChange: (p: Partial<RelValues>) => void; showKind?: boolean }) {
  const a = from.name.split(' ')[0]!;
  const b = to.name.split(' ')[0]!;
  return (
    <div className="rel-fields">
      {showKind
        ? <label className="sentence">Für <strong>{a}</strong> ist <strong>{b}</strong>
          <select value={value.kind} onChange={(e) => onChange({ kind: e.target.value as RelationKind })}>
            {RELATION_KINDS.map((k) => <option key={k} value={k}>{relLabel(k, to.gender)}</option>)}
          </select>
        </label>
        : <p className="sentence">Für <strong>{a}</strong> ist <strong>{b}</strong>: {relLabel(value.kind, to.gender)}</p>}
      <Slider label="Zuneigung" word={affectionWord(value.affection)} min={-100} max={100} value={value.affection} onChange={(v) => onChange({ affection: v })} />
      <Slider label="Vertrauen" value={value.trust} onChange={(v) => onChange({ trust: v })} />
      <Slider label="Furcht" value={value.fear} onChange={(v) => onChange({ fear: v })} />
    </div>
  );
}
