/**
 * SERVER-ONLY COMPLETE 100-CHALLENGE CATALOG
 * Contains both student-facing PublicChallenge data and private ValidationRule.
 * Client API endpoints MUST strip `validationRule` via `toPublicChallenge()`.
 *
 * Supports live PostgreSQL-backed admin overrides (from PDF/CSV import & Automation Engine)
 * while keeping immutable built-in defaults for instant one-click restore.
 */

import type { PublicChallenge } from '../../shared/types.ts';
import { CHAPTER_1_CHALLENGES } from './catalogCh1.ts';
import { CHAPTER_2_CHALLENGES } from './catalogCh2.ts';
import { CHAPTER_3_CHALLENGES } from './catalogCh3.ts';
import { CHAPTER_4_CHALLENGES } from './catalogCh4.ts';
import { CHAPTER_5_CHALLENGES } from './catalogCh5.ts';
import type { ServerChallengeDef } from './catalogShared.ts';

export { PYTHON_SYNTAX_REFERENCE, type ServerChallengeDef } from './catalogShared.ts';

function cloneChallenge(def: ServerChallengeDef): ServerChallengeDef {
  return structuredClone(def);
}

export const DEFAULT_SERVER_CHALLENGES: readonly ServerChallengeDef[] = [
  ...CHAPTER_1_CHALLENGES,
  ...CHAPTER_2_CHALLENGES,
  ...CHAPTER_3_CHALLENGES,
  ...CHAPTER_4_CHALLENGES,
  ...CHAPTER_5_CHALLENGES,
].map(cloneChallenge);

export const DEFAULT_CHALLENGE_BY_ID: Record<string, ServerChallengeDef> = Object.fromEntries(
  DEFAULT_SERVER_CHALLENGES.map((c) => [c.id, c])
);

// Mutable live runtime catalog (automatically synced with PostgreSQL custom overrides)
export const SERVER_CHALLENGES: ServerChallengeDef[] = DEFAULT_SERVER_CHALLENGES.map(cloneChallenge);

export const CHALLENGE_BY_ID: Record<string, ServerChallengeDef> = Object.fromEntries(
  SERVER_CHALLENGES.map((c) => [c.id, c])
);

export const CUSTOM_CHALLENGE_IDS = new Set<string>();

export function applyChallengeOverride(override: ServerChallengeDef): boolean {
  const id = override.id.trim().toUpperCase();
  const idx = SERVER_CHALLENGES.findIndex((c) => c.id === id);
  if (idx === -1) return false;
  const cloned = cloneChallenge({ ...override, id });
  SERVER_CHALLENGES[idx] = cloned;
  CHALLENGE_BY_ID[id] = cloned;
  CUSTOM_CHALLENGE_IDS.add(id);
  return true;
}

export function restoreDefaultChallengeInMemory(idRaw: string): ServerChallengeDef | null {
  const id = idRaw.trim().toUpperCase();
  const def = DEFAULT_CHALLENGE_BY_ID[id];
  if (!def) return null;
  const idx = SERVER_CHALLENGES.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const restored = cloneChallenge(def);
  SERVER_CHALLENGES[idx] = restored;
  CHALLENGE_BY_ID[id] = restored;
  CUSTOM_CHALLENGE_IDS.delete(id);
  return restored;
}

export function toPublicChallenge(def: ServerChallengeDef): PublicChallenge {
  const { validationRule: _omitRule, evidenceReward: _omitReward, ...pub } = def;
  return pub;
}
