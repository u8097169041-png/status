/** Bezeichnungen, die andere Module liefern (defensiv, solange sie fehlen). */
import * as interventions from '../../engine/interventions';
import * as social from '../../engine/social/index';
import type { FateKey, Intervention } from '../../engine/interventions';
import type { Id, World } from '../../engine/types';
import { GOAL_LABEL, relLabel, SKILL_LABEL, STATE_LABEL, TRAIT_LABEL, VALUE_LABEL, NEED_LABEL } from '../labels';
import { relationText } from '../words';

const FATE_FALLBACK: Record<FateKey, string> = {
  lottery: 'Lottogewinn', inheritance: 'Erbschaft', bankruptcy: 'Pleite', jobLoss: 'Job verlieren', promotion: 'Beförderung', newJob: 'Neue Stelle', accident: 'Unfall', illness: 'Krankheit',
  recovery: 'Genesung', scandal: 'Skandal', fame: 'Berühmt werden', arrest: 'Verhaftung', release: 'Entlassung aus der Haft', betrayal: 'Verrat', breakup: 'Trennung', fallInLove: 'Verlieben',
  reconcile: 'Versöhnung', fight: 'Heftiger Streit', powerGain: 'Mehr Macht', powerLoss: 'Macht verlieren', burglary: 'Einbruch', schoolChange: 'Schulwechsel', therapy: 'Therapie', pregnancy: 'Schwangerschaft',
  death: 'Tod', recession: 'Wirtschaftskrise', boom: 'Aufschwung',
};
const given = (interventions as unknown as { FATE_LABEL?: Partial<Record<FateKey, { label: string }>> }).FATE_LABEL;
export const fateLabel = (k: FateKey) => given?.[k]?.label.replace(/ (mit|durch|in)? ?…$/, '') ?? FATE_FALLBACK[k];
export const PAIR_FATES: readonly FateKey[] = ['betrayal', 'breakup', 'fallInLove', 'reconcile', 'fight'];
export const WORLD_FATES: readonly FateKey[] = ['recession', 'boom'];

const describe = (social as { describeRelation?: (w: World, a: Id, b: Id) => string }).describeRelation;
/** Wie a zu b steht, in einem Satz. */
export function relationSentence(w: World, a: Id, b: Id): string {
  return describe?.(w, a, b) || `${w.people[b]?.firstName ?? ''} ist für ${w.people[a]?.firstName ?? ''}: ${relationText(w, a, b)}.`;
}

export function fieldLabel(field: string): string {
  const [group, key = ''] = field.split('.');
  const maps: Record<string, Record<string, string>> = { traits: TRAIT_LABEL, state: STATE_LABEL, needs: NEED_LABEL, skills: SKILL_LABEL, values: VALUE_LABEL };
  if (group === 'basePower') return 'Macht';
  if (group === 'reputation') return 'Ansehen';
  if (group === 'money') return 'Geld';
  return maps[group!]?.[key] ?? field;
}
/** Ein Eingriff in Worten, für die Vorschau. */
export function describeIv(w: World, iv: Intervention): string {
  const n = (id: Id) => w.people[id]?.firstName ?? 'jemand';
  switch (iv.type) {
    case 'set': return `${n(iv.who)}: ${fieldLabel(iv.field)} auf ${Math.round(iv.value).toLocaleString('de-DE')}`;
    case 'identity': return `${n(iv.who)}: ${iv.patch.name ? `heißt jetzt ${iv.patch.name}` : 'neue Beschreibung'}`;
    case 'fate': return WORLD_FATES.includes(iv.key) ? `${fateLabel(iv.key)} für alle` : `${fateLabel(iv.key)}: ${n(iv.who)}${iv.other ? ` und ${n(iv.other)}` : ''}`;
    case 'relation': return `${n(iv.a)} und ${n(iv.b)}: ${[iv.kind && `${n(iv.b)} ist ${relLabel(iv.kind, w.people[iv.b]?.gender ?? 'diverse')}`,
      iv.affection !== undefined && `Zuneigung ${Math.round(iv.affection)}`, iv.trust !== undefined && `Vertrauen ${Math.round(iv.trust)}`, iv.fear !== undefined && `Furcht ${Math.round(iv.fear)}`].filter(Boolean).join(', ') || 'Beziehung ändert sich'}`;
    case 'goal': return `Neues Ziel für ${n(iv.who)}: ${iv.label || GOAL_LABEL[iv.kind]}`;
    case 'dropGoal': return `${n(iv.who)} gibt ein Ziel auf: ${w.people[iv.who]?.goals.find((g) => g.id === iv.goalId)?.label ?? ''}`;
    case 'addPerson': return `Neue Person: ${iv.draft.name}, ${Math.round(iv.draft.age)} Jahre`;
    case 'addPower': return `${n(iv.who)} bekommt: ${iv.label}`;
    case 'removePower': return `${n(iv.who)} verliert: ${w.people[iv.who]?.powers?.find((x) => x.id === iv.powerId)?.label ?? 'eine Kraft'}`;
    case 'custom': return `${iv.title}. ${iv.text}`;
  }
}
