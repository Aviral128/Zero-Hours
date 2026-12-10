import { Router } from 'express';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  attempts,
  auditLogs,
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
  technicalIncidents,
} from '../../db/schema.ts';
import { decryptAccessCode, requireSuperAdmin, type AdminAuthRequest } from '../auth.ts';
import {
  computeStudentLiveElapsedMs,
  getOrCreateProgress,
  logAudit,
  pauseBatchStopwatches,
  pauseStudentStopwatch,
  serializeBatch,
  startConnectedBatchStopwatches,
} from '../competition.ts';
import { CHALLENGE_BY_ID, SERVER_CHALLENGES } from '../puzzles/catalog.ts';
import {
  buildAdminQuestionBankPayload,
  getChallengeByIdForSet,
  normalizeQuestionSet,
} from '../puzzles/questionSets.ts';
import { hasSovereignPowers } from '../adminHierarchy.ts';
import { getStudentSlotMapping } from '../puzzles/shuffle.ts';
import { generateAllQuestionsPdfBuffer } from '../puzzles/questionsPdf.ts';
import { generateOfficialBrochurePdfBuffer } from '../puzzles/brochurePdf.ts';
import { realtimeHub, type AdminBroadcastPayload } from '../realtime.ts';
import { SECTOR_BY_CHAPTER, WORLD_MAPS } from '../../shared/worldMaps.ts';
import { TOTAL_CHALLENGES } from '../../shared/types.ts';

export const adminGodRouter = Router();

const SUPER_ADMIN_ONLY_CLI_COMMANDS = new Set([
  'whois',
  'solve',
  'incorrect',
  'pending',
  'clear-fails',
  'cutscenes',
  'finish',
  'freeze',
  'unfreeze',
  'kick',
  'teleport',
  'reset-progress',
]);

/* ============================================================================
 * 0. 500-QUESTION SET-WISE BANK API & PDF EXPORT (ADMINS + S ADMINS)
 * ========================================================================== */
adminGodRouter.get('/question-sets', async (req: AdminAuthRequest, res) => {
  try {
    const rawSet = String(req.query?.set ?? '').trim().toLowerCase();
    const setFilter = rawSet && rawSet !== 'all' ? normalizeQuestionSet(Number(rawSet)) : undefined;
    const payload = buildAdminQuestionBankPayload(setFilter);
    return res.json(payload);
  } catch (err) {
    console.error('500-question set bank error:', err);
    return res.status(500).json({ error: 'Failed to load set-wise question bank.' });
  }
});

