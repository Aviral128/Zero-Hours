import { Router } from 'express';
import { eq, desc, asc, and, ne, inArray, notInArray, gt, or } from 'drizzle-orm';
import { db, isTransientDbError, withDbRetry } from '../../db/index.ts';
import {
  administrators,
  adminSessions,
  auditLogs,
  batches,
  competitionResults,
  mockBatches,
  mockChallengeCompletions,
  mockPlayerProgress,
  mockResults,
  mockSessions,
  mockStudents,
  playerProgress,
  sessions,
  students,
  technicalIncidents,
} from '../../db/schema.ts';
import {
  ADMIN_INACTIVITY_TIMEOUT_MS,
  checkAdminLoginRateLimit,
  decryptAccessCode,
  encryptAccessCode,
  extractClientIp,
  generateReadableAccessCode,
  generateSessionToken,
  hashAccessCode,
  hashPassword,
  hashToken,
  parseUserAgentInfo,
  purgeInactiveAdminSessions,
  requireAdmin,
  requireSuperAdmin,
  verifyPasswordAsync,
  type AdminAuthRequest,
  type AdminDeviceInfo,
} from '../auth.ts';
import { ensureAdminRosterSeeded } from '../adminRoster.ts';
import {
  canManageAdminTarget,
  hasSovereignPowers,
  sortAdminTeam,
} from '../adminHierarchy.ts';
import { normalizeQuestionSet, TOTAL_QUESTION_SETS } from '../puzzles/questionSets.ts';
import {
  approveCompetitionQualifiers,
  buildCsv,
  computeOfficialRankings,
  computeStudentLiveElapsedMs,
  ensureChallengesSeeded,
  fetchEnrichedResults,
  formatElapsedHms,
  getTimerStatusLabel,
  logAudit,
  pauseBatchStopwatches,
  pauseStudentStopwatch,
  serializeBatch,
  startConnectedBatchStopwatches,
} from '../competition.ts';
import { buildLeaderboardResult, type RawLeaderboardCandidate } from '../leaderboard.ts';
import { ensureMockSeeded, getActiveGameMode } from '../systemMode.ts';
import { realtimeHub } from '../realtime.ts';
import {
  generatePatternAccessCodes,
  parseValidIdArray,
  sanitizeBatchCode,
  sanitizeCustomAccessCode,
} from '../codeUtils.ts';
import { adminGodRouter } from './adminGodRoutes.ts';
import { adminMockRouter } from './adminMockRoutes.ts';
import { questionStudioRouter } from './questionStudioRoutes.ts';
import { parseCsvRows } from '../puzzles/questionImporter.ts';
import {
  DEFAULT_BATCH_DURATION_MINUTES,
  MAX_COMPETITION_BATCHES,
  MAX_TOTAL_STUDENTS,
  MOCK_TOTAL_CHALLENGES,
  QUALIFIERS_PER_BATCH,
  TOTAL_CHALLENGES,
  TOTAL_QUALIFIER_TARGET,
  type LeaderboardBatchOption,
  type LeaderboardEdition,
  type LeaderboardSnapshot,
} from '../../shared/types.ts';

export const adminRouter = Router();

adminRouter.post('/login', async (req, res) => {
  try {
    await ensureAdminRosterSeeded();
    const rawUsername = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');
    const usernameKey = rawUsername.toLowerCase();

    if (!usernameKey || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const rateKey = `${req.ip || 'unknown'}:${usernameKey}`;
    if (!checkAdminLoginRateLimit(rateKey)) {
      return res.status(429).json({ error: 'Too many login attempts. Please wait a minute and try again.' });
    }

    const found = await db
      .select()
      .from(administrators)
      .where(eq(administrators.username, usernameKey))
      .limit(1);

    if (!found.length || !found[0].passwordHash || !(await verifyPasswordAsync(password, found[0].passwordHash))) {
      await logAudit({
        actorType: 'ADMIN',
        actorId: usernameKey,
        action: 'ADMIN_LOGIN_FAILED',
        targetType: 'ADMINISTRATOR',
        targetId: usernameKey,
      });
      return res.status(401).json({ error: 'Invalid administrator username or password.' });
    }

    const admin = found[0];
    const now = new Date();

    // Clean up expired and inactive sessions across admins; concurrent multi-device logins remain allowed for active devices
    await purgeInactiveAdminSessions(now);

    const { rawToken, tokenHash } = generateSessionToken();
    const expiresAt = new Date(now.getTime() + 1000 * 60 * 60 * 12);
    const ipAddress = extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 500);
    const parsedUa = parseUserAgentInfo(userAgent);
    const clientMeta =
      req.body?.deviceMeta && typeof req.body.deviceMeta === 'object'
        ? (req.body.deviceMeta as Record<string, unknown>)
        : {};
    const deviceInfo: AdminDeviceInfo = {
      ...parsedUa,
      platform: typeof clientMeta.platform === 'string' ? clientMeta.platform.slice(0, 64) : null,
      screen: typeof clientMeta.screen === 'string' ? clientMeta.screen.slice(0, 48) : null,
      viewport: typeof clientMeta.viewport === 'string' ? clientMeta.viewport.slice(0, 48) : null,
      timezone: typeof clientMeta.timezone === 'string' ? clientMeta.timezone.slice(0, 64) : null,
      language: typeof clientMeta.language === 'string' ? clientMeta.language.slice(0, 32) : null,
      cores:
        typeof clientMeta.cores === 'number' && Number.isFinite(clientMeta.cores)
          ? Math.max(0, Math.min(256, Math.round(clientMeta.cores)))
          : null,
      memoryGb:
        typeof clientMeta.memoryGb === 'number' && Number.isFinite(clientMeta.memoryGb)
          ? Math.max(0, Math.min(1024, Number(clientMeta.memoryGb)))
          : null,
      touchSupport: typeof clientMeta.touchSupport === 'boolean' ? clientMeta.touchSupport : null,
    };

    await db.insert(adminSessions).values({
      adminId: admin.id,
      tokenHash,
      ipAddress,
      userAgent,
      deviceInfo,
      lastSeenAt: now,
      expiresAt,
    });

    await logAudit({
      actorType: 'ADMIN',
      actorId: admin.email,
      action: 'ADMIN_LOGIN_SUCCESS',
      targetType: 'ADMINISTRATOR',
      targetId: admin.username || admin.email,
      details: {
        ipAddress,
        deviceType: deviceInfo.deviceType,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
      },
    });

    return res.json({
      token: rawToken,
      admin: {
        id: admin.id,
        uid: admin.uid,
        username: admin.username,
        email: admin.email,
        displayName: admin.displayName,
        role: admin.role,
        specialOps: hasSovereignPowers(admin),
      },
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please try signing in again.' });
    }
    console.error('Admin login error:', err);
    return res.status(500).json({ error: 'Administrator sign-in failed.' });
  }
});

adminRouter.post('/logout', async (req, res) => {
  try {
    let token = '';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (typeof req.body?.token === 'string') {
      token = req.body.token.trim();
    }
    if (token && token !== 'null' && token !== 'undefined') {
      const tokenHash = hashToken(token);
      await db.delete(adminSessions).where(eq(adminSessions.tokenHash, tokenHash));
    }
    return res.json({ ok: true });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Admin logout error:', err);
    return res.status(500).json({ error: 'Logout failed.' });
  }
});

adminRouter.use(requireAdmin);
adminRouter.use(adminGodRouter);
adminRouter.use(adminMockRouter);
adminRouter.use(questionStudioRouter);

adminRouter.post('/heartbeat', async (req: AdminAuthRequest, res) => {
  try {
    const now = new Date();
    if (req.adminUser?.sessionId) {
      await db
        .update(adminSessions)
        .set({ lastSeenAt: now })
        .where(eq(adminSessions.id, req.adminUser.sessionId));
    }
    return res.json({
      ok: true,
      inactivityTimeoutMs: ADMIN_INACTIVITY_TIMEOUT_MS,
      serverNow: now.toISOString(),
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting.' });
    }
    console.error('Admin heartbeat error:', err);
    return res.status(500).json({ error: 'Heartbeat failed.' });
  }
});

adminRouter.get('/me', (req: AdminAuthRequest, res) => {
  return res.json({
    admin: req.adminUser
      ? {
          ...req.adminUser,
          specialOps: hasSovereignPowers(req.adminUser),
        }
      : null,
    inactivityTimeoutMs: ADMIN_INACTIVITY_TIMEOUT_MS,
  });
});

adminRouter.get('/overview', async (_req: AdminAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const [allStudents, allBatches, allSessions, allResults, openIncidents] = await Promise.all([
      db.select().from(students),
      db.select().from(batches).orderBy(desc(batches.createdAt)),
      db.select().from(sessions),
      db.select().from(competitionResults),
      db
        .select()
        .from(technicalIncidents)
        .where(and(eq(technicalIncidents.status, 'OPEN'), ne(technicalIncidents.category, 'PROCTORING'))),
    ]);

    const now = Date.now();
    const activeBatches = allBatches.filter((b) => b.status === 'RUNNING' || b.status === 'LOGIN_OPEN').length;
    const connectedParticipants = allSessions.filter(
      (s) => s.connected && (s.status === 'ACTIVE' || s.status === 'WAITING') && now - s.lastHeartbeatAt.getTime() < 90_000
    ).length;
    const currentlyPlaying = allSessions.filter((s) => s.status === 'ACTIVE').length;
    const completedGames = allResults.filter((r) => r.isValidCompletion).length;
    const expiredSessions = allSessions.filter((s) => s.status === 'EXPIRED').length;
    const sse = realtimeHub.getConnectedCounts();

    return res.json({
      registeredStudents: allStudents.length,
      activeBatches,
      totalBatches: allBatches.length,
      connectedParticipants,
      currentlyPlaying,
      completedGames,
      expiredSessions,
      openTechnicalIncidents: openIncidents.length,
      serverHealth: {
        status: 'HEALTHY',
        uptimeSec: Math.round(process.uptime()),
        sseConnections: sse.total,
        database: 'CONNECTED',
        serverNow: new Date().toISOString(),
      },
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting.' });
    }
    console.error('Admin overview error:', err);
    return res.status(500).json({ error: 'Failed to load competition overview.' });
  }
});

adminRouter.get('/events', (_req: AdminAuthRequest, res) => {
  realtimeHub.register(res, 'ADMIN');
});

adminRouter.get('/batches', async (_req: AdminAuthRequest, res) => {
  try {
    const [rows, allStudents, allSessions] = await withDbRetry(() =>
      Promise.all([
        db.select().from(batches).orderBy(desc(batches.createdAt)),
        db.select({ id: students.id, batchId: students.batchId }).from(students),
        db.select().from(sessions),
      ]),
    );

    const counts = new Map<number, number>();
    for (const st of allStudents) {
      if (st.batchId) counts.set(st.batchId, (counts.get(st.batchId) || 0) + 1);
    }

    const now = Date.now();
    const onlineCounts = new Map<number, number>();
    for (const sess of allSessions) {
      const online =
        sess.connected &&
        (sess.status === 'ACTIVE' || sess.status === 'WAITING') &&
        now - sess.lastHeartbeatAt.getTime() < 90_000;
      if (online) {
        onlineCounts.set(sess.batchId, (onlineCounts.get(sess.batchId) || 0) + 1);
      }
    }

    return res.json({
      batches: rows.map((b) => ({
        ...serializeBatch(b),
        studentCount: counts.get(b.id) || 0,
        onlineCount: onlineCounts.get(b.id) || 0,
      })),
    });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting.' });
    }
    console.error('List batches error:', err);
    return res.status(500).json({ error: 'Failed to fetch batches.' });
  }
});

adminRouter.post('/batches', async (req: AdminAuthRequest, res) => {
  try {
    const existingBatches = await db.select({ id: batches.id }).from(batches);
    if (existingBatches.length >= MAX_COMPETITION_BATCHES) {
      return res.status(400).json({
        error: `Maximum of ${MAX_COMPETITION_BATCHES} batches reached. Edit or remove an existing batch first.`,
      });
    }

    const checkedCode = sanitizeBatchCode(req.body?.batchCode);
    if (!checkedCode.ok) {
      return res.status(400).json({ error: checkedCode.error });
    }
    const batchCode = checkedCode.batchCode;
    const name = String(req.body?.name ?? '').trim();
    const rawDuration = Number(req.body?.durationMinutes ?? DEFAULT_BATCH_DURATION_MINUTES);
    const durationMinutes = Math.max(
      15,
      Math.min(360, Number.isFinite(rawDuration) ? Math.round(rawDuration) : DEFAULT_BATCH_DURATION_MINUTES)
    );
    const questionSet = normalizeQuestionSet(req.body?.questionSet ?? 1);

    if (!name) {
      return res.status(400).json({ error: 'Batch code and name are required.' });
    }

    const inserted = await db
      .insert(batches)
      .values({
        batchCode,
        name,
        durationMinutes,
        questionSet,
        status: 'DRAFT',
      })
      .returning();

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'BATCH_CREATED',
      targetType: 'BATCH',
      targetId: batchCode,
      details: { name, durationMinutes, questionSet },
    });

    return res.status(201).json({ batch: serializeBatch(inserted[0]) });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      return res.status(409).json({ error: 'A batch with that code already exists.' });
    }
    console.error('Create batch error:', err);
    return res.status(500).json({ error: 'Failed to create batch.' });
  }
});

adminRouter.patch('/batches/:id', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const batchId = Number(req.params.id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Invalid batch ID.' });
    }
    const existing = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
    if (!existing.length) {
      return res.status(404).json({ error: 'Batch not found.' });
    }

    const updates: Partial<typeof batches.$inferInsert> = {};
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
      if (!Number.isFinite(dur) || dur < 15 || dur > 360) {
        return res.status(400).json({ error: 'Batch duration must be between 15 and 360 minutes.' });
      }
      updates.durationMinutes = Math.round(dur);
    }
    if (req.body?.questionSet !== undefined) {
      const qs = Number(req.body.questionSet);
      if (!Number.isInteger(qs) || qs < 1 || qs > TOTAL_QUESTION_SETS) {
        return res.status(400).json({ error: `Question set must be between 1 and ${TOTAL_QUESTION_SETS}.` });
      }
      updates.questionSet = qs;
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No batch changes provided.' });
    }

    const updatedRows = await db
      .update(batches)
      .set(updates)
      .where(eq(batches.id, batchId))
      .returning();

    const updated = updatedRows[0];
    const serialized = serializeBatch(updated);
    realtimeHub.broadcastBatchUpdate(batchId, serialized);

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'BATCH_UPDATED',
      targetType: 'BATCH',
      targetId: updated.batchCode,
      details: updates,
    });

    return res.json({ batch: serialized });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      return res.status(409).json({ error: 'Another batch already uses that batch code.' });
    }
    console.error('Update batch error:', err);
    return res.status(500).json({ error: 'Failed to update batch.' });
  }
});

