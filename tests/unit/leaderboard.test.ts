import { describe, expect, it } from 'vitest';
import {
  buildLeaderboardResult,
  type RawLeaderboardCandidate,
} from '../../src/server/leaderboard.ts';
import { MOCK_TOTAL_CHALLENGES, QUALIFIERS_PER_BATCH, TOTAL_CHALLENGES } from '../../src/shared/types.ts';

function makeCandidate(overrides: Partial<RawLeaderboardCandidate> = {}): RawLeaderboardCandidate {
  const id = overrides.studentId ?? 1;
  return {
    studentId: id,
    operatorId: `MVAC-00${id}`,
    fullName: `Operator ${id}`,
    className: 'IX',
    section: 'A',
    batchId: 1,
    batchCode: 'B01',
    batchName: 'Morning Batch',
    batchStatus: 'RUNNING',
    currentChapter: 2,
    currentSector: 'SECTOR_2_COMMS',
    correctChallenges: 10,
    incorrectChallenges: 2,
    completedChallenges: 12,
    totalChallenges: TOTAL_CHALLENGES,
    incorrectSubmissions: 3,
    minigameBonusPoints: 0,
    elapsedMs: 600_000,
    isTimerRunning: true,
    timerStatus: 'LIVE',
    online: true,
    startedPlayingAt: '2026-12-16T09:00:00.000Z',
    completedGameAt: null,
    proctorLocked: false,
    hasActivity: true,
    ...overrides,
  };
}

