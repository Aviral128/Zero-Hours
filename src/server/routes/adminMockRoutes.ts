import { Router } from 'express';
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { db } from '../../db/index.ts';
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
  decryptAccessCode,
  encryptAccessCode,
  generateReadableAccessCode,
  hashAccessCode,
  requireSuperAdmin,
  type AdminAuthRequest,
} from '../auth.ts';
import {
  buildCsv,
  computeStudentLiveElapsedMs,
  formatElapsedHms,
  getTimerStatusLabel,
  logAudit,
} from '../competition.ts';
import {
  getOrCreateMockProgress,
  pauseMockBatchStopwatches,
  pauseMockStopwatch,
  recordMockCompletion,
  serializeMockBatch,
  startConnectedMockBatchStopwatches,
} from '../mockEngine.ts';
import {
  MOCK_CHALLENGE_BY_ID,
  MOCK_SERVER_CHALLENGES,
  getMockStudentSlotMapping,
} from '../puzzles/mockCatalog.ts';
import { generateMockQuestionsPdfBuffer } from '../puzzles/questionsPdf.ts';
import { realtimeHub } from '../realtime.ts';
import {
  generatePatternAccessCodes,
  parseValidIdArray,
  sanitizeBatchCode,
  sanitizeCustomAccessCode,
} from '../codeUtils.ts';
import { ensureMockSeeded, getActiveGameMode, setActiveGameMode } from '../systemMode.ts';
import {
  MOCK_DEFAULT_DURATION_MINUTES,
  MOCK_OBSTACLES_COUNT,
  MOCK_TOTAL_CHALLENGES,
  type GameMode,
} from '../../shared/types.ts';
import { WORLD_MAPS } from '../../shared/worldMaps.ts';
import { parseCsvRows } from '../puzzles/questionImporter.ts';

export const adminMockRouter = Router();

function formatValidationPreview(rule: Record<string, unknown>): string {
  const type = String(rule.type || '');
  if (type === 'EXACT_STRING') return String(rule.expected ?? '');
  if (type === 'EXACT_NUMBER') {
    return rule.tolerance ? `${rule.expected} (±${rule.tolerance})` : String(rule.expected ?? '');
  }
  if (type === 'NUMBER_LIST' || type === 'ORDERED_LIST') {
    return Array.isArray(rule.expected) ? rule.expected.join(' → ') : '';
  }
  if (type === 'UNORDERED_SET') {
    return Array.isArray(rule.expected) ? rule.expected.join(', ') : '';
  }
  if (type === 'MAP_EXACT') {
    const obj = (rule.expected || {}) as Record<string, unknown>;
    return Object.entries(obj)
      .map(([k, v]) => `${k}=${v}`)
      .join(' · ');
  }
  if (type === 'ANY_OF_MAPS') {
    const list = Array.isArray(rule.expectedList) ? rule.expectedList : [];
    const first = (list[0] || {}) as Record<string, unknown>;
    return Object.entries(first)
      .map(([k, v]) => `${k}=${v}`)
      .join(' · ');
  }
  if (type === 'BALANCE_SCALE') {
    return `Equal left/right weights (${Array.isArray(rule.weights) ? rule.weights.join(',') : ''})`;
  }
  if (type === 'MAZE_GRID') return 'Continuous path from S to G';
  if (type === 'ROTATING_PIPE_GRID') return 'Connected conduit path START → GOAL';
  if (type === 'RHYTHM_PATTERN') {
    const beats = Array.isArray(rule.expectedBeats) ? rule.expectedBeats : [];
    return beats.map((b: unknown) => (Array.isArray(b) ? b.join('+') : String(b))).join(' · ');
  }
  if (type === 'PYTHON_PATCH') {
    const reqs = Array.isArray(rule.mustContainAll) ? rule.mustContainAll.join(', ') : '';
    return reqs ? `Patch must include: ${reqs}` : `Regex: ${String(rule.requiredPattern ?? '')}`;
  }
  if (type === 'FINAL_PROTOCOL_3_PART') {
    return `Part 1: ${rule.part1} · Part 2: ${rule.part2} · Part 3: ${rule.part3} (Code: ${rule.combined})`;
  }
  return JSON.stringify(rule);
}

// Readable by any authenticated administrator so header badge stays synced
adminMockRouter.get('/system/mode', async (_req: AdminAuthRequest, res) => {
  try {
    await ensureMockSeeded();
    const snapshot = await getActiveGameMode(true);
    return res.json(snapshot);
  } catch (err) {
    console.error('Admin get system mode error:', err);
    return res.status(500).json({ error: 'Failed to load system mode.' });
  }
});

// Exclusive Super Admin mode switch (REAL <-> MOCK)
adminMockRouter.post('/system/mode', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const rawMode = String(req.body?.mode ?? '').trim().toUpperCase();
    if (rawMode !== 'REAL' && rawMode !== 'MOCK') {
      return res.status(400).json({ error: 'Mode must be either REAL or MOCK.' });
    }
    const nextMode: GameMode = rawMode;
    if (nextMode === 'MOCK') {
      await ensureMockSeeded();
    }

    const previous = await getActiveGameMode(true);
    const snapshot = await setActiveGameMode(nextMode, req.adminUser!.id);

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'SYSTEM_MODE_SWITCHED',
      targetType: 'SYSTEM_SETTING',
      targetId: 'ACTIVE_GAME_MODE',
      details: { previousMode: previous.mode, nextMode: snapshot.mode },
    });

    realtimeHub.broadcastSystemModeChange(snapshot);

    return res.json({
      ok: true,
      modeSnapshot: snapshot,
      message:
        snapshot.mode === 'MOCK'
          ? `Mock Practice Edition (${MOCK_TOTAL_CHALLENGES} Questions) is now LIVE. Real competition logins are paused.`
          : 'Official Competition Edition (100 Questions) is now LIVE. Mock Arena logins are paused.',
    });
  } catch (err) {
    console.error('Admin switch system mode error:', err);
    return res.status(500).json({ error: 'Failed to switch system mode.' });
  }
});

// ============================================================================
// ISOLATED MOCK ARENA MANAGEMENT (/api/admin/mock/* — ALL AUTHENTICATED ADMINS)
// Global mode switch (/system/mode) and Mock X-Ray overrides remain SUPER_ADMIN only.
// ============================================================================

adminMockRouter.get('/mock/overview', async (_req: AdminAuthRequest, res) => {
  try {
    await ensureMockSeeded();
    const [modeSnapshot, allBatches, allStudents, allSessions, allProgress, allCompletions, allResults] =
      await Promise.all([
        getActiveGameMode(true),
        db.select().from(mockBatches).orderBy(desc(mockBatches.createdAt)),
        db.select().from(mockStudents).orderBy(asc(mockStudents.mockId)),
        db.select().from(mockSessions),
        db.select().from(mockPlayerProgress),
        db.select().from(mockChallengeCompletions),
        db.select().from(mockResults),
      ]);

    const nowMs = Date.now();
    const batchMap = new Map(allBatches.map((b) => [b.id, b]));
    const progressMap = new Map(allProgress.map((p) => [p.studentId, p]));
    const resultMap = new Map(allResults.map((r) => [r.studentId, r]));

    // Latest session per student
    const sessionByStudent = new Map<number, typeof mockSessions.$inferSelect>();
    for (const s of allSessions) {
      const prev = sessionByStudent.get(s.studentId);
      if (!prev || s.createdAt.getTime() > prev.createdAt.getTime()) {
        sessionByStudent.set(s.studentId, s);
      }
    }

    // Completions per student
    const compStatsByStudent = new Map<number, { total: number; correct: number; incorrect: number }>();
    for (const c of allCompletions) {
      const cur = compStatsByStudent.get(c.studentId) || { total: 0, correct: 0, incorrect: 0 };
      cur.total += 1;
      if (c.outcome === 'INCORRECT') cur.incorrect += 1;
      else cur.correct += 1;
      compStatsByStudent.set(c.studentId, cur);
    }

    const enrichedStudents = allStudents.map((s) => {
      const batch = s.batchId != null ? batchMap.get(s.batchId) : undefined;
      const prog = progressMap.get(s.id);
      const sess = sessionByStudent.get(s.id);
      const stats = compStatsByStudent.get(s.id) || { total: 0, correct: 0, incorrect: 0 };
      const resRow = resultMap.get(s.id);

      const isOnline = Boolean(
        sess &&
          sess.connected &&
          (sess.status === 'ACTIVE' || sess.status === 'WAITING') &&
          nowMs - sess.lastHeartbeatAt.getTime() < 90_000
      );

      let liveElapsedMs = 0;
      if (resRow) {
        liveElapsedMs = resRow.officialElapsedMs;
      } else if (prog) {
        liveElapsedMs = computeStudentLiveElapsedMs(prog, nowMs);
      }

      let accessCodePlain: string | null = null;
      if (s.accessCodeEnc) {
        try {
          accessCodePlain = decryptAccessCode(s.accessCodeEnc);
        } catch {
          accessCodePlain = null;
        }
      }

      return {
        id: s.id,
        mockId: s.mockId,
        fullName: s.fullName,
        className: s.className,
        section: s.section,
        batchId: s.batchId,
        batchCode: batch?.batchCode || 'UNKNOWN',
        batchName: batch?.name || 'Unknown Batch',
        isActive: s.isActive,
        accessCode: accessCodePlain,
        isOnline,
        sessionStatus: sess?.status || 'NONE',
        completedChallenges: stats.total,
        correctChallenges: stats.correct,
        incorrectChallenges: stats.incorrect,
        incorrectSubmissionsCount: prog?.incorrectSubmissionsCount ?? 0,
        liveElapsedMs,
        isTimerRunning: Boolean(prog?.activeTimerStartedAt && !prog?.completedGameAt && !resRow),
        startedPlayingAt: prog?.startedPlayingAt ? prog.startedPlayingAt.toISOString() : null,
        completedGameAt: prog?.completedGameAt ? prog.completedGameAt.toISOString() : null,
        proctorWarningsCount: prog?.proctorWarningsCount ?? 0,
        proctorLocked: Boolean(prog?.proctorLocked),
        proctorLastViolation: prog?.proctorLastViolation ?? null,
        createdAt: s.createdAt.toISOString(),
      };
    });

    const enrichedBatches = allBatches.map((b) => {
      const studentsInBatch = enrichedStudents.filter((s) => s.batchId === b.id);
      return {
        ...serializeMockBatch(b),
        studentCount: studentsInBatch.length,
        onlineCount: studentsInBatch.filter((s) => s.isOnline).length,
        completedCount: studentsInBatch.filter((s) => s.completedChallenges >= MOCK_TOTAL_CHALLENGES).length,
        lockedCount: studentsInBatch.filter((s) => s.proctorLocked).length,
      };
    });

    const leaderboard = [...enrichedStudents]
      .filter((s) => s.completedChallenges > 0 || s.isOnline || s.completedGameAt)
      .sort((a, b) => {
        if (b.correctChallenges !== a.correctChallenges) return b.correctChallenges - a.correctChallenges;
        if (b.completedChallenges !== a.completedChallenges) return b.completedChallenges - a.completedChallenges;
        if (a.liveElapsedMs !== b.liveElapsedMs) return a.liveElapsedMs - b.liveElapsedMs;
        return a.incorrectSubmissionsCount - b.incorrectSubmissionsCount;
      })
      .map((s, idx) => ({
        rank: idx + 1,
        ...s,
      }));

    const questions = MOCK_SERVER_CHALLENGES.map((q) => ({
      id: q.id,
      orderIndex: q.orderIndex,
      obstacleNumber: q.obstacleNumber,
      obstacleTitle: q.obstacleTitle,
      category: q.category,
      title: q.title,
      difficulty: q.difficulty,
      answerPreview: formatValidationPreview(q.validationRule as unknown as Record<string, unknown>),
      rewardItem: q.evidenceReward?.title || null,
    }));

    return res.json({
      mode: modeSnapshot,
      summary: {
        totalBatches: enrichedBatches.length,
        totalStudents: enrichedStudents.length,
        onlineStudents: enrichedStudents.filter((s) => s.isOnline).length,
        completedStudents: enrichedStudents.filter((s) => s.completedChallenges >= MOCK_TOTAL_CHALLENGES).length,
        proctorLockedStudents: enrichedStudents.filter((s) => s.proctorLocked).length,
        totalQuestions: MOCK_TOTAL_CHALLENGES,
      },
      batches: enrichedBatches,
      students: enrichedStudents,
      leaderboard,
      questions,
      serverNowMs: nowMs,
    });
  } catch (err) {
    console.error('Admin mock overview error:', err);
    return res.status(500).json({ error: 'Failed to load Mock Arena overview.' });
  }
});

