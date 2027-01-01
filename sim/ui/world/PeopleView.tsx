/** Alle Menschen mit Zustand in Worten und aktueller Handlung. */
import { Gamepad2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Portrait, Sparkline } from '../../viz/index';
import { Select } from '../bits';
import { control } from '../actions';
import { pause } from '../runner';
import { mightSentence } from './Might';
import { setState, useStore, useWorld } from '../store';
import { lastAction, moodText, roleText, sortedPeople, years } from '../words';
import { lower } from './NowView';

type Sort = 'own' | 'power' | 'mood' | 'age';
export function PeopleView() {
  const { world: w, rev } = useWorld();
  const personId = useStore((s) => s.personId);
  const [sort, setSort] = useState<Sort>('own');
  const list = sortedPeople(w);
  if (sort !== 'own') list.sort((a, b) => Number(b.alive) - Number(a.alive) || (sort === 'power' ? b.power - a.power : sort === 'mood' ? a.state.mood - b.state.mood : a.birthWeek - b.birthWeek));
  const alive = list.filter((p) => p.alive).length;
  return (
    <>
      <div className="view-head">
        <h2>{alive === 1 ? '1 Mensch' : `${alive} Menschen`}{list.length > alive && <span className="muted">, {list.length - alive} verstorben</span>}</h2>
        <Select<Sort> label="Sortieren" value={sort} onChange={setSort} options={[{ value: 'own', label: 'Deine Reihenfolge' }, { value: 'power', label: 'Mächtigste zuerst' }, { value: 'mood', label: 'Unglücklichste zuerst' }, { value: 'age', label: 'Älteste zuerst' }]} />
        <button type="button" className="btn" onClick={() => { pause(); setState({ sheet: { type: 'intervene', who: null, section: 'person' } }); }}><UserPlus size={18} /> Neue Person</button>
      </div>
      <ul className="plain-list people">
        {list.map((p) => {
          const d = lastAction(p);
          return (
            <li key={p.id}>
              <button type="button" className={`person-card${p.alive ? '' : ' is-dead'}`} aria-pressed={personId === p.id} onClick={() => setState({ personId: p.id })}>
                <Portrait world={w} person={p} size={64} tick={rev} />
                <span className="grow">
                  <strong>{p.name}</strong>
                  <small>{years(w, p)} Jahre, {roleText(w, p)}</small>
                  <span className="mood">{moodText(p)}</span>
                  {p.alive && <span className="might-line">{mightSentence(w, p)}</span>}
                  {p.alive && d && <span className="act">{p.firstName} {lower(d.label, p.firstName)}</span>}
                </span>
                {p.alive && p.history.length > 3 && <span className="spark"><Sparkline values={p.history.slice(-39).map((h) => h.mood)} width={72} height={26} label={`Stimmung von ${p.firstName} in den letzten drei Jahren`} /><small>Stimmung</small></span>}
              </button>
              {p.alive && <button type="button" className="btn btn-small take" aria-label={`${p.firstName} übernehmen`} onClick={() => control(p.id)}><Gamepad2 size={16} /> {w.controlledId === p.id ? 'Weiterspielen' : 'Übernehmen'}</button>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
