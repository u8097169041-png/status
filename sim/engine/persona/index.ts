/** Freitext -> Personen, Beziehungen, Organisationen. Regelbasiert, deutsch zuerst. */
import { clamp, hash, Rng } from '../core';
import type { OrgKind, PersonDraft, RelationDraft, RelationKind, Skill, State, Trait, Value, WorldDraft } from '../types';
import { STATES, TRAITS } from '../types';
import { combine, extractAttrs, type Attrs } from './attrs';
import { clauses } from './clauses';
import { scan, type Found, type Scan } from './detect';
import { extractFacts, type Fact } from './facts';
import { baseDraft, fillSkills, fillTraits, fillValues, guessEducation, guessMoney, occupationFor } from './fill';
import { extractPowers, type PowerHit } from './powers';
import { ABILITIES, GODLIKE_TEXT, MAFIA_TEXT, REALITY } from './godlike';
import { makeFirstName, makeSurname, nameGender } from './names';
import { Graph, ties } from './ties';

export { interpretIntervention } from './intervene';

const FAMILY_ROLE = /^(mutter|vater|tochter|sohn|kind|oma|opa|bruder|schwester|kinder|kindern|geschwister)$/;
const ROMANTIC: RelationKind[] = ['crush', 'partner', 'spouse'];
const ORGS: { kind: OrgKind; re: RegExp; name: string; oversight: number }[] = [
  { kind: 'school', re: /(?<![a-zäöü])(\p{L}*(?:schule|gymnasium)|school|klasse \d+[a-g]?|in der \d+\. klasse)(?![a-zäöü])|klassenzimmer|lehrer|schüler/iu, name: 'Schule', oversight: 70 },
  { kind: 'university', re: /(?<![a-zäöü])(universität|uni|hochschule|university)(?![a-zäöü])/i, name: 'Universität', oversight: 70 },
  { kind: 'company', re: /(?<![a-zäöü])(\p{L}*firma|firmen\p{L}*|unternehmen|konzern|betrieb|büro|agentur|company|start-?up|\p{L}*bank|fabrik|geschäftsführer\p{L}*|chefin?|boss)(?![a-zäöü])/iu, name: 'Firma', oversight: 55 },
  { kind: 'realm', re: /königreich|kaiserreich|fürstentum|kingdom|empire|diktatur|untertan|(?<![a-zäöü])(könig|königin|kaiser|diktator)(?![a-zäöü])|(?<![a-zäöü])Reich(?=\s|[.,]|$)/iu, name: 'Reich', oversight: 15 },
  { kind: 'gang', re: /(?<![a-zäöü])(gang|mafia|\p{L}*bande|clan|kartell|mafiaboss|bandenchef\p{L}*)(?![a-zäöü])/iu, name: 'Bande', oversight: 5 },
  { kind: 'party', re: /(?<![a-zäöü])partei(?![a-zäöü])/i, name: 'Partei', oversight: 60 },
  { kind: 'government', re: /(?<![a-zäöü])(regierung|ministerium|rathaus|government)(?![a-zäöü])/i, name: 'Regierung', oversight: 65 },
  { kind: 'club', re: /(?<![a-zäöü])(\p{L}*verein|club|mannschaft)(?![a-zäöü])/iu, name: 'Verein', oversight: 50 },
];

const has = (f: Found, re: RegExp) => f.roles.some((r) => re.test(r.id));

/** Familie ohne ausdrückliche Bezüge: „Vater Klaus, Mutter Sabine, Kinder Mara und Tom“. */
function family(people: Found[], g: Graph, text: string) {
  const loose = people.map((p, i) => ({ p, i })).filter(({ p }) => p.owner === null && (has(p, FAMILY_ROLE) || p.roles.some((r) => r.plural && (r.kind === 'child' || r.kind === 'sibling'))));
  if (loose.length < 2 && !/familie|family/i.test(text)) return;
  const parents = loose.filter(({ p }) => has(p, /^(mutter|vater)$/));
  const kids = loose.filter(({ p }) => has(p, /^(tochter|sohn|kind|kinder|kindern|bruder|schwester|geschwister)$/));
  const grands = loose.filter(({ p }) => has(p, /^(oma|opa)$/));
  const link = (a: number, b: number, kind: RelationKind) => { if (!g.edges.has(`${a}>${b}`) && !g.edges.has(`${b}>${a}`)) g.add(a, b, { kind }, 'Familie', false); };
  if (parents.length === 2) link(parents[0].i, parents[1].i, 'spouse');
  for (const k of kids) {
    for (const p of parents) link(k.i, p.i, 'parent');
    for (const o of kids) if (o.i > k.i) link(k.i, o.i, 'sibling');
    for (const o of grands) link(k.i, o.i, 'relative');
  }
  if (parents[0]) for (const o of grands) link(parents[0].i, o.i, 'parent');
}

