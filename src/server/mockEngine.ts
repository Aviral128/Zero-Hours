import type { NextFunction, Request, Response } from 'express';
import { and, asc, eq, gt, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { db, isTransientDbError, withDbRetry } from '../db/index.ts';
import {
  mockBatches,
  mockChallengeCompletions,
  mockCutsceneCheckpoints,
  mockEvidenceInventory,
  mockObstacleCompletions,
  mockPlayerProgress,
  mockResults,
  mockSessions,
  mockStudents,
} from '../db/schema.ts';
import { hashToken } from './auth.ts';
import { getActiveGameModeStrict, SystemModeUnavailableError } from './systemMode.ts';
import { MOCK_CUTSCENE_SEQUENCE } from '../shared/cutscenes.ts';
import {
  MOCK_OBSTACLES_COUNT,
  MOCK_TOTAL_CHALLENGES,
  type BatchSnapshot,
  type ChallengeOutcome,
  type StudentProgressSnapshot,
} from '../shared/types.ts';

export interface MockStudentAuthRequest extends Request {
  mockSession?: {
    sessionId: number;
    studentId: number;
    batchId: number;
    batchStatus: string;
    mockId: string;
    fullName: string;
    className: string;
    section: string;
    sessionStatus: string;
    sessionExpiresAt: string;
  };
}

export function extractMockToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && token !== 'null' && token !== 'undefined') return token;
  }
  const cookieToken = req.cookies?.cs_mock_session;
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return null;
}

export function serializeMockBatch(batch: typeof mockBatches.$inferSelect): BatchSnapshot {
  return {
    id: batch.id,
    batchCode: batch.batchCode,
    name: batch.name,
    status: batch.status as BatchSnapshot['status'],
    questionSet: 1,
    durationMinutes: batch.durationMinutes,
    loginOpenedAt: batch.loginOpenedAt ? batch.loginOpenedAt.toISOString() : null,
    startedAt: batch.startedAt ? batch.startedAt.toISOString() : null,
    deadlineAt: batch.deadlineAt ? batch.deadlineAt.toISOString() : null,
    closedAt: batch.closedAt ? batch.closedAt.toISOString() : null,
    serverNow: new Date().toISOString(),
  };
}

export async function resolveMockStudentSession(req: Request): Promise<
  | { ok: true; mockSession: NonNullable<MockStudentAuthRequest['mockSession']> }
  | { ok: false; reason: 'MISSING' | 'INVALID' | 'EXPIRED'; message: string }
> {
  const rawToken = extractMockToken(req);
  if (!rawToken) {
    return { ok: false, reason: 'MISSING', message: 'Not authenticated in Mock Arena.' };
  }
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  const rows = await withDbRetry(() =>
    db
      .select({
        sessionId: mockSessions.id,
        sessionStatus: mockSessions.status,
        sessionConnected: mockSessions.connected,
        lastHeartbeatAt: mockSessions.lastHeartbeatAt,
        sessionExpiresAt: mockSessions.expiresAt,
        studentId: mockStudents.id,
        mockId: mockStudents.mockId,
        fullName: mockStudents.fullName,
        className: mockStudents.className,
        section: mockStudents.section,
        isActive: mockStudents.isActive,
        batchId: mockBatches.id,
        batchStatus: mockBatches.status,
      })
      .from(mockSessions)
      .innerJoin(mockStudents, eq(mockSessions.studentId, mockStudents.id))
      .innerJoin(mockBatches, eq(mockSessions.batchId, mockBatches.id))
      .where(and(eq(mockSessions.tokenHash, tokenHash), gt(mockSessions.expiresAt, now)))
      .limit(1)
  );

  if (!rows.length) {
    return { ok: false, reason: 'EXPIRED', message: 'Mock session expired or signed out.' };
  }

  const row = rows[0];
  if (!row.isActive || row.sessionStatus === 'REVOKED') {
    return { ok: false, reason: 'INVALID', message: 'Mock session revoked or deactivated.' };
  }

  // Throttle session heartbeat writes to at most once every 15s per student to avoid DB write storms
  const lastHbMs = row.lastHeartbeatAt instanceof Date ? row.lastHeartbeatAt.getTime() : 0;
  if (!row.sessionConnected || now.getTime() - lastHbMs >= 15_000) {
    db.update(mockSessions)
      .set({ lastHeartbeatAt: now, connected: true })
      .where(eq(mockSessions.id, row.sessionId))
      .catch(() => {});
  }

  return {
    ok: true,
    mockSession: {
      sessionId: row.sessionId,
      studentId: row.studentId,
      batchId: row.batchId,
      batchStatus: row.batchStatus,
      mockId: row.mockId,
      fullName: row.fullName,
      className: row.className,
      section: row.section,
      sessionStatus: row.sessionStatus,
      sessionExpiresAt: row.sessionExpiresAt.toISOString(),
    },
  };
}

