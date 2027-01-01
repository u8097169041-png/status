import { describe, expect, it } from 'vitest';
import { createWorld, parseWorldText, run } from '../engine/index';
import { isMighty, seatOf } from '../engine/seat';

const first = (text: string) => {
  const w = createWorld(parseWorldText(text, 3), 3);
  return { w, p: Object.values(w.people)[0]! };
};
describe('Amt und Machtkreis', () => {
  it('nennt Amt, Land und Regierungsform', () => {
    const a = first('Anna ist 50 und Bundeskanzlerin von Deutschland.');
    expect(seatOf(a.w, a.p)).toMatchObject({ place: 'Deutschland', regime: 'Demokratie' });
    expect(seatOf(a.w, a.p)!.title).toMatch(/von Deutschland$/);
    const b = first('Boris ist 60 und Diktator von Russland. Er ist grausam.');
    expect(seatOf(b.w, b.p)!.regime).toBe('Diktatur');
    run(a.w, 8);
    expect(isMighty(a.w, a.p)).toBe(true);
  });
  it('lässt gewöhnliche Menschen im privaten Kreis', () => {
    const { w, p } = first('Tom ist 30 und Lehrer.');
    expect(seatOf(w, p)).toBeNull();
    expect(isMighty(w, p)).toBe(false);
  });
});
