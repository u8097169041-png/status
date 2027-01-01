/** Wörter, die eine Person bezeichnen können: Beziehungsrollen, Berufe, allgemeine Personenwörter. */
import type { EducationLevel, Gender, Occupation, RelationKind } from '../types';

export interface Role {
  id: string;
  gender: Gender | null;
  /** was die Person für den Bezugsmenschen ist („ihr Chef“ -> boss) */
  kind: RelationKind | null;
  title: string | null;
  occupation?: Occupation;
  level?: number;
  edu?: EducationLevel;
  power?: number;
  money?: number;
  /** Alter, wenn nichts anderes gesagt ist: absolut bzw. relativ zum Bezugsmenschen */
  age?: number;
  rel?: number;
  plural?: boolean;
}

type R = Omit<Role, 'id' | 'gender' | 'title' | 'kind'> & { kind?: RelationKind; job?: boolean; exact?: boolean };
const table: { re: RegExp; role: (m: RegExpExecArray) => Role }[] = [];

/** m/w Grundform; Beugung wird im Muster erlaubt. `job` = Berufsbezeichnung wird übernommen. */
function add(male: string | null, female: string | null, o: R = {}, mTitle?: string, fTitle?: string) {
  const one = (src: string, gender: Gender, title: string | undefined) => {
    const re = new RegExp(`^(${src})(?:s|n|es|en)?$`);
    table.push({ re, role: (m) => ({ ...o, id: src.split('|')[0], gender, kind: o.kind ?? null, title: o.exact ? cap(m[1]) : o.job ? (title ?? null) : null }) });
  };
  if (male) one(male, 'male', mTitle);
  if (female) one(female, 'female', fTitle);
}
const cap = (s: string) => s.split('|')[0].replace(/^./, (c) => c.toUpperCase());
function job(male: string, female: string, level: number, edu: EducationLevel, money: number, power: number, o: R = {}) {
  add(male, female, { job: true, exact: true, occupation: 'employed', level, edu, money, power, age: 38, ...o }, cap(male), cap(female));
}

