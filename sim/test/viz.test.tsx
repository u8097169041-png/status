// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CompareTable, DecisionExplain, DraftPortrait, GlobeView, LifeLines, MightScale, NeedsBars, Portrait, PowerLadder, RelationGraph, SocietyCharts, Sparkline, TraitProfile, TrendChart } from '../viz/index';
import { demoWorld } from '../viz/demoWorld';
import { bondsOf, segmentsOf } from '../viz/lifelines';
import { reduce } from '../viz/trend';
import { lanesFor, spreadApart, swarm } from '../viz/might';

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
let cleanup: (() => void)[] = [];
afterEach(() => { cleanup.forEach((f) => f()); cleanup = []; });
function render(node: ReactNode) {
  const el = document.createElement('div');
  document.body.append(el);
  const root = createRoot(el);
  act(() => root.render(node));
  cleanup.push(() => { act(() => root.unmount()); el.remove(); });
  return el;
}
const click = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const noNaN = (el: Element) => expect(el.innerHTML).not.toMatch(/NaN|Infinity|undefined/);

describe('viz', () => {
  const world = demoWorld();
  const ids = world.order.slice(0, 4);
  const tick = world.week;

  it('zeichnet Porträts auch für Entwürfe und Verstorbene', () => {
    const el = render(<><Portrait world={world} person={world.people.p10!} size={28} tick={tick} /><DraftPortrait seed={3} age={1} gender="diverse" size={160} /></>);
    expect(el.querySelectorAll('svg.vz-portrait')).toHaveLength(2);
    noNaN(el);
  });

  it('zeigt das Beziehungsnetz und meldet die Auswahl', () => {
    const onSelect = vi.fn();
    const el = render(<RelationGraph world={world} tick={tick} selectedId="p1" onSelect={onSelect} />);
    expect(el.querySelectorAll('[data-node]').length).toBe(world.order.filter((id) => world.people[id]!.alive).length);
    click(el.querySelector('[data-node="p0"]')!);
    expect(onSelect).toHaveBeenCalledWith('p0');
    noNaN(el);
  });

  it('bildet Lebensphasen und Partnerschaften ab', () => {
    const p = world.people.p3!;
    const segs = segmentsOf(world, p);
    expect(segs.map((s) => s.occ)).toContain('unemployed');
    segs.slice(1).forEach((s, i) => expect(s.from).toBe(segs[i]!.to));
    expect(segmentsOf(world, world.people.p10!).at(-1)!.to).toBe(world.people.p10!.death!.week);
    const bonds = bondsOf(world, world.order.map((id) => world.people[id]!));
    expect(bonds.map((b) => `${b.a}${b.b}`)).toContain('p2p3');
    const onEvent = vi.fn();
    const el = render(<LifeLines world={world} tick={tick} onSelect={() => {}} onEvent={onEvent} />);
    click(el.querySelector('g.vz-turn[role="button"]')!);
    expect(onEvent).toHaveBeenCalled();
    click([...el.querySelectorAll('button')].find((b) => b.textContent === 'Ganzes Leben')!);
    noNaN(el);
  });

  it('reduziert lange Reihen und hält die Enden', () => {
    const pts = Array.from({ length: 1000 }, (_, i) => ({ week: i * 4, v: i % 10 }));
    const out = reduce(pts, 100);
    expect(out.length).toBeLessThanOrEqual(100);
    expect([out[0], out.at(-1)]).toEqual([pts[0], pts.at(-1)]);
  });

  it('zeichnet Diagramme, Listen und Profil', () => {
    const p = world.people.p0!;
    const el = render(<>
      <TrendChart world={world} tick={tick} people={ids} metric="money" />
      <TrendChart world={world} tick={tick} people={['p5']} metric="grade" />
      <PowerLadder world={world} tick={tick} onSelect={() => {}} />
      <SocietyCharts world={world} tick={tick} />
      <TraitProfile traits={p.traits} values={p.values} />
      <NeedsBars person={p} tick={tick} />
      <Sparkline values={[]} label="leer" />
      <DecisionExplain world={world} decision={{ week: 1, action: 'a', label: 'Lernt', targetId: null, reasons: [], alternatives: [], p: 1, outcome: null }} />
    </>);
    expect(el.textContent).toContain('Machtrausch');
    expect(el.textContent).toContain('durchschnittlich');
    noNaN(el);
  });

  it('sortiert die Vergleichstabelle', () => {
    const el = render(<CompareTable world={world} tick={tick} people={ids} onSelect={() => {}} />);
    const names = () => [...el.querySelectorAll('tbody th span')].map((n) => n.textContent!);
    expect(names()[0]).toContain('Viktor');
    click([...el.querySelectorAll('thead button')].find((b) => b.textContent!.startsWith('Name'))!);
    expect(names()).toEqual([...names()].sort((a, b) => a.localeCompare(b, 'de')));
  });

  it('kommt mit neuen und leeren Welten zurecht', () => {
    const fresh = demoWorld(0, 3);
    const empty = { ...demoWorld(0, 0), id: 'leer' };
    const el = render(<>
      {[fresh, empty].map((w) => <div key={w.id}>
        <RelationGraph world={w} tick={0} selectedId={null} onSelect={() => {}} />
        <LifeLines world={w} tick={0} onSelect={() => {}} />
        <TrendChart world={w} tick={0} people={w.order} metric="mood" />
        <PowerLadder world={w} tick={0} onSelect={() => {}} />
        <SocietyCharts world={w} tick={0} />
      </div>)}
    </>);
    expect(el.textContent).toContain('Erster Messpunkt');
    noNaN(el);
  });

  it('stellt Welt und Machtskala dar', () => {
    const onSelect = vi.fn();
    const el = render(<><GlobeView world={world} tick={tick} /><MightScale world={world} tick={tick} onSelect={onSelect} /><TrendChart world={world} tick={tick} people={ids} metric="might" /></>);
    expect(el.textContent).toContain('Menschen auf der Erde');
    expect(el.textContent).toContain('unbegrenzt');
    expect(el.querySelectorAll('[data-person]').length).toBe(world.order.filter((id) => world.people[id]!.alive).length);
    click(el.querySelector('[data-person="p1"]')!);
    expect(onSelect).toHaveBeenCalledWith('p1');
    noNaN(el);
  });

  it('legt Porträts ohne Überlappung ab', () => {
    const xs = [10, 12, 14, 200];
    const lanes = lanesFor(xs, 40);
    expect(new Set(lanes.slice(0, 3)).size).toBe(3);
    const spots = swarm([20, 21, 22, 23, 24, 25, 26], 64, 32, 500);
    for (const a of spots) for (const b of spots) if (a !== b && a.lane === b.lane) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(63.9);
    const ys = spreadApart([50, 52, 51, 300], 40, 20, 320);
    const sorted = [...ys].sort((a, b) => a - b);
    sorted.slice(1).forEach((y, i) => expect(y - sorted[i]!).toBeGreaterThanOrEqual(40));
  });
});
