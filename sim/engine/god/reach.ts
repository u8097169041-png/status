import type { Person } from '../types';

export function addFollowers(p: Person, label: string, more: number, week: number): void {
  const x = p.powers.find((y) => y.label === label);
  if (x) x.might = Math.min(x.might + more, 5e8);
  else p.powers.push({ id: `${p.id}-g${p.powers.length}`, sinceWeek: week, kind: 'followers', label, might: more, reliability: 85 });
}
