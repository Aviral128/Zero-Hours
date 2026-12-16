import { Router } from 'express';
import { and, eq, gt, inArray, ne, sql } from 'drizzle-orm';
import { db, isTransientDbError, withDbRetry } from '../../db/index.ts';
import {
  mockAttempts,
  mockBatches,
  mockChallengeCompletions,
  mockCutsceneCheckpoints,
  mockEvidenceInventory,
  mockObstacleCompletions,
  mockPlayerProgress,
  mockResults,
  mockSessions,
  mockStudents,
} from '../../db/schema.ts';
import {
  checkSubmissionRateLimit,
  clearStudentLoginFailures,
  generateSessionToken,
  hashToken,
  isStudentLoginRateLimited,
  recordStudentLoginFailure,
  verifyAccessCodeAsync,
} from '../auth.ts';
import { logAudit } from '../competition.ts';
import {
  buildMockProgressSnapshot,
  extractMockToken,
  getOrCreateMockProgress,
  pauseMockStopwatch,
  recordMockCompletion,
  requireMockStudent,
  resolveMockStudentSession,
  serializeMockBatch,
  startMockStopwatch,
  type MockStudentAuthRequest,
} from '../mockEngine.ts';
import { toPublicChallenge, type ServerChallengeDef } from '../puzzles/catalog.ts';
import { getShuffledMockChallengeForStudent } from '../puzzles/mockCatalog.ts';
import { validateChallengeSubmission } from '../puzzles/validators.ts';
import { getChallengeMaxAttempts } from '../../shared/challengeRules.ts';
import { ensureMockSeeded, getActiveGameModeStrict, SystemModeUnavailableError } from '../systemMode.ts';
import {
  CUTSCENES,
  MOCK_CUTSCENE_SEQUENCE,
  getMidCutsceneForObstacle,
} from '../../shared/cutscenes.ts';
import {
  GATE_REWARD_CONFIG,
  batteryPctToMs,
  getGateMinigameById,
} from '../../shared/gateMinigames.ts';
import {
  CHALLENGES_PER_OBSTACLE,
  MOCK_OBSTACLES_COUNT,
  MOCK_TOTAL_CHALLENGES,
  PROCTOR_MAX_WARNINGS,
  type ChallengeOutcome,
  type GateMinigameCompletionRecord,
  type ProctorViolationReason,
  type StudentProgressSnapshot,
} from '../../shared/types.ts';
import { realtimeHub } from '../realtime.ts';
import { checkMockCutsceneEligibility } from '../cutsceneGuards.ts';
import { WORLD_MAPS } from '../../shared/worldMaps.ts';

export const mockStudentRouter = Router();

const ALLOWED_PROCTOR_REASONS = new Set<ProctorViolationReason>([
  'TAB_SWITCH',
  'WINDOW_MINIMIZE',
  'FULLSCREEN_EXIT',
  'NEW_TAB_SHORTCUT',
  'WINDOW_BLUR',
  'DEVTOOLS_ATTEMPT',
]);

const PROCTOR_REASON_LABELS: Record<ProctorViolationReason, string> = {
  TAB_SWITCH: 'Switched browser tab',
  WINDOW_MINIMIZE: 'Minimized or left mock competition window',
  FULLSCREEN_EXIT: 'Exited mandatory fullscreen mode',
  NEW_TAB_SHORTCUT: 'Attempted to open a new browser tab/window',
  WINDOW_BLUR: 'Switched focus away from mock window',
  DEVTOOLS_ATTEMPT: 'Attempted to open Browser Inspect / DevTools or View Source',
};

const MOCK_PROCTOR_LOCK_MESSAGE =
  'Mock workstation locked after exceeding 2 proctoring warnings. An Administrator must unlock your session from the Admin Panel.';

const lastMockProctorViolationAt = new Map<number, number>();

const mockChallengeLocks = new Map<number, Promise<void>>();
async function withMockChallengeLock<T>(studentId: number, fn: () => Promise<T>): Promise<T> {
  const prev = mockChallengeLocks.get(studentId) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  mockChallengeLocks.set(studentId, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (mockChallengeLocks.get(studentId) === chained) {
      mockChallengeLocks.delete(studentId);
    }
  }
}

const MOCK_SESSION_COOKIE_OPTS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none',
  partitioned: true,
  path: '/',
} as const;

const VALID_MOCK_ROOM_IDS = new Set<string>(
  WORLD_MAPS.MOCK_TRAINING_SECTOR.rooms.map((r) => r.id)
);

function setMockSessionCookie(
  res: Parameters<typeof mockStudentRouter.post>[1] extends (req: never, res: infer R, ...args: never[]) => unknown ? R : never,
  rawToken: string
) {
  res.cookie('cs_mock_session', rawToken, {
    ...MOCK_SESSION_COOKIE_OPTS,
    maxAge: 1000 * 60 * 60 * 8,
  } as Record<string, unknown>);
}