/** Alter festlegen: genannt, aus Bezugspersonen, aus Rolle oder geschätzt. */
function ages(s: Scan, facts: Fact[], rng: Rng, g: Graph, src: string): number[] {
  const out = facts.map((f) => f.age ?? (f.klasse ? Math.round(f.klasse + 5.6) : null));
  // „In der Klasse 9b“ gilt für alle, die nicht erkennbar erwachsen sind
  const klass = /(?:[Kk]lasse (\d{1,2})[a-g]?|(\d{1,2})\. ?[Kk]lasse|(\d{1,2})[a-g](?![\p{L}\d]))/u.exec(src);
  const year = klass ? Number(klass[1] ?? klass[2] ?? klass[3]) : 0;
  if (year >= 1 && year <= 13) s.people.forEach((p, i) => {
    const grown = p.roles.some((r) => r.id !== 'schüler' && r.occupation !== 'pupil' && (r.occupation || r.kind === 'parent' || (r.age ?? 0) > 18)) || /^(herr|frau|mr|mrs)$/i.test(p.title);
    if (!grown && out[i] === null) { out[i] = Math.round(year + 5.6); facts[i].occupation ??= 'pupil'; }
  });
  for (let round = 0; round < 3; round++) {
    s.people.forEach((p, i) => {
      for (const r of p.roles) {
        if (p.owner === null || r.rel === undefined) continue;
        const o = out[p.owner];
        if (out[i] === null && o !== null) out[i] = Math.max(1, o + r.rel + rng.int(-2, 2));
        else if (o === null && out[i] !== null && Math.abs(r.rel) > 10) out[p.owner] = Math.max(6, out[i]! - r.rel);
      }
    });
    // Mitschüler sind Kinder oder Jugendliche
    if (round === 0) for (const l of s.links) if (l.kind === 'classmate') {
      const shared = out[l.a] ?? out[l.b] ?? rng.int(11, 16);
      for (const x of [l.a, l.b]) if (out[x] === null) { out[x] = shared; facts[x].occupation ??= 'pupil'; }
    }
    if (round === 0) s.people.forEach((p, i) => {
      if (out[i] !== null) return;
      const r = p.roles.find((x) => x.age !== undefined);
      const occ = facts[i].occupation;
      if (occ === 'pupil' || (p.roles.length === 1 && r?.occupation === 'pupil')) out[i] = rng.int(11, 17);
      else if (r) out[i] = r.age! + (r.age! > 16 ? rng.int(-4, 6) : 0);
      else if (occ === 'retired') out[i] = rng.int(66, 78);
      else if (occ === 'student') out[i] = rng.int(20, 26);
      else if (occ === 'apprentice') out[i] = rng.int(17, 21);
    });
  }
  // Freunde, Paare, Geschwister sind meist ähnlich alt
  const PEERS: RelationKind[] = ['friend', 'bestFriend', 'crush', 'partner', 'spouse', 'classmate', 'sibling', 'rival'];
  for (let round = 0; round < 3; round++) for (const e of g.edges.values()) {
    if (!e.kind || !PEERS.includes(e.kind)) continue;
    const spread = e.kind === 'sibling' ? 4 : e.kind === 'spouse' || e.kind === 'partner' ? 3 : 1;
    for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) {
      if (out[x] === null && out[y] !== null && !s.people[x].roles.some((r) => r.occupation && r.occupation !== 'pupil')) out[x] = Math.max(3, out[y]! + rng.int(-spread, spread));
    }
    if (out[e.a] === null && out[e.b] === null && e.kind !== 'rival' && s.people[e.a].roles.length + s.people[e.b].roles.length === 0) out[e.a] = rng.int(20, 40);
  }
  // Wessen Mutter oder Vater erwähnt wird, ist ohne weitere Angaben meist selbst noch jung
  s.people.forEach((p, i) => {
    if (out[i] === null && !p.roles.length && !facts[i].occupation && s.links.some((l) => l.a === i && l.kind === 'parent')) out[i] = rng.int(11, 19);
  });
  s.people.forEach((p, i) => {
    for (const r of p.roles) {
      if (p.owner === null || out[p.owner] === null || out[i] !== null) continue;
      if (r.kind === 'parent') out[i] = out[p.owner]! + (r.rel ?? 29) + rng.int(-3, 4);
      else if (r.kind === 'sibling') {
        const little = /klein|jünger|little|younger/i.test(src);
        const big = /große[rn]? (bruder|schwester)|älter|older|big (brother|sister)/i.test(src);
        out[i] = Math.max(2, out[p.owner]! + (little && !big ? rng.int(-6, -2) : big && !little ? rng.int(2, 6) : rng.int(-3, 3)));
      }
    }
  });
  // Rest
  return out.map((a, i) => {
    if (a !== null) return a;
    const r = s.people[i].roles;
    if (r.some((x) => x.kind === 'child')) return rng.int(6, 16);
    if (r.some((x) => x.id === 'oma' || x.id === 'opa')) return rng.int(68, 80);
    if (r.some((x) => x.id === 'mutter' || x.id === 'vater')) return rng.int(36, 50);
    // Wer nur als „Bruder/Freundin von X“ vorkommt, ist etwa so alt wie X
    const o = s.people[i].owner;
    if (o !== null && out[o] !== null) return out[o]!;
    return rng.int(23, 45);
  });
}