// Familie
add(null, 'mutter|mama|mami|mum|mom|mother|stiefmutter|adoptivmutter|pflegemutter', { kind: 'parent', rel: 28 });
add('vater|papa|papi|dad|father|stiefvater|adoptivvater|pflegevater|väter', null, { kind: 'parent', rel: 30 });
add(null, 'tochter|daughter|stieftochter', { kind: 'child', rel: -28 });
add('sohn|son|stiefsohn|söhne', null, { kind: 'child', rel: -29 });
add('bruder|brother|zwillingsbruder|halbbruder|stiefbruder|brüder', null, { kind: 'sibling', rel: 0 });
add(null, 'schwester|sister|zwillingsschwester|halbschwester|stiefschwester', { kind: 'sibling', rel: 0 });
add('opa|großvater|grandpa|grandfather', null, { kind: 'relative', rel: 55 });
add(null, 'oma|großmutter|grandma|grandmother', { kind: 'relative', rel: 53 });
add('onkel|uncle', 'tante|aunt', { kind: 'relative', rel: 26 });
add('cousin|vetter', 'cousine|kusine', { kind: 'relative', rel: 0 });
add('neffe|enkel|enkelsohn', 'nichte|enkelin|enkeltochter', { kind: 'relative', rel: -28 });
// Liebe und Freundschaft
add('ehemann|gatte|husband|verlobte', 'ehefrau|gattin|wife|verlobte', { kind: 'spouse', rel: 1 });
add('partner|lebensgefährte|lover|boyfriend', 'partnerin|lebensgefährtin|girlfriend', { kind: 'partner', rel: 1 });
add('exmann|exfreund|ex-mann|ex-freund|exfrau|ex', 'ex-frau|ex-freundin|exfreundin', { kind: 'ex', rel: 1 });
add('freund|kumpel|friend|buddy', 'freundin', { kind: 'friend', rel: 0 });
add('rivale|konkurrent|rival|nebenbuhler', 'rivalin|konkurrentin', { kind: 'rival', rel: 0 });
add('feind|erzfeind|widersacher|enemy|peiniger|mobber', 'feindin|erzfeindin|mobberin', { kind: 'enemy', rel: 0 });
add('nachbar|neighbor|neighbour', 'nachbarin', { kind: 'neighbor' });
add('mentor|ziehvater|lehrmeister', 'mentorin', { kind: 'mentor', rel: 22 });
// Arbeit, Schule, Herrschaft
add('chef|boss|vorgesetzte|vorgesetzter|abteilungsleiter|teamleiter|arbeitgeber', 'chefin|vorgesetzte|abteilungsleiterin|teamleiterin', { kind: 'boss', job: true, occupation: 'employed', level: 3, edu: 'bachelor', power: 55, money: 60000, age: 46 }, 'Abteilungsleiter', 'Abteilungsleiterin');
add('geschäftsführer|firmenchef|ceo|konzernchef|unternehmer|firmenbesitzer', 'geschäftsführerin|firmenchefin|unternehmerin', { kind: 'boss', job: true, occupation: 'selfEmployed', level: 5, edu: 'master', power: 72, money: 600000, age: 50 }, 'Geschäftsführer', 'Geschäftsführerin');
add('mitarbeiter|angestellte|angestellter|untergebene|praktikant|employee', 'mitarbeiterin|praktikantin|sekretärin', { kind: 'subordinate', job: true, occupation: 'employed', level: 1, edu: 'vocational', power: 15, money: 5000, age: 30 }, 'Sachbearbeiter', 'Sachbearbeiterin');
add('kollege|arbeitskollege|colleague|coworker', 'kollegin|arbeitskollegin', { kind: 'colleague', rel: 0 });
add('mitschüler|klassenkamerad|banknachbar|classmate', 'mitschülerin|klassenkameradin|banknachbarin', { kind: 'classmate', rel: 0, occupation: 'pupil' });
job('lehrer|klassenlehrer|mathelehrer|sportlehrer|deutschlehrer|teacher', 'lehrerin|klassenlehrerin|mathelehrerin|sportlehrerin|deutschlehrerin', 3, 'master', 45000, 40, { kind: 'teacher', age: 44 });
job('direktor|schulleiter|rektor|principal', 'direktorin|schulleiterin|rektorin', 4, 'master', 90000, 60, { kind: 'teacher', age: 55 });
add('könig|kaiser|herrscher|fürst|monarch|pharao|zar|sultan|king|emperor|lord|graf|herzog', 'königin|kaiserin|herrscherin|fürstin|queen|gräfin|herzogin', { kind: 'ruler', job: true, occupation: 'ruler', level: 5, edu: 'upper', power: 92, money: 5000000, age: 45 }, 'König', 'Königin');
add('bundeskanzler|kanzler|staatspräsident|präsident|premierminister|staatschef|regierungschef', 'bundeskanzlerin|kanzlerin|staatspräsidentin|präsidentin|premierministerin|staatschefin|regierungschefin', { kind: null as unknown as RelationKind, job: true, exact: true, occupation: 'employed', level: 5, edu: 'master', power: 85, money: 900000, age: 58 });
add('weltherrscher', 'weltherrscherin', { kind: 'ruler', job: true, occupation: 'ruler', level: 5, edu: 'upper', power: 97, money: 50000000, age: 45 }, 'Weltherrscher', 'Weltherrscherin');
add('diktator|machthaber|tyrann', 'diktatorin|tyrannin', { kind: 'ruler', job: true, occupation: 'ruler', level: 5, edu: 'upper', power: 93, money: 8000000, age: 55 }, 'Machthaber', 'Machthaberin');
add('prinz|thronfolger|prince', 'prinzessin|thronfolgerin|princess', { kind: null as unknown as RelationKind, power: 62, money: 900000, age: 20 });
add('untertan|diener|sklave|leibeigene|knecht|servant|peasant', 'dienerin|sklavin|magd|zofe', { kind: 'subject', job: true, occupation: 'employed', level: 0, edu: 'none', power: 6, money: 50, age: 30 }, 'Diener', 'Magd');
add('adviser|advisor|butler', null, { kind: 'subordinate', job: true, occupation: 'employed', level: 3, edu: 'bachelor', power: 30, money: 40000, age: 40 }, 'Berater', 'Beraterin');
add('warlord|feldherr|general|kriegsherr', 'kriegsherrin|generalin', { job: true, occupation: 'employed', level: 5, edu: 'upper', power: 78, money: 300000, age: 48 }, 'Befehlshaber', 'Befehlshaberin');
// Berufe
job('betriebsrat', 'betriebsrätin', 3, 'vocational', 30000, 45);
job('hauptmann|offizier|kommandant', 'offizierin|kommandantin', 3, 'upper', 30000, 55);
job('assistent', 'assistentin', 1, 'vocational', 6000, 18, { kind: 'subordinate', age: 30 });
job('berater', 'beraterin', 3, 'bachelor', 40000, 35);
job('chefarzt|oberarzt', 'chefärztin|oberärztin', 5, 'doctorate', 300000, 62, { age: 50 });
job('arzt|doktor|chirurg|doctor', 'ärztin|chirurgin', 4, 'doctorate', 120000, 42);
job('krankenpfleger|pfleger|altenpfleger|nurse', 'krankenschwester|pflegerin|altenpflegerin|krankenpflegerin', 2, 'vocational', 18000, 18);
job('anwalt|rechtsanwalt|jurist|lawyer', 'anwältin|rechtsanwältin|juristin', 4, 'master', 130000, 48);
job('richter|staatsanwalt', 'richterin|staatsanwältin', 4, 'master', 140000, 68, { age: 48 });
job('polizist|kommissar|bulle', 'polizistin|kommissarin', 2, 'middle', 25000, 38, { age: 34 });
job('soldat|krieger|ritter|wachmann', 'soldatin|kriegerin', 1, 'middle', 12000, 20, { age: 26 });
job('politiker|abgeordnete|bürgermeister|minister|senator', 'politikerin|bürgermeisterin|ministerin|senatorin', 4, 'master', 150000, 68, { age: 50 });
job('wissenschaftler|forscher|professor|physiker|biologe|chemiker|scientist', 'wissenschaftlerin|forscherin|professorin|physikerin|biologin|chemikerin', 4, 'doctorate', 90000, 35);
job('ingenieur|architekt|engineer', 'ingenieurin|architektin', 3, 'master', 70000, 30);
job('programmierer|informatiker|softwareentwickler|entwickler|developer', 'programmiererin|informatikerin|softwareentwicklerin|entwicklerin', 3, 'bachelor', 45000, 22, { age: 32 });
job('kaufmann|buchhalter|banker|sachbearbeiter|beamte|beamter|büroangestellte|manager', 'kauffrau|buchhalterin|bankerin|sachbearbeiterin|beamtin|managerin', 2, 'vocational', 30000, 25);
job('verkäufer|kassierer', 'verkäuferin|kassiererin', 1, 'middle', 6000, 10, { age: 32 });
job('kellner|barkeeper|koch|bäcker|metzger', 'kellnerin|barkeeperin|köchin|bäckerin', 1, 'vocational', 6000, 10, { age: 32 });
job('handwerker|mechaniker|tischler|schreiner|elektriker|maurer|klempner|friseur|gärtner|automechaniker', 'handwerkerin|mechanikerin|tischlerin|schreinerin|elektrikerin|maurerin|friseurin|gärtnerin|friseuse', 2, 'vocational', 14000, 14);
job('bauarbeiter|lagerarbeiter|fabrikarbeiter|arbeiter|putzmann|hausmeister|fahrer|postbote', 'arbeiterin|putzfrau|reinigungskraft|fahrerin|postbotin', 0, 'lower', 3000, 5);
job('bauer|landwirt|fischer|farmer', 'bäuerin|landwirtin|bauersfrau', 2, 'vocational', 40000, 14, { occupation: 'selfEmployed' });
job('künstler|maler|musiker|schriftsteller|autor|dichter|schauspieler|sänger|artist', 'künstlerin|malerin|musikerin|schriftstellerin|autorin|dichterin|schauspielerin|sängerin', 2, 'upper', 8000, 14, { occupation: 'selfEmployed', age: 33 });
job('journalist|reporter', 'journalistin|reporterin', 3, 'bachelor', 20000, 35);
job('priester|pfarrer|mönch', 'priesterin|pfarrerin|nonne', 3, 'master', 20000, 35, { age: 50 });
job('erzieher|sozialarbeiter|therapeut|psychologe', 'erzieherin|sozialarbeiterin|therapeutin|psychologin', 2, 'bachelor', 15000, 18);
add('mafiaboss|gangboss|pate|bandenchef|drogenbaron', 'mafiabossin|patin|gangchefin', { kind: 'boss', job: true, occupation: 'criminal', level: 5, edu: 'lower', power: 84, money: 2000000, age: 48 }, 'Bandenchef', 'Bandenchefin');
add('dealer|dieb|einbrecher|gangster|verbrecher|räuber|kriminelle|krimineller', 'diebin|dealerin|kriminelle', { occupation: 'criminal', power: 22, money: 4000, age: 27 });
add('häftling|sträfling|gefangene|gefangener|insasse', 'gefangene|insassin', { occupation: 'prisoner', power: 4, money: 100, age: 32 });
// Allgemeine Personenwörter und Lebensphasen
add('schüler|grundschüler|gymnasiast|boy-pupil|pupil|oberschüler', 'schülerin|grundschülerin|gymnasiastin', { kind: 'pupilOf', occupation: 'pupil', age: 14 });
add('student|doktorand', 'studentin|doktorandin', { occupation: 'student', age: 22, edu: 'upper' });
add('azubi|lehrling|auszubildende|auszubildender', 'auszubildende', { occupation: 'apprentice', age: 18, edu: 'middle' });
add('rentner|pensionär|greis', 'rentnerin|pensionärin|greisin', { occupation: 'retired', age: 72 });
add('hausmann', 'hausfrau', { occupation: 'homemaker', age: 38 });
add('junge|bub|knabe|boy', 'mädchen|girl', { age: 11 });
add('teenager|jugendliche|jugendlicher|teenie|teen', 'teenagerin|jugendliche', { age: 15 });
add('baby|säugling', 'baby', { age: 1 });
add('kind|child|kid', null, { kind: 'child', age: 9, rel: -29 });
add('mann|typ|kerl|man|guy', 'frau|dame|woman|lady', {});
add('bettler|obdachlose|obdachloser|arbeitslose|arbeitsloser', 'bettlerin|obdachlose|arbeitslose', { occupation: 'unemployed', power: 5, money: 50 });
add('millionär|milliardär', 'millionärin|milliardärin', { money: 5000000, power: 60, age: 50 });