async function resolveMockChallengeCompletion(params: {
  studentId: number;
  mockId: string;
  batchId: number;
  def: ServerChallengeDef;
  outcome: ChallengeOutcome;
  progress: StudentProgressSnapshot;
  now: Date;
}) {
  const { studentId, mockId, batchId, def, outcome, progress, now } = params;
  let obstacleCleared = false;
  let chapterCleared = false;
  let triggeredCutscene: string | null = null;

  await db.transaction(async (tx) => {
    const priorAttempts = await tx
      .select({ id: mockAttempts.id })
      .from(mockAttempts)
      .where(and(eq(mockAttempts.studentId, studentId), eq(mockAttempts.challengeId, def.id)));

    await tx
      .insert(mockChallengeCompletions)
      .values({
        studentId,
        challengeId: def.id,
        outcome,
        attemptsCount: Math.max(1, priorAttempts.length),
        completedAt: now,
      })
      .onConflictDoNothing();

    if (def.evidenceReward) {
      await tx
        .insert(mockEvidenceInventory)
        .values({
          studentId,
          itemKey: def.evidenceReward.itemKey,
          title: def.evidenceReward.title,
          category: def.evidenceReward.category,
          content: def.evidenceReward.content,
          chapterNumber: 1,
          collectedAt: now,
        })
        .onConflictDoNothing();
    }

    const allSolved = await tx
      .select({
        challengeId: mockChallengeCompletions.challengeId,
        outcome: mockChallengeCompletions.outcome,
      })
      .from(mockChallengeCompletions)
      .where(eq(mockChallengeCompletions.studentId, studentId));

    const solvedSet = new Set(allSolved.map((r) => r.challengeId));
    const correctCount = allSolved.filter((r) => r.outcome !== 'INCORRECT').length;
    const incorrectCount = allSolved.filter((r) => r.outcome === 'INCORRECT').length;

    const obsStart = (def.obstacleNumber - 1) * CHALLENGES_PER_OBSTACLE + 1;
    const obsIds = Array.from({ length: CHALLENGES_PER_OBSTACLE }, (_, i) =>
      `M${String(obsStart + i).padStart(2, '0')}`
    );
    if (obsIds.every((id) => solvedSet.has(id))) {
      obstacleCleared = true;
      await tx
        .insert(mockObstacleCompletions)
        .values({
          studentId,
          obstacleNumber: def.obstacleNumber,
          completedAt: now,
        })
        .onConflictDoNothing();
    }

    if (solvedSet.size >= MOCK_TOTAL_CHALLENGES) {
      chapterCleared = true;
    }

    const nextRepaired = Array.from(new Set([...progress.repairedMachinery, def.environmentEffect]));
    const nextUnlocked = obstacleCleared
      ? Array.from(new Set([...progress.unlockedPathways, `mock_obstacle_${def.obstacleNumber}`]))
      : progress.unlockedPathways;
    const nextObs = Math.min(
      MOCK_OBSTACLES_COUNT,
      Math.max(progress.currentObstacle, obstacleCleared ? def.obstacleNumber + 1 : def.obstacleNumber)
    );

    await tx
      .update(mockPlayerProgress)
      .set({
        completedChallengesCount: solvedSet.size,
        correctChallengesCount: correctCount,
        incorrectChallengesCount: incorrectCount,
        currentObstacle: nextObs,
        repairedMachinery: nextRepaired,
        unlockedPathways: nextUnlocked,
        updatedAt: now,
      })
      .where(eq(mockPlayerProgress.studentId, studentId));

    if (solvedSet.size >= MOCK_TOTAL_CHALLENGES) {
      triggeredCutscene = 'MCS02';
      await tx
        .insert(mockCutsceneCheckpoints)
        .values({
          studentId,
          cutsceneId: 'MCS02',
          requiredDurationSec: Math.ceil(Number(CUTSCENES.MCS02.durationSec) || 1),
          status: 'STARTED',
          startedAt: now,
        })
        .onConflictDoNothing();
    } else if (obstacleCleared) {
      const midCs = getMidCutsceneForObstacle(def.obstacleNumber, true);
      if (midCs && !progress.completedCutscenes.includes(midCs)) {
        triggeredCutscene = midCs;
        await tx
          .insert(mockCutsceneCheckpoints)
          .values({
            studentId,
            cutsceneId: midCs,
            requiredDurationSec: Math.ceil(Number(CUTSCENES[midCs].durationSec) || 1),
            status: 'STARTED',
            startedAt: now,
          })
          .onConflictDoNothing();
      }
    }
  });

  const updatedProgress = await withDbRetry(() => buildMockProgressSnapshot(studentId, batchId));

  realtimeHub.broadcastAdminEvent('mock:student_progress', {
    studentId,
    mockId,
    completedChallenges: updatedProgress.completedChallenges.length,
    correctChallenges: updatedProgress.correctChallenges.length,
    incorrectChallenges: updatedProgress.incorrectChallenges.length,
  });

  return { obstacleCleared, chapterCleared, triggeredCutscene, updatedProgress };
}

