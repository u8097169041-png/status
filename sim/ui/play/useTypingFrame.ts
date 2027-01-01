/** Hält das Spielfenster am Handy über der Bildschirmtastatur, damit die letzten Zeilen sichtbar bleiben. */
import { useEffect, useState, type CSSProperties } from 'react';

const KEYBOARD_SHRINK = 0.8; // wird das Fenster kleiner als so, ist die Tastatur offen
const COVERED_VIEW = 0.52; // Anteil, der sicher frei bleibt, wenn die Tastatur nur darüberliegt

export function useTypingFrame(typing: boolean): CSSProperties | undefined {
  const [frame, setFrame] = useState<{ top: number; height: number }>();
  useEffect(() => {
    const vv = window.visualViewport;
    if (!typing || !window.matchMedia?.('(pointer: coarse)').matches) return;
    const full = Math.max(window.innerHeight, document.documentElement.clientHeight);
    const measure = () => {
      const seen = vv?.height ?? window.innerHeight;
      // In eingebetteten Seiten meldet das Handy die Tastatur oft nicht: dann vorsorglich oben zusammenrücken
      setFrame(seen < full * KEYBOARD_SHRINK ? { top: vv?.offsetTop ?? 0, height: seen } : { top: 0, height: Math.round(full * COVERED_VIEW) });
    };
    const later = setTimeout(measure, 250); // erst nach dem Einblenden der Tastatur
    vv?.addEventListener('resize', measure);
    vv?.addEventListener('scroll', measure);
    return () => { clearTimeout(later); vv?.removeEventListener('resize', measure); vv?.removeEventListener('scroll', measure); setFrame(undefined); };
  }, [typing]);
  return frame && { position: 'fixed', left: 0, right: 0, top: frame.top, height: frame.height, zIndex: 20 };
}
