/** Text → Personen → Beziehungen → los. */
import { ArrowLeft, Dices, UserPlus } from 'lucide-react';
import { useRef, useState } from 'react';
import { aiParseWorld } from '../../ai/index';
import { parsePersonText, parseWorldText, randomDraft } from '../../engine/index';
import type { PersonDraft, WorldDraft, WorldSettings } from '../../engine/types';
import { beginWorld, goHome, resetCreate } from '../actions';
import { AiBusy, ConfirmButton, Field, Slider } from '../bits';
import { EXAMPLE_TEXT } from '../scenarios';
import { errorText, getState, newSeed, setCreate, useStore } from '../store';
import { addPerson, mergeDraft, patchPerson, removePerson } from './draft';
import { DraftCard } from './DraftCard';
import { RelationsEditor } from './RelationsEditor';

/** Unbekannte Durchschnittsperson ohne Zufallsabweichung */
function blankDraft(seed: number): PersonDraft {
  const d = randomDraft(seed, { name: 'Neue Person', age: 30 });
  const flat = <K extends string>(o: Record<K, number>) => Object.fromEntries(Object.keys(o).map((k) => [k, 50])) as Record<K, number>;
  return { ...d, key: `neu${seed % 100000}`, name: 'Neue Person', bio: '', traits: flat(d.traits), values: flat(d.values), skills: flat(d.skills), goals: [], evidence: [], conditions: [] };
}