function draftFor(s: Scan, i: number, facts: Fact, attrs: Attrs, age: number, name: string, gender: PersonDraft['gender'], seed: number, src: string): PersonDraft {
  const rng = new Rng({ rng: hash(`${seed}:${i}:${name}`) });
  const P = s.people[i];
  const evidence: PersonDraft['evidence'] = [];
  const pinned: string[] = [];
  const value = (field: string, path: string, base = 50): number | undefined => {
    const exact = attrs.exact.get(field);
    const hits = attrs.hits.get(field);
    const res = exact ? { value: exact.value, text: exact.text } : hits?.length ? combine(hits, base) : null;
    if (!res) return undefined;
    evidence.push({ field: path, text: res.text });
    if (exact) pinned.push(path);
    return Math.round(res.value);
  };
  const traits: Partial<Record<Trait, number>> = {};
  for (const t of TRAITS) { const v = value(t, t); if (v !== undefined) traits[t] = v; }
  const role = [...P.roles].sort((a, b) => (b.level ?? -1) - (a.level ?? -1) || (b.power ?? 0) - (a.power ?? 0)).find((r) => r.title) ?? P.roles.find((r) => r.occupation || r.power);
  // Wer es in ein Spitzenamt gebracht hat, ist im Schnitt etwas klüger und ehrgeiziger
  const high = age >= 18 ? Math.max(0, (role?.level ?? 2) - 2) : 0;
  const full = fillTraits(traits, rng, { intelligence: high * 5, ambition: high * 5, conscientiousness: high * 2 });
  // „Chef einer Firma“ führt den ganzen Betrieb, nicht nur eine Abteilung
  const ownsFirm = role && /^(chef|boss)$/.test(role.id) && /(chef(?:in)?|boss) (einer|eines|der|des|von)( \p{L}+){0,2} \p{L}*(firma|unternehmens?|konzerns?)/iu.test(src);
  let wanted = facts.occupation ?? role?.occupation ?? P.roles.find((r) => r.occupation)?.occupation ?? null;
  if (role?.occupation === 'ruler' || role?.occupation === 'criminal') wanted = role.occupation;
  const occupation = occupationFor(age, age < 18 && wanted !== 'ruler' && wanted !== 'criminal' ? null : wanted, rng);
  if (facts.occText) evidence.push({ field: 'occupation', text: facts.occText });
  const adultJob = age >= 18 || occupation === 'ruler';
  const educationLevel = guessEducation(full, age, adultJob ? role?.edu : undefined, rng);
  const values: Partial<Record<Value, number>> = {};
  const skills: Partial<Record<Skill, number>> = {};
  const draft = baseDraft(rng, name, gender, age, { key: `p${i + 1}`, traits: full, occupation, educationLevel });
  for (const v of Object.keys(draft.values) as Value[]) { const x = value(`v.${v}`, `values.${v}`); if (x !== undefined) values[v] = x; }
  for (const k of Object.keys(draft.skills) as Skill[]) { const x = value(`s.${k}`, `skills.${k}`); if (x !== undefined) skills[k] = x; }
  draft.values = fillValues(full, age, values, rng);
  draft.skills = fillSkills(full, age, educationLevel, skills, rng);
  for (const k of STATES) { const x = value(k, k, k === 'addiction' ? 3 : k === 'entitlement' ? 15 : k === 'resentment' ? 10 : k === 'health' ? 75 : 50); if (x !== undefined) draft.state[k] = x; }
  const ill: Partial<Record<string, [State, number][]>> = { depression: [['mood', 22], ['energy', 30]], burnout: [['energy', 22], ['stress', 78]], cancer: [['health', 35]], terminal: [['health', 18]], alcoholism: [['addiction', 68]], drugs: [['addiction', 74]] };
  for (const c of facts.conditions) for (const [k, v] of ill[c.key] ?? []) draft.state[k] ??= v;
  draft.conditions = facts.conditions;

  // Macht: ausdrücklich > Beschreibung > Amt
  const roleHolds = role?.power !== undefined && adultJob ? role.power : undefined;
  const stated = value('power', 'power', roleHolds ?? 35);
  if (stated !== undefined) draft.basePower = stated;
  else if (roleHolds !== undefined) { draft.basePower = Math.round(clamp(roleHolds + rng.normal(0, 4), 1, 98)); evidence.push({ field: 'power', text: `„${role!.title ?? role!.id}“` }); }
  if (age < 18 && occupation !== 'ruler' && !attrs.exact.has('power')) draft.basePower = Math.min(draft.basePower, 45);
  const rep = value('reputation', 'reputation');
  if (rep !== undefined) draft.reputation = rep;
  if (facts.money !== null) {
    draft.money = facts.moneyExact ? Math.round(facts.money) : Math.round(facts.money * (facts.money > 0 ? rng.range(0.8, 1.3) : 1));
    evidence.push({ field: 'money', text: facts.moneyText });
    if (facts.moneyExact) pinned.push('money');
  } else draft.money = guessMoney(age, occupation, adultJob ? role?.money : undefined, rng);
  if (age < 14) draft.money = Math.min(draft.money, 500);
  if (facts.age !== null) { evidence.push({ field: 'age', text: facts.ageText }); pinned.push('age'); }
  else if (facts.klasse) evidence.push({ field: 'age', text: `„${facts.klasse}. Klasse“` });
  const working = ['employed', 'selfEmployed', 'ruler', 'criminal'].includes(occupation);
  draft.jobTitle = working ? ((ownsFirm ? (gender === 'female' ? 'Geschäftsführerin' : 'Geschäftsführer') : role?.title) ?? (P.title && /^(könig|königin)/i.test(P.title) ? P.title : null)) : null;
  if (occupation === 'ruler' && /(herrsch\p{L}* (über )?(die )?(ganze[n]? )?(welt|erde|menschheit)|herrscher(in)? (über )?(die |der )?(ganzen? )?(welt|erde|menschheit)|beherrscht die (ganze )?(welt|erde))/iu.test(src)) draft.jobTitle = gender === 'female' ? 'Weltherrscherin' : 'Weltherrscher';
  draft.jobLevel = draft.jobTitle ? (ownsFirm ? 5 : (role?.level ?? null)) : null;
  if (facts.orientation) draft.orientation = facts.orientation;
  draft.evidence = evidence;
  draft.pinned = pinned;
  return draft;
}

