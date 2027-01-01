/** Deutsche Bezeichnungen und Beschreibung einer Beziehung in einem Satz. */
import { pron, rel } from '../core';
import type { Id, Person, Relation, RelationKind, World } from '../types';
import { isCouple } from './rules';
import { genitive, nm } from './text';

export const RELATION_LABEL: Record<RelationKind, { neutral: string; female: string; male: string }> = {
  stranger: { neutral: 'fremde Person', female: 'Fremde', male: 'Fremder' },
  acquaintance: { neutral: 'bekannte Person', female: 'Bekannte', male: 'Bekannter' },
  friend: { neutral: 'befreundete Person', female: 'Freundin', male: 'Freund' },
  bestFriend: { neutral: 'engste Vertrauensperson', female: 'beste Freundin', male: 'bester Freund' },
  crush: { neutral: 'heimlicher Schwarm', female: 'heimlicher Schwarm', male: 'heimlicher Schwarm' },
  partner: { neutral: 'Partnerperson', female: 'Partnerin', male: 'Partner' },
  spouse: { neutral: 'Ehepartnerperson', female: 'Ehefrau', male: 'Ehemann' },
  ex: { neutral: 'frühere Liebe', female: 'Ex-Partnerin', male: 'Ex-Partner' },
  parent: { neutral: 'Elternteil', female: 'Mutter', male: 'Vater' },
  child: { neutral: 'Kind', female: 'Tochter', male: 'Sohn' },
  sibling: { neutral: 'Geschwisterteil', female: 'Schwester', male: 'Bruder' },
  relative: { neutral: 'Familienmitglied', female: 'Verwandte', male: 'Verwandter' },
  classmate: { neutral: 'Schulbekanntschaft', female: 'Mitschülerin', male: 'Mitschüler' },
  colleague: { neutral: 'Teammitglied', female: 'Kollegin', male: 'Kollege' },
  boss: { neutral: 'vorgesetzte Person', female: 'Chefin', male: 'Chef' },
  subordinate: { neutral: 'unterstellte Person', female: 'Mitarbeiterin', male: 'Mitarbeiter' },
  teacher: { neutral: 'Lehrkraft', female: 'Lehrerin', male: 'Lehrer' },
  pupilOf: { neutral: 'Lernende Person', female: 'Schülerin', male: 'Schüler' },
  neighbor: { neutral: 'Person von nebenan', female: 'Nachbarin', male: 'Nachbar' },
  rival: { neutral: 'Konkurrenz', female: 'Rivalin', male: 'Rivale' },
  enemy: { neutral: 'verfeindete Person', female: 'Feindin', male: 'Feind' },
  ruler: { neutral: 'herrschende Person', female: 'Herrscherin', male: 'Herrscher' },
  subject: { neutral: 'untergebene Person', female: 'Untertanin', male: 'Untertan' },
  mentor: { neutral: 'Mentoratsperson', female: 'Mentorin', male: 'Mentor' },
  mentee: { neutral: 'Schützling', female: 'Schützling', male: 'Schützling' },
};
export const labelFor = (kind: RelationKind, p: Person) => RELATION_LABEL[kind][p.gender === 'diverse' ? 'neutral' : p.gender];

function feeling(r: Relation, acc: string, dat: string): string {
  const x = r.affection;
  if (x < -60) return `hasst ${acc}`;
  if (x < -30) return `kann ${acc} nicht ausstehen`;
  if (x < -8) return `begegnet ${dat} mit Abneigung`;
  if (x < 14) return `steht ${dat} eher gleichgültig gegenüber`;
  if (x < 38) return `mag ${acc}`;
  if (x < 66) return `hat ${acc} sehr gern`;
  return isCouple(r) ? `liebt ${acc}` : `hängt sehr an ${dat}`;
}
/** Ein Satz: wie a zu b steht. */
export function describeRelation(w: World, a: Id, b: Id): string {
  const A = w.people[a];
  const B = w.people[b];
  if (!A || !B) return '';
  const r = rel(w, a, b);
  const an = nm(w, A);
  const bn = nm(w, B);
  if (!r || r.kind === 'stranger') return `${an} kennt ${bn} nicht näher.`;
  const was = !B.alive || !A.alive;
  const p = pron(B);
  const extras: string[] = [];
  if (r.fear > 45) extras.push(`fürchtet ${p.acc}`);
  if (r.grievance > 40) extras.push(`trägt ${p.dat} einiges nach`);
  if (r.trust < 22) extras.push(`traut ${p.dat} nicht über den Weg`);
  else if (r.trust > 76) extras.push(`vertraut ${p.dat} blind`);
  if (r.attraction > 62 && !isCouple(r)) extras.push(`fühlt sich zu ${p.dat} hingezogen`);
  if (r.debt > 40) extras.push(`fühlt sich ${p.dat} verpflichtet`);
  if (r.respect > 78 && extras.length < 2) extras.push(`bewundert ${p.acc}`);
  const parts = [feeling(r, p.acc, p.dat), ...extras.slice(0, 2)];
  const mind = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}` : parts[0]!;
  const role = labelFor(r.kind, B) + (r.role ? ` und ${labelFor(r.role, B)}` : '');
  if (was) return `${bn} war ${genitive(an)} ${role}.`;
  return `${bn} ist ${genitive(an)} ${role}; ${an} ${mind}.`;
}
