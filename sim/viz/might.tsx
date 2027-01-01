/** Machtskala: logarithmisch von weniger als einem Menschen bis über die Menschheit hinaus, „unbegrenzt“ am Ende. */
import { formatMight, mightNumber } from '../engine/globe/index';
import { UNLIMITED_MIGHT, type Person, type World } from '../engine/types';
import { Portrait } from './portrait';
import { peopleOf, shortNames, useWidth, type Base, type OnSelect } from './shared';

const GERMANY = 8.4e7;
const NARROW = 620; // darunter steht die Skala senkrecht
const LO = -1; // 0,1 Menschen
const isUnlimited = (v: number) => v >= UNLIMITED_MIGHT * 0.99;
const log = (v: number) => Math.log10(Math.max(0.1, v));

const marksFor = (w: World) => [
  { v: 1, label: '1 Mensch' }, { v: 30, label: 'Schulklasse' }, { v: 1000, label: 'Dorf' }, { v: 1e5, label: 'Stadt' },
  { v: GERMANY, label: 'Deutschland' }, { v: w.globe.population, label: 'Menschheit' },
];

/** Schiebt Positionen auseinander (Abstand `gap`) innerhalb von lo..hi. */
export function spreadApart(ys: number[], gap: number, lo: number, hi: number): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a]! - ys[b]!);
  const out = [...ys];
  order.forEach((k, i) => { out[k] = Math.max(out[k]!, i ? out[order[i - 1]!]! + gap : lo); });
  for (let i = order.length - 1; i >= 0; i--) out[order[i]!] = Math.min(out[order[i]!]!, i === order.length - 1 ? hi : out[order[i + 1]!]! - gap);
  return out;
}
/** Verteilt Marken an Positionen `xs` (aufsteigend) auf Reihen, sodass sich in keiner etwas überlappt. */
export function lanesFor(xs: number[], width: number): number[] {
  const end: number[] = [];
  return xs.map((x) => {
    let lane = end.findIndex((e) => x - width / 2 >= e);
    if (lane < 0) lane = end.length;
    end[lane] = x + width / 2;
    return lane;
  });
}
const NUDGE = 96; // so weit darf ein Porträt seitlich von seinem Punkt abrücken
/** Lässt jedes Porträt so weit nach unten rutschen, wie Platz ist. */
function settle(out: { x: number; lane: number }[], gap: number) {
  for (const o of [...out].sort((a, b) => a.lane - b.lane)) {
    for (let l = 0; l < o.lane; l++) if (out.every((q) => q.lane !== l || Math.abs(q.x - o.x) >= gap - 0.01)) { o.lane = l; break; }
  }
  return out;
}
/** Porträts auf möglichst wenige Reihen: abwechselnd verteilt und seitlich auseinandergeschoben. */
export function swarm(xs: number[], gap: number, lo: number, hi: number): { x: number; lane: number }[] {
  const fits = Math.max(1, Math.floor((hi - lo) / gap) + 1);
  for (let rows = Math.max(1, Math.ceil(xs.length / fits)); ; rows++) {
    const out = xs.map((x, i) => ({ x, lane: i % rows }));
    for (let l = 0; l < rows; l++) {
      const mine = out.filter((o) => o.lane === l);
      spreadApart(mine.map((o) => o.x), gap, lo, hi).forEach((x, i) => { mine[i]!.x = x; });
    }
    if ((rows >= 4 && rows * fits >= xs.length) || out.every((o, i) => Math.abs(o.x - xs[i]!) <= NUDGE)) return settle(out, gap);
  }
}

interface Props { world: World; tick: number; onSelect: OnSelect; people: Person[]; names: Map<string, string>; width: number; top: number }

