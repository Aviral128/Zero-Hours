import { describe, expect, it } from 'vitest';
import { computePersonalTimerTelemetry } from '../../src/components/student/SystemBatteryIndicator.tsx';
import type { StudentSessionBootstrap } from '../../src/shared/types.ts';

function makeBootstrap(overrides?: {
  startedPlayingAt?: string | null;
  completedGameAt?: string | null;
  batchStartedAt?: string | null;
  deadlineAt?: string | null;
  durationMinutes?: number;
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
      durationMinutes: overrides?.durationMinutes ?? 60,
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

describe('System Battery & Per-User Personal Stopwatch', () => {
  it('starts at 100% NOMINAL when operator just begins', () => {
    const start = Date.parse('2026-11-28T10:00:00.000Z');
    const boot = makeBootstrap({ startedPlayingAt: new Date(start).toISOString(), durationMinutes: 60 });
    const t = computePersonalTimerTelemetry(boot, 0, start);
    expect(t.elapsedMs).toBe(0);
    expect(t.batteryPct).toBe(100);
    expect(t.level).toBe('NOMINAL');
    expect(t.isLowWarning).toBe(false);
  });

  it('transitions cleanly through CAUTION, LOW warning pulse, CRITICAL pulse, and EMPTY', () => {
    const start = Date.parse('2026-11-28T10:00:00.000Z');
    const boot = makeBootstrap({ startedPlayingAt: new Date(start).toISOString(), durationMinutes: 60 });

    // 40 min elapsed -> 20 min left (33%) => CAUTION
    const caution = computePersonalTimerTelemetry(boot, 0, start + 40 * 60_000);
    expect(caution.batteryPct).toBe(33);
    expect(caution.level).toBe('CAUTION');
    expect(caution.isLowWarning).toBe(false);

    // 51 min elapsed -> 9 min left (15%) => LOW warning pulse
    const low = computePersonalTimerTelemetry(boot, 0, start + 51 * 60_000);
    expect(low.batteryPct).toBe(15);
    expect(low.level).toBe('LOW');
    expect(low.isLowWarning).toBe(true);

    // 57 min elapsed -> 3 min left (5%) => CRITICAL warning pulse
    const crit = computePersonalTimerTelemetry(boot, 0, start + 57 * 60_000);
    expect(crit.batteryPct).toBe(5);
    expect(crit.level).toBe('CRITICAL');
    expect(crit.isLowWarning).toBe(true);

    // 59m 45s elapsed -> 15s left => clamps to 1% (not 0% while time remains)
    const almostEmpty = computePersonalTimerTelemetry(boot, 0, start + 59 * 60_000 + 45_000);
    expect(almostEmpty.batteryPct).toBe(1);
    expect(almostEmpty.level).toBe('CRITICAL');
    expect(almostEmpty.isLowWarning).toBe(true);

    // 65 min elapsed -> 0ms left => 0% CRITICAL
    const empty = computePersonalTimerTelemetry(boot, 0, start + 65 * 60_000);
    expect(empty.batteryPct).toBe(0);
    expect(empty.remainingMs).toBe(0);
    expect(empty.level).toBe('CRITICAL');
    expect(empty.isLowWarning).toBe(true);
  });

  it('tracks completely separate stopwatches and battery levels for two users in the same batch', () => {
    const batchStart = '2026-11-28T10:00:00.000Z';
    const nowMs = Date.parse('2026-11-28T10:50:00.000Z');

    // Operator A joined at 10:00 -> 50 min elapsed -> 10 min left (17%, LOW warning pulse)
    const bootA = makeBootstrap({
      batchStartedAt: batchStart,
      startedPlayingAt: '2026-11-28T10:00:00.000Z',
      durationMinutes: 60,
    });
    // Operator B joined at 10:35 -> 15 min elapsed -> 45 min left (75%, NOMINAL)
    const bootB = makeBootstrap({
      batchStartedAt: batchStart,
      startedPlayingAt: '2026-11-28T10:35:00.000Z',
      durationMinutes: 60,
    });

    const tA = computePersonalTimerTelemetry(bootA, 0, nowMs);
    const tB = computePersonalTimerTelemetry(bootB, 0, nowMs);

    expect(tA.elapsedMs).toBe(50 * 60_000);
    expect(tA.batteryPct).toBe(17);
    expect(tA.level).toBe('LOW');
    expect(tA.isLowWarning).toBe(true);

    expect(tB.elapsedMs).toBe(15 * 60_000);
    expect(tB.batteryPct).toBe(75);
    expect(tB.level).toBe('NOMINAL');
    expect(tB.isLowWarning).toBe(false);
  });

  it('respects an earlier sessionExpiresAt and triggers low-battery warning near session expiry', () => {
    const start = Date.parse('2026-11-28T10:00:00.000Z');
    const sessionExp = start + 30 * 60_000; // Session expires in 30m (sooner than 60m duration)
    const boot = makeBootstrap({
      startedPlayingAt: new Date(start).toISOString(),
      durationMinutes: 60,
      sessionExpiresAt: new Date(sessionExp).toISOString(),
    });

    // 26 min elapsed -> 4 min before session expiration (13% of 30m, <=5m left -> CRITICAL pulse)
    const t = computePersonalTimerTelemetry(boot, 0, start + 26 * 60_000);
    expect(t.remainingMs).toBe(4 * 60_000);
    expect(t.level).toBe('CRITICAL');
    expect(t.isLowWarning).toBe(true);
  });

  it('freezes stopwatch on completedGameAt and drops to 0% CRITICAL when session is EXPIRED', () => {
    const start = Date.parse('2026-11-28T10:00:00.000Z');
    const completedBoot = makeBootstrap({
      startedPlayingAt: new Date(start).toISOString(),
      completedGameAt: new Date(start + 24 * 60_000).toISOString(),
      durationMinutes: 60,
    });
    const frozen = computePersonalTimerTelemetry(completedBoot, 0, start + 90 * 60_000);
    expect(frozen.elapsedMs).toBe(24 * 60_000);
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

  it('ignores a stale batch.deadlineAt earlier than startedPlayingAt instead of forcing 0% EMPTY', () => {
    const start = Date.parse('2026-11-28T02:54:07.051Z');
    const now = start + (24 * 60 + 44) * 1000; // 24:44 elapsed into a 55-minute session
    const boot = makeBootstrap({
      startedPlayingAt: new Date(start).toISOString(),
      durationMinutes: 55,
      deadlineAt: '2026-11-27T12:00:51.627Z', // stale deadline from the previous day
      sessionExpiresAt: new Date(start + 12 * 3600_000).toISOString(),
    });

    const t = computePersonalTimerTelemetry(boot, 0, now);
    expect(t.elapsedMs).toBe((24 * 60 + 44) * 1000);
    expect(t.batteryPct).toBe(55);
    expect(t.level).toBe('NOMINAL');
    expect(t.isLowWarning).toBe(false);
  });

  it('pauses stopwatch while logged out (activeTimerStartedAt null) and resumes without counting offline gap', () => {
    const firstLogin = Date.parse('2026-11-28T10:00:00.000Z');
    // User played 10 minutes, then logged out -> server banked 10 min and cleared activeTimerStartedAt
    const loggedOutBoot = makeBootstrap({
      startedPlayingAt: new Date(firstLogin).toISOString(),
      durationMinutes: 60,
    });
    loggedOutBoot.progress.accumulatedElapsedMs = 10 * 60_000;
    loggedOutBoot.progress.activeTimerStartedAt = null;

    // 45 minutes pass while logged out -> stopwatch MUST remain frozen at 10:00
    const whileLoggedOut = computePersonalTimerTelemetry(loggedOutBoot, 0, firstLogin + 55 * 60_000);
    expect(whileLoggedOut.elapsedMs).toBe(10 * 60_000);
    expect(whileLoggedOut.remainingMs).toBe(50 * 60_000);
    expect(whileLoggedOut.batteryPct).toBe(83);

    // User logs back in at 10:55 and plays for 5 more minutes (until 11:00) -> total must be 15:00, not 60:00!
    const resumedBoot = makeBootstrap({
      startedPlayingAt: new Date(firstLogin).toISOString(),
      durationMinutes: 60,
    });
    resumedBoot.progress.accumulatedElapsedMs = 10 * 60_000;
    resumedBoot.progress.activeTimerStartedAt = new Date(firstLogin + 55 * 60_000).toISOString();

    const afterResume = computePersonalTimerTelemetry(resumedBoot, 0, firstLogin + 60 * 60_000);
    expect(afterResume.elapsedMs).toBe(15 * 60_000);
    expect(afterResume.remainingMs).toBe(45 * 60_000);
    expect(afterResume.batteryPct).toBe(75);
  });
});
