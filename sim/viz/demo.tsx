/** Demo nur zur Ansicht während der Entwicklung; wird nicht ausgeliefert. ?theme=dark|light &years= &n= */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../ui/tokens.css';
import type { Id } from '../engine/types';
import { demoWorld } from './demoWorld';
import { CompareTable, DecisionExplain, DraftPortrait, GlobeView, LifeLines, MightScale, NeedsBars, Portrait, PowerLadder, RelationGraph, SocietyCharts, Sparkline, TraitProfile, TrendChart } from './index';

const q = new URLSearchParams(location.search);
document.documentElement.dataset.theme = q.get('theme') ?? 'light';
const world = demoWorld(Number(q.get('years') ?? 20), Number(q.get('n') ?? 12));
const ids = world.order.slice(0, 5);

function Demo() {
  const [sel, setSel] = useState<Id | null>(q.get('sel'));
  const t = world.week;
  const p = world.people[sel ?? 'p0']!;
  const S = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => <section id={id}><h3>{title}</h3>{children}</section>;
  return (
    <main style={{ maxWidth: 1080, margin: '0 auto', padding: 12 }}>
      <S id="might" title="Machtzahl"><MightScale world={world} tick={t} onSelect={setSel} /></S>
      <S id="globe" title="Welt"><GlobeView world={world} tick={t} /></S>
      <S id="mtrend" title="Machtzahl im Verlauf"><TrendChart world={world} tick={t} people={ids} metric="might" /></S>
      <S id="graph" title="Netz"><RelationGraph world={world} tick={t} selectedId={sel} onSelect={setSel} onSelectPair={() => {}} /></S>
      <S id="lives" title="Lebenslinien"><LifeLines world={world} tick={t} onSelect={setSel} /></S>
      <S id="trend" title="Stimmung"><TrendChart world={world} tick={t} people={ids} metric="mood" /></S>
      <S id="money" title="Vermögen"><TrendChart world={world} tick={t} people={ids.slice(0, 3)} metric="money" /></S>
      <S id="grade" title="Note"><TrendChart world={world} tick={t} people={['p0', 'p5']} metric="grade" weeks={520} height={200} /></S>
      <S id="ladder" title="Machtleiter"><div style={{ maxWidth: 460 }}><PowerLadder world={world} tick={t} onSelect={setSel} /></div></S>
      <S id="society" title="Gesellschaft"><SocietyCharts world={world} tick={t} /><Sparkline values={p.history.slice(-30).map((s) => s.mood)} label="Stimmung" /></S>
      <S id="profile" title="Profil"><TraitProfile traits={p.traits} values={p.values} /><NeedsBars person={p} tick={t} /></S>
      <S id="decision" title="Entscheidung">
        <div style={{ maxWidth: 420 }}>
          <DecisionExplain world={world} decision={{ week: 900, action: 'x', label: 'Sucht Verbündete gegen Viktor', targetId: 'p1', p: 0.41, outcome: 'partial', reasons: [{ label: 'Fühlt sich kontrolliert', weight: 2.1 }, { label: 'Hat Rückhalt bei Lena', weight: 1.2 }, { label: 'Angst vor Folgen', weight: -1.4 }], alternatives: [{ label: 'Anpassen und schweigen', p: 0.33 }, { label: 'Offen widersprechen', p: 0.004 }] }} />
        </div>
      </S>
      <S id="table" title="Vergleich"><CompareTable world={world} tick={t} people={world.order} onSelect={setSel} /></S>
      <S id="faces" title="Porträts">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {world.order.map((id) => <Portrait key={id} world={world} person={world.people[id]!} size={Number(q.get('face') ?? 120)} tick={t} />)}
          {[1, 8, 16, 40, 70, 88].map((a, i) => <DraftPortrait key={a} seed={i * 331 + 5} age={a} gender={i % 2 ? 'female' : 'male'} size={120} />)}
          {world.order.map((id) => <Portrait key={id} world={world} person={world.people[id]!} size={28} tick={t} />)}
        </div>
      </S>
    </main>
  );
}
document.body.style.cssText = 'margin:0;background:var(--bg);color:var(--ink);font-family:var(--font)';
createRoot(document.getElementById('root')!).render(<Demo />);
