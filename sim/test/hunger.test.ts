import { describe, expect, it } from 'vitest';
import { validate } from '../ai/interpret';
import { createWorld, parseWorldText, run } from '../engine/index';

const make = (text: string) => createWorld(parseWorldText(text, 5), 5);

describe('Machthunger und Übernatürliches', () => {
  it('Machthungrige mit Kräften wachsen ins Unvorstellbare, auch in älteren Welten', () => {
    const w = make('Zor ist 30, machtgierig und hat übernatürliche Kräfte.');
    const zor = Object.values(w.people)[0]!;
    zor.values.power = 90;
    zor.powers[0]!.might = 2000; // wie in einer früher gespeicherten Welt
    delete zor.flags['mind.awakened'];
    run(w, 104);
    expect(zor.powers[0]!.might).toBeGreaterThan(1e10);
    expect(zor.values.power).toBeGreaterThan(90);
  });
  it('die KI kann Kräfte festlegen', () => {
    const w = make('Lia ist 25.');
    const id = w.order[0]!;
    const [iv] = validate(w, { interventions: [{ type: 'addPower', who: id, kind: 'supernatural', label: 'Formt die Wirklichkeit', might: 1e15 }] }, id, '');
    expect(iv).toMatchObject({ type: 'addPower', who: id, might: 1e15 });
  });
});
