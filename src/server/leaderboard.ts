import {
  QUALIFIERS_PER_BATCH,
  type LeaderboardEdition,
  type LeaderboardEntry,
  type LeaderboardSummary,
  type LeaderboardTimerStatus,
} from '../shared/types.ts';

export interface RawLeaderboardCandidate {
  studentId: number;
  operatorId: string;
  fullName: string;
  className: string;
  section: string;
  batchId: number | null;
  batchCode: string;
  batchName: string;
  batchStatus: string;
  currentChapter: number;
  currentSector: string;
  correctChallenges: number;
  incorrectChallenges: number;
  completedChallenges: number;
  totalChallenges: number;
  incorrectSubmissions: number;
  minigameBonusPoints: number;
  elapsedMs: number;
  isTimerRunning: boolean;
  timerStatus: LeaderboardTimerStatus;
  online: boolean;
  startedPlayingAt: string | null;
  completedGameAt: string | null;
  proctorLocked: boolean;
  hasActivity: boolean;
}

export function compareLeaderboardCandidates(
  a: RawLeaderboardCandidate,
  b: RawLeaderboardCandidate
): number {
  if (b.correctChallenges !== a.correctChallenges) {
    return b.correctChallenges - a.correctChallenges;
  }
  if (b.completedChallenges !== a.completedChallenges) {
    return b.completedChallenges - a.completedChallenges;
  }
  if (a.hasActivity !== b.hasActivity) {
    return a.hasActivity ? -1 : 1;
  }
  if (a.elapsedMs !== b.elapsedMs) {
    return a.elapsedMs - b.elapsedMs;
  }
  if (a.incorrectSubmissions !== b.incorrectSubmissions) {
    return a.incorrectSubmissions - b.incorrectSubmissions;
  }
  if (b.minigameBonusPoints !== a.minigameBonusPoints) {
    return b.minigameBonusPoints - a.minigameBonusPoints;
  }
  return a.operatorId.localeCompare(b.operatorId);
}

/**
 * Ranks all candidates cleanly (computing per-batch ranks across the full edition dataset
 * before applying display filters so batchRank & qualifier cutoff remain accurate under any filter).
 */
export function buildLeaderboardResult(params: {
  candidates: RawLeaderboardCandidate[];
  edition: LeaderboardEdition;
  filterBatchId?: number | null;
  filterClassName?: string | null;
  includeIdle?: boolean;
}): { entries: LeaderboardEntry[]; summary: LeaderboardSummary } {
  const {
    candidates,
    edition,
    filterBatchId = null,
    filterClassName = null,
    includeIdle = false,
  } = params;

  const sortedAll = [...candidates].sort(compareLeaderboardCandidates);

  // Assign true per-batch ranks over active/started candidates across the edition
  const batchRankCounters = new Map<number, number>();
  const batchRankByStudent = new Map<number, number | null>();

  for (const row of sortedAll) {
    if (row.batchId !== null && row.hasActivity) {
      const nextRank = (batchRankCounters.get(row.batchId) ?? 0) + 1;
      batchRankCounters.set(row.batchId, nextRank);
      batchRankByStudent.set(row.studentId, nextRank);
    } else {
      batchRankByStudent.set(row.studentId, null);
    }
  }

  const scopedRoster = sortedAll.filter((row) => {
    if (filterBatchId && row.batchId !== filterBatchId) return false;
    if (filterClassName && row.className !== filterClassName) return false;
    return true;
  });

  const visibleCandidates = scopedRoster.filter((row) => (includeIdle ? true : row.hasActivity));

  const entries: LeaderboardEntry[] = visibleCandidates.map((row, idx) => {
    const batchRank = batchRankByStudent.get(row.studentId) ?? null;
    const accuracyPct =
      row.completedChallenges > 0
        ? Math.min(100, Math.max(0, Math.round((row.correctChallenges / row.completedChallenges) * 100)))
        : 0;
    const inQualifierZone =
      edition === 'REAL' &&
      row.hasActivity &&
      batchRank !== null &&
      batchRank <= QUALIFIERS_PER_BATCH;

    return {
      ...row,
      rank: idx + 1,
      batchRank,
      inQualifierZone,
      accuracyPct,
    };
  });

  const activeParticipants = scopedRoster.filter((r) => r.hasActivity);
  const completedRuns = scopedRoster.filter((r) => r.timerStatus === 'FINAL');
  const fastestFinishMs =
    completedRuns.length > 0
      ? Math.min(...completedRuns.map((r) => Math.max(0, r.elapsedMs)))
      : null;
  const topScore =
    activeParticipants.length > 0
      ? Math.max(...activeParticipants.map((r) => r.correctChallenges))
      : 0;
  const avgScore =
    activeParticipants.length > 0
      ? Number(
          (
            activeParticipants.reduce((acc, r) => acc + r.correctChallenges, 0) /
            activeParticipants.length
          ).toFixed(1)
        )
      : null;

  return {
    entries,
    summary: {
      totalRoster: scopedRoster.length,
      rankedCount: entries.length,
      activeNow: scopedRoster.filter((r) => r.online).length,
      completedCount: completedRuns.length,
      topScore,
      fastestFinishMs,
      avgScore,
    },
  };
}