/** Mehrzahlwörter. */
const PLURAL: Record<string, Role> = {};
const plural = (words: string, kind: RelationKind, o: Partial<Role> = {}) => {
  for (const w of words.split(' ')) PLURAL[w] = { id: w, gender: null, kind, title: null, plural: true, ...o };
};
plural('eltern parents', 'parent', { rel: 29 });
plural('kinder kindern geschwister brüder schwestern söhne töchter', 'sibling');
plural('freunde freunden freundinnen', 'friend');
plural('kollegen kolleginnen mitarbeiter mitarbeitern mitarbeiterinnen angestellte angestellten', 'colleague');
plural('schüler schülern schülerinnen mitschüler mitschülern klasse', 'classmate', { occupation: 'pupil' });
plural('untertanen diener dienern sklaven bauern volk', 'subject');

export function findRole(t: string, capitalized: boolean): Role | null {
  for (const e of table) {
    const m = e.re.exec(t);
    if (m) {
      // „macht“, „junge Frau“, „reich“: klein geschriebene Eigenschaftswörter nicht als Rolle lesen
      if (!capitalized && /^(junge|jugendliche|kriminelle|gefangene|vorgesetzte|angestellte|verlobte|alte)/.test(t)) return null;
      return e.role(m);
    }
  }
  return null;
}
export const pluralRole = (t: string): Role | null => PLURAL[t] ?? null;
