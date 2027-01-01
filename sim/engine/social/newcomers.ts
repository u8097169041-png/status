/** Neue Menschen von außen: selten, passend zum Leben der Person, mit Herkunft. */
import { addEvent, age, clamp, dev, isOld, living, remember, type Ctx } from '../core';
import { derivePower, initMind } from '../mind/index';
import { randomDraft } from '../persona/index';
import { addPersonFromDraft } from '../setup';
import { sample } from '../sim';
import type { Occupation, Person, PersonDraft, RelationKind } from '../types';
import { initSocial, setRelation } from './relations';
import { byGender, cap, genitive, nm } from './text';

const RATE_PER_YEAR = 0.45; // neue Bekanntschaften je Welt und Jahr (bei durchschnittlicher Einsamkeit)
const MONTHS = 13; // Prüfungen pro Jahr (alle 4 Wochen)
const MIN_HOST_AGE = 14;
const JOB_FORMS: [string, string][] = [['Verkäuferin', 'Verkäufer'], ['Krankenpflegerin', 'Krankenpfleger'], ['Informatikerin', 'Informatiker'], ['Elektrikerin', 'Elektriker'], ['Bürokauffrau', 'Bürokaufmann'], ['Erzieherin', 'Erzieher'], ['Köchin', 'Koch'], ['Ingenieurin', 'Ingenieur'], ['Fahrerin', 'Fahrer'], ['Grafikerin', 'Grafiker']];

const OLD_FORMS: [string, string][] = [['Magd', 'Knecht'], ['Weberin', 'Weber'], ['Bäuerin', 'Bauer'], ['Krämerin', 'Krämer'], ['Bäckerin', 'Bäcker'], ['Wirtin', 'Wirt'], ['Botin', 'Bote'], ['Köchin', 'Koch']];

interface Link { kind: RelationKind; origin: string; orgId: string | null }
function linkFor(c: Ctx, host: Person): Link {
  const { w } = c;
  const who = nm(w, host);
  if (age(w, host) < 18) return { kind: 'classmate', origin: `aus der Schule von ${who}`, orgId: host.education.orgId };
  const options: Link[] = [{ kind: 'neighbor', origin: `aus der Nachbarschaft von ${who}`, orgId: null }, { kind: 'acquaintance', origin: `aus dem Bekanntenkreis von ${who}`, orgId: null }];
  if (host.job) options.push({ kind: 'colleague', origin: `neu im Arbeitsumfeld von ${who}`, orgId: host.job.orgId }, { kind: 'colleague', origin: `beruflich mit ${who} verbunden`, orgId: host.job.orgId });
  if (host.education.track === 'university') options.push({ kind: 'classmate', origin: `aus dem Studium von ${who}`, orgId: host.education.orgId });
  const club = host.orgIds.find((id) => w.orgs[id]?.kind === 'club');
  if (club) options.push({ kind: 'acquaintance', origin: `aus dem Verein „${w.orgs[club]!.name}“`, orgId: club });
  return c.rng.pick(options);
}

export function newcomerTick(c: Ctx): void {
  const { w } = c;
  if (!w.settings.newcomers) return;
  const ps = living(w);
  const count = ps.length + ps.filter((p) => p.pregnancy).length;
  if (count >= w.settings.maxPeople) return;
  const hosts = ps.filter((p) => age(w, p) >= MIN_HOST_AGE && p.occupation !== 'prisoner');
  if (!hosts.length) return;
  const avgLonely = hosts.reduce((s, p) => s + p.state.loneliness, 0) / hosts.length;
  if (!c.rng.chance((RATE_PER_YEAR / MONTHS) * clamp(0.6 + avgLonely / 80, 0.6, 1.7))) return;
  const host = c.rng.weighted(hosts, (p) => 1 + p.state.loneliness / 30 + (p.partnerId ? 0 : 1.2) + dev(p.traits.extraversion) * 0.7);
  if (host) addNewcomer(c, host);
}

export function addNewcomer(c: Ctx, host: Person): Person | null {
  const { w } = c;
  const hostAge = age(w, host);
  const years = Math.round(clamp(hostAge + c.rng.normal(0, hostAge < 18 ? 0.5 : 4), hostAge < 18 ? 14 : 18, hostAge < 18 ? 17 : 85));
  const link = linkFor(c, host);
  const gender: Person['gender'] = c.rng.chance(0.5) ? 'female' : 'male';
  const seed = c.rng.int(1, 2 ** 30);
  const job = c.rng.int(0, JOB_FORMS.length - 1);
  const occupation: Occupation = years < 18 ? 'pupil' : years >= 67 ? 'retired' : link.kind === 'classmate' ? 'student' : 'employed';
  // Wer neu dazukommt, ist nie selbst König oder Machthaber
  const forms = isOld(w) ? OLD_FORMS : JOB_FORMS;
  const peer = link.kind === 'colleague' && host.job && host.occupation === 'employed' && host.job.level < 4;
  const jobTitle = occupation === 'employed' ? (peer ? host.job!.title : forms[job % forms.length]![gender === 'female' ? 0 : 1]) : null;
  const hints: Partial<PersonDraft> = { gender, age: years, occupation, jobTitle, jobLevel: occupation === 'employed' ? c.rng.int(1, 3) : null, basePower: Math.round(clamp(c.rng.normal(22, 10))) };
  const draft: PersonDraft = { ...randomDraft(seed, hints), ...hints } as PersonDraft;
  // Namensgleichheit mit Lebenden vermeiden
  const first = draft.name.split(/\s+/)[0];
  if (w.order.some((id) => w.people[id]!.firstName === first)) {
    const other = randomDraft(seed + 1, hints);
    draft.name = other.name;
  }
  const label = occupation === 'pupil' ? byGender({ gender } as Person, 'Schülerin', 'Schüler') : occupation === 'student' ? 'studiert' : occupation === 'retired' ? 'im Ruhestand' : jobTitle!;
  draft.bio = `${cap(label)}, ${years} Jahre, ${link.origin}.`;
  draft.key = `new${w.nextId}`; // eindeutig, damit niemand dasselbe Gesicht bekommt
  const p = addPersonFromDraft(w, draft, 'generated');
  if (link.orgId && w.orgs[link.orgId]) {
    if (!p.orgIds.includes(link.orgId)) p.orgIds.push(link.orgId);
    if (link.kind === 'colleague' && p.job) p.job.orgId = link.orgId;
    if (link.kind === 'classmate' && p.education.track) p.education.orgId = link.orgId;
  }
  setRelation(w, host.id, p.id, link.kind);
  initSocial(c);
  initMind(c, p);
  p.power = derivePower(w, p);
  p.history.push(sample(p, w.week));
  const text = `${nm(w, host)} lernt ${p.name} kennen, ${link.origin}.`;
  addEvent(w, { kind: 'friendship', title: `${genitive(nm(w, host))} neue Bekanntschaft: ${p.firstName}`, text, who: [host.id, p.id], importance: 30, valence: 20 });
  remember(w, host, { text, valence: 20, intensity: 20, about: [p.id], tag: 'meeting' });
  return p;
}