mockStudentRouter.post('/login', async (req, res) => {
  try {
    const modeSnap = await getActiveGameModeStrict();
    if (modeSnap.mode !== 'MOCK') {
      return res.status(403).json({
        error: 'Mock Practice Mode is currently disabled by the Administrator. Please use the Official Competition login.',
        activeMode: modeSnap.mode,
      });
    }

    await ensureMockSeeded();
    const mockId = String(req.body?.competitionId ?? req.body?.mockId ?? '').trim().toUpperCase();
    const accessCode = String(req.body?.accessCode ?? '').trim().toUpperCase();

    if (!mockId || !accessCode) {
      return res.status(400).json({ error: 'Mock Operator ID and Mock Access Code are required.' });
    }

    const rateKey = `mock:${mockId}`;
    if (isStudentLoginRateLimited(rateKey)) {
      return res.status(429).json({
        error: 'Too many failed Mock login attempts. Please wait a minute and try again.',
      });
    }

    const found = await withDbRetry(() =>
      db
        .select()
        .from(mockStudents)
        .where(eq(mockStudents.mockId, mockId))
        .limit(1)
    );

    if (!found.length) {
      recordStudentLoginFailure(rateKey);
      return res.status(401).json({ error: 'Invalid Mock Operator ID or Mock Access Code.' });
    }

    const student = found[0];
    if (!student.isActive) {
      return res.status(403).json({ error: 'Mock account is deactivated. Contact the Administrator.' });
    }

    if (!(await verifyAccessCodeAsync(accessCode, student.accessCodeHash))) {
      recordStudentLoginFailure(rateKey);
      return res.status(401).json({ error: 'Invalid Mock Operator ID or Mock Access Code.' });
    }

    clearStudentLoginFailures(rateKey);

    if (!student.batchId) {
      return res.status(403).json({ error: 'Mock operator is not assigned to an active Mock batch.' });
    }

    const batchRows = await withDbRetry(() =>
      db
        .select()
        .from(mockBatches)
        .where(eq(mockBatches.id, student.batchId!))
        .limit(1)
    );

    if (!batchRows.length) {
      return res.status(403).json({ error: 'Assigned Mock batch not found.' });
    }

    const batch = batchRows[0];
    if (batch.status === 'DRAFT') {
      return res.status(403).json({ error: 'Login has not been opened for this Mock batch yet.' });
    }
    if (batch.status === 'CLOSED') {
      return res.status(403).json({ error: 'This Mock practice batch has concluded.' });
    }
    if (batch.status === 'LOCKED') {
      const prior = await db
        .select({ id: mockSessions.id })
        .from(mockSessions)
        .where(eq(mockSessions.studentId, student.id))
        .limit(1);
      if (!prior.length) {
        return res.status(403).json({ error: 'Registration is locked for this Mock batch.' });
      }
    }

    const prog = await getOrCreateMockProgress(student.id, batch.id);
    const now = new Date();
    const callerRawToken = extractMockToken(req);
    const callerTokenHash = callerRawToken ? hashToken(callerRawToken) : null;
    const { rawToken, tokenHash } = generateSessionToken();
    const expiresAt = new Date(now.getTime() + 1000 * 60 * 60 * 8);
    const initialStatus = prog.completedGameAt
      ? 'COMPLETED'
      : batch.status === 'RUNNING'
        ? 'ACTIVE'
        : 'WAITING';
    const userAgentSnippet = String(req.headers['user-agent'] || '').slice(0, 180);

    const lockResult = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${student.id + 4000000})`);

      const existingActive = await tx
        .select({
          id: mockSessions.id,
          tokenHash: mockSessions.tokenHash,
        })
        .from(mockSessions)
        .where(
          and(
            eq(mockSessions.studentId, student.id),
            eq(mockSessions.connected, true),
            inArray(mockSessions.status, ['ACTIVE', 'WAITING']),
            gt(mockSessions.expiresAt, now)
          )
        );

      const conflict = existingActive.find(
        (sess) => !callerTokenHash || sess.tokenHash !== callerTokenHash
      );
      if (conflict) {
        return { blocked: true as const };
      }

      await tx
        .update(mockSessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(mockSessions.studentId, student.id), ne(mockSessions.status, 'COMPLETED')));

      await tx.insert(mockSessions).values({
        studentId: student.id,
        batchId: batch.id,
        tokenHash,
        status: initialStatus,
        connected: true,
        lastHeartbeatAt: now,
        expiresAt,
        clientMeta: { userAgent: userAgentSnippet },
      });

      return { blocked: false as const };
    });

    if (lockResult.blocked) {
      return res.status(409).json({
        error: 'This Mock Operator ID is already active on another device. Sign out there first or ask an Admin to recover the session.',
      });
    }

    if (batch.status === 'RUNNING' && !prog.completedGameAt) {
      await startMockStopwatch(student.id, batch.id, now);
    }

    const progressSnapshot = await buildMockProgressSnapshot(student.id, batch.id);
    const resultRows = await withDbRetry(() =>
      db
        .select()
        .from(mockResults)
        .where(eq(mockResults.studentId, student.id))
        .limit(1)
    );

    realtimeHub.broadcastAdminEvent('mock:student_connected', {
      studentId: student.id,
      mockId: student.mockId,
      batchId: batch.id,
    });

    setMockSessionCookie(res, rawToken);
    return res.json({
      token: rawToken,
      bootstrap: {
        mode: 'MOCK',
        totalChallenges: MOCK_TOTAL_CHALLENGES,
        student: {
          id: student.id,
          competitionId: student.mockId,
          fullName: student.fullName,
          className: student.className,
          section: student.section,
        },
        batch: serializeMockBatch(batch),
        sessionStatus: initialStatus,
        sessionExpiresAt: expiresAt.toISOString(),
        progress: progressSnapshot,
        completionRecord: resultRows.length
          ? {
              completedChallenges: resultRows[0].completedChallenges,
              correctChallenges: resultRows[0].correctChallenges,
              incorrectChallenges: resultRows[0].incorrectChallenges,
              minigameBonusPoints: resultRows[0].minigameBonusPoints ?? 0,
              officialElapsedMs: resultRows[0].officialElapsedMs,
              status: 'MOCK_RECORDED',
              recordedAt: resultRows[0].recordedAt.toISOString(),
            }
          : null,
      },
    });
  } catch (err) {
    if (err instanceof SystemModeUnavailableError || isTransientDbError(err)) {
      return res.status(503).json({ error: 'Mock server is waking up. Please retry in a moment.', retryable: true });
    }
    console.error('Mock login error:', err);
    return res.status(500).json({ error: 'Unable to authenticate in Mock Arena.' });
  }
});

mockStudentRouter.get('/session', async (req, res) => {
  try {
    const modeSnap = await getActiveGameModeStrict();
    if (modeSnap.mode !== 'MOCK') {
      return res.json({
        authenticated: false,
        modeMismatch: true,
        activeMode: modeSnap.mode,
      });
    }

    const resolved = await resolveMockStudentSession(req);
    if (!resolved.ok) {
      return res.json({
        authenticated: false,
        expired: resolved.reason === 'EXPIRED',
        reason: resolved.reason,
        error: resolved.message,
      });
    }

    const s = resolved.mockSession;
    const batchRows = await withDbRetry(() =>
      db.select().from(mockBatches).where(eq(mockBatches.id, s.batchId)).limit(1)
    );
    if (!batchRows.length) {
      return res.status(404).json({ error: 'Mock batch record not found.' });
    }
    const batch = batchRows[0];
    const now = new Date();

    let sessionStatus = s.sessionStatus;
    if (batch.status === 'RUNNING' && sessionStatus === 'WAITING') {
      sessionStatus = 'ACTIVE';
      await withDbRetry(() => db.update(mockSessions).set({ status: 'ACTIVE' }).where(eq(mockSessions.id, s.sessionId)));
    }

    if (batch.status === 'RUNNING' && sessionStatus !== 'COMPLETED') {
      await startMockStopwatch(s.studentId, s.batchId, now);
    }

    if (sessionStatus !== 'COMPLETED' && batch.status === 'CLOSED') {
      sessionStatus = 'EXPIRED';
      await withDbRetry(() => db.update(mockSessions).set({ status: 'EXPIRED' }).where(eq(mockSessions.id, s.sessionId)));
      await pauseMockStopwatch(s.studentId, now);
    }

    const progress = await buildMockProgressSnapshot(s.studentId, s.batchId);
    const resultRows = await withDbRetry(() =>
      db
        .select()
        .from(mockResults)
        .where(eq(mockResults.studentId, s.studentId))
        .limit(1)
    );

    return res.json({
      authenticated: true,
      mode: 'MOCK',
      totalChallenges: MOCK_TOTAL_CHALLENGES,
      student: {
        id: s.studentId,
        competitionId: s.mockId,
        fullName: s.fullName,
        className: s.className,
        section: s.section,
      },
      batch: serializeMockBatch(batch),
      sessionStatus,
      sessionExpiresAt: s.sessionExpiresAt,
      progress,
      completionRecord: resultRows.length
        ? {
            completedChallenges: resultRows[0].completedChallenges,
            correctChallenges: resultRows[0].correctChallenges,
            incorrectChallenges: resultRows[0].incorrectChallenges,
            minigameBonusPoints: resultRows[0].minigameBonusPoints ?? 0,
            officialElapsedMs: resultRows[0].officialElapsedMs,
            status: 'MOCK_RECORDED',
            recordedAt: resultRows[0].recordedAt.toISOString(),
          }
        : null,
    });
  } catch (err) {
    if (err instanceof SystemModeUnavailableError || isTransientDbError(err)) {
      return res.status(503).json({ error: 'Mock server reconnecting...', retryable: true });
    }
    console.error('Mock session error:', err);
    return res.status(500).json({ error: 'Failed to retrieve mock session.' });
  }
});

mockStudentRouter.post('/logout', requireMockStudent, async (req: MockStudentAuthRequest, res) => {
  try {
    const s = req.mockSession!;
    await pauseMockStopwatch(s.studentId, new Date());
    await db
      .update(mockSessions)
      .set({ status: 'REVOKED', connected: false })
      .where(eq(mockSessions.id, s.sessionId));
    res.clearCookie('cs_mock_session', MOCK_SESSION_COOKIE_OPTS as Record<string, unknown>);
    return res.json({ ok: true });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Mock logout error:', err);
    return res.status(500).json({ error: 'Mock logout failed.' });
  }
});

mockStudentRouter.get('/events', requireMockStudent, (req: MockStudentAuthRequest, res) => {
  const s = req.mockSession!;
  realtimeHub.register(res, 'MOCK_BATCH', s.batchId, s.studentId);
});

mockStudentRouter.get('/challenges/:id', requireMockStudent, async (req: MockStudentAuthRequest, res) => {
  try {
    const s = req.mockSession!;
    const challengeId = String(req.params.id).toUpperCase();
    const shuffled = getShuffledMockChallengeForStudent(s.studentId, challengeId);
    if (!shuffled) {
      return res.status(404).json({ error: 'Mock station not found.' });
    }
    const def = shuffled.effectiveDef;

    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Mock practice batch is not active.' });
    }

    const progress = await buildMockProgressSnapshot(s.studentId, s.batchId);
    if (progress.proctorLocked) {
      return res.status(423).json({ error: MOCK_PROCTOR_LOCK_MESSAGE, proctorLocked: true });
    }

    if (!progress.completedCutscenes.includes('MCS01')) {
      return res.status(403).json({ error: 'Mock orientation briefing must finish first.' });
    }

    if (def.obstacleNumber > 1 && !progress.completedObstacles.includes(def.obstacleNumber - 1)) {
      return res.status(403).json({ error: 'Previous training bulkhead is still sealed.' });
    }

    const priorAttempts = await withDbRetry(() =>
      db
        .select({ id: mockAttempts.id, isCorrect: mockAttempts.isCorrect })
        .from(mockAttempts)
        .where(and(eq(mockAttempts.studentId, s.studentId), eq(mockAttempts.challengeId, def.id)))
    );

    return res.json({
      challenge: toPublicChallenge(def),
      alreadySolved: progress.completedChallenges.includes(def.id),
      outcome: progress.challengeOutcomes[def.id] || null,
      attemptsOnChallenge: priorAttempts.filter((a) => !a.isCorrect).length,
      maxAttempts: getChallengeMaxAttempts(def),
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Mock get challenge error:', err);
    return res.status(500).json({ error: 'Failed to load mock station.' });
  }
});

mockStudentRouter.post('/challenges/:id/submit', requireMockStudent, async (req: MockStudentAuthRequest, res) => {
  try {
    const s = req.mockSession!;
    const challengeId = String(req.params.id).toUpperCase();
    const shuffled = getShuffledMockChallengeForStudent(s.studentId, challengeId);
    if (!shuffled) {
      return res.status(404).json({ error: 'Mock station not found.' });
    }
    const def = shuffled.effectiveDef;

    if (!checkSubmissionRateLimit(s.studentId + 4000000)) {
      return res.status(429).json({
        accepted: false,
        message: 'Rate limit exceeded. Wait a few seconds before submitting again.',
      });
    }

    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Mock batch is not active.' });
    }

    return await withMockChallengeLock(s.studentId, async () => {
      const progress = await buildMockProgressSnapshot(s.studentId, s.batchId);
      if (progress.proctorLocked) {
        return res.status(423).json({ error: MOCK_PROCTOR_LOCK_MESSAGE, proctorLocked: true });
      }
      if (!progress.completedCutscenes.includes('MCS01')) {
        return res.status(403).json({ error: 'Mock briefing must complete first.' });
      }
      if (def.obstacleNumber > 1 && !progress.completedObstacles.includes(def.obstacleNumber - 1)) {
        return res.status(403).json({ error: 'Previous training chamber must be cleared first.' });
      }
      if (def.id === 'M20' && progress.completedChallenges.length < MOCK_TOTAL_CHALLENGES - 1) {
        return res.status(403).json({
          error: `Resolve all ${MOCK_TOTAL_CHALLENGES - 1} prior mock stations before activating the Mock Simulation Ring (M20).`,
        });
      }

      if (progress.completedChallenges.includes(def.id)) {
        const existingOutcome = progress.challengeOutcomes[def.id] || 'CORRECT';
        return res.json({
          accepted: existingOutcome === 'CORRECT',
          alreadySolved: true,
          lockedIncorrect: existingOutcome === 'INCORRECT',
          outcome: existingOutcome,
          environmentEffect: def.environmentEffect,
          progress,
        });
      }

      const now = new Date();
      const payload = (req.body?.payload || {}) as Record<string, unknown>;
      const isCorrect = validateChallengeSubmission(def.validationRule, payload);

      await db.insert(mockAttempts).values({
        studentId: s.studentId,
        sessionId: s.sessionId,
        challengeId: def.id,
        submittedPayload: payload,
        isCorrect,
      });

      if (!isCorrect) {
        await db
          .update(mockPlayerProgress)
          .set({
            incorrectSubmissionsCount: sql`${mockPlayerProgress.incorrectSubmissionsCount} + 1`,
            updatedAt: now,
          })
          .where(eq(mockPlayerProgress.studentId, s.studentId));

        const wrongAttempts = await db
          .select({ id: mockAttempts.id })
          .from(mockAttempts)
          .where(
            and(
              eq(mockAttempts.studentId, s.studentId),
              eq(mockAttempts.challengeId, def.id),
              eq(mockAttempts.isCorrect, false)
            )
          );

        const maxAttempts = getChallengeMaxAttempts(def);
        if (maxAttempts !== null && wrongAttempts.length >= maxAttempts) {
          const { obstacleCleared, chapterCleared, triggeredCutscene, updatedProgress } =
            await resolveMockChallengeCompletion({
              studentId: s.studentId,
              mockId: s.mockId,
              batchId: s.batchId,
              def,
              outcome: 'INCORRECT',
              progress,
              now,
            });

          return res.json({
            accepted: false,
            lockedIncorrect: true,
            outcome: 'INCORRECT',
            attemptsOnChallenge: wrongAttempts.length,
            maxAttempts,
            environmentEffect: def.environmentEffect,
            obstacleCleared,
            chapterCleared,
            triggeredCutscene,
            evidenceAdded: def.evidenceReward || null,
            progress: updatedProgress,
            message: 'Incorrect choice — single-attempt station locked as Incorrect. Proceed to the next console.',
          });
        }

        return res.json({
          accepted: false,
          attemptsOnChallenge: wrongAttempts.length,
          maxAttempts,
          canMarkIncorrect: true,
          message: 'Incorrect sequence. Retry, or choose "Mark Incorrect & Continue" to move forward.',
        });
      }

      const { obstacleCleared, chapterCleared, triggeredCutscene, updatedProgress } =
        await resolveMockChallengeCompletion({
          studentId: s.studentId,
          mockId: s.mockId,
          batchId: s.batchId,
          def,
          outcome: 'CORRECT',
          progress,
          now,
        });

      return res.json({
        accepted: true,
        outcome: 'CORRECT',
        environmentEffect: def.environmentEffect,
        obstacleCleared,
        chapterCleared,
        triggeredCutscene,
        evidenceAdded: def.evidenceReward || null,
        progress: updatedProgress,
      });
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry your submission.' });
    }
    console.error('Mock submit error:', err);
    return res.status(500).json({ error: 'Mock submission processing error.' });
  }
});

mockStudentRouter.post('/challenges/:id/bypass', requireMockStudent, async (req: MockStudentAuthRequest, res) => {
  try {
    const s = req.mockSession!;
    const challengeId = String(req.params.id).toUpperCase();
    const shuffled = getShuffledMockChallengeForStudent(s.studentId, challengeId);
    if (!shuffled) {
      return res.status(404).json({ error: 'Mock station not found.' });
    }
    const def = shuffled.effectiveDef;

    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Mock batch is not active.' });
    }

    return await withMockChallengeLock(s.studentId, async () => {
      const progress = await buildMockProgressSnapshot(s.studentId, s.batchId);
      if (progress.proctorLocked) {
        return res.status(423).json({ error: MOCK_PROCTOR_LOCK_MESSAGE, proctorLocked: true });
      }
      if (!progress.completedCutscenes.includes('MCS01')) {
        return res.status(403).json({ error: 'Mock briefing must complete first.' });
      }
      if (def.obstacleNumber > 1 && !progress.completedObstacles.includes(def.obstacleNumber - 1)) {
        return res.status(403).json({ error: 'Previous training chamber must be cleared first.' });
      }
      if (def.id === 'M20' && progress.completedChallenges.length < MOCK_TOTAL_CHALLENGES - 1) {
        return res.status(403).json({
          error: `Resolve all ${MOCK_TOTAL_CHALLENGES - 1} prior mock stations before concluding M20.`,
        });
      }

      if (progress.completedChallenges.includes(def.id)) {
        return res.json({
          bypassed: true,
          outcome: progress.challengeOutcomes[def.id] || 'INCORRECT',
          environmentEffect: def.environmentEffect,
          progress,
        });
      }

      const priorAttempts = await db
        .select({ id: mockAttempts.id })
        .from(mockAttempts)
        .where(and(eq(mockAttempts.studentId, s.studentId), eq(mockAttempts.challengeId, def.id)));

      if (priorAttempts.length < 1) {
        return res.status(400).json({
          error: 'Submit at least one attempt before marking this mock station Incorrect.',
        });
      }

      const { obstacleCleared, chapterCleared, triggeredCutscene, updatedProgress } =
        await resolveMockChallengeCompletion({
          studentId: s.studentId,
          mockId: s.mockId,
          batchId: s.batchId,
          def,
          outcome: 'INCORRECT',
          progress,
          now: new Date(),
        });

      return res.json({
        bypassed: true,
        outcome: 'INCORRECT',
        environmentEffect: def.environmentEffect,
        obstacleCleared,
        chapterCleared,
        triggeredCutscene,
        evidenceAdded: def.evidenceReward || null,
        progress: updatedProgress,
      });
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Mock bypass error:', err);
    return res.status(500).json({ error: 'Could not mark mock station incorrect.' });
  }
});

mockStudentRouter.post('/checkpoint', requireMockStudent, async (req: MockStudentAuthRequest, res) => {
  try {
    const s = req.mockSession!;
    const rawPosX = Number(req.body?.posX);
    const rawPosY = Number(req.body?.posY);
    const posX = Number.isFinite(rawPosX) ? Math.max(60, Math.min(1540, Math.round(rawPosX))) : 170;
    const posY = Number.isFinite(rawPosY) ? Math.max(60, Math.min(900, Math.round(rawPosY))) : 310;
    const rawRoomId = typeof req.body?.roomId === 'string' ? req.body.roomId.trim().slice(0, 64) : null;
    const roomId = rawRoomId && VALID_MOCK_ROOM_IDS.has(rawRoomId) ? rawRoomId : null;

    const prog = await getOrCreateMockProgress(s.studentId, s.batchId);
    const rooms = Array.isArray(prog.discoveredRooms) ? [...(prog.discoveredRooms as string[])] : [];
    if (roomId && !rooms.includes(roomId) && rooms.length < 20) rooms.push(roomId);

    await withDbRetry(() =>
      db
        .update(mockPlayerProgress)
        .set({ posX, posY, discoveredRooms: rooms, updatedAt: new Date() })
        .where(eq(mockPlayerProgress.studentId, s.studentId))
    );

    return res.json({ ok: true, discoveredRooms: rooms });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting.' });
    }
    console.error('Mock checkpoint error:', err);
    return res.status(500).json({ error: 'Failed to save mock position.' });
  }
});

mockStudentRouter.post('/gate-minigame/complete', requireMockStudent, async (req: MockStudentAuthRequest, res) => {
  try {
    const s = req.mockSession!;
    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Mock batch is not active.' });
    }
    const gateId = String(req.body?.gateId ?? '').trim().toUpperCase();
    const rawAttempts = Number(req.body?.attempts ?? 1);
    const attemptsCount = Number.isFinite(rawAttempts)
      ? Math.max(1, Math.min(20, Math.round(rawAttempts)))
      : 1;
    const usedOverride = Boolean(req.body?.usedOverride);

    const gate = getGateMinigameById(gateId);
    if (!gate || gate.mode !== 'MOCK') {
      return res.status(400).json({ error: 'Unknown mock gate minigame.' });
    }

    const progress = await buildMockProgressSnapshot(s.studentId, s.batchId);
    if (progress.proctorLocked) {
      return res.status(423).json({ error: MOCK_PROCTOR_LOCK_MESSAGE, proctorLocked: true });
    }

    if (!progress.completedObstacles.includes(gate.requiredObstacle)) {
      return res.status(403).json({ error: 'Complete all 5 stations in this chamber before breaching the gate.' });
    }

    const clearedCleanly = !usedOverride && attemptsCount <= 1;
    const bonusPoints = usedOverride
      ? GATE_REWARD_CONFIG.OVERRIDE_POINTS
      : clearedCleanly
        ? GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_POINTS
        : GATE_REWARD_CONFIG.RETRY_CLEAR_POINTS;
    const batteryBoostPct = usedOverride
      ? GATE_REWARD_CONFIG.OVERRIDE_BATTERY_PCT
      : clearedCleanly
        ? GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_BATTERY_PCT
        : GATE_REWARD_CONFIG.RETRY_CLEAR_BATTERY_PCT;
    const batteryBoostDeltaMs = batteryPctToMs(batteryBoostPct);

    const now = new Date();
    const txOutcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${s.studentId + 16000000})`);
      const rows = await tx
        .select()
        .from(mockPlayerProgress)
        .where(eq(mockPlayerProgress.studentId, s.studentId))
        .limit(1);
      const row = rows[0];
      if (!row) {
        return { alreadyCleared: true, nextBonusPoints: 0 };
      }

      const existingList = Array.isArray(row.completedGateMinigames)
        ? ([...(row.completedGateMinigames as GateMinigameCompletionRecord[])])
        : [];
      if (existingList.some((g) => g.gateId === gate.id)) {
        return { alreadyCleared: true, nextBonusPoints: row.minigameBonusPoints ?? 0 };
      }

      const record: GateMinigameCompletionRecord = {
        gateId: gate.id,
        minigameType: gate.minigameType,
        clearedCleanly,
        usedOverride,
        attempts: attemptsCount,
        bonusPoints,
        batteryBoostPct,
        completedAt: now.toISOString(),
      };

      const nextCompleted = [...existingList, record];
      const nextBonusPoints = (row.minigameBonusPoints ?? 0) + bonusPoints;
      const nextBatteryBonusMs = (row.batteryBonusMs ?? 0) + batteryBoostDeltaMs;
      const existingUnlocked = Array.isArray(row.unlockedPathways) ? (row.unlockedPathways as string[]) : [];
      const nextUnlocked = Array.from(new Set([...existingUnlocked, `gate_${gate.id}`]));

      await tx
        .update(mockPlayerProgress)
        .set({
          completedGateMinigames: nextCompleted,
          minigameBonusPoints: nextBonusPoints,
          batteryBonusMs: nextBatteryBonusMs,
          unlockedPathways: nextUnlocked,
          updatedAt: now,
        })
        .where(eq(mockPlayerProgress.studentId, s.studentId));

      return { alreadyCleared: false, nextBonusPoints };
    });

    const updated = await buildMockProgressSnapshot(s.studentId, s.batchId);
    if (txOutcome.alreadyCleared) {
      return res.json({
        ok: true,
        alreadyCleared: true,
        reward: {
          bonusPoints: 0,
          batteryBoostPct: 0,
          totalBonusPoints: txOutcome.nextBonusPoints,
        },
        progress: updated,
      });
    }

    realtimeHub.broadcastAdminEvent('mock:student_progress', {
      studentId: s.studentId,
      mockId: s.mockId,
      completedChallenges: updated.completedChallenges.length,
      correctChallenges: updated.correctChallenges.length,
      incorrectChallenges: updated.incorrectChallenges.length,
      minigameBonusPoints: updated.minigameBonusPoints ?? 0,
    });

    return res.json({
      ok: true,
      alreadyCleared: false,
      reward: {
        bonusPoints,
        batteryBoostPct,
        totalBonusPoints: txOutcome.nextBonusPoints,
      },
      progress: updated,
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Mock gate minigame complete error:', err);
    return res.status(500).json({ error: 'Could not record mock gate breach.' });
  }
});

