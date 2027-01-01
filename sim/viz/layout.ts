/** Kraftlayout des Beziehungsnetzes. Zustand liegt je Welt im Modul, damit Positionen Ticks und Remounts überstehen. */
import { hash } from '../engine/core';
import type { Id } from '../engine/types';

export interface Body { id: Id; x: number; y: number; vx: number; vy: number; r: number; targetR: number; pinned: boolean }
export interface Link { a: Id; b: Id; /** 0..1 Bindungsstärke */ weight: number; /** -1..1: Feinde halten Abstand */ warmth: number }
export interface View { x: number; y: number; k: number; /** vom Nutzer verschoben: nicht mehr automatisch einpassen */ user: boolean }
export interface LayoutState { bodies: Map<Id, Body>; alpha: number; view: View | null; links: Map<string, number>; space: number }

const KEEP_WORLDS = 6;
export const ALPHA_MIN = 0.006;
const ALPHA_DECAY = 0.022;
const FRICTION = 0.58;
const GRAVITY = 0.075;
const LABEL_PAD = 24; // Platz für den Namen unter dem Knoten
const REHEAT_NEW = 0.55;
const REHEAT_CHANGE = 0.16;
const CHANGE = 0.14; // so stark muss sich eine Bindung ändern, damit sich das Netz neu ordnet

const cache = new Map<string, LayoutState>();
export function layoutFor(worldId: string): LayoutState {
  let s = cache.get(worldId);
  if (!s) s = { bodies: new Map(), alpha: 1, view: null, links: new Map(), space: 120 };
  cache.delete(worldId);
  cache.set(worldId, s);
  if (cache.size > KEEP_WORLDS) cache.delete(cache.keys().next().value!);
  return s;
}

/** Übernimmt Personen und Bindungen; erwärmt das Layout nur bei echten Änderungen. */
export function syncLayout(s: LayoutState, nodes: { id: Id; r: number; near: Id[] }[], links: Link[], space: number) {
  const ids = new Set(nodes.map((n) => n.id));
  const fresh = s.bodies.size === 0;
  for (const id of [...s.bodies.keys()]) if (!ids.has(id)) { s.bodies.delete(id); s.alpha = Math.max(s.alpha, REHEAT_CHANGE); }
  nodes.forEach((n, i) => {
    const old = s.bodies.get(n.id);
    if (old) { old.targetR = n.r; return; }
    const anchor = n.near.map((id) => s.bodies.get(id)).find(Boolean);
    const angle = anchor ? (hash(n.id) % 628) / 100 : i * 2.39996;
    const dist = anchor ? space * 0.6 : space * 0.55 * Math.sqrt(i + 0.5);
    s.bodies.set(n.id, {
      id: n.id, x: (anchor?.x ?? 0) + Math.cos(angle) * dist, y: (anchor?.y ?? 0) + Math.sin(angle) * dist, vx: 0, vy: 0,
      r: fresh ? n.r : n.r * 0.2, targetR: n.r, pinned: false,
    });
    s.alpha = Math.max(s.alpha, fresh ? 1 : REHEAT_NEW);
  });
  const next = new Map<string, number>();
  for (const l of links) {
    const k = `${l.a}|${l.b}`;
    const v = l.weight + l.warmth * 0.5;
    const before = s.links.get(k);
    // Vergleichswert erst nach einer Neuordnung nachziehen, sonst summieren sich kleine Schritte unbemerkt
    if (before === undefined || Math.abs(before - v) > CHANGE) { if (!fresh) s.alpha = Math.max(s.alpha, REHEAT_CHANGE); next.set(k, v); } else next.set(k, before);
  }
  s.links = next;
  if (Math.abs(space - s.space) > s.space * 0.08) s.alpha = Math.max(s.alpha, REHEAT_NEW);
  s.space = space;
}