// Accessible to BOTH Admins and S Admins: assign/switch Question Set (1..5) for any batch
adminRouter.patch('/batches/:id/question-set', async (req: AdminAuthRequest, res) => {
  try {
    const batchId = Number(req.params.id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Invalid batch ID.' });
    }
    const qs = Number(req.body?.questionSet);
    if (!Number.isInteger(qs) || qs < 1 || qs > TOTAL_QUESTION_SETS) {
      return res.status(400).json({ error: `Question Set must be between 1 and ${TOTAL_QUESTION_SETS}.` });
    }
    const existing = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
    if (!existing.length) {
      return res.status(404).json({ error: 'Batch not found.' });
    }
    const updatedRows = await db
      .update(batches)
      .set({ questionSet: qs })
      .where(eq(batches.id, batchId))
      .returning();

    const updated = updatedRows[0];
    const serialized = serializeBatch(updated);
    realtimeHub.broadcastBatchUpdate(batchId, serialized);
    realtimeHub.broadcastAdminEvent('batch:changed', { batchId, questionSet: qs, status: updated.status });

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'BATCH_QUESTION_SET_CHANGED',
      targetType: 'BATCH',
      targetId: updated.batchCode,
      details: { previousSet: existing[0].questionSet ?? 1, questionSet: qs },
    });

    return res.json({ batch: serialized });
  } catch (err) {
    console.error('Update batch question set error:', err);
    return res.status(500).json({ error: 'Failed to change batch question set.' });
  }
});

adminRouter.post('/batches/:id/transition', async (req: AdminAuthRequest, res) => {
  try {
    const batchId = Number(req.params.id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Invalid batch ID.' });
    }
    const action = String(req.body?.action ?? '').toUpperCase();
    const rows = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
    if (!rows.length) {
      return res.status(404).json({ error: 'Batch not found.' });
    }
    const batch = rows[0];
    const now = new Date();
    let updated;

    if (action === 'OPEN_LOGIN') {
      const resRows = await db
        .update(batches)
        .set({
          status: 'LOGIN_OPEN',
          loginOpenedAt: batch.loginOpenedAt || now,
          closedAt: null,
        })
        .where(eq(batches.id, batchId))
        .returning();
      updated = resRows[0];
    } else if (action === 'LOCK_REGISTRATION') {
      const resRows = await db
        .update(batches)
        .set({ status: 'LOCKED' })
        .where(eq(batches.id, batchId))
        .returning();
      updated = resRows[0];
    } else if (action === 'START_BATCH') {
      const sessionExpiry = new Date(now.getTime() + 12 * 60 * 60_000);
      const resRows = await db
        .update(batches)
        .set({
          status: 'RUNNING',
          startedAt: now,
          deadlineAt: null,
          closedAt: null,
          loginOpenedAt: batch.loginOpenedAt || now,
        })
        .where(eq(batches.id, batchId))
        .returning();
      updated = resRows[0];

      // Activate waiting sessions and keep active sessions open until admin explicitly closes the batch
      await db
        .update(sessions)
        .set({ status: 'ACTIVE', expiresAt: sessionExpiry })
        .where(and(eq(sessions.batchId, batchId), eq(sessions.status, 'WAITING')));

      await db
        .update(sessions)
        .set({ expiresAt: sessionExpiry })
        .where(and(eq(sessions.batchId, batchId), eq(sessions.status, 'ACTIVE')));

      // Start personal stopwatches ONLY for students currently logged in; absent students start when they sign in
      await startConnectedBatchStopwatches(batchId, now);
    } else if (action === 'CLOSE_BATCH') {
      const resRows = await db
        .update(batches)
        .set({ status: 'CLOSED', closedAt: now })
        .where(eq(batches.id, batchId))
        .returning();
      updated = resRows[0];

      await pauseBatchStopwatches(batchId, now);
      await db
        .update(sessions)
        .set({ status: 'EXPIRED', connected: false })
        .where(and(eq(sessions.batchId, batchId), inArray(sessions.status, ['ACTIVE', 'WAITING'])));
    } else {
      return res.status(400).json({ error: 'Unsupported batch transition action.' });
    }

    const serialized = serializeBatch(updated);
    realtimeHub.broadcastBatchUpdate(batchId, serialized);
    realtimeHub.broadcastAdminEvent('batch:changed', { batchId, status: updated.status });

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: `BATCH_${action}`,
      targetType: 'BATCH',
      targetId: updated.batchCode,
    });

    return res.json({ batch: serialized });
  } catch (err) {
    console.error('Batch transition error:', err);
    return res.status(500).json({ error: 'Failed to update batch status.' });
  }
});

adminRouter.get('/students', async (req: AdminAuthRequest, res) => {
  try {
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const classFilter = String(req.query.className ?? '').trim();
    const batchFilter = req.query.batchId ? Number(req.query.batchId) : null;

    const [allRows, allSessions, allProgress] = await Promise.all([
      db
        .select({
          id: students.id,
          competitionId: students.competitionId,
          fullName: students.fullName,
          className: students.className,
          section: students.section,
          batchId: students.batchId,
          accessCodeEnc: students.accessCodeEnc,
          isActive: students.isActive,
          createdAt: students.createdAt,
          batchCode: batches.batchCode,
          batchName: batches.name,
        })
        .from(students)
        .leftJoin(batches, eq(students.batchId, batches.id))
        .orderBy(asc(students.competitionId)),
      db.select().from(sessions).orderBy(desc(sessions.createdAt)),
      db.select().from(playerProgress),
    ]);

    const latestSessMap = new Map<number, typeof allSessions[number]>();
    for (const s of allSessions) {
      if (!latestSessMap.has(s.studentId)) latestSessMap.set(s.studentId, s);
    }
    const progMap = new Map(allProgress.map((p) => [p.studentId, p]));
    const now = Date.now();

    const filtered = allRows
      .filter((r) => {
        if (classFilter && r.className !== classFilter) return false;
        if (batchFilter && r.batchId !== batchFilter) return false;
        if (
          search &&
          !r.competitionId.toLowerCase().includes(search) &&
          !r.fullName.toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      })
      .map((r) => {
        const sess = latestSessMap.get(r.id);
        const prog = progMap.get(r.id);
        const online = Boolean(
          sess &&
            sess.connected &&
            (sess.status === 'ACTIVE' || sess.status === 'WAITING') &&
            now - sess.lastHeartbeatAt.getTime() < 90_000
        );
        const elapsedMs = computeStudentLiveElapsedMs(prog, now);
        const isTimerRunning = Boolean(prog?.activeTimerStartedAt && !prog?.completedGameAt);
        return {
          id: r.id,
          competitionId: r.competitionId,
          fullName: r.fullName,
          className: r.className,
          section: r.section,
          batchId: r.batchId,
          batchCode: r.batchCode,
          batchName: r.batchName,
          isActive: r.isActive,
          createdAt: r.createdAt,
          accessCode: decryptAccessCode(r.accessCodeEnc),
          sessionStatus: sess?.status || 'NOT_STARTED',
          online,
          completedChallenges: prog?.completedChallengesCount ?? 0,
          correctChallenges: prog?.correctChallengesCount ?? 0,
          incorrectChallenges: prog?.incorrectChallengesCount ?? 0,
          elapsedMs,
          isTimerRunning,
          startedPlayingAt: prog?.startedPlayingAt ? prog.startedPlayingAt.toISOString() : null,
          completedGameAt: prog?.completedGameAt ? prog.completedGameAt.toISOString() : null,
        };
      });

    return res.json({ students: filtered, serverNowMs: now });
  } catch (err) {
    console.error('List students error:', err);
    return res.status(500).json({ error: 'Failed to load student roster.' });
  }
});

adminRouter.post('/students', async (req: AdminAuthRequest, res) => {
  try {
    const competitionId = String(req.body?.competitionId ?? '').trim().toUpperCase();
    const fullName = String(req.body?.fullName ?? '').trim();
    const className = String(req.body?.className ?? '10').trim();
    const section = String(req.body?.section ?? 'A').trim().toUpperCase() || 'A';
    const rawBatchId = req.body?.batchId;
    const batchId = rawBatchId !== undefined && rawBatchId !== null && rawBatchId !== '' ? Number(rawBatchId) : null;
    const rawCustomCode = req.body?.accessCode ? String(req.body.accessCode).trim() : '';
    let customCode = '';
    if (rawCustomCode) {
      const checked = sanitizeCustomAccessCode(rawCustomCode);
      if (!checked.ok) {
        return res.status(400).json({ error: checked.error });
      }
      customCode = checked.code;
    }

    if (!competitionId || !fullName) {
      return res.status(400).json({ error: 'Competition ID and Student Full Name are required.' });
    }
    if (!['9', '10', '11'].includes(className)) {
      return res.status(400).json({ error: 'Class must be 9, 10, or 11.' });
    }
    if (batchId !== null) {
      if (!Number.isInteger(batchId) || batchId <= 0) {
        return res.status(400).json({ error: 'Invalid batch assignment.' });
      }
      const foundBatch = await db.select({ id: batches.id }).from(batches).where(eq(batches.id, batchId)).limit(1);
      if (!foundBatch.length) {
        return res.status(404).json({ error: 'Assigned batch not found.' });
      }
    }

    const currentStudents = await db.select({ id: students.id }).from(students);
    if (currentStudents.length >= MAX_TOTAL_STUDENTS) {
      return res.status(400).json({
        error: `Maximum competition capacity of ${MAX_TOTAL_STUDENTS} total students has been reached.`,
      });
    }

    const plainCode = customCode || generateReadableAccessCode();
    const accessCodeHash = hashAccessCode(plainCode);
    const accessCodeEnc = encryptAccessCode(plainCode);

    const inserted = await db
      .insert(students)
      .values({
        competitionId,
        fullName,
        className,
        section,
        batchId,
        accessCodeHash,
        accessCodeEnc,
        isActive: true,
      })
      .returning();

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'STUDENT_CREATED',
      targetType: 'STUDENT',
      targetId: competitionId,
      details: { fullName, className, section, batchId },
    });

    const created = inserted[0];
    return res.status(201).json({
      student: {
        id: created.id,
        competitionId: created.competitionId,
        fullName: created.fullName,
        className: created.className,
        section: created.section,
        batchId: created.batchId,
        isActive: created.isActive,
        accessCode: plainCode,
        createdAt: created.createdAt,
      },
      issuedAccessCode: plainCode,
    });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      return res.status(409).json({ error: 'A student with that Competition ID already exists.' });
    }
    console.error('Create student error:', err);
    return res.status(500).json({ error: 'Failed to add student.' });
  }
});

adminRouter.patch('/students/:id', async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }

    const existing = await db.select().from(students).where(eq(students.id, id)).limit(1);
    if (!existing.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const updates: Partial<typeof students.$inferInsert> = {};
    if (req.body?.competitionId !== undefined) {
      const cid = String(req.body.competitionId).trim().toUpperCase();
      if (!cid) return res.status(400).json({ error: 'Competition ID cannot be empty.' });
      updates.competitionId = cid;
    }
    if (req.body?.fullName !== undefined) {
      const name = String(req.body.fullName).trim();
      if (!name) return res.status(400).json({ error: 'Full Name cannot be empty.' });
      updates.fullName = name;
    }
    if (req.body?.className !== undefined) {
      const cls = String(req.body.className).trim();
      if (!['9', '10', '11'].includes(cls)) {
        return res.status(400).json({ error: 'Class must be 9, 10, or 11.' });
      }
      updates.className = cls;
    }
    if (req.body?.section !== undefined) {
      updates.section = String(req.body.section).trim().toUpperCase() || 'A';
    }
    if (req.body?.batchId !== undefined) {
      if (req.body.batchId === null || req.body.batchId === '') {
        updates.batchId = null;
      } else {
        const bId = Number(req.body.batchId);
        if (!Number.isInteger(bId) || bId <= 0) {
          return res.status(400).json({ error: 'Invalid batch assignment.' });
        }
        const foundBatch = await db.select({ id: batches.id }).from(batches).where(eq(batches.id, bId)).limit(1);
        if (!foundBatch.length) {
          return res.status(404).json({ error: 'Assigned batch not found.' });
        }
        updates.batchId = bId;
      }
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
      return res.status(400).json({ error: 'No valid student fields provided to update.' });
    }

    const updatedRows = await db
      .update(students)
      .set(updates)
      .where(eq(students.id, id))
      .returning();

    const updated = updatedRows[0];

    if (updates.isActive === false) {
      await pauseStudentStopwatch(id, new Date());
      await db
        .update(sessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(sessions.studentId, id), inArray(sessions.status, ['ACTIVE', 'WAITING'])));
      realtimeHub.sendSessionCommand(id, {
        action: 'KICK',
        reason: 'Your account has been deactivated by an administrator.',
      });
    }
    if (updates.batchId) {
      await db
        .update(playerProgress)
        .set({ batchId: updates.batchId })
        .where(eq(playerProgress.studentId, id));
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'STUDENT_UPDATED',
      targetType: 'STUDENT',
      targetId: updated.competitionId,
      details: {
        fullName: updated.fullName,
        className: updated.className,
        section: updated.section,
        batchId: updated.batchId,
        isActive: updated.isActive,
        accessCodeChanged: Boolean(issuedAccessCode),
      },
    });

    return res.json({
      student: {
        id: updated.id,
        competitionId: updated.competitionId,
        fullName: updated.fullName,
        className: updated.className,
        section: updated.section,
        batchId: updated.batchId,
        isActive: updated.isActive,
        accessCode: decryptAccessCode(updated.accessCodeEnc),
        createdAt: updated.createdAt,
      },
      ...(issuedAccessCode ? { issuedAccessCode } : {}),
    });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      return res.status(409).json({ error: 'Another student already uses that Competition ID.' });
    }
    console.error('Update student error:', err);
    return res.status(500).json({ error: 'Failed to update student.' });
  }
});

adminRouter.delete('/students/:id', async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }

    const deleted = await db.delete(students).where(eq(students.id, id)).returning();
    if (!deleted.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'STUDENT_DELETED',
      targetType: 'STUDENT',
      targetId: deleted[0].competitionId,
      details: { fullName: deleted[0].fullName },
    });

    return res.json({ ok: true, deletedId: id, competitionId: deleted[0].competitionId });
  } catch (err) {
    console.error('Delete student error:', err);
    return res.status(500).json({ error: 'Failed to remove student.' });
  }
});