// Create Mock Batch
adminMockRouter.post('/mock/batches', async (req: AdminAuthRequest, res) => {
  try {
    const checkedCode = sanitizeBatchCode(req.body?.batchCode);
    if (!checkedCode.ok) {
      return res.status(400).json({ error: checkedCode.error });
    }
    const batchCode = checkedCode.batchCode;
    const name = String(req.body?.name ?? '').trim();
    const rawDuration = Number(req.body?.durationMinutes);
    const durationMinutes = Math.max(
      5,
      Math.min(240, Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration) : MOCK_DEFAULT_DURATION_MINUTES)
    );

    if (!name) {
      return res.status(400).json({ error: 'Batch code and name are required.' });
    }

    const existing = await db
      .select({ id: mockBatches.id })
      .from(mockBatches)
      .where(eq(mockBatches.batchCode, batchCode))
      .limit(1);
    if (existing.length) {
      return res.status(409).json({ error: `Mock batch code "${batchCode}" already exists.` });
    }

    const [created] = await db
      .insert(mockBatches)
      .values({
        batchCode,
        name,
        status: 'DRAFT',
        durationMinutes,
      })
      .returning();

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'MOCK_BATCH_CREATED',
      targetType: 'MOCK_BATCH',
      targetId: batchCode,
      details: { name, durationMinutes },
    });

    return res.json({ ok: true, batch: serializeMockBatch(created) });
  } catch (err) {
    console.error('Create mock batch error:', err);
    return res.status(500).json({ error: 'Failed to create mock batch.' });
  }
});

// Edit Mock Batch (code, name, duration)
adminMockRouter.patch('/mock/batches/:id', async (req: AdminAuthRequest, res) => {
  try {
    const batchId = Number(req.params.id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Invalid mock batch ID.' });
    }
    const existing = await db.select().from(mockBatches).where(eq(mockBatches.id, batchId)).limit(1);
    if (!existing.length) {
      return res.status(404).json({ error: 'Mock batch not found.' });
    }

    const updates: Partial<typeof mockBatches.$inferInsert> = {};
    if (req.body?.batchCode !== undefined) {
      const checked = sanitizeBatchCode(req.body.batchCode);
      if (!checked.ok) return res.status(400).json({ error: checked.error });
      updates.batchCode = checked.batchCode;
    }
    if (req.body?.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name) return res.status(400).json({ error: 'Batch name cannot be empty.' });
      updates.name = name.slice(0, 120);
    }
    if (req.body?.durationMinutes !== undefined) {
      const dur = Number(req.body.durationMinutes);
      if (!Number.isFinite(dur) || dur < 5 || dur > 240) {
        return res.status(400).json({ error: 'Mock batch duration must be between 5 and 240 minutes.' });
      }
      updates.durationMinutes = Math.round(dur);
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No mock batch changes provided.' });
    }

    const [updated] = await db
      .update(mockBatches)
      .set(updates)
      .where(eq(mockBatches.id, batchId))
      .returning();

    const serialized = serializeMockBatch(updated);
    realtimeHub.broadcastMockBatchUpdate(batchId, serialized);

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'MOCK_BATCH_UPDATED',
      targetType: 'MOCK_BATCH',
      targetId: updated.batchCode,
      details: updates,
    });

    return res.json({ ok: true, batch: serialized });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      return res.status(409).json({ error: 'Another mock batch already uses that batch code.' });
    }
    console.error('Update mock batch error:', err);
    return res.status(500).json({ error: 'Failed to update mock batch.' });
  }
});

// Mock Batch Lifecycle Actions (open-login, lock, start, restart, close)
adminMockRouter.post('/mock/batches/:id/:action', async (req: AdminAuthRequest, res) => {
  try {
    const batchId = Number(req.params.id);
    const action = String(req.params.action || '').toLowerCase();
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Invalid mock batch ID.' });
    }

    const found = await db.select().from(mockBatches).where(eq(mockBatches.id, batchId)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Mock batch not found.' });
    }
    const batch = found[0];
    const now = new Date();

    let updates: Partial<typeof mockBatches.$inferInsert> = {};
    if (action === 'open-login') {
      updates = { status: 'LOGIN_OPEN', loginOpenedAt: batch.loginOpenedAt || now };
    } else if (action === 'lock') {
      updates = { status: 'LOCKED' };
      await pauseMockBatchStopwatches(batchId, now);
    } else if (action === 'start') {
      const sessionExpiry = new Date(now.getTime() + 12 * 60 * 60_000);
      updates = {
        status: 'RUNNING',
        loginOpenedAt: batch.loginOpenedAt || now,
        startedAt: now,
        deadlineAt: null,
        closedAt: null,
      };
      await db
        .update(mockSessions)
        .set({ status: 'ACTIVE', expiresAt: sessionExpiry })
        .where(and(eq(mockSessions.batchId, batchId), eq(mockSessions.status, 'WAITING')));
      await db
        .update(mockSessions)
        .set({ expiresAt: sessionExpiry })
        .where(and(eq(mockSessions.batchId, batchId), eq(mockSessions.status, 'ACTIVE')));
    } else if (action === 'restart') {
      const sessionExpiry = new Date(now.getTime() + 12 * 60 * 60_000);
      updates = {
        status: 'RUNNING',
        loginOpenedAt: batch.loginOpenedAt || now,
        startedAt: now,
        deadlineAt: null,
        closedAt: null,
      };
      await db
        .update(mockSessions)
        .set({ status: 'ACTIVE', expiresAt: sessionExpiry })
        .where(and(eq(mockSessions.batchId, batchId), inArray(mockSessions.status, ['WAITING', 'EXPIRED'])));
      await db
        .update(mockSessions)
        .set({ expiresAt: sessionExpiry })
        .where(and(eq(mockSessions.batchId, batchId), eq(mockSessions.status, 'ACTIVE')));
    } else if (action === 'close') {
      updates = { status: 'CLOSED', closedAt: now };
      await pauseMockBatchStopwatches(batchId, now);
      await db
        .update(mockSessions)
        .set({ status: 'EXPIRED', connected: false })
        .where(and(eq(mockSessions.batchId, batchId), inArray(mockSessions.status, ['ACTIVE', 'WAITING'])));
    } else {
      return res.status(400).json({ error: 'Unsupported mock batch action.' });
    }

    const [updated] = await db
      .update(mockBatches)
      .set(updates)
      .where(eq(mockBatches.id, batchId))
      .returning();

    if (action === 'start' || action === 'restart') {
      await startConnectedMockBatchStopwatches(batchId, now);
    }

    const serialized = serializeMockBatch(updated);
    realtimeHub.broadcastMockBatchUpdate(batchId, serialized);

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: `MOCK_BATCH_${action.toUpperCase().replace(/-/g, '_')}`,
      targetType: 'MOCK_BATCH',
      targetId: updated.batchCode,
    });

    return res.json({ ok: true, batch: serialized });
  } catch (err) {
    console.error('Mock batch action error:', err);
    return res.status(500).json({ error: 'Failed to update mock batch.' });
  }
});

// Delete Mock Batch
adminMockRouter.delete('/mock/batches/:id', async (req: AdminAuthRequest, res) => {
  try {
    const batchId = Number(req.params.id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Invalid mock batch ID.' });
    }
    const [deleted] = await db.delete(mockBatches).where(eq(mockBatches.id, batchId)).returning();
    if (!deleted) {
      return res.status(404).json({ error: 'Mock batch not found.' });
    }
    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'MOCK_BATCH_DELETED',
      targetType: 'MOCK_BATCH',
      targetId: deleted.batchCode,
    });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete mock batch error:', err);
    return res.status(500).json({ error: 'Failed to delete mock batch.' });
  }
});

