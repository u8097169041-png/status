/** Weltkarte aus Kacheln: Länder antippen, Lage ablesen, Weltgeschehen verfolgen, KI-Weltregie. */
import { Sparkles, Swords } from 'lucide-react';
import { useRef, useState } from 'react';
import { aiDirect } from '../../ai/index';
import { GROUPS, leaderName, moodOf, nationPopulation, relationOf, warsOf } from '../../engine/nations/index';
import { NATIONS } from '../../engine/nations/data';
import { mightNumber } from '../../engine/globe/index';
import type { Nation, World } from '../../engine/types';
import { AiBusy, Meter, Segments } from '../bits';
import { dateLabel } from '../labels';
import { pause } from '../runner';
import { mutateWorld, setState, useStore, useWorld } from '../store';

const TILE = new Map(NATIONS.map((n) => [n[0], { x: n[7], y: n[8] }]));
type Layer = 'approval' | 'stability' | 'bloc';
const LAYERS = [{ value: 'approval', label: 'Zustimmung' }, { value: 'stability', label: 'Stabilität' }, { value: 'bloc', label: 'Lager' }] as const;
const GOV = { democracy: 'Demokratie', autocracy: 'Autokratie', monarchy: 'Monarchie' };
const BLOC = { west: 'Westliches Bündnis', east: 'Östliches Bündnis', free: 'Blockfrei' };
const BLOC_SHORT = { west: 'W', east: 'O', free: '–' };
const level = (v: number) => (v < 35 ? 'low' : v < 55 ? 'mid' : 'high');

function Detail({ w, n }: { w: World; n: Nation }) {
  const p = w.politics!;
  const others = p.nations.filter((x) => x !== n).map((x) => [x, relationOf(p, n, x)] as const).sort((a, b) => b[1] - a[1]);
  const friends = others.filter((x) => x[1] > 30).slice(0, 4).map((x) => x[0].name);
  const foes = others.filter((x) => x[1] < -30).slice(-4).map((x) => x[0].name);
  const ruler = n.rulerId ? w.people[n.rulerId] : undefined;
  return (
    <div className="nat-card" aria-live="polite">
      <h4>{n.name}</h4>
      <p className="muted">{GOV[n.gov]} · {mightNumber(Math.round(nationPopulation(w, n)))} Menschen · {BLOC[n.bloc]}</p>
      <p>Regierung: {ruler ? <button type="button" className="link" onClick={() => setState({ personId: ruler.id })}>{ruler.name}</button> : n.office ?? leaderName(w, n)}</p>
      {n.office && !ruler && <p className="muted nat-legend">Ausgangslage Januar 2027, Zustimmung geschätzt. Alles Weitere ist Simulation.</p>}
      {n.nextVote !== undefined && !ruler && n.gov === 'democracy' && <p>Nächste Wahl: {dateLabel(w, n.nextVote)}</p>}
      <div className="meters">
        <Meter label="Zustimmung" value={n.approval} tone={n.approval >= 50 ? 'good' : 'bad'} />
        <Meter label="Stabilität" value={n.stability} tone={n.stability >= 50 ? 'good' : 'bad'} />
        <Meter label="Wirtschaft" value={n.economy} />
        <Meter label="Militär" value={n.military} />
      </div>
      {n.groups && <><h4>Bevölkerung</h4>{n.groups.map((g) => {
        const name = GROUPS.find((x) => x.key === g.key)?.name ?? g.key;
        return <Meter key={g.key} label={`${name} (${Math.round(g.share * 100)} %): ${moodOf(g.satisfaction)}`} value={g.satisfaction} tone={g.satisfaction >= 48 ? 'good' : 'bad'} />;
      })}</>}
      {!!n.laws?.length && <p>Zuletzt beschlossen: {n.laws.join(', ')}</p>}
      {warsOf(p, n.key).map((x) => <p className="nat-war" key={x.a + x.b}><Swords size={16} aria-hidden="true" /> Im Krieg mit {p.nations.find((q) => q.key === (x.a === n.key ? x.b : x.a))?.name}: {x.reason}</p>)}
      {friends.length > 0 && <p>Verbündet: {friends.join(', ')}</p>}
      {foes.length > 0 && <p>Verfeindet: {foes.join(', ')}</p>}
    </div>
  );
}

function Peoples({ w, onPick }: { w: World; onPick: (key: string) => void }) {
  const all = w.politics!.nations.flatMap((n) => (n.groups ?? []).map((g) => ({ n, g, people: nationPopulation(w, n) * g.share })));
  if (!all.length) return null;
  const worst = [...all].sort((a, b) => a.g.satisfaction - b.g.satisfaction).slice(0, 6);
  return (
    <div className="nat-card">
      <h4>Stimmung der Bevölkerung</h4>
      {GROUPS.map((d) => {
        const mine = all.filter((x) => x.g.key === d.key);
        const people = mine.reduce((a, x) => a + x.people, 0);
        const value = mine.reduce((a, x) => a + x.g.satisfaction * x.people, 0) / Math.max(1, people);
        return <Meter key={d.key} label={`${d.name}: ${mightNumber(Math.round(people))}`} value={value} tone={value >= 48 ? 'good' : 'bad'} />;
      })}
      <h4>Am unzufriedensten</h4>
      <ul className="nat-list">{worst.map(({ n, g }) => <li key={n.key + g.key}><button type="button" className="link" onClick={() => onPick(n.key)}>{n.name}: {GROUPS.find((x) => x.key === g.key)?.name}</button> – {moodOf(g.satisfaction)} ({Math.round(g.satisfaction)})</li>)}</ul>
    </div>
  );
}