function buildOrgs(s: Scan, people: PersonDraft[], g: Graph, text: string): WorldDraft['orgs'] {
  const out: WorldDraft['orgs'] = [];
  const idx = people.map((_, i) => i);
  const role = (i: number, re: RegExp) => has(s.people[i], re);
  for (const o of ORGS) {
    if (!o.re.test(text)) continue;
    let members: number[] = [];
    let leader: number | undefined;
    if (o.kind === 'school') {
      members = idx.filter((i) => people[i].occupation === 'pupil' || role(i, /lehrer|direktor|teacher|principal/));
      leader = idx.find((i) => role(i, /direktor|schulleiter|rektor|principal/));
    } else if (o.kind === 'university') members = idx.filter((i) => people[i].occupation === 'student' || /Prof/.test(people[i].jobTitle ?? ''));
    else if (o.kind === 'realm') {
      members = idx;
      leader = idx.find((i) => people[i].occupation === 'ruler');
      if (leader === undefined) continue;
    } else if (o.kind === 'gang') {
      leader = idx.find((i) => role(i, /mafiaboss|gangboss|pate|bandenchef|drogenbaron/)) ?? idx.find((i) => people[i].occupation === 'criminal');
      members = idx.filter((i) => people[i].occupation === 'criminal' || people[i].age >= 16);
    } else {
      members = idx.filter((i) => people[i].age >= 16 && ['employed', 'selfEmployed', 'apprentice'].includes(people[i].occupation) && !role(i, /lehrer|direktor/));
      leader = members.find((i) => role(i, /^(geschäftsführer|firmenchef)/)) ?? members.find((i) => role(i, /^(chef|boss|vorgesetzte|arbeitgeber|abteilungsleiter|teamleiter)/)) ?? members.find((i) => people[i].occupation === 'selfEmployed');
    }
    if (!members.length) continue;
    const named = new RegExp(`(Königreich|Kaiserreich|Firma|Unternehmen|Bande|Partei|Verein)\\s+[„"]?(\\p{Lu}[\\p{L}-]+)`, 'u').exec(text);
    const klass = /[Kk]lasse (\d+[a-g])/.exec(text);
    let name = o.name;
    if (o.kind === 'school' && klass) name = `Schule (Klasse ${klass[1]})`;
    else if (named && o.re.test(named[1]) && !people.some((p) => p.name.startsWith(named[2]))) name = `${named[1]} ${named[2]}`;
    let oversight = o.oversight;
    if (/niemand kontrolliert|keine kontrolle|uneingeschränkt|absolut|kein gericht|über dem gesetz|tyrann|grausam|diktat/i.test(text) && (o.kind === 'realm' || o.kind === 'gang')) oversight = 5;
    else if (/streng kontrolliert|aufsichtsrat|parlament|presse|gewählt/i.test(text)) oversight = Math.min(85, oversight + 25);
    else if (/niemand kontrolliert|keine kontrolle/i.test(text)) oversight = 15;
    out.push({ name, kind: o.kind, leaderKey: leader === undefined ? null : people[leader].key, oversight, memberKeys: members.map((i) => people[i].key) });
    // Fehlende Kanten zur Spitze
    const link = (a: number, b: number, kind: RelationKind) => { if (a !== b && !g.edges.has(`${a}>${b}`) && !g.edges.has(`${b}>${a}`)) g.add(a, b, { kind }, o.name, false); };
    for (const m of members) {
      if (o.kind === 'realm') link(m, leader!, 'ruler');
      else if (o.kind === 'company' || o.kind === 'gang') { if (leader !== undefined) link(m, leader, 'boss'); }
      else if (o.kind === 'school' && people[m].occupation === 'pupil') {
        for (const t of members) if (role(t, /lehrer|direktor|teacher/)) link(m, t, 'teacher');
        for (const t of members) if (t > m && people[t].occupation === 'pupil' && Math.abs(people[t].age - people[m].age) <= 2) link(m, t, 'classmate');
      }
    }
  }
  return out;
}

