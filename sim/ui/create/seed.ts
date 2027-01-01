import { hash } from '../../engine/core';
import type { PersonDraft } from '../../engine/types';
/** Porträt-Startwert: dieselbe Formel wie in engine/setup.ts, damit das Gesicht aus dem Entwurf in der Welt erhalten bleibt. */
export const draftSeed = (p: PersonDraft) => hash(`${p.key}:${p.bio.slice(0, 40)}`);
