/** Eine Person des Entwurfs: Kernwerte mit Regler und Beleg, alles Weitere aufklappbar. */
import { ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { SKILLS, STATES, TRAITS, VALUES, type EducationLevel, type Gender, type GoalKind, type Occupation, type PersonDraft, type Trait } from '../../engine/types';
import { DraftPortrait } from '../../viz/index';
import { ConfirmButton, Field, NumberInput, Select, Slider } from '../bits';
import { EDU_LABEL, GENDER_LABEL, GOAL_LABEL, occLabel, OCCUPATIONS, ORIENTATION_LABEL, SKILL_LABEL, STATE_DEFAULT, STATE_LABEL, TRAIT_LABEL, VALUE_LABEL } from '../labels';
import { evidenceFor } from './draft';
import { mightText, PowerList } from './PowerFields';
import { draftSeed } from './seed';

const CORE: readonly Trait[] = ['conscientiousness', 'empathy', 'ambition', 'courage'];
type Patch = (p: Partial<PersonDraft>, field?: string) => void;

export function DraftCard({ p, others, open, onToggle, onPatch, onRemove }: {
  p: PersonDraft; others: { key: string; name: string }[]; open: boolean; onToggle: () => void; onPatch: Patch; onRemove: () => void;
}) {
  const trait = (t: Trait) => (
    <Slider key={t} label={TRAIT_LABEL[t]} value={p.traits[t]} note={evidenceFor(p, t, p.traits[t])} onChange={(v) => onPatch({ traits: { ...p.traits, [t]: v } }, t)} />
  );
  return (
    <article className={`draft-card${open ? ' is-open' : ''}`}>
      <button type="button" className="draft-head" aria-expanded={open} onClick={onToggle}>
        <DraftPortrait seed={draftSeed(p)} age={p.age} gender={p.gender} size={60} />
        <span className="grow">
          <strong>{p.name || 'Ohne Namen'}</strong>
          <small>{Math.round(p.age)} Jahre, {p.jobTitle || occLabel(p.occupation, p.gender)}</small>
          <small>Intelligenz <b>{Math.round(p.traits.intelligence)}</b>, Macht <b>{Math.round(p.basePower)}</b></small>
          {!!p.powers?.length && <small>{p.powers.map((x) => `${x.label || 'Kraft'} (${mightText(x.might)})`).join(', ')}</small>}
        </span>
        <ChevronDown size={22} className="chev" />
      </button>
      {open && (
        <div className="draft-body">
          <div className="fields">
            <Field label="Name" className="span2"><input type="text" value={p.name} maxLength={60} onChange={(e) => onPatch({ name: e.target.value }, 'name')} /></Field>
            <Field label="Alter"><NumberInput label="Alter" value={Math.round(p.age)} min={0} max={105} onChange={(v) => onPatch({ age: v }, 'age')} /></Field>
            <Field label="Geschlecht"><Select<Gender> value={p.gender} onChange={(v) => onPatch({ gender: v }, 'gender')} options={(Object.keys(GENDER_LABEL) as Gender[]).map((g) => ({ value: g, label: GENDER_LABEL[g] }))} /></Field>
            <Field label="Lebenslage"><Select<Occupation> value={p.occupation} onChange={(v) => onPatch({ occupation: v }, 'occupation')} options={OCCUPATIONS.map((o) => ({ value: o, label: occLabel(o, p.gender) }))} /></Field>
            <Field label="Beruf"><input type="text" value={p.jobTitle ?? ''} placeholder="keiner" maxLength={60} onChange={(e) => onPatch({ jobTitle: e.target.value || null }, 'jobTitle')} /></Field>
            <Field label="Geld in €" className="span2"><NumberInput label="Geld in Euro" value={Math.round(p.money)} min={-10_000_000} max={2_000_000_000} onChange={(v) => onPatch({ money: v }, 'money')} /></Field>
          </div>
          <div className="sliders">
            {trait('intelligence')}
            <Slider label="Macht" value={p.basePower} note={evidenceFor(p, 'power', p.basePower) ?? evidenceFor(p, 'basePower', p.basePower)} onChange={(v) => onPatch({ basePower: v }, 'power')} />
            {CORE.map(trait)}
          </div>
          <More title="Besondere Kräfte" count={p.powers?.length}>
            <PowerList list={p.powers ?? []} onChange={(i, x) => onPatch({ powers: (p.powers ?? []).map((o, j) => (j === i ? { ...o, ...x } : o)) }, 'powers')}
              onRemove={(i) => onPatch({ powers: (p.powers ?? []).filter((_, j) => j !== i) }, 'powers')} onAdd={(x) => onPatch({ powers: [...(p.powers ?? []), x] }, 'powers')} />
          </More>
          <More title="Ziele" count={p.goals.length}><Goals p={p} others={others} onPatch={onPatch} /></More>
          <More title="Alle Anlagen"><div className="sliders">{TRAITS.filter((t) => t !== 'intelligence' && !CORE.includes(t)).map(trait)}
            <Slider label="Ansehen" value={p.reputation} note={evidenceFor(p, 'reputation', p.reputation)} onChange={(v) => onPatch({ reputation: v }, 'reputation')} /></div></More>
          <More title="Was ihr oder ihm wichtig ist"><div className="sliders">{VALUES.map((k) => <Slider key={k} label={VALUE_LABEL[k]} value={p.values[k]} note={evidenceFor(p, `values.${k}`, p.values[k])} onChange={(v) => onPatch({ values: { ...p.values, [k]: v } }, `values.${k}`)} />)}</div></More>
          <More title="Fähigkeiten"><div className="sliders">{SKILLS.map((k) => <Slider key={k} label={SKILL_LABEL[k]} value={p.skills[k]} note={evidenceFor(p, k, p.skills[k])} onChange={(v) => onPatch({ skills: { ...p.skills, [k]: v } }, k)} />)}</div></More>
          <More title="Wie es gerade geht">
            <div className="sliders">{STATES.map((k) => {
              const v = p.state[k];
              return <Slider key={k} label={STATE_LABEL[k]} value={v ?? STATE_DEFAULT[k]} note={v === undefined ? 'Ergibt sich aus Alter und Anlagen, solange du nichts änderst.' : evidenceFor(p, k, v)} onChange={(n) => onPatch({ state: { ...p.state, [k]: n } }, k)} />;
            })}</div>
            {p.conditions.length > 0 && <ul className="chips" aria-label="Erkrankungen">{p.conditions.map((c, i) => (
              <li key={c.key + i}>{c.label}<button type="button" aria-label={`${c.label} entfernen`} onClick={() => onPatch({ conditions: p.conditions.filter((_, j) => j !== i) })}><X size={16} /></button></li>))}</ul>}
          </More>
          <More title="Herkunft und Beschreibung">
            <div className="fields">
              <Field label="Abschluss"><Select<EducationLevel> value={p.educationLevel} onChange={(v) => onPatch({ educationLevel: v }, 'educationLevel')} options={(Object.keys(EDU_LABEL) as EducationLevel[]).map((e) => ({ value: e, label: EDU_LABEL[e] }))} /></Field>
              <Field label="Orientierung"><Select value={p.orientation} onChange={(v) => onPatch({ orientation: v }, 'orientation')} options={(Object.keys(ORIENTATION_LABEL) as PersonDraft['orientation'][]).map((o) => ({ value: o, label: ORIENTATION_LABEL[o] }))} /></Field>
              <Field label="Beschreibung" className="span2"><textarea rows={3} value={p.bio} onChange={(e) => onPatch({ bio: e.target.value })} /></Field>
            </div>
          </More>
          <ConfirmButton className="btn btn-quiet" question={`${p.name || 'Diese Person'} entfernen? Auch die Beziehungen verschwinden.`} yes="Entfernen" onConfirm={onRemove}><Trash2 size={18} /> Person entfernen</ConfirmButton>
        </div>
      )}
    </article>
  );
}
function More({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="more">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><span>{title}{count ? <span className="muted"> {count}</span> : null}</span><ChevronDown size={20} className="chev" /></button>
      {open && <div className="more-body">{children}</div>}
    </section>
  );
}
function Goals({ p, others, onPatch }: { p: PersonDraft; others: { key: string; name: string }[]; onPatch: Patch }) {
  const set = (i: number, patch: Partial<PersonDraft['goals'][number]>) => onPatch({ goals: p.goals.map((g, j) => (j === i ? { ...g, ...patch } : g)) });
  return (
    <div className="goals-edit">
      {p.goals.length === 0 && <p className="muted">Ohne Vorgabe sucht sich die Person selbst Ziele.</p>}
      {p.goals.map((g, i) => (
        <div key={i} className="goal-edit">
          <Select<GoalKind> label="Art des Ziels" value={g.kind} options={(Object.keys(GOAL_LABEL) as GoalKind[]).map((k) => ({ value: k, label: GOAL_LABEL[k] }))} onChange={(k) => set(i, { kind: k, label: g.label === GOAL_LABEL[g.kind] || !g.label ? GOAL_LABEL[k] : g.label })} />
          <button type="button" className="icon-btn" aria-label="Ziel entfernen" onClick={() => onPatch({ goals: p.goals.filter((_, j) => j !== i) })}><X size={20} /></button>
          <input type="text" aria-label="Ziel in Worten" value={g.label} maxLength={100} onChange={(e) => set(i, { label: e.target.value })} />
          {others.length > 0 && <select aria-label="Betrifft" value={g.targetKey ?? ''} onChange={(e) => set(i, { targetKey: e.target.value || undefined })}>
            <option value="">betrifft niemand Bestimmtes</option>{others.map((o) => <option key={o.key} value={o.key}>betrifft {o.name}</option>)}</select>}
        </div>
      ))}
      <button type="button" className="btn" onClick={() => onPatch({ goals: [...p.goals, { kind: 'recognition', label: GOAL_LABEL.recognition }] })}><Plus size={18} /> Ziel hinzufügen</button>
    </div>
  );
}