const MAX_PEOPLE = 30;

/** Besondere Machtquellen eintragen; sie heben auch die Macht im Umfeld. */
function addPowers(people: PersonDraft[], hits: PowerHit[]) {
  for (const h of hits) for (const k of h.who) {
    const p = people[k];
    if (!p) continue;
    const list = (p.powers ??= []);
    const same = list.find((x) => x.label === h.power.label);
    if (same) { same.might = Math.max(same.might, h.power.might); continue; }
    list.push({ ...h.power });
    p.evidence.push({ field: 'might', text: h.text });
    if (!p.pinned.includes('power') && h.power.might >= 20) p.basePower = Math.round(clamp(Math.max(p.basePower, 45 + 8 * Math.log10(h.power.might)), 0, 98));
  }
}

function build(text: string, seed: number, existing: { key: string; name: string }[] = []) {
  // „Diktator von Russland“ ist ein Amt, keine Beziehung zu einer zweiten Person
  const ruled: string[] = [];
  const src = (typeof text === 'string' ? text : '').replace(/mafia[- ]boss/gi, 'Mafiaboss')
    .replace(/(Diktator|Machthaber)(in)? von (?=(\p{Lu}\p{L}+))/gu, (_m, _t, f: string | undefined, land: string) => { ruled.push(land); return `Präsident${f ?? ''} von `; });
  const s = scan(src, existing);
  const cls = clauses(s);
  const attrs = extractAttrs(s, cls, src);
  const facts = extractFacts(s, cls, src);
  const g = ties(s, cls, src);
  family(s.people, g, src);
  // „liebt“ ohne sonstige Beziehung: heimlich verliebt
  for (const e of g.edges.values()) if (!e.kind && e.affection >= 70) e.kind = 'crush';

  const rng = new Rng({ rng: hash(`${seed}:ages:${src.length}`) });
  const age = ages(s, facts, rng, g, src);
  const realm = /könig|kaiser|kingdom|königreich|ritter|fürst/i.test(src);
  const used = new Set(s.people.map((p) => p.first.toLowerCase()));
  for (const e of existing) used.add(e.name.split(/\s+/)[0].toLowerCase());
  const familyName = s.people.find((p) => p.surname && p.first)?.surname ?? /[Ff]amilie (\p{Lu}\p{L}+)/u.exec(src)?.[1] ?? '';
  const people: PersonDraft[] = s.people.map((p, i) => {
    const gender = p.gender ?? (p.first ? nameGender(p.first) : null) ?? (rng.chance(0.5) ? 'female' : 'male');
    p.gender = gender;
    let first = p.first;
    if (!first) { first = makeFirstName(rng, gender, age[i], realm, used); used.add(first.toLowerCase()); }
    let surname = p.surname || (familyName && has(p, FAMILY_ROLE) ? familyName : '');
    if (!p.first && p.surname) surname = p.surname;
    if (/^(herr|frau|mr|mrs|ms)$/i.test(p.title) && !p.first && !surname) surname = makeSurname(rng);
    return draftFor(s, i, facts[i], attrs[i], age[i], surname ? `${first} ${surname}` : first, gender, seed, src);
  });
  const orgs = buildOrgs(s, people, g, src);
  addPowers(people, extractPowers(s, cls, src));
  // Wer sich selbst als übermenschlich beschreibt: Die Kräfte gehören zur Ich-Person
  if (people[0] && /(^|\s)ich\s/i.test(src) && GODLIKE_TEXT.test(src)) {
    const list = [REALITY, ...ABILITIES.filter(([re]) => re.test(src)).map(([, label, might]) => ({ kind: 'supernatural' as const, label, might, reliability: 95 }))];
    addPowers(people, list.map((power) => ({ who: [0], power: { ...power }, text: power.label })));
    if (MAFIA_TEXT.test(src) || /mafiaboss/i.test(src)) Object.assign(people[0], { occupation: 'criminal', jobTitle: 'Mafiaboss', money: Math.max(people[0].money, 2e12) });
  }

  // Biografie und Ziele
  s.people.forEach((p, i) => {
    const own = s.people.length === 1 ? src : [...p.sents].sort((a, b) => a - b).map((k) => { const t = s.sents[k].toks; return t.length ? src.slice(t[0].s, t[t.length - 1].e) : ''; }).filter(Boolean).join('. ');
    people[i].bio = own.replace(/[ \t]+/g, ' ').trim().slice(0, 6000);
    const land = ruled.find((l) => new RegExp(`Präsident(in)? von ${l}`).test(people[i].bio));
    if (land) {
      const title = people[i].gender === 'female' ? 'Diktatorin' : 'Diktator';
      Object.assign(people[i], { jobTitle: title, bio: people[i].bio.replace(/Präsident(in)? von /g, `${title} von `) });
    }
    people[i].goals = facts[i].goals.slice(0, 3).map((x) => ({ kind: x.kind, label: x.label, ...(x.target !== null && x.target !== i ? { targetKey: people[x.target].key } : {}) }));
  });

  // Grenzen: keine Romantik zwischen Erwachsenen und Minderjährigen oder in der Familie
  for (const e of g.edges.values()) {
    if (!e.kind || !ROMANTIC.includes(e.kind)) continue;
    const a = people[e.a].age;
    const b = people[e.b].age;
    if ((a < 18) !== (b < 18) || Math.min(a, b) < 12) { e.kind = 'acquaintance'; e.affection = Math.min(e.affection, 20); e.trust = Math.min(e.trust, 40); }
    else if (e.kind === 'spouse' && a < 18) e.kind = 'partner';
  }
  const relations = g.drafts((i) => people[i].key);
  return { s, people, relations, orgs };
}

