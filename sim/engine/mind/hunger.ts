/** Machthunger: Wer Macht will und die Möglichkeit hat, greift nach allem. Gilt auch für gespeicherte Welten. */
import { clamp } from '../core';
import { conscienceOf } from '../globe/rulers';
import type { Person } from '../types';
import { SUPER_MIGHT } from '../persona/super';

/** 0..1: wie unbedingt jemand nach Macht greift (Wert „Macht“ ab 55, ganz ab 90). */
export const hunger = (p: Person): number => clamp((p.values.power - 55) / 35, 0, 1);
/** Handlungen, die Macht an sich reißen. */
export const GRABBING = new Set(['mind.expand', 'mind.growPower', 'mind.seize', 'mind.comeback', 'life.politics', 'life.found']);
export const LETTING_GO = new Set(['mind.abdicate', 'mind.share']);

/** Macht weckt Hunger nach mehr. Übernatürliche Kräfte erwachen einmalig zu voller Stärke. */
export function hungerTick(p: Person, age: number): void {
  if (!p.flags['mind.awakened']) {
    for (const s of p.powers) if (s.kind === 'supernatural') s.might = Math.max(s.might, SUPER_MIGHT[s.label] ?? 0);
    p.flags['mind.awakened'] = 1;
  }
  if (age < 16) return;
  let might = 0;
  for (const s of p.powers) might += s.might;
  const taste = clamp(Math.max(Math.log10(might + 1) / 4, (p.power - 60) / 30), 0, 1);
  if (taste < 0.1) return;
  const ceiling = conscienceOf(p) > 0.5 ? 60 : 100;
  if (p.values.power < ceiling) p.values.power = Math.min(ceiling, p.values.power + taste * 3);
}