describe('Admin Live Leaderboard ranking engine', () => {
  it('ranks by correctChallenges DESC, completedChallenges DESC, elapsedMs ASC, incorrectSubmissions ASC', () => {
    const candidates: RawLeaderboardCandidate[] = [
      makeCandidate({
        studentId: 1,
        operatorId: 'MVAC-001',
        correctChallenges: 50,
        completedChallenges: 52,
        elapsedMs: 1_200_000,
        incorrectSubmissions: 4,
      }),
      makeCandidate({
        studentId: 2,
        operatorId: 'MVAC-002',
        correctChallenges: 50,
        completedChallenges: 52,
        elapsedMs: 950_000, // faster than student 1
        incorrectSubmissions: 6,
      }),
      makeCandidate({
        studentId: 3,
        operatorId: 'MVAC-003',
        correctChallenges: 65,
        completedChallenges: 70,
        elapsedMs: 1_800_000,
        incorrectSubmissions: 8,
      }),
      makeCandidate({
        studentId: 4,
        operatorId: 'MVAC-004',
        correctChallenges: 50,
        completedChallenges: 55, // more resolved than student 1/2
        elapsedMs: 1_500_000,
        incorrectSubmissions: 5,
      }),
      makeCandidate({
        studentId: 5,
        operatorId: 'MVAC-005',
        correctChallenges: 50,
        completedChallenges: 52,
        elapsedMs: 950_000,
        incorrectSubmissions: 2, // tied time with student 2, fewer wrong attempts
      }),
    ];

    const { entries, summary } = buildLeaderboardResult({
      candidates,
      edition: 'REAL',
      includeIdle: false,
    });

    expect(entries.map((e) => e.operatorId)).toEqual([
      'MVAC-003',
      'MVAC-004',
      'MVAC-005',
      'MVAC-002',
      'MVAC-001',
    ]);
    expect(entries.map((e) => e.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(summary.topScore).toBe(65);
    expect(summary.rankedCount).toBe(5);
    expect(summary.activeNow).toBe(5);
  });

  it('excludes idle roster students by default and includes them when includeIdle is true', () => {
    const candidates: RawLeaderboardCandidate[] = [
      makeCandidate({ studentId: 1, operatorId: 'MVAC-001', correctChallenges: 20, hasActivity: true }),
      makeCandidate({
        studentId: 2,
        operatorId: 'MVAC-002',
        correctChallenges: 0,
        completedChallenges: 0,
        elapsedMs: 0,
        timerStatus: 'IDLE',
        online: false,
        startedPlayingAt: null,
        hasActivity: false,
      }),
    ];

    const activeOnly = buildLeaderboardResult({
      candidates,
      edition: 'REAL',
      includeIdle: false,
    });
    expect(activeOnly.entries).toHaveLength(1);
    expect(activeOnly.summary.totalRoster).toBe(2);
    expect(activeOnly.summary.rankedCount).toBe(1);

    const withIdle = buildLeaderboardResult({
      candidates,
      edition: 'REAL',
      includeIdle: true,
    });
    expect(withIdle.entries).toHaveLength(2);
    expect(withIdle.entries[1].batchRank).toBeNull();
    expect(withIdle.entries[1].inQualifierZone).toBe(false);
  });

  it('computes batchRank across full edition dataset and marks top 10 per batch in Official mode only', () => {
    const candidates: RawLeaderboardCandidate[] = [];
    // Batch 1: 12 students
    for (let i = 1; i <= 12; i++) {
      candidates.push(
        makeCandidate({
          studentId: i,
          operatorId: `MVAC-B1-${String(i).padStart(2, '0')}`,
          batchId: 1,
          batchCode: 'B01',
          className: i % 2 === 0 ? 'X' : 'IX',
          correctChallenges: 100 - i,
          completedChallenges: 100 - i,
          elapsedMs: 100_000 + i * 1000,
          timerStatus: i <= 3 ? 'FINAL' : 'LIVE',
          completedGameAt: i <= 3 ? '2026-12-16T10:00:00.000Z' : null,
        })
      );
    }
    // Batch 2: 2 high-scoring students
    candidates.push(
      makeCandidate({
        studentId: 99,
        operatorId: 'MVAC-B2-01',
        batchId: 2,
        batchCode: 'B02',
        className: 'XI',
        correctChallenges: 98,
        completedChallenges: 98,
        elapsedMs: 90_000,
        timerStatus: 'FINAL',
      })
    );

    const filteredClassX = buildLeaderboardResult({
      candidates,
      edition: 'REAL',
      filterBatchId: 1,
      filterClassName: 'X',
    });

    // Even when filtered to Class X, batchRank preserves true batch #2, #4, ..., #12 position
    expect(filteredClassX.entries[0].operatorId).toBe('MVAC-B1-02');
    expect(filteredClassX.entries[0].batchRank).toBe(2);
    expect(filteredClassX.entries[0].inQualifierZone).toBe(true);

    const twelfth = filteredClassX.entries.find((e) => e.operatorId === 'MVAC-B1-12');
    expect(twelfth?.batchRank).toBe(12);
    expect(twelfth?.batchRank).toBeGreaterThan(QUALIFIERS_PER_BATCH);
    expect(twelfth?.inQualifierZone).toBe(false);

    // Mock edition never marks Official Qualifier Zone
    const mockResult = buildLeaderboardResult({
      candidates: candidates.slice(0, 3).map((c) => ({ ...c, totalChallenges: MOCK_TOTAL_CHALLENGES })),
      edition: 'MOCK',
    });
    expect(mockResult.entries.every((e) => !e.inQualifierZone)).toBe(true);
  });

  it('never leaks accessCode or secrets and calculates fastestFinishMs & accuracyPct cleanly', () => {
    const candidates: RawLeaderboardCandidate[] = [
      makeCandidate({
        studentId: 10,
        correctChallenges: 18,
        completedChallenges: 20,
        totalChallenges: MOCK_TOTAL_CHALLENGES,
        elapsedMs: 420_000,
        timerStatus: 'FINAL',
      }),
      makeCandidate({
        studentId: 11,
        correctChallenges: 19,
        completedChallenges: 20,
        totalChallenges: MOCK_TOTAL_CHALLENGES,
        elapsedMs: 300_000,
        timerStatus: 'LIVE',
      }),
    ];

    const { entries, summary } = buildLeaderboardResult({
      candidates,
      edition: 'MOCK',
    });

    expect(entries[0].accuracyPct).toBe(95);
    expect(entries[1].accuracyPct).toBe(90);
    // Only FINAL runs count toward fastestFinishMs
    expect(summary.fastestFinishMs).toBe(420_000);
    expect(summary.completedCount).toBe(1);
    expect(summary.avgScore).toBe(18.5);
    expect(Object.prototype.hasOwnProperty.call(entries[0], 'accessCode')).toBe(false);
  });
});
