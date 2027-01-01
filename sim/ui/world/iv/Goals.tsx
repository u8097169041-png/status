import { useState } from 'react';
import { living } from '../../../engine/core';
import type { GoalKind, Id, Person, World } from '../../../engine/types';
import { intervene } from '../../actions';
import { Select } from '../../bits';
import { GOAL_LABEL } from '../../labels';

export function GoalsPart({ w, p }: { w: World; p: Person }) {
  const [kind, setKind] = useState<GoalKind>('recognition');
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState<Id>('');
  const goals = p.goals.filter((g) => g.status === 'active');
  return (
    <>
      <h3>Ziele von {p.firstName}</h3>
      {goals.length === 0 && <p className="muted">Gerade kein festes Ziel.</p>}
      <ul className="plain-list goal-list">{goals.map((g) => (
        <li key={g.id}><span className="grow">{g.label}</span><button type="button" className="btn btn-small" onClick={() => intervene([{ type: 'dropGoal', who: p.id, goalId: g.id }])}>Streichen</button></li>))}</ul>
      <h3>Neues Ziel</h3>
      <label className="field"><span>Worum geht es?</span><Select<GoalKind> value={kind} onChange={setKind} options={(Object.keys(GOAL_LABEL) as GoalKind[]).map((k) => ({ value: k, label: GOAL_LABEL[k] }))} /></label>
      <label className="field"><span>In deinen Worten (kannst du leer lassen)</span><input type="text" value={label} maxLength={100} placeholder={GOAL_LABEL[kind]} onChange={(e) => setLabel(e.target.value)} /></label>
      <label className="field"><span>Betrifft</span><Select value={target} onChange={setTarget} options={[{ value: '', label: 'niemand Bestimmtes' }, ...living(w).filter((x) => x.id !== p.id).map((x) => ({ value: x.id, label: x.name }))]} /></label>
      <button type="button" className="btn btn-primary" onClick={() => { if (intervene([{ type: 'goal', who: p.id, kind, label: label.trim() || GOAL_LABEL[kind], targetId: target || null }])) setLabel(''); }}>Ziel geben</button>
    </>
  );
}
