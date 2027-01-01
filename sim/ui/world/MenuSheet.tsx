/** Welt umbenennen, verzweigen, sichern, löschen. */
import { Copy, Download, GitBranch, Home as HomeIcon, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { branch, goHome, removeWorld, rename } from '../actions';
import { ConfirmButton, Sheet } from '../bits';
import { exportWorld, isPersistent } from '../storage';
import { toast, useStore, useWorld } from '../store';

export function MenuSheet({ onClose }: { onClose: () => void }) {
  const { world: w } = useWorld();
  const ai = useStore((s) => s.ai);
  const [name, setName] = useState(w.name);
  const [json, setJson] = useState<string | null>(null);
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportWorld(w)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${w.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'welt'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setJson(exportWorld(w));
  };
  const copy = async () => {
    const t = json ?? exportWorld(w);
    setJson(t);
    try { await navigator.clipboard.writeText(t); toast('Kopiert. Füge den Text in eine Datei oder Notiz ein.'); } catch { toast('Kopieren ging nicht. Markiere den Text unten und kopiere ihn von Hand.', { tone: 'bad' }); }
  };
  return (
    <Sheet title="Diese Welt" onClose={onClose}>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); rename(name); toast('Umbenannt.'); }}>
        <label className="field grow"><span>Name</span><input type="text" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
        <button type="submit" className="btn" disabled={!name.trim() || name.trim() === w.name}>Umbenennen</button>
      </form>
      <h3>Was wäre, wenn?</h3>
      <p>Eine Kopie läuft getrennt weiter. Hier bleibt alles, wie es ist.</p>
      <button type="button" className="btn" onClick={() => void branch()}><GitBranch size={18} /> Welt verzweigen</button>
      <h3>Sichern</h3>
      <div className="row wrap">
        <button type="button" className="btn" onClick={download}><Download size={18} /> Exportieren</button>
        <button type="button" className="btn" onClick={() => void copy()}><Copy size={18} /> Inhalt kopieren</button>
      </div>
      {json && <label className="field"><span>Falls keine Datei erscheint: diesen Text kopieren und aufbewahren.</span><textarea rows={4} readOnly value={json} onFocus={(e) => e.target.select()} spellCheck={false} /></label>}
      {!isPersistent() && <p className="error">In diesem Fenster wird nichts dauerhaft gespeichert. Exportiere die Welt, wenn du sie behalten willst.</p>}
      <p className="muted">{ai ? ai.detail : 'Es wird noch nach einer KI gesucht.'}</p>
      <div className="row wrap">
        <button type="button" className="btn" onClick={() => void goHome()}><HomeIcon size={18} /> Zur Startseite</button>
        <ConfirmButton className="btn btn-quiet" question={`„${w.name}“ endgültig löschen?`} yes="Löschen" onConfirm={() => void removeWorld(w.id)}><Trash2 size={18} /> Welt löschen</ConfirmButton>
      </div>
    </Sheet>
  );
}
