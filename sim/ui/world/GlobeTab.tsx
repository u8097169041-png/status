/** Ansicht „Welt“: die Menschheit als Ganzes und die Skala der Machtzahlen. */
import type { Id } from '../../engine/types';
import { GlobeView, MightScale } from '../../viz/index';
import { setState, useWorld } from '../store';
import { FolkView } from './FolkView';
import { NationsView } from './NationsView';

const select = (id: Id) => setState({ personId: id });

export function MightRanking() {
  const { world, rev } = useWorld();
  return <MightScale world={world} tick={rev} onSelect={select} />;
}
export function GlobeTab() {
  const { world, rev } = useWorld();
  return (
    <>
      <div className="view-head"><h2>Welt</h2></div>
      <NationsView />
      <FolkView />
      <GlobeView world={world} tick={rev} />
      <h3>Machtzahlen</h3>
      <MightRanking />
    </>
  );
}
