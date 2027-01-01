/** Eingreifen: erzählen, Schicksal, Werte, Beziehung, Ziele, neue Person. Alles über applyIntervention. */
import { useState } from 'react';
import { living } from '../../engine/core';
import type { Id } from '../../engine/types';
import { Segments, Select, Sheet } from '../bits';
import { setState, useWorld, type IvSection } from '../store';
import { FatePart } from './iv/Fate';
import { GoalsPart } from './iv/Goals';
import { NewPersonPart } from './iv/NewPerson';
import { PowersPart } from './iv/Powers';
import { RelationPart } from './iv/Relation';
import { TextPart } from './iv/Text';
import { ValuesPart } from './iv/Values';

const SECTIONS: { value: IvSection; label: string }[] = [
  { value: 'text', label: 'In Worten' }, { value: 'fate', label: 'Schicksal' }, { value: 'values', label: 'Werte' }, { value: 'powers', label: 'Kräfte' }, { value: 'relation', label: 'Beziehung' }, { value: 'goals', label: 'Ziele' }, { value: 'person', label: 'Neue Person' },
];
export function InterveneSheet({ who, section, onClose }: { who: Id | null; section: IvSection; onClose: () => void }) {
  const { world: w } = useWorld();
  const people = living(w);
  const [part, setPart] = useState<IvSection>(people.length ? section : 'person');
  const [sel, setSel] = useState<Id>(who && w.people[who]?.alive ? who : (people[0]?.id ?? ''));
  const p = w.people[sel];
  const done = () => setState({ sheet: null });
  return (
    <Sheet title="Eingreifen" onClose={onClose} wide>
      <Segments<IvSection> label="Art des Eingriffs" value={part} onChange={setPart} options={SECTIONS} />
      {part !== 'person' && people.length > 0 && (
        <label className="field"><span>{part === 'text' ? 'Wer ist gemeint, wenn du „sie“ oder „er“ schreibst?' : 'Um wen geht es?'}</span>
          <Select value={sel} onChange={setSel} options={people.map((x) => ({ value: x.id, label: x.name }))} /></label>
      )}
      {part === 'person' ? <NewPersonPart w={w} done={done} />
        : !p ? <p className="empty">Niemand lebt mehr. Füge eine neue Person hinzu.</p>
          : part === 'text' ? <TextPart w={w} focus={sel} done={done} />
            : part === 'fate' ? <FatePart w={w} who={sel} done={done} />
              : part === 'powers' ? <PowersPart key={sel} p={p} />
              : part === 'values' ? <ValuesPart key={sel} w={w} p={p} done={done} />
                : part === 'relation' ? <RelationPart key={sel} w={w} a={sel} done={done} />
                  : <GoalsPart key={sel} w={w} p={p} />}
    </Sheet>
  );
}
