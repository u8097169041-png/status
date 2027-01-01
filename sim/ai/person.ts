/** KI-Person prüfen, begrenzen und mit dem Regelentwurf zusammenführen. */
import { SKILLS, STATES, TRAITS, VALUES, type PersonDraft, POWER_SOURCE_KINDS, UNLIMITED_MIGHT } from '../engine/types';
import { EDUCATION, GENDERS, GOAL_KINDS, isBlocked, list, MONEY_MAX, MONEY_MIN, num, obj, OCCUPATIONS, ORIENTATIONS, pick, str } from './common';

const MAX_GOALS = 5;
const MAX_EVIDENCE = 14;
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Feldnamen vereinheitlichen: 'traits.intelligence' -> 'intelligence', 'basePower' -> 'power'. */
const field = (f: string) => {
  const last = f.startsWith('values.') || f.startsWith('skills.') ? f : f.replace(/^(traits|state)\./, '');
  return last === 'basePower' ? 'power' : last === 'job' ? 'jobTitle' : last === 'education' ? 'educationLevel' : last;
};
/** Kleine Modelle antworten gelegentlich auf einer Skala 0–1 oder 0–10. */
function scaleOf(rec: Record<string, unknown>): number {
  const v = Object.values(rec).map((x) => num(x)).filter((x): x is number => x !== null);
  if (v.length < 6) return 1;
  const max = Math.max(...v);
  return max <= 0 ? 1 : max <= 1 ? 100 : max <= 10 ? 10 : 1;
}

