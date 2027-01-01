/** Dauerhafte Speicherung im Browser (IndexedDB, Rückfall: Arbeitsspeicher). */
import type { World } from '../engine/types';
export interface WorldMeta { id: string; name: string; description: string; updatedAt: string; week: number; startYear: number; people: { name: string; gender: 'female' | 'male' | 'diverse'; seed: number; age: number }[] }
export async function listWorlds(): Promise<WorldMeta[]> { return []; }
export async function loadWorld(_id: string): Promise<World | null> { return null; }
export async function saveWorld(_w: World): Promise<void> {}
export async function deleteWorld(_id: string): Promise<void> {}
/** JSON-Export/Import; importWorld prüft Struktur und Version und wirft eine deutsche Meldung. */
export function exportWorld(w: World): string { return JSON.stringify(w); }
export function importWorld(_json: string): World { throw new Error('TODO'); }
export const isPersistent = (): boolean => false;
