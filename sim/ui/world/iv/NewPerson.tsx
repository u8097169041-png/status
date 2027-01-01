import { useState } from 'react';
import { inverseKind, living } from '../../../engine/core';
import { parsePersonText, randomDraft, type Intervention } from '../../../engine/index';
import type { Id, PersonDraft, RelationKind, World } from '../../../engine/types';
import { RELATION_KINDS } from '../../../engine/types';
import { intervene } from '../../actions';
import { Select } from '../../bits';
import { DraftCard } from '../../create/DraftCard';
import { KIND_START } from '../../create/draft';
import { relLabel } from '../../labels';
import { newSeed } from '../../store';

type Rel = Extract<Intervention, { type: 'addPerson' }>['relations'][number];
export function NewPersonPart({ w, done }: { w: World; done: () => void }) {
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<PersonDraft | null>(null);
  const [rels, setRels] = useState<Rel[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const people = living(w);
  const make = (random: boolean) => {
    setError(null);
    try {
      const seed = newSeed();
      if (random) { setDraft(randomDraft(seed)); setRels([]); return; }
      const r = parsePersonText(text, seed, people.map((p) => ({ key: p.id, name: p.name })));
      const found = new Map<Id, Rel>();
      for (const x of r.relations) {
        const mine = x.a === r.person.key;
        const other = mine ? x.b : x.a;
        if (!w.people[other] || (!mine && found.has(other))) continue;
        found.set(other, { other, kind: mine ? x.kind : inverseKind(x.kind), affection: x.affection, trust: x.trust, fear: mine ? x.fear : 0 });
      }
      setDraft(r.person); setRels([...found.values()]);
    } catch (e) { console.error(e); setError('Die Person ließ sich nicht anlegen. Beschreibe sie mit anderen Worten.'); }
  };
  const setRel = (other: Id, kind: RelationKind | '') => setRels((l) => {
    const rest = l.filter((r) => r.other !== other);
    return kind ? [...rest, { other, kind, ...(KIND_START[kind] ?? { affection: 0, trust: 40, fear: 0 }) }] : rest;
  });
  return (
    <>
      <label className="field"><span>Beschreibe die neue Person</span>
        <textarea rows={3} value={text} placeholder={`Zum Beispiel: Kira, 24, neugierig und mutig${people[0] ? `, Schwester von ${people[0].firstName}` : ''}`} onChange={(e) => setText(e.target.value)} /></label>
      <div className="row wrap">
        <button type="button" className={draft ? 'btn' : 'btn btn-primary'} disabled={!text.trim()} onClick={() => make(false)}>Person erkennen</button>
        <button type="button" className="btn" onClick={() => make(true)}>Zufällige Person</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {draft && (
        <>
          <DraftCard p={draft} others={people.map((p) => ({ key: p.id, name: p.name }))} open={open} onToggle={() => setOpen(!open)}
            onPatch={(patch) => setDraft((d) => d && { ...d, ...patch })} onRemove={() => setDraft(null)} />
          {people.length > 0 && (
            <details className="pblock" open={rels.length > 0 || undefined}><summary><h3>Wen kennt {draft.name.split(' ')[0]}?</h3></summary>
              <div className="pblock-body">{people.map((p) => (
                <label key={p.id} className="field"><span>{p.name} ist</span>
                  <Select<RelationKind | ''> value={rels.find((r) => r.other === p.id)?.kind ?? ''} onChange={(k) => setRel(p.id, k)}
                    options={[{ value: '', label: 'noch unbekannt' }, ...RELATION_KINDS.filter((k) => k !== 'stranger').map((k) => ({ value: k, label: relLabel(k, p.gender) }))]} /></label>))}</div>
            </details>
          )}
          <button type="button" className="btn btn-primary" disabled={!draft.name.trim()} onClick={() => { if (intervene([{ type: 'addPerson', draft, relations: rels }])) done(); }}>In die Welt setzen</button>
        </>
      )}
    </>
  );
}
