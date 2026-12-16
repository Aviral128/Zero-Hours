import { Router } from 'express';
import { eq, and, ne, gt, inArray, sql } from 'drizzle-orm';
import { db, isTransientDbError, withDbRetry } from '../../db/index.ts';
import {
  attempts,
  batches,
  challengeCompletions,
  chapterCompletions,
  competitionResults,
  cutsceneCheckpoints,
  evidenceInventory,
  obstacleCompletions,
  playerProgress,
  sessions,
  students,
} from '../../db/schema.ts';
import {
  checkSubmissionRateLimit,
  clearStudentLoginFailures,
  extractBearerToken,
  generateSessionToken,
  hashToken,
  isStudentLoginRateLimited,
  recordStudentLoginFailure,
  requireStudent,
  resolveStudentSession,
  verifyAccessCodeAsync,
  type StudentAuthRequest,
} from '../auth.ts';
import {
  buildProgressSnapshot,
  ensureChallengesSeeded,
  getOrCreateProgress,
  logAudit,
  pauseStudentStopwatch,
  recordOfficialCompletion,
  serializeBatch,
  startStudentStopwatch,
} from '../competition.ts';
import { toPublicChallenge, type ServerChallengeDef } from '../puzzles/catalog.ts';
import { getShuffledChallengeForStudent } from '../puzzles/shuffle.ts';
import { validateChallengeSubmission } from '../puzzles/validators.ts';
import { getChallengeMaxAttempts } from '../../shared/challengeRules.ts';
import { CUTSCENES, getCutsceneForChapterStart, getMidCutsceneForObstacle } from '../../shared/cutscenes.ts';
import {
  GATE_REWARD_CONFIG,
  batteryPctToMs,
  getGateForChapterTransition,
  getGateMinigameById,
} from '../../shared/gateMinigames.ts';
import {
  CHALLENGES_PER_CHAPTER,
  CHALLENGES_PER_OBSTACLE,
  MOCK_TOTAL_CHALLENGES,
  PROCTOR_MAX_WARNINGS,
  TOTAL_CHALLENGES,
  type ChallengeOutcome,
  type GateMinigameCompletionRecord,
  type ProctorViolationReason,
  type StudentProgressSnapshot,
} from '../../shared/types.ts';
import { SECTOR_BY_CHAPTER, WORLD_MAPS } from '../../shared/worldMaps.ts';
import { realtimeHub } from '../realtime.ts';
import { getActiveGameModeStrict, SystemModeUnavailableError } from '../systemMode.ts';
import { checkRealCutsceneEligibility } from '../cutsceneGuards.ts';

export const studentRouter = Router();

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
  WINDOW_MINIMIZE: 'Minimized or left competition window',
  FULLSCREEN_EXIT: 'Exited mandatory fullscreen mode',
  NEW_TAB_SHORTCUT: 'Attempted to open a new browser tab/window',
  WINDOW_BLUR: 'Switched focus away from competition window',
  DEVTOOLS_ATTEMPT: 'Attempted to open Browser Inspect / DevTools or View Source',
};

const PROCTOR_LOCK_MESSAGE =
  'Workstation locked after exceeding 2 proctoring warnings. An Administrator must unlock your session from the Admin Panel.';

// 3-second server-side debounce prevents simultaneous blur + visibilitychange + fullscreenchange from double-counting
const lastProctorViolationAt = new Map<number, number>();

// Per-student serialization queue prevents parallel submit/bypass requests from racing past single-attempt lock
const studentChallengeLocks = new Map<number, Promise<void>>();
async function withStudentChallengeLock<T>(studentId: number, fn: () => Promise<T>): Promise<T> {
  const prev = studentChallengeLocks.get(studentId) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  studentChallengeLocks.set(studentId, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (studentChallengeLocks.get(studentId) === chained) {
      studentChallengeLocks.delete(studentId);
    }
  }
}

const SESSION_COOKIE_OPTS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none',
  partitioned: true,
  path: '/',
} as const;

const VALID_OFFICIAL_ROOM_IDS = new Set<string>(
  Object.values(WORLD_MAPS)
    .filter((sector) => sector.sectorId !== 'MOCK_TRAINING_SECTOR')
    .flatMap((sector) => sector.rooms.map((r) => r.id))
);

function setSessionCookie(
  res: Parameters<typeof studentRouter.post>[1] extends (req: never, res: infer R, ...args: never[]) => unknown ? R : never,
  rawToken: string
) {
  res.cookie('cs_session', rawToken, {
    ...SESSION_COOKIE_OPTS,
    maxAge: 1000 * 60 * 60 * 12,
  } as Record<string, unknown>);
}

