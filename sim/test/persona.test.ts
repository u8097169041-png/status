import { describe, expect, it } from 'vitest';
import { interpretIntervention, parsePersonText, parseWorldText, randomDraft } from '../engine/persona/index';
import { createWorld } from '../engine/setup';
import { EXAMPLE_TEXT, SCENARIOS } from '../ui/scenarios';
import { inverseKind } from '../engine/core';
import { TRAITS, UNLIMITED_MIGHT, type PersonDraft, type WorldDraft } from '../engine/types';

const parse = (t: string) => parseWorldText(t, 7);
const who = (d: WorldDraft, name: string) => {
  const p = d.people.find((x) => x.name.split(' ')[0] === name);
  if (!p) throw new Error(`${name} fehlt in ${d.people.map((x) => x.name)}`);
  return p;
};
const rel = (d: WorldDraft, a: string, b: string) => d.relations.find((r) => r.a === who(d, a).key && r.b === who(d, b).key);
const names = (d: WorldDraft) => d.people.map((p) => p.name.split(' ')[0]);
const might = (p: PersonDraft) => Math.max(0, ...(p.powers ?? []).map((x) => x.might));

const SAMPLES = [
  'Ein Schüler mit Intelligenz 50 aus 100',
  'Viktor hat unfassbar viel Macht. Er ist der Chef einer großen Firma und unterdrückt seine Sekretärin Mara, die sehr schwach und schüchtern ist.',
  'Familie Müller: Vater Klaus (45) ist streng, Mutter Sabine (42) ist liebevoll. Die Kinder Mara (15), Tom (12) und Lea (8). Oma Helga, 78, wohnt auch bei ihnen.',
  'In der Klasse 9b: Mara ist hochbegabt aber schüchtern. Kevin mobbt sie. Ihre beste Freundin Lena ist beliebt. Frau Weber ist die Klassenlehrerin.',
  'Ein brutaler König herrscht über sein Reich. Sein Diener Jonas hat Angst vor ihm und will fliehen.',
  'mara ist 16 und geht in die 10. klasse. sie ist nicht besonders klug aber total fleisig. ihr bruder tom hasst sie. sie will ärztin werden',
  '', 'Intelligent',
  'Tom ist in Lena verliebt, aber Lena liebt Paul. Paul ist Toms bester Freund.',
  'Ich bin 34, arbeite als Krankenschwester und bin total überarbeitet. Mein Chef ist ein Arschloch. Mein Mann Jens ist arbeitslos und trinkt zu viel.',
  'Dr. Anna Schmidt, 52, Anwältin, IQ 130, Macht: 70/100, Empathie 10 von 100. Sie hat 2 Millionen Euro.',
  'John is a lonely 17-year-old student who hates his father. His father is a very powerful and corrupt politician.',
  'Maras Mutter ist Alkoholikerin und schlägt sie. Mara hat einen kleinen Bruder, Ben, den sie beschützt. Ihr Vater hat die Familie verlassen.',
  'Lisa und Marc sind seit 12 Jahren verheiratet. Er betrügt sie mit seiner Kollegin Sandra. Lisa ahnt nichts, sie vertraut ihm blind.',
  'der typ heißt kevin, 19, voll der assi, prügelt sich dauernd, null bock auf schule, aber eigentlich n herzensguter kerl. seine freundin heißt jessy',
  'Herr Yilmaz, 60, führt seit 30 Jahren eine kleine Bäckerei. Er ist sehr fleißig und gerecht. Sein Sohn Emre soll den Laden übernehmen, will aber Musiker werden.',
  'Es war einmal ein armes Mädchen namens Ella. Ihre Stiefmutter war grausam und ihre beiden Stiefschwestern neidisch.',
  'Zorg ist ein Tyrann. Er regiert mit eiserner Hand. Sein Berater Malik schmeichelt ihm, plant aber heimlich seinen Sturz.',
  'Peter ist ein bisschen faul, aber extrem charismatisch. Er ist nicht besonders ehrlich. Seine Schwester Julia dagegen ist fleißig, dumm und sehr mutig.',
  'Mia liebt Tom. Tom liebt Mia nicht, er ist schwul. Tom mobbt seinen Mitschüler Ali, der sich nicht wehrt.',
  'Sandra (38) ist Chefärztin, machtgierig und manipulativ. Ihr Assistent Paul bewundert sie, ihre Kollegin Nina hasst sie. Nina will Sandra stürzen.',
  'Opa Herbert ist 81, dement und verbittert. Seine Enkelin Zoe, 9 Jahre alt, besucht ihn jeden Sonntag.',
  'Marcus has no money and is very depressed. He wants to become a famous musician. His girlfriend Emma is rich and extremely kind.',
  'Lukas geht aufs Gymnasium. Er hat schlechte Noten, weil er faul ist, obwohl er eigentlich sehr intelligent ist. Seine Eltern sind sehr streng.',
  'Hans, ein 70-jähriger Rentner, hat 500.000 Euro gespart, aber keine Freunde mehr.',
  'Die Königin Isolde ist gerecht und klug. Ihr Volk liebt sie. Ihr Bruder Kasimir ist neidisch und will selbst König werden.',
  'Ein Bettler ohne jede Macht, der trotzdem immer freundlich ist.',
  'Lena, 8, liebt ihren Hund. Sie hat viel Fantasie und wenig Geduld.',
  'Ali und Deniz sind seit der Grundschule beste Freunde. Ali ist mutig, Deniz eher ängstlich.',
  'In der Firma arbeiten Chefin Petra, der Praktikant Leon und die Buchhalterin Ute. Petra schikaniert Leon. Ute hilft ihm heimlich.',
  'Viktor hat tausende Roboter, die alles töten können und ihm gehorchen.',
  'xqz 123 ??? !!! ... ,,, 42',
  'Ein Mafiaboss und sein Sohn. Der Sohn hat Angst vor ihm.',
];