/** Ein Rechenschritt. `aspect` = Breite/Höhe der Bühne: das Netz füllt die vorhandene Form. */
export function stepLayout(s: LayoutState, links: Link[], aspect: number, held: Id | null) {
  const list = [...s.bodies.values()];
  const a = s.alpha;
  const charge = s.space * s.space * 0.55;
  const degree = new Map<Id, number>();
  for (const l of links) { degree.set(l.a, (degree.get(l.a) ?? 0) + 1); degree.set(l.b, (degree.get(l.b) ?? 0) + 1); }
  for (const l of links) {
    const p = s.bodies.get(l.a);
    const q = s.bodies.get(l.b);
    if (!p || !q) continue;
    const dx = q.x - p.x || 0.01;
    const dy = q.y - p.y || 0.01;
    const d = Math.hypot(dx, dy);
    const rest = s.space * (1.15 - l.weight * 0.3 - l.warmth * 0.35) + p.r + q.r - s.space * 0.25;
    const f = ((d - rest) / d) * a * (0.15 + l.weight * 0.75) / Math.sqrt(Math.min(degree.get(l.a)!, degree.get(l.b)!));
    p.vx += dx * f * 0.5; p.vy += dy * f * 0.5; q.vx -= dx * f * 0.5; q.vy -= dy * f * 0.5;
  }
  const gx = GRAVITY * a / Math.sqrt(aspect);
  const gy = GRAVITY * a * Math.sqrt(aspect);
  for (let i = 0; i < list.length; i++) {
    const p = list[i]!;
    p.vx -= p.x * gx * 2; p.vy -= p.y * gy * 2;
    for (let j = i + 1; j < list.length; j++) {
      const q = list[j]!;
      const dx = q.x - p.x || 0.01;
      const dy = q.y - p.y || 0.01;
      const d2 = Math.max(400, dx * dx + dy * dy);
      const f = (charge * a) / d2 / Math.sqrt(d2) * 6;
      p.vx -= dx * f; p.vy -= dy * f; q.vx += dx * f; q.vy += dy * f;
    }
  }
  for (const p of list) {
    if (p.pinned || p.id === held) { p.vx = 0; p.vy = 0; continue; }
    p.vx *= FRICTION; p.vy *= FRICTION;
    p.x += p.vx; p.y += p.vy;
  }
  // Überlappungen direkt auflösen
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const p = list[i]!;
    const q = list[j]!;
    const dx = q.x - p.x || 0.01;
    const dy = q.y - p.y || 0.01;
    const d = Math.hypot(dx, dy);
    const min = (p.targetR + q.targetR) * 1.25 + LABEL_PAD;
    if (d >= min) continue;
    const m = ((min - d) / d) * 0.4;
    const fixP = p.pinned || p.id === held;
    const fixQ = q.pinned || q.id === held;
    if (!fixP) { p.x -= dx * m * (fixQ ? 1 : 0.5); p.y -= dy * m * (fixQ ? 1 : 0.5); }
    if (!fixQ) { q.x += dx * m * (fixP ? 1 : 0.5); q.y += dy * m * (fixP ? 1 : 0.5); }
  }
  s.alpha = held ? Math.max(0.12, a * (1 - ALPHA_DECAY)) : a * (1 - ALPHA_DECAY);
}

/** Ausschnitt, der alle Knoten samt Namen zeigt. */
export function fitView(s: LayoutState, width: number, height: number): View {
  let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
  for (const b of s.bodies.values()) { x0 = Math.min(x0, b.x - b.targetR); x1 = Math.max(x1, b.x + b.targetR); y0 = Math.min(y0, b.y - b.targetR); y1 = Math.max(y1, b.y + b.targetR); }
  if (!Number.isFinite(x0)) return { x: width / 2, y: height / 2, k: 1, user: false };
  const top = 30;
  const bottom = 40;
  const side = 26;
  const k = Math.max(0.3, Math.min(1.25, (width - side * 2) / Math.max(1, x1 - x0), (height - top - bottom) / Math.max(1, y1 - y0)));
  return { k, x: width / 2 - ((x0 + x1) / 2) * k, y: (height + top - bottom) / 2 - ((y0 + y1) / 2) * k, user: false };
}
