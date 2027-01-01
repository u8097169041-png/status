/** Eine Person im Ganzen: Lage, Antrieb, Gründe, Beziehungen, Erinnerungen, Verlauf. */
import { Gamepad2, Hand, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { relsOf } from '../../engine/core';
import { STATES, type Person, type SimEvent, type World } from '../../engine/types';
import { DecisionExplain, METRIC_LABEL, NeedsBars, Portrait, TraitProfile, TrendChart, type Metric } from '../../viz/index';
import { Meter, Select } from '../bits';
import { dateLabel, euros, signed, SKILL_LABEL, STATE_BAD_HIGH, STATE_LABEL } from '../labels';
import { control } from '../actions';
import { pause } from '../runner';
import { setState, useStore, useWorld, type IvSection } from '../store';
import { educationText, roleText, situation, years } from '../words';
import { EventItem } from './EventItem';
import { Interview } from './Interview';
import { MightBlock } from './Might';
import { PowerCircle } from './PowerCircle';
import { isMighty } from '../../engine/seat';
import { relationSentence } from './names';

const intervene = (who: string, section: IvSection) => { pause(); setState({ sheet: { type: 'intervene', who, section } }); };

export function PersonPage({ p }: { p: Person }) {
  const { world: w, rev } = useWorld();
  const ai = useStore((s) => s.ai);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setState({ personId: null }); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);
  const active = p.goals.filter((g) => g.status === 'active').sort((a, b) => b.priority - a.priority);
  const past = p.goals.filter((g) => g.status === 'done' || g.status === 'failed').slice(-4).reverse();
  return (
    <aside className="person" aria-label={p.name}>
      <header className="person-head">
        <Portrait world={w} person={p} size={88} tick={rev} />
        <div className="grow">
          <h2 ref={head} tabIndex={-1}>{p.name}</h2>
          <p>{years(w, p)} Jahre, {roleText(w, p)}</p>
        </div>
        <button type="button" className="icon-btn" onClick={() => setState({ personId: null })} aria-label="Personenseite schließen"><X size={22} /></button>
      </header>
      <div className="person-body">
        <p className="lede">{situation(w, p)}</p>
        {p.alive && (
          <div className="row wrap">
            <button type="button" className="btn btn-primary" onClick={() => control(p.id)}><Gamepad2 size={18} /> {w.controlledId === p.id ? 'Weiterspielen' : 'Übernehmen'}</button>
            <button type="button" className="btn" onClick={() => intervene(p.id, 'text')}><Hand size={18} /> Eingreifen</button>
            <button type="button" className="btn" onClick={() => intervene(p.id, 'values')}><SlidersHorizontal size={18} /> Werte anpassen</button>
          </div>
        )}
        {p.alive && <PowerCircle w={w} p={p} />}
        {p.alive && <MightBlock w={w} p={p} />}
        <dl className="facts">
          <div><dt>Einfluss im Umfeld</dt><dd>{Math.round(p.power)}</dd></div>
          <div><dt>Ansehen</dt><dd>{Math.round(p.reputation)}</dd></div>
          <div><dt>Vermögen</dt><dd>{euros(p.money)}</dd></div>
          <div><dt>Einkommen</dt><dd>{euros(p.income)} im Monat</dd></div>
          <div className="span2"><dt>Bildung</dt><dd>{educationText(p)}</dd></div>
          {p.conditions.length > 0 && <div className="span2"><dt>Gesundheit</dt><dd>{p.conditions.map((c) => c.label).join(', ')}</dd></div>}
        </dl>
        {p.alive && <Block title="Wie es gerade geht"><div className="meters">{STATES.map((k) => <Meter key={k} label={STATE_LABEL[k]} value={p.state[k]} tone={STATE_BAD_HIGH.includes(k) ? (p.state[k] > 60 ? 'bad' : 'plain') : (p.state[k] < 30 ? 'bad' : 'plain')} />)}</div></Block>}
        {p.alive && (
          <Block title="Was treibt sie an">
            {active.length === 0 ? <p className="muted">Gerade kein festes Ziel.</p> : <ul className="plain-list goals">{active.map((g) => <li key={g.id}><Meter label={g.label} value={g.progress} text={`${Math.round(g.progress)} %`} /></li>)}</ul>}
            {past.length > 0 && <ul className="plain-list muted">{past.map((g) => <li key={g.id}>{g.status === 'done' ? 'Erreicht' : 'Gescheitert'}: {g.label}</li>)}</ul>}
            <h4>Bedürfnisse</h4>
            <NeedsBars person={p} tick={rev} />
          </Block>
        )}
        <Block title="Warum?"><Decisions w={w} p={p} /></Block>
        <Block key={isMighty(w, p) ? 'private' : 'all'} title={isMighty(w, p) ? 'Privater Kreis' : 'Beziehungen'} closed={isMighty(w, p)}><Relations w={w} p={p} /></Block>
        {ai?.provider && p.alive && years(w, p) >= 6 && <Block title={`Mit ${p.firstName} sprechen`} closed><Interview key={p.id} p={p} /></Block>}
        <Block title="Erinnerungen" closed>
          {p.memories.length === 0 ? <p className="muted">Noch nichts, das hängen geblieben ist.</p>
            : <ul className="plain-list memories">{[...p.memories].reverse().slice(0, 20).map((m, i) => <li key={i} className={m.valence < -20 ? 'is-bad' : m.valence > 20 ? 'is-good' : ''}><small>{dateLabel(w, m.week)}</small>{m.text}</li>)}</ul>}
        </Block>
        <Block title="Lebenslauf" closed><Biography w={w} p={p} /></Block>
        <Block title="Verlauf" closed><Curve p={p} /></Block>
        <Block title="Anlagen" closed>
          <TraitProfile traits={p.traits} values={p.values} />
          <h4>Fähigkeiten</h4>
          <div className="meters">{Object.entries(SKILL_LABEL).map(([k, label]) => <Meter key={k} label={label} value={p.skills[k as keyof typeof SKILL_LABEL]} />)}</div>
          {p.bio && <><h4>Beschreibung</h4><p>{p.bio}</p></>}
        </Block>
      </div>
    </aside>
  );
}
/** Aufklappbarer Abschnitt; Inhalt wird erst beim Öffnen gebaut. */
function Block({ title, closed = false, children }: { title: string; closed?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(!closed);
  return (
    <details className="pblock" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><h3>{title}</h3></summary>
      {open && <div className="pblock-body">{children}</div>}
    </details>
  );
}
function Decisions({ w, p }: { w: World; p: Person }) {
  const [more, setMore] = useState(false);
  const list = [...p.decisions].reverse().slice(0, more ? 12 : 3);
  if (list.length === 0) return <p className="muted">{p.firstName} hat noch keine Entscheidung getroffen. Lass die Zeit laufen.</p>;
  return (
    <>
      <ul className="plain-list decisions">{list.map((d, i) => (
        <li key={`${d.week}-${i}`}>
          <details open={i === 0 && !more}>
            <summary><span><small>{dateLabel(w, d.week)}{d.outcome === 'failure' ? ', misslungen' : d.outcome === 'partial' ? ', halb gelungen' : ''}</small>{d.label}</span></summary>
            <DecisionExplain world={w} decision={d} />
          </details>
        </li>))}</ul>
      {p.decisions.length > 3 && <button type="button" className="link" onClick={() => setMore(!more)}>{more ? 'Weniger zeigen' : 'Frühere Entscheidungen'}</button>}
    </>
  );
}
function Relations({ w, p }: { w: World; p: Person }) {
  const [all, setAll] = useState(false);
  const weight = (r: ReturnType<typeof relsOf>[number]) => Math.abs(r.affection) + r.fear + (r.kind === 'acquaintance' || r.kind === 'stranger' ? 0 : 60);
  const rs = relsOf(w, p.id).filter((r) => w.people[r.b]).sort((a, b) => weight(b) - weight(a));
  if (rs.length === 0) return <p className="muted">{p.firstName} kennt hier noch niemanden näher.</p>;
  return (
    <>
      <ul className="plain-list rels">{rs.slice(0, all ? 60 : 6).map((r) => (
        <li key={r.b}>
          <button type="button" onClick={() => setState({ sheet: { type: 'relation', a: p.id, b: r.b } })}>
            <Portrait world={w} person={w.people[r.b]!} size={40} tick={w.week} />
            <span className="grow"><strong>{w.people[r.b]!.firstName}</strong><small>{relationSentence(w, p.id, r.b)}</small></span>
            <span className={r.affection < -20 ? 'score bad' : r.affection > 20 ? 'score good' : 'score'} title="Zuneigung">{signed(r.affection)}</span>
          </button>
        </li>))}</ul>
      {rs.length > 6 && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? 'Weniger zeigen' : `Alle ${rs.length} zeigen`}</button>}
    </>
  );
}
function Biography({ w, p }: { w: World; p: Person }) {
  const list: SimEvent[] = [];
  for (let i = w.events.length - 1; i >= 0 && list.length < 25; i--) { const e = w.events[i]!; if (e.importance >= 40 && e.who.includes(p.id)) list.push(e); }
  return list.length === 0 ? <p className="muted">Noch keine großen Ereignisse.</p> : <ol className="plain-list events">{list.reverse().map((e) => <EventItem key={e.id} w={w} e={e} />)}</ol>;
}
function Curve({ p }: { p: Person }) {
  const { world: w, rev } = useWorld();
  const [metric, setMetric] = useState<Metric>('mood');
  return (
    <>
      <Select<Metric> label="Kennzahl" value={metric} onChange={setMetric} options={(Object.keys(METRIC_LABEL) as Metric[]).map((m) => ({ value: m, label: METRIC_LABEL[m] }))} />
      {p.history.length < 2 ? <p className="muted">Für eine Kurve braucht es ein paar Wochen.</p> : <TrendChart world={w} tick={rev} people={[p.id]} metric={metric} height={240} />}
    </>
  );
}