// Add Single Mock Student
adminMockRouter.post('/mock/students', async (req: AdminAuthRequest, res) => {
  try {
    const mockId = String(req.body?.mockId ?? '').trim().toUpperCase();
    const fullName = String(req.body?.fullName ?? '').trim();
    const className = String(req.body?.className ?? '10').trim();
    const section = String(req.body?.section ?? 'MOCK').trim().toUpperCase();
    const batchId = Number(req.body?.batchId);
    const customCode = String(req.body?.accessCode ?? '').trim().toUpperCase();

    if (!mockId || !fullName || !Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Mock Operator ID, Full Name, and Mock Batch are required.' });
    }

    const batchRows = await db.select().from(mockBatches).where(eq(mockBatches.id, batchId)).limit(1);
    if (!batchRows.length) {
      return res.status(404).json({ error: 'Selected mock batch does not exist.' });
    }

    const dup = await db
      .select({ id: mockStudents.id })
      .from(mockStudents)
      .where(eq(mockStudents.mockId, mockId))
      .limit(1);
    if (dup.length) {
      return res.status(409).json({ error: `Mock Operator ID "${mockId}" already exists.` });
    }

    let rawCode: string;
    if (customCode) {
      const checked = sanitizeCustomAccessCode(customCode);
      if (!checked.ok) {
        return res.status(400).json({ error: checked.error });
      }
      rawCode = checked.code;
    } else {
      rawCode = generateReadableAccessCode();
    }
    const [created] = await db
      .insert(mockStudents)
      .values({
        mockId,
        fullName,
        className,
        section,
        batchId,
        accessCodeHash: hashAccessCode(rawCode),
        accessCodeEnc: encryptAccessCode(rawCode),
        isActive: true,
      })
      .returning();

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'MOCK_STUDENT_CREATED',
      targetType: 'MOCK_STUDENT',
      targetId: mockId,
      details: { batchId },
    });

    return res.json({
      ok: true,
      student: {
        id: created.id,
        mockId: created.mockId,
        fullName: created.fullName,
        className: created.className,
        section: created.section,
        batchId: created.batchId,
        accessCode: rawCode,
      },
    });
  } catch (err) {
    console.error('Create mock student error:', err);
    return res.status(500).json({ error: 'Failed to create mock student.' });
  }
});

// Bulk Generate N Mock Accounts
adminMockRouter.post('/mock/students/generate', async (req: AdminAuthRequest, res) => {
  try {
    const batchId = Number(req.body?.batchId);
    const count = Math.max(1, Math.min(200, Number(req.body?.count) || 10));
    const prefix = String(req.body?.prefix ?? 'MOCK').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'MOCK';
    const className = String(req.body?.className ?? '10').trim();
    const section = String(req.body?.section ?? 'MOCK').trim().toUpperCase();

    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Valid Mock Batch is required.' });
    }

    const batchRows = await db.select().from(mockBatches).where(eq(mockBatches.id, batchId)).limit(1);
    if (!batchRows.length) {
      return res.status(404).json({ error: 'Mock batch not found.' });
    }

    const existing = await db.select({ mockId: mockStudents.mockId }).from(mockStudents);
    const usedIds = new Set(existing.map((e) => e.mockId.toUpperCase()));

    let nextNum = 101;
    const toInsert: Array<{
      mockId: string;
      fullName: string;
      className: string;
      section: string;
      batchId: number;
      accessCodeHash: string;
      accessCodeEnc: string;
      isActive: boolean;
      rawCode: string;
    }> = [];

    while (toInsert.length < count) {
      const candidate = `${prefix}-${nextNum}`;
      nextNum += 1;
      if (usedIds.has(candidate)) continue;
      usedIds.add(candidate);
      const rawCode = generateReadableAccessCode();
      toInsert.push({
        mockId: candidate,
        fullName: `Mock Operator ${String(nextNum - 1).padStart(3, '0')}`,
        className,
        section,
        batchId,
        accessCodeHash: hashAccessCode(rawCode),
        accessCodeEnc: encryptAccessCode(rawCode),
        isActive: true,
        rawCode,
      });
    }

    await db.insert(mockStudents).values(
      toInsert.map(({ rawCode: _raw, ...row }) => row)
    );

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'MOCK_STUDENTS_BULK_GENERATED',
      targetType: 'MOCK_BATCH',
      targetId: batchRows[0].batchCode,
      details: { count: toInsert.length, prefix },
    });

    return res.json({
      ok: true,
      createdCount: toInsert.length,
      generated: toInsert.map((r) => ({ mockId: r.mockId, fullName: r.fullName, accessCode: r.rawCode })),
    });
  } catch (err) {
    console.error('Bulk generate mock students error:', err);
    return res.status(500).json({ error: 'Failed to generate mock accounts.' });
  }
});

// CSV Import Mock Students
adminMockRouter.post('/mock/students/import', async (req: AdminAuthRequest, res) => {
  try {
    const csvText = String(req.body?.csvText ?? '').trim();
    const fallbackBatchId = Number(req.body?.batchId) || 0;
    if (!csvText) {
      return res.status(400).json({ error: 'CSV content is empty.' });
    }

    const allBatches = await db.select().from(mockBatches);
    const batchByCode = new Map(allBatches.map((b) => [b.batchCode.toUpperCase(), b.id]));
    const defaultBatchId =
      allBatches.some((b) => b.id === fallbackBatchId) ? fallbackBatchId : allBatches[0]?.id;
    if (!defaultBatchId) {
      return res.status(400).json({ error: 'Create at least one mock batch before importing.' });
    }

    const csvRows = parseCsvRows(csvText).filter((cols) => cols.some((c) => c.trim().length > 0));
    if (!csvRows.length) {
      return res.status(400).json({ error: 'No rows found in CSV.' });
    }

    const headerFirst = (csvRows[0][0] || '').toLowerCase();
    const headerSecond = (csvRows[0][1] || '').toLowerCase();
    const startIdx = headerFirst.includes('mock') || headerSecond.includes('name') ? 1 : 0;
    let imported = 0;
    let skipped = 0;

    await db.transaction(async (tx) => {
      for (let i = startIdx; i < csvRows.length; i++) {
        const cols = csvRows[i].map((c) => c.trim());
        const mockId = (cols[0] || '').toUpperCase();
        const fullName = cols[1] || '';
        const className = cols[2] || '10';
        const section = (cols[3] || 'MOCK').toUpperCase();
        const batchCode = (cols[4] || '').toUpperCase();
        const customCode = (cols[5] || '').trim();

        if (!mockId || !fullName) {
          skipped += 1;
          continue;
        }

        let rawCode: string;
        if (customCode) {
          const checked = sanitizeCustomAccessCode(customCode);
          if (!checked.ok) {
            skipped += 1;
            continue;
          }
          rawCode = checked.code;
        } else {
          rawCode = generateReadableAccessCode();
        }

        const targetBatchId = (batchCode && batchByCode.get(batchCode)) || defaultBatchId;

        const inserted = await tx
          .insert(mockStudents)
          .values({
            mockId,
            fullName,
            className,
            section,
            batchId: targetBatchId,
            accessCodeHash: hashAccessCode(rawCode),
            accessCodeEnc: encryptAccessCode(rawCode),
            isActive: true,
          })
          .onConflictDoNothing()
          .returning({ id: mockStudents.id });

        if (inserted.length) imported += 1;
        else skipped += 1;
      }
    });

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'MOCK_STUDENTS_CSV_IMPORTED',
      targetType: 'MOCK_STUDENT',
      targetId: 'BULK',
      details: { imported, skipped },
    });

    return res.json({ ok: true, imported, skipped });
  } catch (err) {
    console.error('Mock CSV import error:', err);
    return res.status(500).json({ error: 'Failed to import mock students CSV.' });
  }
});

// Individual Mock Student Actions (RECOVER_SESSION, RESET_PROGRESS, UNLOCK_PROCTOR, REGENERATE_CODE, TOGGLE_ACTIVE)
adminMockRouter.post('/mock/students/:id/action', async (req: AdminAuthRequest, res) => {
  try {
    const studentId = Number(req.params.id);
    const action = String(req.body?.action ?? '').toUpperCase();
    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ error: 'Invalid mock student ID.' });
    }

    const found = await db.select().from(mockStudents).where(eq(mockStudents.id, studentId)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Mock student not found.' });
    }
    const student = found[0];

    if (action === 'RECOVER_SESSION') {
      await pauseMockStopwatch(studentId, new Date());
      await db
        .update(mockSessions)
        .set({ status: 'REVOKED', connected: false })
        .where(eq(mockSessions.studentId, studentId));
      realtimeHub.sendSessionCommand(
        studentId,
        { action: 'KICK', reason: 'Admin reset your Mock session. You may sign in again.' },
        'MOCK'
      );
      return res.json({ ok: true, message: `Cleared active Mock session for ${student.mockId}.` });
    }

    if (action === 'UNLOCK_PROCTOR') {
      await db
        .update(mockPlayerProgress)
        .set({
          proctorLocked: false,
          proctorWarningsCount: 0,
          proctorLockedAt: null,
          proctorLastViolation: null,
          updatedAt: new Date(),
        })
        .where(eq(mockPlayerProgress.studentId, studentId));

      realtimeHub.sendSessionCommand(
        studentId,
        { action: 'SYNC', reason: 'Admin unlocked your Mock Arena proctoring lock.' },
        'MOCK'
      );

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_PROCTOR_UNLOCKED',
        targetType: 'MOCK_STUDENT',
        targetId: student.mockId,
      });

      return res.json({ ok: true, message: `Unlocked proctor lock for ${student.mockId}.` });
    }

    if (action === 'RESET_PROGRESS') {
      await db.transaction(async (tx) => {
        await tx.delete(mockAttempts).where(eq(mockAttempts.studentId, studentId));
        await tx.delete(mockChallengeCompletions).where(eq(mockChallengeCompletions.studentId, studentId));
        await tx.delete(mockObstacleCompletions).where(eq(mockObstacleCompletions.studentId, studentId));
        await tx.delete(mockCutsceneCheckpoints).where(eq(mockCutsceneCheckpoints.studentId, studentId));
        await tx.delete(mockEvidenceInventory).where(eq(mockEvidenceInventory.studentId, studentId));
        await tx.delete(mockResults).where(eq(mockResults.studentId, studentId));
        await tx.delete(mockPlayerProgress).where(eq(mockPlayerProgress.studentId, studentId));
        await tx
          .update(mockSessions)
          .set({ status: 'REVOKED', connected: false })
          .where(eq(mockSessions.studentId, studentId));
      });

      realtimeHub.sendSessionCommand(
        studentId,
        { action: 'KICK', reason: 'Admin reset your Mock Arena progress.' },
        'MOCK'
      );

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_PROGRESS_RESET',
        targetType: 'MOCK_STUDENT',
        targetId: student.mockId,
      });

      return res.json({ ok: true, message: `Reset all Mock progress for ${student.mockId}.` });
    }

    if (action === 'REGENERATE_CODE') {
      const rawCode = generateReadableAccessCode();
      await db
        .update(mockStudents)
        .set({
          accessCodeHash: hashAccessCode(rawCode),
          accessCodeEnc: encryptAccessCode(rawCode),
        })
        .where(eq(mockStudents.id, studentId));
      return res.json({ ok: true, accessCode: rawCode, message: `Regenerated code for ${student.mockId}.` });
    }

    if (action === 'TOGGLE_ACTIVE') {
      const nextActive = !student.isActive;
      await db.update(mockStudents).set({ isActive: nextActive }).where(eq(mockStudents.id, studentId));
      if (!nextActive) {
        await pauseMockStopwatch(studentId, new Date());
        await db
          .update(mockSessions)
          .set({ status: 'REVOKED', connected: false })
          .where(eq(mockSessions.studentId, studentId));
        realtimeHub.sendSessionCommand(
          studentId,
          { action: 'KICK', reason: 'Your Mock Operator account was deactivated by Admin.' },
          'MOCK'
        );
      }
      return res.json({ ok: true, isActive: nextActive });
    }

    return res.status(400).json({ error: 'Unsupported mock student action.' });
  } catch (err) {
    console.error('Mock student action error:', err);
    return res.status(500).json({ error: 'Failed to execute mock student action.' });
  }
});