adminRouter.post('/students/bulk-delete', async (req: AdminAuthRequest, res) => {
  try {
    const rawIds: unknown[] = Array.isArray(req.body?.studentIds) ? req.body.studentIds : [];
    const rawCompIds: unknown[] = Array.isArray(req.body?.competitionIds) ? req.body.competitionIds : [];
    const csvText: string = typeof req.body?.csvText === 'string' ? req.body.csvText : '';

    const idSet = new Set<number>();
    for (const val of rawIds) {
      const n = Number(val);
      if (Number.isInteger(n) && n > 0) idSet.add(n);
    }

    const compIdSet = new Set<string>();
    const isHeaderCell = (cell: string) => {
      const lower = cell.toLowerCase().replace(/[\s_-]+/g, '');
      return lower === 'competitionid' || lower === 'studentid' || lower === 'id' || lower === 'rollno';
    };

    for (const val of rawCompIds) {
      const cid = String(val ?? '').trim().toUpperCase();
      if (cid && !isHeaderCell(cid)) compIdSet.add(cid);
    }

    if (csvText.trim()) {
      const lines = csvText
        .split(/\r?\n/)
        .map((l: string) => l.trim())
        .filter(Boolean);
      for (let i = 0; i < lines.length; i++) {
        const cols = lines[i]
          .split(/[,;\t]/)
          .map((c: string) => c.trim().replace(/^"|"$/g, ''));
        const firstCell = cols[0] ?? '';
        if (!firstCell) continue;
        if (i === 0 && isHeaderCell(firstCell)) continue;
        compIdSet.add(firstCell.toUpperCase());
      }
    }

    if (idSet.size === 0 && compIdSet.size === 0) {
      return res
        .status(400)
        .json({ error: 'Provide at least one selected student or valid Competition ID from CSV.' });
    }

    if (idSet.size > 2000 || compIdSet.size > 2000) {
      return res.status(400).json({ error: 'Maximum 2,000 students may be removed in a single request.' });
    }

    const targetIds = new Set<number>(idSet);
    const requestedCompIds = Array.from(compIdSet);
    const matchedCompIds = new Set<string>();

    if (requestedCompIds.length > 0) {
      const foundByComp = await db
        .select({ id: students.id, competitionId: students.competitionId })
        .from(students)
        .where(inArray(students.competitionId, requestedCompIds));
      for (const row of foundByComp) {
        targetIds.add(row.id);
        matchedCompIds.add(row.competitionId.toUpperCase());
      }
    }

    const notFoundCompetitionIds = requestedCompIds.filter((cid) => !matchedCompIds.has(cid));
    const finalIds = Array.from(targetIds);

    if (finalIds.length === 0) {
      return res.status(404).json({
        error: 'No matching students were found in the roster.',
        deletedCount: 0,
        notFoundCompetitionIds,
      });
    }

    const deleted = await db
      .delete(students)
      .where(inArray(students.id, finalIds))
      .returning({ id: students.id, competitionId: students.competitionId });

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'STUDENTS_BULK_DELETED',
      targetType: 'STUDENT',
      targetId: `${deleted.length} students`,
      details: {
        deletedCount: deleted.length,
        source: csvText.trim() || requestedCompIds.length > 0 ? 'CSV_OR_COMP_IDS' : 'SELECTION',
        sampleIds: deleted.slice(0, 10).map((d) => d.competitionId),
      },
    });

    return res.json({
      ok: true,
      deletedCount: deleted.length,
      deletedCompetitionIds: deleted.map((d) => d.competitionId),
      notFoundCompetitionIds,
    });
  } catch (err) {
    console.error('Bulk delete students error:', err);
    return res.status(500).json({ error: 'Failed to remove selected students.' });
  }
});

adminRouter.post('/students/import', async (req: AdminAuthRequest, res) => {
  try {
    const batchId = Number(req.body?.batchId);
    const csvText = String(req.body?.csvText ?? '');
    const entries = Array.isArray(req.body?.entries) ? req.body.entries : null;

    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Valid target batch is required.' });
    }

    const targetBatchRows = await db
      .select({ id: batches.id })
      .from(batches)
      .where(eq(batches.id, batchId))
      .limit(1);
    if (!targetBatchRows.length) {
      return res.status(404).json({ error: 'Selected target batch does not exist.' });
    }

    const parsed: Array<{ competitionId: string; fullName: string; className: string; section: string; accessCode?: string }> = [];

    if (entries) {
      for (const item of entries) {
        const cid = String(item.competitionId ?? '').trim().toUpperCase();
        const name = String(item.fullName ?? '').trim();
        const cls = String(item.className ?? '10').trim();
        const sec = String(item.section ?? 'A').trim().toUpperCase() || 'A';
        const rawCode = item.accessCode ? String(item.accessCode).trim() : '';
        if (!cid || !name) continue;
        if (!['9', '10', '11'].includes(cls)) {
          return res.status(400).json({ error: `Invalid class "${cls}" for ${cid}. Class must be 9, 10, or 11.` });
        }
        let validatedCode: string | undefined;
        if (rawCode) {
          const checked = sanitizeCustomAccessCode(rawCode);
          if (!checked.ok) {
            return res.status(400).json({ error: `Invalid access code for ${cid}: ${checked.error}` });
          }
          validatedCode = checked.code;
        }
        parsed.push({ competitionId: cid, fullName: name, className: cls, section: sec, accessCode: validatedCode });
      }
    } else if (csvText.trim()) {
      const csvRows = parseCsvRows(csvText).filter((cols) => cols.some((c) => c.trim().length > 0));
      for (let i = 0; i < csvRows.length; i++) {
        const cols = csvRows[i].map((c) => c.trim());
        if (i === 0 && (cols[0] || '').toLowerCase().includes('competition')) continue;
        const [cid, name, cls = '10', sec = 'A', customCode] = cols;
        if (cid && name) {
          const cleanCls = cls.trim() || '10';
          if (!['9', '10', '11'].includes(cleanCls)) {
            return res.status(400).json({ error: `Row ${i + 1} (${cid}): class "${cleanCls}" must be 9, 10, or 11.` });
          }
          let validatedCode: string | undefined;
          if (customCode && customCode.trim()) {
            const checked = sanitizeCustomAccessCode(customCode);
            if (!checked.ok) {
              return res.status(400).json({ error: `Row ${i + 1} (${cid}): ${checked.error}` });
            }
            validatedCode = checked.code;
          }
          parsed.push({
            competitionId: cid.toUpperCase(),
            fullName: name,
            className: cleanCls,
            section: sec.trim().toUpperCase() || 'A',
            accessCode: validatedCode,
          });
        }
      }
    }

    if (!parsed.length) {
      return res.status(400).json({ error: 'No valid student rows found. Format: competition_id,full_name,class,section' });
    }

    const existingRoster = await db.select({ competitionId: students.competitionId }).from(students);
    const existingCompIds = new Set(existingRoster.map((r) => r.competitionId.toUpperCase()));
    const incomingNewIds = new Set(
      parsed.map((r) => r.competitionId.toUpperCase()).filter((cid) => !existingCompIds.has(cid))
    );
    if (existingRoster.length + incomingNewIds.size > MAX_TOTAL_STUDENTS) {
      const remaining = Math.max(0, MAX_TOTAL_STUDENTS - existingRoster.length);
      return res.status(400).json({
        error: `Import exceeds the ${MAX_TOTAL_STUDENTS} total student limit (${existingRoster.length} registered, ${remaining} slot${remaining === 1 ? '' : 's'} remaining, ${incomingNewIds.size} new students in CSV).`,
      });
    }

    const issuedCredentials: Array<{
      competitionId: string;
      fullName: string;
      className: string;
      section: string;
      accessCode: string;
    }> = [];

    const preparedRows = parsed.map((row) => {
      const plainCode = row.accessCode || generateReadableAccessCode();
      return {
        ...row,
        plainCode,
        accessCodeHash: hashAccessCode(plainCode),
        accessCodeEnc: encryptAccessCode(plainCode),
      };
    });

    await db.transaction(async (tx) => {
      for (const row of preparedRows) {
        await tx
          .insert(students)
          .values({
            competitionId: row.competitionId,
            fullName: row.fullName,
            className: row.className,
            section: row.section,
            batchId,
            accessCodeHash: row.accessCodeHash,
            accessCodeEnc: row.accessCodeEnc,
            isActive: true,
          })
          .onConflictDoUpdate({
            target: students.competitionId,
            set: {
              fullName: row.fullName,
              className: row.className,
              section: row.section,
              batchId,
              accessCodeHash: row.accessCodeHash,
              accessCodeEnc: row.accessCodeEnc,
              isActive: true,
            },
          });

        issuedCredentials.push({
          competitionId: row.competitionId,
          fullName: row.fullName,
          className: row.className,
          section: row.section,
          accessCode: row.plainCode,
        });
      }
    });

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'ROSTER_IMPORTED',
      targetType: 'BATCH',
      targetId: String(batchId),
      details: { count: issuedCredentials.length },
    });

    return res.status(201).json({
      importedCount: issuedCredentials.length,
      issuedCredentials,
    });
  } catch (err) {
    console.error('Roster import error:', err);
    return res.status(500).json({ error: 'Failed to import student roster.' });
  }
});

adminRouter.post('/students/:id/reset-code', async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }
    const plainCode = generateReadableAccessCode();
    const accessCodeHash = hashAccessCode(plainCode);
    const accessCodeEnc = encryptAccessCode(plainCode);
    const updated = await db
      .update(students)
      .set({ accessCodeHash, accessCodeEnc })
      .where(eq(students.id, id))
      .returning();

    if (!updated.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'ACCESS_CODE_ROTATED',
      targetType: 'STUDENT',
      targetId: updated[0].competitionId,
    });

    return res.json({
      competitionId: updated[0].competitionId,
      fullName: updated[0].fullName,
      accessCode: plainCode,
    });
  } catch (err) {
    console.error('Reset access code error:', err);
    return res.status(500).json({ error: 'Could not regenerate access code.' });
  }
});

// Super Admin: Set custom access code inline for an official student
adminRouter.post('/students/:id/set-code', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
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
      .update(students)
      .set({
        accessCodeHash: hashAccessCode(finalCode),
        accessCodeEnc: encryptAccessCode(finalCode),
      })
      .where(eq(students.id, id))
      .returning();

    if (!updated.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    if (req.body?.revokeSession) {
      await pauseStudentStopwatch(id, new Date());
      await db
        .update(sessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(sessions.studentId, id), ne(sessions.status, 'COMPLETED')));
      realtimeHub.sendSessionCommand(id, {
        action: 'KICK',
        reason: 'Your access code was updated by an Administrator. Sign in again with your new code.',
      });
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: useRandom ? 'ACCESS_CODE_ROTATED' : 'ACCESS_CODE_CUSTOM_SET',
      targetType: 'STUDENT',
      targetId: updated[0].competitionId,
      details: { revokedSession: Boolean(req.body?.revokeSession) },
    });

    return res.json({
      id: updated[0].id,
      competitionId: updated[0].competitionId,
      fullName: updated[0].fullName,
      accessCode: finalCode,
    });
  } catch (err) {
    console.error('Set custom access code error:', err);
    return res.status(500).json({ error: 'Failed to update access code.' });
  }
});