function Entry({ p, world, tick, names, size }: Pick<Props, 'world' | 'tick' | 'names'> & { p: Person; size: number }) {
  return (
    <>
      <Portrait world={world} person={p} size={size} tick={tick} />
      <span className="vz-might-who"><b>{names.get(p.id)}</b><small>{isUnlimited(p.might.total) ? 'unbegrenzt' : mightNumber(p.might.total)}</small></span>
    </>
  );
}
const buttonProps = (p: Person, w: World, onSelect: OnSelect) => ({
  type: 'button' as const, 'data-person': p.id, onClick: () => onSelect(p.id), title: `${p.name}: ${formatMight(p.might.total, w)}`, 'aria-label': `${p.name}: ${formatMight(p.might.total, w)}`,
});

function Horizontal({ people, width, top, ...rest }: Props) {
  const { world, onSelect } = rest;
  const slot = 64, laneH = 66, zone = 76, pad = 34;
  const end = width - zone;
  const x = (v: number) => (isUnlimited(v) ? width - zone / 2 : pad + ((log(v) - LO) / (top - LO)) * (end - pad - 22));
  const sorted = [...people].sort((a, b) => a.might.total - b.might.total);
  const spots = swarm(sorted.map((p) => x(p.might.total)), slot, slot / 2, width - slot / 2);
  const xs = spots.map((s) => s.x);
  const lanes = spots.map((s) => s.lane);
  const rows = Math.max(1, ...lanes.map((l) => l + 1));
  const axis = rows * laneH + 14;
  const marks = marksFor(world);
  const markLanes = lanesFor(marks.map((m) => x(m.v)), 100);
  const human = x(world.globe.population);
  const height = axis + 70;
  return (
    <div className="vz-might-box" style={{ height }}>
      <svg width={width} height={height} aria-hidden="true">
        <rect className="vz-might-beyond" x={human} y={0} width={Math.max(0, end - 8 - human)} height={axis} />
        <rect className="vz-might-unlimited" x={end + 4} y={0} width={zone - 4} height={axis} />
        <line className="vz-might-axis" x1={pad} x2={end - 8} y1={axis} y2={axis} />
        <line className="vz-might-axis is-gap" x1={end - 8} x2={width} y1={axis} y2={axis} />
        <line className="vz-might-human" x1={human} x2={human} y1={0} y2={axis} />
        {sorted.map((p, i) => (
          <g key={p.id}>
            <path className="vz-leader" d={`M${xs[i]},${axis - lanes[i]! * laneH - 8} L${x(p.might.total)},${axis}`} />
            <circle className="vz-dot" cx={x(p.might.total)} cy={axis} r={4} />
          </g>
        ))}
        {marks.map((m, i) => (
          <g key={m.label}>
            <line className="vz-might-axis" x1={x(m.v)} x2={x(m.v)} y1={axis} y2={axis + 6 + markLanes[i]! * 30} />
            <text className="vz-might-mark" x={x(m.v)} y={axis + 20 + markLanes[i]! * 30} textAnchor="middle">{m.label}</text>
            <text className="vz-axis" x={x(m.v)} y={axis + 33 + markLanes[i]! * 30} textAnchor="middle">{mightNumber(m.v)}</text>
          </g>
        ))}
        <text className="vz-might-mark" x={width - zone / 2} y={axis + 20} textAnchor="middle">unbegrenzt</text>
        <text className="vz-axis" x={width - zone / 2} y={axis + 33} textAnchor="middle">∞</text>
      </svg>
      {sorted.map((p, i) => (
        <button key={p.id} className="vz-might-item" {...buttonProps(p, world, onSelect)} style={{ left: xs[i]! - slot / 2, top: axis - (lanes[i]! + 1) * laneH - 6, width: slot }}>
          <Entry p={p} size={36} {...rest} />
        </button>
      ))}
    </div>
  );
}