adminGodRouter.get('/questions/pdf', async (req: AdminAuthRequest, res) => {
  try {
    const includeAnswers = String(req.query?.answers ?? 'true').toLowerCase() !== 'false';
    const rawSet = String(req.query?.set ?? '1').trim().toLowerCase();
    const setNumber: number | 'ALL' = rawSet === 'all' ? 'ALL' : normalizeQuestionSet(Number(rawSet));
    const pdfBuffer = await generateAllQuestionsPdfBuffer({ includeAnswers, setNumber });

    const setTag = setNumber === 'ALL' ? 'ALL_5_SETS_500Q' : `SET_${setNumber}_100Q`;
    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: includeAnswers ? 'EXPORT_QUESTIONS_PDF_MASTER_KEY' : 'EXPORT_QUESTIONS_PDF_BOOKLET',
      targetType: 'CATALOG',
      targetId: setTag,
      details: { includeAnswers, setNumber, bytes: pdfBuffer.length },
    });

    const filename =
      setNumber === 'ALL'
        ? includeAnswers
          ? 'CHRONOSPHERE_ALL_500_QUESTIONS_MASTER_KEY.pdf'
          : 'CHRONOSPHERE_ALL_500_QUESTIONS_BOOKLET.pdf'
        : includeAnswers
          ? `CHRONOSPHERE_SET_${setNumber}_100_QUESTIONS_MASTER_KEY.pdf`
          : `CHRONOSPHERE_SET_${setNumber}_100_QUESTIONS_BOOKLET.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('Questions PDF generation error:', err);
    return res.status(500).json({ error: 'Failed to generate questions PDF.' });
  }
});

/* ============================================================================
 * 0B. OFFICIAL 10-PAGE EVENT BROCHURE PDF (SPECIAL OPS CLEARANCE)
 * ========================================================================== */
adminGodRouter.get('/brochure/pdf', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    if (!hasSovereignPowers(req.adminUser)) {
      return res.status(403).json({
        error: 'Access denied.',
      });
    }

    const pdfBuffer = await generateOfficialBrochurePdfBuffer();

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'EXPORT_OFFICIAL_BROCHURE_PDF',
      targetType: 'BROCHURE',
      targetId: '10P_OFFICIAL_BROCHURE',
      details: { pages: 10, bytes: pdfBuffer.length },
    });

    const filename = 'CHRONOSPHERE_ZERO_HOUR_OFFICIAL_BROCHURE_10P.pdf';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('Official 10-page brochure PDF generation error:', err);
    return res.status(500).json({ error: 'Failed to generate 10-page brochure PDF.' });
  }
});

const ALLOWED_SEVERITIES = new Set(['INFO', 'ALERT', 'OVERRIDE', 'ECHO_GLITCH'] as const);
type BroadcastSeverity = 'INFO' | 'ALERT' | 'OVERRIDE' | 'ECHO_GLITCH';

async function recomputeStudentProgressCounts(studentId: number) {
  const [compRows, attemptRows] = await Promise.all([
    db.select().from(challengeCompletions).where(eq(challengeCompletions.studentId, studentId)),
    db.select({ isCorrect: attempts.isCorrect }).from(attempts).where(eq(attempts.studentId, studentId)),
  ]);

  const completedCount = compRows.length;
  const correctCount = compRows.filter((r) => r.outcome === 'CORRECT').length;
  const incorrectCount = compRows.filter((r) => r.outcome === 'INCORRECT').length;
  const wrongAttemptsCount = attemptRows.filter((a) => !a.isCorrect).length;

  // Check obstacle & chapter completions
  const completedSet = new Set(compRows.map((r) => r.challengeId));
  const obstacleMap = new Map<number, string[]>();
  const chapterMap = new Map<number, string[]>();

  for (const ch of SERVER_CHALLENGES) {
    const oList = obstacleMap.get(ch.obstacleNumber) ?? [];
    oList.push(ch.id);
    obstacleMap.set(ch.obstacleNumber, oList);

    const cList = chapterMap.get(ch.chapterNumber) ?? [];
    cList.push(ch.id);
    chapterMap.set(ch.chapterNumber, cList);
  }

  for (const [obsNum, ids] of obstacleMap.entries()) {
    if (ids.every((id) => completedSet.has(id))) {
      await db
        .insert(obstacleCompletions)
        .values({ studentId, obstacleNumber: obsNum })
        .onConflictDoNothing();
    } else {
      await db
        .delete(obstacleCompletions)
        .where(and(eq(obstacleCompletions.studentId, studentId), eq(obstacleCompletions.obstacleNumber, obsNum)));
    }
  }

  for (const [chapNum, ids] of chapterMap.entries()) {
    if (ids.every((id) => completedSet.has(id))) {
      await db
        .insert(chapterCompletions)
        .values({ studentId, chapterNumber: chapNum })
        .onConflictDoNothing();
    } else {
      await db
        .delete(chapterCompletions)
        .where(and(eq(chapterCompletions.studentId, studentId), eq(chapterCompletions.chapterNumber, chapNum)));
    }
  }

  await db
    .update(playerProgress)
    .set({
      completedChallengesCount: completedCount,
      correctChallengesCount: correctCount,
      incorrectChallengesCount: incorrectCount,
      incorrectSubmissionsCount: wrongAttemptsCount,
      updatedAt: new Date(),
    })
    .where(eq(playerProgress.studentId, studentId));

  return { completedCount, correctCount, incorrectCount, wrongAttemptsCount };
}

function normalizeChallengeId(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (CHALLENGE_BY_ID[cleaned]) return cleaned;
  const numMatch = cleaned.match(/^Q?(\d{1,3})$/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 1 && n <= TOTAL_CHALLENGES) {
      const candidate = `Q${String(n).padStart(2, '0')}`;
      if (CHALLENGE_BY_ID[candidate]) return candidate;
    }
  }
  return null;
}

function parseStationSpec(spec: string): string[] {
  const raw = spec.trim().toUpperCase();
  if (!raw) return [];
  if (raw === 'ALL') return SERVER_CHALLENGES.map((c) => c.id);

  const selected = new Set<string>();
  const parts = raw.split(/[,\s]+/).filter(Boolean);

  for (const part of parts) {
    const chapMatch = part.match(/^(?:CH|S|SECTOR)0?([1-5])$/);
    if (chapMatch) {
      const chNum = Number(chapMatch[1]);
      for (const c of SERVER_CHALLENGES) {
        if (c.chapterNumber === chNum) selected.add(c.id);
      }
      continue;
    }

    const rangeMatch = part.match(/^Q?(\d{1,3})-Q?(\d{1,3})$/);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(TOTAL_CHALLENGES, Number(rangeMatch[1])));
      const b = Math.max(1, Math.min(TOTAL_CHALLENGES, Number(rangeMatch[2])));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let i = start; i <= end; i++) {
        const qid = `Q${String(i).padStart(2, '0')}`;
        if (CHALLENGE_BY_ID[qid]) selected.add(qid);
      }
      continue;
    }

    const single = normalizeChallengeId(part);
    if (single) selected.add(single);
  }

  return SERVER_CHALLENGES.filter((c) => selected.has(c.id)).map((c) => c.id);
}

function extractRequestedChallengeIds(body: Record<string, unknown> | undefined): string[] {
  const out = new Set<string>();
  if (Array.isArray(body?.challengeIds)) {
    for (const item of body.challengeIds) {
      const qid = normalizeChallengeId(String(item ?? ''));
      if (qid) out.add(qid);
    }
  }
  if (typeof body?.challengeId === 'string' && body.challengeId.trim()) {
    for (const qid of parseStationSpec(body.challengeId)) {
      out.add(qid);
    }
  }
  if (typeof body?.spec === 'string' && body.spec.trim()) {
    for (const qid of parseStationSpec(body.spec)) {
      out.add(qid);
    }
  }
  return SERVER_CHALLENGES.filter((c) => out.has(c.id)).map((c) => c.id);
}

async function applyBulkStationStatus(
  studentId: number,
  batchId: number,
  challengeIds: string[],
  status: 'CORRECT' | 'INCORRECT' | 'PENDING'
) {
  const validIds = Array.from(new Set(challengeIds.filter((id) => Boolean(CHALLENGE_BY_ID[id]))));
  if (!validIds.length) {
    throw new Error('No valid station IDs provided (use Q01–Q100).');
  }
  await getOrCreateProgress(studentId, batchId);

  if (status === 'PENDING') {
    await db
      .delete(challengeCompletions)
      .where(and(eq(challengeCompletions.studentId, studentId), inArray(challengeCompletions.challengeId, validIds)));
  } else {
    const now = new Date();
    for (const qid of validIds) {
      await db
        .insert(challengeCompletions)
        .values({
          studentId,
          challengeId: qid,
          outcome: status,
          attemptsCount: 1,
          completedAt: now,
        })
        .onConflictDoUpdate({
          target: [challengeCompletions.studentId, challengeCompletions.challengeId],
          set: { outcome: status, completedAt: now },
        });
    }
  }

  const counts = await recomputeStudentProgressCounts(studentId);
  return { affectedIds: validIds, counts };
}

async function applyUnlockCutscenes(studentId: number, includeFinale = false) {
  const ids = includeFinale
    ? ['CS01', 'CS02', 'CS03', 'CS04', 'CS05', 'CS06']
    : ['CS01', 'CS02', 'CS03', 'CS04', 'CS05'];
  const now = new Date();
  for (const csId of ids) {
    await db
      .insert(cutsceneCheckpoints)
      .values({
        studentId,
        cutsceneId: csId,
        requiredDurationSec: 0,
        status: 'COMPLETED',
        startedAt: now,
        completedAt: now,
      })
      .onConflictDoUpdate({
        target: [cutsceneCheckpoints.studentId, cutsceneCheckpoints.cutsceneId],
        set: { status: 'COMPLETED', completedAt: now },
      });
  }
  return ids;
}

async function applyInstantFinish(studentId: number, batchId: number) {
  const prog = await getOrCreateProgress(studentId, batchId);
  const existing = await db
    .select({ challengeId: challengeCompletions.challengeId })
    .from(challengeCompletions)
    .where(eq(challengeCompletions.studentId, studentId));
  const doneSet = new Set(existing.map((r) => r.challengeId));
  const pendingIds = SERVER_CHALLENGES.map((c) => c.id).filter((id) => !doneSet.has(id));

  const now = new Date();
  for (const qid of pendingIds) {
    await db
      .insert(challengeCompletions)
      .values({
        studentId,
        challengeId: qid,
        outcome: 'CORRECT',
        attemptsCount: 1,
        completedAt: now,
      })
      .onConflictDoNothing();
  }

  await applyUnlockCutscenes(studentId, true);
  const counts = await recomputeStudentProgressCounts(studentId);

  const startedAt = prog.startedPlayingAt || now;
  const elapsedMs = Math.max(1000, computeStudentLiveElapsedMs(prog, now.getTime()));

  await db
    .update(playerProgress)
    .set({
      currentChapter: 5,
      currentObstacle: 20,
      currentSector: 'SECTOR_5_CHRONOSPHERE_CORE',
      startedPlayingAt: startedAt,
      accumulatedElapsedMs: elapsedMs,
      activeTimerStartedAt: null,
      completedGameAt: now,
      updatedAt: now,
    })
    .where(eq(playerProgress.studentId, studentId));

  await db
    .insert(competitionResults)
    .values({
      studentId,
      batchId,
      completedChallenges: counts.completedCount,
      correctChallenges: counts.correctCount,
      incorrectChallenges: counts.incorrectCount,
      minigameBonusPoints: prog.minigameBonusPoints ?? 0,
      completedObstacles: 20,
      completedChapters: 5,
      completedCutscenes: 6,
      incorrectSubmissions: counts.wrongAttemptsCount,
      officialElapsedMs: elapsedMs,
      isValidCompletion: true,
      completedBeforeDeadline: true,
      status: 'PENDING_APPROVAL',
      recordedAt: now,
    })
    .onConflictDoUpdate({
      target: [competitionResults.studentId],
      set: {
        completedChallenges: counts.completedCount,
        correctChallenges: counts.correctCount,
        incorrectChallenges: counts.incorrectCount,
        minigameBonusPoints: prog.minigameBonusPoints ?? 0,
        completedObstacles: 20,
        completedChapters: 5,
        completedCutscenes: 6,
        incorrectSubmissions: counts.wrongAttemptsCount,
        officialElapsedMs: elapsedMs,
        isValidCompletion: true,
        recordedAt: now,
      },
    });

  await db
    .update(sessions)
    .set({ status: 'COMPLETED' })
    .where(and(eq(sessions.studentId, studentId), ne(sessions.status, 'REVOKED')));

  return { counts, elapsedMs, autoSolvedCount: pendingIds.length };
}

async function applyTeleportChapter(studentId: number, batchId: number, targetChapter: number) {
  if (!Number.isInteger(targetChapter) || targetChapter < 1 || targetChapter > 5) {
    throw new Error('Target chapter must be between 1 and 5.');
  }
  const prog = await getOrCreateProgress(studentId, batchId);
  const sectorId = SECTOR_BY_CHAPTER[targetChapter];
  const mapDef = WORLD_MAPS[sectorId];
  const currentRooms = Array.isArray(prog.discoveredRooms) ? (prog.discoveredRooms as string[]) : [];
  const nextRooms = Array.from(new Set([...currentRooms, mapDef.rooms[0].id]));

  await db
    .update(playerProgress)
    .set({
      currentChapter: targetChapter,
      currentObstacle: (targetChapter - 1) * 4 + 1,
      currentSector: sectorId,
      posX: mapDef.spawnX,
      posY: mapDef.spawnY,
      discoveredRooms: nextRooms,
      updatedAt: new Date(),
    })
    .where(eq(playerProgress.studentId, studentId));

  return { chapter: targetChapter, sectorId, sectorName: mapDef.title };
}

async function applyResetProgress(studentId: number, batchId: number) {
  const mapDef = WORLD_MAPS.SECTOR_1_ENGINEERING;
  await getOrCreateProgress(studentId, batchId);
  await db.transaction(async (tx) => {
    await Promise.all([
      tx.delete(challengeCompletions).where(eq(challengeCompletions.studentId, studentId)),
      tx.delete(obstacleCompletions).where(eq(obstacleCompletions.studentId, studentId)),
      tx.delete(chapterCompletions).where(eq(chapterCompletions.studentId, studentId)),
      tx.delete(cutsceneCheckpoints).where(eq(cutsceneCheckpoints.studentId, studentId)),
      tx.delete(evidenceInventory).where(eq(evidenceInventory.studentId, studentId)),
      tx.delete(attempts).where(eq(attempts.studentId, studentId)),
      tx.delete(competitionResults).where(eq(competitionResults.studentId, studentId)),
    ]);

    await tx
      .update(playerProgress)
      .set({
        currentChapter: 1,
        currentObstacle: 1,
        currentSector: 'SECTOR_1_ENGINEERING',
        posX: mapDef.spawnX,
        posY: mapDef.spawnY,
        discoveredRooms: [mapDef.rooms[0].id],
        repairedMachinery: [],
        unlockedPathways: [],
        completedGateMinigames: [],
        minigameBonusPoints: 0,
        batteryBonusMs: 0,
        completedChallengesCount: 0,
        correctChallengesCount: 0,
        incorrectChallengesCount: 0,
        incorrectSubmissionsCount: 0,
        proctorWarningsCount: 0,
        proctorLocked: false,
        proctorLockedAt: null,
        proctorLastViolation: null,
        startedPlayingAt: null,
        accumulatedElapsedMs: 0,
        activeTimerStartedAt: null,
        completedGameAt: null,
        updatedAt: new Date(),
      })
      .where(eq(playerProgress.studentId, studentId));
  });
}

/* ============================================================================
 * 1. LIVE CLUSTER & FACILITY TELEMETRY MATRIX
 * ========================================================================== */
adminGodRouter.get('/telemetry/live', async (_req: AdminAuthRequest, res) => {
  try {
    const dbStart = performance.now();
    await db.execute(sql`SELECT 1`);
    const dbLatencyMs = Number((performance.now() - dbStart).toFixed(1));

    const [allProgress, allSessions, recentAttempts, allBatches] = await Promise.all([
      db.select().from(playerProgress),
      db.select().from(sessions),
      db.select().from(attempts).orderBy(desc(attempts.createdAt)).limit(500),
      db.select().from(batches),
    ]);

    const now = Date.now();
    const mem = process.memoryUsage();
    const sse = realtimeHub.getConnectedCounts();

    // Sector heat distribution (chapters 1..5)
    const sectorCounts = [1, 2, 3, 4, 5].map((chap) => {
      const inChapter = allProgress.filter((p) => p.currentChapter === chap);
      const avgSolved = inChapter.length
        ? Math.round(inChapter.reduce((sum, p) => sum + p.completedChallengesCount, 0) / inChapter.length)
        : 0;
      const sectorKey = SECTOR_BY_CHAPTER[chap];
      return {
        chapter: chap,
        sectorId: sectorKey,
        name: WORLD_MAPS[sectorKey]?.title || `Sector ${chap}`,
        operators: inChapter.length,
        avgSolved,
      };
    });

    // Attempt velocity sparkline: 12 buckets of 5 minutes (last 60 minutes)
    const bucketMs = 5 * 60_000;
    const velocityBuckets = Array.from({ length: 12 }, (_, idx) => {
      const bucketEnd = now - (11 - idx) * bucketMs;
      const bucketStart = bucketEnd - bucketMs;
      let pass = 0;
      let fail = 0;
      for (const a of recentAttempts) {
        const t = a.createdAt.getTime();
        if (t >= bucketStart && t < bucketEnd) {
          if (a.isCorrect) pass++;
          else fail++;
        }
      }
      return {
        label: idx === 11 ? 'NOW' : `-${(11 - idx) * 5}m`,
        pass,
        fail,
        total: pass + fail,
      };
    });

    // Hardest stations bottleneck radar (top 8 by failure count / rate)
    const stationStats = new Map<string, { id: string; pass: number; fail: number }>();
    for (const a of recentAttempts) {
      const cur = stationStats.get(a.challengeId) ?? { id: a.challengeId, pass: 0, fail: 0 };
      if (a.isCorrect) cur.pass++;
      else cur.fail++;
      stationStats.set(a.challengeId, cur);
    }
    const hardestStations = Array.from(stationStats.values())
      .filter((s) => s.pass + s.fail > 0)
      .map((s) => {
        const def = CHALLENGE_BY_ID[s.id];
        const total = s.pass + s.fail;
        const failRatePct = Math.round((s.fail / total) * 100);
        return {
          challengeId: s.id,
          title: def?.title || s.id,
          chapter: def?.chapterNumber ?? 1,
          category: def?.category || 'SYSTEM',
          pass: s.pass,
          fail: s.fail,
          total,
          failRatePct,
        };
      })
      .sort((a, b) => b.fail - a.fail || b.failRatePct - a.failRatePct)
      .slice(0, 8);

    const totalAttemptsSampled = recentAttempts.length;
    const passSampled = recentAttempts.filter((a) => a.isCorrect).length;
    const facilityAccuracyPct =
      totalAttemptsSampled > 0 ? Math.round((passSampled / totalAttemptsSampled) * 100) : 100;

    const activeSessions = allSessions.filter(
      (s) => s.connected && (s.status === 'ACTIVE' || s.status === 'WAITING') && now - s.lastHeartbeatAt.getTime() < 90_000
    ).length;

    return res.json({
      server: {
        uptimeSec: Math.round(process.uptime()),
        dbLatencyMs,
        heapUsedMb: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
        heapTotalMb: Number((mem.heapTotal / 1024 / 1024).toFixed(1)),
        rssMb: Number((mem.rss / 1024 / 1024).toFixed(1)),
        nodeVersion: process.version,
        pid: process.pid,
        serverNow: new Date().toISOString(),
      },
      sockets: sse,
      facility: {
        activeSessions,
        runningBatches: allBatches.filter((b) => b.status === 'RUNNING').length,
        totalAttemptsSampled,
        facilityAccuracyPct,
      },
      sectorHeat: sectorCounts,
      velocityBuckets,
      hardestStations,
      recentWiretap: realtimeHub.getRecentEvents(45),
    });
  } catch (err) {
    console.error('Live telemetry error:', err);
    return res.status(500).json({ error: 'Failed to collect live telemetry.' });
  }
});

/* ============================================================================
 * 2. GLOBAL / TARGETED LIVE BROADCAST UPLINK (SSE PUSH TO STUDENTS)
 * ========================================================================== */
adminGodRouter.post('/broadcast', async (req: AdminAuthRequest, res) => {
  try {
    const rawMsg = String(req.body?.message ?? '').trim();
    const rawSeverity = String(req.body?.severity ?? 'INFO').trim().toUpperCase();
    const rawBatchId = req.body?.batchId;
    const rawStudentId = req.body?.studentId;

    if (!rawMsg) {
      return res.status(400).json({ error: 'Broadcast message cannot be empty.' });
    }
    if (rawMsg.length > 280) {
      return res.status(400).json({ error: 'Broadcast message must be 280 characters or fewer.' });
    }

    const severity: BroadcastSeverity = ALLOWED_SEVERITIES.has(rawSeverity as BroadcastSeverity)
      ? (rawSeverity as BroadcastSeverity)
      : 'INFO';

    const batchId =
      rawBatchId !== undefined && rawBatchId !== null && rawBatchId !== '' ? Number(rawBatchId) : null;
    const studentId =
      rawStudentId !== undefined && rawStudentId !== null && rawStudentId !== '' ? Number(rawStudentId) : null;

    if (batchId !== null && !Number.isInteger(batchId)) {
      return res.status(400).json({ error: 'Invalid target batch ID.' });
    }
    if (studentId !== null && !Number.isInteger(studentId)) {
      return res.status(400).json({ error: 'Invalid target student ID.' });
    }

    let scopeLabel = 'ALL ACTIVE OPERATORS';
    if (studentId !== null) {
      const st = await db.select({ competitionId: students.competitionId }).from(students).where(eq(students.id, studentId)).limit(1);
      scopeLabel = st.length ? `DIRECT // ${st[0].competitionId}` : `DIRECT // #${studentId}`;
    } else if (batchId !== null) {
      const b = await db.select({ batchCode: batches.batchCode }).from(batches).where(eq(batches.id, batchId)).limit(1);
      scopeLabel = b.length ? `BATCH // ${b[0].batchCode}` : `BATCH // #${batchId}`;
    }

    const payload: AdminBroadcastPayload = {
      id: `bcast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      message: rawMsg,
      severity,
      sender: req.adminUser!.displayName || req.adminUser!.email,
      scopeLabel,
      ts: new Date().toISOString(),
    };

    const deliveredSockets = realtimeHub.broadcastToStudents(payload, { batchId, studentId });

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'ADMIN_BROADCAST_SENT',
      targetType: studentId ? 'STUDENT' : batchId ? 'BATCH' : 'GLOBAL',
      targetId: scopeLabel,
      details: { severity, message: rawMsg, deliveredSockets },
    });

    return res.json({ ok: true, broadcast: payload, deliveredSockets });
  } catch (err) {
    console.error('Broadcast error:', err);
    return res.status(500).json({ error: 'Failed to transmit broadcast.' });
  }
});

/* ============================================================================
 * 3. DEEP OPERATOR X-RAY DOSSIER (100-STATION MATRIX + RAW ATTEMPT STREAM)
 * ========================================================================== */
adminGodRouter.get('/students/:id/dossier', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }

    const found = await db
      .select({
        id: students.id,
        competitionId: students.competitionId,
        fullName: students.fullName,
        className: students.className,
        section: students.section,
        batchId: students.batchId,
        isActive: students.isActive,
        accessCodeEnc: students.accessCodeEnc,
        batchCode: batches.batchCode,
        batchName: batches.name,
        batchStatus: batches.status,
        batchQuestionSet: batches.questionSet,
      })
      .from(students)
      .leftJoin(batches, eq(students.batchId, batches.id))
      .where(eq(students.id, id))
      .limit(1);

    if (!found.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const st = found[0];
    const activeQuestionSet = normalizeQuestionSet(st.batchQuestionSet ?? 1);
    const [progRows, sessRows, compRows, attemptRows] = await Promise.all([
      db.select().from(playerProgress).where(eq(playerProgress.studentId, id)).limit(1),
      db.select().from(sessions).where(eq(sessions.studentId, id)).orderBy(desc(sessions.createdAt)).limit(5),
      db.select().from(challengeCompletions).where(eq(challengeCompletions.studentId, id)),
      db.select().from(attempts).where(eq(attempts.studentId, id)).orderBy(desc(attempts.createdAt)).limit(30),
    ]);

    const prog = progRows[0] ?? null;
    const latestSess = sessRows[0] ?? null;
    const now = Date.now();
    const online = Boolean(
      latestSess &&
        latestSess.connected &&
        (latestSess.status === 'ACTIVE' || latestSess.status === 'WAITING') &&
        now - latestSess.lastHeartbeatAt.getTime() < 90_000
    );

    const outcomeMap = new Map<string, { outcome: string; attemptsCount: number; completedAt: string }>();
    for (const c of compRows) {
      outcomeMap.set(c.challengeId, {
        outcome: c.outcome,
        attemptsCount: c.attemptsCount,
        completedAt: c.completedAt.toISOString(),
      });
    }

    const slotMap = getStudentSlotMapping(id);
    const stationMatrix = SERVER_CHALLENGES.map((def) => {
      const rec = outcomeMap.get(def.id);
      const sourceId = slotMap.get(def.id) || def.id;
      const contentDef = getChallengeByIdForSet(activeQuestionSet, sourceId) || CHALLENGE_BY_ID[sourceId] || def;
      return {
        id: def.id,
        sourceId,
        chapter: def.chapterNumber,
        obstacle: def.obstacleNumber,
        title: contentDef.title,
        category: contentDef.category,
        status: rec ? (rec.outcome as 'CORRECT' | 'INCORRECT') : 'PENDING',
        attemptsCount: rec?.attemptsCount ?? 0,
      };
    });

    return res.json({
      student: {
        id: st.id,
        competitionId: st.competitionId,
        fullName: st.fullName,
        className: st.className,
        section: st.section,
        batchId: st.batchId,
        batchCode: st.batchCode,
        batchName: st.batchName,
        questionSet: activeQuestionSet,
        isActive: st.isActive,
        accessCode: decryptAccessCode(st.accessCodeEnc),
      },
      session: latestSess
        ? {
            status: latestSess.status,
            connected: online,
            lastHeartbeatAt: latestSess.lastHeartbeatAt.toISOString(),
            createdAt: latestSess.createdAt.toISOString(),
          }
        : null,
      progress: prog
        ? {
            currentChapter: prog.currentChapter,
            currentObstacle: prog.currentObstacle,
            currentSector: prog.currentSector,
            posX: prog.posX,
            posY: prog.posY,
            completedChallenges: prog.completedChallengesCount,
            correctChallenges: prog.correctChallengesCount,
            incorrectChallenges: prog.incorrectChallengesCount,
            incorrectSubmissions: prog.incorrectSubmissionsCount,
            startedPlayingAt: prog.startedPlayingAt ? prog.startedPlayingAt.toISOString() : null,
            completedGameAt: prog.completedGameAt ? prog.completedGameAt.toISOString() : null,
            proctorWarningsCount: prog.proctorWarningsCount ?? 0,
            proctorLocked: Boolean(prog.proctorLocked),
            proctorLockedAt: prog.proctorLockedAt ? prog.proctorLockedAt.toISOString() : null,
            proctorLastViolation: prog.proctorLastViolation ?? null,
          }
        : null,
      stationMatrix,
      recentAttempts: attemptRows.map((a) => {
        const sourceId = slotMap.get(a.challengeId) || a.challengeId;
        const contentDef = getChallengeByIdForSet(activeQuestionSet, sourceId) || CHALLENGE_BY_ID[sourceId];
        return {
          id: a.id,
          challengeId: a.challengeId,
          title: contentDef?.title || a.challengeId,
          isCorrect: a.isCorrect,
          createdAt: a.createdAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    console.error('Student dossier error:', err);
    return res.status(500).json({ error: 'Failed to load operator dossier.' });
  }
});

/* ============================================================================
 * 3B. PROCTORING LOCKOUT UNLOCK (AVAILABLE TO ALL AUTHENTICATED ADMINS)
 * ========================================================================== */
adminGodRouter.post('/students/:id/unlock-proctor', async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }

    const found = await db.select().from(students).where(eq(students.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    const st = found[0];
    const now = new Date();
    const actorName = req.adminUser!.username || req.adminUser!.email;

    if (st.batchId) {
      await getOrCreateProgress(id, st.batchId);
    }
    await db
      .update(playerProgress)
      .set({
        proctorLocked: false,
        proctorLockedAt: null,
        proctorWarningsCount: 0,
        proctorLastViolation: null,
        updatedAt: now,
      })
      .where(eq(playerProgress.studentId, id));

    await db
      .update(technicalIncidents)
      .set({
        status: 'RESOLVED',
        resolution: `Unlocked by Admin (${actorName})`,
        resolvedAt: now,
      })
      .where(
        and(
          eq(technicalIncidents.studentId, id),
          eq(technicalIncidents.category, 'PROCTORING'),
          eq(technicalIncidents.status, 'OPEN')
        )
      );

    const pushed = realtimeHub.sendSessionCommand(id, {
      action: 'SYNC',
      reason: 'Workstation unlocked by Administrator. Return to Fullscreen to continue.',
    });

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'ADMIN_UNLOCK_PROCTOR',
      targetType: 'STUDENT',
      targetId: st.competitionId,
      details: { pushedSockets: pushed, role: req.adminUser!.role },
    });

    realtimeHub.broadcastAdminEvent('student:proctor_unlocked', {
      studentId: id,
      competitionId: st.competitionId,
      fullName: st.fullName,
      unlockedBy: actorName,
      admin: actorName,
    });

    return res.json({
      ok: true,
      message: `Unlocked workstation for ${st.fullName} (${st.competitionId}) and reset proctoring strikes to 0.`,
    });
  } catch (err) {
    console.error('Admin unlock proctor error:', err);
    return res.status(500).json({ error: 'Failed to unlock student workstation.' });
  }
});

/* ============================================================================
 * 4. LIVE OPERATOR GOD-INTERVENTIONS (TELEPORT / FORCE-SOLVE / KICK / RESET)
 * ========================================================================== */
adminGodRouter.post('/students/:id/god-action', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }

    const action = String(req.body?.action ?? '').trim().toUpperCase();
    const found = await db.select().from(students).where(eq(students.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    const st = found[0];

    if (action === 'FORCE_KICK') {
      await pauseStudentStopwatch(id, new Date());
      await db
        .update(sessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(sessions.studentId, id), ne(sessions.status, 'COMPLETED')));

      const pushed = realtimeHub.sendSessionCommand(id, {
        action: 'KICK',
        reason: 'Your session was disconnected by Competition Command.',
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_FORCE_KICK',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: { pushedSockets: pushed },
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'FORCE_KICK',
        competitionId: st.competitionId,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Forcibly disconnected ${st.fullName} (${st.competitionId}).`,
      });
    }

    if (action === 'TOGGLE_ACTIVE') {
      const nextActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : !st.isActive;
      await db.update(students).set({ isActive: nextActive }).where(eq(students.id, id));

      if (!nextActive) {
        await pauseStudentStopwatch(id, new Date());
        await db
          .update(sessions)
          .set({ status: 'REVOKED', connected: false })
          .where(and(eq(sessions.studentId, id), ne(sessions.status, 'COMPLETED')));
        realtimeHub.sendSessionCommand(id, {
          action: 'KICK',
          reason: 'Your operator account has been frozen by Competition Command.',
        });
      }

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: nextActive ? 'GOD_UNFREEZE_ACCOUNT' : 'GOD_FREEZE_ACCOUNT',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: { isActive: nextActive },
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: nextActive ? 'UNFREEZE_ACCOUNT' : 'FREEZE_ACCOUNT',
        competitionId: st.competitionId,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        isActive: nextActive,
        message: nextActive
          ? `Unfroze ${st.fullName} (${st.competitionId}) — login re-enabled.`
          : `Froze & disconnected ${st.fullName} (${st.competitionId}) — login blocked.`,
      });
    }

    if (action === 'FORCE_SYNC') {
      const pushed = realtimeHub.sendSessionCommand(id, {
        action: 'SYNC',
        reason: 'Telemetry resynchronized by Competition Command.',
      });
      return res.json({
        ok: true,
        message: `Sent live SSE resync pulse to ${st.competitionId} (${pushed} active socket${pushed === 1 ? '' : 's'}).`,
      });
    }

    if (action === 'UNLOCK_PROCTOR') {
      const now = new Date();
      if (st.batchId) {
        await getOrCreateProgress(id, st.batchId);
      }
      await db
        .update(playerProgress)
        .set({
          proctorLocked: false,
          proctorLockedAt: null,
          proctorWarningsCount: 0,
          proctorLastViolation: null,
          updatedAt: now,
        })
        .where(eq(playerProgress.studentId, id));

      const actorName = req.adminUser!.username || req.adminUser!.email;
      await db
        .update(technicalIncidents)
        .set({
          status: 'RESOLVED',
          resolution: `Unlocked by Admin (${actorName})`,
          resolvedAt: now,
        })
        .where(
          and(
            eq(technicalIncidents.studentId, id),
            eq(technicalIncidents.category, 'PROCTORING'),
            eq(technicalIncidents.status, 'OPEN')
          )
        );

      const pushed = realtimeHub.sendSessionCommand(id, {
        action: 'SYNC',
        reason: 'Workstation unlocked by Administrator. Return to Fullscreen to continue.',
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_UNLOCK_PROCTOR',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: { pushedSockets: pushed },
      });

      realtimeHub.broadcastAdminEvent('student:proctor_unlocked', {
        studentId: id,
        competitionId: st.competitionId,
        fullName: st.fullName,
        unlockedBy: actorName,
        admin: actorName,
      });

      return res.json({
        ok: true,
        message: `Unlocked workstation for ${st.fullName} (${st.competitionId}) and reset proctoring strikes to 0.`,
      });
    }

    if (!st.batchId) {
      return res.status(400).json({ error: 'Student is not assigned to a batch yet.' });
    }

    if (action === 'TELEPORT_CHAPTER') {
      const targetChapter = Number(req.body?.chapter);
      if (!Number.isInteger(targetChapter) || targetChapter < 1 || targetChapter > 5) {
        return res.status(400).json({ error: 'Chapter must be between 1 and 5.' });
      }
      const warp = await applyTeleportChapter(id, st.batchId, targetChapter);
      realtimeHub.sendSessionCommand(id, {
        action: 'SYNC',
        reason: `Command relocated your unit to Chapter ${targetChapter}: ${warp.sectorName}.`,
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_TELEPORT_CHAPTER',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: warp,
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'TELEPORT_CHAPTER',
        competitionId: st.competitionId,
        chapter: targetChapter,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Teleported ${st.competitionId} to Chapter 0${targetChapter} (${warp.sectorName}).`,
      });
    }

    if (
      action === 'FORCE_SOLVE' ||
      action === 'MARK_INCORRECT' ||
      action === 'MARK_PENDING' ||
      action === 'BULK_SET_STATIONS'
    ) {
      const targetStatus: 'CORRECT' | 'INCORRECT' | 'PENDING' =
        action === 'FORCE_SOLVE'
          ? 'CORRECT'
          : action === 'MARK_INCORRECT'
            ? 'INCORRECT'
            : action === 'MARK_PENDING'
              ? 'PENDING'
              : (String(req.body?.status ?? 'CORRECT').trim().toUpperCase() as 'CORRECT' | 'INCORRECT' | 'PENDING');

      if (!['CORRECT', 'INCORRECT', 'PENDING'].includes(targetStatus)) {
        return res.status(400).json({ error: 'Invalid station status. Use CORRECT, INCORRECT, or PENDING.' });
      }

      const ids = extractRequestedChallengeIds(req.body as Record<string, unknown>);
      if (!ids.length) {
        return res.status(400).json({ error: 'Select at least one valid station (Q01–Q100).' });
      }

      const result = await applyBulkStationStatus(id, st.batchId, ids, targetStatus);
      const label =
        result.affectedIds.length === 1
          ? result.affectedIds[0]
          : `${result.affectedIds.length} stations (${result.affectedIds[0]}…${result.affectedIds[result.affectedIds.length - 1]})`;

      const statusPhrase =
        targetStatus === 'CORRECT'
          ? 'marked CORRECT'
          : targetStatus === 'INCORRECT'
            ? 'marked INCORRECT (0 pts)'
            : 'reset to PENDING';

      realtimeHub.sendSessionCommand(id, {
        action: 'SYNC',
        reason: `Command ${statusPhrase}: ${label}.`,
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: `GOD_BULK_${targetStatus}`,
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: {
          count: result.affectedIds.length,
          challengeIds: result.affectedIds.slice(0, 25),
          completedCount: result.counts.completedCount,
          correctCount: result.counts.correctCount,
          incorrectCount: result.counts.incorrectCount,
        },
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: `SET_${targetStatus}`,
        competitionId: st.competitionId,
        challengeId: result.affectedIds.length === 1 ? result.affectedIds[0] : `${result.affectedIds.length} STATIONS`,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `${label} ${statusPhrase} for ${st.competitionId} (${result.counts.correctCount} OK · ${result.counts.incorrectCount} ERR · ${result.counts.completedCount}/${TOTAL_CHALLENGES}).`,
        counts: result.counts,
        affectedCount: result.affectedIds.length,
      });
    }

    if (action === 'CLEAR_WRONG_ATTEMPTS') {
      await db.delete(attempts).where(and(eq(attempts.studentId, id), eq(attempts.isCorrect, false)));
      const counts = await recomputeStudentProgressCounts(id);
      realtimeHub.sendSessionCommand(id, {
        action: 'SYNC',
        reason: 'Command cleared your wrong-attempt penalty counter.',
      });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_CLEAR_WRONG_ATTEMPTS',
        targetType: 'STUDENT',
        targetId: st.competitionId,
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'CLEAR_FAILS',
        competitionId: st.competitionId,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Cleared all wrong-attempt penalties for ${st.competitionId} (now 0 fails).`,
        counts,
      });
    }

    if (action === 'UNLOCK_CUTSCENES') {
      const unlocked = await applyUnlockCutscenes(id, false);
      realtimeHub.sendSessionCommand(id, {
        action: 'SYNC',
        reason: 'Command unlocked Sector Cutscenes CS01–CS05.',
      });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_UNLOCK_CUTSCENES',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: { cutscenes: unlocked },
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'UNLOCK_CUTSCENES',
        competitionId: st.competitionId,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Unlocked cutscenes CS01–CS05 for ${st.competitionId}.`,
      });
    }

    if (action === 'INSTANT_FINISH') {
      const finished = await applyInstantFinish(id, st.batchId);
      realtimeHub.sendSessionCommand(id, {
        action: 'SYNC',
        reason: 'Competition Command finalized your mission run (100/100 complete).',
      });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_INSTANT_FINISH',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: { autoSolvedCount: finished.autoSolvedCount, correctCount: finished.counts.correctCount },
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'INSTANT_FINISH',
        competitionId: st.competitionId,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Finalized valid completion for ${st.competitionId}: ${finished.counts.correctCount} OK / ${finished.counts.incorrectCount} ERR (all 6 cutscenes verified).`,
        counts: finished.counts,
      });
    }

    if (action === 'RESET_PROGRESS') {
      await applyResetProgress(id, st.batchId);
      realtimeHub.sendSessionCommand(id, {
        action: 'SYNC',
        reason: 'Competition Command reset your mission run to Q01.',
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_RESET_PROGRESS',
        targetType: 'STUDENT',
        targetId: st.competitionId,
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'RESET_PROGRESS',
        competitionId: st.competitionId,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Reset all mission progress for ${st.fullName} (${st.competitionId}) back to Chapter 01.`,
      });
    }

    return res.status(400).json({ error: `Unsupported god-action: ${action}` });
  } catch (err) {
    console.error('God action error:', err);
    return res.status(500).json({ error: 'Failed to execute root intervention.' });
  }
});

/* ============================================================================
 * 4A-BLESS. SPECIAL BLESS OPERATIONS (STUDENT & BATCH)
 * ========================================================================== */
type BlessMode = 'BOOST' | 'CHAPTER' | 'NEXT_5' | 'VICTORY';

async function executeStudentBless(studentId: number, batchId: number, mode: BlessMode) {
  const prog = await getOrCreateProgress(studentId, batchId);
  const now = new Date();

  // Always clear proctor lock, strikes, and wrong-attempt penalties on any Bless
  await db.delete(attempts).where(and(eq(attempts.studentId, studentId), eq(attempts.isCorrect, false)));
  await db
    .update(technicalIncidents)
    .set({
      status: 'RESOLVED',
      resolution: 'Cleared via Bless command',
      resolvedAt: now,
    })
    .where(
      and(
        eq(technicalIncidents.studentId, studentId),
        eq(technicalIncidents.category, 'PROCTORING'),
        eq(technicalIncidents.status, 'OPEN')
      )
    );

  if (mode === 'VICTORY') {
    const fin = await applyInstantFinish(studentId, batchId);
    await db
      .update(playerProgress)
      .set({
        proctorLocked: false,
        proctorLockedAt: null,
        proctorWarningsCount: 0,
        proctorLastViolation: null,
        batteryBonusMs: (prog.batteryBonusMs ?? 0) + 3_600_000,
        minigameBonusPoints: (prog.minigameBonusPoints ?? 0) + 100,
        updatedAt: now,
      })
      .where(eq(playerProgress.studentId, studentId));
    return {
      summary: `BLESSED [VICTORY]: 100/100 complete (${fin.counts.correctCount} OK), +100 bonus pts, full battery & locks cleared.`,
    };
  }

  let solvedList: string[] = [];
  if (mode === 'CHAPTER') {
    const chapIds = SERVER_CHALLENGES.filter((c) => c.chapterNumber === prog.currentChapter).map((c) => c.id);
    await applyBulkStationStatus(studentId, batchId, chapIds, 'CORRECT');
    await applyUnlockCutscenes(studentId, false);
    solvedList = chapIds;
  } else if (mode === 'NEXT_5') {
    const existing = await db
      .select({ challengeId: challengeCompletions.challengeId })
      .from(challengeCompletions)
      .where(eq(challengeCompletions.studentId, studentId));
    const doneSet = new Set(existing.map((r) => r.challengeId));
    const next5 = SERVER_CHALLENGES.map((c) => c.id)
      .filter((id) => !doneSet.has(id))
      .slice(0, 5);
    if (next5.length > 0) {
      await applyBulkStationStatus(studentId, batchId, next5, 'CORRECT');
      solvedList = next5;
    }
  }

  const batteryAddMs = mode === 'BOOST' ? 3_600_000 : 1_800_000;
  const bonusAddPts = mode === 'BOOST' ? 50 : 25;

  await db
    .update(playerProgress)
    .set({
      proctorLocked: false,
      proctorLockedAt: null,
      proctorWarningsCount: 0,
      proctorLastViolation: null,
      incorrectSubmissionsCount: 0,
      batteryBonusMs: (prog.batteryBonusMs ?? 0) + batteryAddMs,
      minigameBonusPoints: (prog.minigameBonusPoints ?? 0) + bonusAddPts,
      updatedAt: now,
    })
    .where(eq(playerProgress.studentId, studentId));

  await recomputeStudentProgressCounts(studentId);

  const summary =
    mode === 'CHAPTER'
      ? `BLESSED [CHAPTER 0${prog.currentChapter}]: Cleared all ${solvedList.length} stations in Chapter 0${prog.currentChapter}, +30m battery, +25 pts & cleared locks.`
      : mode === 'NEXT_5'
        ? `BLESSED [NEXT ${solvedList.length}]: Solved ${solvedList.join(', ') || 'all remaining'}, +30m battery, +25 pts & cleared locks.`
        : `BLESSED [BOOST]: Full +60m battery recharge, +50 bonus pts, 0 wrong tries & proctor locks cleared.`;
  return { summary };
}

adminGodRouter.post('/students/:id/bless', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    if (!hasSovereignPowers(req.adminUser)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }
    const found = await db.select().from(students).where(eq(students.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    const st = found[0];
    if (!st.batchId) {
      return res.status(400).json({ error: 'Student is not assigned to a batch.' });
    }
    const rawMode = String(req.body?.mode ?? 'BOOST').trim().toUpperCase();
    const mode: BlessMode =
      rawMode === 'CHAPTER' || rawMode === 'NEXT_5' || rawMode === 'VICTORY' ? rawMode : 'BOOST';

    const result = await executeStudentBless(st.id, st.batchId, mode);
    realtimeHub.sendSessionCommand(st.id, {
      action: 'SYNC',
      reason: 'System energy recharged and workstation stabilized.',
    });

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: `BLESS_${mode}`,
      targetType: 'STUDENT',
      targetId: st.competitionId,
      details: { mode },
    });

    return res.json({
      ok: true,
      message: `${st.fullName} (${st.competitionId}) — ${result.summary}`,
    });
  } catch (err) {
    console.error('Student bless error:', err);
    return res.status(500).json({ error: 'Bless operation failed.' });
  }
});

adminGodRouter.post('/batches/:batchId/bless', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    if (!hasSovereignPowers(req.adminUser)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const batchId = Number(req.params.batchId);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Invalid batch ID.' });
    }
    const foundB = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
    if (!foundB.length) {
      return res.status(404).json({ error: 'Batch not found.' });
    }
    const batch = foundB[0];
    const batchStudents = await db.select().from(students).where(eq(students.batchId, batchId));
    const now = new Date();
    let blessedCount = 0;

    for (const st of batchStudents) {
      const prog = await getOrCreateProgress(st.id, batchId);
      await db
        .update(playerProgress)
        .set({
          proctorLocked: false,
          proctorLockedAt: null,
          proctorWarningsCount: 0,
          proctorLastViolation: null,
          batteryBonusMs: (prog.batteryBonusMs ?? 0) + 2_700_000,
          minigameBonusPoints: (prog.minigameBonusPoints ?? 0) + 25,
          updatedAt: now,
        })
        .where(eq(playerProgress.studentId, st.id));
      realtimeHub.sendSessionCommand(st.id, {
        action: 'SYNC',
        reason: 'Facility power surge: battery recharged and systems stabilized.',
      });
      blessedCount++;
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'BLESS_BATCH',
      targetType: 'BATCH',
      targetId: batch.batchCode,
      details: { blessedCount },
    });

    return res.json({
      ok: true,
      blessedCount,
      message: `Blessed ${blessedCount} operators in ${batch.batchCode}: +45m battery, +25 bonus pts & cleared all proctor locks.`,
    });
  } catch (err) {
    console.error('Batch bless error:', err);
    return res.status(500).json({ error: 'Batch bless failed.' });
  }
});

/* ============================================================================
 * 4B. BATCH-WIDE MASS-OPS TACTICAL OVERRIDE
 * ========================================================================== */
adminGodRouter.post('/batches/:batchId/god-bulk', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const batchId = Number(req.params.batchId);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Invalid batch ID.' });
    }
    const action = String(req.body?.action ?? '').trim().toUpperCase();
    const foundB = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
    if (!foundB.length) {
      return res.status(404).json({ error: 'Batch not found.' });
    }
    const batch = foundB[0];
    const batchStudents = await db.select().from(students).where(eq(students.batchId, batchId));

    if (action === 'RECOVER_ALL') {
      await pauseBatchStopwatches(batchId, new Date());
      await db
        .update(sessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(sessions.batchId, batchId), ne(sessions.status, 'COMPLETED')));

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_BATCH_RECOVER_ALL',
        targetType: 'BATCH',
        targetId: batch.batchCode,
        details: { studentCount: batchStudents.length },
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'BATCH_RECOVER_ALL',
        competitionId: batch.batchCode,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Released all workstation session locks in ${batch.batchCode} (${batchStudents.length} students can sign in freely).`,
      });
    }

    if (action === 'KICK_ALL') {
      await pauseBatchStopwatches(batchId, new Date());
      await db
        .update(sessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(sessions.batchId, batchId), ne(sessions.status, 'COMPLETED')));
      let pushed = 0;
      for (const st of batchStudents) {
        pushed += realtimeHub.sendSessionCommand(st.id, {
          action: 'KICK',
          reason: `Batch ${batch.batchCode} sessions were reset by Competition Command.`,
        });
      }
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_BATCH_KICK_ALL',
        targetType: 'BATCH',
        targetId: batch.batchCode,
        details: { pushedSockets: pushed },
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'BATCH_KICK_ALL',
        competitionId: batch.batchCode,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Forcibly disconnected all active sessions in ${batch.batchCode} (${pushed} live sockets kicked).`,
      });
    }

    if (action === 'SYNC_ALL') {
      let pushed = 0;
      for (const st of batchStudents) {
        pushed += realtimeHub.sendSessionCommand(st.id, {
          action: 'SYNC',
          reason: `Live facility sync pulse issued for ${batch.batchCode}.`,
        });
      }
      return res.json({
        ok: true,
        message: `Dispatched live SSE sync pulse across ${batch.batchCode} (${pushed} live sockets synced).`,
      });
    }

    if (action === 'TELEPORT_ALL') {
      const targetChapter = Number(req.body?.chapter);
      if (!Number.isInteger(targetChapter) || targetChapter < 1 || targetChapter > 5) {
        return res.status(400).json({ error: 'Chapter must be between 1 and 5.' });
      }
      for (const st of batchStudents) {
        await applyTeleportChapter(st.id, batchId, targetChapter);
        realtimeHub.sendSessionCommand(st.id, {
          action: 'SYNC',
          reason: `Mass sector warp to Chapter 0${targetChapter} issued by Command.`,
        });
      }
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_BATCH_TELEPORT_ALL',
        targetType: 'BATCH',
        targetId: batch.batchCode,
        details: { chapter: targetChapter, affected: batchStudents.length },
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'BATCH_WARP',
        competitionId: batch.batchCode,
        chapter: targetChapter,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Mass-warped ${batchStudents.length} operators in ${batch.batchCode} to Chapter 0${targetChapter}.`,
      });
    }

    return res.status(400).json({ error: `Unsupported batch bulk action: ${action}` });
  } catch (err) {
    console.error('Batch god-bulk error:', err);
    return res.status(500).json({ error: 'Failed to execute batch mass-op.' });
  }
});

