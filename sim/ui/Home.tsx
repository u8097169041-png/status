/** Startseite: gespeicherte Welten, neue Welt, Beispiele, Import. */
import { Plus, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DraftPortrait } from '../viz/index';
import { beginFromText, beginToday, importText, openWorld, refreshWorlds, removeWorld } from './actions';
import { ConfirmButton, Field, Sheet } from './bits';
import { listNames } from './labels';
import { SCENARIOS } from './scenarios';
import { isPersistent, type WorldMeta } from './storage';
import { setCreate, setState, useStore } from './store';

export function Home() {
  const worlds = useStore((s) => s.worlds);
  const hasDraft = useStore((s) => !!s.create.draft || s.create.text.trim().length > 0);
  const [importing, setImporting] = useState(false);
  const [starting, setStarting] = useState<string | null>(null);
  useEffect(() => { void refreshWorlds(); }, []);
  const startScenario = (id: string) => {
    const s = SCENARIOS.find((x) => x.id === id)!;
    setStarting(id);
    setTimeout(() => { beginFromText(s.name, s.text); setStarting(null); }, 20); // erst den Zustand zeigen, dann rechnen
  };
  const adjust = (text: string) => { setCreate({ text, draft: null }); setState({ screen: 'create' }); };
  return (
    <div className="home">
      <header className="home-head">
        <h1>Parallelleben</h1>
        <p>Länder, Macht und Menschen: Sieh zu, wie Regierungen handeln und wie die Bevölkerung darauf antwortet.</p>
        <div className="row wrap">
          <button type="button" className="btn btn-primary btn-big" onClick={() => setState({ screen: 'create' })}><Plus size={20} /> {hasDraft ? 'Entwurf weiterbearbeiten' : 'Neue Welt'}</button>
          <button type="button" className="btn btn-on-field" onClick={() => setImporting(true)}><Upload size={18} /> Importieren</button>
        </div>
      </header>
      <main className="home-main">
        <section aria-label="Welt heute">
          <h2>Weltpolitik</h2>
          <ul className="plain-list scenario-list">
            <li><button type="button" className="scenario" onClick={beginToday} disabled={starting !== null}><strong>Welt heute</strong><span>Regierungen ab Januar 2027, Gesetze, Wahlen, Kriege und die Stimmung der Bevölkerung.</span><small>31 Länder, 186 Gruppen</small></button></li>
          </ul>
        </section>
        {worlds && worlds.length > 0 && (
          <section aria-label="Deine Welten">
            <h2>Deine Welten</h2>
            <ul className="plain-list world-list">{worlds.map((w) => <WorldRow key={w.id} w={w} />)}</ul>
          </section>
        )}
        <section aria-label="Beispiele">
          <h2>{worlds?.length ? 'Beispiele' : 'Gleich loslegen'}</h2>
          <ul className="plain-list scenario-list">
            {SCENARIOS.map((s) => (
              <li key={s.id}>
                <button type="button" className="scenario" onClick={() => startScenario(s.id)} disabled={starting !== null}>
                  <strong>{s.name}</strong><span>{starting === s.id ? 'Die Welt entsteht…' : s.teaser}</span><small>{s.people}</small>
                </button>
                {hasDraft
                  ? <ConfirmButton className="link" question="Dein angefangener Entwurf wird dabei ersetzt." yes="Ersetzen" onConfirm={() => adjust(s.text)}>Vorher anpassen</ConfirmButton>
                  : <button type="button" className="link" onClick={() => adjust(s.text)}>Vorher anpassen</button>}
              </li>
            ))}
          </ul>
        </section>
        {worlds && !isPersistent() && <p className="muted foot-note">In diesem Fenster kann nichts dauerhaft gespeichert werden. Sichere Welten, die du behalten willst, im Menü der Welt mit „Exportieren“.</p>}
      </main>
      {importing && <ImportSheet onClose={() => setImporting(false)} />}
    </div>
  );
}
function WorldRow({ w }: { w: WorldMeta }) {
  const year = w.startYear + Math.floor(w.week / 52);
  const names = w.people.map((p) => p.name.split(' ')[0]!);
  return (
    <li>
      <button type="button" className="world-row" onClick={() => void openWorld(w.id)}>
        <span className="faces">{w.people.slice(0, 5).map((p, i) => <DraftPortrait key={i} seed={p.seed} age={p.age} gender={p.gender} size={44} />)}</span>
        <span className="grow"><strong>{w.name}</strong><small>Jahr {year}{w.week >= 52 ? `, ${Math.floor(w.week / 52)} ${w.week < 104 ? 'Jahr' : 'Jahre'} gelebt` : ''}</small>
          <small>{names.length === 0 ? 'Länder und Bevölkerungsgruppen' : names.length > 4 ? `${names.slice(0, 4).join(', ')} und ${names.length - 4} weitere` : listNames(names)}</small></span>
      </button>
      <div className="world-del">
        <ConfirmButton className="link" question={`„${w.name}“ endgültig löschen?`} yes="Löschen" onConfirm={() => void removeWorld(w.id)}>Löschen</ConfirmButton>
      </div>
    </li>
  );
}
function ImportSheet({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const go = async (t: string) => { setError(await importText(t)); };
  return (
    <Sheet title="Welt importieren" onClose={onClose} footer={<button type="button" className="btn btn-primary" disabled={!text.trim()} onClick={() => void go(text)}>Importieren</button>}>
      <p>Wähle eine exportierte Datei oder füge ihren Inhalt ein.</p>
      <input ref={file} type="file" accept=".json,application/json,text/plain" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) f.text().then(go, () => setError('Die Datei ließ sich nicht lesen. Füge ihren Inhalt stattdessen unten ein.'));
        e.target.value = '';
      }} />
      <button type="button" className="btn" onClick={() => file.current?.click()}><Upload size={18} /> Datei wählen</button>
      <Field label="Inhalt einfügen"><textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} /></Field>
      {error && <p className="error" role="alert">{error}</p>}
    </Sheet>
  );
}
