import { describe, expect, it } from 'vitest';
import { computePersonalTimerTelemetry } from '../../src/components/student/SystemBatteryIndicator.tsx';
import { batteryPctToMs } from '../../src/shared/gateMinigames.ts';
import type { StudentSessionBootstrap } from '../../src/shared/types.ts';

function makeBootstrap(overrides?: {
  startedPlayingAt?: string | null;
  completedGameAt?: string | null;
  batchStartedAt?: string | null;
  deadlineAt?: string | null;
  durationMinutes?: number;
  batteryBonusMs?: number;
  sessionExpiresAt?: string | null;
  sessionStatus?: StudentSessionBootstrap['sessionStatus'];
  batchStatus?: StudentSessionBootstrap['batch']['status'];
}): StudentSessionBootstrap {
  return {
    student: {
      id: 1,
      competitionId: 'MVA-CS-1001',
      fullName: 'Test Operator',
      className: '10',
      section: 'A',
    },
    batch: {
      id: 1,
      batchCode: 'BATCH-01',
      name: 'Batch 01',
      status: overrides?.batchStatus ?? 'RUNNING',
      durationMinutes: overrides?.durationMinutes ?? 180,
      loginOpenedAt: '2026-11-28T09:50:00.000Z',
      startedAt: overrides?.batchStartedAt ?? '2026-11-28T10:00:00.000Z',
      deadlineAt: overrides?.deadlineAt ?? null,
      closedAt: null,
      serverNow: '2026-11-28T10:00:00.000Z',
    },
    sessionStatus: overrides?.sessionStatus ?? 'ACTIVE',
    sessionExpiresAt: overrides?.sessionExpiresAt ?? '2026-11-28T22:00:00.000Z',
    progress: {
      currentChapter: 1,
      currentObstacle: 1,
      currentSector: 'SECTOR_1_ENGINEERING',
      posX: 170,
      posY: 310,
      discoveredRooms: ['engineering_entrance'],
      repairedMachinery: [],
      unlockedPathways: [],
      completedChallenges: [],
      correctChallenges: [],
      incorrectChallenges: [],
      challengeOutcomes: {},
      completedObstacles: [],
      completedChapters: [],
      completedCutscenes: ['CS01'],
      completedGateMinigames: [],
      minigameBonusPoints: 0,
      batteryBonusMs: overrides?.batteryBonusMs ?? 0,
      evidenceInventory: [],
      incorrectSubmissionsCount: 0,
      startedPlayingAt: overrides?.startedPlayingAt ?? '2026-11-28T10:00:00.000Z',
      completedGameAt: overrides?.completedGameAt ?? null,
      activeCutsceneId: null,
      activeCutsceneStartedAt: null,
      proctorWarningsCount: 0,
      proctorLocked: false,
      proctorLockedAt: null,
      proctorLastViolation: null,
    },
    completionRecord: null,
  };
}