// Super Admin: Bulk power actions for selected students (or an entire batch)
adminRouter.post('/students/bulk-action', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const action = String(req.body?.action ?? '').trim().toUpperCase();
    let targetIds = parseValidIdArray(req.body?.studentIds, 500);

    // Optional: target an entire batch directly if batchScopeId is passed and studentIds is empty
    if (targetIds.length === 0 && req.body?.batchScopeId) {
      const scopeBatchId = Number(req.body.batchScopeId);
      if (Number.isInteger(scopeBatchId) && scopeBatchId > 0) {
        const batchStudents = await db
          .select({ id: students.id })
          .from(students)
          .where(eq(students.batchId, scopeBatchId))
          .orderBy(asc(students.competitionId));
        targetIds = batchStudents.map((s) => s.id);
      }
    }

    if (targetIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one student to run a bulk action.' });
    }

    const foundStudents = await db
      .select()
      .from(students)
      .where(inArray(students.id, targetIds))
      .orderBy(asc(students.competitionId));

    if (foundStudents.length === 0) {
      return res.status(404).json({ error: 'No matching students found.' });
    }

    const foundIds = foundStudents.map((s) => s.id);
    const now = new Date();

    if (action === 'ROTATE_CODES') {
      const updatedCodes: Array<{ id: number; competitionId: string; accessCode: string }> = [];
      await db.transaction(async (tx) => {
        for (const st of foundStudents) {
          const code = generateReadableAccessCode();
          await tx
            .update(students)
            .set({
              accessCodeHash: hashAccessCode(code),
              accessCodeEnc: encryptAccessCode(code),
            })
            .where(eq(students.id, st.id));
          updatedCodes.push({ id: st.id, competitionId: st.competitionId, accessCode: code });
        }
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'STUDENTS_BULK_CODES_ROTATED',
        targetType: 'STUDENT',
        targetId: 'BULK',
        details: { count: updatedCodes.length },
      });

      return res.json({
        ok: true,
        affectedCount: updatedCodes.length,
        message: `Generated fresh access codes for ${updatedCodes.length} student${updatedCodes.length === 1 ? '' : 's'}.`,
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
          req.body?.prefix ?? 'MVA',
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
            .update(students)
            .set({
              accessCodeHash: hashAccessCode(code),
              accessCodeEnc: encryptAccessCode(code),
            })
            .where(eq(students.id, foundStudents[i].id));
        }
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'STUDENTS_BULK_CODES_CUSTOM',
        targetType: 'STUDENT',
        targetId: 'BULK',
        details: {
          count: foundStudents.length,
          mode,
          ...(mode === 'PATTERN' ? { prefix: String(req.body?.prefix ?? '').toUpperCase() } : {}),
        },
      });

      return res.json({
        ok: true,
        affectedCount: foundStudents.length,
        message:
          mode === 'EXACT'
            ? `Updated custom access code for ${foundStudents.length} student${foundStudents.length === 1 ? '' : 's'}.`
            : `Assigned sequential access codes (${assignedCodes[0]} → ${assignedCodes[assignedCodes.length - 1]}) to ${foundStudents.length} students.`,
      });
    }

    if (action === 'ASSIGN_BATCH') {
      const rawTargetBatch = req.body?.targetBatchId;
      let targetBatchId: number | null = null;
      let targetBatchCode = 'UNASSIGNED';

      if (rawTargetBatch !== null && rawTargetBatch !== '' && rawTargetBatch !== undefined) {
        const parsed = Number(rawTargetBatch);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          return res.status(400).json({ error: 'Invalid target batch ID.' });
        }
        const batchRows = await db.select().from(batches).where(eq(batches.id, parsed)).limit(1);
        if (!batchRows.length) {
          return res.status(404).json({ error: 'Target batch not found.' });
        }
        targetBatchId = parsed;
        targetBatchCode = batchRows[0].batchCode;
      }

      await db.transaction(async (tx) => {
        await tx.update(students).set({ batchId: targetBatchId }).where(inArray(students.id, foundIds));
        if (targetBatchId !== null) {
          await tx
            .update(playerProgress)
            .set({ batchId: targetBatchId })
            .where(inArray(playerProgress.studentId, foundIds));
        }
      });

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'STUDENTS_BULK_BATCH_ASSIGNED',
        targetType: 'BATCH',
        targetId: targetBatchCode,
        details: { count: foundIds.length, targetBatchId },
      });

      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `Assigned ${foundIds.length} student${foundIds.length === 1 ? '' : 's'} to ${targetBatchCode}.`,
      });
    }

    if (action === 'SET_ACTIVE') {
      const isActive = Boolean(req.body?.isActive);
      await db.update(students).set({ isActive }).where(inArray(students.id, foundIds));

      if (!isActive) {
        for (const sid of foundIds) {
          await pauseStudentStopwatch(sid, now);
        }
        await db
          .update(sessions)
          .set({ status: 'REVOKED', connected: false })
          .where(and(inArray(sessions.studentId, foundIds), ne(sessions.status, 'COMPLETED')));
        for (const sid of foundIds) {
          realtimeHub.sendSessionCommand(sid, {
            action: 'KICK',
            reason: 'Your account was deactivated by an Administrator.',
          });
        }
      }

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: isActive ? 'STUDENTS_BULK_ENABLED' : 'STUDENTS_BULK_DISABLED',
        targetType: 'STUDENT',
        targetId: 'BULK',
        details: { count: foundIds.length, isActive },
      });

      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `${isActive ? 'Enabled' : 'Disabled'} ${foundIds.length} student account${foundIds.length === 1 ? '' : 's'}.`,
      });
    }

    if (action === 'RECOVER_SESSIONS') {
      for (const sid of foundIds) {
        await pauseStudentStopwatch(sid, now);
      }
      await db
        .update(sessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(inArray(sessions.studentId, foundIds), ne(sessions.status, 'COMPLETED')));
      for (const sid of foundIds) {
        realtimeHub.sendSessionCommand(sid, {
          action: 'KICK',
          reason: 'An Administrator unlocked your session. You may sign in again immediately.',
        });
      }

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'STUDENTS_BULK_SESSIONS_RECOVERED',
        targetType: 'STUDENT',
        targetId: 'BULK',
        details: { count: foundIds.length },
      });

      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `Unlocked workstation sessions for ${foundIds.length} student${foundIds.length === 1 ? '' : 's'}.`,
      });
    }

    if (action === 'UNLOCK_PROCTOR') {
      await db
        .update(playerProgress)
        .set({
          proctorLocked: false,
          proctorWarningsCount: 0,
          proctorLockedAt: null,
          proctorLastViolation: null,
          updatedAt: now,
        })
        .where(inArray(playerProgress.studentId, foundIds));

      for (const sid of foundIds) {
        realtimeHub.sendSessionCommand(sid, {
          action: 'SYNC',
          reason: 'An Administrator unlocked your proctoring hold and reset warnings.',
        });
      }

      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'STUDENTS_BULK_PROCTOR_UNLOCKED',
        targetType: 'STUDENT',
        targetId: 'BULK',
        details: { count: foundIds.length },
      });

      return res.json({
        ok: true,
        affectedCount: foundIds.length,
        message: `Cleared proctoring lockouts & warnings for ${foundIds.length} student${foundIds.length === 1 ? '' : 's'}.`,
      });
    }

    return res.status(400).json({ error: 'Unsupported bulk student action.' });
  } catch (err) {
    console.error('Bulk student action error:', err);
    return res.status(500).json({ error: 'Failed to execute bulk student action.' });
  }
});

// Super Admin: Export Official Student Credentials & Access Codes CSV
adminRouter.get('/students/export.csv', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const filterBatchId = req.query.batchId ? Number(req.query.batchId) : null;
    const filterClass = req.query.className ? String(req.query.className).trim() : '';

    const [allStudents, allBatches] = await Promise.all([
      db.select().from(students).orderBy(asc(students.competitionId)),
      db.select().from(batches),
    ]);
    const batchMap = new Map(allBatches.map((b) => [b.id, b.batchCode]));

    const filtered = allStudents.filter((s) => {
      if (filterBatchId && Number.isInteger(filterBatchId) && s.batchId !== filterBatchId) {
        return false;
      }
      if (filterClass && s.className !== filterClass) {
        return false;
      }
      return true;
    });

    const rows = filtered.map((s) => {
      let code = '';
      if (s.accessCodeEnc) {
        try {
          code = decryptAccessCode(s.accessCodeEnc) || '';
        } catch {
          code = '';
        }
      }
      return [
        s.competitionId,
        s.fullName,
        s.className,
        s.section,
        (s.batchId != null ? batchMap.get(s.batchId) : '') || 'UNASSIGNED',
        s.isActive ? 'ACTIVE' : 'DISABLED',
        code,
      ];
    });

    const csv = buildCsv(
      ['Competition ID', 'Full Name', 'Class', 'Section', 'Batch', 'Status', 'Access Code'],
      rows
    );

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'STUDENTS_CREDENTIALS_EXPORTED',
      targetType: 'STUDENT',
      targetId: 'CSV',
      details: { count: rows.length, filterBatchId, filterClass },
    });

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chronosphere-official-credentials.csv"');
    return res.send(csv);
  } catch (err) {
    console.error('Official credentials CSV export error:', err);
    return res.status(500).json({ error: 'Failed to export student credentials CSV.' });
  }
});

adminRouter.post('/students/:id/toggle-active', async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }
    const rows = await db.select().from(students).where(eq(students.id, id)).limit(1);
    if (!rows.length) return res.status(404).json({ error: 'Student not found.' });
    const nextActive = !rows[0].isActive;
    await db.update(students).set({ isActive: nextActive }).where(eq(students.id, id));
    if (!nextActive) {
      await pauseStudentStopwatch(id, new Date());
      await db
        .update(sessions)
        .set({ status: 'REVOKED', connected: false })
        .where(and(eq(sessions.studentId, id), inArray(sessions.status, ['ACTIVE', 'WAITING'])));
      realtimeHub.sendSessionCommand(id, {
        action: 'KICK',
        reason: 'Your account has been deactivated by an administrator.',
      });
    }
    return res.json({ id, isActive: nextActive });
  } catch (err) {
    console.error('Toggle active error:', err);
    return res.status(500).json({ error: 'Failed to update student activation.' });
  }
});

adminRouter.post('/students/:id/recover-session', async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }
    const found = await db.select().from(students).where(eq(students.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    // Pause stopwatch and clear workstation locks while keeping 100% of game progress intact
    await pauseStudentStopwatch(id, new Date());
    await db
      .update(sessions)
      .set({ status: 'REVOKED', connected: false })
      .where(and(eq(sessions.studentId, id), ne(sessions.status, 'COMPLETED')));

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'SESSION_RECOVERY_AUTHORIZED',
      targetType: 'STUDENT',
      targetId: found[0].competitionId,
    });

    realtimeHub.broadcastAdminEvent('student:recovered', {
      studentId: id,
      competitionId: found[0].competitionId,
    });

    return res.json({
      ok: true,
      competitionId: found[0].competitionId,
      fullName: found[0].fullName,
      accessCode: decryptAccessCode(found[0].accessCodeEnc),
      message: `Session unlocked for ${found[0].fullName} (${found[0].competitionId}). They can sign back in immediately on any workstation without losing progress.`,
    });
  } catch (err) {
    console.error('Recover session error:', err);
    return res.status(500).json({ error: 'Session recovery failed.' });
  }
});

adminRouter.get('/monitor', async (req: AdminAuthRequest, res) => {
  try {
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const [allStudents, allProgress, allSessions, allBatches] = await Promise.all([
      db.select().from(students).orderBy(asc(students.competitionId)),
      db.select().from(playerProgress),
      db.select().from(sessions).orderBy(desc(sessions.createdAt)),
      db.select().from(batches),
    ]);

    const progMap = new Map(allProgress.map((p) => [p.studentId, p]));
    const batchMap = new Map(allBatches.map((b) => [b.id, b]));
    const latestSessionMap = new Map<number, typeof allSessions[number]>();
    for (const sess of allSessions) {
      if (!latestSessionMap.has(sess.studentId)) {
        latestSessionMap.set(sess.studentId, sess);
      }
    }

    const now = Date.now();
    const list = allStudents
      .filter((st) => (!batchId ? true : st.batchId === batchId))
      .map((st) => {
        const prog = progMap.get(st.id);
        const sess = latestSessionMap.get(st.id);
        const batch = st.batchId ? batchMap.get(st.batchId) : null;
        const heartbeatAgeSec = sess ? Math.max(0, Math.round((now - sess.lastHeartbeatAt.getTime()) / 1000)) : null;
        const online = Boolean(
          sess && sess.connected && (sess.status === 'ACTIVE' || sess.status === 'WAITING') && (heartbeatAgeSec ?? 999) < 90
        );
        const elapsedMs = computeStudentLiveElapsedMs(prog, now);

        const connState = online ? 'ONLINE' : sess ? 'OFFLINE' : 'NOT_LOGGED_IN';
        return {
          studentId: st.id,
          competitionId: st.competitionId,
          fullName: st.fullName,
          className: st.className,
          section: st.section,
          batchId: st.batchId,
          batchCode: batch?.batchCode || 'UNASSIGNED',
          accessCode: decryptAccessCode(st.accessCodeEnc),
          currentChapter: prog?.currentChapter ?? 1,
          currentSector: prog?.currentSector ?? 'SECTOR_1_ENGINEERING',
          completedChallenges: prog?.completedChallengesCount ?? 0,
          correctChallenges: prog?.correctChallengesCount ?? 0,
          incorrectChallenges: prog?.incorrectChallengesCount ?? 0,
          incorrectSubmissions: prog?.incorrectSubmissionsCount ?? 0,
          totalChallenges: 100,
          connectionState: connState,
          connectionStatus: connState,
          sessionStatus: sess?.status || 'NOT_STARTED',
          lastHeartbeatAt: sess?.lastHeartbeatAt ? sess.lastHeartbeatAt.toISOString() : null,
          heartbeatAgeSec,
          elapsedMs,
          isTimerRunning: Boolean(prog?.activeTimerStartedAt && !prog?.completedGameAt),
          startedPlayingAt: prog?.startedPlayingAt ? prog.startedPlayingAt.toISOString() : null,
          completedGameAt: prog?.completedGameAt ? prog.completedGameAt.toISOString() : null,
          proctorWarningsCount: prog?.proctorWarningsCount ?? 0,
          proctorLocked: Boolean(prog?.proctorLocked),
          proctorLockedAt: prog?.proctorLockedAt ? prog.proctorLockedAt.toISOString() : null,
          proctorLastViolation: prog?.proctorLastViolation ?? null,
        };
      });

    return res.json({ participants: list, serverNow: new Date(now).toISOString(), serverNowMs: now });
  } catch (err) {
    console.error('Monitor error:', err);
    return res.status(500).json({ error: 'Failed to load live monitor.' });
  }
});

adminRouter.get('/monitor/export.csv', async (req: AdminAuthRequest, res) => {
  try {
    const rawBatchId = req.query.batchId ? Number(req.query.batchId) : NaN;
    const batchId = Number.isInteger(rawBatchId) && rawBatchId > 0 ? rawBatchId : null;

    const [allStudents, allProgress, allSessions, allBatches, allResults] = await Promise.all([
      db.select().from(students).orderBy(asc(students.competitionId)),
      db.select().from(playerProgress),
      db.select().from(sessions).orderBy(desc(sessions.createdAt)),
      db.select().from(batches),
      db.select().from(competitionResults),
    ]);

    const progMap = new Map(allProgress.map((p) => [p.studentId, p]));
    const batchMap = new Map(allBatches.map((b) => [b.id, b]));
    const resMap = new Map(allResults.map((r) => [r.studentId, r]));
    const latestSessionMap = new Map<number, typeof allSessions[number]>();
    for (const sess of allSessions) {
      if (!latestSessionMap.has(sess.studentId)) {
        latestSessionMap.set(sess.studentId, sess);
      }
    }

    const now = Date.now();
    const ranked = allStudents
      .filter((st) => (!batchId ? true : st.batchId === batchId))
      .map((st) => {
        const prog = progMap.get(st.id);
        const sess = latestSessionMap.get(st.id);
        const batch = st.batchId ? batchMap.get(st.batchId) : null;
        const result = resMap.get(st.id);

        const heartbeatAgeSec = sess ? Math.max(0, Math.round((now - sess.lastHeartbeatAt.getTime()) / 1000)) : null;
        const online = Boolean(
          sess && sess.connected && (sess.status === 'ACTIVE' || sess.status === 'WAITING') && (heartbeatAgeSec ?? 999) < 90
        );
        const connState = online ? 'ONLINE' : sess ? 'OFFLINE' : 'NOT_LOGGED_IN';

        const correctChallenges = result?.correctChallenges ?? prog?.correctChallengesCount ?? 0;
        const incorrectChallenges = result?.incorrectChallenges ?? prog?.incorrectChallengesCount ?? 0;
        const completedChallenges = result?.completedChallenges ?? prog?.completedChallengesCount ?? 0;
        const incorrectSubmissions = result?.incorrectSubmissions ?? prog?.incorrectSubmissionsCount ?? 0;
        const elapsedMs = result ? result.officialElapsedMs : computeStudentLiveElapsedMs(prog, now);
        const timerStatus = getTimerStatusLabel(prog, Boolean(result));
        const hasActivity = Boolean(result || prog?.startedPlayingAt || completedChallenges > 0);

        return {
          competitionId: st.competitionId,
          fullName: st.fullName,
          className: st.className,
          section: st.section,
          batchCode: batch?.batchCode || 'UNASSIGNED',
          currentChapter: prog?.currentChapter ?? 1,
          currentSector: prog?.currentSector ?? 'SECTOR_1_ENGINEERING',
          correctChallenges,
          incorrectChallenges,
          completedChallenges,
          incorrectSubmissions,
          minigameBonusPoints: prog?.minigameBonusPoints ?? 0,
          elapsedMs,
          timerStatus,
          hasActivity,
          startedPlayingAt: prog?.startedPlayingAt ? prog.startedPlayingAt.toISOString() : '',
          completedGameAt: prog?.completedGameAt
            ? prog.completedGameAt.toISOString()
            : result?.recordedAt
              ? result.recordedAt.toISOString()
              : '',
          connectionState: connState,
          sessionStatus: sess?.status || 'NOT_STARTED',
          lastHeartbeatAt: sess?.lastHeartbeatAt ? sess.lastHeartbeatAt.toISOString() : '',
          proctorWarningsCount: prog?.proctorWarningsCount ?? 0,
          proctorLocked: prog?.proctorLocked ? 'YES' : 'NO',
          proctorLastViolation: prog?.proctorLastViolation ?? '',
        };
      })
      .sort((a, b) => {
        if (b.correctChallenges !== a.correctChallenges) return b.correctChallenges - a.correctChallenges;
        if (b.completedChallenges !== a.completedChallenges) return b.completedChallenges - a.completedChallenges;
        if (a.hasActivity !== b.hasActivity) return a.hasActivity ? -1 : 1;
        if (a.elapsedMs !== b.elapsedMs) return a.elapsedMs - b.elapsedMs;
        if (a.incorrectSubmissions !== b.incorrectSubmissions) return a.incorrectSubmissions - b.incorrectSubmissions;
        return a.competitionId.localeCompare(b.competitionId);
      });

    const csv = buildCsv(
      [
        'Rank',
        'Competition ID',
        'Student Name',
        'Class',
        'Section',
        'Batch',
        'Current Chapter',
        'Current Sector',
        'Correct (/100)',
        'Incorrect (/100)',
        'Total Resolved',
        'Wrong Attempts',
        'Minigame Bonus',
        'Elapsed Time (HH:MM:SS)',
        'Elapsed Seconds',
        'Timer Status',
        'Started At (UTC)',
        'Completed At (UTC)',
        'Connection State',
        'Session Status',
        'Last Heartbeat (UTC)',
        'Proctor Warnings',
        'Proctor Locked',
        'Last Proctor Violation',
      ],
      ranked.map((r, idx) => [
        idx + 1,
        r.competitionId,
        r.fullName,
        r.className,
        r.section,
        r.batchCode,
        r.currentChapter,
        r.currentSector,
        r.correctChallenges,
        r.incorrectChallenges,
        r.completedChallenges,
        r.incorrectSubmissions,
        r.minigameBonusPoints,
        formatElapsedHms(r.elapsedMs),
        Math.round(r.elapsedMs / 1000),
        r.timerStatus,
        r.startedPlayingAt,
        r.completedGameAt,
        r.connectionState,
        r.sessionStatus,
        r.lastHeartbeatAt,
        r.proctorWarningsCount,
        r.proctorLocked,
        r.proctorLastViolation,
      ])
    );

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'EXPORT_MONITOR_LEADERBOARD_CSV',
      targetType: 'MONITOR',
      targetId: batchId ? `BATCH_${batchId}` : 'ALL_BATCHES',
      details: { rowCount: ranked.length, batchId },
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chronosphere-live-leaderboard-timing.csv"');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(csv);
  } catch (err) {
    console.error('Monitor leaderboard CSV export error:', err);
    return res.status(500).json({ error: 'Failed to export live leaderboard CSV.' });
  }
});