/** Beliebiger deutscher (oder englischer) Text -> eine oder mehrere Personen samt Beziehungen. Wirft nie, liefert mindestens eine Person. */
export function parseWorldText(text: string, seed: number): WorldDraft {
  const description = (typeof text === 'string' ? text : '').trim().slice(0, 4000);
  try {
    const { people, relations, orgs } = build(text, seed);
    const keep = people.slice(0, MAX_PEOPLE);
    const keys = new Set(keep.map((p) => p.key));
    const surname = /[Ff]amilie (\p{Lu}\p{L}+)/u.exec(description)?.[1];
    const name = surname ? `Familie ${surname}` : orgs.find((o) => o.name.includes(' '))?.name
      ?? (keep.length === 1 ? keep[0].name : keep.length === 2 ? `${keep[0].name.split(' ')[0]} und ${keep[1].name.split(' ')[0]}` : `${keep[0].name.split(' ')[0]} und ${keep.length - 1} weitere`);
    return {
      name, description, people: keep, relations: relations.filter((r) => keys.has(r.a) && keys.has(r.b)),
      orgs: orgs.map((o) => ({ ...o, leaderKey: o.leaderKey && keys.has(o.leaderKey) ? o.leaderKey : null, memberKeys: o.memberKeys.filter((k) => keys.has(k)) })), source: 'rules',
    };
  } catch {
    const p = randomDraft(seed, { bio: description });
    return { name: p.name, description, people: [p], relations: [], orgs: [], source: 'rules' };
  }
}