export function mergePerson(rawValue: unknown, base: PersonDraft, source: string, resolveKey: (k: unknown) => string | null): PersonDraft {
  const raw = obj(rawValue);
  const pinned = new Set(base.pinned.map(field));
  const isPinned = (...names: string[]) => names.some((n) => pinned.has(n));
  const rec = <K extends string>(group: string, keys: readonly K[], from: Record<K, number>): Record<K, number> => {
    const r = obj(raw[group]);
    const scale = scaleOf(r);
    // 'power' und 'pleasure' gibt es auch als Wert; dort zählt nur der volle Pfad als festgelegt
    return Object.fromEntries(keys.map((k) => {
      const v = num(r[k]);
      const fixed = isPinned(`${group}.${k}`) || (k !== 'power' && isPinned(k));
      return [k, fixed || v === null ? from[k] : Math.round(Math.min(100, v * scale))];
    })) as Record<K, number>;
  };
  const choose = <T>(name: string, v: T | null, fallback: T): T => (isPinned(name) || v === null ? fallback : v);

  const age = Math.round(choose('age', num(raw.age, 0, 110), base.age) * 10) / 10;
  const aiName = str(raw.name, 60);
  const name = aiName && (!isPinned('name') || plain(aiName).includes(plain(base.name))) ? aiName : base.name;
  let occupation = choose('occupation', pick(raw.occupation, OCCUPATIONS), base.occupation);
  if (!isPinned('occupation') && occupation !== 'ruler') {
    if (age < 6) occupation = 'infant';
    else if (age < 14 || occupation === 'infant') occupation = 'pupil';
  }
  const noJob = ['infant', 'pupil', 'unemployed', 'retired', 'homemaker'].includes(occupation);
  let educationLevel = choose('educationLevel', pick(raw.educationLevel, EDUCATION), base.educationLevel);
  if (!isPinned('educationLevel')) {
    const highest = age < 9 ? 0 : age < 15 ? 1 : age < 17 ? 3 : age < 20 ? 5 : 8;
    educationLevel = EDUCATION[Math.min(highest, EDUCATION.indexOf(educationLevel))]!;
  }

  const state: PersonDraft['state'] = { ...base.state };
  for (const k of STATES) {
    const v = num(obj(raw.state)[k]);
    if (v !== null && !isPinned(k)) state[k] = Math.round(v);
  }
  const goals = list(raw.goals).flatMap((g): PersonDraft['goals'] => {
    const o = obj(g);
    const label = str(o.label, 120);
    if (!label || isBlocked(label)) return [];
    const target = resolveKey(o.targetKey);
    return [{ kind: pick(o.kind, GOAL_KINDS) ?? 'custom', label, ...(target ? { targetKey: target } : {}) }];
  }).slice(0, MAX_GOALS);
  const conditions = list(raw.conditions).flatMap((c): PersonDraft['conditions'] => {
    const o = obj(c);
    const label = str(o.label, 60);
    if (!label || isBlocked(label)) return [];
    return [{ key: plain(str(o.key, 40) || label).replace(/ /g, '_').slice(0, 40), label, severity: num(o.severity, 1) ?? 40 }];
  }).slice(0, 5);

  const text = plain(source);
  const evidence = [...base.evidence.filter((e) => isPinned(field(e.field)))];
  const seen = new Set(evidence.map((e) => field(e.field)));
  const add = (f: string, t: string) => { if (f && t && !seen.has(field(f))) { seen.add(field(f)); evidence.push({ field: field(f), text: t }); } };
  for (const e of list(raw.evidence)) {
    const o = obj(e);
    const quote = str(o.quote, 160).replace(/^[„“"»«]+|[„“"»«]+$/g, '');
    const why = str(o.why, 160);
    const real = quote.length > 2 && text.includes(plain(quote)); // erfundene Zitate fallen weg
    add(str(o.field, 40), real ? `„${quote}“${why ? ` – ${why}` : ''}` : why && `Einschätzung: ${why}`);
  }
  for (const e of base.evidence) add(e.field, e.text);

  const out: PersonDraft = {
    key: base.key, name, gender: choose('gender', pick(raw.gender, GENDERS), base.gender), age, bio: choose('bio', str(raw.bio, 600) || null, base.bio),
    traits: rec('traits', TRAITS, base.traits), values: rec('values', VALUES, base.values), skills: rec('skills', SKILLS, base.skills), state,
    basePower: Math.round(choose('power', num(raw.basePower), base.basePower)), reputation: Math.round(choose('reputation', num(raw.reputation), base.reputation)),
    money: Math.round(choose('money', num(raw.money, MONEY_MIN, MONEY_MAX), base.money)), occupation,
    jobTitle: isPinned('jobTitle') ? base.jobTitle : noJob ? null : str(raw.jobTitle, 60) || base.jobTitle,
    jobLevel: isPinned('jobLevel') ? base.jobLevel : noJob ? null : (num(raw.jobLevel, 0, 5) ?? base.jobLevel),
    educationLevel, orientation: choose('orientation', pick(raw.orientation, ORIENTATIONS), base.orientation),
    goals: goals.length ? goals : base.goals, conditions: conditions.length ? conditions : base.conditions,
    evidence: evidence.slice(0, MAX_EVIDENCE), pinned: [...base.pinned],
  };
  const named = list(raw.powers).flatMap((x) => {
    const o = obj(x);
    const label = str(o.label, 80);
    const might = num(o.might, 0, UNLIMITED_MIGHT);
    return label && might !== null ? [{ kind: pick(o.kind, POWER_SOURCE_KINDS) ?? ('supernatural' as const), label, might, reliability: 85 }] : [];
  }).slice(0, 6);
  // Die KI ersetzt die geschätzten Kräfte nur, wenn sie selbst welche nennt
  const powers = named.length ? named : base.powers;
  if (powers?.length) out.powers = powers;
  // Als „ausdrücklich genannt“ gilt nur, was als Zahl wirklich im Text steht.
  const numbers = new Set((source.replace(/(\d)[.\s](?=\d{3}\b)/g, '$1').match(/\d+/g) ?? []).map(Number));
  const current: Record<string, number | undefined> = { ...out.traits, ...out.state, power: out.basePower, reputation: out.reputation, money: Math.abs(out.money), age: out.age };
  for (const f of list(raw.explicit).map((x) => field(str(x, 40)))) {
    if (Object.hasOwn(current, f) && numbers.has(current[f]!) && !isPinned(f)) out.pinned.push(f);
  }
  return out;
}