adminRouter.get('/results', async (req: AdminAuthRequest, res) => {
  try {
    const batchId = req.query.batchId ? Number(req.query.batchId) : undefined;
    const className = req.query.className ? String(req.query.className) : undefined;

    const results = await fetchEnrichedResults({ batchId, className });
    const allResults = await fetchEnrichedResults();
    const rankingSummary = computeOfficialRankings(
      allResults.map((r) => ({
        studentId: r.studentId,
        batchId: r.batchId,
        correctChallenges: r.correctChallenges,
        officialElapsedMs: r.officialElapsedMs,
        incorrectSubmissions: r.incorrectSubmissions,
        isValidCompletion: r.isValidCompletion,
        completedBeforeDeadline: r.completedBeforeDeadline,
      }))
    );

    return res.json({
      results,
      qualifierTarget: TOTAL_QUALIFIER_TARGET,
      qualifiersPerBatch: QUALIFIERS_PER_BATCH,
      qualifiedCount: rankingSummary.qualifiedCount,
      totalValidCompletions: rankingSummary.totalValidCompletions,
      shortageCount: rankingSummary.shortageCount,
    });
  } catch (err) {
    console.error('Results error:', err);
    return res.status(500).json({ error: 'Failed to load competition results.' });
  }
});

adminRouter.get('/leaderboard', async (req: AdminAuthRequest, res) => {
  try {
    const modeSnapshot = await getActiveGameMode(true);
    const requestedEdition = String(req.query.edition || 'AUTO').trim().toUpperCase();
    const edition: LeaderboardEdition =
      requestedEdition === 'MOCK'
        ? 'MOCK'
        : requestedEdition === 'REAL'
          ? 'REAL'
          : modeSnapshot.mode;

    const rawBatchId = req.query.batchId ? Number(req.query.batchId) : NaN;
    const filterBatchId = Number.isInteger(rawBatchId) && rawBatchId > 0 ? rawBatchId : null;
    const filterClassName = req.query.className ? String(req.query.className).trim() : '';
    const includeIdleParam = String(req.query.includeIdle ?? '1').trim().toLowerCase();
    const includeIdle = includeIdleParam !== '0' && includeIdleParam !== 'false';

    const nowMs = Date.now();
    const totalChallenges = edition === 'MOCK' ? MOCK_TOTAL_CHALLENGES : TOTAL_CHALLENGES;

    let candidates: RawLeaderboardCandidate[] = [];
    let batchOptions: LeaderboardBatchOption[] = [];
    let classOptions: string[] = [];

    if (edition === 'MOCK') {
      await ensureMockSeeded();
      const [allBatches, allStudents, allSessions, allProgress, allCompletions, allResults] =
        await withDbRetry(() =>
          Promise.all([
            db.select().from(mockBatches).orderBy(desc(mockBatches.createdAt)),
            db.select().from(mockStudents).orderBy(asc(mockStudents.mockId)),
            db.select().from(mockSessions).orderBy(desc(mockSessions.createdAt)),
            db.select().from(mockPlayerProgress),
            db.select().from(mockChallengeCompletions),
            db.select().from(mockResults),
          ]),
        );

      const batchMap = new Map(allBatches.map((b) => [b.id, b]));
      const progMap = new Map(allProgress.map((p) => [p.studentId, p]));
      const resultMap = new Map(allResults.map((r) => [r.studentId, r]));

      const latestSessionMap = new Map<number, typeof allSessions[number]>();
      for (const sess of allSessions) {
        if (!latestSessionMap.has(sess.studentId)) {
          latestSessionMap.set(sess.studentId, sess);
        }
      }

      const compStatsByStudent = new Map<number, { total: number; correct: number; incorrect: number }>();
      for (const c of allCompletions) {
        const cur = compStatsByStudent.get(c.studentId) || { total: 0, correct: 0, incorrect: 0 };
        cur.total += 1;
        if (c.outcome === 'INCORRECT') cur.incorrect += 1;
        else cur.correct += 1;
        compStatsByStudent.set(c.studentId, cur);
      }

      const classSet = new Set<string>();
      candidates = allStudents.map((st) => {
        if (st.className) classSet.add(st.className);
        const batch = st.batchId !== null ? batchMap.get(st.batchId) : undefined;
        const prog = progMap.get(st.id);
        const sess = latestSessionMap.get(st.id);
        const resRow = resultMap.get(st.id);
        const stats = compStatsByStudent.get(st.id);

        const heartbeatAgeSec = sess
          ? Math.max(0, Math.round((nowMs - sess.lastHeartbeatAt.getTime()) / 1000))
          : null;
        const online = Boolean(
          sess &&
            sess.connected &&
            (sess.status === 'ACTIVE' || sess.status === 'WAITING') &&
            (heartbeatAgeSec ?? 999) < 90
        );

        const completedChallenges =
          resRow?.completedChallenges ?? stats?.total ?? prog?.completedChallengesCount ?? 0;
        const correctChallenges =
          resRow?.correctChallenges ?? stats?.correct ?? prog?.correctChallengesCount ?? 0;
        const incorrectChallenges =
          resRow?.incorrectChallenges ?? stats?.incorrect ?? prog?.incorrectChallengesCount ?? 0;
        const incorrectSubmissions =
          resRow?.incorrectSubmissions ?? prog?.incorrectSubmissionsCount ?? 0;
        const elapsedMs = resRow
          ? resRow.officialElapsedMs
          : computeStudentLiveElapsedMs(prog, nowMs);
        const timerStatus = getTimerStatusLabel(prog, Boolean(resRow));
        const hasActivity = Boolean(
          resRow ||
            prog?.startedPlayingAt ||
            prog?.completedGameAt ||
            completedChallenges > 0 ||
            online
        );

        return {
          studentId: st.id,
          operatorId: st.mockId,
          fullName: st.fullName,
          className: st.className,
          section: st.section,
          batchId: st.batchId ?? null,
          batchCode: batch?.batchCode || 'MOCK',
          batchName: batch?.name || 'Mock Practice Batch',
          batchStatus: batch?.status || 'DRAFT',
          currentChapter: prog?.currentChapter ?? 1,
          currentSector: prog?.currentSector ?? 'MOCK_TRAINING_SECTOR',
          correctChallenges,
          incorrectChallenges,
          completedChallenges,
          totalChallenges: MOCK_TOTAL_CHALLENGES,
          incorrectSubmissions,
          minigameBonusPoints: resRow?.minigameBonusPoints ?? prog?.minigameBonusPoints ?? 0,
          elapsedMs,
          isTimerRunning: Boolean(prog?.activeTimerStartedAt && !prog?.completedGameAt && !resRow),
          timerStatus,
          online,
          startedPlayingAt: prog?.startedPlayingAt ? prog.startedPlayingAt.toISOString() : null,
          completedGameAt: prog?.completedGameAt
            ? prog.completedGameAt.toISOString()
            : resRow?.recordedAt
              ? resRow.recordedAt.toISOString()
              : null,
          proctorLocked: Boolean(prog?.proctorLocked),
          hasActivity,
        };
      });

      classOptions = Array.from(classSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      batchOptions = allBatches.map((b) => {
        const inBatch = candidates.filter((c) => c.batchId === b.id);
        return {
          id: b.id,
          batchCode: b.batchCode,
          name: b.name,
          status: b.status,
          studentCount: inBatch.length,
          onlineCount: inBatch.filter((c) => c.online).length,
          completedCount: inBatch.filter((c) => c.timerStatus === 'FINAL').length,
        };
      });
    } else {
      const [allBatches, allStudents, allSessions, allProgress, allResults] =
        await withDbRetry(() =>
          Promise.all([
            db.select().from(batches).orderBy(desc(batches.createdAt)),
            db.select().from(students).orderBy(asc(students.competitionId)),
            db.select().from(sessions).orderBy(desc(sessions.createdAt)),
            db.select().from(playerProgress),
            db.select().from(competitionResults),
          ]),
        );

      const batchMap = new Map(allBatches.map((b) => [b.id, b]));
      const progMap = new Map(allProgress.map((p) => [p.studentId, p]));
      const resMap = new Map(allResults.map((r) => [r.studentId, r]));

      const latestSessionMap = new Map<number, typeof allSessions[number]>();
      for (const sess of allSessions) {
        if (!latestSessionMap.has(sess.studentId)) {
          latestSessionMap.set(sess.studentId, sess);
        }
      }

      const classSet = new Set<string>();
      candidates = allStudents.map((st) => {
        if (st.className) classSet.add(st.className);
        const batch = st.batchId !== null ? batchMap.get(st.batchId) : undefined;
        const prog = progMap.get(st.id);
        const sess = latestSessionMap.get(st.id);
        const result = resMap.get(st.id);

        const heartbeatAgeSec = sess
          ? Math.max(0, Math.round((nowMs - sess.lastHeartbeatAt.getTime()) / 1000))
          : null;
        const online = Boolean(
          sess &&
            sess.connected &&
            (sess.status === 'ACTIVE' || sess.status === 'WAITING') &&
            (heartbeatAgeSec ?? 999) < 90
        );

        const correctChallenges = result?.correctChallenges ?? prog?.correctChallengesCount ?? 0;
        const incorrectChallenges = result?.incorrectChallenges ?? prog?.incorrectChallengesCount ?? 0;
        const completedChallenges = result?.completedChallenges ?? prog?.completedChallengesCount ?? 0;
        const incorrectSubmissions = result?.incorrectSubmissions ?? prog?.incorrectSubmissionsCount ?? 0;
        const elapsedMs = result
          ? result.officialElapsedMs
          : computeStudentLiveElapsedMs(prog, nowMs);
        const timerStatus = getTimerStatusLabel(prog, Boolean(result));
        const hasActivity = Boolean(
          result ||
            prog?.startedPlayingAt ||
            prog?.completedGameAt ||
            completedChallenges > 0 ||
            online
        );

        return {
          studentId: st.id,
          operatorId: st.competitionId,
          fullName: st.fullName,
          className: st.className,
          section: st.section,
          batchId: st.batchId ?? null,
          batchCode: batch?.batchCode || 'UNASSIGNED',
          batchName: batch?.name || 'Unassigned',
          batchStatus: batch?.status || 'DRAFT',
          currentChapter: prog?.currentChapter ?? 1,
          currentSector: prog?.currentSector ?? 'SECTOR_1_ENGINEERING',
          correctChallenges,
          incorrectChallenges,
          completedChallenges,
          totalChallenges: TOTAL_CHALLENGES,
          incorrectSubmissions,
          minigameBonusPoints: result?.minigameBonusPoints ?? prog?.minigameBonusPoints ?? 0,
          elapsedMs,
          isTimerRunning: Boolean(prog?.activeTimerStartedAt && !prog?.completedGameAt && !result),
          timerStatus,
          online,
          startedPlayingAt: prog?.startedPlayingAt ? prog.startedPlayingAt.toISOString() : null,
          completedGameAt: prog?.completedGameAt
            ? prog.completedGameAt.toISOString()
            : result?.recordedAt
              ? result.recordedAt.toISOString()
              : null,
          proctorLocked: Boolean(prog?.proctorLocked),
          hasActivity,
        };
      });

      classOptions = Array.from(classSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      batchOptions = allBatches.map((b) => {
        const inBatch = candidates.filter((c) => c.batchId === b.id);
        return {
          id: b.id,
          batchCode: b.batchCode,
          name: b.name,
          status: b.status,
          studentCount: inBatch.length,
          onlineCount: inBatch.filter((c) => c.online).length,
          completedCount: inBatch.filter((c) => c.timerStatus === 'FINAL').length,
        };
      });
    }

    const { entries, summary } = buildLeaderboardResult({
      candidates,
      edition,
      filterBatchId,
      filterClassName: filterClassName || null,
      includeIdle,
    });

    const payload: LeaderboardSnapshot = {
      edition,
      activeSystemMode: modeSnapshot.mode,
      totalChallenges,
      qualifiersPerBatch: QUALIFIERS_PER_BATCH,
      batches: batchOptions,
      classes: classOptions,
      summary,
      entries,
      serverNowMs: nowMs,
    };

    res.setHeader('Cache-Control', 'no-store');
    return res.json(payload);
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting.' });
    }
    console.error('Admin leaderboard error:', err);
    return res.status(500).json({ error: 'Failed to load live leaderboard.' });
  }
});

adminRouter.get('/batch-performance', async (_req: AdminAuthRequest, res) => {
  try {
    const [allBatches, allStudents, allProgress, allResults] = await Promise.all([
      db.select().from(batches).orderBy(desc(batches.closedAt), desc(batches.startedAt), desc(batches.createdAt)),
      db.select().from(students),
      db.select().from(playerProgress),
      db.select().from(competitionResults),
    ]);

    const progByStudent = new Map(allProgress.map((p) => [p.studentId, p]));
    const resultByStudent = new Map(allResults.map((r) => [r.studentId, r]));
    const nowMs = Date.now();

    interface GroupBucket {
      batchId: number;
      batchCode: string;
      batchName: string;
      batchStatus: string;
      isPreviousBatch: boolean;
      startedAt: string | null;
      closedAt: string | null;
      className: string;
      section: string;
      groupLabel: string;
      totalStudents: number;
      participatedCount: number;
      completedCount: number;
      scoreSum: number;
      resolvedSum: number;
      timeSumMs: number;
      timeSamples: number;
      fastestTimeMs: number | null;
    }

    const batchMap = new Map(allBatches.map((b) => [b.id, b]));
    const buckets = new Map<string, GroupBucket>();

    for (const st of allStudents) {
      if (!st.batchId) continue;
      const batch = batchMap.get(st.batchId);
      if (!batch) continue;

      const sec = (st.section || 'A').trim().toUpperCase();
      const cls = (st.className || '10').trim();
      const key = `${batch.id}::${cls}::${sec}`;

      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          batchId: batch.id,
          batchCode: batch.batchCode,
          batchName: batch.name,
          batchStatus: batch.status,
          isPreviousBatch: batch.status === 'CLOSED' || Boolean(batch.closedAt),
          startedAt: batch.startedAt ? batch.startedAt.toISOString() : null,
          closedAt: batch.closedAt ? batch.closedAt.toISOString() : null,
          className: cls,
          section: sec,
          groupLabel: `Class ${cls} · Sec ${sec}`,
          totalStudents: 0,
          participatedCount: 0,
          completedCount: 0,
          scoreSum: 0,
          resolvedSum: 0,
          timeSumMs: 0,
          timeSamples: 0,
          fastestTimeMs: null,
        };
        buckets.set(key, bucket);
      }

      bucket.totalStudents += 1;

      const result = resultByStudent.get(st.id);
      const prog = progByStudent.get(st.id);

      const correct = result?.correctChallenges ?? prog?.correctChallengesCount ?? 0;
      const resolved = result?.completedChallenges ?? prog?.completedChallengesCount ?? 0;
      const hasParticipated = Boolean(result || (prog && (prog.completedChallengesCount > 0 || prog.startedPlayingAt)));

      if (hasParticipated) {
        bucket.participatedCount += 1;
        bucket.scoreSum += correct;
        bucket.resolvedSum += resolved;
      }

      if (result?.isValidCompletion || resolved >= 100) {
        bucket.completedCount += 1;
      }

      let elapsedMs: number | null = null;
      if (result && result.officialElapsedMs > 0) {
        elapsedMs = result.officialElapsedMs;
      } else if (hasParticipated && prog) {
        const liveMs = computeStudentLiveElapsedMs(prog, nowMs);
        if (liveMs > 0) {
          elapsedMs = liveMs;
        }
      }

      if (elapsedMs !== null && elapsedMs >= 0) {
        bucket.timeSumMs += elapsedMs;
        bucket.timeSamples += 1;
        if (bucket.fastestTimeMs === null || elapsedMs < bucket.fastestTimeMs) {
          bucket.fastestTimeMs = elapsedMs;
        }
      }
    }

    const groups = Array.from(buckets.values())
      .map((b) => {
        const avgScore = b.participatedCount > 0 ? Number((b.scoreSum / b.participatedCount).toFixed(1)) : null;
        const avgResolved = b.participatedCount > 0 ? Number((b.resolvedSum / b.participatedCount).toFixed(1)) : null;
        const avgAccuracyPct =
          b.resolvedSum > 0 ? Math.round((b.scoreSum / b.resolvedSum) * 100) : null;
        const avgTimeMs = b.timeSamples > 0 ? Math.round(b.timeSumMs / b.timeSamples) : null;

        return {
          batchId: b.batchId,
          batchCode: b.batchCode,
          batchName: b.batchName,
          batchStatus: b.batchStatus,
          isPreviousBatch: b.isPreviousBatch,
          startedAt: b.startedAt,
          closedAt: b.closedAt,
          className: b.className,
          section: b.section,
          groupLabel: b.groupLabel,
          totalStudents: b.totalStudents,
          participatedCount: b.participatedCount,
          completedCount: b.completedCount,
          avgScore,
          avgResolved,
          avgAccuracyPct,
          avgTimeMs,
          fastestTimeMs: b.fastestTimeMs,
        };
      })
      .sort((a, b) => {
        if (a.isPreviousBatch !== b.isPreviousBatch) return a.isPreviousBatch ? -1 : 1;
        if (a.batchCode !== b.batchCode) return b.batchCode.localeCompare(a.batchCode);
        if (a.className !== b.className) return Number(a.className) - Number(b.className);
        return a.section.localeCompare(b.section);
      });

    return res.json({ groups });
  } catch (err) {
    console.error('Batch performance error:', err);
    return res.status(500).json({ error: 'Failed to load batch performance analytics.' });
  }
});

