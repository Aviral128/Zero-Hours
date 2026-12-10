import { CUTSCENE_SEQUENCE, MOCK_CUTSCENE_SEQUENCE } from '../shared/cutscenes.ts';
import { MOCK_TOTAL_CHALLENGES, TOTAL_CHALLENGES, type StudentProgressSnapshot } from '../shared/types.ts';

export interface CutsceneEligibilityResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Verifies server-side progression prerequisites before starting or completing a cutscene.
 * Prevents clients from prematurely posting finale or later-chapter cutscene IDs (e.g. CS06/MCS02).
 */
export function checkRealCutsceneEligibility(
  cutsceneId: string,
  progress: Pick<StudentProgressSnapshot, 'currentChapter' | 'completedChapters' | 'completedObstacles' | 'completedChallenges'>
): CutsceneEligibilityResult {
  if (!(CUTSCENE_SEQUENCE as readonly string[]).includes(cutsceneId)) {
    return { allowed: false, reason: 'Unknown competition cutscene identifier.' };
  }

  switch (cutsceneId) {
    case 'CS01':
      return { allowed: true };
    case 'CS01B':
      return progress.completedObstacles.includes(2)
        ? { allowed: true }
        : { allowed: false, reason: 'Complete Sector 1 Obstacle 2 before playing this briefing.' };
    case 'CS02':
      return progress.currentChapter >= 2 || progress.completedChapters.includes(1)
        ? { allowed: true }
        : { allowed: false, reason: 'Sector 2 is not unlocked yet.' };
    case 'CS02B':
      return progress.completedObstacles.includes(6)
        ? { allowed: true }
        : { allowed: false, reason: 'Complete Sector 2 Obstacle 6 before playing this briefing.' };
    case 'CS03':
      return progress.currentChapter >= 3 || progress.completedChapters.includes(2)
        ? { allowed: true }
        : { allowed: false, reason: 'Sector 3 is not unlocked yet.' };
    case 'CS03B':
      return progress.completedObstacles.includes(10)
        ? { allowed: true }
        : { allowed: false, reason: 'Complete Sector 3 Obstacle 10 before playing this briefing.' };
    case 'CS04':
      return progress.currentChapter >= 4 || progress.completedChapters.includes(3)
        ? { allowed: true }
        : { allowed: false, reason: 'Sector 4 is not unlocked yet.' };
    case 'CS04B':
      return progress.completedObstacles.includes(14)
        ? { allowed: true }
        : { allowed: false, reason: 'Complete Sector 4 Obstacle 14 before playing this briefing.' };
    case 'CS05':
      return progress.currentChapter >= 5 || progress.completedChapters.includes(4)
        ? { allowed: true }
        : { allowed: false, reason: 'Sector 5 is not unlocked yet.' };
    case 'CS06':
      return progress.completedChallenges.length >= TOTAL_CHALLENGES
        ? { allowed: true }
        : { allowed: false, reason: `All ${TOTAL_CHALLENGES} stations must be resolved before the finale.` };
    default:
      return { allowed: false, reason: 'Unknown competition cutscene identifier.' };
  }
}

export function checkMockCutsceneEligibility(
  cutsceneId: string,
  progress: Pick<StudentProgressSnapshot, 'completedObstacles' | 'completedChallenges'>
): CutsceneEligibilityResult {
  if (!(MOCK_CUTSCENE_SEQUENCE as readonly string[]).includes(cutsceneId)) {
    return { allowed: false, reason: 'Unknown mock cutscene identifier.' };
  }

  switch (cutsceneId) {
    case 'MCS01':
      return { allowed: true };
    case 'MCS01B':
      return progress.completedObstacles.includes(2)
        ? { allowed: true }
        : { allowed: false, reason: 'Complete Mock Chamber 2 before playing this briefing.' };
    case 'MCS02A':
      return progress.completedObstacles.includes(3)
        ? { allowed: true }
        : { allowed: false, reason: 'Complete Mock Chamber 3 before playing this briefing.' };
    case 'MCS02':
      return progress.completedChallenges.length >= MOCK_TOTAL_CHALLENGES
        ? { allowed: true }
        : { allowed: false, reason: `All ${MOCK_TOTAL_CHALLENGES} mock stations must be resolved before the finale.` };
    default:
      return { allowed: false, reason: 'Unknown mock cutscene identifier.' };
  }
}
