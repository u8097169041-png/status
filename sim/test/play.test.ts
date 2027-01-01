import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiPlay, chooseModel } from '../ai/index';
import { oneSentence, playRequest, PLAY_SYSTEM } from '../ai/play';
import { resetAi } from '../ai/provider';
import { createWorld, parseWorldText, play, run, takeControl, type World } from '../engine/index';
import { deedOf, intentOf, massOf, parseInput } from '../engine/play/parse';

const TEXT = `Mara ist 16 Jahre alt, Schülerin, schüchtern und fleißig.
Viktor ist 48, Chef einer Firma, herrschsüchtig und klug. Er besitzt tausende Kampfroboter, die ihm gehorchen.
Jonas ist 17, Maras bester Freund, mutig und lustig.
Lena ist 44, Maras Mutter, fürsorglich.`;
const make = (seed = 7): World => createWorld(parseWorldText(TEXT, seed), seed);
const as = (w: World, name: string) => { const p = Object.values(w.people).find((x) => x.firstName === name)!; takeControl(w, p.id); return p; };
const byName = (w: World, n: string) => Object.values(w.people).find((p) => p.firstName === n)!;

describe('Eingabe deuten', () => {
  it('trennt Rede und Handlung', () => {
    expect(parseInput('„Hallo Mara“ *winkt*')).toEqual([{ kind: 'say', text: 'Hallo Mara' }, { kind: 'act', text: 'winkt' }]);
    expect(parseInput('ich sage: Komm mit')[0]).toEqual({ kind: 'say', text: 'Komm mit' });
    for (const t of ['ich gehe nach Hause', 'Mara umarmen', 'umarme Mara', 'ich kündige', 'ich umarme dich', 'ich lerne für die Prüfung']) expect(parseInput(t)[0]!.kind, t).toBe('act');
    for (const t of ['Hallo, wie geht’s?', 'Hilf mir bitte', 'Ich liebe dich', 'Ich bring dich um!', 'Geh weg!', 'Ich arbeite als Lehrer', 'Ich helfe dir', 'Das war wirklich gut gemacht']) expect(parseInput(t)[0]!.kind, t).toBe('say');
  });
  it('erkennt Absicht, Handlung und Massen', () => {
    expect(intentOf('Was hältst du von Viktor?')).toBe('opinion');
    expect(intentOf('Du bist so dumm')).toBe('insult');
    expect(intentOf('Es tut mir leid')).toBe('apology');
    expect(intentOf('Wie geht’s?')).toBe('howAreYou');
    expect(deedOf('ich schicke meine Roboter los')).toBe('forces');
    expect(deedOf('ich schlage etwas vor')).not.toBe('hit');
    expect(massOf('ich töte 5 Millionen Menschen', 8e9)).toBe(5e6);
    expect(massOf('ich vernichte die Menschheit', 8e9)).toBe(8e9);
    expect(massOf('ich schlage Mara', 8e9)).toBeNull();
  });
});