adminRouter.post('/results/approve', async (req: AdminAuthRequest, res) => {
  try {
    const summary = await approveCompetitionQualifiers(req.adminUser!.id);
    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'QUALIFIERS_APPROVED',
      targetType: 'COMPETITION',
      targetId: 'PHASE_ONE',
      details: summary,
    });
    return res.json(summary);
  } catch (err) {
    console.error('Approve results error:', err);
    return res.status(500).json({ error: 'Failed to approve official rankings.' });
  }
});

adminRouter.get('/results/export.csv', async (req: AdminAuthRequest, res) => {
  try {
    const rawBatchId = req.query.batchId ? Number(req.query.batchId) : NaN;
    const batchId = Number.isInteger(rawBatchId) && rawBatchId > 0 ? rawBatchId : undefined;
    const className = req.query.className ? String(req.query.className).trim() || undefined : undefined;
    const rows = await fetchEnrichedResults({ batchId, className });

    const csv = buildCsv(
      [
        'Overall Rank',
        'Batch Rank',
        'Competition ID',
        'Student Name',
        'Class',
        'Section',
        'Batch',
        'Correct (/100)',
        'Incorrect (/100)',
        'Total Resolved',
        'Wrong Attempts',
        'Minigame Bonus',
        'Official Elapsed (HH:MM:SS)',
        'Elapsed Seconds',
        'Timer Status',
        'Started At (UTC)',
        'Completed At (UTC)',
        'Recorded At (UTC)',
        'Valid Completion',
        'Before Deadline',
        'Proctor Warnings',
        'Proctor Locked',
        'Status',
        'Standing Approved',
      ],
      rows.map((r, idx) => [
        r.rankPosition ?? idx + 1,
        r.batchRank ?? '—',
        r.competitionId,
        r.fullName,
        r.className,
        r.section,
        r.batchCode,
        r.correctChallenges,
        r.incorrectChallenges,
        r.completedChallenges,
        r.incorrectSubmissions,
        r.minigameBonusPoints ?? 0,
        formatElapsedHms(r.officialElapsedMs),
        Math.round(r.officialElapsedMs / 1000),
        'FINAL',
        r.startedPlayingAt ? r.startedPlayingAt.toISOString() : '',
        r.completedGameAt ? r.completedGameAt.toISOString() : '',
        r.recordedAt ? r.recordedAt.toISOString() : '',
        r.isValidCompletion ? 'YES' : 'NO',
        r.completedBeforeDeadline ? 'YES' : 'NO',
        r.proctorWarningsCount ?? 0,
        r.proctorLocked ? 'YES' : 'NO',
        r.status,
        r.qualified ? 'APPROVED' : 'RECORDED',
      ])
    );

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'EXPORT_RESULTS_CSV',
      targetType: 'RESULTS',
      targetId: batchId ? `BATCH_${batchId}` : 'ALL_RESULTS',
      details: { rowCount: rows.length, batchId: batchId ?? null, className: className ?? null },
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chronosphere-results-timing.csv"');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(csv);
  } catch (err) {
    console.error('CSV export error:', err);
    return res.status(500).json({ error: 'Failed to export CSV.' });
  }
});

const PROCTOR_AUDIT_ACTIONS = [
  'PROCTOR_WARNING_ISSUED',
  'PROCTOR_WORKSTATION_LOCKED',
  'PROCTOR_WORKSTATION_UNLOCKED',
  'PROCTOR_BULK_UNLOCKED',
  'ADMIN_UNLOCK_PROCTOR',
  'GOD_UNLOCK_PROCTOR',
  'CLI_UNLOCK_PROCTOR',
  'STUDENTS_BULK_PROCTOR_UNLOCKED',
  'MOCK_PROCTOR_WARNING',
  'MOCK_PROCTOR_LOCKED',
  'MOCK_PROCTOR_UNLOCKED',
  'MOCK_PROCTOR_BULK_UNLOCKED',
  'MOCK_PROCTOR_CLEARED',
  'MOCK_XRAY_UNLOCK_PROCTOR',
];

adminRouter.get('/incidents', async (_req: AdminAuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(technicalIncidents)
      .where(ne(technicalIncidents.category, 'PROCTORING'))
      .orderBy(desc(technicalIncidents.createdAt))
      .limit(120);
    const enriched = rows.map((r) => ({
      ...r,
      autoReported: r.reportedByAdminId === null,
    }));
    const openCount = enriched.filter((r) => r.status !== 'RESOLVED').length;
    return res.json({ incidents: enriched, openCount });
  } catch (err) {
    console.error('Incidents error:', err);
    return res.status(500).json({ error: 'Failed to fetch incidents.' });
  }
});

adminRouter.post('/incidents', async (req: AdminAuthRequest, res) => {
  try {
    const rawCat = String(req.body?.category ?? 'WORKSTATION')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '_')
      .slice(0, 64);
    const category = rawCat === 'PROCTORING' ? 'OTHER' : rawCat || 'WORKSTATION';
    const description = String(req.body?.description ?? '').trim().slice(0, 480);
    const rawStudentId = req.body?.studentId ? Number(req.body.studentId) : null;
    const rawBatchId = req.body?.batchId ? Number(req.body.batchId) : null;
    const studentId = rawStudentId !== null && Number.isInteger(rawStudentId) && rawStudentId > 0 ? rawStudentId : null;
    const batchId = rawBatchId !== null && Number.isInteger(rawBatchId) && rawBatchId > 0 ? rawBatchId : null;
    if (!description) {
      return res.status(400).json({ error: 'Incident description is required.' });
    }
    const inserted = await db
      .insert(technicalIncidents)
      .values({
        category,
        description,
        studentId,
        batchId,
        reportedByAdminId: req.adminUser!.id,
        status: 'OPEN',
      })
      .returning();
    return res.status(201).json({ incident: inserted[0] });
  } catch (err) {
    console.error('Create incident error:', err);
    return res.status(500).json({ error: 'Failed to log technical incident.' });
  }
});

adminRouter.post('/incidents/resolve-all', async (req: AdminAuthRequest, res) => {
  try {
    const resolution = String(req.body?.resolution ?? '').trim() || `Bulk resolved by ${req.adminUser!.displayName}`;
    const updated = await db
      .update(technicalIncidents)
      .set({
        resolution,
        status: 'RESOLVED',
        resolvedAt: new Date(),
      })
      .where(
        and(
          ne(technicalIncidents.status, 'RESOLVED'),
          ne(technicalIncidents.category, 'PROCTORING'),
        ),
      )
      .returning({ id: technicalIncidents.id });
    return res.json({ ok: true, resolvedCount: updated.length });
  } catch (err) {
    console.error('Bulk resolve incidents error:', err);
    return res.status(500).json({ error: 'Failed to resolve open incidents.' });
  }
});

adminRouter.patch('/incidents/:id', async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid incident ID.' });
    }
    const resolution = String(req.body?.resolution ?? '').trim();
    const updated = await db
      .update(technicalIncidents)
      .set({
        resolution: resolution || 'Resolved per competition policy',
        status: 'RESOLVED',
        resolvedAt: new Date(),
      })
      .where(eq(technicalIncidents.id, id))
      .returning();
    if (!updated.length) return res.status(404).json({ error: 'Incident not found.' });
    return res.json({ incident: updated[0] });
  } catch (err) {
    console.error('Resolve incident error:', err);
    return res.status(500).json({ error: 'Failed to resolve incident.' });
  }
});