export async function requireMockStudent(
  req: MockStudentAuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (req.path !== '/logout') {
      const modeSnap = await getActiveGameModeStrict();
      if (modeSnap.mode !== 'MOCK') {
        return res.status(403).json({
          error: 'Mock Practice Mode has been closed by the Administrator. Official Competition is now LIVE.',
          modeMismatch: true,
          activeMode: modeSnap.mode,
        });
      }
    }
    const resolved = await resolveMockStudentSession(req);
    if (!resolved.ok) {
      return res.status(401).json({ error: resolved.message });
    }
    req.mockSession = resolved.mockSession;
    return next();
  } catch (err) {
    if (err instanceof SystemModeUnavailableError || isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Mock auth middleware error:', err);
    return res.status(500).json({ error: 'Mock authentication error.' });
  }
}

export async function getOrCreateMockProgress(studentId: number, batchId: number) {
  return withDbRetry(async () => {
    const existing = await db
      .select()
      .from(mockPlayerProgress)
      .where(eq(mockPlayerProgress.studentId, studentId))
      .limit(1);

    if (existing.length) return existing[0];

    const inserted = await db
      .insert(mockPlayerProgress)
      .values({
        studentId,
        batchId,
        currentChapter: 1,
        currentObstacle: 1,
        currentSector: 'MOCK_TRAINING_SECTOR',
        posX: 170,
        posY: 310,
        discoveredRooms: ['mock_orientation_bay'],
        repairedMachinery: [],
        unlockedPathways: [],
      })
      .onConflictDoNothing()
      .returning();

    if (inserted.length) return inserted[0];
    const refetched = await db
      .select()
      .from(mockPlayerProgress)
      .where(eq(mockPlayerProgress.studentId, studentId))
      .limit(1);
    return refetched[0];
  });
}

export async function buildMockProgressSnapshot(
  studentId: number,
  batchId: number
): Promise<StudentProgressSnapshot> {
  const prog = await getOrCreateMockProgress(studentId, batchId);

  const [cRows, oRows, csRows, evRows] = await withDbRetry(() =>
    Promise.all([
      db.select().from(mockChallengeCompletions).where(eq(mockChallengeCompletions.studentId, studentId)),
      db.select().from(mockObstacleCompletions).where(eq(mockObstacleCompletions.studentId, studentId)),
      db.select().from(mockCutsceneCheckpoints).where(eq(mockCutsceneCheckpoints.studentId, studentId)),
      db
        .select()
        .from(mockEvidenceInventory)
        .where(eq(mockEvidenceInventory.studentId, studentId))
        .orderBy(asc(mockEvidenceInventory.collectedAt)),
    ]),
  );

  const completedCutscenes = csRows.filter((r) => r.status === 'COMPLETED').map((r) => r.cutsceneId);
  const startedCutscene = csRows.find((r) => r.status === 'STARTED') || null;

  let activeCutsceneId: StudentProgressSnapshot['activeCutsceneId'] = startedCutscene
    ? (startedCutscene.cutsceneId as StudentProgressSnapshot['activeCutsceneId'])
    : null;
  let activeCutsceneStartedAt: string | null = startedCutscene
    ? startedCutscene.startedAt.toISOString()
    : null;

  if (!activeCutsceneId && cRows.length >= MOCK_TOTAL_CHALLENGES && !completedCutscenes.includes('MCS02')) {
    activeCutsceneId = 'MCS02';
  } else if (!activeCutsceneId && !completedCutscenes.includes('MCS01')) {
    activeCutsceneId = 'MCS01';
  }

  const challengeOutcomes: Record<string, ChallengeOutcome> = {};
  const correctChallenges: string[] = [];
  const incorrectChallenges: string[] = [];
  for (const row of cRows) {
    const out: ChallengeOutcome = row.outcome === 'INCORRECT' ? 'INCORRECT' : 'CORRECT';
    challengeOutcomes[row.challengeId] = out;
    if (out === 'INCORRECT') incorrectChallenges.push(row.challengeId);
    else correctChallenges.push(row.challengeId);
  }

  return {
    currentChapter: 1,
    currentObstacle: prog.currentObstacle,
    currentSector: 'MOCK_TRAINING_SECTOR',
    posX: prog.posX,
    posY: prog.posY,
    discoveredRooms: Array.isArray(prog.discoveredRooms)
      ? (prog.discoveredRooms as string[])
      : ['mock_orientation_bay'],
    repairedMachinery: Array.isArray(prog.repairedMachinery) ? (prog.repairedMachinery as string[]) : [],
    unlockedPathways: Array.isArray(prog.unlockedPathways) ? (prog.unlockedPathways as string[]) : [],
    completedChallenges: cRows.map((r) => r.challengeId),
    correctChallenges,
    incorrectChallenges,
    challengeOutcomes,
    completedObstacles: oRows.map((r) => r.obstacleNumber),
    completedChapters: cRows.length >= MOCK_TOTAL_CHALLENGES ? [1] : [],
    completedCutscenes,
    evidenceInventory: evRows.map((r) => ({
      itemKey: r.itemKey,
      title: r.title,
      category: r.category,
      content: r.content,
      chapterNumber: r.chapterNumber,
      collectedAt: r.collectedAt.toISOString(),
    })),
    incorrectSubmissionsCount: prog.incorrectSubmissionsCount,
    startedPlayingAt: prog.startedPlayingAt ? prog.startedPlayingAt.toISOString() : null,
    accumulatedElapsedMs: prog.accumulatedElapsedMs ?? 0,
    activeTimerStartedAt: prog.activeTimerStartedAt ? prog.activeTimerStartedAt.toISOString() : null,
    completedGateMinigames: Array.isArray(prog.completedGateMinigames)
      ? (prog.completedGateMinigames as StudentProgressSnapshot['completedGateMinigames'])
      : [],
    minigameBonusPoints: prog.minigameBonusPoints ?? 0,
    batteryBonusMs: prog.batteryBonusMs ?? 0,
    completedGameAt: prog.completedGameAt ? prog.completedGameAt.toISOString() : null,
    activeCutsceneId,
    activeCutsceneStartedAt,
    proctorWarningsCount: prog.proctorWarningsCount ?? 0,
    proctorLocked: Boolean(prog.proctorLocked),
    proctorLockedAt: prog.proctorLockedAt ? prog.proctorLockedAt.toISOString() : null,
    proctorLastViolation: prog.proctorLastViolation ?? null,
  };
}