// Edit Mock Student (ID, Name, Class, Section, Batch, Custom Access Code, Active)
adminMockRouter.patch('/mock/students/:id', async (req: AdminAuthRequest, res) => {
  try {
    const studentId = Number(req.params.id);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ error: 'Invalid mock student ID.' });
    }
    const existing = await db
      .select()
      .from(mockStudents)
      .where(eq(mockStudents.id, studentId))
      .limit(1);
    if (!existing.length) {
      return res.status(404).json({ error: 'Mock student not found.' });
    }

    const updates: Partial<typeof mockStudents.$inferInsert> = {};
    if (req.body?.mockId !== undefined) {
      const mid = String(req.body.mockId).trim().toUpperCase();
      if (!mid) return res.status(400).json({ error: 'Mock Operator ID cannot be empty.' });
      updates.mockId = mid;
    }
    if (req.body?.fullName !== undefined) {
      const name = String(req.body.fullName).trim();
      if (!name) return res.status(400).json({ error: 'Full Name cannot be empty.' });
      updates.fullName = name;
    }
    if (req.body?.className !== undefined) {
      updates.className = String(req.body.className).trim() || '10';
    }
    if (req.body?.section !== undefined) {
      updates.section = String(req.body.section).trim().toUpperCase() || 'MOCK';
    }
    if (req.body?.batchId !== undefined) {
      const bId = Number(req.body.batchId);
      if (!Number.isInteger(bId) || bId <= 0) {
        return res.status(400).json({ error: 'Valid Mock Batch is required.' });
      }
      const batchRows = await db.select().from(mockBatches).where(eq(mockBatches.id, bId)).limit(1);
      if (!batchRows.length) {
        return res.status(404).json({ error: 'Selected mock batch does not exist.' });
      }
      updates.batchId = bId;
    }
    if (req.body?.isActive !== undefined) {
      updates.isActive = Boolean(req.body.isActive);
    }

    let issuedAccessCode: string | undefined;
    if (req.body?.accessCode && String(req.body.accessCode).trim()) {
      const checked = sanitizeCustomAccessCode(req.body.accessCode);
      if (!checked.ok) {
        return res.status(400).json({ error: checked.error });
      }
      issuedAccessCode = checked.code;
      updates.accessCodeHash = hashAccessCode(issuedAccessCode);
      updates.accessCodeEnc = encryptAccessCode(issuedAccessCode);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No changes provided.' });
    }

    const [updated] = await db
      .update(mockStudents)
      .set(updates)
      .where(eq(mockStudents.id, studentId))
      .returning();

    if (updates.isActive === false) {
      await pauseMockStopwatch(studentId, new Date());
      await db
        .update(mockSessions)
        .set({ status: 'REVOKED', connected: false })
        .where(eq(mockSessions.studentId, studentId));
      realtimeHub.sendSessionCommand(
        studentId,
        { action: 'KICK', reason: 'Your Mock Operator account was deactivated by Admin.' },
        'MOCK'
      );
    }
    if (updates.batchId) {
      await db
        .update(mockPlayerProgress)
        .set({ batchId: updates.batchId })
        .where(eq(mockPlayerProgress.studentId, studentId));
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'MOCK_STUDENT_UPDATED',
      targetType: 'MOCK_STUDENT',
      targetId: updated.mockId,
      details: {
        batchId: updated.batchId,
        isActive: updated.isActive,
        accessCodeChanged: Boolean(issuedAccessCode),
      },
    });

    let decrypted: string | null = null;
    if (updated.accessCodeEnc) {
      try {
        decrypted = decryptAccessCode(updated.accessCodeEnc);
      } catch {
        decrypted = null;
      }
    }

    return res.json({
      ok: true,
      student: {
        id: updated.id,
        mockId: updated.mockId,
        fullName: updated.fullName,
        className: updated.className,
        section: updated.section,
        batchId: updated.batchId,
        isActive: updated.isActive,
        accessCode: decrypted,
      },
    });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      return res.status(409).json({ error: 'Another mock operator already uses that Mock ID.' });
    }
    console.error('Update mock student error:', err);
    return res.status(500).json({ error: 'Failed to update mock student.' });
  }
});

// Inline Set Custom Access Code for a Mock Student
adminMockRouter.post('/mock/students/:id/set-code', async (req: AdminAuthRequest, res) => {
  try {
    const studentId = Number(req.params.id);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ error: 'Invalid mock student ID.' });
    }

    const useRandom = Boolean(req.body?.generateRandom);
    let finalCode: string;
    if (useRandom) {
      finalCode = generateReadableAccessCode();
    } else {
      const checked = sanitizeCustomAccessCode(req.body?.accessCode);
      if (!checked.ok) {
        return res.status(400).json({ error: checked.error });
      }
      finalCode = checked.code;
    }

    const updated = await db
      .update(mockStudents)
      .set({
        accessCodeHash: hashAccessCode(finalCode),
        accessCodeEnc: encryptAccessCode(finalCode),
      })
      .where(eq(mockStudents.id, studentId))
      .returning();

    if (!updated.length) {
      return res.status(404).json({ error: 'Mock student not found.' });
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: useRandom ? 'MOCK_CODE_ROTATED' : 'MOCK_CODE_CUSTOM_SET',
      targetType: 'MOCK_STUDENT',
      targetId: updated[0].mockId,
    });

    return res.json({
      ok: true,
      id: updated[0].id,
      mockId: updated[0].mockId,
      accessCode: finalCode,
      message: `Updated access code for ${updated[0].mockId}.`,
    });
  } catch (err) {
    console.error('Set mock student code error:', err);
    return res.status(500).json({ error: 'Failed to update mock access code.' });
  }
});