/** Text -> genau eine Person. existing: schon vorhandene Personen, damit "Bruder von Mara" erkannt wird. */
export function parsePersonText(text: string, seed: number, existing: { key: string; name: string }[] = []): { person: PersonDraft; relations: RelationDraft[] } {
  try {
    const { s, people, relations } = build(text, seed, existing);
    // Die neue Person: die erste, die es noch nicht gibt und am ausführlichsten beschrieben ist
    const fresh = people.map((p, i) => ({ p, i })).filter(({ i }) => !s.people[i].external).sort((a, b) => b.p.evidence.length - a.p.evidence.length || a.i - b.i);
    if (!fresh.length) return { person: randomDraft(seed, { bio: text.trim() }), relations: [] };
    const main = fresh[0].p;
    main.bio = text.trim().slice(0, 6000);
    const keyOf = (k: string) => (k === main.key ? 'new' : s.people[people.findIndex((p) => p.key === k)]?.external);
    const out: RelationDraft[] = [];
    for (const r of relations) {
      const a = keyOf(r.a);
      const b = keyOf(r.b);
      if (a && b && (a === 'new' || b === 'new')) out.push({ ...r, a, b });
    }
    main.goals = main.goals.map((g) => (g.targetKey ? { ...g, targetKey: keyOf(g.targetKey) } : g));
    main.key = 'new';
    return { person: main, relations: out };
  } catch {
    return { person: randomDraft(seed, { key: 'new', bio: String(text).trim() }), relations: [] };
  }
}

/** Leere Durchschnittsperson mit zufälligen, aber realistischen Anlagen (korreliert, Normalverteilung). */
export function randomDraft(seed: number, hints: Partial<PersonDraft> = {}): PersonDraft {
  const rng = new Rng({ rng: hash(`random:${seed}`) });
  const age = hints.age ?? Math.round(clamp(rng.normal(34, 13), 8, 82));
  const gender = hints.gender ?? (rng.chance(0.5) ? 'female' : 'male');
  const name = hints.name ?? `${makeFirstName(rng, gender, age, false, new Set())} ${makeSurname(rng)}`;
  return baseDraft(rng, name, gender, age, hints);
}