mockStudentRouter.post('/cutscene/start', requireMockStudent, async (req: MockStudentAuthRequest, res) => {
  try {
    const s = req.mockSession!;
    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Mock batch is not active.' });
    }
    const cutsceneId = String(req.body?.cutsceneId ?? '').toUpperCase() as keyof typeof CUTSCENES;
    if (!MOCK_CUTSCENE_SEQUENCE.includes(cutsceneId)) {
      return res.status(400).json({ error: 'Unknown mock cutscene.' });
    }
    const progressSnap = await buildMockProgressSnapshot(s.studentId, s.batchId);
    if (progressSnap.proctorLocked) {
      return res.status(423).json({
        error: MOCK_PROCTOR_LOCK_MESSAGE,
        proctorLocked: true,
        code: 'PROCTOR_LOCKED',
      });
    }
    const eligibility = checkMockCutsceneEligibility(cutsceneId, progressSnap);
    if (!eligibility.allowed) {
      return res.status(403).json({ error: eligibility.reason || 'Mock cutscene prerequisites not met.' });
    }

    const def = CUTSCENES[cutsceneId];
    const now = new Date();
    await startMockStopwatch(s.studentId, s.batchId, now);

    await db
      .insert(mockCutsceneCheckpoints)
      .values({
        studentId: s.studentId,
        cutsceneId,
        requiredDurationSec: Math.ceil(Number(def.durationSec) || 1),
        status: 'STARTED',
        startedAt: now,
      })
      .onConflictDoNothing();

    const rows = await db
      .select()
      .from(mockCutsceneCheckpoints)
      .where(
        and(
          eq(mockCutsceneCheckpoints.studentId, s.studentId),
          eq(mockCutsceneCheckpoints.cutsceneId, cutsceneId)
        )
      )
      .limit(1);

    return res.json({
      cutsceneId,
      startedAt: rows[0].startedAt.toISOString(),
      requiredDurationSec: rows[0].requiredDurationSec,
      status: rows[0].status,
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Mock cutscene start error:', err);
    return res.status(500).json({ error: 'Could not start mock cutscene.' });
  }
});

mockStudentRouter.post('/cutscene/complete', requireMockStudent, async (req: MockStudentAuthRequest, res) => {
  try {
    const s = req.mockSession!;
    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Mock batch is not active.' });
    }
    const cutsceneId = String(req.body?.cutsceneId ?? '').toUpperCase() as keyof typeof CUTSCENES;
    if (!MOCK_CUTSCENE_SEQUENCE.includes(cutsceneId)) {
      return res.status(400).json({ error: 'Unknown mock cutscene.' });
    }
    const def = CUTSCENES[cutsceneId];

    const progressSnap = await buildMockProgressSnapshot(s.studentId, s.batchId);
    if (progressSnap.proctorLocked) {
      return res.status(423).json({ error: MOCK_PROCTOR_LOCK_MESSAGE, code: 'PROCTOR_LOCKED' });
    }

    const eligibility = checkMockCutsceneEligibility(cutsceneId, progressSnap);
    if (!eligibility.allowed) {
      return res.status(403).json({ error: eligibility.reason || 'Mock cutscene prerequisites not met.' });
    }

    const rows = await db
      .select()
      .from(mockCutsceneCheckpoints)
      .where(
        and(
          eq(mockCutsceneCheckpoints.studentId, s.studentId),
          eq(mockCutsceneCheckpoints.cutsceneId, cutsceneId)
        )
      )
      .limit(1);

    if (!rows.length) {
      return res.status(403).json({ error: 'Mock cutscene was not started.' });
    }

    const checkpoint = rows[0];
    const now = new Date();
    if (checkpoint.status !== 'COMPLETED') {
      const elapsedSec = (now.getTime() - checkpoint.startedAt.getTime()) / 1000;
      const minPlaybackSec = Math.min(5, Math.max(2, def.beats.length));
      if (elapsedSec < minPlaybackSec) {
        return res.status(403).json({
          error: 'Wait for the briefing to finish before continuing.',
          remainingSeconds: Math.ceil(minPlaybackSec - elapsedSec),
        });
      }

      await db
        .update(mockCutsceneCheckpoints)
        .set({ status: 'COMPLETED', completedAt: now })
        .where(eq(mockCutsceneCheckpoints.id, checkpoint.id));
    }

    let completionRecord = null;
    if (cutsceneId === 'MCS02') {
      const rec = await recordMockCompletion(s.studentId, s.batchId);
      await db.update(mockSessions).set({ status: 'COMPLETED' }).where(eq(mockSessions.id, s.sessionId));
      if (rec) {
        completionRecord = {
          completedChallenges: rec.completedChallenges,
          correctChallenges: rec.correctChallenges,
          incorrectChallenges: rec.incorrectChallenges,
          minigameBonusPoints: rec.minigameBonusPoints ?? 0,
          officialElapsedMs: rec.officialElapsedMs,
          status: 'MOCK_RECORDED',
          recordedAt: rec.recordedAt.toISOString(),
        };
      }
      realtimeHub.broadcastAdminEvent('mock:student_completed', {
        studentId: s.studentId,
        mockId: s.mockId,
        batchId: s.batchId,
      });
    }

    const progress = await buildMockProgressSnapshot(s.studentId, s.batchId);
    return res.json({ ok: true, progress, completionRecord });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Mock cutscene complete error:', err);
    return res.status(500).json({ error: 'Failed to complete mock cutscene.' });
  }
});