export async function startMockStopwatch(
  studentId: number,
  batchId: number,
  now: Date = new Date()
): Promise<void> {
  const prog = await getOrCreateMockProgress(studentId, batchId);
  if (prog.completedGameAt || prog.activeTimerStartedAt) return;
  await withDbRetry(() =>
    db
      .update(mockPlayerProgress)
      .set({
        startedPlayingAt: prog.startedPlayingAt || now,
        activeTimerStartedAt: now,
        updatedAt: now,
      })
      .where(eq(mockPlayerProgress.studentId, studentId)),
  );
}

export async function pauseMockStopwatch(studentId: number, now: Date = new Date()): Promise<number> {
  const rows = await withDbRetry(() =>
    db
      .select()
      .from(mockPlayerProgress)
      .where(eq(mockPlayerProgress.studentId, studentId))
      .limit(1),
  );
  if (!rows.length) return 0;
  const prog = rows[0];
  const base = Math.max(0, prog.accumulatedElapsedMs ?? 0);
  if (!prog.activeTimerStartedAt) return base;

  const delta = prog.completedGameAt
    ? 0
    : Math.max(0, now.getTime() - prog.activeTimerStartedAt.getTime());
  const nextAccumulated = base + delta;

  await withDbRetry(() =>
    db
      .update(mockPlayerProgress)
      .set({
        accumulatedElapsedMs: nextAccumulated,
        activeTimerStartedAt: null,
        updatedAt: now,
      })
      .where(eq(mockPlayerProgress.studentId, studentId)),
  );

  return nextAccumulated;
}

export async function startConnectedMockBatchStopwatches(
  batchId: number,
  now: Date = new Date()
): Promise<void> {
  const active = await db
    .select({ studentId: mockSessions.studentId, expiresAt: mockSessions.expiresAt })
    .from(mockSessions)
    .where(
      and(
        eq(mockSessions.batchId, batchId),
        eq(mockSessions.connected, true),
        inArray(mockSessions.status, ['ACTIVE', 'WAITING'])
      )
    );

  const uniqueStudentIds = Array.from(
    new Set(active.filter((s) => s.expiresAt > now).map((s) => s.studentId))
  );
  if (uniqueStudentIds.length === 0) return;

  await db
    .insert(mockPlayerProgress)
    .values(
      uniqueStudentIds.map((studentId) => ({
        studentId,
        batchId,
        currentChapter: 1,
        currentObstacle: 1,
        currentSector: 'MOCK_TRAINING_SECTOR',
        posX: 170,
        posY: 310,
        discoveredRooms: ['mock_orientation_bay'],
        repairedMachinery: [],
        unlockedPathways: [],
      }))
    )
    .onConflictDoNothing();

  await db
    .update(mockPlayerProgress)
    .set({
      startedPlayingAt: sql`COALESCE(${mockPlayerProgress.startedPlayingAt}, ${now})`,
      activeTimerStartedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        inArray(mockPlayerProgress.studentId, uniqueStudentIds),
        isNull(mockPlayerProgress.completedGameAt),
        isNull(mockPlayerProgress.activeTimerStartedAt)
      )
    );
}