describe('Personal 3-Hour System Battery, Recharge Boosts & Per-User Stopwatch', () => {
  it('starts at 100% NOMINAL with a guaranteed 180-minute personal reserve even if batch durationMinutes is lower', () => {
    const start = Date.parse('2026-11-28T10:00:00.000Z');
    const boot = makeBootstrap({ startedPlayingAt: new Date(start).toISOString(), durationMinutes: 45 });
    const t = computePersonalTimerTelemetry(boot, 0, start);
    expect(t.elapsedMs).toBe(0);
    expect(t.windowMs).toBe(180 * 60_000);
    expect(t.remainingMs).toBe(180 * 60_000);
    expect(t.batteryPct).toBe(100);
    expect(t.level).toBe('NOMINAL');
    expect(t.isLowWarning).toBe(false);
  });

  it('transitions cleanly through CAUTION, LOW warning pulse, CRITICAL pulse, and EMPTY across the 3-hour window', () => {
    const start = Date.parse('2026-11-28T10:00:00.000Z');
    const boot = makeBootstrap({ startedPlayingAt: new Date(start).toISOString(), durationMinutes: 180 });

    // 120 min elapsed -> 60 min left (33%) => CAUTION
    const caution = computePersonalTimerTelemetry(boot, 0, start + 120 * 60_000);
    expect(caution.batteryPct).toBe(33);
    expect(caution.level).toBe('CAUTION');
    expect(caution.isLowWarning).toBe(false);

    // 153 min elapsed -> 27 min left (15%) => LOW warning pulse
    const low = computePersonalTimerTelemetry(boot, 0, start + 153 * 60_000);
    expect(low.batteryPct).toBe(15);
    expect(low.level).toBe('LOW');
    expect(low.isLowWarning).toBe(true);

    // 171 min elapsed -> 9 min left (5%) => CRITICAL warning pulse
    const crit = computePersonalTimerTelemetry(boot, 0, start + 171 * 60_000);
    expect(crit.batteryPct).toBe(5);
    expect(crit.level).toBe('CRITICAL');
    expect(crit.isLowWarning).toBe(true);

    // 179m 45s elapsed -> 15s left => clamps to 1% (not 0% while time remains)
    const almostEmpty = computePersonalTimerTelemetry(boot, 0, start + 179 * 60_000 + 45_000);
    expect(almostEmpty.batteryPct).toBe(1);
    expect(almostEmpty.level).toBe('CRITICAL');
    expect(almostEmpty.isLowWarning).toBe(true);

    // 185 min elapsed -> 0ms left => 0% CRITICAL
    const empty = computePersonalTimerTelemetry(boot, 0, start + 185 * 60_000);
    expect(empty.batteryPct).toBe(0);
    expect(empty.remainingMs).toBe(0);
    expect(empty.level).toBe('CRITICAL');
    expect(empty.isLowWarning).toBe(true);
  });

  it('recharges System Battery via Gate-Breaker batteryBonusMs and caps cleanly at 100%', () => {
    const start = Date.parse('2026-11-28T10:00:00.000Z');
    // 90 min elapsed = 50% remaining, plus +20% Gate-Breaker boost => 70% remaining
    const rechargedBoot = makeBootstrap({
      startedPlayingAt: new Date(start).toISOString(),
      durationMinutes: 180,
      batteryBonusMs: batteryPctToMs(20),
    });
    const t = computePersonalTimerTelemetry(rechargedBoot, 0, start + 90 * 60_000);
    expect(t.batteryPct).toBe(70);
    expect(t.level).toBe('NOMINAL');

    // Only 10 min elapsed + 20% boost => caps at 100%
    const capped = computePersonalTimerTelemetry(rechargedBoot, 0, start + 10 * 60_000);
    expect(capped.batteryPct).toBe(100);
    expect(capped.remainingMs).toBe(180 * 60_000);
  });

  it('tracks completely separate stopwatches and battery levels for two users in the same batch', () => {
    const batchStart = '2026-11-28T10:00:00.000Z';
    const nowMs = Date.parse('2026-11-28T12:30:00.000Z');

    // Operator A joined at 10:00 -> 150 min elapsed -> 30 min left (17%, LOW warning pulse)
    const bootA = makeBootstrap({
      batchStartedAt: batchStart,
      startedPlayingAt: '2026-11-28T10:00:00.000Z',
      durationMinutes: 180,
    });
    // Operator B joined at 11:45 -> 45 min elapsed -> 135 min left (75%, NOMINAL)
    const bootB = makeBootstrap({
      batchStartedAt: batchStart,
      startedPlayingAt: '2026-11-28T11:45:00.000Z',
      durationMinutes: 180,
    });

    const tA = computePersonalTimerTelemetry(bootA, 0, nowMs);
    const tB = computePersonalTimerTelemetry(bootB, 0, nowMs);

    expect(tA.elapsedMs).toBe(150 * 60_000);
    expect(tA.batteryPct).toBe(17);
    expect(tA.level).toBe('LOW');
    expect(tA.isLowWarning).toBe(true);

    expect(tB.elapsedMs).toBe(45 * 60_000);
    expect(tB.batteryPct).toBe(75);
    expect(tB.level).toBe('NOMINAL');
    expect(tB.isLowWarning).toBe(false);
  });

  it('freezes stopwatch on completedGameAt and drops to 0% CRITICAL when session is EXPIRED', () => {
    const start = Date.parse('2026-11-28T10:00:00.000Z');
    const completedBoot = makeBootstrap({
      startedPlayingAt: new Date(start).toISOString(),
      completedGameAt: new Date(start + 72 * 60_000).toISOString(),
      durationMinutes: 180,
    });
    const frozen = computePersonalTimerTelemetry(completedBoot, 0, start + 240 * 60_000);
    expect(frozen.elapsedMs).toBe(72 * 60_000);
    expect(frozen.batteryPct).toBe(60);

    const expiredBoot = makeBootstrap({
      startedPlayingAt: new Date(start).toISOString(),
      sessionStatus: 'EXPIRED',
    });
    const exp = computePersonalTimerTelemetry(expiredBoot, 0, start + 5 * 60_000);
    expect(exp.batteryPct).toBe(0);
    expect(exp.level).toBe('CRITICAL');
    expect(exp.isLowWarning).toBe(true);
  });

  it('ignores stale batch.deadlineAt so late joiners never lose their personal 3-hour battery', () => {
    const start = Date.parse('2026-11-28T02:54:07.051Z');
    const now = start + 36 * 60_000; // 36 min elapsed -> 80% left of 180m
    const boot = makeBootstrap({
      startedPlayingAt: new Date(start).toISOString(),
      durationMinutes: 180,
      deadlineAt: '2026-11-27T12:00:51.627Z',
      sessionExpiresAt: new Date(start + 12 * 3600_000).toISOString(),
    });

    const t = computePersonalTimerTelemetry(boot, 0, now);
    expect(t.elapsedMs).toBe(36 * 60_000);
    expect(t.batteryPct).toBe(80);
    expect(t.level).toBe('NOMINAL');
    expect(t.isLowWarning).toBe(false);
  });

  it('pauses stopwatch while logged out (activeTimerStartedAt null) and resumes without counting offline gap', () => {
    const firstLogin = Date.parse('2026-11-28T10:00:00.000Z');
    // User played 30 minutes, then logged out -> server banked 30 min and cleared activeTimerStartedAt
    const loggedOutBoot = makeBootstrap({
      startedPlayingAt: new Date(firstLogin).toISOString(),
      durationMinutes: 180,
    });
    loggedOutBoot.progress.accumulatedElapsedMs = 30 * 60_000;
    loggedOutBoot.progress.activeTimerStartedAt = null;

    // 45 minutes pass while logged out -> stopwatch MUST remain frozen at 30:00
    const whileLoggedOut = computePersonalTimerTelemetry(loggedOutBoot, 0, firstLogin + 75 * 60_000);
    expect(whileLoggedOut.elapsedMs).toBe(30 * 60_000);
    expect(whileLoggedOut.remainingMs).toBe(150 * 60_000);
    expect(whileLoggedOut.batteryPct).toBe(83);

    // User logs back in at 11:15 and plays for 15 more minutes (until 11:30) -> total must be 45:00
    const resumedBoot = makeBootstrap({
      startedPlayingAt: new Date(firstLogin).toISOString(),
      durationMinutes: 180,
    });
    resumedBoot.progress.accumulatedElapsedMs = 30 * 60_000;
    resumedBoot.progress.activeTimerStartedAt = new Date(firstLogin + 75 * 60_000).toISOString();

    const afterResume = computePersonalTimerTelemetry(resumedBoot, 0, firstLogin + 90 * 60_000);
    expect(afterResume.elapsedMs).toBe(45 * 60_000);
    expect(afterResume.remainingMs).toBe(135 * 60_000);
    expect(afterResume.batteryPct).toBe(75);
  });
});
