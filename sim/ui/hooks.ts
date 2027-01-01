import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

export function useMedia(q: string): boolean {
  return useSyncExternalStore((f) => {
    const m = typeof matchMedia === 'function' ? matchMedia(q) : null;
    m?.addEventListener('change', f);
    return () => m?.removeEventListener('change', f);
  }, () => (typeof matchMedia === 'function' ? matchMedia(q).matches : false), () => false);
}
export const useDesktop = () => useMedia('(min-width: 960px)');
/** Innenhöhe eines Elements, für Bilder, die den Platz füllen. */
export function useHeight(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [h, setH] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { if (el.clientHeight > 0) setH(el.clientHeight); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return h;
}