async function resolveChallengeCompletion(params: {
  studentId: number;
  competitionId: string;
  batchId: number;
  def: ServerChallengeDef;
  outcome: ChallengeOutcome;
  progress: StudentProgressSnapshot;
  now: Date;
}) {
  const { studentId, competitionId, batchId, def, outcome, progress, now } = params;
  let obstacleCleared = false;
  let chapterCleared = false;
  let triggeredCutscene: string | null = null;

  await db.transaction(async (tx) => {
    const priorAttempts = await tx
      .select({ id: attempts.id })
      .from(attempts)
      .where(and(eq(attempts.studentId, studentId), eq(attempts.challengeId, def.id)));

    await tx
      .insert(challengeCompletions)
      .values({
        studentId,
        challengeId: def.id,
        outcome,
        attemptsCount: Math.max(1, priorAttempts.length),
        completedAt: now,
      })
      .onConflictDoNothing();

    // Always grant story/protocol evidence reward upon station resolution so students never soft-lock on Q100
    if (def.evidenceReward) {
      await tx
        .insert(evidenceInventory)
        .values({
          studentId,
          itemKey: def.evidenceReward.itemKey,
          title: def.evidenceReward.title,
          category: def.evidenceReward.category,
          content: def.evidenceReward.content,
          chapterNumber: def.chapterNumber,
          collectedAt: now,
        })
        .onConflictDoNothing();
    }

    const allSolved = await tx
      .select({
        challengeId: challengeCompletions.challengeId,
        outcome: challengeCompletions.outcome,
      })
      .from(challengeCompletions)
      .where(eq(challengeCompletions.studentId, studentId));

    const solvedSet = new Set(allSolved.map((r) => r.challengeId));
    const correctCount = allSolved.filter((r) => r.outcome !== 'INCORRECT').length;
    const incorrectCount = allSolved.filter((r) => r.outcome === 'INCORRECT').length;

    // Check obstacle completion (5 stations per obstacle)
    const obsStart = (def.obstacleNumber - 1) * CHALLENGES_PER_OBSTACLE + 1;
    const obsIds = Array.from({ length: CHALLENGES_PER_OBSTACLE }, (_, i) =>
      `Q${String(obsStart + i).padStart(2, '0')}`
    );
    if (obsIds.every((id) => solvedSet.has(id))) {
      obstacleCleared = true;
      await tx
        .insert(obstacleCompletions)
        .values({
          studentId,
          obstacleNumber: def.obstacleNumber,
          completedAt: now,
        })
        .onConflictDoNothing();
    }

    // Check chapter completion (4 obstacles = 20 stations per chapter)
    const chapStart = (def.chapterNumber - 1) * CHALLENGES_PER_CHAPTER + 1;
    const chapIds = Array.from({ length: CHALLENGES_PER_CHAPTER }, (_, i) =>
      `Q${String(chapStart + i).padStart(2, '0')}`
    );
    if (chapIds.every((id) => solvedSet.has(id))) {
      chapterCleared = true;
      await tx
        .insert(chapterCompletions)
        .values({
          studentId,
          chapterNumber: def.chapterNumber,
          completedAt: now,
        })
        .onConflictDoNothing();
    }

    const nextRepaired = Array.from(new Set([...progress.repairedMachinery, def.environmentEffect]));
    const nextUnlocked = obstacleCleared
      ? Array.from(new Set([...progress.unlockedPathways, `obstacle_${def.obstacleNumber}`]))
      : progress.unlockedPathways;
    const nextObs = Math.min(
      20,
      Math.max(progress.currentObstacle, obstacleCleared ? def.obstacleNumber + 1 : def.obstacleNumber)
    );

    await tx
      .update(playerProgress)
      .set({
        completedChallengesCount: solvedSet.size,
        correctChallengesCount: correctCount,
        incorrectChallengesCount: incorrectCount,
        currentObstacle: nextObs,
        repairedMachinery: nextRepaired,
        unlockedPathways: nextUnlocked,
        updatedAt: now,
      })
      .where(eq(playerProgress.studentId, studentId));

    if (solvedSet.size >= TOTAL_CHALLENGES) {
      triggeredCutscene = 'CS06';
      await tx
        .insert(cutsceneCheckpoints)
        .values({
          studentId,
          cutsceneId: 'CS06',
          requiredDurationSec: Math.ceil(Number(CUTSCENES.CS06.durationSec) || 1),
          status: 'STARTED',
          startedAt: now,
        })
        .onConflictDoNothing();
    } else if (obstacleCleared) {
      const midCs = getMidCutsceneForObstacle(def.obstacleNumber, false);
      if (midCs && !progress.completedCutscenes.includes(midCs)) {
        triggeredCutscene = midCs;
        await tx
          .insert(cutsceneCheckpoints)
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

  const updatedProgress = await withDbRetry(() => buildProgressSnapshot(studentId, batchId));

  realtimeHub.broadcastAdminEvent('student:progress', {
    studentId,
    competitionId,
    completedChallenges: updatedProgress.completedChallenges.length,
    correctChallenges: updatedProgress.correctChallenges.length,
    incorrectChallenges: updatedProgress.incorrectChallenges.length,
    currentChapter: updatedProgress.currentChapter,
  });

  return { obstacleCleared, chapterCleared, triggeredCutscene, updatedProgress };
}

studentRouter.post('/login', async (req, res) => {
  try {
    const modeSnap = await getActiveGameModeStrict();
    if (modeSnap.mode !== 'REAL') {
      return res.status(403).json({
        error: `System is currently in Mock Practice Mode (${MOCK_TOTAL_CHALLENGES} Stations). Please sign in using your Mock Operator ID.`,
        activeMode: modeSnap.mode,
      });
    }
    await ensureChallengesSeeded();
    const competitionId = String(req.body?.competitionId ?? '').trim().toUpperCase();
    const accessCode = String(req.body?.accessCode ?? '').trim().toUpperCase();

    if (!competitionId || !accessCode) {
      return res.status(400).json({ error: 'Competition ID and Access Code are required.' });
    }

    if (isStudentLoginRateLimited(competitionId)) {
      return res.status(429).json({
        error: 'Too many failed login attempts for this Competition ID. Please wait a minute and try again.',
      });
    }

    const found = await withDbRetry(() =>
      db
        .select()
        .from(students)
        .where(eq(students.competitionId, competitionId))
        .limit(1)
    );

    if (!found.length) {
      recordStudentLoginFailure(competitionId);
      return res.status(401).json({ error: 'Invalid Competition ID or Access Code.' });
    }

    const student = found[0];
    if (!student.isActive) {
      return res.status(403).json({ error: 'Operator account is deactivated. Contact your batch administrator.' });
    }

    if (!(await verifyAccessCodeAsync(accessCode, student.accessCodeHash))) {
      recordStudentLoginFailure(competitionId);
      await logAudit({
        actorType: 'STUDENT',
        actorId: competitionId,
        action: 'LOGIN_FAILED',
        targetType: 'STUDENT',
        targetId: String(student.id),
      });
      return res.status(401).json({ error: 'Invalid Competition ID or Access Code.' });
    }

    clearStudentLoginFailures(competitionId);

    if (!student.batchId) {
      return res.status(403).json({ error: 'Operator is not assigned to an active batch.' });
    }

    const batchRows = await withDbRetry(() =>
      db
        .select()
        .from(batches)
        .where(eq(batches.id, student.batchId!))
        .limit(1)
    );

    if (!batchRows.length) {
      return res.status(403).json({ error: 'Assigned batch not found.' });
    }

    const batch = batchRows[0];
    if (batch.status === 'DRAFT') {
      return res.status(403).json({ error: 'Login has not been opened for your batch yet.' });
    }
    if (batch.status === 'CLOSED') {
      return res.status(403).json({ error: 'Your assigned batch has already concluded.' });
    }
    if (batch.status === 'LOCKED') {
      const prior = await db
        .select({ id: sessions.id })
        .from(sessions)
        .where(eq(sessions.studentId, student.id))
        .limit(1);
      if (!prior.length) {
        return res.status(403).json({ error: 'Registration is locked for this batch.' });
      }
    }

    const prog = await getOrCreateProgress(student.id, batch.id);
    const now = new Date();
    const callerRawToken = extractBearerToken(req);
    const callerTokenHash = callerRawToken ? hashToken(callerRawToken) : null;
    const { rawToken, tokenHash } = generateSessionToken();
    const expiresAt = new Date(now.getTime() + 1000 * 60 * 60 * 12);
    const initialStatus = prog.completedGameAt
      ? 'COMPLETED'
      : batch.status === 'RUNNING'
        ? 'ACTIVE'
        : 'WAITING';
    const userAgentSnippet = String(req.headers['user-agent'] || '').slice(0, 180);

    // Atomic per-student advisory lock prevents simultaneous millisecond dual-login race conditions
    const lockResult = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${student.id})`);

      const existingActiveSessions = await tx
        .select({
          id: sessions.id,
          tokenHash: sessions.tokenHash,
          status: sessions.status,
        })
        .from(sessions)
        .where(
          and(
            eq(sessions.studentId, student.id),
            eq(sessions.connected, true),
            inArray(sessions.status, ['ACTIVE', 'WAITING']),
            gt(sessions.expiresAt, now)
          )
        );

      const conflictingSession = existingActiveSessions.find(
        (sess) => !callerTokenHash || sess.tokenHash !== callerTokenHash
      );

      if (conflictingSession) {
        return { blocked: true as const, existingSessionId: conflictingSession.id };
      }

      await tx
        .update(sessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(sessions.studentId, student.id), ne(sessions.status, 'COMPLETED')));

      await tx.insert(sessions).values({
        studentId: student.id,
        batchId: batch.id,
        tokenHash,
        status: initialStatus,
        connected: true,
        lastHeartbeatAt: now,
        expiresAt,
        clientMeta: {
          userAgent: userAgentSnippet,
        },
      });

      return { blocked: false as const };
    });

    if (lockResult.blocked) {
      await logAudit({
        actorType: 'STUDENT',
        actorId: student.competitionId,
        action: 'DUAL_LOGIN_BLOCKED',
        targetType: 'STUDENT',
        targetId: String(student.id),
        details: { existingSessionId: lockResult.existingSessionId },
      });
      realtimeHub.broadcastAdminEvent('student:dual_login_blocked', {
        studentId: student.id,
        competitionId: student.competitionId,
        batchId: batch.id,
      });
      return res.status(409).json({
        error:
          'Dual login blocked: this Competition ID is already signed in on another device. Sign out there first, or ask an administrator to click Recover Session.',
      });
    }

    if (batch.status === 'RUNNING' && !prog.completedGameAt) {
      await startStudentStopwatch(student.id, batch.id, now);
    }

    const progressSnapshot = await buildProgressSnapshot(student.id, batch.id);
    const resultRows = await withDbRetry(() =>
      db
        .select()
        .from(competitionResults)
        .where(eq(competitionResults.studentId, student.id))
        .limit(1)
    );

    await logAudit({
      actorType: 'STUDENT',
      actorId: student.competitionId,
      action: 'LOGIN_SUCCESS',
      targetType: 'BATCH',
      targetId: batch.batchCode,
    });

    realtimeHub.broadcastAdminEvent('student:connected', {
      studentId: student.id,
      competitionId: student.competitionId,
      batchId: batch.id,
    });

    setSessionCookie(res, rawToken);
    return res.json({
      token: rawToken,
      bootstrap: {
        mode: 'REAL',
        totalChallenges: TOTAL_CHALLENGES,
        student: {
          id: student.id,
          competitionId: student.competitionId,
          fullName: student.fullName,
          className: student.className,
          section: student.section,
        },
        batch: serializeBatch(batch),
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
              status: resultRows[0].status,
              recordedAt: resultRows[0].recordedAt.toISOString(),
            }
          : null,
      },
    });
  } catch (err) {
    if (err instanceof SystemModeUnavailableError || isTransientDbError(err)) {
      return res.status(503).json({ error: 'Competition server is waking up. Please retry in a moment.', retryable: true });
    }
    console.error('Student login error:', err);
    return res.status(500).json({ error: 'Unable to authenticate operator at this time.' });
  }
});

studentRouter.get('/session', async (req: StudentAuthRequest, res) => {
  try {
    const modeSnap = await getActiveGameModeStrict();
    if (modeSnap.mode !== 'REAL') {
      return res.json({
        authenticated: false,
        modeMismatch: true,
        activeMode: modeSnap.mode,
      });
    }
    const resolved = await resolveStudentSession(req);
    if (!resolved.ok) {
      return res.json({
        authenticated: false,
        expired: resolved.reason === 'EXPIRED',
        reason: resolved.reason,
        error: resolved.message,
      });
    }

    await ensureChallengesSeeded();
    const s = resolved.studentSession;
    const batchRows = await withDbRetry(() =>
      db.select().from(batches).where(eq(batches.id, s.batchId)).limit(1)
    );
    if (!batchRows.length) {
      return res.status(404).json({ error: 'Batch record not found.' });
    }
    const batch = batchRows[0];
    const now = new Date();

    let sessionStatus = s.sessionStatus;
    if (batch.status === 'RUNNING' && sessionStatus === 'WAITING') {
      sessionStatus = 'ACTIVE';
      await withDbRetry(() => db.update(sessions).set({ status: 'ACTIVE' }).where(eq(sessions.id, s.sessionId)));
    }

    if (batch.status === 'RUNNING' && sessionStatus !== 'COMPLETED') {
      await startStudentStopwatch(s.studentId, s.batchId, now);
    }

    if (sessionStatus !== 'COMPLETED' && batch.status === 'CLOSED') {
      sessionStatus = 'EXPIRED';
      await withDbRetry(() => db.update(sessions).set({ status: 'EXPIRED' }).where(eq(sessions.id, s.sessionId)));
      await pauseStudentStopwatch(s.studentId, now);
    }

    const progress = await buildProgressSnapshot(s.studentId, s.batchId);
    const resultRows = await withDbRetry(() =>
      db
        .select()
        .from(competitionResults)
        .where(eq(competitionResults.studentId, s.studentId))
        .limit(1)
    );

    return res.json({
      authenticated: true,
      mode: 'REAL',
      totalChallenges: TOTAL_CHALLENGES,
      student: {
        id: s.studentId,
        competitionId: s.competitionId,
        fullName: s.fullName,
        className: s.className,
        section: s.section,
      },
      batch: serializeBatch(batch),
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
            status: resultRows[0].status,
            recordedAt: resultRows[0].recordedAt.toISOString(),
          }
        : null,
    });
  } catch (err) {
    if (err instanceof SystemModeUnavailableError || isTransientDbError(err)) {
      return res.status(503).json({ error: 'Competition server reconnecting...', retryable: true });
    }
    console.error('Session bootstrap error:', err);
    return res.status(500).json({ error: 'Failed to retrieve operator session.' });
  }
});

studentRouter.post('/logout', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    const s = req.studentSession!;
    const now = new Date();
    await pauseStudentStopwatch(s.studentId, now);
    await db
      .update(sessions)
      .set({ status: 'REVOKED', connected: false })
      .where(eq(sessions.id, s.sessionId));
    res.clearCookie('cs_session', SESSION_COOKIE_OPTS as Record<string, unknown>);
    return res.json({ ok: true });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Logout error:', err);
    return res.status(500).json({ error: 'Logout failed.' });
  }
});

studentRouter.get('/events', requireStudent, (req: StudentAuthRequest, res) => {
  const s = req.studentSession!;
  realtimeHub.register(res, 'BATCH', s.batchId, s.studentId);
});

studentRouter.get('/challenges/:id', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const s = req.studentSession!;
    const challengeId = String(req.params.id).toUpperCase();
    const shuffled = getShuffledChallengeForStudent(s.studentId, challengeId, s.batchQuestionSet);
    if (!shuffled) {
      return res.status(404).json({ error: 'Challenge station not found.' });
    }
    const def = shuffled.effectiveDef;

    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Competition batch is not currently active.' });
    }

    const progress = await buildProgressSnapshot(s.studentId, s.batchId);
    if (progress.proctorLocked) {
      return res.status(423).json({ error: PROCTOR_LOCK_MESSAGE, proctorLocked: true });
    }

    if (def.chapterNumber > progress.currentChapter) {
      return res.status(403).json({ error: 'Sector not yet unlocked.' });
    }
    const chapterCs = getCutsceneForChapterStart(def.chapterNumber);
    if (!progress.completedCutscenes.includes(chapterCs)) {
      return res.status(403).json({ error: 'Mandatory sector briefing must finish first.' });
    }

    const chapterBaseObs = (def.chapterNumber - 1) * 4 + 1;
    if (def.obstacleNumber > chapterBaseObs && !progress.completedObstacles.includes(def.obstacleNumber - 1)) {
      return res.status(403).json({ error: 'Previous sector bulkhead is still sealed.' });
    }

    const priorAttempts = await withDbRetry(() =>
      db
        .select({ id: attempts.id, isCorrect: attempts.isCorrect })
        .from(attempts)
        .where(and(eq(attempts.studentId, s.studentId), eq(attempts.challengeId, def.id)))
    );

    const alreadySolved = progress.completedChallenges.includes(def.id);
    const outcome = progress.challengeOutcomes[def.id] || null;

    return res.json({
      challenge: toPublicChallenge(def),
      alreadySolved,
      outcome,
      attemptsOnChallenge: priorAttempts.filter((a) => !a.isCorrect).length,
      maxAttempts: getChallengeMaxAttempts(def),
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Get challenge error:', err);
    return res.status(500).json({ error: 'Failed to load station interface.' });
  }
});

studentRouter.post('/challenges/:id/submit', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const s = req.studentSession!;
    const challengeId = String(req.params.id).toUpperCase();
    const shuffled = getShuffledChallengeForStudent(s.studentId, challengeId, s.batchQuestionSet);

    if (!shuffled) {
      return res.status(404).json({ error: 'Challenge station not found.' });
    }
    const def = shuffled.effectiveDef;

    if (!checkSubmissionRateLimit(s.studentId)) {
      return res.status(429).json({
        accepted: false,
        message: 'Rate limit exceeded. Wait a few seconds before submitting again.',
      });
    }

    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Competition batch is not active.' });
    }

    return await withStudentChallengeLock(s.studentId, async () => {
      const now = new Date();
      const progress = await buildProgressSnapshot(s.studentId, s.batchId);
      if (progress.proctorLocked) {
        return res.status(423).json({ error: PROCTOR_LOCK_MESSAGE, proctorLocked: true });
      }
      if (def.chapterNumber > progress.currentChapter) {
        return res.status(403).json({ error: 'Unauthorized chapter progression.' });
      }
      const chapterCs = getCutsceneForChapterStart(def.chapterNumber);
      if (!progress.completedCutscenes.includes(chapterCs)) {
        return res.status(403).json({ error: 'Mandatory cutscene must complete first.' });
      }
      const chapterBaseObs = (def.chapterNumber - 1) * 4 + 1;
      if (def.obstacleNumber > chapterBaseObs && !progress.completedObstacles.includes(def.obstacleNumber - 1)) {
        return res.status(403).json({ error: 'Previous obstacle must be cleared first.' });
      }

      if (def.id === 'Q100' && progress.completedChallenges.length < TOTAL_CHALLENGES - 1) {
        return res.status(403).json({
          error: 'All 99 prior facility stations must be resolved before activating the Final Protocol.',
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

      const payload = (req.body?.payload || {}) as Record<string, unknown>;
      const isCorrect = validateChallengeSubmission(def.validationRule, payload);

      await db.insert(attempts).values({
        studentId: s.studentId,
        sessionId: s.sessionId,
        challengeId: def.id,
        submittedPayload: payload,
        isCorrect,
      });

      if (!isCorrect) {
        await db
          .update(playerProgress)
          .set({
            incorrectSubmissionsCount: sql`${playerProgress.incorrectSubmissionsCount} + 1`,
            updatedAt: now,
          })
          .where(eq(playerProgress.studentId, s.studentId));

        const wrongAttempts = await db
          .select({ id: attempts.id })
          .from(attempts)
          .where(
            and(
              eq(attempts.studentId, s.studentId),
              eq(attempts.challengeId, def.id),
              eq(attempts.isCorrect, false)
            )
          );

        const maxAttempts = getChallengeMaxAttempts(def);
        if (maxAttempts !== null && wrongAttempts.length >= maxAttempts) {
          const { obstacleCleared, chapterCleared, triggeredCutscene, updatedProgress } =
            await resolveChallengeCompletion({
              studentId: s.studentId,
              competitionId: s.competitionId,
              batchId: s.batchId,
              def,
              outcome: 'INCORRECT',
              progress,
              now,
            });

          await logAudit({
            actorType: 'STUDENT',
            actorId: s.competitionId,
            action: 'CHALLENGE_LOCKED_INCORRECT',
            targetType: 'CHALLENGE',
            targetId: def.id,
            details: { attempts: wrongAttempts.length, maxAttempts },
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
        await resolveChallengeCompletion({
          studentId: s.studentId,
          competitionId: s.competitionId,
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
    console.error('Challenge submit error:', err);
    return res.status(500).json({ error: 'Submission processing error.' });
  }
});

// Allows a student who cannot solve a station after trying to log it as INCORRECT and still advance through the facility
studentRouter.post('/challenges/:id/bypass', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const s = req.studentSession!;
    const challengeId = String(req.params.id).toUpperCase();
    const shuffled = getShuffledChallengeForStudent(s.studentId, challengeId, s.batchQuestionSet);

    if (!shuffled) {
      return res.status(404).json({ error: 'Challenge station not found.' });
    }
    const def = shuffled.effectiveDef;

    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Competition batch is not active.' });
    }

    return await withStudentChallengeLock(s.studentId, async () => {
      const now = new Date();
      const progress = await buildProgressSnapshot(s.studentId, s.batchId);
      if (progress.proctorLocked) {
        return res.status(423).json({ error: PROCTOR_LOCK_MESSAGE, proctorLocked: true });
      }
      if (def.chapterNumber > progress.currentChapter) {
        return res.status(403).json({ error: 'Unauthorized chapter progression.' });
      }
      const chapterCs = getCutsceneForChapterStart(def.chapterNumber);
      if (!progress.completedCutscenes.includes(chapterCs)) {
        return res.status(403).json({ error: 'Mandatory cutscene must complete first.' });
      }
      const chapterBaseObs = (def.chapterNumber - 1) * 4 + 1;
      if (def.obstacleNumber > chapterBaseObs && !progress.completedObstacles.includes(def.obstacleNumber - 1)) {
        return res.status(403).json({ error: 'Previous obstacle must be cleared first.' });
      }

      if (def.id === 'Q100' && progress.completedChallenges.length < TOTAL_CHALLENGES - 1) {
        return res.status(403).json({
          error: 'All 99 prior facility stations must be resolved before concluding the Final Protocol.',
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
        .select({ id: attempts.id })
        .from(attempts)
        .where(and(eq(attempts.studentId, s.studentId), eq(attempts.challengeId, def.id)));

      if (priorAttempts.length < 1) {
        return res.status(400).json({
          error: 'Submit at least one attempt on this station before marking it Incorrect to move on.',
        });
      }

      const { obstacleCleared, chapterCleared, triggeredCutscene, updatedProgress } =
        await resolveChallengeCompletion({
          studentId: s.studentId,
          competitionId: s.competitionId,
          batchId: s.batchId,
          def,
          outcome: 'INCORRECT',
          progress,
          now,
        });

      await logAudit({
        actorType: 'STUDENT',
        actorId: s.competitionId,
        action: 'CHALLENGE_MARKED_INCORRECT',
        targetType: 'CHALLENGE',
        targetId: def.id,
        details: { attempts: priorAttempts.length },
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
    console.error('Challenge bypass error:', err);
    return res.status(500).json({ error: 'Could not mark station as incorrect.' });
  }
});

studentRouter.post('/checkpoint', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    const s = req.studentSession!;
    const rawPosX = Number(req.body?.posX);
    const rawPosY = Number(req.body?.posY);
    const posX = Number.isFinite(rawPosX) ? Math.max(60, Math.min(1540, Math.round(rawPosX))) : 170;
    const posY = Number.isFinite(rawPosY) ? Math.max(60, Math.min(900, Math.round(rawPosY))) : 310;
    const rawRoomId = typeof req.body?.roomId === 'string' ? req.body.roomId.trim().slice(0, 64) : null;
    const roomId = rawRoomId && VALID_OFFICIAL_ROOM_IDS.has(rawRoomId) ? rawRoomId : null;

    const prog = await getOrCreateProgress(s.studentId, s.batchId);
    const rooms = Array.isArray(prog.discoveredRooms) ? [...(prog.discoveredRooms as string[])] : [];
    if (roomId && !rooms.includes(roomId) && rooms.length < 40) {
      rooms.push(roomId);
    }

    await withDbRetry(() =>
      db
        .update(playerProgress)
        .set({
          posX,
          posY,
          discoveredRooms: rooms,
          updatedAt: new Date(),
        })
        .where(eq(playerProgress.studentId, s.studentId))
    );

    return res.json({ ok: true, discoveredRooms: rooms });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting.' });
    }
    console.error('Checkpoint error:', err);
    return res.status(500).json({ error: 'Failed to save position checkpoint.' });
  }
});

studentRouter.post('/gate-minigame/complete', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    const s = req.studentSession!;
    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Competition batch is not active.' });
    }
    const gateId = String(req.body?.gateId ?? '').trim().toUpperCase();
    const rawAttempts = Number(req.body?.attempts ?? 1);
    const attemptsCount = Number.isFinite(rawAttempts)
      ? Math.max(1, Math.min(20, Math.round(rawAttempts)))
      : 1;
    const usedOverride = Boolean(req.body?.usedOverride);

    const gate = getGateMinigameById(gateId);
    if (!gate || gate.mode !== 'REAL') {
      return res.status(400).json({ error: 'Unknown sector gate minigame.' });
    }

    const progress = await buildProgressSnapshot(s.studentId, s.batchId);
    if (progress.proctorLocked) {
      return res.status(423).json({ error: PROCTOR_LOCK_MESSAGE, proctorLocked: true });
    }

    const prereqChapter = gate.targetChapter ? gate.targetChapter - 1 : 0;
    const hasClearedPrereq =
      progress.completedObstacles.includes(gate.requiredObstacle) ||
      (prereqChapter > 0 && progress.completedChapters.includes(prereqChapter));
    if (!hasClearedPrereq) {
      return res.status(403).json({ error: 'Resolve all stations in this sector before breaching the gate.' });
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
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${s.studentId + 15000000})`);
      const rows = await tx
        .select()
        .from(playerProgress)
        .where(eq(playerProgress.studentId, s.studentId))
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
        .update(playerProgress)
        .set({
          completedGateMinigames: nextCompleted,
          minigameBonusPoints: nextBonusPoints,
          batteryBonusMs: nextBatteryBonusMs,
          unlockedPathways: nextUnlocked,
          updatedAt: now,
        })
        .where(eq(playerProgress.studentId, s.studentId));

      return { alreadyCleared: false, nextBonusPoints };
    });

    const updated = await buildProgressSnapshot(s.studentId, s.batchId);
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

    realtimeHub.broadcastAdminEvent('student:progress', {
      studentId: s.studentId,
      competitionId: s.competitionId,
      completedChallenges: updated.completedChallenges.length,
      correctChallenges: updated.correctChallenges.length,
      incorrectChallenges: updated.incorrectChallenges.length,
      minigameBonusPoints: updated.minigameBonusPoints ?? 0,
      currentChapter: updated.currentChapter,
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
    console.error('Gate minigame complete error:', err);
    return res.status(500).json({ error: 'Could not record gate breach.' });
  }
});

studentRouter.post('/advance-chapter', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    const s = req.studentSession!;
    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Competition batch is not active.' });
    }
    const targetChapter = Number(req.body?.targetChapter);
    if (!Number.isInteger(targetChapter) || targetChapter < 1 || targetChapter > 5) {
      return res.status(400).json({ error: 'Invalid target chapter.' });
    }

    const progress = await buildProgressSnapshot(s.studentId, s.batchId);
    if (progress.proctorLocked) {
      return res.status(423).json({ error: PROCTOR_LOCK_MESSAGE, proctorLocked: true });
    }

    if (targetChapter > 1 && !progress.completedChapters.includes(targetChapter - 1)) {
      return res.status(403).json({ error: 'Previous chapter must be fully resolved before advancing.' });
    }

    // Require Gate-Breaker minigame clearance before first forward entry into chapters 2..5
    if (targetChapter > progress.currentChapter) {
      const requiredGate = getGateForChapterTransition(targetChapter - 1, targetChapter);
      const alreadyBreached = (progress.completedGateMinigames ?? []).some(
        (g) => g.gateId === requiredGate?.id,
      );
      if (requiredGate && !alreadyBreached) {
        return res.status(403).json({
          error: 'Complete the Sector Gate-Breaker minigame to open this elevator.',
          requiresGateMinigame: requiredGate.id,
        });
      }
    }

    const sectorId = SECTOR_BY_CHAPTER[targetChapter];
    const mapDef = WORLD_MAPS[sectorId];
    const rooms = Array.from(new Set([...progress.discoveredRooms, mapDef.rooms[0].id]));
    const nextMaxChapter = Math.max(progress.currentChapter, targetChapter);
    const now = new Date();

    await db
      .update(playerProgress)
      .set({
        currentChapter: nextMaxChapter,
        currentSector: sectorId,
        posX: mapDef.spawnX,
        posY: mapDef.spawnY,
        discoveredRooms: rooms,
        updatedAt: now,
      })
      .where(eq(playerProgress.studentId, s.studentId));

    const csId = getCutsceneForChapterStart(targetChapter);
    if (!progress.completedCutscenes.includes(csId)) {
      await db
        .insert(cutsceneCheckpoints)
        .values({
          studentId: s.studentId,
          cutsceneId: csId,
          requiredDurationSec: Math.ceil(Number(CUTSCENES[csId].durationSec) || 1),
          status: 'STARTED',
          startedAt: now,
        })
        .onConflictDoNothing();
    }

    const updated = await buildProgressSnapshot(s.studentId, s.batchId);
    return res.json({ ok: true, progress: updated });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Advance chapter error:', err);
    return res.status(500).json({ error: 'Sector transition failed.' });
  }
});

