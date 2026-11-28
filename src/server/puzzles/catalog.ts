/**
 * SERVER-ONLY COMPLETE 100-CHALLENGE CATALOG
 * Contains both student-facing PublicChallenge data and private ValidationRule.
 * Client API endpoints MUST strip `validationRule` via `toPublicChallenge()`.
 */

import type { PublicChallenge } from '../../shared/types.ts';
import { CHAPTER_1_CHALLENGES } from './catalogCh1.ts';
import { CHAPTER_2_CHALLENGES } from './catalogCh2.ts';
import { CHAPTER_3_CHALLENGES } from './catalogCh3.ts';
import { CHAPTER_4_CHALLENGES } from './catalogCh4.ts';
import { CHAPTER_5_CHALLENGES } from './catalogCh5.ts';
import type { ServerChallengeDef } from './catalogShared.ts';

export { PYTHON_SYNTAX_REFERENCE, type ServerChallengeDef } from './catalogShared.ts';

export const SERVER_CHALLENGES: ServerChallengeDef[] = [
  ...CHAPTER_1_CHALLENGES,
  ...CHAPTER_2_CHALLENGES,
  ...CHAPTER_3_CHALLENGES,
  ...CHAPTER_4_CHALLENGES,
  ...CHAPTER_5_CHALLENGES,
];

export const CHALLENGE_BY_ID: Record<string, ServerChallengeDef> = Object.fromEntries(
  SERVER_CHALLENGES.map((c) => [c.id, c])
);

export function toPublicChallenge(def: ServerChallengeDef): PublicChallenge {
  const { validationRule: _omitRule, evidenceReward: _omitReward, ...pub } = def;
  return pub;
}