adminRouter.get('/proctor-reports', async (_req: AdminAuthRequest, res) => {
  try {
    const [realProgRows, realStudentsRows, realBatchesRows, mockProgRows, mockStudentsRows, mockBatchesRows, proctorHistory] =
      await Promise.all([
        db
          .select()
          .from(playerProgress)
          .where(or(eq(playerProgress.proctorLocked, true), gt(playerProgress.proctorWarningsCount, 0))),
        db.select().from(students),
        db.select().from(batches),
        db
          .select()
          .from(mockPlayerProgress)
          .where(or(eq(mockPlayerProgress.proctorLocked, true), gt(mockPlayerProgress.proctorWarningsCount, 0))),
        db.select().from(mockStudents),
        db.select().from(mockBatches),
        db
          .select()
          .from(auditLogs)
          .where(inArray(auditLogs.action, PROCTOR_AUDIT_ACTIONS))
          .orderBy(desc(auditLogs.createdAt))
          .limit(80),
      ]);

    const realStudentMap = new Map(realStudentsRows.map((s) => [s.id, s]));
    const realBatchMap = new Map(realBatchesRows.map((b) => [b.id, b]));
    const mockStudentMap = new Map(mockStudentsRows.map((s) => [s.id, s]));
    const mockBatchMap = new Map(mockBatchesRows.map((b) => [b.id, b]));

    interface ProctorReportEntry {
      key: string;
      mode: 'REAL' | 'MOCK';
      studentId: number;
      operatorId: string;
      fullName: string;
      className: string;
      section: string;
      batchCode: string | null;
      warningsCount: number;
      proctorLocked: boolean;
      proctorLockedAt: string | null;
      proctorLastViolation: string | null;
      updatedAt: string;
    }

    const locked: ProctorReportEntry[] = [];
    const warnings: ProctorReportEntry[] = [];

    for (const p of realProgRows) {
      const st = realStudentMap.get(p.studentId);
      if (!st) continue;
      const batch = st.batchId ? realBatchMap.get(st.batchId) : null;
      const entry: ProctorReportEntry = {
        key: `REAL-${st.id}`,
        mode: 'REAL',
        studentId: st.id,
        operatorId: st.competitionId,
        fullName: st.fullName,
        className: st.className,
        section: st.section,
        batchCode: batch?.batchCode ?? null,
        warningsCount: p.proctorWarningsCount ?? 0,
        proctorLocked: Boolean(p.proctorLocked),
        proctorLockedAt: p.proctorLockedAt ? p.proctorLockedAt.toISOString() : null,
        proctorLastViolation: p.proctorLastViolation ?? null,
        updatedAt: p.updatedAt.toISOString(),
      };
      if (entry.proctorLocked) locked.push(entry);
      else if (entry.warningsCount > 0) warnings.push(entry);
    }

    for (const p of mockProgRows) {
      const st = mockStudentMap.get(p.studentId);
      if (!st) continue;
      const batch = st.batchId ? mockBatchMap.get(st.batchId) : null;
      const entry: ProctorReportEntry = {
        key: `MOCK-${st.id}`,
        mode: 'MOCK',
        studentId: st.id,
        operatorId: st.mockId,
        fullName: st.fullName,
        className: st.className,
        section: st.section,
        batchCode: batch?.batchCode ?? null,
        warningsCount: p.proctorWarningsCount ?? 0,
        proctorLocked: Boolean(p.proctorLocked),
        proctorLockedAt: p.proctorLockedAt ? p.proctorLockedAt.toISOString() : null,
        proctorLastViolation: p.proctorLastViolation ?? null,
        updatedAt: p.updatedAt.toISOString(),
      };
      if (entry.proctorLocked) locked.push(entry);
      else if (entry.warningsCount > 0) warnings.push(entry);
    }

    locked.sort((a, b) => Date.parse(b.proctorLockedAt || b.updatedAt) - Date.parse(a.proctorLockedAt || a.updatedAt));
    warnings.sort((a, b) => b.warningsCount - a.warningsCount || Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    return res.json({
      locked,
      warnings,
      history: proctorHistory.map((h) => ({
        id: h.id,
        action: h.action,
        actorType: h.actorType,
        actorId: h.actorId,
        targetType: h.targetType,
        targetId: h.targetId,
        details: h.details,
        createdAt: h.createdAt.toISOString(),
      })),
      counts: {
        lockedTotal: locked.length,
        warningsTotal: warnings.length,
        officialLocked: locked.filter((r) => r.mode === 'REAL').length,
        mockLocked: locked.filter((r) => r.mode === 'MOCK').length,
        officialWarnings: warnings.filter((r) => r.mode === 'REAL').length,
        mockWarnings: warnings.filter((r) => r.mode === 'MOCK').length,
      },
    });
  } catch (err) {
    console.error('Proctor reports error:', err);
    return res.status(500).json({ error: 'Failed to load proctoring warnings & locked workstations.' });
  }
});

adminRouter.post('/proctor-reports/bulk-clear', async (req: AdminAuthRequest, res) => {
  try {
    const rawMode = String(req.body?.mode ?? 'ALL').trim().toUpperCase();
    const mode: 'ALL' | 'REAL' | 'MOCK' =
      rawMode === 'REAL' || rawMode === 'MOCK' ? rawMode : 'ALL';

    const rawScope = String(req.body?.scope ?? 'ALL').trim().toUpperCase();
    const scope: 'ALL' | 'LOCKED' | 'WARNINGS' | 'SELECTED' =
      rawScope === 'LOCKED' || rawScope === 'WARNINGS' || rawScope === 'SELECTED'
        ? rawScope
        : 'ALL';

    const rawBatchId = req.body?.batchId;
    const parsedBatchId =
      rawBatchId !== undefined && rawBatchId !== null && rawBatchId !== ''
        ? Number(rawBatchId)
        : null;
    const batchId =
      parsedBatchId !== null && Number.isInteger(parsedBatchId) && parsedBatchId > 0
        ? parsedBatchId
        : null;

    const officialStudentIds = parseValidIdArray(req.body?.officialStudentIds);
    const mockStudentIds = parseValidIdArray(req.body?.mockStudentIds);

    if (scope === 'SELECTED' && officialStudentIds.length === 0 && mockStudentIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one participant to unlock or clear strikes.' });
    }

    const now = new Date();
    let clearedOfficialIds: number[] = [];
    let clearedMockIds: number[] = [];

    if (mode === 'ALL' || mode === 'REAL') {
      if (scope === 'SELECTED') {
        if (officialStudentIds.length > 0) {
          const updatedRows = await db
            .update(playerProgress)
            .set({
              proctorLocked: false,
              proctorWarningsCount: 0,
              proctorLockedAt: null,
              proctorLastViolation: null,
              updatedAt: now,
            })
            .where(inArray(playerProgress.studentId, officialStudentIds))
            .returning({ studentId: playerProgress.studentId });
          clearedOfficialIds = updatedRows.map((r) => r.studentId);
        }
      } else {
        const condition =
          scope === 'LOCKED'
            ? eq(playerProgress.proctorLocked, true)
            : scope === 'WARNINGS'
              ? and(eq(playerProgress.proctorLocked, false), gt(playerProgress.proctorWarningsCount, 0))
              : or(eq(playerProgress.proctorLocked, true), gt(playerProgress.proctorWarningsCount, 0));

        const whereClause = batchId ? and(condition, eq(playerProgress.batchId, batchId)) : condition;
        const updatedRows = await db
          .update(playerProgress)
          .set({
            proctorLocked: false,
            proctorWarningsCount: 0,
            proctorLockedAt: null,
            proctorLastViolation: null,
            updatedAt: now,
          })
          .where(whereClause)
          .returning({ studentId: playerProgress.studentId });
        clearedOfficialIds = updatedRows.map((r) => r.studentId);
      }
    }

    if (mode === 'ALL' || mode === 'MOCK') {
      if (scope === 'SELECTED') {
        if (mockStudentIds.length > 0) {
          const updatedRows = await db
            .update(mockPlayerProgress)
            .set({
              proctorLocked: false,
              proctorWarningsCount: 0,
              proctorLockedAt: null,
              proctorLastViolation: null,
              updatedAt: now,
            })
            .where(inArray(mockPlayerProgress.studentId, mockStudentIds))
            .returning({ studentId: mockPlayerProgress.studentId });
          clearedMockIds = updatedRows.map((r) => r.studentId);
        }
      } else {
        const condition =
          scope === 'LOCKED'
            ? eq(mockPlayerProgress.proctorLocked, true)
            : scope === 'WARNINGS'
              ? and(eq(mockPlayerProgress.proctorLocked, false), gt(mockPlayerProgress.proctorWarningsCount, 0))
              : or(eq(mockPlayerProgress.proctorLocked, true), gt(mockPlayerProgress.proctorWarningsCount, 0));

        const whereClause = batchId ? and(condition, eq(mockPlayerProgress.batchId, batchId)) : condition;
        const updatedRows = await db
          .update(mockPlayerProgress)
          .set({
            proctorLocked: false,
            proctorWarningsCount: 0,
            proctorLockedAt: null,
            proctorLastViolation: null,
            updatedAt: now,
          })
          .where(whereClause)
          .returning({ studentId: mockPlayerProgress.studentId });
        clearedMockIds = updatedRows.map((r) => r.studentId);
      }
    }

    const syncReason =
      scope === 'WARNINGS'
        ? 'An Administrator cleared your proctoring warnings.'
        : 'An Administrator unlocked your workstation and cleared all proctoring strikes.';

    for (const sid of clearedOfficialIds) {
      realtimeHub.sendSessionCommand(sid, { action: 'SYNC', reason: syncReason }, 'REAL');
    }
    for (const sid of clearedMockIds) {
      realtimeHub.sendSessionCommand(sid, { action: 'SYNC', reason: syncReason }, 'MOCK');
    }

    const totalCleared = clearedOfficialIds.length + clearedMockIds.length;

    if (clearedOfficialIds.length > 0) {
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'PROCTOR_BULK_UNLOCKED',
        targetType: 'STUDENT',
        targetId: 'BULK',
        details: {
          scope,
          batchId,
          count: clearedOfficialIds.length,
          summary: `Bulk cleared strikes & unlocked ${clearedOfficialIds.length} official participant${clearedOfficialIds.length === 1 ? '' : 's'} (${scope})`,
        },
      });
    }

    if (clearedMockIds.length > 0) {
      await logAudit({
        actorType: 'ADMIN',
        actorId: req.adminUser!.email,
        action: 'MOCK_PROCTOR_BULK_UNLOCKED',
        targetType: 'MOCK_STUDENT',
        targetId: 'BULK',
        details: {
          scope,
          batchId,
          count: clearedMockIds.length,
          summary: `Bulk cleared strikes & unlocked ${clearedMockIds.length} mock participant${clearedMockIds.length === 1 ? '' : 's'} (${scope})`,
        },
      });
    }

    realtimeHub.broadcastAdminEvent('proctor:bulk_cleared', {
      mode,
      scope,
      officialCleared: clearedOfficialIds.length,
      mockCleared: clearedMockIds.length,
      totalCleared,
      ts: now.toISOString(),
    });

    return res.json({
      ok: true,
      officialCleared: clearedOfficialIds.length,
      mockCleared: clearedMockIds.length,
      totalCleared,
      message:
        totalCleared === 0
          ? 'No matching locked workstations or active strikes to clear.'
          : scope === 'LOCKED'
            ? `Unlocked ${totalCleared} locked workstation${totalCleared === 1 ? '' : 's'} and cleared strikes.`
            : scope === 'WARNINGS'
              ? `Cleared proctoring strikes for ${totalCleared} participant${totalCleared === 1 ? '' : 's'}.`
              : `Unlocked & cleared strikes for ${totalCleared} participant${totalCleared === 1 ? '' : 's'}.`,
    });
  } catch (err) {
    console.error('Bulk proctor clear error:', err);
    return res.status(500).json({ error: 'Failed to execute bulk strike clearance and unlock.' });
  }
});