// Bulk Actions for Mock Students
adminMockRouter.post('/mock/students/bulk-action', async (req: AdminAuthRequest, res) => {
  try {
    const action = String(req.body?.action ?? '').trim().toUpperCase();
    const targetIds = parseValidIdArray(req.body?.studentIds, 500);
    if (targetIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one mock operator first.' });
    }

    const foundStudents = await db
      .select()
      .from(mockStudents)
      .where(inArray(mockStudents.id, targetIds))
      .orderBy(asc(mockStudents.mockId));
    if (foundStudents.length === 0) {
      return res.status(404).json({ error: 'No matching mock operators found.' });
    }

    const foundIds = foundStudents.map((s) => s.id);
    const now = new Date();

    if (action === 'ROTATE_CODES') {
      await db.transaction(async (tx) => {
        for (const st of foundStudents) {
          const code = generateReadableAccessCode();
          await tx
            .update(mockStudents)
            .set({
              accessCodeHash: hashAccessCode(code),
              accessCodeEnc: encryptAccessCode(code),
            })
            .where(eq(mockStudents.id, st.id));
        }
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_STUDENTS_BULK_CODES_ROTATED',
        targetType: 'MOCK_STUDENT',
        targetId: 'BULK',
        details: { count: foundIds.length },
      });

      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `Regenerated access codes for ${foundIds.length} mock operator${foundIds.length === 1 ? '' : 's'}.`,
      });
    }

    if (action === 'SET_CUSTOM_CODE') {
      const mode = String(req.body?.codeMode ?? 'PATTERN').trim().toUpperCase();
      let assignedCodes: string[] = [];

      if (mode === 'EXACT') {
        const checked = sanitizeCustomAccessCode(req.body?.customCode);
        if (!checked.ok) {
          return res.status(400).json({ error: checked.error });
        }
        assignedCodes = foundStudents.map(() => checked.code);
      } else {
        const generated = generatePatternAccessCodes(
          foundStudents.length,
          req.body?.prefix ?? 'MOCK',
          req.body?.startNumber ?? 101,
          req.body?.padLength ?? 3
        );
        if (!generated.ok) {
          return res.status(400).json({ error: generated.error });
        }
        assignedCodes = generated.codes;
      }

      await db.transaction(async (tx) => {
        for (let i = 0; i < foundStudents.length; i++) {
          const code = assignedCodes[i];
          await tx
            .update(mockStudents)
            .set({
              accessCodeHash: hashAccessCode(code),
              accessCodeEnc: encryptAccessCode(code),
            })
            .where(eq(mockStudents.id, foundStudents[i].id));
        }
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_STUDENTS_BULK_CODES_CUSTOM',
        targetType: 'MOCK_STUDENT',
        targetId: 'BULK',
        details: { count: foundIds.length, mode },
      });

      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message:
          mode === 'EXACT'
            ? `Updated custom access code for ${foundIds.length} mock operator${foundIds.length === 1 ? '' : 's'}.`
            : `Assigned sequential mock codes (${assignedCodes[0]} → ${assignedCodes[assignedCodes.length - 1]}) to ${foundIds.length} operators.`,
      });
    }

    if (action === 'ASSIGN_BATCH') {
      const targetBatchId = Number(req.body?.targetBatchId);
      if (!Number.isInteger(targetBatchId) || targetBatchId <= 0) {
        return res.status(400).json({ error: 'Select a valid target Mock Batch.' });
      }
      const batchRows = await db
        .select()
        .from(mockBatches)
        .where(eq(mockBatches.id, targetBatchId))
        .limit(1);
      if (!batchRows.length) {
        return res.status(404).json({ error: 'Target mock batch not found.' });
      }

      await db.transaction(async (tx) => {
        await tx
          .update(mockStudents)
          .set({ batchId: targetBatchId })
          .where(inArray(mockStudents.id, foundIds));
        await tx
          .update(mockPlayerProgress)
          .set({ batchId: targetBatchId })
          .where(inArray(mockPlayerProgress.studentId, foundIds));
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_STUDENTS_BULK_BATCH_ASSIGNED',
        targetType: 'MOCK_BATCH',
        targetId: batchRows[0].batchCode,
        details: { count: foundIds.length },
      });

      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `Moved ${foundIds.length} mock operator${foundIds.length === 1 ? '' : 's'} to ${batchRows[0].batchCode}.`,
      });
    }

    if (action === 'SET_ACTIVE') {
      const isActive = Boolean(req.body?.isActive);
      await db.update(mockStudents).set({ isActive }).where(inArray(mockStudents.id, foundIds));
      if (!isActive) {
        await Promise.all(foundIds.map((sid) => pauseMockStopwatch(sid, now)));
        await db
          .update(mockSessions)
          .set({ status: 'REVOKED', connected: false })
          .where(inArray(mockSessions.studentId, foundIds));
        for (const sid of foundIds) {
          realtimeHub.sendSessionCommand(
            sid,
            { action: 'KICK', reason: 'Your Mock Operator account was deactivated by Admin.' },
            'MOCK'
          );
        }
      }
      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `${isActive ? 'Enabled' : 'Disabled'} ${foundIds.length} mock operator${foundIds.length === 1 ? '' : 's'}.`,
      });
    }

    if (action === 'RECOVER_SESSIONS') {
      await Promise.all(foundIds.map((sid) => pauseMockStopwatch(sid, now)));
      await db
        .update(mockSessions)
        .set({ status: 'REVOKED', connected: false })
        .where(inArray(mockSessions.studentId, foundIds));
      for (const sid of foundIds) {
        realtimeHub.sendSessionCommand(
          sid,
          { action: 'KICK', reason: 'Admin reset your Mock session. You may sign in again.' },
          'MOCK'
        );
      }
      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `Cleared active Mock sessions for ${foundIds.length} operator${foundIds.length === 1 ? '' : 's'}.`,
      });
    }

    if (action === 'UNLOCK_PROCTOR') {
      await db
        .update(mockPlayerProgress)
        .set({
          proctorLocked: false,
          proctorWarningsCount: 0,
          proctorLockedAt: null,
          proctorLastViolation: null,
          updatedAt: now,
        })
        .where(inArray(mockPlayerProgress.studentId, foundIds));
      for (const sid of foundIds) {
        realtimeHub.sendSessionCommand(
          sid,
          { action: 'SYNC', reason: 'Admin unlocked your Mock Arena proctoring hold and cleared strikes.' },
          'MOCK'
        );
      }
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_PROCTOR_BULK_UNLOCKED',
        targetType: 'MOCK_STUDENT',
        targetId: 'BULK',
        details: {
          count: foundIds.length,
          summary: `Bulk cleared strikes & unlocked ${foundIds.length} mock operator${foundIds.length === 1 ? '' : 's'}`,
        },
      });
      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `Unlocked & cleared strikes for ${foundIds.length} mock operator${foundIds.length === 1 ? '' : 's'}.`,
      });
    }

    if (action === 'RESET_PROGRESS') {
      await db.transaction(async (tx) => {
        await tx.delete(mockAttempts).where(inArray(mockAttempts.studentId, foundIds));
        await tx.delete(mockChallengeCompletions).where(inArray(mockChallengeCompletions.studentId, foundIds));
        await tx.delete(mockObstacleCompletions).where(inArray(mockObstacleCompletions.studentId, foundIds));
        await tx.delete(mockCutsceneCheckpoints).where(inArray(mockCutsceneCheckpoints.studentId, foundIds));
        await tx.delete(mockEvidenceInventory).where(inArray(mockEvidenceInventory.studentId, foundIds));
        await tx.delete(mockResults).where(inArray(mockResults.studentId, foundIds));
        await tx.delete(mockPlayerProgress).where(inArray(mockPlayerProgress.studentId, foundIds));
        await tx
          .update(mockSessions)
          .set({ status: 'REVOKED', connected: false })
          .where(inArray(mockSessions.studentId, foundIds));
      });
      for (const sid of foundIds) {
        realtimeHub.sendSessionCommand(
          sid,
          { action: 'KICK', reason: 'Admin reset your Mock Arena progress.' },
          'MOCK'
        );
      }
      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `Reset mock progress for ${foundIds.length} operator${foundIds.length === 1 ? '' : 's'}.`,
      });
    }

    if (action === 'DELETE') {
      await db.delete(mockStudents).where(inArray(mockStudents.id, foundIds));
      for (const sid of foundIds) {
        realtimeHub.sendSessionCommand(
          sid,
          { action: 'KICK', reason: 'Mock account removed by Admin.' },
          'MOCK'
        );
      }
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_STUDENTS_BULK_DELETED',
        targetType: 'MOCK_STUDENT',
        targetId: 'BULK',
        details: { count: foundIds.length },
      });
      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `Deleted ${foundIds.length} mock operator${foundIds.length === 1 ? '' : 's'}.`,
      });
    }

    return res.status(400).json({ error: 'Unsupported bulk mock action.' });
  } catch (err) {
    console.error('Bulk mock action error:', err);
    return res.status(500).json({ error: 'Failed to execute bulk mock action.' });
  }
});

// Delete Mock Student
adminMockRouter.delete('/mock/students/:id', async (req: AdminAuthRequest, res) => {
  try {
    const studentId = Number(req.params.id);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ error: 'Invalid mock student ID.' });
    }
    const [deleted] = await db.delete(mockStudents).where(eq(mockStudents.id, studentId)).returning();
    if (!deleted) {
      return res.status(404).json({ error: 'Mock student not found.' });
    }
    realtimeHub.sendSessionCommand(
      studentId,
      { action: 'KICK', reason: 'Mock account removed by Admin.' },
      'MOCK'
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete mock student error:', err);
    return res.status(500).json({ error: 'Failed to delete mock student.' });
  }
});

// Reset ALL Mock Runs (never touches real competition tables)
adminMockRouter.post('/mock/reset-all', async (req: AdminAuthRequest, res) => {
  try {
    const existingMockStudents = await db.select({ id: mockStudents.id }).from(mockStudents);

    await db.transaction(async (tx) => {
      await tx.delete(mockAttempts);
      await tx.delete(mockChallengeCompletions);
      await tx.delete(mockObstacleCompletions);
      await tx.delete(mockCutsceneCheckpoints);
      await tx.delete(mockEvidenceInventory);
      await tx.delete(mockResults);
      await tx.delete(mockPlayerProgress);
      await tx.delete(mockSessions);
    });

    for (const s of existingMockStudents) {
      realtimeHub.sendSessionCommand(
        s.id,
        { action: 'KICK', reason: 'Admin reset all Mock Practice runs.' },
        'MOCK'
      );
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'MOCK_ARENA_FULL_RESET',
      targetType: 'MOCK_ARENA',
      targetId: 'ALL',
    });

    return res.json({ ok: true, message: 'All Mock sessions, progress, and leaderboard records cleared.' });
  } catch (err) {
    console.error('Mock reset-all error:', err);
    return res.status(500).json({ error: 'Failed to reset Mock Arena runs.' });
  }
});

