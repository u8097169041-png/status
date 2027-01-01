import { Sheet } from '../bits';
import { setState, useWorld } from '../store';
import { RelationEdit } from './RelationEdit';

export function RelationSheet({ a, b, onClose }: { a: string; b: string; onClose: () => void }) {
  const { world: w } = useWorld();
  const pa = w.people[a];
  const pb = w.people[b];
  if (!pa || !pb) return null;
  return (
    <Sheet title={`${pa.firstName} und ${pb.firstName}`} onClose={onClose}>
      <div className="row wrap">{[pa, pb].map((p) => <button type="button" key={p.id} className="btn btn-small" onClick={() => setState({ personId: p.id, sheet: null })}>{p.firstName} ansehen</button>)}</div>
      <RelationEdit key={`${a}>${b}`} w={w} a={a} b={b} onDone={onClose} />
    </Sheet>
  );
}