studentRouter.post('/cutscene/start', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    const s = req.studentSession!;
    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Competition batch is not active.' });
    }
    const cutsceneId = String(req.body?.cutsceneId ?? '').toUpperCase() as keyof typeof CUTSCENES;
    const def = CUTSCENES[cutsceneId];
    if (!def) {
      return res.status(400).json({ error: 'Unknown cutscene identifier.' });
    }

    const progressSnap = await buildProgressSnapshot(s.studentId, s.batchId);
    if (progressSnap.proctorLocked) {
      return res.status(423).json({
        error: PROCTOR_LOCK_MESSAGE,
        proctorLocked: true,
        code: 'PROCTOR_LOCKED',
      });
    }
    const eligibility = checkRealCutsceneEligibility(cutsceneId, progressSnap);
    if (!eligibility.allowed) {
      return res.status(403).json({ error: eligibility.reason || 'Cutscene prerequisites not met.' });
    }

    const now = new Date();
    await startStudentStopwatch(s.studentId, s.batchId, now);
    await db
      .insert(cutsceneCheckpoints)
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
      .from(cutsceneCheckpoints)
      .where(and(eq(cutsceneCheckpoints.studentId, s.studentId), eq(cutsceneCheckpoints.cutsceneId, cutsceneId)))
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
    console.error('Cutscene start error:', err);
    return res.status(500).json({ error: 'Could not register cutscene checkpoint.' });
  }
});

