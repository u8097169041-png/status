/** Einzelperson: Persönlichkeit, Bedürfnisse, Begründung einer Entscheidung. */
import { clamp } from '../engine/core';
import { NEEDS, TRAITS, VALUES, type Decision, type Person, type Trait, type Value, type World } from '../engine/types';
import { deviationText, NEED_LABEL, needText, num, TRAIT_LABEL, VALUE_LABEL } from './labels';

const NEED_LOW = 30;

function Deviations({ title, rows }: { title: string; rows: { id: string; label: string; v: number }[] }) {
  return (
    <section>
      <h4>{title}</h4>
      <ul className="vz-dev">
        {rows.map((r) => {
          const d = clamp(r.v) - 50;
          return (
            <li key={r.id}>
              <span className="vz-dev-label">{r.label}</span>
              <span className="vz-dev-track" aria-hidden="true"><i className={d >= 0 ? 'is-pos' : 'is-neg'} style={{ width: `${Math.abs(d)}%`, left: `${d >= 0 ? 50 : 50 + d}%` }} /></span>
              <b className="vz-value">{num(r.v)}</b>
              <small>{deviationText(r.v)}</small>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function TraitProfile({ traits, values }: { traits: Record<Trait, number>; values?: Record<Value, number> }) {
  return (
    <div className="vz vz-profile">
      <Deviations title="Persönlichkeit" rows={TRAITS.map((t) => ({ id: t, label: TRAIT_LABEL[t], v: traits[t] }))} />
      {values && <Deviations title="Werte" rows={VALUES.map((v) => ({ id: v, label: VALUE_LABEL[v], v: values[v] }))} />}
      <p className="vz-note">Mitte ist der Bevölkerungsdurchschnitt (50).</p>
    </div>
  );
}

export function NeedsBars({ person }: { person: Person; tick: number }) {
  return (
    <ul className="vz vz-needs">
      {NEEDS.map((n) => {
        const v = clamp(person.needs[n]);
        const low = v < NEED_LOW;
        return (
          <li key={n} className={low ? 'is-low' : undefined}>
            <span>{NEED_LABEL[n]}</span>
            <small>{low ? '⚠ ' : ''}{needText(v)}</small>
            <span className="vz-track" role="meter" aria-label={NEED_LABEL[n]} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-valuetext={needText(v)}><i style={{ width: `${v}%` }} /></span>
          </li>
        );
      })}
    </ul>
  );
}

const OUTCOME = { success: '✓ gelungen', partial: '◐ teilweise gelungen', failure: '✗ gescheitert' } as const;
const percent = (p: number) => (p > 0 && p < 0.01 ? '<1 %' : `${num(p * 100)} %`);

export function DecisionExplain({ world, decision: d }: { world: World; decision: Decision }) {
  const target = d.targetId ? world.people[d.targetId] : undefined;
  const max = Math.max(0.001, ...d.reasons.map((r) => Math.abs(r.weight)));
  const options = [{ label: d.label, p: d.p, chosen: true }, ...d.alternatives.map((a) => ({ ...a, chosen: false }))];
  return (
    <div className="vz vz-decision">
      <header>
        <b>{d.label}</b>
        <small>{world.startYear + Math.floor(d.week / 52)}{target ? ` · betrifft ${target.name}` : ''}{d.outcome ? ` · ${OUTCOME[d.outcome]}` : ''}</small>
      </header>
      <h4>Warum</h4>
      {d.reasons.length === 0 && <p className="vz-note">Keine besonderen Gründe: Alltag.</p>}
      <ul className="vz-reasons">
        {d.reasons.map((r, i) => {
          const share = (Math.abs(r.weight) / max) * 50;
          const pos = r.weight >= 0;
          return (
            <li key={i}>
              <span>{r.label}</span>
              <b className="vz-value">{pos ? '+' : '−'}<span className="vz-sr">{pos ? ' dafür' : ' dagegen'}</span></b>
              <span className="vz-dev-track" aria-hidden="true"><i className={pos ? 'is-pos' : 'is-neg'} style={{ width: `${share}%`, left: `${pos ? 50 : 50 - share}%` }} /></span>
            </li>
          );
        })}
      </ul>
      {d.reasons.length > 0 && <p className="vz-note vz-poles"><span>← spricht dagegen</span><span>spricht dafür →</span></p>}
      <h4>Was auch möglich war</h4>
      <ul className="vz-options">
        {options.map((o, i) => (
          <li key={i} className={o.chosen ? 'is-chosen' : undefined}>
            <span>{o.chosen ? 'Gewählt: ' : ''}{o.label}</span>
            <b className="vz-value">{percent(o.p)}</b>
            <span className="vz-track"><i style={{ width: `${clamp(o.p * 100)}%` }} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
