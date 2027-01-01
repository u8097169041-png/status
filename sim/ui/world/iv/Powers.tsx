import type { Person } from '../../../engine/types';
import { intervene } from '../../actions';
import { PowerList } from '../../create/PowerFields';

/** Ändern heißt: alte Kraft entfernen und neu geben. */
export function PowersPart({ p }: { p: Person }) {
  const have = p.powers ?? [];
  return (
    <>
      <h3>Besondere Kräfte von {p.firstName}</h3>
      <PowerList list={have} onRemove={(i) => intervene([{ type: 'removePower', who: p.id, powerId: have[i]!.id }])}
        onAdd={(x) => intervene([{ type: 'addPower', who: p.id, ...x }])} />
      {have.length > 0 && <p className="muted">Zum Ändern die Kraft entfernen und neu hinzufügen.</p>}
    </>
  );
}