studentRouter.post('/cutscene/complete', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    const s = req.studentSession!;
    if (s.batchStatus !== 'RUNNING') {
      return res.status(403).json({ error: 'Competition batch is not active.' });
    }
    const cutsceneId = String(req.body?.cutsceneId ?? '').toUpperCase() as keyof typeof CUTSCENES;
    const def = CUTSCENES[cutsceneId];
    if (!def) {
      return res.status(400).json({ error: 'Unknown cutscene identifier.' });
    }

    const progressSnap = await buildProgressSnapshot(s.studentId, s.batchId);
    if (progressSnap.proctorLocked) {
      return res.status(423).json({
        error: 'Your workstation is locked due to proctoring violations. An Administrator must unlock it.',
        code: 'PROCTOR_LOCKED',
      });
    }

    const eligibility = checkRealCutsceneEligibility(cutsceneId, progressSnap);
    if (!eligibility.allowed) {
      return res.status(403).json({ error: eligibility.reason || 'Cutscene prerequisites not met.' });
    }

    const rows = await db
      .select()
      .from(cutsceneCheckpoints)
      .where(and(eq(cutsceneCheckpoints.studentId, s.studentId), eq(cutsceneCheckpoints.cutsceneId, cutsceneId)))
      .limit(1);

    if (!rows.length) {
      return res.status(403).json({ error: 'Cutscene was not initiated properly.' });
    }

    const checkpoint = rows[0];
    const now = new Date();
    if (checkpoint.status !== 'COMPLETED') {
      // Enforce that cutscene scenes & narration have had time to play before completion is accepted.
      const elapsedSec = (now.getTime() - checkpoint.startedAt.getTime()) / 1000;
      const minPlaybackSec = Math.min(8, Math.max(2, def.beats.length));
      if (elapsedSec < minPlaybackSec) {
        return res.status(403).json({
          error: 'Wait for the cutscene narration to finish before clicking OK to continue.',
          remainingSeconds: Math.ceil(minPlaybackSec - elapsedSec),
        });
      }

      await db
        .update(cutsceneCheckpoints)
        .set({ status: 'COMPLETED', completedAt: now })
        .where(eq(cutsceneCheckpoints.id, checkpoint.id));
    }

    let completionRecord = null;
    if (cutsceneId === 'CS06') {
      const rec = await recordOfficialCompletion(s.studentId, s.batchId);
      await db
        .update(sessions)
        .set({ status: 'COMPLETED' })
        .where(eq(sessions.id, s.sessionId));
      if (rec) {
        completionRecord = {
          completedChallenges: rec.completedChallenges,
          correctChallenges: rec.correctChallenges,
          incorrectChallenges: rec.incorrectChallenges,
          minigameBonusPoints: rec.minigameBonusPoints ?? 0,
          officialElapsedMs: rec.officialElapsedMs,
          status: rec.status,
          recordedAt: rec.recordedAt.toISOString(),
        };
      }
      realtimeHub.broadcastAdminEvent('student:completed', {
        studentId: s.studentId,
        competitionId: s.competitionId,
        batchId: s.batchId,
      });
    }

    const progress = await buildProgressSnapshot(s.studentId, s.batchId);
    return res.json({ ok: true, progress, completionRecord });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Cutscene complete error:', err);
    return res.status(500).json({ error: 'Failed to finalize cutscene checkpoint.' });
  }
});