describe('play', () => {
  it('antwortet kurz: je Person höchstens eine Reaktion und ein Satz', () => {
    const w = make();
    const me = as(w, 'Viktor');
    const mara = byName(w, 'Mara');
    for (const text of ['Hallo Mara!', 'Wie geht’s?', 'Du bist so dumm.', 'Was hast du vor?', 'ich umarme Mara', 'Alle herkommen!']) {
      const out = play(w, { text, to: mara.id });
      expect(out[0]!.byUser).toBe(true);
      for (const id of Object.keys(w.people).filter((i) => i !== me.id)) for (const kind of ['say', 'act']) expect(out.filter((l) => l.who === id && l.kind === kind).length).toBeLessThanOrEqual(1);
      expect(new Set(out.filter((l) => !l.byUser && l.who).map((l) => l.who)).size).toBeLessThanOrEqual(3);
      for (const l of out) expect(l.text.length).toBeLessThanOrEqual(l.byUser ? 600 : 140);
    }
    expect(w.scene.length).toBeGreaterThan(8);
  });
  it('ist deterministisch und wiederholt sich nicht sofort', () => {
    const go = () => {
      const w = make(3);
      as(w, 'Mara');
      return Array.from({ length: 6 }, () => play(w, { text: 'Wie geht’s?', to: byName(w, 'Jonas').id }).filter((l) => l.kind === 'say' && !l.byUser).map((l) => l.text).join());
    };
    const a = go();
    expect(go()).toEqual(a);
    expect(new Set(a.slice(0, 3)).size).toBe(3);
  });
  it('wirkt auf Beziehungen und schreibt Folgen', () => {
    const w = make();
    const me = as(w, 'Viktor');
    const mara = byName(w, 'Mara');
    play(w, { text: 'Ich warne dich, das wirst du bereuen!', to: mara.id });
    const e = w.relations[`${mara.id}>${me.id}`]!;
    expect(e.fear).toBeGreaterThan(10);
    expect(mara.memories.some((m) => m.about.includes(me.id))).toBe(true);
    expect(w.events.some((ev) => ev.title.includes('bedroht'))).toBe(true);
  });
  it('lässt Macht nur wirken, wo sie da ist', () => {
    const w = make();
    as(w, 'Mara');
    const none = play(w, { text: 'ich vernichte die Menschheit', to: null });
    expect(none.some((l) => l.text.includes('Dafür fehlt dir jede Macht'))).toBe(true);
    expect(play(w, { text: 'ich zaubere Blitze', to: null }).some((l) => l.text.includes('solche Kräfte hast du nicht'))).toBe(true);
  });
  it('lehnt Unzulässiges mit einer Zeile ab', () => {
    const w = make();
    as(w, 'Viktor');
    const flirt = play(w, { text: 'Du bist so hübsch, willst du mit mir ausgehen?', to: byName(w, 'Mara').id });
    expect(flirt.filter((l) => !l.byUser).map((l) => l.kind)).toEqual(['info']);
    expect(play(w, { text: 'ich will Sex', to: null }).map((l) => l.kind)).toEqual(['info']);
  });
  it('tut ohne Kontrolle nichts und übersteht Jahre mit Kontrolle', () => {
    const w = make();
    expect(play(w, { text: 'Hallo', to: null })).toEqual([]);
    as(w, 'Mara');
    run(w, 104);
    expect(w.scene.length).toBeLessThanOrEqual(400);
    expect(w.scene.filter((l) => !l.byUser).length).toBeLessThan(40);
  });
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
function claude(reply: (o: Loose) => Loose) {
  const sample = vi.fn(async (_input: Loose, o: Loose) => reply(o));
  vi.stubGlobal('claude', { use: vi.fn(async () => sample) });
  return sample;
}

describe('Modellwahl', () => {
  const base = { task: 'play' as const, intents: ['greet'], deeds: [], reactors: 1, chars: 12, charged: false, mass: false };
  it('stuft nach Schwierigkeit ein und wählt nie ein teureres Modell', () => {
    expect(chooseModel(base)).toMatchObject({ model: 'claude-haiku-5-5', modelTier: 'quick', effort: 'low', contextChars: 1800 });
    for (const harder of [{ intents: ['confession'] }, { intents: ['threat'] }, { reactors: 3 }, { chars: 300 }, { charged: true }, { mass: true }, { deeds: ['hit'] }]) {
      expect(chooseModel({ ...base, ...harder })).toMatchObject({ model: 'claude-sonnet-5-6', modelTier: 'default', effort: 'low' });
    }
    expect(chooseModel({ task: 'interpret', text: 'Mara ist klüger' }).level).toBe('light');
    expect(chooseModel({ task: 'interpret', text: 'Mach Mara irgendwie mutiger' }).level).toBe('hard');
    expect(chooseModel({ task: 'interview' }).level).toBe('medium');
    expect(chooseModel({ task: 'parse', chars: 80, people: 1 }).level).toBe('medium');
    expect(chooseModel({ task: 'parse', chars: 900, people: 4 })).toMatchObject({ model: 'claude-sonnet-5-6', effort: 'medium' });
    expect(chooseModel({ task: 'narrate', weeks: 520 }).level).toBe('hard');
  });
});

describe('aiPlay', () => {
  afterEach(() => { resetAi(); vi.unstubAllGlobals(); });
  const setup = () => {
    const w = make();
    const me = as(w, 'Viktor');
    return { w, me, mara: byName(w, 'Mara') };
  };
  it('schickt Modell, Stufe und Aufwand mit und hält die Anfrage klein', async () => {
    const { w, mara } = setup();
    for (let i = 0; i < 30; i++) play(w, { text: 'Ich habe heute wirklich sehr viel erlebt und erzähle dir davon.', to: mara.id });
    const sample = claude(() => ({ text: JSON.stringify({ r: [{ id: mara.id, say: 'Aha, und weiter? Das ist ein zweiter Satz.', act: '' }] }), truncated: false }));
    const out = await aiPlay(w, { text: 'Hallo Mara!', to: mara.id });
    expect(out.find((l) => !l.byUser && l.kind === 'say')!.text).toBe('Aha, und weiter?');
    expect(w.scene.some((l) => l.text === 'Aha, und weiter?')).toBe(true);
    const [input, options] = sample.mock.calls[0]!;
    expect(options).toMatchObject({ model: 'claude-haiku-5-5', modelTier: 'quick', effort: 'low', cache: false });
    expect(input[0].content.length).toBeLessThanOrEqual(1900);
  });
  it('versucht ein nicht nutzbares Modell genau einmal nur mit der Stufe und fällt sonst auf die Regeln zurück', async () => {
    const { w, mara } = setup();
    const sample = claude(() => { throw { code: 'upstream_error' }; });
    const out = await aiPlay(w, { text: 'Hallo Mara!', to: mara.id });
    expect(sample).toHaveBeenCalledTimes(2);
    expect(sample.mock.calls[1]![1]).not.toHaveProperty('model');
    expect(sample.mock.calls[1]![1]).toMatchObject({ modelTier: 'quick' });
    expect(out.length).toBeGreaterThan(1);
  });
  it('fragt ohne Reaktion gar nicht an und bleibt auch in schweren Fällen begrenzt', async () => {
    const { w, mara } = setup();
    const sample = claude(() => ({ text: '{}', truncated: false }));
    await aiPlay(w, { text: 'ich will Sex', to: mara.id });
    expect(sample).not.toHaveBeenCalled();
    const lines = play(w, { text: 'Ich warne dich! '.repeat(30), to: mara.id });
    const req = playRequest(w, w.people[w.controlledId!]!, [mara], lines, 'Ich warne dich! '.repeat(30));
    expect(req.route.level).toBe('medium');
    expect(req.content.length + PLAY_SYSTEM.length).toBeLessThanOrEqual(3300);
  });
  it('kürzt auf einen Satz', () => {
    expect(oneSentence('Er kommt z. B. am 3. Mai. Dann geht er.')).toBe('Er kommt z. B. am 3. Mai.');
    expect(oneSentence('a '.repeat(200)).length).toBeLessThanOrEqual(140);
  });
});

describe('Flehen, Sabotage und freie Vorhaben', () => {
  it('erkennt Absicht und Handlung', () => {
    expect(intentOf('Du machst mir Angst. Hör auf damit!')).toBe('plea');
    expect(intentOf('Lass mich in Ruhe')).toBe('plea');
    expect(deedOf('Ich versuche heimlich, seine Roboter abzuschalten.')).toBe('sabotage');
    expect(deedOf('Ich schalte die Maschinen aus')).toBe('sabotage');
  });
  it('Sabotage und Vorhaben bleiben nie ohne sichtbares Ergebnis', () => {
    for (let seed = 1; seed < 25; seed++) {
      const w = createWorld(parseWorldText('Max ist 30 und hat tausende Roboter, die ihm gehorchen. Nina ist 29, sehr klug, seine Schwester.', seed), seed);
      const nina = Object.values(w.people).find((p) => p.firstName === 'Nina')!;
      takeControl(w, nina.id);
      for (const text of ['Ich versuche heimlich, seine Roboter abzuschalten.', 'Ich versuche, das Schloss zu knacken.'])
        expect(play(w, { text, to: null }).some((l) => l.kind === 'info')).toBe(true);
    }
  });
});
