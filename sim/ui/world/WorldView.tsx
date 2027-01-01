/** Rahmen der laufenden Welt: Kopf, Steuerung, Ansichten, Personenseite, Blätter. */
import { Activity, ArrowLeft, BookOpen, Globe, Menu, Milestone, Orbit, Users } from 'lucide-react';
import { useEffect } from 'react';
import { flushSave, goHome } from '../actions';
import { useDesktop } from '../hooks';
import { dateLabel } from '../labels';
import { setState, useStore, useWorld, type Tab } from '../store';
import { ChronicleView } from './ChronicleView';
import { Controls } from './Controls';
import { GlobeTab } from './GlobeTab';
import { PlayArea, PlayBanner } from './Playing';
import { InterveneSheet } from './InterveneSheet';
import { LinesView } from './LinesView';
import { MenuSheet } from './MenuSheet';
import { NowView } from './NowView';
import { PeopleView } from './PeopleView';
import { PersonPage } from './PersonPage';
import { RecapSheet } from './RecapSheet';
import { RelationSheet } from './RelationSheet';
import { TrendsView } from './TrendsView';

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: 'globe', label: 'Länder', icon: Globe }, { id: 'now', label: 'Umfeld', icon: Orbit }, { id: 'people', label: 'Menschen', icon: Users }, { id: 'trends', label: 'Verläufe', icon: Activity },
  { id: 'lines', label: 'Linien', icon: Milestone }, { id: 'chronicle', label: 'Chronik', icon: BookOpen },
];
const VIEW = { now: NowView, globe: GlobeTab, people: PeopleView, trends: TrendsView, lines: LinesView, chronicle: ChronicleView };

export function WorldView() {
  const { world: w } = useWorld();
  const tab = useStore((s) => s.tab);
  const personId = useStore((s) => s.personId);
  const sheet = useStore((s) => s.sheet);
  const saveError = useStore((s) => s.saveError);
  const desktop = useDesktop();
  const playOpen = useStore((s) => s.playOpen);
  const played = w.controlledId && w.people[w.controlledId] ? w.controlledId : null;
  useEffect(() => {
    const save = () => { if (document.visibilityState === 'hidden') void flushSave(); };
    const leave = () => void flushSave();
    document.addEventListener('visibilitychange', save);
    addEventListener('pagehide', leave);
    return () => { document.removeEventListener('visibilitychange', save); removeEventListener('pagehide', leave); };
  }, []);
  const View = VIEW[tab];
  const person = personId ? w.people[personId] : undefined;
  const close = () => setState({ sheet: null });
  return (
    <div className={`world${person ? ' has-person' : ''}${playOpen && played && !person ? ' is-playing' : ''}`}>
      <header className="world-head">
        <button type="button" className="icon-btn" onClick={() => void goHome()} aria-label="Zur Startseite"><ArrowLeft size={22} /></button>
        <div className="grow"><h1>{w.name}</h1><p className="date">{dateLabel(w, w.week)}</p></div>
        <button type="button" className="icon-btn" onClick={() => setState({ sheet: { type: 'menu' } })} aria-label="Menü der Welt"><Menu size={22} /></button>
      </header>
      <Controls desktop={desktop} />
      <nav className="tabs" aria-label="Ansichten">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setState({ tab: id, ...(desktop ? {} : { personId: null, playOpen: false }) })}><Icon size={20} aria-hidden="true" /><span>{label}</span></button>
        ))}
      </nav>
      <div className="world-body">
        {saveError && <p className="save-error" role="alert">{saveError} <button type="button" className="link" onClick={() => void flushSave(true)}>Noch einmal versuchen</button></p>}
        <PlayBanner w={w} open={playOpen} />
        <div className="world-cols">
          <main className={`view view-${tab}`} key={tab} inert={!desktop && (!!person || (playOpen && !!played))}><View /></main>
          {playOpen && played && <PlayArea personId={played} hidden={!!person} />}
          {person && <PersonPage key={person.id} p={person} />}
        </div>
      </div>
      {sheet?.type === 'intervene' && <InterveneSheet who={sheet.who} section={sheet.section} onClose={close} />}
      {sheet?.type === 'relation' && <RelationSheet a={sheet.a} b={sheet.b} onClose={close} />}
      {sheet?.type === 'recap' && <RecapSheet base={sheet.base} onClose={close} />}
      {sheet?.type === 'menu' && <MenuSheet onClose={close} />}
    </div>
  );
}