function Vertical({ people, width, top, ...rest }: Props) {
  const { world, onSelect } = rest;
  const axis = 96, row = 40, zone = 56, pad = 20;
  const height = Math.max(540, people.length * row + 2 * zone);
  const bottom = height - pad;
  const y = (v: number) => (isUnlimited(v) ? zone / 2 : bottom - ((log(v) - LO) / (top - LO)) * (bottom - zone - 10));
  const sorted = [...people].sort((a, b) => b.might.total - a.might.total);
  const ys = spreadApart(sorted.map((p) => y(p.might.total)), row, row / 2, height - row / 2);
  const marks = marksFor(world);
  const markYs = spreadApart(marks.map((m) => y(m.v)), 30, zone + 14, height - 14);
  const human = y(world.globe.population);
  return (
    <div className="vz-might-box" style={{ height }}>
      <svg width={width} height={height} aria-hidden="true">
        <rect className="vz-might-unlimited" x={0} y={0} width={width} height={zone - 4} />
        <rect className="vz-might-beyond" x={0} y={zone} width={width} height={Math.max(0, human - zone)} />
        <line className="vz-might-axis" x1={axis} x2={axis} y1={zone} y2={bottom} />
        <line className="vz-might-axis is-gap" x1={axis} x2={axis} y1={0} y2={zone} />
        <line className="vz-might-human" x1={axis - 6} x2={axis + 20} y1={human} y2={human} />
        <text className="vz-might-mark" x={axis - 10} y={zone / 2 - 2} textAnchor="end">unbegrenzt</text>
        <text className="vz-axis" x={axis - 10} y={zone / 2 + 12} textAnchor="end">∞</text>
        {marks.map((m, i) => (
          <g key={m.label}>
            <path className="vz-leader" d={`M${axis - 6},${markYs[i]} L${axis},${y(m.v)}`} />
            <text className="vz-might-mark" x={axis - 10} y={markYs[i]! - 2} textAnchor="end">{m.label}</text>
            <text className="vz-axis" x={axis - 10} y={markYs[i]! + 11} textAnchor="end">{mightNumber(m.v)}</text>
          </g>
        ))}
        {sorted.map((p, i) => (
          <g key={p.id}>
            <path className="vz-leader" d={`M${axis},${y(p.might.total)} L${axis + 22},${ys[i]}`} />
            <circle className="vz-dot" cx={axis} cy={y(p.might.total)} r={4} />
          </g>
        ))}
      </svg>
      {sorted.map((p, i) => (
        <button key={p.id} className="vz-might-item is-row" {...buttonProps(p, world, onSelect)} style={{ left: axis + 22, top: ys[i]! - row / 2 + 2, height: row - 4 }}>
          <Entry p={p} size={34} {...rest} />
        </button>
      ))}
    </div>
  );
}

export function MightScale({ world, tick, onSelect }: Base & { onSelect: OnSelect }) {
  const [wrap, width] = useWidth<HTMLDivElement>(900);
  const people = peopleOf(world).filter((p) => p.alive);
  const names = shortNames(people);
  const finite = people.map((p) => p.might.total).filter((v) => !isUnlimited(v));
  const top = Math.max(log(world.globe.population) + 1, Math.ceil(log(Math.max(1, ...finite))));
  const ranked = [...people].sort((a, b) => b.might.total - a.might.total);
  const props = { world, tick, onSelect, people, names, width, top };
  return (
    <div className="vz vz-might" ref={wrap}>
      <p className="vz-note">Machtzahl: Gegen wie viele Durchschnittsmenschen könnte sich jemand mit allem, was ihm gehorcht, durchsetzen? Jeder Schritt auf der Skala ist ein Vielfaches.</p>
      {!people.length ? <p className="vz-empty">Noch niemand auf der Skala.</p> : width < NARROW ? <Vertical {...props} /> : <Horizontal {...props} />}
      {people.length > 0 && (
        <>
          <h4>Woraus die Macht besteht</h4>
          <ol className="vz-might-list">
            {ranked.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => onSelect(p.id)}>{p.name}</button>
                <b>{formatMight(p.might.total, world)}</b>
                <small>{p.might.parts.slice(0, 3).map((x) => `${x.label} ${mightNumber(x.value)}`).join(' · ') || 'noch nichts Besonderes'}</small>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
