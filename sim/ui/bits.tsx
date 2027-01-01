/** Kleine Bausteine: Blatt (Dialog), Regler, Auswahl, Hinweis. */
import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { levelWord } from './labels';

/** Modales Blatt: am Handy von unten, am Desktop mittig. Nutzt <dialog> (Fokusfalle, Esc). */
export function Sheet({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    return () => { if (typeof d.close === 'function' && d.open) d.close(); };
  }, []);
  return (
    <dialog ref={ref} className={`sheet${wide ? ' sheet-wide' : ''}`} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet-box">
        <header className="sheet-head">
          <h2 id={titleId} tabIndex={-1}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Schließen"><X size={22} /></button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

/** Regler und Zahl, gekoppelt. `note` zeigt den Beleg aus dem Text. */
export function Slider({ label, value, onChange, min = 0, max = 100, note, word, hint }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; note?: string; word?: string | null; hint?: string;
}) {
  const id = useId();
  const v = Math.round(value);
  const shown = word === undefined ? levelWord(v) : word;
  return (
    <div className="slider">
      <label htmlFor={id}>{label}{shown && <span className="muted"> {shown}</span>}</label>
      <NumberInput label={`${label} als Zahl`} value={v} min={min} max={max} onChange={onChange} />
      <input id={id} type="range" min={min} max={max} value={v} onChange={(e) => onChange(Number(e.target.value))}
        style={{ ['--fill' as string]: `${((v - min) / (max - min)) * 100}%` }} />
      {note && <p className="slider-note">{note}</p>}
      {hint && <p className="slider-note muted">{hint}</p>}
    </div>
  );
}
/** Zahl mit freiem Tippen; übernimmt gültige Werte sofort, begrenzt beim Verlassen. */
export function NumberInput({ label, value, min, max, onChange, className = '' }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; className?: string }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input className={`num ${className}`} type="text" inputMode={min < 0 ? 'text' : 'numeric'} aria-label={label} value={text ?? String(value)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const t = e.target.value.replace('−', '-').replace(/[^\d-]/g, '');
        setText(t);
        const n = Number(t);
        if (t !== '' && t !== '-' && Number.isFinite(n) && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => {
        const n = Number(text);
        if (text !== null && text !== '' && Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
        setText(null);
      }} />
  );
}
export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`field ${className}`}><span>{label}</span>{children}</label>;
}
export function Select<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
/** Umschalter für wenige, gleichrangige Ansichten. */
export function Segments<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map((o) => <button type="button" key={String(o.value)} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}
/** Zweistufige Löschtaste statt eines Systemdialogs. */
export function ConfirmButton({ children, question, yes, onConfirm, className = 'btn' }: { children: ReactNode; question: string; yes: string; onConfirm: () => void; className?: string }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button type="button" className={className} onClick={() => setAsk(true)}>{children}</button>;
  return (
    <div className="confirm" role="alertdialog" aria-label={question}>
      <p>{question}</p>
      <div className="row">
        <button type="button" className="btn btn-danger" autoFocus onClick={() => { setAsk(false); onConfirm(); }}>{yes}</button>
        <button type="button" className="btn" onClick={() => setAsk(false)}>Behalten</button>
      </div>
    </div>
  );
}
/** Waagerechte Messleiste für einen Wert. */
export function Meter({ label, value, tone, text }: { label: string; value: number; tone?: 'good' | 'bad' | 'plain'; text?: string }) {
  const v = Math.round(Math.max(0, Math.min(100, value)));
  return (
    <div className="meter" role="meter" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label} aria-valuetext={`${v} von 100, ${text ?? levelWord(v)}`}>
      <span>{label}</span><span className="meter-val">{text ?? v}</span>
      <i><b className={tone ?? 'plain'} style={{ width: `${v}%` }} /></i>
    </div>
  );
}
/** Läuft eine KI-Anfrage? Zeigt Sekunden und Abbruch. */
export function AiBusy({ text, onCancel }: { text: string; onCancel: () => void }) {
  const [s, setS] = useState(0);
  useEffect(() => { const t = setInterval(() => setS((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  return (
    <div className="busy" role="status">
      <span className="busy-bar" aria-hidden="true"><i /></span>
      <span>{text} <span className="muted">{s} s</span></span>
      <button type="button" className="btn btn-small" onClick={onCancel}>Abbrechen</button>
    </div>
  );
}
