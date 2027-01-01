/** Abläufe der Oberfläche: Welten öffnen, sichern, verzweigen und eingreifen. */
import { isMighty } from '../engine/seat';
import { applyIntervention, createWorld, parseWorldText, type Intervention, type World, type WorldDraft, type WorldSettings } from '../engine/index';
import { pause } from './runner';
import { deleteWorld, importWorld, listWorlds, loadWorld, saveWorld } from './storage';
import { emptyCreate, errorText, getState, mutateWorld, newSeed, setSaver, setState, toast, touch, writeDraft } from './store';
import { takeControl } from '../engine/play/index';

const AUTOSAVE_MS = 20_000;
let lastSave = 0;
let saving: Promise<void> | null = null;
let dirty = false;
let savedWeek = -1;
let savedId = '';

export async function refreshWorlds() {
  try { setState({ worlds: await listWorlds() }); } catch (e) { setState({ worlds: [] }); toast(errorText(e, 'Die gespeicherten Welten lassen sich gerade nicht lesen. Lade die Seite neu.'), { tone: 'bad' }); }
}
export function autosave() {
  dirty = true;
  if (!saving && Date.now() - lastSave > AUTOSAVE_MS) void flushSave();
}
export async function flushSave(force = false): Promise<void> {
  const w = getState().world;
  if (!w || (!dirty && !force && w.week === savedWeek && w.id === savedId)) return;
  if (saving) await saving;
  dirty = false;
  lastSave = Date.now();
  savedWeek = w.week;
  savedId = w.id;
  saving = (async () => {
    try {
      w.updatedAt = new Date().toISOString();
      await saveWorld(w);
      if (getState().saveError) setState({ saveError: null });
    } catch (e) {
      dirty = true;
      setState({ saveError: errorText(e, 'Diese Welt konnte nicht gespeichert werden. Sichere sie im Menü mit „Exportieren“.') });
    }
  })();
  await saving;
  saving = null;
}

setSaver(() => void flushSave(true));

/** Eine Person selbst spielen (null = freigeben). */
export function control(id: string | null) {
  mutateWorld((w) => takeControl(w, id));
  setState({ playOpen: id !== null, personId: null, sheet: null });
}
export function enterWorld(w: World) {
  setState({ screen: 'world', world: w, tab: Object.values(w.people).every((p) => !p.alive) || Object.values(w.people).some((p) => isMighty(w, p)) ? 'globe' : 'now', personId: null, eventId: null, sheet: null, playOpen: false, run: null, undo: null, saveError: null, rev: getState().rev + 1 });
  scrollTo?.(0, 0);
}
export async function openWorld(id: string) {
  try {
    const w = await loadWorld(id);
    if (!w) throw new Error('Diese Welt wurde nicht gefunden. Vielleicht wurde sie in einem anderen Fenster gelöscht.');
    enterWorld(w);
  } catch (e) { toast(errorText(e, 'Diese Welt lässt sich nicht öffnen.'), { tone: 'bad' }); void refreshWorlds(); }
}
export function beginWorld(draft: WorldDraft, seed: number, settings: Partial<WorldSettings>): boolean {
  try {
    const w = createWorld(draft, seed, settings);
    enterWorld(w);
    void flushSave(true);
    return true;
  } catch (e) { console.error(e); toast(`Diese Welt ließ sich nicht starten: ${errorText(e, 'Prüfe die Angaben zu den Personen.')}`, { tone: 'bad' }); return false; }
}
export function beginFromText(name: string, text: string) {
  const seed = newSeed();
  try { beginWorld({ ...parseWorldText(text, seed), name }, seed, {}); } catch (e) { console.error(e); toast('Das Szenario ließ sich nicht starten. Lade die Seite neu.', { tone: 'bad' }); }
}
/** Welt ohne Einzelpersonen: Länder, Regierungen und Bevölkerungsgruppen ab Januar 2027. */
export function beginToday() {
  if (beginWorld({ name: 'Welt heute', description: '', people: [], relations: [], orgs: [], source: 'rules' }, newSeed(), { newcomers: false })) setState({ tab: 'globe' });
}
export async function goHome() {
  pause();
  writeDraft();
  await flushSave();
  setState({ screen: 'home', world: null, sheet: null, personId: null, undo: null });
  await refreshWorlds();
}
export const resetCreate = () => { setState({ create: emptyCreate() }); writeDraft(); };

/** Alle Eingriffe laufen hier durch: anhalten, Schnappschuss, anwenden, melden. */
export function intervene(list: Intervention[], label?: string): boolean {
  const w = getState().world;
  if (!w || list.length === 0) return false;
  pause();
  const before = structuredClone(w);
  try {
    const msgs = list.map((iv) => applyIntervention(w, iv)).filter(Boolean);
    const text = label ?? (msgs.length > 2 ? `${msgs.slice(0, 2).join(' ')} Und ${msgs.length - 2} weitere Änderungen.` : msgs.join(' ')) ?? '';
    touch({ undo: { world: before, label: text || 'Letzter Eingriff' } });
    toast(text || 'Übernommen.', { undo: true });
    void flushSave(true);
    return true;
  } catch (e) {
    console.error(e);
    touch({ world: before });
    toast(`Der Eingriff hat nicht geklappt: ${errorText(e, 'Versuche es mit anderen Worten.')}`, { tone: 'bad' });
    return false;
  }
}
export function undo() {
  const u = getState().undo;
  if (!u) return;
  pause();
  const keep = getState().personId;
  touch({ world: u.world, undo: null, sheet: null, personId: keep && u.world.people[keep] ? keep : null, eventId: null });
  toast('Rückgängig gemacht. Die Welt steht wieder dort, wo sie vor dem Eingriff war.');
  void flushSave(true);
}
export async function branch() {
  const w = getState().world;
  if (!w) return;
  pause();
  await flushSave(true);
  const copy = structuredClone(w);
  copy.id = `w${newSeed().toString(36)}${Date.now().toString(36)}`;
  copy.name = `${w.name.replace(/ \(Variante( \d+)?\)$/, '')} (Variante)`;
  copy.rng = newSeed(); // ab hier darf es anders kommen
  enterWorld(copy);
  await flushSave(true);
  toast('Das ist jetzt eine Kopie. Die ursprüngliche Welt bleibt unverändert auf der Startseite.');
}
export function rename(name: string) {
  const w = getState().world;
  if (!w || !name.trim()) return;
  w.name = name.trim().slice(0, 80);
  touch();
  void flushSave(true);
}
export async function removeWorld(id: string) {
  pause();
  try {
    await deleteWorld(id);
    if (getState().world?.id === id) setState({ screen: 'home', world: null, sheet: null, personId: null, undo: null });
    toast('Welt gelöscht.');
  } catch (e) { toast(errorText(e, 'Die Welt ließ sich nicht löschen. Versuche es noch einmal.'), { tone: 'bad' }); }
  await refreshWorlds();
}
export async function importText(json: string): Promise<string | null> {
  try {
    const w = importWorld(json);
    enterWorld(w);
    await flushSave(true);
    return null;
  } catch (e) { return errorText(e, 'Diese Datei ist keine Parallelleben-Welt.'); }
}