adminRouter.get('/audit-logs', async (_req: AdminAuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .where(notInArray(auditLogs.action, PROCTOR_AUDIT_ACTIONS))
      .orderBy(desc(auditLogs.createdAt))
      .limit(80);
    return res.json({ logs: rows });
  } catch (err) {
    console.error('Audit logs error:', err);
    return res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

adminRouter.get('/accounts', requireSuperAdmin, async (_req: AdminAuthRequest, res) => {
  try {
    const now = new Date();
    const [rows, activeSessRows] = await Promise.all([
      db
        .select({
          id: administrators.id,
          username: administrators.username,
          email: administrators.email,
          displayName: administrators.displayName,
          role: administrators.role,
          passwordHash: administrators.passwordHash,
          createdAt: administrators.createdAt,
        })
        .from(administrators)
        .orderBy(asc(administrators.id)),
      db.select({ adminId: adminSessions.adminId }).from(adminSessions).where(gt(adminSessions.expiresAt, now)),
    ]);

    const sessCountByAdmin = new Map<number, number>();
    for (const s of activeSessRows) {
      sessCountByAdmin.set(s.adminId, (sessCountByAdmin.get(s.adminId) || 0) + 1);
    }

    return res.json({
      accounts: rows.map((r) => ({
        id: r.id,
        username: r.username,
        email: r.email,
        displayName: r.displayName,
        role: r.role,
        passwordCount: r.passwordHash ? r.passwordHash.split('|').filter(Boolean).length : 0,
        activeSessions: sessCountByAdmin.get(r.id) || 0,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('List admin accounts error:', err);
    return res.status(500).json({ error: 'Failed to load administrator accounts.' });
  }
});

adminRouter.post('/passwords', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const rawUsername = String(req.body?.username ?? '').trim().toLowerCase();
    const newPassword = String(req.body?.password ?? '');
    if (!rawUsername || newPassword.length < 8) {
      return res
        .status(400)
        .json({ error: 'A valid administrator username and a password of at least 8 characters are required.' });
    }

    const found = await db
      .select()
      .from(administrators)
      .where(eq(administrators.username, rawUsername))
      .limit(1);

    if (!found.length) {
      return res.status(404).json({ error: `Administrator "${rawUsername}" not found.` });
    }

    const admin = found[0];
    const perm = canManageAdminTarget(req.adminUser, admin, 'PASSWORD');
    if (!perm.allowed) {
      return res.status(403).json({ error: perm.error || 'Action not permitted.' });
    }
    if (admin.passwordHash && (await verifyPasswordAsync(newPassword, admin.passwordHash))) {
      return res.status(409).json({ error: 'That password is already active for this administrator.' });
    }

    const nextHash = hashPassword(newPassword);
    const combinedHash = admin.passwordHash ? `${admin.passwordHash}|${nextHash}` : nextHash;

    await db
      .update(administrators)
      .set({ passwordHash: combinedHash })
      .where(eq(administrators.id, admin.id));

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'ADMIN_PASSWORD_ADDED',
      targetType: 'ADMINISTRATOR',
      targetId: admin.username || admin.email,
    });

    return res.status(201).json({
      ok: true,
      username: admin.username,
      passwordCount: combinedHash.split('|').filter(Boolean).length,
    });
  } catch (err) {
    console.error('Add admin password error:', err);
    return res.status(500).json({ error: 'Failed to add administrator password.' });
  }
});

/* ============================================================================
 * SUPER ADMIN TEAM MANAGEMENT (CREATE / EDIT / PASSWORD / ROLE / DEVICES / DELETE)
 * ========================================================================== */
function serializeAdminDeviceSession(
  s: {
    id: number;
    adminId: number;
    ipAddress: string | null;
    userAgent: string | null;
    deviceInfo: unknown;
    lastSeenAt: Date;
    createdAt: Date;
    expiresAt: Date;
  },
  currentSessionId?: number
) {
  const ua = s.userAgent || '';
  const parsedFallback = parseUserAgentInfo(ua);
  const rawInfo =
    s.deviceInfo && typeof s.deviceInfo === 'object'
      ? (s.deviceInfo as Partial<AdminDeviceInfo>)
      : {};
  return {
    id: s.id,
    adminId: s.adminId,
    ipAddress: s.ipAddress || 'Unknown IP',
    userAgent: ua || 'Unknown User-Agent',
    deviceType: rawInfo.deviceType || parsedFallback.deviceType,
    browser: rawInfo.browser || parsedFallback.browser,
    os: rawInfo.os || parsedFallback.os,
    platform: rawInfo.platform || null,
    screen: rawInfo.screen || null,
    viewport: rawInfo.viewport || null,
    timezone: rawInfo.timezone || null,
    language: rawInfo.language || null,
    cores: rawInfo.cores ?? null,
    memoryGb: rawInfo.memoryGb ?? null,
    touchSupport: rawInfo.touchSupport ?? null,
    createdAt: s.createdAt.toISOString(),
    lastSeenAt: s.lastSeenAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
    isCurrentSession: currentSessionId !== undefined && s.id === currentSessionId,
  };
}

adminRouter.get('/team', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    await ensureAdminRosterSeeded();
    const now = new Date();
    await purgeInactiveAdminSessions(now);
    const activeCutoff = new Date(now.getTime() - ADMIN_INACTIVITY_TIMEOUT_MS);
    const [rows, activeSessRows] = await Promise.all([
      db
        .select({
          id: administrators.id,
          username: administrators.username,
          email: administrators.email,
          displayName: administrators.displayName,
          role: administrators.role,
          passwordHash: administrators.passwordHash,
          createdAt: administrators.createdAt,
        })
        .from(administrators)
        .orderBy(asc(administrators.id)),
      db
        .select({
          id: adminSessions.id,
          adminId: adminSessions.adminId,
          ipAddress: adminSessions.ipAddress,
          userAgent: adminSessions.userAgent,
          deviceInfo: adminSessions.deviceInfo,
          lastSeenAt: adminSessions.lastSeenAt,
          createdAt: adminSessions.createdAt,
          expiresAt: adminSessions.expiresAt,
        })
        .from(adminSessions)
        .where(and(gt(adminSessions.expiresAt, now), gt(adminSessions.lastSeenAt, activeCutoff)))
        .orderBy(desc(adminSessions.lastSeenAt)),
    ]);

    const sessionsByAdmin = new Map<number, ReturnType<typeof serializeAdminDeviceSession>[]>();
    for (const s of activeSessRows) {
      const list = sessionsByAdmin.get(s.adminId) || [];
      list.push(serializeAdminDeviceSession(s, req.adminUser?.sessionId));
      sessionsByAdmin.set(s.adminId, list);
    }

    const sortedRows = sortAdminTeam(rows);

    return res.json({
      admins: sortedRows.map((r) => {
        const deviceSessions = sessionsByAdmin.get(r.id) || [];
        return {
          id: r.id,
          username: r.username,
          email: r.email,
          displayName: r.displayName,
          role: r.role,
          passwordCount: r.passwordHash ? r.passwordHash.split('|').filter(Boolean).length : 0,
          activeSessions: deviceSessions.length,
          sessions: deviceSessions,
          createdAt: r.createdAt.toISOString(),
          canManage: canManageAdminTarget(req.adminUser, r, 'UPDATE').allowed,
          canDemoteOrDelete: canManageAdminTarget(req.adminUser, r, 'DELETE').allowed,
        };
      }),
    });
  } catch (err) {
    console.error('List admin team error:', err);
    return res.status(500).json({ error: 'Failed to load administrator team.' });
  }
});

adminRouter.get('/team/:id/sessions', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid administrator ID.' });
    }
    const found = await db.select().from(administrators).where(eq(administrators.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Administrator not found.' });
    }
    const target = found[0];
    const now = new Date();
    await purgeInactiveAdminSessions(now);
    const activeCutoff = new Date(now.getTime() - ADMIN_INACTIVITY_TIMEOUT_MS);

    const [activeSessRows, recentLogs] = await Promise.all([
      db
        .select({
          id: adminSessions.id,
          adminId: adminSessions.adminId,
          ipAddress: adminSessions.ipAddress,
          userAgent: adminSessions.userAgent,
          deviceInfo: adminSessions.deviceInfo,
          lastSeenAt: adminSessions.lastSeenAt,
          createdAt: adminSessions.createdAt,
          expiresAt: adminSessions.expiresAt,
        })
        .from(adminSessions)
        .where(
          and(
            eq(adminSessions.adminId, id),
            gt(adminSessions.expiresAt, now),
            gt(adminSessions.lastSeenAt, activeCutoff)
          )
        )
        .orderBy(desc(adminSessions.lastSeenAt)),
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.targetId, target.username || target.email))
        .orderBy(desc(auditLogs.createdAt))
        .limit(12),
    ]);

    return res.json({
      admin: {
        id: target.id,
        username: target.username,
        email: target.email,
        displayName: target.displayName,
        role: target.role,
        passwordCount: target.passwordHash ? target.passwordHash.split('|').filter(Boolean).length : 0,
        activeSessions: activeSessRows.length,
        createdAt: target.createdAt.toISOString(),
      },
      sessions: activeSessRows.map((s) => serializeAdminDeviceSession(s, req.adminUser?.sessionId)),
      recentActivity: recentLogs.map((l) => ({
        id: l.id,
        action: l.action,
        actorId: l.actorId,
        details: l.details,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Inspect admin sessions error:', err);
    return res.status(500).json({ error: 'Failed to inspect administrator devices.' });
  }
});

adminRouter.delete('/team/:id/sessions/:sessionId', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const adminId = Number(req.params.id);
    const sessionId = Number(req.params.sessionId);
    if (!Number.isInteger(adminId) || adminId <= 0 || !Number.isInteger(sessionId) || sessionId <= 0) {
      return res.status(400).json({ error: 'Invalid administrator or session ID.' });
    }

    const targetRows = await db.select().from(administrators).where(eq(administrators.id, adminId)).limit(1);
    if (!targetRows.length) {
      return res.status(404).json({ error: 'Administrator not found.' });
    }
    const target = targetRows[0];
    const perm = canManageAdminTarget(req.adminUser, target, 'REVOKE_SESSIONS');
    if (!perm.allowed) {
      return res.status(403).json({ error: perm.error || 'Action not permitted.' });
    }

    const deletedRows = await db
      .delete(adminSessions)
      .where(and(eq(adminSessions.id, sessionId), eq(adminSessions.adminId, adminId)))
      .returning();

    if (!deletedRows.length) {
      return res.status(404).json({ error: 'Device session not found or already signed out.' });
    }

    const revoked = deletedRows[0];
    const info =
      revoked.deviceInfo && typeof revoked.deviceInfo === 'object'
        ? (revoked.deviceInfo as Partial<AdminDeviceInfo>)
        : {};

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'ADMIN_DEVICE_LOGGED_OUT',
      targetType: 'ADMINISTRATOR',
      targetId: target.username || target.email,
      details: {
        sessionId,
        ipAddress: revoked.ipAddress,
        browser: info.browser || null,
        os: info.os || null,
      },
    });

    return res.json({
      ok: true,
      loggedOutSelf: req.adminUser?.sessionId === sessionId,
      message: `Logged out device #${sessionId} (${info.browser || 'Browser'} on ${info.os || 'Device'}) for ${target.displayName}.`,
    });
  } catch (err) {
    console.error('Revoke single admin device error:', err);
    return res.status(500).json({ error: 'Failed to log out that device.' });
  }
});

adminRouter.post('/team', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const username = String(req.body?.username ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    const displayName = String(req.body?.displayName ?? '').trim();
    const password = String(req.body?.password ?? '');
    const roleRaw = String(req.body?.role ?? 'ADMIN').trim().toUpperCase();
    const role: 'SUPER_ADMIN' | 'ADMIN' = roleRaw === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN';

    if (!username || username.length < 3 || !displayName) {
      return res.status(400).json({ error: 'Username (min 3 alphanumeric chars) and display name are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const existing = await db
      .select({ id: administrators.id })
      .from(administrators)
      .where(eq(administrators.username, username))
      .limit(1);
    if (existing.length) {
      return res.status(409).json({ error: `Administrator username "${username}" already exists.` });
    }

    const inserted = await db
      .insert(administrators)
      .values({
        uid: `local:${username}`,
        username,
        email: `${username}@chronosphere.mva`,
        displayName,
        passwordHash: hashPassword(password),
        role,
      })
      .returning();

    const created = inserted[0];
    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'ADMIN_CREATED',
      targetType: 'ADMINISTRATOR',
      targetId: username,
      details: { role, displayName },
    });

    return res.status(201).json({
      admin: {
        id: created.id,
        username: created.username,
        email: created.email,
        displayName: created.displayName,
        role: created.role,
        passwordCount: 1,
        activeSessions: 0,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Create admin error:', err);
    return res.status(500).json({ error: 'Failed to create administrator account.' });
  }
});

adminRouter.patch('/team/:id', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid administrator ID.' });
    }

    const found = await db.select().from(administrators).where(eq(administrators.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Administrator not found.' });
    }
    const target = found[0];
    const isDemoting =
      typeof req.body?.role === 'string' &&
      target.role === 'SUPER_ADMIN' &&
      req.body.role.trim().toUpperCase() !== 'SUPER_ADMIN';
    const mutationKind = isDemoting
      ? 'DEMOTE'
      : typeof req.body?.password === 'string' && req.body.password.length > 0
        ? 'PASSWORD'
        : 'UPDATE';
    const perm = canManageAdminTarget(req.adminUser, target, mutationKind);
    if (!perm.allowed) {
      return res.status(403).json({ error: perm.error || 'Action not permitted.' });
    }

    const updates: Partial<typeof administrators.$inferInsert> = {};

    if (typeof req.body?.displayName === 'string' && req.body.displayName.trim()) {
      updates.displayName = req.body.displayName.trim();
    }

    if (typeof req.body?.role === 'string') {
      const nextRole = req.body.role.trim().toUpperCase();
      if (nextRole !== 'SUPER_ADMIN' && nextRole !== 'ADMIN') {
        return res.status(400).json({ error: 'Role must be SUPER_ADMIN or ADMIN.' });
      }
      if (target.id === req.adminUser!.id && nextRole !== 'SUPER_ADMIN') {
        return res.status(400).json({ error: 'You cannot demote your own S Admin account.' });
      }
      if (target.role === 'SUPER_ADMIN' && nextRole !== 'SUPER_ADMIN') {
        const superAdmins = await db
          .select({ id: administrators.id })
          .from(administrators)
          .where(eq(administrators.role, 'SUPER_ADMIN'));
        if (superAdmins.length <= 1) {
          return res.status(400).json({ error: 'At least one S Admin must remain active.' });
        }
      }
      updates.role = nextRole;
    }

    if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
      if (req.body.password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters.' });
      }
      const mode = String(req.body?.passwordMode ?? 'REPLACE').toUpperCase();
      const newHash = hashPassword(req.body.password);
      updates.passwordHash =
        mode === 'APPEND' && target.passwordHash ? `${target.passwordHash}|${newHash}` : newHash;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No changes provided.' });
    }

    const updated = await db
      .update(administrators)
      .set(updates)
      .where(eq(administrators.id, id))
      .returning();

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'ADMIN_UPDATED',
      targetType: 'ADMINISTRATOR',
      targetId: target.username || target.email,
      details: {
        roleChanged: updates.role !== undefined ? updates.role : undefined,
        passwordUpdated: updates.passwordHash !== undefined,
      },
    });

    const row = updated[0];
    return res.json({
      admin: {
        id: row.id,
        username: row.username,
        email: row.email,
        displayName: row.displayName,
        role: row.role,
        passwordCount: row.passwordHash ? row.passwordHash.split('|').filter(Boolean).length : 0,
      },
    });
  } catch (err) {
    console.error('Update admin error:', err);
    return res.status(500).json({ error: 'Failed to update administrator.' });
  }
});

adminRouter.post('/team/:id/revoke-sessions', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid administrator ID.' });
    }
    const found = await db.select().from(administrators).where(eq(administrators.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Administrator not found.' });
    }
    const target = found[0];
    const perm = canManageAdminTarget(req.adminUser, target, 'REVOKE_SESSIONS');
    if (!perm.allowed) {
      return res.status(403).json({ error: perm.error || 'Action not permitted.' });
    }
    const excludeCurrent = Boolean(req.body?.excludeCurrent) && req.adminUser?.id === id && Boolean(req.adminUser?.sessionId);

    if (excludeCurrent && req.adminUser?.sessionId) {
      await db
        .delete(adminSessions)
        .where(and(eq(adminSessions.adminId, id), ne(adminSessions.id, req.adminUser.sessionId)));
    } else {
      await db.delete(adminSessions).where(eq(adminSessions.adminId, id));
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: excludeCurrent ? 'ADMIN_OTHER_DEVICES_LOGGED_OUT' : 'ADMIN_ALL_DEVICES_LOGGED_OUT',
      targetType: 'ADMINISTRATOR',
      targetId: target.username || target.email,
    });

    return res.json({
      ok: true,
      message: excludeCurrent
        ? `Signed out all other devices for ${target.displayName} (@${target.username || target.email}).`
        : `Signed out all active devices for ${target.displayName} (@${target.username || target.email}).`,
    });
  } catch (err) {
    console.error('Revoke admin sessions error:', err);
    return res.status(500).json({ error: 'Failed to sign out administrator devices.' });
  }
});

adminRouter.delete('/team/:id', requireSuperAdmin, async (req: AdminAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid administrator ID.' });
    }
    if (id === req.adminUser!.id) {
      return res.status(400).json({ error: 'You cannot delete your own active administrator account.' });
    }
    const found = await db.select().from(administrators).where(eq(administrators.id, id)).limit(1);
    if (!found.length) {
      return res.status(404).json({ error: 'Administrator not found.' });
    }
    const target = found[0];
    const perm = canManageAdminTarget(req.adminUser, target, 'DELETE');
    if (!perm.allowed) {
      return res.status(403).json({ error: perm.error || 'Action not permitted.' });
    }
    if (target.role === 'SUPER_ADMIN') {
      const superAdmins = await db
        .select({ id: administrators.id })
        .from(administrators)
        .where(eq(administrators.role, 'SUPER_ADMIN'));
      if (superAdmins.length <= 1) {
        return res.status(400).json({ error: 'Cannot delete the last remaining S Admin.' });
      }
    }

    await db.delete(adminSessions).where(eq(adminSessions.adminId, id));
    await db.delete(administrators).where(eq(administrators.id, id));

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'ADMIN_DELETED',
      targetType: 'ADMINISTRATOR',
      targetId: target.username || target.email,
    });

    return res.json({ ok: true, deletedUsername: target.username || target.email });
  } catch (err) {
    console.error('Delete admin error:', err);
    return res.status(500).json({ error: 'Failed to delete administrator.' });
  }
});
