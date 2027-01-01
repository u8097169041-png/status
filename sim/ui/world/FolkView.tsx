/** Das Volk: Beherrschte Länder mit ihren Meinungsgruppen, darunter der Rest der Menschheit. */
import { areaPopulation, folkName, mean, POLICY_KEYS, POLICY_LABEL, setPolicy, split, thought } from '../../engine/folk/index';
import { mightNumber } from '../../engine/globe/index';
import type { FolkArea, World } from '../../engine/types';
import { Meter } from '../bits';
import { mutateWorld, setState, useWorld } from '../store';

const people = (n: number) => mightNumber(Math.round(n));

function Groups({ w, a }: { w: World; a: FolkArea }) {
  const total = areaPopulation(w, a);
  return (
    <ul className="folk-groups">
      {a.groups.map((g) => {
        const s = split(g.support);
        return (
          <li key={g.key}>
            <strong>{folkName(w, g.key)}</strong> <span className="muted">{people(total * g.share)} Menschen</span>
            <Meter label="Zustimmung" value={g.support} tone={g.support >= 50 ? 'good' : 'bad'} text={`${Math.round(s.pro * 100)} % dafür, ${Math.round(s.contra * 100)} % dagegen`} />
            <p className="muted">{thought(w, a, g)}</p>
          </li>
        );
      })}
    </ul>
  );
}

function Policy({ w, a }: { w: World; a: FolkArea }) {
  const ruler = a.rulerId!;
  return (
    <details>
      <summary>Wie regiert wird{a.manual ? ' (von dir festgelegt)' : ''}</summary>
      {POLICY_KEYS.map((k) => (
        <label className="field" key={k}>
          <span>{POLICY_LABEL[k]}: {Math.round(a.policy[k])}</span>
          <input type="range" min={0} max={100} value={Math.round(a.policy[k])} onChange={(e) => mutateWorld((x) => setPolicy(x, ruler, { ...a.policy, [k]: Number(e.target.value) }))} />
        </label>
      ))}
      {a.manual && <button type="button" className="btn" onClick={() => mutateWorld((x) => setPolicy(x, ruler, null))}>Wieder selbst entscheiden lassen</button>}
      <p className="muted">Gilt für alle Gebiete von {w.people[ruler]?.firstName}. Die Meinung ändert sich über Monate.</p>
    </details>
  );
}

function Area({ w, a, open }: { w: World; a: FolkArea; open?: boolean }) {
  const ruler = a.rulerId ? w.people[a.rulerId] : undefined;
  return (
    <details className="folk-area" open={open}>
      <summary><strong>{a.name.charAt(0).toUpperCase() + a.name.slice(1)}</strong> <span className="muted">{people(areaPopulation(w, a))} · Zustimmung {Math.round(mean(a, 'support'))}</span></summary>
      {ruler && <p>Herrschaft: <button type="button" className="link" onClick={() => setState({ personId: ruler.id })}>{ruler.name}</button>{a.conquered ? ' (erobert)' : ''}</p>}
      {ruler && <Policy w={w} a={a} />}
      <Groups w={w} a={a} />
    </details>
  );
}

export function FolkView() {
  const { world: w } = useWorld();
  if (!w.folk) return <p className="muted">Die Volksgruppen erscheinen, sobald die Zeit weiterläuft.</p>;
  const areas = w.folk.areas.filter((a) => areaPopulation(w, a) >= 1).sort((a, b) => areaPopulation(w, b) - areaPopulation(w, a));
  const ruled = areas.filter((a) => a.rulerId);
  const rest = areas.filter((a) => !a.rulerId);
  return (
    <section aria-label="Volk">
      {ruled.length > 0 && <>
        <h3>Beherrschtes Volk: {people(ruled.reduce((s, a) => s + areaPopulation(w, a), 0))} Menschen</h3>
        {ruled.map((a, i) => <Area key={a.key} w={w} a={a} open={i === 0} />)}
      </>}
      {rest.length > 0 && <details>
        <summary><strong>{ruled.length ? 'Der Rest der Welt' : 'Die Menschheit in Gruppen'}</strong></summary>
        {rest.map((a) => <Area key={a.key} w={w} a={a} />)}
      </details>}
    </section>
  );
}