/* ============================================================================
 * PROCTORING ANTI-CHEAT: FULLSCREEN / MINIMIZE / TAB-SWITCH STRIKE HANDLER
 * 2 warnings allowed; 3rd violation locks workstation until Super Admin unlocks.
 * ========================================================================== */
studentRouter.post('/proctor/violation', requireStudent, async (req: StudentAuthRequest, res) => {
  try {
    const s = req.studentSession!;
    if (s.batchStatus !== 'RUNNING') {
      return res.json({ ok: true, ignored: true, reason: 'Batch not active' });
    }

    const rawReason = String(req.body?.reason ?? 'TAB_SWITCH').trim().toUpperCase() as ProctorViolationReason;
    const reason: ProctorViolationReason = ALLOWED_PROCTOR_REASONS.has(rawReason) ? rawReason : 'TAB_SWITCH';
    const rawDetail = typeof req.body?.detail === 'string' ? req.body.detail : '';
    const detail = rawDetail.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
    const reasonLabel = PROCTOR_REASON_LABELS[reason];
    const summaryText = detail ? `${reasonLabel} (${detail})` : reasonLabel;

    const existingProgress = await getOrCreateProgress(s.studentId, s.batchId);
    if (existingProgress.completedGameAt) {
      return res.json({ ok: true, ignored: true, reason: 'Mission already completed' });
    }

    if (existingProgress.proctorLocked) {
      const snap = await buildProgressSnapshot(s.studentId, s.batchId);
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
    const lastMs = lastProctorViolationAt.get(s.studentId) ?? 0;
    if (nowMs - lastMs < 3000) {
      const snap = await buildProgressSnapshot(s.studentId, s.batchId);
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
    if (lastProctorViolationAt.size > 500) {
      for (const [key, ts] of lastProctorViolationAt.entries()) {
        if (nowMs - ts > 15_000) lastProctorViolationAt.delete(key);
      }
    }
    lastProctorViolationAt.set(s.studentId, nowMs);

    const now = new Date(nowMs);
    const result = await db.transaction(async (tx) => {
      // Lock per student to prevent concurrent violation bursts from racing
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${s.studentId + 9000000})`);
      const rows = await tx
        .select()
        .from(playerProgress)
        .where(eq(playerProgress.studentId, s.studentId))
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
        .update(playerProgress)
        .set({
          proctorWarningsCount: nextWarnings,
          proctorLocked: nowLocked,
          proctorLockedAt: nowLocked ? now : prog.proctorLockedAt,
          proctorLastViolation: summaryText,
          updatedAt: now,
        })
        .where(eq(playerProgress.studentId, s.studentId));

      return { warningsCount: nextWarnings, locked: nowLocked, changed: true };
    });

    if (result.changed) {
      await logAudit({
        actorType: 'STUDENT',
        actorId: s.competitionId,
        action: result.locked ? 'PROCTOR_WORKSTATION_LOCKED' : 'PROCTOR_WARNING_ISSUED',
        targetType: 'STUDENT',
        targetId: String(s.studentId),
        details: {
          reason,
          reasonLabel,
          detail: detail || null,
          warningsCount: result.warningsCount,
          maxWarnings: PROCTOR_MAX_WARNINGS,
          locked: result.locked,
        },
      });

      realtimeHub.broadcastAdminEvent('student:proctor_alert', {
        studentId: s.studentId,
        competitionId: s.competitionId,
        fullName: s.fullName,
        className: s.className,
        section: s.section,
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

    const updatedProgress = await buildProgressSnapshot(s.studentId, s.batchId);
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
    console.error('Proctor violation error:', err);
    return res.status(500).json({ error: 'Failed to record proctoring alert.' });
  }
});
