/** Beziehungsliste des Entwurfs: Paar antippen, bearbeiten, neue anlegen. */
import { ArrowLeftRight, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { inverseKind } from '../../engine/core';
import type { WorldDraft } from '../../engine/types';
import { DraftPortrait } from '../../viz/index';
import { Select } from '../bits';
import { affectionWord, relLabel } from '../labels';
import { findRel, KIND_START, pairs, removePair, setRel } from './draft';
import { RelationFields, type RelValues } from './RelationFields';
import { draftSeed } from './seed';

export function RelationsEditor({ draft, onChange }: { draft: WorldDraft; onChange: (d: WorldDraft) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [na, setNa] = useState('');
  const [nb, setNb] = useState('');
  const by = Object.fromEntries(draft.people.map((p) => [p.key, p]));
  const list = pairs(draft).filter((r) => by[r.a] && by[r.b]);
  const opts = draft.people.map((p) => ({ value: p.key, label: p.name || 'Ohne Namen' }));
  const a = by[na] ? na : (draft.people[0]?.key ?? '');
  const b = by[nb] && nb !== a ? nb : (draft.people.find((p) => p.key !== a)?.key ?? '');
  const exists = !!(findRel(draft, a, b) ?? findRel(draft, b, a));
  const change = (x: string, y: string, p: Partial<RelValues>) => onChange(setRel(draft, x, y, p.kind ? { ...KIND_START[p.kind], ...p } : p));
  if (draft.people.length < 2) return <p className="muted">Ab zwei Personen kannst du hier festlegen, wie sie zueinander stehen.</p>;
  return (
    <>
      {list.length === 0 && <p className="muted">Noch keine Beziehungen. Lege unten fest, wer wen kennt.</p>}
      <ul className="plain-list rel-list">
        {list.map((r) => {
          const key = `${r.a}>${r.b}`;
          const pa = by[r.a]!;
          const pb = by[r.b]!;
          const back = findRel(draft, r.b, r.a);
          const isOpen = open === key;
          return (
            <li key={key} className={isOpen ? 'is-open' : ''}>
              <button type="button" className="rel-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : key)}>
                <span className="rel-faces"><DraftPortrait seed={draftSeed(pa)} age={pa.age} gender={pa.gender} size={34} /><DraftPortrait seed={draftSeed(pb)} age={pb.age} gender={pb.gender} size={34} /></span>
                <span className="grow"><strong>{pa.name.split(' ')[0]} und {pb.name.split(' ')[0]}</strong>
                  <small>{pb.name.split(' ')[0]} ist {relLabel(r.kind, pb.gender)}, {affectionWord(r.affection)}{r.fear > 40 ? ', mit Furcht' : ''}</small></span>
                <ChevronDown size={20} className="chev" />
              </button>
              {isOpen && (
                <div className="rel-edit">
                  <RelationFields from={pa} to={pb} value={r} onChange={(p) => change(r.a, r.b, p)} />
                  {back
                    ? <RelationFields from={pb} to={pa} value={back} onChange={(p) => change(r.b, r.a, p)} />
                    : <button type="button" className="btn" onClick={() => onChange(setRel(draft, r.b, r.a, { kind: inverseKind(r.kind), affection: r.affection, trust: r.trust, fear: 0 }))}>
                      <ArrowLeftRight size={18} /> {pb.name.split(' ')[0]} sieht das anders</button>}
                  <button type="button" className="btn btn-quiet" onClick={() => { setOpen(null); onChange(removePair(draft, r.a, r.b)); }}><Trash2 size={18} /> Beziehung entfernen</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="rel-new">
        <Select label="Erste Person" value={a} options={opts} onChange={setNa} />
        <span>und</span>
        <Select label="Zweite Person" value={b} options={opts.filter((o) => o.value !== a)} onChange={setNb} />
        <button type="button" className="btn" disabled={!b} onClick={() => {
          if (!exists) onChange(setRel(draft, a, b, { kind: 'acquaintance' }));
          setOpen(findRel(draft, b, a) && !findRel(draft, a, b) ? `${b}>${a}` : pairs(draft).some((r) => r.a === b && r.b === a) ? `${b}>${a}` : `${a}>${b}`);
        }}><Plus size={18} /> {exists ? 'Bearbeiten' : 'Verbinden'}</button>
      </div>
    </>
  );
}