// Export Mock Credentials CSV
adminMockRouter.get('/mock/students/export.csv', async (_req: AdminAuthRequest, res) => {
  try {
    const [allStudents, allBatches] = await Promise.all([
      db.select().from(mockStudents).orderBy(asc(mockStudents.mockId)),
      db.select().from(mockBatches),
    ]);
    const batchMap = new Map(allBatches.map((b) => [b.id, b.batchCode]));

    const rows = allStudents.map((s) => {
      let code = '';
      if (s.accessCodeEnc) {
        try {
          code = decryptAccessCode(s.accessCodeEnc) || '';
        } catch {
          code = '';
        }
      }
      return [
        s.mockId,
        s.fullName,
        s.className,
        s.section,
        (s.batchId != null ? batchMap.get(s.batchId) : '') || '',
        code,
      ];
    });

    const csv = buildCsv(
      ['Mock Operator ID', 'Full Name', 'Class', 'Section', 'Mock Batch', 'Mock Access Code'],
      rows
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chronosphere-mock-credentials.csv"');
    return res.send(csv);
  } catch (err) {
    console.error('Mock credentials CSV export error:', err);
    return res.status(500).json({ error: 'Failed to export mock credentials.' });
  }
});

// Export Mock Results CSV
adminMockRouter.get('/mock/results/export.csv', async (req: AdminAuthRequest, res) => {
  try {
    const [allStudents, allBatches, allProgress, allCompletions, allResults] = await Promise.all([
      db.select().from(mockStudents).orderBy(asc(mockStudents.mockId)),
      db.select().from(mockBatches),
      db.select().from(mockPlayerProgress),
      db.select().from(mockChallengeCompletions),
      db.select().from(mockResults),
    ]);
    const batchMap = new Map(allBatches.map((b) => [b.id, b.batchCode]));
    const progMap = new Map(allProgress.map((p) => [p.studentId, p]));
    const resMap = new Map(allResults.map((r) => [r.studentId, r]));

    const compByStudent = new Map<number, { total: number; correct: number; incorrect: number }>();
    for (const c of allCompletions) {
      const cur = compByStudent.get(c.studentId) || { total: 0, correct: 0, incorrect: 0 };
      cur.total += 1;
      if (c.outcome === 'INCORRECT') cur.incorrect += 1;
      else cur.correct += 1;
      compByStudent.set(c.studentId, cur);
    }

    const nowMs = Date.now();
    const ranked = allStudents
      .map((s) => {
        const stats = compByStudent.get(s.id) || { total: 0, correct: 0, incorrect: 0 };
        const prog = progMap.get(s.id);
        const r = resMap.get(s.id);
        const elapsedMs = r ? r.officialElapsedMs : prog ? computeStudentLiveElapsedMs(prog, nowMs) : 0;
        const timerStatus = getTimerStatusLabel(prog, Boolean(r));
        const hasActivity = Boolean(r || prog?.startedPlayingAt || stats.total > 0);
        return {
          mockId: s.mockId,
          fullName: s.fullName,
          className: s.className,
          batchCode: (s.batchId != null ? batchMap.get(s.batchId) : '') || '',
          completed: stats.total,
          correct: stats.correct,
          incorrect: stats.incorrect,
          elapsedMs,
          elapsedHms: formatElapsedHms(elapsedMs),
          elapsedSec: Math.round(elapsedMs / 1000),
          timerStatus,
          hasActivity,
          startedAt: prog?.startedPlayingAt ? prog.startedPlayingAt.toISOString() : '',
          completedAt: prog?.completedGameAt
            ? prog.completedGameAt.toISOString()
            : r?.recordedAt
              ? r.recordedAt.toISOString()
              : '',
          incorrectSubmissions: prog?.incorrectSubmissionsCount ?? 0,
          proctorWarnings: prog?.proctorWarningsCount ?? 0,
          proctorLocked: prog?.proctorLocked ? 'YES' : 'NO',
        };
      })
      .sort(
        (a, b) =>
          b.correct - a.correct ||
          b.completed - a.completed ||
          (a.hasActivity === b.hasActivity ? 0 : a.hasActivity ? -1 : 1) ||
          a.elapsedMs - b.elapsedMs ||
          a.incorrectSubmissions - b.incorrectSubmissions ||
          a.mockId.localeCompare(b.mockId)
      );

    const csv = buildCsv(
      [
        'Rank',
        'Mock Operator ID',
        'Full Name',
        'Class',
        'Mock Batch',
        `Completed (of ${MOCK_TOTAL_CHALLENGES})`,
        'Correct',
        'Incorrect',
        'Wrong Attempts',
        'Elapsed Time (HH:MM:SS)',
        'Elapsed Seconds',
        'Timer Status',
        'Started At (UTC)',
        'Completed At (UTC)',
        'Proctor Warnings',
        'Proctor Locked',
      ],
      ranked.map((r, i) => [
        String(i + 1),
        r.mockId,
        r.fullName,
        r.className,
        r.batchCode,
        String(r.completed),
        String(r.correct),
        String(r.incorrect),
        String(r.incorrectSubmissions),
        r.elapsedHms,
        String(r.elapsedSec),
        r.timerStatus,
        r.startedAt,
        r.completedAt,
        String(r.proctorWarnings),
        r.proctorLocked,
      ])
    );

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'EXPORT_MOCK_RESULTS_CSV',
      targetType: 'MOCK_RESULTS',
      targetId: 'ALL_MOCK_RESULTS',
      details: { rowCount: ranked.length },
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chronosphere-mock-results-timing.csv"');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(csv);
  } catch (err) {
    console.error('Mock results CSV export error:', err);
    return res.status(500).json({ error: 'Failed to export mock results.' });
  }
});

// ============================================================================
// MOCK 20-QUESTION BANK PDF EXPORT (ALL AUTHENTICATED ADMINS)
// ============================================================================
adminMockRouter.get('/mock/questions/pdf', async (req: AdminAuthRequest, res) => {
  try {
    const includeAnswers = String(req.query.answers ?? 'true').toLowerCase() !== 'false';
    const pdfBuffer = await generateMockQuestionsPdfBuffer({ includeAnswers });

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: includeAnswers ? 'EXPORT_MOCK_20Q_PDF_MASTER_KEY' : 'EXPORT_MOCK_20Q_PDF_QUESTIONS_ONLY',
      targetType: 'MOCK_QUESTIONS_BANK',
      targetId: `M01-M${MOCK_TOTAL_CHALLENGES}`,
      details: { includeAnswers, bytes: pdfBuffer.length },
    });

    const filename = includeAnswers
      ? 'CHRONOSPHERE_MOCK_20Q_AND_MINIGAMES_MASTER_KEY.pdf'
      : 'CHRONOSPHERE_MOCK_20Q_AND_MINIGAMES_BOOKLET.pdf';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('Mock 20-question PDF generation error:', err);
    return res.status(500).json({ error: 'Failed to generate Mock 20-question PDF.' });
  }
});

// ============================================================================
// MOCK OPERATOR X-RAY HELPERS & LIVE OVERRIDE ROUTES (ISOLATED MOCK TABLES)
// ============================================================================

const MOCK_CHAMBER_SPAWNS: Record<
  number,
  { roomId: string; name: string; x: number; y: number; doorsUnlocked: string[] }
> = {
  1: {
    roomId: 'mock_orientation_bay',
    name: 'Chamber 01 · Orientation Bay',
    x: 170,
    y: 310,
    doorsUnlocked: [],
  },
  2: {
    roomId: 'mock_diagnostics_wing',
    name: 'Chamber 02 · Diagnostics Wing',
    x: 910,
    y: 260,
    doorsUnlocked: ['MOCK_TRAINING_SECTOR_door_1'],
  },
  3: {
    roomId: 'mock_relay_vault',
    name: 'Chamber 03 · Quantum Relay Vault',
    x: 1180,
    y: 660,
    doorsUnlocked: ['MOCK_TRAINING_SECTOR_door_1', 'MOCK_TRAINING_SECTOR_door_2'],
  },
  4: {
    roomId: 'mock_simulation_core',
    name: 'Chamber 04 · Simulation Core',
    x: 520,
    y: 700,
    doorsUnlocked: [
      'MOCK_TRAINING_SECTOR_door_1',
      'MOCK_TRAINING_SECTOR_door_2',
      'MOCK_TRAINING_SECTOR_door_3',
    ],
  },
};

function normalizeMockChallengeId(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (MOCK_CHALLENGE_BY_ID[cleaned]) return cleaned;
  const numMatch = cleaned.match(/^M?(\d{1,2})$/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 1 && n <= MOCK_TOTAL_CHALLENGES) {
      const candidate = `M${String(n).padStart(2, '0')}`;
      if (MOCK_CHALLENGE_BY_ID[candidate]) return candidate;
    }
  }
  return null;
}

function extractRequestedMockChallengeIds(body: Record<string, unknown> | undefined): string[] {
  const out = new Set<string>();
  if (Array.isArray(body?.challengeIds)) {
    for (const item of body.challengeIds) {
      const mid = normalizeMockChallengeId(String(item ?? ''));
      if (mid) out.add(mid);
    }
  }
  if (typeof body?.challengeId === 'string' && body.challengeId.trim()) {
    const mid = normalizeMockChallengeId(body.challengeId);
    if (mid) out.add(mid);
  }
  return MOCK_SERVER_CHALLENGES.filter((c) => out.has(c.id)).map((c) => c.id);
}

async function recomputeMockProgressCounts(studentId: number) {
  const [compRows, attemptRows, progRows] = await Promise.all([
    db.select().from(mockChallengeCompletions).where(eq(mockChallengeCompletions.studentId, studentId)),
    db.select({ isCorrect: mockAttempts.isCorrect }).from(mockAttempts).where(eq(mockAttempts.studentId, studentId)),
    db.select().from(mockPlayerProgress).where(eq(mockPlayerProgress.studentId, studentId)).limit(1),
  ]);

  const completedCount = compRows.length;
  const correctCount = compRows.filter((r) => r.outcome !== 'INCORRECT').length;
  const incorrectCount = compRows.filter((r) => r.outcome === 'INCORRECT').length;
  const wrongAttemptsCount = attemptRows.filter((a) => !a.isCorrect).length;

  const completedSet = new Set(compRows.map((r) => r.challengeId));
  const obstacleMap = new Map<number, string[]>();
  for (const ch of MOCK_SERVER_CHALLENGES) {
    const list = obstacleMap.get(ch.obstacleNumber) ?? [];
    list.push(ch.id);
    obstacleMap.set(ch.obstacleNumber, list);
  }

  let highestUnlockedChamber = 1;
  const completedObstacles: number[] = [];
  for (const [obsNum, ids] of obstacleMap.entries()) {
    if (ids.every((id) => completedSet.has(id))) {
      completedObstacles.push(obsNum);
      await db
        .insert(mockObstacleCompletions)
        .values({ studentId, obstacleNumber: obsNum })
        .onConflictDoNothing();
      if (obsNum < MOCK_OBSTACLES_COUNT) {
        highestUnlockedChamber = Math.max(highestUnlockedChamber, obsNum + 1);
      } else {
        highestUnlockedChamber = MOCK_OBSTACLES_COUNT;
      }
    } else {
      await db
        .delete(mockObstacleCompletions)
        .where(
          and(
            eq(mockObstacleCompletions.studentId, studentId),
            eq(mockObstacleCompletions.obstacleNumber, obsNum)
          )
        );
    }
  }

  const prog = progRows[0];
  const existingPaths = Array.isArray(prog?.unlockedPathways) ? (prog.unlockedPathways as string[]) : [];
  const nextPaths = new Set(existingPaths);
  for (const obsNum of completedObstacles) {
    if (obsNum >= 1 && obsNum <= 3) {
      nextPaths.add(`MOCK_TRAINING_SECTOR_door_${obsNum}`);
    }
  }

  await db
    .update(mockPlayerProgress)
    .set({
      currentObstacle: Math.max(prog?.currentObstacle ?? 1, highestUnlockedChamber),
      unlockedPathways: Array.from(nextPaths),
      completedChallengesCount: completedCount,
      correctChallengesCount: correctCount,
      incorrectChallengesCount: incorrectCount,
      incorrectSubmissionsCount: wrongAttemptsCount,
      updatedAt: new Date(),
    })
    .where(eq(mockPlayerProgress.studentId, studentId));

  return { completedCount, correctCount, incorrectCount, wrongAttemptsCount };
}