mockStudentRouter.post('/proctor/violation', requireMockStudent, async (req: MockStudentAuthRequest, res) => {
  try {
    const s = req.mockSession!;
    if (s.batchStatus !== 'RUNNING') {
      return res.json({ ok: true, ignored: true });
    }

    const rawReason = String(req.body?.reason ?? 'TAB_SWITCH').trim().toUpperCase() as ProctorViolationReason;
    const reason: ProctorViolationReason = ALLOWED_PROCTOR_REASONS.has(rawReason) ? rawReason : 'TAB_SWITCH';
    const rawDetail = typeof req.body?.detail === 'string' ? req.body.detail : '';
    const detail = rawDetail.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
    const reasonLabel = PROCTOR_REASON_LABELS[reason];
    const summaryText = detail ? `${reasonLabel} (${detail})` : reasonLabel;

    const existing = await getOrCreateMockProgress(s.studentId, s.batchId);
    if (existing.completedGameAt) {
      return res.json({ ok: true, ignored: true });
    }

    if (existing.proctorLocked) {
      const snap = await buildMockProgressSnapshot(s.studentId, s.batchId);
      return res.json({
        ok: true,
        deduped: true,
        warningsCount: snap.proctorWarningsCount,
        maxWarnings: PROCTOR_MAX_WARNINGS,
        locked: true,
        lastViolation: snap.proctorLastViolation,
        progress: snap,
      });
    }

    const nowMs = Date.now();
    const lastMs = lastMockProctorViolationAt.get(s.studentId) ?? 0;
    if (nowMs - lastMs < 3000) {
      const snap = await buildMockProgressSnapshot(s.studentId, s.batchId);
      return res.json({
        ok: true,
        deduped: true,
        warningsCount: snap.proctorWarningsCount,
        maxWarnings: PROCTOR_MAX_WARNINGS,
        locked: snap.proctorLocked,
        lastViolation: snap.proctorLastViolation,
        progress: snap,
      });
    }
    if (lastMockProctorViolationAt.size > 500) {
      for (const [key, ts] of lastMockProctorViolationAt.entries()) {
        if (nowMs - ts > 15_000) lastMockProctorViolationAt.delete(key);
      }
    }
    lastMockProctorViolationAt.set(s.studentId, nowMs);

    const now = new Date(nowMs);
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${s.studentId + 12000000})`);
      const rows = await tx
        .select()
        .from(mockPlayerProgress)
        .where(eq(mockPlayerProgress.studentId, s.studentId))
        .limit(1);
      const prog = rows[0];
      if (!prog || prog.completedGameAt) {
        return { warningsCount: prog?.proctorWarningsCount ?? 0, locked: Boolean(prog?.proctorLocked), changed: false };
      }
      if (prog.proctorLocked) {
        return { warningsCount: prog.proctorWarningsCount, locked: true, changed: false };
      }
      const nextWarnings = (prog.proctorWarningsCount ?? 0) + 1;
      const nowLocked = nextWarnings > PROCTOR_MAX_WARNINGS;

      await tx
        .update(mockPlayerProgress)
        .set({
          proctorWarningsCount: nextWarnings,
          proctorLocked: nowLocked,
          proctorLockedAt: nowLocked ? now : prog.proctorLockedAt,
          proctorLastViolation: summaryText,
          updatedAt: now,
        })
        .where(eq(mockPlayerProgress.studentId, s.studentId));

      return { warningsCount: nextWarnings, locked: nowLocked, changed: true };
    });

    if (result.changed) {
      await logAudit({
        actorType: 'STUDENT',
        actorId: s.mockId,
        action: result.locked ? 'MOCK_PROCTOR_LOCKED' : 'MOCK_PROCTOR_WARNING',
        targetType: 'MOCK_STUDENT',
        targetId: String(s.studentId),
        details: { reason, summary: summaryText, warningsCount: result.warningsCount, locked: result.locked },
      });

      realtimeHub.broadcastAdminEvent('mock:proctor_alert', {
        studentId: s.studentId,
        mockId: s.mockId,
        competitionId: s.mockId,
        fullName: s.fullName,
        batchId: s.batchId,
        reason,
        reasonLabel,
        summary: summaryText,
        warningsCount: result.warningsCount,
        maxWarnings: PROCTOR_MAX_WARNINGS,
        locked: result.locked,
        ts: now.toISOString(),
      });
    }

    const updatedProgress = await buildMockProgressSnapshot(s.studentId, s.batchId);
    return res.json({
      ok: true,
      warningsCount: result.warningsCount,
      maxWarnings: PROCTOR_MAX_WARNINGS,
      locked: result.locked,
      lastViolation: summaryText,
      progress: updatedProgress,
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Mock proctor violation error:', err);
    return res.status(500).json({ error: 'Failed to record mock proctor alert.' });
  }
});
