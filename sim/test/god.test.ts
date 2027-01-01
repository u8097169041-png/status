import { describe, expect, it } from 'vitest';
import { createWorld, parseWorldText, run } from '../engine/index';
import { godlike } from '../engine/god/index';

const TEXT = 'Ich bin 18 Jahre alt und in meiner menschlichen Gestalt ein extrem mächtiger Mafia-Boss. Ich bin der mächtigste Mafia-Boss der Welt. Ich besitze die Fähigkeiten von Thanos, Godzilla und Ant-Man. Ich kann mich teleportieren. Gleichzeitig beherrsche ich Shapeshifting. Meine mächtigste Fähigkeit ist die vollständige Kontrolle über die Realität.';
const me = (w: ReturnType<typeof createWorld>) => Object.values(w.people).find((p) => p.origin === 'user')!;

describe('Übermächtige', () => {
  it('werden erkannt und leben kein Alltagsleben', () => {
    const draft = parseWorldText(TEXT, 3);
    expect(draft.people.map((p) => p.name)).not.toContain('Gleichzeitig');
    const w = createWorld(draft, 3);
    run(w, 520);
    const p = me(w);
    expect(godlike(p)).toBe(true);
    expect(p.alive && p.prisonUntil === null && p.state.health === 100).toBe(true);
    expect(p.money).toBeGreaterThan(1e12);
    expect(p.decisions).toHaveLength(0);
    expect(w.politics!.nations.some((n) => n.rulerId === p.id)).toBe(true);
    expect(w.events.filter((e) => e.kind === 'power' && e.who[0] === p.id).length).toBeGreaterThan(20);
  }, 30_000);
  it('erwachen auch in gespeicherten Welten aus der alten, gekürzten Beschreibung', () => {
    const w = createWorld(parseWorldText('Leon ist 18 und Geschäftsführer.', 4), 4);
    const p = me(w);
    p.bio = TEXT.slice(0, 130);
    p.powers = [];
    run(w, 2);
    expect(godlike(p)).toBe(true);
  });
  it('lassen gewöhnliche Menschen unberührt', () => {
    const w = createWorld(parseWorldText('Anna ist 30 und Lehrerin.', 5), 5);
    run(w, 52);
    expect(Object.values(w.people).some(godlike)).toBe(false);
  });
});
