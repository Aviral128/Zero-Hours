import { Router } from 'express';
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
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
} from '../../db/schema.ts';
import { decryptAccessCode, type AdminAuthRequest } from '../auth.ts';
import { getOrCreateProgress, logAudit, serializeBatch } from '../competition.ts';
import { CHALLENGE_BY_ID, SERVER_CHALLENGES } from '../puzzles/catalog.ts';
import { realtimeHub, type AdminBroadcastPayload } from '../realtime.ts';
import { SECTOR_BY_CHAPTER, WORLD_MAPS } from '../../shared/worldMaps.ts';
import { TOTAL_CHALLENGES } from '../../shared/types.ts';

export const adminGodRouter = Router();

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
    }
  }

  for (const [chapNum, ids] of chapterMap.entries()) {
    if (ids.every((id) => completedSet.has(id))) {
      await db
        .insert(chapterCompletions)
        .values({ studentId, chapterNumber: chapNum })
        .onConflictDoNothing();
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

async function applyForceSolve(studentId: number, batchId: number, challengeId: string) {
  const def = CHALLENGE_BY_ID[challengeId];
  if (!def) {
    throw new Error(`Unknown challenge ID: ${challengeId}`);
  }
  await getOrCreateProgress(studentId, batchId);

  await db
    .insert(challengeCompletions)
    .values({
      studentId,
      challengeId: def.id,
      outcome: 'CORRECT',
      attemptsCount: 1,
    })
    .onConflictDoUpdate({
      target: [challengeCompletions.studentId, challengeCompletions.challengeId],
      set: { outcome: 'CORRECT', completedAt: new Date() },
    });

  const counts = await recomputeStudentProgressCounts(studentId);
  return { challenge: def, counts };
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
  await Promise.all([
    db.delete(challengeCompletions).where(eq(challengeCompletions.studentId, studentId)),
    db.delete(obstacleCompletions).where(eq(obstacleCompletions.studentId, studentId)),
    db.delete(chapterCompletions).where(eq(chapterCompletions.studentId, studentId)),
    db.delete(cutsceneCheckpoints).where(eq(cutsceneCheckpoints.studentId, studentId)),
    db.delete(evidenceInventory).where(eq(evidenceInventory.studentId, studentId)),
    db.delete(attempts).where(eq(attempts.studentId, studentId)),
    db.delete(competitionResults).where(eq(competitionResults.studentId, studentId)),
  ]);

  const mapDef = WORLD_MAPS.SECTOR_1_ENGINEERING;
  await getOrCreateProgress(studentId, batchId);
  await db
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
      completedChallengesCount: 0,
      correctChallengesCount: 0,
      incorrectChallengesCount: 0,
      incorrectSubmissionsCount: 0,
      startedPlayingAt: null,
      completedGameAt: null,
      updatedAt: new Date(),
    })
    .where(eq(playerProgress.studentId, studentId));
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
adminGodRouter.get('/students/:id/dossier', async (req: AdminAuthRequest, res) => {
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
      })
      .from(students)
      .leftJoin(batches, eq(students.batchId, batches.id))
      .where(eq(students.id, id))
      .limit(1);

    if (!found.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const st = found[0];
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

    const stationMatrix = SERVER_CHALLENGES.map((def) => {
      const rec = outcomeMap.get(def.id);
      return {
        id: def.id,
        chapter: def.chapterNumber,
        obstacle: def.obstacleNumber,
        title: def.title,
        category: def.category,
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
          }
        : null,
      stationMatrix,
      recentAttempts: attemptRows.map((a) => ({
        id: a.id,
        challengeId: a.challengeId,
        title: CHALLENGE_BY_ID[a.challengeId]?.title || a.challengeId,
        isCorrect: a.isCorrect,
        createdAt: a.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Student dossier error:', err);
    return res.status(500).json({ error: 'Failed to load operator dossier.' });
  }
});

/* ============================================================================
 * 4. LIVE OPERATOR GOD-INTERVENTIONS (TELEPORT / FORCE-SOLVE / KICK / RESET)
 * ========================================================================== */
adminGodRouter.post('/students/:id/god-action', async (req: AdminAuthRequest, res) => {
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

    if (action === 'FORCE_SOLVE') {
      const challengeId = String(req.body?.challengeId ?? '').trim().toUpperCase();
      if (!CHALLENGE_BY_ID[challengeId]) {
        return res.status(400).json({ error: `Invalid station ID "${challengeId}". Use Q01–Q100.` });
      }
      const result = await applyForceSolve(id, st.batchId, challengeId);
      realtimeHub.sendSessionCommand(id, {
        action: 'SYNC',
        reason: `Command verified station ${challengeId} (${result.challenge.title}).`,
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'GOD_FORCE_SOLVE',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: { challengeId, completedCount: result.counts.completedCount },
      });
      realtimeHub.broadcastAdminEvent('god:action', {
        action: 'FORCE_SOLVE',
        competitionId: st.competitionId,
        challengeId,
        admin: req.adminUser!.username || req.adminUser!.email,
      });

      return res.json({
        ok: true,
        message: `Station ${challengeId} marked CORRECT for ${st.competitionId} (${result.counts.completedCount}/${TOTAL_CHALLENGES}).`,
        counts: result.counts,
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

    const findStudentByCompId = async (compIdRaw: string) => {
      const compId = compIdRaw.trim().toUpperCase();
      const rows = await db.select().from(students).where(eq(students.competitionId, compId)).limit(1);
      return rows[0] ?? null;
    };

    if (cmd === 'help' || cmd === '?') {
      lines.push(
        { tone: 'accent', text: 'CHRONOSPHERE ROOT://CLI — AVAILABLE COMMANDS' },
        { tone: 'info', text: '  status                         Live node heap, DB ping, SSE sockets, active batches' },
        { tone: 'info', text: '  scan online                    List all currently connected live operators' },
        { tone: 'info', text: '  scan stuck                     Detect operators with high wrong attempts or idle >2m' },
        { tone: 'info', text: '  whois <COMP_ID>                Deep dossier, access code & last 5 attempts' },
        { tone: 'info', text: '  hardest                        Top 8 stations by real failure rate across facility' },
        { tone: 'info', text: '  broadcast <message>            Push live COMMAND banner to all connected students' },
        { tone: 'info', text: '  alert <message>                Push ECHO_GLITCH red alert to all connected students' },
        { tone: 'info', text: '  kick <COMP_ID>                 Forcibly revoke & disconnect student session' },
        { tone: 'info', text: '  teleport <COMP_ID> <1-5>       Warp student live to Chapter 1–5' },
        { tone: 'info', text: '  solve <COMP_ID> <Q01-Q100>     God-override: mark station CORRECT for student' },
        { tone: 'info', text: '  reset-progress <COMP_ID>       Wipe student run back to clean Chapter 01 start' },
        { tone: 'info', text: '  start-batch <BATCH_CODE>       Start batch stopwatch immediately' },
        { tone: 'info', text: '  close-batch <BATCH_CODE>       Close batch & conclude all active sessions' },
        { tone: 'info', text: '  audit                          Show last 10 root/admin audit events' },
        { tone: 'info', text: '  clear                          Clear local terminal buffer' }
      );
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

    if (cmd === 'solve') {
      if (!args[0] || !args[1]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Usage: solve <COMPETITION_ID> <Q01-Q100>' }] });
      }
      const st = await findStudentByCompId(args[0]);
      if (!st || !st.batchId) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: 'Operator not found or unassigned to a batch.' }] });
      }
      const qid = args[1].toUpperCase();
      if (!CHALLENGE_BY_ID[qid]) {
        return res.json({ ok: false, lines: [{ tone: 'err', text: `Invalid station "${qid}". Expected Q01–Q100.` }] });
      }
      const result = await applyForceSolve(st.id, st.batchId, qid);
      realtimeHub.sendSessionCommand(st.id, { action: 'SYNC', reason: `Station ${qid} verified by Command.` });
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'CLI_FORCE_SOLVE',
        targetType: 'STUDENT',
        targetId: st.competitionId,
        details: { challengeId: qid },
      });
      lines.push({
        tone: 'ok',
        text: `OVERRIDE ACCEPTED: ${st.competitionId} -> ${qid} (${result.challenge.title}) [${result.counts.completedCount}/100]`,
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
      } else {
        const rows = await db
          .update(batches)
          .set({ status: 'CLOSED', closedAt: now })
          .where(eq(batches.id, batch.id))
          .returning();
        updated = rows[0];
        await db
          .update(sessions)
          .set({ status: 'EXPIRED', connected: false })
          .where(and(eq(sessions.batchId, batch.id), ne(sessions.status, 'COMPLETED')));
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

    return res.json({
      ok: false,
      lines: [{ tone: 'err', text: `Unknown command "${cmd}". Type "help" for available root commands.` }],
    });
  } catch (err) {
    console.error('Root CLI exec error:', err);
    return res.status(500).json({ error: 'Command execution failed.' });
  }
});