// Deep Mock Operator X-Ray Dossier (20-Station Matrix + Raw Attempt Stream)
adminMockRouter.get('/mock/students/:id/dossier', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid mock student ID.' });
    }

    const found = await db
      .select({
        id: mockStudents.id,
        mockId: mockStudents.mockId,
        fullName: mockStudents.fullName,
        className: mockStudents.className,
        section: mockStudents.section,
        batchId: mockStudents.batchId,
        isActive: mockStudents.isActive,
        accessCodeEnc: mockStudents.accessCodeEnc,
        batchCode: mockBatches.batchCode,
        batchName: mockBatches.name,
        batchStatus: mockBatches.status,
      })
      .from(mockStudents)
      .leftJoin(mockBatches, eq(mockStudents.batchId, mockBatches.id))
      .where(eq(mockStudents.id, id))
      .limit(1);

    if (!found.length) {
      return res.status(404).json({ error: 'Mock student not found.' });
    }

    const st = found[0];
    const [progRows, sessRows, compRows, attemptRows, resultRows] = await Promise.all([
      db.select().from(mockPlayerProgress).where(eq(mockPlayerProgress.studentId, id)).limit(1),
      db
        .select()
        .from(mockSessions)
        .where(eq(mockSessions.studentId, id))
        .orderBy(desc(mockSessions.createdAt))
        .limit(5),
      db.select().from(mockChallengeCompletions).where(eq(mockChallengeCompletions.studentId, id)),
      db
        .select()
        .from(mockAttempts)
        .where(eq(mockAttempts.studentId, id))
        .orderBy(desc(mockAttempts.createdAt))
        .limit(30),
      db.select().from(mockResults).where(eq(mockResults.studentId, id)).limit(1),
    ]);

    const prog = progRows[0] ?? null;
    const latestSess = sessRows[0] ?? null;
    const resultRow = resultRows[0] ?? null;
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

    const slotMap = getMockStudentSlotMapping(id);
    const stationMatrix = MOCK_SERVER_CHALLENGES.map((def) => {
      const rec = outcomeMap.get(def.id);
      const sourceId = slotMap.get(def.id) || def.id;
      const contentDef = MOCK_CHALLENGE_BY_ID[sourceId] || def;
      return {
        id: def.id,
        sourceId,
        chamber: def.obstacleNumber,
        obstacleTitle: def.obstacleTitle,
        title: contentDef.title,
        category: contentDef.category,
        difficulty: contentDef.difficulty,
        status: rec ? (rec.outcome === 'INCORRECT' ? 'INCORRECT' : 'CORRECT') : 'PENDING',
        attemptsCount: rec?.attemptsCount ?? 0,
      };
    });

    const liveElapsedMs = resultRow
      ? resultRow.officialElapsedMs
      : prog
        ? computeStudentLiveElapsedMs(prog, now)
        : 0;

    let accessCode: string | null = null;
    if (st.accessCodeEnc) {
      try {
        accessCode = decryptAccessCode(st.accessCodeEnc);
      } catch {
        accessCode = null;
      }
    }

    return res.json({
      student: {
        id: st.id,
        mockId: st.mockId,
        fullName: st.fullName,
        className: st.className,
        section: st.section,
        batchId: st.batchId,
        batchCode: st.batchCode,
        batchName: st.batchName,
        isActive: st.isActive,
        accessCode,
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
            currentChamber: prog.currentObstacle,
            currentSector: prog.currentSector,
            posX: prog.posX,
            posY: prog.posY,
            completedChallenges: compRows.length,
            correctChallenges: compRows.filter((c) => c.outcome !== 'INCORRECT').length,
            incorrectChallenges: compRows.filter((c) => c.outcome === 'INCORRECT').length,
            incorrectSubmissions: prog.incorrectSubmissionsCount,
            liveElapsedMs,
            isTimerRunning: Boolean(prog.activeTimerStartedAt && !prog.completedGameAt && !resultRow),
            startedPlayingAt: prog.startedPlayingAt ? prog.startedPlayingAt.toISOString() : null,
            completedGameAt: prog.completedGameAt ? prog.completedGameAt.toISOString() : null,
            proctorWarningsCount: prog.proctorWarningsCount ?? 0,
            proctorLocked: Boolean(prog.proctorLocked),
            proctorLockedAt: prog.proctorLockedAt ? prog.proctorLockedAt.toISOString() : null,
            proctorLastViolation: prog.proctorLastViolation ?? null,
          }
        : null,
      serverNowMs: now,
      stationMatrix,
      recentAttempts: attemptRows.map((a) => {
        const sourceId = slotMap.get(a.challengeId) || a.challengeId;
        return {
          id: a.id,
          challengeId: a.challengeId,
          title: MOCK_CHALLENGE_BY_ID[sourceId]?.title || MOCK_CHALLENGE_BY_ID[a.challengeId]?.title || a.challengeId,
          isCorrect: a.isCorrect,
          createdAt: a.createdAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    console.error('Mock student dossier error:', err);
    return res.status(500).json({ error: 'Failed to load Mock Operator X-Ray dossier.' });
  }
});

// Direct Tactical Whisper to a Single Mock Student (SSE MOCK channel only)
adminMockRouter.post('/mock/students/:id/whisper', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid mock student ID.' });
    }
    const message = String(req.body?.message ?? '').trim();
    if (!message || message.length > 280) {
      return res.status(400).json({ error: 'Transmission message must be 1–280 characters.' });
    }
    const rawSeverity = String(req.body?.severity ?? 'INFO').trim().toUpperCase();
    const severity = (
      ['INFO', 'ALERT', 'OVERRIDE', 'ECHO_GLITCH'].includes(rawSeverity) ? rawSeverity : 'INFO'
    ) as 'INFO' | 'ALERT' | 'OVERRIDE' | 'ECHO_GLITCH';

    const found = await db.select().from(mockStudents).where(eq(mockStudents.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Mock student not found.' });
    }
    const st = found[0];
    const sender = req.adminUser!.username || req.adminUser!.email;

    const deliveredSockets = realtimeHub.broadcastToStudents(
      {
        id: `mbcast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        message,
        severity,
        sender,
        scopeLabel: `MOCK DIRECT · ${st.mockId}`,
        ts: new Date().toISOString(),
      },
      { studentId: id, mode: 'MOCK' }
    );

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'MOCK_XRAY_WHISPER',
      targetType: 'MOCK_STUDENT',
      targetId: st.mockId,
      details: { severity, message, deliveredSockets },
    });

    return res.json({ ok: true, deliveredSockets });
  } catch (err) {
    console.error('Mock whisper error:', err);
    return res.status(500).json({ error: 'Failed to send direct mock transmission.' });
  }
});

// Live Mock Operator X-Ray Root Interventions (Strictly Isolated to Mock Tables)
adminMockRouter.post('/mock/students/:id/god-action', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid mock student ID.' });
    }

    const action = String(req.body?.action ?? '').trim().toUpperCase();
    const found = await db.select().from(mockStudents).where(eq(mockStudents.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Mock student not found.' });
    }
    const st = found[0];
    const now = new Date();

    if (action === 'FORCE_SYNC') {
      const pushed = realtimeHub.sendSessionCommand(
        id,
        { action: 'SYNC', reason: 'Mock telemetry resynchronized by Command.' },
        'MOCK'
      );
      return res.json({
        ok: true,
        message: `Sent live Mock SSE sync pulse to ${st.mockId} (${pushed} active socket${pushed === 1 ? '' : 's'}).`,
      });
    }

    if (action === 'FORCE_KICK') {
      await pauseMockStopwatch(id, now);
      await db
        .update(mockSessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(mockSessions.studentId, id), ne(mockSessions.status, 'COMPLETED')));
      realtimeHub.sendSessionCommand(
        id,
        { action: 'KICK', reason: 'Your Mock Arena session was disconnected by Command.' },
        'MOCK'
      );
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_XRAY_FORCE_KICK',
        targetType: 'MOCK_STUDENT',
        targetId: st.mockId,
      });
      return res.json({ ok: true, message: `Disconnected ${st.fullName} (${st.mockId}) from Mock Arena.` });
    }

    if (action === 'TOGGLE_ACTIVE') {
      const nextActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : !st.isActive;
      await db.update(mockStudents).set({ isActive: nextActive }).where(eq(mockStudents.id, id));
      if (!nextActive) {
        await pauseMockStopwatch(id, now);
        await db
          .update(mockSessions)
          .set({ status: 'REVOKED', connected: false })
          .where(and(eq(mockSessions.studentId, id), ne(mockSessions.status, 'COMPLETED')));
        realtimeHub.sendSessionCommand(
          id,
          { action: 'KICK', reason: 'Your Mock Operator account has been frozen by Command.' },
          'MOCK'
        );
      }
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: nextActive ? 'MOCK_XRAY_UNFREEZE' : 'MOCK_XRAY_FREEZE',
        targetType: 'MOCK_STUDENT',
        targetId: st.mockId,
      });
      return res.json({
        ok: true,
        isActive: nextActive,
        message: nextActive
          ? `Unfroze ${st.fullName} (${st.mockId}) — Mock login enabled.`
          : `Froze & disconnected ${st.fullName} (${st.mockId}) — Mock login blocked.`,
      });
    }

    if (action === 'UNLOCK_PROCTOR') {
      if (st.batchId) {
        await getOrCreateMockProgress(id, st.batchId);
      }
      await db
        .update(mockPlayerProgress)
        .set({
          proctorLocked: false,
          proctorLockedAt: null,
          proctorWarningsCount: 0,
          proctorLastViolation: null,
          updatedAt: now,
        })
        .where(eq(mockPlayerProgress.studentId, id));

      realtimeHub.sendSessionCommand(
        id,
        { action: 'SYNC', reason: 'Mock workstation unlocked by Command. Return to Fullscreen to continue.' },
        'MOCK'
      );
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_XRAY_UNLOCK_PROCTOR',
        targetType: 'MOCK_STUDENT',
        targetId: st.mockId,
      });
      return res.json({
        ok: true,
        message: `Unlocked Mock workstation for ${st.fullName} (${st.mockId}) and cleared proctoring strikes.`,
      });
    }

    if (!st.batchId) {
      return res.status(400).json({ error: 'Mock student is not assigned to a mock batch.' });
    }

    if (action === 'TELEPORT_CHAMBER') {
      const chamber = Number(req.body?.chamber);
      const spawn = MOCK_CHAMBER_SPAWNS[chamber];
      if (!spawn) {
        return res.status(400).json({ error: `Chamber must be between 1 and ${MOCK_OBSTACLES_COUNT}.` });
      }
      const prog = await getOrCreateMockProgress(id, st.batchId);
      const prevRooms = Array.isArray(prog.discoveredRooms) ? (prog.discoveredRooms as string[]) : [];
      const prevPaths = Array.isArray(prog.unlockedPathways) ? (prog.unlockedPathways as string[]) : [];

      await db
        .update(mockPlayerProgress)
        .set({
          currentChapter: 1,
          currentObstacle: chamber,
          currentSector: 'MOCK_TRAINING_SECTOR',
          posX: spawn.x,
          posY: spawn.y,
          discoveredRooms: Array.from(new Set([...prevRooms, spawn.roomId])),
          unlockedPathways: Array.from(new Set([...prevPaths, ...spawn.doorsUnlocked])),
          updatedAt: now,
        })
        .where(eq(mockPlayerProgress.studentId, id));

      realtimeHub.sendSessionCommand(
        id,
        { action: 'SYNC', reason: `Command relocated your Mock unit to ${spawn.name}.` },
        'MOCK'
      );
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_XRAY_TELEPORT_CHAMBER',
        targetType: 'MOCK_STUDENT',
        targetId: st.mockId,
        details: { chamber, roomId: spawn.roomId },
      });
      return res.json({ ok: true, message: `Teleported ${st.mockId} to ${spawn.name}.` });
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
              : (String(req.body?.status ?? 'CORRECT').trim().toUpperCase() as
                  | 'CORRECT'
                  | 'INCORRECT'
                  | 'PENDING');

      if (!['CORRECT', 'INCORRECT', 'PENDING'].includes(targetStatus)) {
        return res.status(400).json({ error: 'Invalid status. Use CORRECT, INCORRECT, or PENDING.' });
      }

      const ids = extractRequestedMockChallengeIds(req.body as Record<string, unknown>);
      if (!ids.length) {
        return res.status(400).json({ error: `Select at least one valid mock station (M01–M${MOCK_TOTAL_CHALLENGES}).` });
      }

      await getOrCreateMockProgress(id, st.batchId);

      if (targetStatus === 'PENDING') {
        await db
          .delete(mockChallengeCompletions)
          .where(
            and(
              eq(mockChallengeCompletions.studentId, id),
              inArray(mockChallengeCompletions.challengeId, ids)
            )
          );
      } else {
        for (const mid of ids) {
          await db
            .insert(mockChallengeCompletions)
            .values({
              studentId: id,
              challengeId: mid,
              outcome: targetStatus,
              attemptsCount: 1,
              completedAt: now,
            })
            .onConflictDoUpdate({
              target: [mockChallengeCompletions.studentId, mockChallengeCompletions.challengeId],
              set: { outcome: targetStatus, completedAt: now },
            });
        }
      }

      const counts = await recomputeMockProgressCounts(id);
      const label = ids.length === 1 ? ids[0] : `${ids.length} mock stations (${ids[0]}…${ids[ids.length - 1]})`;
      const statusPhrase =
        targetStatus === 'CORRECT'
          ? 'marked CORRECT'
          : targetStatus === 'INCORRECT'
            ? 'marked INCORRECT (0 pts)'
            : 'reset to PENDING';

      realtimeHub.sendSessionCommand(
        id,
        { action: 'SYNC', reason: `Command ${statusPhrase}: ${label}.` },
        'MOCK'
      );
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: `MOCK_XRAY_BULK_${targetStatus}`,
        targetType: 'MOCK_STUDENT',
        targetId: st.mockId,
        details: { count: ids.length, challengeIds: ids, ...counts },
      });

      return res.json({
        ok: true,
        message: `${label} ${statusPhrase} for ${st.mockId} (${counts.correctCount} OK · ${counts.incorrectCount} ERR · ${counts.completedCount}/${MOCK_TOTAL_CHALLENGES}).`,
        counts,
      });
    }

    if (action === 'CLEAR_WRONG_ATTEMPTS') {
      await db.delete(mockAttempts).where(and(eq(mockAttempts.studentId, id), eq(mockAttempts.isCorrect, false)));
      const counts = await recomputeMockProgressCounts(id);
      realtimeHub.sendSessionCommand(
        id,
        { action: 'SYNC', reason: 'Command cleared your Mock wrong-attempt penalty counter.' },
        'MOCK'
      );
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_XRAY_CLEAR_WRONG_ATTEMPTS',
        targetType: 'MOCK_STUDENT',
        targetId: st.mockId,
      });
      return res.json({
        ok: true,
        message: `Cleared all Mock wrong-attempt penalties for ${st.mockId} (now 0 fails).`,
        counts,
      });
    }

    if (action === 'UNLOCK_CUTSCENES') {
      await db
        .insert(mockCutsceneCheckpoints)
        .values({
          studentId: id,
          cutsceneId: 'MCS01',
          requiredDurationSec: 0,
          status: 'COMPLETED',
          startedAt: now,
          completedAt: now,
        })
        .onConflictDoUpdate({
          target: [mockCutsceneCheckpoints.studentId, mockCutsceneCheckpoints.cutsceneId],
          set: { status: 'COMPLETED', completedAt: now },
        });
      realtimeHub.sendSessionCommand(
        id,
        { action: 'SYNC', reason: 'Command unlocked Mock Intro Cutscene (MCS01).' },
        'MOCK'
      );
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_XRAY_UNLOCK_CUTSCENES',
        targetType: 'MOCK_STUDENT',
        targetId: st.mockId,
      });
      return res.json({ ok: true, message: `Unlocked Mock Intro Cutscene (MCS01) for ${st.mockId}.` });
    }

    if (action === 'INSTANT_FINISH') {
      await getOrCreateMockProgress(id, st.batchId);
      const existing = await db
        .select({ challengeId: mockChallengeCompletions.challengeId })
        .from(mockChallengeCompletions)
        .where(eq(mockChallengeCompletions.studentId, id));
      const doneSet = new Set(existing.map((r) => r.challengeId));
      const pendingIds = MOCK_SERVER_CHALLENGES.map((c) => c.id).filter((mid) => !doneSet.has(mid));

      for (const mid of pendingIds) {
        await db
          .insert(mockChallengeCompletions)
          .values({
            studentId: id,
            challengeId: mid,
            outcome: 'CORRECT',
            attemptsCount: 1,
            completedAt: now,
          })
          .onConflictDoNothing();
      }

      for (const csId of ['MCS01', 'MCS02']) {
        await db
          .insert(mockCutsceneCheckpoints)
          .values({
            studentId: id,
            cutsceneId: csId,
            requiredDurationSec: 0,
            status: 'COMPLETED',
            startedAt: now,
            completedAt: now,
          })
          .onConflictDoUpdate({
            target: [mockCutsceneCheckpoints.studentId, mockCutsceneCheckpoints.cutsceneId],
            set: { status: 'COMPLETED', completedAt: now },
          });
      }

      const counts = await recomputeMockProgressCounts(id);
      await recordMockCompletion(id, st.batchId);
      await db
        .update(mockSessions)
        .set({ status: 'COMPLETED' })
        .where(and(eq(mockSessions.studentId, id), ne(mockSessions.status, 'REVOKED')));

      realtimeHub.sendSessionCommand(
        id,
        { action: 'SYNC', reason: `Command finalized your Mock Arena run (${MOCK_TOTAL_CHALLENGES}/${MOCK_TOTAL_CHALLENGES} complete).` },
        'MOCK'
      );
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_XRAY_INSTANT_FINISH',
        targetType: 'MOCK_STUDENT',
        targetId: st.mockId,
        details: { autoSolvedCount: pendingIds.length, ...counts },
      });

      return res.json({
        ok: true,
        message: `Finalized valid Mock completion for ${st.mockId}: ${counts.correctCount} OK / ${counts.incorrectCount} ERR.`,
        counts,
      });
    }

    if (action === 'RESET_PROGRESS') {
      const mapDef = WORLD_MAPS.MOCK_TRAINING_SECTOR;
      await db.transaction(async (tx) => {
        await tx.delete(mockAttempts).where(eq(mockAttempts.studentId, id));
        await tx.delete(mockChallengeCompletions).where(eq(mockChallengeCompletions.studentId, id));
        await tx.delete(mockObstacleCompletions).where(eq(mockObstacleCompletions.studentId, id));
        await tx.delete(mockCutsceneCheckpoints).where(eq(mockCutsceneCheckpoints.studentId, id));
        await tx.delete(mockEvidenceInventory).where(eq(mockEvidenceInventory.studentId, id));
        await tx.delete(mockResults).where(eq(mockResults.studentId, id));
      });
      await getOrCreateMockProgress(id, st.batchId);
      await db
        .update(mockPlayerProgress)
        .set({
          currentChapter: 1,
          currentObstacle: 1,
          currentSector: 'MOCK_TRAINING_SECTOR',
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
          updatedAt: now,
        })
        .where(eq(mockPlayerProgress.studentId, id));

      realtimeHub.sendSessionCommand(
        id,
        { action: 'SYNC', reason: 'Command reset your Mock Arena run back to M01.' },
        'MOCK'
      );
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_XRAY_RESET_PROGRESS',
        targetType: 'MOCK_STUDENT',
        targetId: st.mockId,
      });
      return res.json({
        ok: true,
        message: `Reset all Mock progress for ${st.fullName} (${st.mockId}) back to Chamber 01 (M01).`,
      });
    }

    return res.status(400).json({ error: `Unsupported mock god-action: ${action}` });
  } catch (err) {
    console.error('Mock god-action error:', err);
    return res.status(500).json({ error: 'Failed to execute Mock X-Ray intervention.' });
  }
});

