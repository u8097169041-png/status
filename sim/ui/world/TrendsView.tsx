/** Verläufe: Kurven, Machtleiter, Gesellschaft, Tabelle. */
import { useState } from 'react';
import { living } from '../../engine/core';
import type { Id, World } from '../../engine/types';
import { CompareTable, METRIC_LABEL, PowerLadder, SocietyCharts, TrendChart, type Metric } from '../../viz/index';
import { Segments, Select } from '../bits';
import { setState, useWorld } from '../store';
import { MightRanking } from './GlobeTab';

type Part = 'curves' | 'power' | 'society' | 'table';
type Span = 'all' | '520' | '156' | '52';
const MAX_CURVES = 6;
const select = (id: Id) => setState({ personId: id });
export function TrendsView() {
  const { world: w, rev } = useWorld();
  const [part, setPart] = useState<Part>('curves');
  const [metric, setMetric] = useState<Metric>('mood');
  const [span, setSpan] = useState<Span>('all');
  const [chosen, setChosen] = useState<Id[]>(() => living(w).slice(0, 4).map((p) => p.id));
  const people = chosen.filter((id) => w.people[id]);
  return (
    <>
      <div className="view-head"><Segments<Part> label="Darstellung" value={part} onChange={setPart} options={[{ value: 'curves', label: 'Kurven' }, { value: 'power', label: 'Macht' }, { value: 'society', label: 'Alle' }, { value: 'table', label: 'Tabelle' }]} /></div>
      {part === 'curves' && (
        <>
          <div className="row wrap">
            <Select<Metric> label="Kennzahl" value={metric} onChange={setMetric} options={(Object.keys(METRIC_LABEL) as Metric[]).map((m) => ({ value: m, label: METRIC_LABEL[m] }))} />
            <Select<Span> label="Zeitraum" value={span} onChange={setSpan} options={[{ value: 'all', label: 'Gesamte Zeit' }, { value: '520', label: 'Letzte 10 Jahre' }, { value: '156', label: 'Letzte 3 Jahre' }, { value: '52', label: 'Letztes Jahr' }]} />
          </div>
          <PeoplePicker w={w} chosen={people} onChange={setChosen} max={MAX_CURVES} />
          {people.length === 0 ? <p className="empty">Wähle oben mindestens eine Person.</p>
            : w.week < 8 ? <p className="empty">Für eine Kurve braucht es ein paar Wochen. Lass die Zeit laufen.</p>
              : <TrendChart world={w} tick={rev} people={people} metric={metric} weeks={span === 'all' ? undefined : Number(span)} height={340} />}
        </>
      )}
      {part === 'power' && <><p className="muted">Wer kann andere zu etwas bringen? Der Vergleich gilt gegenüber dem Vorjahr.</p><PowerLadder world={w} tick={rev} onSelect={select} /><h3>Machtzahlen</h3><MightRanking /></>}
      {part === 'society' && <SocietyCharts world={w} tick={rev} />}
      {part === 'table' && <CompareTable world={w} tick={rev} people={living(w).map((p) => p.id)} onSelect={select} />}
    </>
  );
}
export function PeoplePicker({ w, chosen, onChange, max }: { w: World; chosen: Id[]; onChange: (ids: Id[]) => void; max: number }) {
  return (
    <div className="picker" role="group" aria-label={`Personen, höchstens ${max}`}>
      {w.order.map((id) => {
        const on = chosen.includes(id);
        return <button type="button" key={id} className="chip" aria-pressed={on} disabled={!on && chosen.length >= max} onClick={() => onChange(on ? chosen.filter((x) => x !== id) : [...chosen, id])}>{w.people[id]!.firstName}</button>;
      })}
    </div>
  );
}