export function CreateView() {
  const { text, draft, settings, seed } = useStore((s) => s.create);
  const ai = useStore((s) => s.ai);
  const [openKey, setOpenKey] = useState<string | null>(draft?.people[0]?.key ?? null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<AbortController | null>(null);
  const [more, setMore] = useState('');
  const result = useRef<HTMLElement>(null);
  const setDraft = (d: WorldDraft) => setCreate({ draft: d });

  const show = (d: WorldDraft, first?: string) => {
    setDraft(d);
    setOpenKey(first ?? d.people[0]?.key ?? null);
    setTimeout(() => result.current?.scrollIntoView({ block: 'start', behavior: matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 30);
  };
  const need = () => { if (text.trim().length >= 3) return true; setError('Schreib zuerst etwas über mindestens eine Person, zum Beispiel Name, Alter und wie sie ist.'); return false; };
  const recognize = (add: boolean) => {
    if (!need()) return;
    setError(null); setNotice(null);
    try {
      const s = newSeed();
      const found = parseWorldText(text, s);
      const d = add ? mergeDraft(draft, found) : found;
      setCreate({ seed: s });
      show(d, add ? d.people[draft?.people.length ?? 0]?.key : undefined);
    } catch (e) { console.error(e); setError('Der Text ließ sich nicht auswerten. Versuche es mit kürzeren Sätzen, zum Beispiel: „Mara ist 16 und sehr mutig.“'); }
  };
  const recognizeAi = async () => {
    if (!need()) return;
    setError(null); setNotice(null);
    const c = new AbortController();
    setBusy(c);
    try {
      const d = await aiParseWorld(text, seed, c.signal);
      if (!c.signal.aborted) show(d);
    } catch (e) {
      if (!c.signal.aborted) {
        if (!getState().create.draft) recognize(false);
        setNotice(`Die KI hat nicht geantwortet: ${errorText(e, 'keine Verbindung')} ${draft ? 'Deine Personen sind unverändert.' : 'Der Text wurde stattdessen ohne KI gelesen.'}`);
      }
    } finally { setBusy(null); }
  };
  const addOne = (how: 'text' | 'random' | 'blank') => {
    const s = newSeed();
    setError(null);
    try {
      let d: WorldDraft;
      if (how === 'text') {
        const r = parsePersonText(more, s, (draft?.people ?? []).map((p) => ({ key: p.key, name: p.name })));
        d = addPerson(draft, r.person, r.relations);
        setMore('');
      } else d = addPerson(draft, how === 'random' ? randomDraft(s) : blankDraft(s));
      setDraft(d);
      setOpenKey(d.people.at(-1)!.key);
    } catch (e) { console.error(e); setError('Die Person ließ sich nicht anlegen. Beschreibe sie mit anderen Worten.'); }
  };
  const begin = () => {
    if (!draft || draft.people.length === 0) return;
    const nameless = draft.people.find((p) => !p.name.trim());
    if (nameless) { setOpenKey(nameless.key); setError('Eine Person hat noch keinen Namen. Trage ihn ein, dann geht es los.'); return; }
    if (beginWorld(draft, seed, settings)) resetCreate();
  };
  const setS = (p: Partial<WorldSettings>) => setCreate({ settings: { ...settings, ...p } });
  const people = draft?.people ?? [];
  return (
    <div className="create">
      <header className="bar">
        <button type="button" className="icon-btn" onClick={() => void goHome()} aria-label="Zurück zur Startseite"><ArrowLeft size={22} /></button>
        <h1>Neue Welt</h1>
        {(text || draft) && <ConfirmButton className="btn btn-on-field" question="Text und Personen verwerfen?" yes="Verwerfen" onConfirm={() => { resetCreate(); setOpenKey(null); setError(null); }}>Leeren</ConfirmButton>}
      </header>
      <main className="create-main">
        <section className="compose">
          <h2><label htmlFor="world-text">Wer lebt in deiner Welt?</label></h2>
          <textarea id="world-text" rows={7} value={text} placeholder="Beschreibe eine oder mehrere Personen…" onChange={(e) => setCreate({ text: e.target.value })} aria-describedby="compose-help" />
          <p id="compose-help" className="compose-help">Name, Alter, Charakter, Beruf, Macht, Geld, Beziehungen: alles darf vorkommen, nichts muss. Auch klare Angaben wie „Intelligenz 50“ werden übernommen.
            {!text && <> <button type="button" className="link" onClick={() => setCreate({ text: EXAMPLE_TEXT })}>Beispiel einsetzen</button></>}</p>
          <div className="row wrap">
            <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => recognize(false)}>{people.length ? 'Neu erkennen' : 'Personen erkennen'}</button>
            {people.length > 0 && <button type="button" className="btn btn-on-field" disabled={!!busy} onClick={() => recognize(true)}>Zu den {people.length} hinzufügen</button>}
            {ai?.provider && !busy && <button type="button" className="btn btn-on-field" onClick={() => void recognizeAi()}>Mit KI genauer lesen</button>}
          </div>
          {people.length > 0 && !busy && <p className="compose-help">„Neu erkennen“ ersetzt die Personen unten.</p>}
          {busy && <AiBusy text="Die KI liest deinen Text." onCancel={() => { busy.abort(); setBusy(null); }} />}
          {error && <p className="error" role="alert">{error}</p>}
          {notice && <p className="error" role="status">{notice}</p>}
        </section>
        {draft && (
          <>
            <section ref={result} className="block" aria-label="Personen">
              <h2>{people.length === 1 ? '1 Person' : `${people.length} Personen`}</h2>
              <p className="muted">Die Werte gehen von 0 bis 100, 50 ist der Durchschnitt. Ändere, was nicht passt.</p>
              <div className="draft-grid">
                {people.map((p) => <DraftCard key={p.key} p={p} others={people.filter((o) => o.key !== p.key)} open={openKey === p.key} onToggle={() => setOpenKey(openKey === p.key ? null : p.key)}
                  onPatch={(patch, f) => setDraft(patchPerson(getState().create.draft!, p.key, patch, f))} onRemove={() => setDraft(removePerson(draft, p.key))} />)}
              </div>
              <div className="add-person">
                <Field label="Weitere Person beschreiben"><textarea rows={2} value={more} placeholder="Zum Beispiel: Ali, 17, Maras bester Freund, sehr schlau" onChange={(e) => setMore(e.target.value)} /></Field>
                <div className="row wrap">
                  <button type="button" className="btn" disabled={!more.trim()} onClick={() => addOne('text')}><UserPlus size={18} /> Hinzufügen</button>
                  <button type="button" className="btn" onClick={() => addOne('random')}><Dices size={18} /> Zufällige Person</button>
                  <button type="button" className="btn" onClick={() => addOne('blank')}>Leere Person</button>
                </div>
              </div>
            </section>
            <div className="create-side">
              <section className="block" aria-label="Beziehungen"><h2>Beziehungen</h2><RelationsEditor draft={draft} onChange={setDraft} /></section>
              <section className="block" aria-label="Einstellungen">
                <h2>Ihre Welt</h2>
                <Field label="Name der Welt"><input type="text" value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
                <Slider label="Zufall" word={settings.chance < 0.4 ? 'kaum Überraschungen' : settings.chance <= 1.3 ? 'wie im echten Leben' : 'turbulent'} min={0} max={200} value={settings.chance * 100} onChange={(v) => setS({ chance: v / 100 })} hint="100 entspricht dem echten Leben." />
                <label className="check"><input type="checkbox" checked={settings.newcomers} onChange={(e) => setS({ newcomers: e.target.checked })} /><span>Neue Menschen dürfen dazukommen<small>Kinder, Partner und Freunde von außen</small></span></label>
                {settings.newcomers && <Slider label="Höchstens so viele Menschen" word={null} min={Math.max(5, people.length)} max={80} value={Math.max(settings.maxPeople, people.length)} onChange={(v) => setS({ maxPeople: v })} hint="Viele Menschen machen die Simulation langsamer." />}
              </section>
            </div>
          </>
        )}
      </main>
      {people.length > 0 && <footer className="begin"><button type="button" className="btn btn-primary btn-big" onClick={begin}>Leben beginnen</button></footer>}
    </div>
  );
}