export async function pauseMockBatchStopwatches(batchId: number, now: Date = new Date()): Promise<void> {
  await db
    .update(mockPlayerProgress)
    .set({
      accumulatedElapsedMs: sql`GREATEST(0, COALESCE(${mockPlayerProgress.accumulatedElapsedMs}, 0)) + CASE WHEN ${mockPlayerProgress.completedGameAt} IS NULL THEN GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (${now}::timestamptz - ${mockPlayerProgress.activeTimerStartedAt})) * 1000))::integer ELSE 0 END`,
      activeTimerStartedAt: null,
      updatedAt: now,
    })
    .where(and(eq(mockPlayerProgress.batchId, batchId), isNotNull(mockPlayerProgress.activeTimerStartedAt)));
}

export async function recordMockCompletion(studentId: number, batchId: number) {
  const [progRows, cRows, oRows, csRows] = await Promise.all([
    db.select().from(mockPlayerProgress).where(eq(mockPlayerProgress.studentId, studentId)).limit(1),
    db.select().from(mockChallengeCompletions).where(eq(mockChallengeCompletions.studentId, studentId)),
    db.select().from(mockObstacleCompletions).where(eq(mockObstacleCompletions.studentId, studentId)),
    db.select().from(mockCutsceneCheckpoints).where(eq(mockCutsceneCheckpoints.studentId, studentId)),
  ]);

  if (!progRows.length) return null;
  const prog = progRows[0];
  const now = new Date();

  const CORE_MOCK_CUTSCENES = ['MCS01', 'MCS02'];
  const allCutscenesDone = CORE_MOCK_CUTSCENES.every((csId) =>
    csRows.some((r) => r.cutsceneId === csId && r.status === 'COMPLETED')
  );
  const correctChallenges = cRows.filter((r) => r.outcome !== 'INCORRECT').length;
  const incorrectChallenges = cRows.filter((r) => r.outcome === 'INCORRECT').length;
  const isValidCompletion =
    cRows.length === MOCK_TOTAL_CHALLENGES && oRows.length === MOCK_OBSTACLES_COUNT && allCutscenesDone;

  const completedAt = prog.completedGameAt || now;
  const activeDelta = prog.activeTimerStartedAt
    ? Math.max(0, completedAt.getTime() - prog.activeTimerStartedAt.getTime())
    : 0;
  const baseAccumulated = Math.max(0, prog.accumulatedElapsedMs ?? 0);
  const bankedTotal = baseAccumulated + activeDelta;
  const fallbackMs =
    bankedTotal === 0 && prog.startedPlayingAt
      ? Math.max(0, completedAt.getTime() - prog.startedPlayingAt.getTime())
      : 0;
  const officialElapsedMs = bankedTotal > 0 ? bankedTotal : fallbackMs;

  if (!prog.completedGameAt || prog.activeTimerStartedAt) {
    await db
      .update(mockPlayerProgress)
      .set({
        accumulatedElapsedMs: officialElapsedMs,
        activeTimerStartedAt: null,
        completedGameAt: completedAt,
        updatedAt: now,
      })
      .where(eq(mockPlayerProgress.studentId, studentId));
  }

  const [inserted] = await db
    .insert(mockResults)
    .values({
      studentId,
      batchId,
      completedChallenges: cRows.length,
      correctChallenges,
      incorrectChallenges,
      completedObstacles: oRows.length,
      minigameBonusPoints: prog.minigameBonusPoints ?? 0,
      incorrectSubmissions: prog.incorrectSubmissionsCount,
      officialElapsedMs,
      isValidCompletion,
    })
    .onConflictDoUpdate({
      target: mockResults.studentId,
      set: {
        completedChallenges: cRows.length,
        correctChallenges,
        incorrectChallenges,
        completedObstacles: oRows.length,
        minigameBonusPoints: prog.minigameBonusPoints ?? 0,
        incorrectSubmissions: prog.incorrectSubmissionsCount,
        officialElapsedMs,
        isValidCompletion,
      },
    })
    .returning();

  return inserted;
}