describe('parseWorldText', () => {
  it.each(SAMPLES)('liefert gültige Entwürfe: %s', (text) => {
    const d = parse(text);
    expect(d.people.length).toBeGreaterThan(0);
    const keys = new Set(d.people.map((p) => p.key));
    expect(keys.size).toBe(d.people.length);
    for (const p of d.people) {
      expect(p.name.length).toBeGreaterThan(1);
      expect(p.age).toBeGreaterThanOrEqual(0);
      for (const t of TRAITS) expect(Number.isFinite(p.traits[t]) && p.traits[t] >= 0 && p.traits[t] <= 100).toBe(true);
      expect(p.basePower).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(p.money)).toBe(true);
      if (p.age < 10) expect(p.money).toBeLessThanOrEqual(500);
    }
    for (const r of d.relations) {
      expect(keys.has(r.a) && keys.has(r.b) && r.a !== r.b).toBe(true);
      if (['crush', 'partner', 'spouse'].includes(r.kind)) {
        const [a, b] = [r.a, r.b].map((k) => d.people.find((p) => p.key === k)!.age);
        expect(a < 18).toBe(b < 18);
      }
    }
    expect(parse(text)).toEqual(d);
  });

  it('übernimmt ausdrückliche Zahlen', () => {
    const p = parse(SAMPLES[0]).people[0];
    expect(p.traits.intelligence).toBe(50);
    expect(p.pinned).toContain('intelligence');
    expect(p.occupation).toBe('pupil');
    const a = who(parse(SAMPLES[10]), 'Anna');
    expect(a.traits.intelligence).toBe(83);
    expect(a.traits.empathy).toBe(10);
    expect(a.basePower).toBe(70);
    expect(a.money).toBe(2_000_000);
    expect(a.age).toBe(52);
  });

  it('erkennt Macht und Unterdrückung', () => {
    const d = parse(SAMPLES[1]);
    const v = who(d, 'Viktor');
    const m = who(d, 'Mara');
    expect(v.basePower).toBeGreaterThan(85);
    expect(v.jobTitle).toBe('Geschäftsführer');
    expect(m.basePower).toBeLessThan(30);
    expect(m.traits.extraversion).toBeLessThan(35);
    expect(rel(d, 'Mara', 'Viktor')).toMatchObject({ kind: 'boss' });
    expect(rel(d, 'Mara', 'Viktor')!.fear).toBeGreaterThan(50);
    expect(d.orgs[0]).toMatchObject({ kind: 'company', leaderKey: v.key });
    expect(v.evidence.some((e) => e.field === 'power')).toBe(true);
  });

  it('baut eine Familie', () => {
    const d = parse(SAMPLES[2]);
    expect(names(d)).toEqual(['Klaus', 'Sabine', 'Mara', 'Tom', 'Lea', 'Helga']);
    expect(who(d, 'Lea').age).toBe(8);
    expect(rel(d, 'Mara', 'Klaus')?.kind).toBe('parent');
    expect(rel(d, 'Mara', 'Tom')?.kind).toBe('sibling');
    expect(rel(d, 'Klaus', 'Sabine')?.kind).toBe('spouse');
  });

  it('versteht eine Schulklasse', () => {
    const d = parse(SAMPLES[3]);
    expect(who(d, 'Mara').traits.intelligence).toBeGreaterThan(85);
    for (const n of ['Mara', 'Kevin', 'Lena']) expect(who(d, n).occupation).toBe('pupil');
    expect(rel(d, 'Mara', 'Lena')?.kind).toBe('bestFriend');
    expect(rel(d, 'Mara', 'Kevin')!.fear).toBeGreaterThan(40);
    expect(d.people.find((p) => p.name.includes('Weber'))).toMatchObject({ gender: 'female', jobTitle: 'Klassenlehrerin' });
    expect(d.orgs[0].kind).toBe('school');
  });

  it('versteht ein Königreich', () => {
    const d = parse(SAMPLES[4]);
    expect(d.people).toHaveLength(2);
    expect(d.people[0]).toMatchObject({ occupation: 'ruler', jobTitle: 'König' });
    expect(d.orgs[0]).toMatchObject({ kind: 'realm' });
    expect(d.orgs[0].oversight).toBeLessThan(20);
    expect(who(d, 'Jonas').goals[0].kind).toBe('escape');
    expect(d.relations.find((r) => r.a === who(d, 'Jonas').key)!.fear).toBeGreaterThan(50);
  });

  it('toleriert Kleinschreibung und Tippfehler', () => {
    const d = parse(SAMPLES[5]);
    const m = who(d, 'Mara');
    expect(m.age).toBe(16);
    expect(m.traits.intelligence).toBeLessThan(48);
    expect(m.traits.conscientiousness).toBeGreaterThan(70);
    expect(m.goals[0].kind).toBe('career');
    expect(rel(d, 'Tom', 'Mara')!.affection).toBeLessThan(-50);
  });

  it('erkennt Liebe, Freundschaft, Verneinung', () => {
    const d = parse(SAMPLES[8]);
    expect(rel(d, 'Tom', 'Lena')?.kind).toBe('crush');
    expect(rel(d, 'Tom', 'Paul')?.kind).toBe('bestFriend');
    expect(rel(parse(SAMPLES[19]), 'Tom', 'Mia')?.kind).not.toBe('crush');
  });

  it('Ich-Erzählung, Englisch, Leiden, Vermögen', () => {
    const ich = parse(SAMPLES[9]);
    expect(ich.people[0]).toMatchObject({ age: 34, jobTitle: 'Krankenschwester' });
    expect(who(ich, 'Jens')).toMatchObject({ occupation: 'unemployed' });
    expect(who(ich, 'Jens').conditions[0].key).toBe('alcoholism');
    expect(who(parse(SAMPLES[11]), 'John').age).toBe(17);
    expect(who(parse(SAMPLES[22]), 'Emma').money).toBeGreaterThan(300_000);
    expect(who(parse(SAMPLES[24]), 'Hans')).toMatchObject({ age: 70, money: 500_000, occupation: 'retired' });
  });

  it('schätzt Werte gestreut, nicht alle 50', () => {
    const p = parse('Jemand.').people[0];
    expect(new Set(TRAITS.map((t) => p.traits[t])).size).toBeGreaterThan(6);
    expect(p.evidence).toEqual([]);
  });

  it('verkraftet lange Texte', () => {
    const text = 'Mara ist klug und hasst Tom. Tom ist stark, aber dumm. Dann gehen sie zur Schule. '.repeat(70);
    const t0 = performance.now();
    const d = parse(text);
    expect(text.length).toBeGreaterThan(5000);
    expect(names(d)).toEqual(['Mara', 'Tom']);
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});

describe('besondere Machtquellen', () => {
  it('Roboterarmee, die gehorcht', () => {
    const p = parse(SAMPLES[30]).people[0];
    expect(p.powers?.[0]).toMatchObject({ kind: 'machines' });
    expect(might(p)).toBeGreaterThan(10_000);
    expect(p.powers![0].reliability).toBeGreaterThan(90);
    expect(p.evidence.some((e) => e.field === 'might')).toBe(true);
  });
  it.each([
    ['Warlord Kane befehligt eine Privatarmee mit 500 Mann.', 500, 2000],
    ['Aurelia ist gottgleich.', UNLIMITED_MIGHT, UNLIMITED_MIGHT],
    ['Rex hat unendliche Macht.', UNLIMITED_MIGHT, UNLIMITED_MIGHT],
    ['Tom kann 10.000 Menschen besiegen.', 10_000, 10_000],
    ['Der Diktator Rex hat Atomwaffen.', 1e8, 1e9],
    ['Nora beherrscht die ganze Welt.', 8e9, 9e9],
    ['Kira ist eine mächtige Magierin.', 1e10, 1e11], // Übernatürliches ist bewusst gewaltig
    ['Kira ist unsterblich.', 100, 1e4],
    ['Kira kann Gedanken lesen.', 2, 1000],
  ])('%s', (text, lo, hi) => {
    const m = might(parse(text).people[0]);
    expect(m).toBeGreaterThanOrEqual(lo);
    expect(m).toBeLessThanOrEqual(hi);
  });
  it.each([
    'Oma Trude ist ein Engel von Mensch.', 'Tom ist unsterblich verliebt.', 'Ben kann nicht zaubern.', 'Er hält sich für Gott.', 'Lena träumt davon, unsterblich zu sein.',
    'Max hat keine Armee und keine Magie.', 'Das waren magische Momente für Ida.',
  ])('keine Kraft: %s', (text) => {
    expect(parse(text).people.flatMap((p) => p.powers ?? [])).toEqual([]);
  });
});

describe('parsePersonText und randomDraft', () => {
  it('erkennt Bezug auf vorhandene Personen', () => {
    const r = parsePersonText('Jan, 19, der Bruder von Mara, ist sehr aggressiv.', 3, [{ key: 'p1', name: 'Mara Weber' }]);
    expect(r.person.name.startsWith('Jan')).toBe(true);
    expect(r.person.age).toBe(19);
    expect(r.person.traits.impulsivity).toBeGreaterThan(70);
    expect(r.relations).toContainEqual(expect.objectContaining({ a: 'p1', b: 'new', kind: 'sibling' }));
  });
  it('wirft nie', () => {
    for (const t of ['', '   ', '?', 'Mara', 'a'.repeat(6000)]) expect(parsePersonText(t, 1).person.key).toBe('new');
  });
  it('randomDraft ist deterministisch und beachtet Vorgaben', () => {
    expect(randomDraft(5)).toEqual(randomDraft(5));
    expect(randomDraft(5, { age: 9, gender: 'female' })).toMatchObject({ age: 9, gender: 'female', occupation: 'pupil' });
  });
});

describe('interpretIntervention', () => {
  const w = createWorld(parse('Mara (24) ist schüchtern. Tom (26) ist ihr Kollege. Viktor, 50, ist ihr Chef. Lina ist 14.'), 7);
  const id = (n: string) => w.order.find((i) => w.people[i].firstName === n)!;
  const run = (t: string, focus: string | null = null) => interpretIntervention(w, t, focus);

  it.each([
    ['Mara gewinnt im Lotto', 'lottery', 'Mara'], ['viktor verliert seinen Job', 'jobLoss', 'Viktor'], ['Tom hat einen schweren Unfall', 'accident', 'Tom'],
    ['Viktor wird verhaftet', 'arrest', 'Viktor'], ['Mara wird krank', 'illness', 'Mara'],
  ])('%s', (text, key, name) => {
    expect(run(text)[0]).toMatchObject({ type: 'fate', key, who: id(name) });
  });
  it('Werte setzen und ändern', () => {
    expect(run('setz Viktors Macht auf 10')[0]).toMatchObject({ type: 'set', who: id('Viktor'), field: 'basePower', value: 10 });
    expect(run('mach Mara klüger')[0]).toMatchObject({ type: 'set', who: id('Mara'), field: 'traits.intelligence', value: Math.min(100, w.people[id('Mara')].traits.intelligence + 18) });
    expect(run('mach sie mutiger', id('Mara'))[0]).toMatchObject({ field: 'traits.courage' });
  });
  it('Beziehungen und Ziele', () => {
    expect(run('Mara und Tom verlieben sich')[0]).toMatchObject({ type: 'fate', key: 'fallInLove', who: id('Mara'), other: id('Tom') });
    expect(run('Lina und Tom verlieben sich')).toEqual([]);
    expect(run('Mara hasst Viktor')[0]).toMatchObject({ type: 'relation', a: id('Mara'), b: id('Viktor') });
    expect(run('Mara will jetzt Ärztin werden')[0]).toMatchObject({ type: 'goal', who: id('Mara'), kind: 'career' });
  });
  it('Machtquellen geben und nehmen', () => {
    const add = run('Mara bekommt eine Roboterarmee')[0];
    expect(add).toMatchObject({ type: 'addPower', who: id('Mara'), kind: 'machines' });
    w.people[id('Viktor')].powers = [{ id: 'x1', kind: 'supernatural', label: 'Magie', might: 500, reliability: 80, sinceWeek: 0 }];
    expect(run('Viktor verliert seine Kräfte')).toEqual([{ type: 'removePower', who: id('Viktor'), powerId: 'x1' }]);
  });
  it('freie Ereignisse', () => {
    expect(run('Mara wird auf der Party ausgelacht')[0]).toMatchObject({ type: 'custom', who: [id('Mara')] });
    expect(run('Es regnet heute')).toEqual([]);
    expect(run('Es passiert etwas Schlimmes', id('Tom'))[0]).toMatchObject({ type: 'custom', who: [id('Tom')] });
    expect(run('')).toEqual([]);
  });
});

describe('Ausgangslagen der Oberfläche', () => {
  const WANT: Record<string, { ages: Record<string, number>; rels: [string, string, string][]; org?: [string, string | null] }> = {
    klasse: {
      ages: { Viktor: 16, Jonas: 15, Mara: 16, Lena: 16, Petra: 52 }, org: ['school', null],
      rels: [['Jonas', 'Viktor', 'enemy'], ['Mara', 'Jonas', 'friend'], ['Mara', 'Viktor', 'rival'], ['Lena', 'Viktor', 'friend'], ['Lena', 'Mara', 'bestFriend'], ['Viktor', 'Petra', 'teacher'], ['Jonas', 'Petra', 'teacher']],
    },
    firma: {
      ages: { Richard: 54, Selin: 34, Thomas: 47, Nina: 29, Emil: 41 }, org: ['company', 'Richard'],
      rels: [['Selin', 'Richard', 'boss'], ['Thomas', 'Richard', 'boss'], ['Nina', 'Richard', 'boss'], ['Nina', 'Selin', 'rival'], ['Emil', 'Selin', 'colleague'], ['Emil', 'Thomas', 'friend'], ['Emil', 'Richard', 'rival']],
    },
    familie: {
      ages: { Martin: 46, Claudia: 44, Sophie: 17, Ben: 12, Ingrid: 73 },
      rels: [['Claudia', 'Martin', 'spouse'], ['Sophie', 'Martin', 'parent'], ['Sophie', 'Claudia', 'parent'], ['Ben', 'Martin', 'parent'], ['Ben', 'Claudia', 'parent'], ['Ben', 'Sophie', 'sibling'], ['Ingrid', 'Martin', 'child'], ['Ingrid', 'Claudia', 'rival']],
    },
    reich: {
      ages: { Aldric: 49, Isolde: 41, Kasimir: 45, Elsbeth: 28, Ruben: 33 }, org: ['realm', 'Aldric'],
      rels: [['Isolde', 'Aldric', 'spouse'], ['Kasimir', 'Aldric', 'ruler'], ['Elsbeth', 'Aldric', 'ruler'], ['Ruben', 'Aldric', 'ruler'], ['Ruben', 'Elsbeth', 'sibling']],
    },
    wg: {
      ages: { Mila: 23, Deniz: 25, Paul: 24, Hanna: 26 },
      rels: [['Deniz', 'Mila', 'bestFriend'], ['Paul', 'Deniz', 'friend'], ['Hanna', 'Mila', 'friend']],
    },
  };
  it.each(SCENARIOS.map((s) => [s.id, s.text] as const))('%s', (id, text) => {
    const want = WANT[id];
    const d = parse(text);
    expect(names(d)).toEqual(Object.keys(want.ages));
    expect(Object.fromEntries(d.people.map((p) => [p.name.split(' ')[0], p.age]))).toEqual(want.ages);
    const got = want.rels.map(([a, b]) => {
      const direct = rel(d, a, b)?.kind;
      // eine Kante genügt: sonst aus der Gegenrichtung ablesen
      const back = rel(d, b, a)?.kind;
      return [a, b, direct ?? (back && inverseKind(back))];
    });
    expect(got).toEqual(want.rels);
    if (want.org) expect(d.orgs[0]).toMatchObject({ kind: want.org[0], leaderKey: want.org[1] ? who(d, want.org[1]).key : null });
  });
  it('Beispieltext', () => {
    const d = parse(EXAMPLE_TEXT);
    expect(names(d)).toEqual(['Mara', 'Viktor']);
    expect([who(d, 'Mara').age, who(d, 'Viktor').age]).toEqual([16, 45]);
    expect(rel(d, 'Mara', 'Viktor')).toMatchObject({ kind: 'parent' });
    expect(rel(d, 'Mara', 'Viktor')!.fear).toBeGreaterThan(50);
  });
});