function Director() {
  const ai = useStore((s) => s.ai);
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const abort = useRef<AbortController | null>(null);
  if (!ai?.provider) return <p className="muted">Die KI-Weltregie erscheint, wenn eine KI verfügbar ist (in der Claude-Ansicht dieser Seite).</p>;
  async function go() {
    pause();
    setBusy(true);
    setNote('');
    abort.current = new AbortController();
    try {
      const news = await mutateWorld((x) => aiDirect(x, wish, abort.current!.signal));
      mutateWorld(() => {}); // Ergebnis anzeigen und speichern
      setNote(news?.length ? news.map((n) => `${n.title}: ${n.text}`).join('\n\n') : 'Die KI hat nichts Brauchbares geliefert.');
      setWish('');
    } catch (e) { setNote(e instanceof Error ? e.message : 'Das hat nicht geklappt.'); } finally { setBusy(false); }
  }
  return (
    <div className="nat-card">
      <h4>KI-Weltregie</h4>
      <p className="muted">Die KI erfindet die nächsten Wendungen aus der aktuellen Lage. Das zählt zu deinem Claude-Kontingent.</p>
      <label className="field"><span>Wunsch (freiwillig)</span><input type="text" value={wish} maxLength={300} onChange={(e) => setWish(e.target.value)} placeholder="z. B. eine Krise in Europa" /></label>
      {busy ? <AiBusy text="Die Welt dreht sich weiter." onCancel={() => abort.current?.abort()} /> : <button type="button" className="btn btn-primary" onClick={() => void go()}><Sparkles size={18} /> Was passiert als Nächstes?</button>}
      {note && <p className="nat-note" role="status">{note}</p>}
    </div>
  );
}

export function NationsView() {
  const { world: w } = useWorld();
  const [layer, setLayer] = useState<Layer>('approval');
  const [sel, setSel] = useState<string | null>(null);
  const p = w.politics;
  if (w.era === 'premodern') return null;
  if (!p) return <p className="muted">Die Länder erscheinen, sobald die Zeit weiterläuft.</p>;
  const chosen = p.nations.find((n) => n.key === sel) ?? p.nations.find((n) => n.rulerId) ?? p.nations.find((n) => n.key === 'DE')!;
  const news = w.events.filter((e) => e.kind === 'society' && e.importance >= 34).slice(-10).reverse();
  return (
    <section aria-label="Länder">
      <Segments label="Karte zeigt" value={layer} options={[...LAYERS]} onChange={setLayer} />
      <div className="nat-map">
        {p.nations.map((n) => {
          const war = warsOf(p, n.key).length > 0;
          const value = layer === 'stability' ? n.stability : n.approval;
          const tone = layer === 'bloc' ? n.bloc : level(value);
          const label = layer === 'bloc' ? BLOC_SHORT[n.bloc] : String(Math.round(value));
          return (
            <button type="button" key={n.key} className={`nat-tile nat-${tone}`} style={{ gridColumn: TILE.get(n.key)!.x + 1, gridRow: TILE.get(n.key)!.y + 1 }}
              aria-pressed={chosen.key === n.key} aria-label={`${n.name}, ${layer === 'bloc' ? BLOC[n.bloc] : `${label} von 100`}${war ? ', im Krieg' : ''}`} onClick={() => setSel(n.key)}>
              <strong>{n.key}</strong><span>{war ? '⚔' : ''}{n.rulerId ? '♛' : ''}{label}</span>
            </button>
          );
        })}
      </div>
      <p className="muted nat-legend">{layer === 'bloc' ? 'W westlich · O östlich · – blockfrei' : 'Rot: unter 35 · Gelb: 35 bis 54 · Grün: ab 55'} · ⚔ Krieg · ♛ von deinen Menschen regiert</p>
      <Detail w={w} n={chosen} />
      <Peoples w={w} onPick={setSel} />
      {p.wars.length > 0 && <><h4>Laufende Kriege</h4><ul className="nat-list">{p.wars.map((x) => <li key={x.a + x.b}><Swords size={16} aria-hidden="true" /> {p.nations.find((n) => n.key === x.a)?.name} gegen {p.nations.find((n) => n.key === x.b)?.name}, seit {dateLabel(w, x.since)}</li>)}</ul></>}
      <Director />
      {news.length > 0 && <><h4>Weltgeschehen</h4><ul className="nat-list">{news.map((e) => <li key={e.id}><span className="muted">{dateLabel(w, e.week)}</span><br /><strong>{e.title}</strong><br />{e.text}</li>)}</ul></>}
    </section>
  );
}