/* ============================================================================
 * 5. ROOT://TERMINAL STRICT ALLOWLISTED COMMAND ENGINE (ZERO SHELL EXEC)
 * ========================================================================== */
adminGodRouter.post('/terminal/exec', async (req: AdminAuthRequest, res) => {
  try {
    const rawCommand = String(req.body?.command ?? '').trim();
    if (!rawCommand) {
      return res.status(400).json({ error: 'Empty command.' });
    }
    if (rawCommand.length > 400) {
      return res.status(400).json({ error: 'Command exceeds maximum length (400 chars).' });
    }

    const tokens = rawCommand.split(/\s+/);
    const cmd = tokens[0].toLowerCase();
    const args = tokens.slice(1);
    const lines: Array<{ tone: 'info' | 'ok' | 'warn' | 'err' | 'accent'; text: string }> = [];
    const isSuperAdmin = req.adminUser?.role === 'SUPER_ADMIN';

    if (!isSuperAdmin && SUPER_ADMIN_ONLY_CLI_COMMANDS.has(cmd)) {
      return res.status(403).json({
        ok: false,
        error: 'Elevated Admin clearance required.',
        lines: [
          {
            tone: 'err',
            text: `ACCESS DENIED: "${cmd}" requires elevated Admin clearance. Operator X-Ray & direct overrides are restricted.`,
          },
        ],
      });
    }

    const findStudentByCompId = async (compIdRaw: string) => {
      const compId = compIdRaw.trim().toUpperCase();
      const rows = await db.select().from(students).where(eq(students.competitionId, compId)).limit(1);
      return rows[0] ?? null;
    };

    if (cmd === 'help' || cmd === '?') {
      lines.push(
        {
          tone: 'accent',
          text: isSuperAdmin
            ? 'CHRONOSPHERE ROOT://CLI — ADMIN CLEARANCE (UNRESTRICTED)'
            : 'CHRONOSPHERE CLI — ADMIN CLEARANCE',
        },
        { tone: 'info', text: '  status                               Live node heap, DB ping, SSE sockets, active batches' },
        { tone: 'info', text: '  scan online | scan stuck             List live operators or flag high-friction accounts' },
        { tone: 'info', text: '  hardest                              Top 8 stations by real failure rate across facility' },
        { tone: 'info', text: '  unlock <ID>                          Unlock proctoring-locked student workstation & reset strikes' },
        { tone: 'info', text: '  broadcast <msg> | alert <msg>        Push live COMMAND or ECHO_GLITCH banner to all students' },
        { tone: 'info', text: '  start-batch <CODE> | close-batch <C> Start or close batch stopwatch immediately' },
        { tone: 'info', text: '  audit | clear                        View last 10 audit logs or clear CLI buffer' }
      );
      if (isSuperAdmin) {
        lines.push(
          { tone: 'accent', text: '  [S ADMIN COMMANDS]' },
          { tone: 'info', text: '  whois <COMP_ID>                      Deep X-Ray dossier, access code & last 5 attempts' },
          { tone: 'info', text: '  solve <ID> <Q01|Q01-Q20|CH1|ALL>     Mark single, range, chapter, or all stations CORRECT' },
          { tone: 'info', text: '  incorrect <ID> <Q01|Q01-Q20|CH1>     Mark single, range, or chapter stations INCORRECT (0 pts)' },
          { tone: 'info', text: '  pending <ID> <Q01|Q01-Q20|CH1>       Revert station(s) back to PENDING (unsolved)' },
          { tone: 'info', text: '  clear-fails <ID>                     Forgive wrong-attempt penalty counter (reset to 0)' },
          { tone: 'info', text: '  cutscenes <ID>                       Unlock mandatory cutscenes CS01–CS05' },
          { tone: 'info', text: '  finish <ID>                          Instant valid completion (100/100 + CS06)' },
          { tone: 'info', text: '  freeze <ID> | unfreeze <ID>          Block or re-enable student login immediately' },
          { tone: 'info', text: '  kick <ID> | teleport <ID> <1-5>      Disconnect session or warp operator live to Chapter 1–5' },
          { tone: 'info', text: '  reset-progress <ID>                  Wipe student run back to clean Chapter 01 start' }
        );
      }
      if (hasSovereignPowers(req.adminUser)) {
        lines.push(
          { tone: 'accent', text: '  [EXTENDED OPS]' },
          { tone: 'ok', text: '  bless <ID> [boost|chapter|next5|victory]   Bless operator (battery, bonus, unlock, or auto-clear)' },
          { tone: 'ok', text: '  bless-batch <BATCH_CODE>                   Bless every operator in a batch (+45m battery, unlock)' }
        );
      }
      return res.json({ ok: true, lines });
    }

    if (cmd === 'status') {
      const t0 = performance.now();
      await db.execute(sql`SELECT 1`);
      const pingMs = (performance.now() - t0).toFixed(1);
      const mem = process.memoryUsage();
      const sse = realtimeHub.getConnectedCounts();
      const [stCount, runningBatches] = await Promise.all([
        db.select({ id: students.id }).from(students),
        db.select().from(batches).where(eq(batches.status, 'RUNNING')),
      ]);

      lines.push(
        { tone: 'accent', text: `NODE CLUSTER // PID ${process.pid} · ${process.version}` },
        { tone: 'ok', text: `  DB PING       : ${pingMs} ms (PostgreSQL ONLINE)` },
        { tone: 'info', text: `  MEMORY HEAP   : ${(mem.heapUsed / 1024 / 1024).toFixed(1)} MB / ${(mem.heapTotal / 1024 / 1024).toFixed(1)} MB (RSS ${(mem.rss / 1024 / 1024).toFixed(1)} MB)` },
        { tone: 'info', text: `  UPTIME        : ${Math.round(process.uptime())}s` },
        { tone: 'info', text: `  SSE SOCKETS   : ${sse.total} total (${sse.studentsConnected} students · ${sse.adminsConnected} admins)` },
        { tone: 'info', text: `  ROSTER SIZE   : ${stCount.length} students` },
        {
          tone: runningBatches.length ? 'ok' : 'warn',
          text: `  RUNNING BATCH : ${runningBatches.length ? runningBatches.map((b) => b.batchCode).join(', ') : 'NONE'}`,
        }
      );
      return res.json({ ok: true, lines });
    }

    if (cmd === 'scan') {
      const mode = (args[0] || 'online').toLowerCase();
      const [allStudents, allProg, allSess] = await Promise.all([
        db.select().from(students).orderBy(asc(students.competitionId)),
        db.select().from(playerProgress),
        db.select().from(sessions).orderBy(desc(sessions.createdAt)),
      ]);
      const progMap = new Map(allProg.map((p) => [p.studentId, p]));
      const latestSess = new Map<number, typeof allSess[number]>();
      for (const s of allSess) {
        if (!latestSess.has(s.studentId)) latestSess.set(s.studentId, s);
      }
      const now = Date.now();

      if (mode === 'online') {
        const onlineRows = allStudents.filter((st) => {
          const s = latestSess.get(st.id);
          return s && s.connected && (s.status === 'ACTIVE' || s.status === 'WAITING') && now - s.lastHeartbeatAt.getTime() < 90_000;
        });
        lines.push({ tone: 'accent', text: `LIVE OPERATORS ONLINE (${onlineRows.length})` });
        if (!onlineRows.length) {
          lines.push({ tone: 'warn', text: '  No active student heartbeats in the last 90 seconds.' });
        } else {
          for (const st of onlineRows.slice(0, 25)) {
            const p = progMap.get(st.id);
            lines.push({
              tone: 'ok',
              text: `  ${st.competitionId.padEnd(14)} ${st.fullName.slice(0, 22).padEnd(23)} CH0${p?.currentChapter ?? 1}  ${String(p?.completedChallengesCount ?? 0).padStart(3)}/100 (${p?.correctChallengesCount ?? 0} OK)`,
            });
          }
          if (onlineRows.length > 25) {
            lines.push({ tone: 'info', text: `  ... +${onlineRows.length - 25} more online operators` });
          }
        }
        return res.json({ ok: true, lines });
      }

      if (mode === 'stuck') {
        const flagged = allStudents
          .map((st) => {
            const p = progMap.get(st.id);
            const s = latestSess.get(st.id);
            const ageSec = s ? Math.round((now - s.lastHeartbeatAt.getTime()) / 1000) : null;
            return { st, p, s, ageSec };
          })
          .filter(
            ({ p, s, ageSec }) =>
              (p && p.incorrectSubmissionsCount >= 5 && p.completedChallengesCount < 100) ||
              (s && s.status === 'ACTIVE' && ageSec !== null && ageSec > 120)
          )
          .slice(0, 20);

        lines.push({ tone: 'accent', text: `STUCK / HIGH-FRICTION RADAR (${flagged.length} flagged)` });
        if (!flagged.length) {
          lines.push({ tone: 'ok', text: '  All active operators progressing normally. Zero anomalies.' });
        } else {
          for (const item of flagged) {
            lines.push({
              tone: 'warn',
              text: `  ${item.st.competitionId.padEnd(14)} CH0${item.p?.currentChapter ?? 1}  Solved:${item.p?.completedChallengesCount ?? 0}  WrongSub:${item.p?.incorrectSubmissionsCount ?? 0}  Heartbeat:${item.ageSec !== null ? `${item.ageSec}s` : 'none'}`,
            });
          }
        }
        return res.json({ ok: true, lines });
      }

      lines.push({ tone: 'err', text: `Unknown scan mode "${mode}". Use: scan online | scan stuck` });
      return res.json({ ok: false, lines });
    }

    if (cmd === 'whois') {
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: whois <COMPETITION_ID>' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Operator "${args[0].toUpperCase()}" not found.` }] });
      }
      const [progRows, sessRows, attRows] = await Promise.all([
        db.select().from(playerProgress).where(eq(playerProgress.studentId, st.id)).limit(1),
        db.select().from(sessions).where(eq(sessions.studentId, st.id)).orderBy(desc(sessions.createdAt)).limit(1),
        db.select().from(attempts).where(eq(attempts.studentId, st.id)).orderBy(desc(attempts.createdAt)).limit(5),
      ]);
      const p = progRows[0];
      const s = sessRows[0];
      lines.push(
        { tone: 'accent', text: `DOSSIER // ${st.competitionId} — ${st.fullName}` },
        { tone: 'info', text: `  CLASS/SEC   : Class ${st.className}-${st.section} · Active=${st.isActive ? 'YES' : 'NO'}` },
        { tone: 'ok', text: `  ACCESS CODE : ${decryptAccessCode(st.accessCodeEnc) || '(reset required)'}` },
        { tone: 'info', text: `  SESSION     : ${s ? `${s.status} (connected=${s.connected})` : 'NOT_STARTED'}` },
        {
          tone: 'info',
          text: `  PROGRESS    : CH0${p?.currentChapter ?? 1} (${p?.currentSector ?? 'SECTOR_1'}) · ${p?.completedChallengesCount ?? 0}/100 (${p?.correctChallengesCount ?? 0} OK / ${p?.incorrectChallengesCount ?? 0} ERR · ${p?.incorrectSubmissionsCount ?? 0} wrong tries)`,
        }
      );
      if (attRows.length) {
        lines.push({ tone: 'accent', text: '  LAST 5 ATTEMPTS:' });
        for (const a of attRows) {
          lines.push({
            tone: a.isCorrect ? 'ok' : 'warn',
            text: `    ${a.challengeId} · ${a.isCorrect ? 'PASS' : 'FAIL'} · ${a.createdAt.toISOString().slice(11, 19)} UTC`,
          });
        }
      }
      return res.json({ ok: true, lines });
    }

    if (cmd === 'hardest') {
      const recent = await db.select().from(attempts).orderBy(desc(attempts.createdAt)).limit(1000);
      const map = new Map<string, { pass: number; fail: number }>();
      for (const a of recent) {
        const cur = map.get(a.challengeId) ?? { pass: 0, fail: 0 };
        if (a.isCorrect) cur.pass++;
        else cur.fail++;
        map.set(a.challengeId, cur);
      }
      const ranked = Array.from(map.entries())
        .map(([id, v]) => ({ id, ...v, rate: Math.round((v.fail / Math.max(1, v.pass + v.fail)) * 100) }))
        .sort((a, b) => b.fail - a.fail)
        .slice(0, 8);
      lines.push({ tone: 'accent', text: 'TOP BOTTLENECK STATIONS (RECENT 1,000 ATTEMPTS)' });
      if (!ranked.length) {
        lines.push({ tone: 'info', text: '  No puzzle attempts logged yet.' });
      } else {
        for (const r of ranked) {
          const title = CHALLENGE_BY_ID[r.id]?.title || r.id;
          lines.push({
            tone: r.rate >= 60 ? 'err' : 'warn',
            text: `  ${r.id}  ${String(r.rate).padStart(3)}% FAIL  (${r.fail} fail / ${r.pass} pass)  ${title}`,
          });
        }
      }
      return res.json({ ok: true, lines });
    }

    if (cmd === 'broadcast' || cmd === 'alert') {
      const msg = args.join(' ').trim();
      if (!msg) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Usage: ${cmd} <message>` }] });
      }
      const severity: BroadcastSeverity = cmd === 'alert' ? 'ECHO_GLITCH' : 'INFO';
      const payload: AdminBroadcastPayload = {
        id: `bcast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        message: msg.slice(0, 280),
        severity,
        sender: req.adminUser!.displayName || req.adminUser!.email,
        scopeLabel: 'ALL ACTIVE OPERATORS',
        ts: new Date().toISOString(),
      };
      const delivered = realtimeHub.broadcastToStudents(payload);
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_BROADCAST',
        targetType: 'GLOBAL',
        targetId: severity,
        details: { message: payload.message, delivered },
      });
      lines.push({
        tone: 'ok',
        text: `TRANSMITTED [${severity}] to ${delivered} live SSE socket(s): "${payload.message}"`,
      });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'kick') {
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: kick <COMPETITION_ID>' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Operator "${args[0].toUpperCase()}" not found.` }] });
      }
      await pauseStudentStopwatch(st.id, new Date());
      await db
        .update(sessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(sessions.studentId, st.id), ne(sessions.status, 'COMPLETED')));
      const pushed = realtimeHub.sendSessionCommand(st.id, {
        action: 'KICK',
        reason: 'Disconnected by Root Command.',
      });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_KICK',
        targetType: 'STUDENT',
        targetId: st.competitionId,
      });
      lines.push({ tone: 'ok', text: `REVOKED active session for ${st.competitionId} (${st.fullName}) · SSE push=${pushed}` });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'teleport') {
      if (!args[0] || !args[1]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: teleport <COMPETITION_ID> <1-5>' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st || !st.batchId) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Operator not found or unassigned to a batch.' }] });
      }
      const chap = Number(args[1]);
      if (!Number.isInteger(chap) || chap < 1 || chap > 5) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Chapter must be 1, 2, 3, 4, or 5.' }] });
      }
      const warp = await applyTeleportChapter(st.id, st.batchId, chap);
      realtimeHub.sendSessionCommand(st.id, { action: 'SYNC', reason: `Relocated to Chapter ${chap}.` });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_TELEPORT',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: warp,
      });
      lines.push({ tone: 'ok', text: `WARPED ${st.competitionId} -> CH0${chap} (${warp.sectorName})` });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'solve' || cmd === 'incorrect' || cmd === 'pending') {
      if (!args[0] || !args[1]) {
        return res.json({
          ok: false,
          lines: [{ tone: 'err', text: `Usage: ${cmd} <COMPETITION_ID> <Q01 | Q01-Q20 | CH1..CH5 | ALL>` }],
        });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st || !st.batchId) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Operator not found or unassigned to a batch.' }] });
      }
      const spec = args.slice(1).join(',');
      const ids = parseStationSpec(spec);
      if (!ids.length) {
        return res.json({
          ok: false,
          lines: [{ tone: 'err', text: `Invalid station selector "${spec}". Examples: Q05, Q01-Q20, CH2, ALL.` }],
        });
      }
      const targetStatus = cmd === 'solve' ? 'CORRECT' : cmd === 'incorrect' ? 'INCORRECT' : 'PENDING';
      const result = await applyBulkStationStatus(st.id, st.batchId, ids, targetStatus);
      realtimeHub.sendSessionCommand(st.id, {
        action: 'SYNC',
        reason: `Command set ${ids.length} station(s) to ${targetStatus}.`,
      });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: `CLI_BULK_${targetStatus}`,
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: { count: ids.length, spec },
      });
      lines.push({
        tone: targetStatus === 'CORRECT' ? 'ok' : 'warn',
        text: `OVERRIDE ACCEPTED: ${st.competitionId} -> ${ids.length} station(s) set ${targetStatus} [Score: ${result.counts.correctCount} OK / ${result.counts.incorrectCount} ERR · ${result.counts.completedCount}/100]`,
      });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'clear-fails') {
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: clear-fails <COMPETITION_ID>' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Operator "${args[0].toUpperCase()}" not found.` }] });
      }
      await db.delete(attempts).where(and(eq(attempts.studentId, st.id), eq(attempts.isCorrect, false)));
      await recomputeStudentProgressCounts(st.id);
      realtimeHub.sendSessionCommand(st.id, { action: 'SYNC', reason: 'Wrong-attempt penalties cleared by Command.' });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_CLEAR_FAILS',
        targetType: 'STUDENT',
        targetId: st.competitionId,
      });
      lines.push({ tone: 'ok', text: `PENALTY WIPED: ${st.competitionId} wrong attempts reset to 0.` });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'cutscenes') {
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: cutscenes <COMPETITION_ID>' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Operator "${args[0].toUpperCase()}" not found.` }] });
      }
      await applyUnlockCutscenes(st.id, false);
      realtimeHub.sendSessionCommand(st.id, { action: 'SYNC', reason: 'Cutscenes CS01–CS05 unlocked by Command.' });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_UNLOCK_CUTSCENES',
        targetType: 'STUDENT',
        targetId: st.competitionId,
      });
      lines.push({ tone: 'ok', text: `UNLOCKED CS01–CS05 for ${st.competitionId}.` });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'finish') {
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: finish <COMPETITION_ID>' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st || !st.batchId) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Operator not found or unassigned to a batch.' }] });
      }
      const fin = await applyInstantFinish(st.id, st.batchId);
      realtimeHub.sendSessionCommand(st.id, { action: 'SYNC', reason: 'Run finalized by Competition Command.' });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_INSTANT_FINISH',
        targetType: 'STUDENT',
        targetId: st.competitionId,
      });
      lines.push({
        tone: 'ok',
        text: `FINALIZED VALID COMPLETION for ${st.competitionId}: ${fin.counts.correctCount} OK / ${fin.counts.incorrectCount} ERR · CS01–CS06 complete.`,
      });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'freeze' || cmd === 'unfreeze') {
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Usage: ${cmd} <COMPETITION_ID>` }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Operator "${args[0].toUpperCase()}" not found.` }] });
      }
      const nextActive = cmd === 'unfreeze';
      await db.update(students).set({ isActive: nextActive }).where(eq(students.id, st.id));
      if (!nextActive) {
        await pauseStudentStopwatch(st.id, new Date());
        await db
          .update(sessions)
          .set({ status: 'REVOKED', connected: false })
          .where(and(eq(sessions.studentId, st.id), ne(sessions.status, 'COMPLETED')));
        realtimeHub.sendSessionCommand(st.id, { action: 'KICK', reason: 'Account frozen by Root Command.' });
      }
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: nextActive ? 'CLI_UNFREEZE' : 'CLI_FREEZE',
        targetType: 'STUDENT',
        targetId: st.competitionId,
      });
      lines.push({
        tone: nextActive ? 'ok' : 'warn',
        text: `${nextActive ? 'UNFROZEN' : 'FROZEN & KICKED'}: ${st.competitionId} (${st.fullName})`,
      });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'unlock') {
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: unlock <COMPETITION_ID>' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Operator "${args[0].toUpperCase()}" not found.` }] });
      }
      const now = new Date();
      if (st.batchId) {
        await getOrCreateProgress(st.id, st.batchId);
      }
      await db
        .update(playerProgress)
        .set({
          proctorLocked: false,
          proctorLockedAt: null,
          proctorWarningsCount: 0,
          proctorLastViolation: null,
          updatedAt: now,
        })
        .where(eq(playerProgress.studentId, st.id));

      const actorName = req.adminUser!.username || req.adminUser!.email;
      await db
        .update(technicalIncidents)
        .set({
          status: 'RESOLVED',
          resolution: `Unlocked via CLI by Admin (${actorName})`,
          resolvedAt: now,
        })
        .where(
          and(
            eq(technicalIncidents.studentId, st.id),
            eq(technicalIncidents.category, 'PROCTORING'),
            eq(technicalIncidents.status, 'OPEN')
          )
        );

      const pushed = realtimeHub.sendSessionCommand(st.id, {
        action: 'SYNC',
        reason: 'Workstation unlocked by Administrator. Return to Fullscreen to continue.',
      });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_UNLOCK_PROCTOR',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: { pushedSockets: pushed, role: req.adminUser!.role },
      });
      realtimeHub.broadcastAdminEvent('student:proctor_unlocked', {
        studentId: st.id,
        competitionId: st.competitionId,
        fullName: st.fullName,
        unlockedBy: actorName,
        admin: actorName,
      });
      lines.push({
        tone: 'ok',
        text: `UNLOCKED WORKSTATION: ${st.competitionId} (${st.fullName}) · Proctoring strikes reset to 0/2.`,
      });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'reset-progress') {
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: reset-progress <COMPETITION_ID>' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st || !st.batchId) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Operator not found or unassigned to a batch.' }] });
      }
      await applyResetProgress(st.id, st.batchId);
      realtimeHub.sendSessionCommand(st.id, { action: 'SYNC', reason: 'Mission reset by Command.' });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_RESET_PROGRESS',
        targetType: 'STUDENT',
        targetId: st.competitionId,
      });
      lines.push({ tone: 'warn', text: `WIPED run for ${st.competitionId} (${st.fullName}). Restored to Q01.` });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'start-batch' || cmd === 'close-batch') {
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Usage: ${cmd} <BATCH_CODE>` }] });
      }
      const code = args[0].toUpperCase();
      const foundB = await db.select().from(batches).where(eq(batches.batchCode, code)).limit(1);
      if (!foundB.length) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Batch "${code}" not found.` }] });
      }
      const batch = foundB[0];
      const now = new Date();
      let updated;
      if (cmd === 'start-batch') {
        const exp = new Date(now.getTime() + 12 * 60 * 60_000);
        const rows = await db
          .update(batches)
          .set({ status: 'RUNNING', startedAt: now, deadlineAt: null, closedAt: null, loginOpenedAt: batch.loginOpenedAt || now })
          .where(eq(batches.id, batch.id))
          .returning();
        updated = rows[0];
        await db
          .update(sessions)
          .set({ status: 'ACTIVE', expiresAt: exp })
          .where(and(eq(sessions.batchId, batch.id), eq(sessions.status, 'WAITING')));
        await startConnectedBatchStopwatches(batch.id, now);
      } else {
        const rows = await db
          .update(batches)
          .set({ status: 'CLOSED', closedAt: now })
          .where(eq(batches.id, batch.id))
          .returning();
        updated = rows[0];
        await pauseBatchStopwatches(batch.id, now);
        await db
          .update(sessions)
          .set({ status: 'EXPIRED', connected: false })
          .where(and(eq(sessions.batchId, batch.id), inArray(sessions.status, ['ACTIVE', 'WAITING'])));
      }
      const serialized = serializeBatch(updated);
      realtimeHub.broadcastBatchUpdate(batch.id, serialized);
      realtimeHub.broadcastAdminEvent('batch:changed', { batchId: batch.id, status: updated.status });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: `CLI_${cmd.toUpperCase().replace('-', '_')}`,
        targetType: 'BATCH',
        targetId: code,
      });
      lines.push({ tone: 'ok', text: `BATCH ${code} -> ${updated.status}` });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'audit') {
      const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(10);
      lines.push({ tone: 'accent', text: 'LAST 10 IMMUTABLE AUDIT LOGS' });
      for (const l of logs) {
        lines.push({
          tone: 'info',
          text: `  ${l.createdAt.toISOString().slice(11, 19)}  ${l.action.padEnd(26)} ${l.targetType}:${l.targetId}  by ${l.actorId}`,
        });
      }
      return res.json({ ok: true, lines });
    }

    if (cmd === 'bless') {
      if (!hasSovereignPowers(req.adminUser)) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Unknown command "${cmd}". Type "help" for available root commands.` }] });
      }
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: bless <COMPETITION_ID> [boost|chapter|next5|victory]' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st || !st.batchId) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Operator not found or unassigned to a batch.' }] });
      }
      const modeArg = (args[1] || 'boost').toLowerCase();
      const mode: BlessMode =
        modeArg === 'chapter'
          ? 'CHAPTER'
          : modeArg === 'next5' || modeArg === 'next_5'
            ? 'NEXT_5'
            : modeArg === 'victory'
              ? 'VICTORY'
              : 'BOOST';
      const result = await executeStudentBless(st.id, st.batchId, mode);
      realtimeHub.sendSessionCommand(st.id, {
        action: 'SYNC',
        reason: 'System energy recharged and workstation stabilized.',
      });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: `CLI_BLESS_${mode}`,
        targetType: 'STUDENT',
        targetId: st.competitionId,
      });
      lines.push({ tone: 'ok', text: `${st.competitionId} (${st.fullName}) -> ${result.summary}` });
      return res.json({ ok: true, lines });
    }

    if (cmd === 'bless-batch') {
      if (!hasSovereignPowers(req.adminUser)) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Unknown command "${cmd}". Type "help" for available root commands.` }] });
      }
      if (!args[0]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: bless-batch <BATCH_CODE>' }] });
      }
      const code = args[0].toUpperCase();
      const foundB = await db.select().from(batches).where(eq(batches.batchCode, code)).limit(1);
      if (!foundB.length) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Batch "${code}" not found.` }] });
      }
      const batch = foundB[0];
      const batchStudents = await db.select().from(students).where(eq(students.batchId, batch.id));
      const now = new Date();
      for (const st of batchStudents) {
        const prog = await getOrCreateProgress(st.id, batch.id);
        await db
          .update(playerProgress)
          .set({
            proctorLocked: false,
            proctorLockedAt: null,
            proctorWarningsCount: 0,
            proctorLastViolation: null,
            batteryBonusMs: (prog.batteryBonusMs ?? 0) + 2_700_000,
            minigameBonusPoints: (prog.minigameBonusPoints ?? 0) + 25,
            updatedAt: now,
          })
          .where(eq(playerProgress.studentId, st.id));
        realtimeHub.sendSessionCommand(st.id, {
          action: 'SYNC',
          reason: 'Facility power surge: battery recharged and systems stabilized.',
        });
      }
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_BLESS_BATCH',
        targetType: 'BATCH',
        targetId: code,
        details: { blessedCount: batchStudents.length },
      });
      lines.push({
        tone: 'ok',
        text: `BLESSED BATCH ${code}: ${batchStudents.length} operators (+45m battery, +25 bonus pts, locks cleared).`,
      });
      return res.json({ ok: true, lines });
    }

    return res.json({
      ok: false,
      lines: [{ tone: 'err', text: `Unknown command "${cmd}". Type "help" for available root commands.` }],
    });
  } catch (err) {
    console.error('Root CLI exec error:', err);
    return res.status(500).json({ error: 'Command execution failed.' });
  }
});
