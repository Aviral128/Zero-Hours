import { eq, asc, desc, and, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { db, withDbRetry } from '../db/index.ts';
import {
  auditLogs,
  batches,
  challengeCompletions,
  challenges,
  challengeVariants,
  chapterCompletions,
  competitionResults,
  cutsceneCheckpoints,
  evidenceInventory,
  obstacleCompletions,
  playerProgress,
  qualificationRecords,
  sessions,
  students,
} from '../db/schema.ts';
import {
  applyChallengeOverride,
  DEFAULT_CHALLENGE_BY_ID,
  DEFAULT_SERVER_CHALLENGES,
  toPublicChallenge,
  type ServerChallengeDef,
} from './puzzles/catalog.ts';
import type { ValidationRule } from './puzzles/validators.ts';
import { CUTSCENES, CUTSCENE_SEQUENCE } from '../shared/cutscenes.ts';
import {
  QUALIFIERS_PER_BATCH,
  TOTAL_CHALLENGES,
  TOTAL_QUALIFIER_TARGET,
  type BatchSnapshot,
  type ChallengeCategory,
  type ChallengeOutcome,
  type DifficultyLevel,
  type EvidenceAsset,
  type StudentProgressSnapshot,
} from '../shared/types.ts';

let challengesSeededPromise: Promise<void> | null = null;

/**
 * Lazily ensures all 100 challenges and default server-side validation rules exist and are up to date in PostgreSQL.
 */
export async function ensureChallengesSeeded(): Promise<void> {
  if (!challengesSeededPromise) {
    challengesSeededPromise = (async () => {
      try {
        await withDbRetry(
          async () => {
            // Check which challenges currently have admin-created CUSTOM overrides so we never overwrite them on boot
            const existingCustomVariants = await db
              .select({
                challengeId: challengeVariants.challengeId,
                interactiveConfig: challengeVariants.interactiveConfig,
                validationRule: challengeVariants.validationRule,
              })
              .from(challengeVariants)
              .where(eq(challengeVariants.variantKey, 'CUSTOM'));
            const customIdSet = new Set(existingCustomVariants.map((v) => v.challengeId));

            const defaultChallengeRows = DEFAULT_SERVER_CHALLENGES.map((c) => {
              const pub = toPublicChallenge(c);
              return {
                id: pub.id,
                chapterNumber: pub.chapterNumber,
                obstacleNumber: pub.obstacleNumber,
                orderIndex: pub.orderIndex,
                category: pub.category,
                title: pub.title,
                difficulty: pub.difficulty,
                estimatedSeconds: pub.estimatedSeconds,
                instructions: pub.instructions,
                evidenceAssets: pub.evidenceAssets,
                interactiveConfig: pub.interactiveConfig,
                accessibilityConfig: pub.accessibilityConfig,
              };
            });

            // Insert missing challenges without touching custom-overridden rows
            await db.insert(challenges).values(defaultChallengeRows).onConflictDoNothing();

            // Update non-custom challenges so built-in catalog updates stay fresh
            const nonCustomRows = defaultChallengeRows.filter((r) => !customIdSet.has(r.id));
            if (nonCustomRows.length > 0) {
              await db
                .insert(challenges)
                .values(nonCustomRows)
                .onConflictDoUpdate({
                  target: challenges.id,
                  set: {
                    chapterNumber: sql`excluded.chapter_number`,
                    obstacleNumber: sql`excluded.obstacle_number`,
                    orderIndex: sql`excluded.order_index`,
                    category: sql`excluded.category`,
                    title: sql`excluded.title`,
                    difficulty: sql`excluded.difficulty`,
                    estimatedSeconds: sql`excluded.estimated_seconds`,
                    instructions: sql`excluded.instructions`,
                    evidenceAssets: sql`excluded.evidence_assets`,
                    interactiveConfig: sql`excluded.interactive_config`,
                    accessibilityConfig: sql`excluded.accessibility_config`,
                  },
                });
            }

            const variantRows = DEFAULT_SERVER_CHALLENGES.map((c) => {
              const pub = toPublicChallenge(c);
              return {
                challengeId: pub.id,
                variantKey: 'DEFAULT',
                interactiveConfig: pub.interactiveConfig,
                validationRule: c.validationRule,
                isDefault: true,
              };
            });

            await db
              .insert(challengeVariants)
              .values(variantRows)
              .onConflictDoUpdate({
                target: [challengeVariants.challengeId, challengeVariants.variantKey],
                set: {
                  interactiveConfig: sql`excluded.interactive_config`,
                  validationRule: sql`excluded.validation_rule`,
                  isDefault: sql`excluded.is_default`,
                },
              });

            // Hydrate any persisted CUSTOM question overrides back into live memory
            if (existingCustomVariants.length > 0) {
              const customChallengeRows = await db
                .select()
                .from(challenges)
                .where(inArray(challenges.id, Array.from(customIdSet)));
              const rowById = new Map(customChallengeRows.map((r) => [r.id, r]));

              for (const variant of existingCustomVariants) {
                const dbRow = rowById.get(variant.challengeId);
                const baseDef = DEFAULT_CHALLENGE_BY_ID[variant.challengeId];
                if (!dbRow || !baseDef) continue;

                const merged: ServerChallengeDef = {
                  ...baseDef,
                  category: dbRow.category as ChallengeCategory,
                  title: dbRow.title,
                  difficulty: dbRow.difficulty as DifficultyLevel,
                  estimatedSeconds: dbRow.estimatedSeconds,
                  instructions: dbRow.instructions,
                  evidenceAssets: Array.isArray(dbRow.evidenceAssets)
                    ? (dbRow.evidenceAssets as EvidenceAsset[])
                    : baseDef.evidenceAssets,
                  interactiveConfig:
                    variant.interactiveConfig && typeof variant.interactiveConfig === 'object'
                      ? (variant.interactiveConfig as Record<string, unknown>)
                      : (dbRow.interactiveConfig as Record<string, unknown>),
                  accessibilityConfig:
                    dbRow.accessibilityConfig && typeof dbRow.accessibilityConfig === 'object'
                      ? (dbRow.accessibilityConfig as ServerChallengeDef['accessibilityConfig'])
                      : baseDef.accessibilityConfig,
                  validationRule: variant.validationRule as ValidationRule,
                };
                applyChallengeOverride(merged);
              }
            }
          },
          { maxAttempts: 4, initialDelayMs: 300, maxDelayMs: 2000 },
        );
      } catch (err) {
        challengesSeededPromise = null;
        throw err;
      }
    })();
  }
  return challengesSeededPromise;
}

export function serializeBatch(batch: typeof batches.$inferSelect): BatchSnapshot {
  return {
    id: batch.id,
    batchCode: batch.batchCode,
    name: batch.name,
    status: batch.status as BatchSnapshot['status'],
    durationMinutes: batch.durationMinutes,
    questionSet: batch.questionSet ?? 1,
    loginOpenedAt: batch.loginOpenedAt ? batch.loginOpenedAt.toISOString() : null,
    startedAt: batch.startedAt ? batch.startedAt.toISOString() : null,
    deadlineAt: batch.deadlineAt ? batch.deadlineAt.toISOString() : null,
    closedAt: batch.closedAt ? batch.closedAt.toISOString() : null,
    serverNow: new Date().toISOString(),
  };
}

export async function getOrCreateProgress(studentId: number, batchId: number) {
  return withDbRetry(async () => {
    const existing = await db
      .select()
      .from(playerProgress)
      .where(eq(playerProgress.studentId, studentId))
      .limit(1);

    if (existing.length) return existing[0];

    const inserted = await db
      .insert(playerProgress)
      .values({
        studentId,
        batchId,
        currentChapter: 1,
        currentObstacle: 1,
        currentSector: 'SECTOR_1_ENGINEERING',
        posX: 170,
        posY: 310,
        discoveredRooms: ['engineering_entrance'],
        repairedMachinery: [],
        unlockedPathways: [],
      })
      .onConflictDoNothing()
      .returning();

    if (inserted.length) return inserted[0];
    const refetched = await db
      .select()
      .from(playerProgress)
      .where(eq(playerProgress.studentId, studentId))
      .limit(1);
    return refetched[0];
  });
}

export async function buildProgressSnapshot(studentId: number, batchId: number): Promise<StudentProgressSnapshot> {
  const prog = await getOrCreateProgress(studentId, batchId);

  const [cRows, oRows, chRows, csRows, evRows] = await withDbRetry(() =>
    Promise.all([
      db.select().from(challengeCompletions).where(eq(challengeCompletions.studentId, studentId)),
      db.select().from(obstacleCompletions).where(eq(obstacleCompletions.studentId, studentId)),
      db.select().from(chapterCompletions).where(eq(chapterCompletions.studentId, studentId)),
      db.select().from(cutsceneCheckpoints).where(eq(cutsceneCheckpoints.studentId, studentId)),
      db.select().from(evidenceInventory).where(eq(evidenceInventory.studentId, studentId)).orderBy(asc(evidenceInventory.collectedAt)),
    ]),
  );

  const completedCutscenes = csRows.filter((r) => r.status === 'COMPLETED').map((r) => r.cutsceneId);
  const startedCutscene = csRows.find((r) => r.status === 'STARTED') || null;

  let activeCutsceneId: StudentProgressSnapshot['activeCutsceneId'] = startedCutscene
    ? (startedCutscene.cutsceneId as StudentProgressSnapshot['activeCutsceneId'])
    : null;
  let activeCutsceneStartedAt: string | null = startedCutscene ? startedCutscene.startedAt.toISOString() : null;

  if (!activeCutsceneId && cRows.length >= TOTAL_CHALLENGES && !completedCutscenes.includes('CS06')) {
    activeCutsceneId = 'CS06';
  } else if (!activeCutsceneId) {
    const neededCs = `CS0${prog.currentChapter}` as keyof typeof CUTSCENES;
    if (!completedCutscenes.includes(neededCs)) {
      activeCutsceneId = neededCs;
    }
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
    currentChapter: prog.currentChapter,
    currentObstacle: prog.currentObstacle,
    currentSector: prog.currentSector as StudentProgressSnapshot['currentSector'],
    posX: prog.posX,
    posY: prog.posY,
    discoveredRooms: Array.isArray(prog.discoveredRooms) ? (prog.discoveredRooms as string[]) : ['engineering_entrance'],
    repairedMachinery: Array.isArray(prog.repairedMachinery) ? (prog.repairedMachinery as string[]) : [],
    unlockedPathways: Array.isArray(prog.unlockedPathways) ? (prog.unlockedPathways as string[]) : [],
    completedChallenges: cRows.map((r) => r.challengeId),
    correctChallenges,
    incorrectChallenges,
    challengeOutcomes,
    completedObstacles: oRows.map((r) => r.obstacleNumber),
    completedChapters: chRows.map((r) => r.chapterNumber),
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

/**
 * Computes an operator's exact accumulated active mission time (only time while logged in & batch RUNNING).
 */
export function computeStudentLiveElapsedMs(
  prog: {
    accumulatedElapsedMs?: number | null;
    activeTimerStartedAt?: Date | null;
    startedPlayingAt?: Date | null;
    completedGameAt?: Date | null;
  } | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!prog) return 0;
  const base = Math.max(0, prog.accumulatedElapsedMs ?? 0);
  if (prog.completedGameAt) {
    if (base > 0) return base;
    if (prog.startedPlayingAt) {
      return Math.max(0, prog.completedGameAt.getTime() - prog.startedPlayingAt.getTime());
    }
    return 0;
  }
  if (prog.activeTimerStartedAt) {
    return base + Math.max(0, nowMs - prog.activeTimerStartedAt.getTime());
  }
  return base;
}

/**
 * Starts or resumes a student's personal stopwatch when they are actively logged in to a RUNNING batch.
 */
export async function startStudentStopwatch(
  studentId: number,
  batchId: number,
  now: Date = new Date()
): Promise<void> {
  const prog = await getOrCreateProgress(studentId, batchId);
  if (prog.completedGameAt || prog.activeTimerStartedAt) return;
  await withDbRetry(() =>
    db
      .update(playerProgress)
      .set({
        startedPlayingAt: prog.startedPlayingAt || now,
        activeTimerStartedAt: now,
        updatedAt: now,
      })
      .where(eq(playerProgress.studentId, studentId)),
  );
}

/**
 * Pauses a student's personal stopwatch (on logout, disconnect/kick, or batch close)
 * and banks their active session duration into accumulatedElapsedMs.
 */
export async function pauseStudentStopwatch(
  studentId: number,
  now: Date = new Date()
): Promise<number> {
  const rows = await withDbRetry(() =>
    db
      .select()
      .from(playerProgress)
      .where(eq(playerProgress.studentId, studentId))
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
      .update(playerProgress)
      .set({
        accumulatedElapsedMs: nextAccumulated,
        activeTimerStartedAt: null,
        updatedAt: now,
      })
      .where(eq(playerProgress.studentId, studentId)),
  );

  return nextAccumulated;
}

/**
 * Starts the personal stopwatch ONLY for students currently logged in to the batch.
 * Students who haven't signed in yet remain paused until they log in.
 */
export async function startConnectedBatchStopwatches(
  batchId: number,
  now: Date = new Date()
): Promise<void> {
  const activeSessions = await db
    .select({ studentId: sessions.studentId, expiresAt: sessions.expiresAt })
    .from(sessions)
    .where(
      and(
        eq(sessions.batchId, batchId),
        eq(sessions.connected, true),
        inArray(sessions.status, ['ACTIVE', 'WAITING'])
      )
    );

  const uniqueStudentIds = Array.from(
    new Set(activeSessions.filter((s) => s.expiresAt > now).map((s) => s.studentId))
  );
  if (uniqueStudentIds.length === 0) return;

  // Bulk ensure player_progress rows exist for all connected students in 1 query
  await db
    .insert(playerProgress)
    .values(
      uniqueStudentIds.map((studentId) => ({
        studentId,
        batchId,
        currentChapter: 1,
        currentObstacle: 1,
        currentSector: 'SECTOR_1_ENGINEERING',
        posX: 170,
        posY: 310,
        discoveredRooms: ['engineering_entrance'],
        repairedMachinery: [],
        unlockedPathways: [],
      }))
    )
    .onConflictDoNothing();

  // Bulk start personal stopwatches in 1 atomic query (preserving any prior startedPlayingAt)
  await db
    .update(playerProgress)
    .set({
      startedPlayingAt: sql`COALESCE(${playerProgress.startedPlayingAt}, ${now})`,
      activeTimerStartedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        inArray(playerProgress.studentId, uniqueStudentIds),
        isNull(playerProgress.completedGameAt),
        isNull(playerProgress.activeTimerStartedAt)
      )
    );
}

/**
 * Pauses and banks active stopwatch segments for all currently running students in a batch in 1 atomic bulk UPDATE.
 */
export async function pauseBatchStopwatches(
  batchId: number,
  now: Date = new Date()
): Promise<void> {
  await db
    .update(playerProgress)
    .set({
      accumulatedElapsedMs: sql`GREATEST(0, COALESCE(${playerProgress.accumulatedElapsedMs}, 0)) + CASE WHEN ${playerProgress.completedGameAt} IS NULL THEN GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (${now}::timestamptz - ${playerProgress.activeTimerStartedAt})) * 1000))::integer ELSE 0 END`,
      activeTimerStartedAt: null,
      updatedAt: now,
    })
    .where(and(eq(playerProgress.batchId, batchId), isNotNull(playerProgress.activeTimerStartedAt)));
}

export interface RankableCompletion {
  studentId: number;
  batchId: number;
  correctChallenges: number;
  officialElapsedMs: number;
  incorrectSubmissions: number;
  isValidCompletion: boolean;
  completedBeforeDeadline: boolean;
}

export function computeOfficialRankings(records: RankableCompletion[]) {
  const valid = records.filter((r) => r.isValidCompletion && r.completedBeforeDeadline);
  valid.sort((a, b) => {
    if (a.correctChallenges !== b.correctChallenges) {
      return b.correctChallenges - a.correctChallenges; // Highest correct score first
    }
    if (a.officialElapsedMs !== b.officialElapsedMs) {
      return a.officialElapsedMs - b.officialElapsedMs; // Fastest completion time second
    }
    return a.incorrectSubmissions - b.incorrectSubmissions; // Fewest wrong submissions third
  });

  // Track rank within each active batch
  const batchRankCounters = new Map<number, number>();
  const lastInBatch = new Map<number, RankableCompletion>();

  const ranked = valid.map((item, idx) => {
    const batchRank = (batchRankCounters.get(item.batchId) ?? 0) + 1;
    batchRankCounters.set(item.batchId, batchRank);

    const prevOverall = idx > 0 ? valid[idx - 1] : null;
    const prevBatch = lastInBatch.get(item.batchId) ?? null;
    lastInBatch.set(item.batchId, item);

    const isTiedWithPrev =
      (prevOverall !== null &&
        prevOverall.correctChallenges === item.correctChallenges &&
        prevOverall.officialElapsedMs === item.officialElapsedMs &&
        prevOverall.incorrectSubmissions === item.incorrectSubmissions) ||
      (prevBatch !== null &&
        prevBatch.correctChallenges === item.correctChallenges &&
        prevBatch.officialElapsedMs === item.officialElapsedMs &&
        prevBatch.incorrectSubmissions === item.incorrectSubmissions);

    return {
      ...item,
      rankPosition: idx + 1,
      batchRank,
      qualified: batchRank <= QUALIFIERS_PER_BATCH,
      tieFlag: isTiedWithPrev,
    };
  });

  const activeBatchCount = Math.max(1, batchRankCounters.size);
  const dynamicTarget = activeBatchCount * QUALIFIERS_PER_BATCH;
  const qualifiedCount = ranked.filter((r) => r.qualified).length;
  const shortageCount = Math.max(0, dynamicTarget - qualifiedCount);
  return {
    ranked,
    qualifiedCount,
    shortageCount,
    totalValidCompletions: ranked.length,
    qualifierTarget: dynamicTarget,
    qualifiersPerBatch: QUALIFIERS_PER_BATCH,
  };
}

export async function recordOfficialCompletion(studentId: number, batchId: number) {
  const [batchRows, progRows, cRows, oRows, chRows, csRows] = await Promise.all([
    db.select().from(batches).where(eq(batches.id, batchId)).limit(1),
    db.select().from(playerProgress).where(eq(playerProgress.studentId, studentId)).limit(1),
    db.select().from(challengeCompletions).where(eq(challengeCompletions.studentId, studentId)),
    db.select().from(obstacleCompletions).where(eq(obstacleCompletions.studentId, studentId)),
    db.select().from(chapterCompletions).where(eq(chapterCompletions.studentId, studentId)),
    db.select().from(cutsceneCheckpoints).where(eq(cutsceneCheckpoints.studentId, studentId)),
  ]);

  if (!batchRows.length || !progRows.length) return null;
  const batch = batchRows[0];
  const prog = progRows[0];
  const now = new Date();

  const completedCutscenes = csRows.filter((c) => c.status === 'COMPLETED').length;
  const CORE_REAL_CUTSCENES = ['CS01', 'CS02', 'CS03', 'CS04', 'CS05', 'CS06'];
  const allCutscenesDone = CORE_REAL_CUTSCENES.every((csId) =>
    csRows.some((r) => r.cutsceneId === csId && r.status === 'COMPLETED')
  );

  const correctChallenges = cRows.filter((r) => r.outcome !== 'INCORRECT').length;
  const incorrectChallenges = cRows.filter((r) => r.outcome === 'INCORRECT').length;

  const isValidCompletion =
    cRows.length === TOTAL_CHALLENGES && oRows.length === 20 && chRows.length === 5 && allCutscenesDone;

  const completedAt = prog.completedGameAt || now;
  const activeDelta = prog.activeTimerStartedAt
    ? Math.max(0, completedAt.getTime() - prog.activeTimerStartedAt.getTime())
    : 0;
  const baseAccumulated = Math.max(0, prog.accumulatedElapsedMs ?? 0);
  const bankedTotal = baseAccumulated + activeDelta;
  const fallbackLegacyMs =
    bankedTotal === 0 && prog.startedPlayingAt
      ? Math.max(0, completedAt.getTime() - prog.startedPlayingAt.getTime())
      : 0;
  const officialElapsedMs = bankedTotal > 0 ? bankedTotal : fallbackLegacyMs;
  const completedBeforeDeadline = true;

  if (!prog.completedGameAt || prog.activeTimerStartedAt) {
    await db
      .update(playerProgress)
      .set({
        accumulatedElapsedMs: officialElapsedMs,
        activeTimerStartedAt: null,
        completedGameAt: completedAt,
        updatedAt: now,
      })
      .where(eq(playerProgress.studentId, studentId));
  }

  const inserted = await db
    .insert(competitionResults)
    .values({
      studentId,
      batchId,
      completedChallenges: cRows.length,
      correctChallenges,
      incorrectChallenges,
      completedObstacles: oRows.length,
      completedChapters: chRows.length,
      completedCutscenes,
      minigameBonusPoints: prog.minigameBonusPoints ?? 0,
      incorrectSubmissions: prog.incorrectSubmissionsCount,
      officialElapsedMs,
      isValidCompletion,
      completedBeforeDeadline,
      status: 'PENDING_APPROVAL',
    })
    .onConflictDoUpdate({
      target: competitionResults.studentId,
      set: {
        completedChallenges: cRows.length,
        correctChallenges,
        incorrectChallenges,
        completedObstacles: oRows.length,
        completedChapters: chRows.length,
        completedCutscenes,
        minigameBonusPoints: prog.minigameBonusPoints ?? 0,
        incorrectSubmissions: prog.incorrectSubmissionsCount,
        officialElapsedMs,
        isValidCompletion,
        completedBeforeDeadline,
      },
    })
    .returning();

  return inserted[0];
}

export async function logAudit(params: {
  actorType: 'ADMIN' | 'STUDENT' | 'SYSTEM';
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorType: params.actorType,
      actorId: params.actorId,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      details: params.details || null,
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}

export async function approveCompetitionQualifiers(adminId: number) {
  const allResults = await db.select().from(competitionResults);
  const { ranked, qualifiedCount, shortageCount, qualifierTarget } = computeOfficialRankings(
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

  const now = new Date();
  for (const item of ranked) {
    await db
      .update(competitionResults)
      .set({ rankPosition: item.rankPosition, status: 'APPROVED' })
      .where(eq(competitionResults.studentId, item.studentId));

    await db
      .insert(qualificationRecords)
      .values({
        studentId: item.studentId,
        batchId: item.batchId,
        rankPosition: item.rankPosition,
        qualified: item.qualified,
        tieBreakerNote: item.tieFlag ? 'Tied on score, elapsed time, and incorrect submissions; requires organizer review.' : null,
        approvedByAdminId: adminId,
        approvedAt: now,
      })
      .onConflictDoUpdate({
        target: qualificationRecords.studentId,
        set: {
          rankPosition: item.rankPosition,
          qualified: item.qualified,
          tieBreakerNote: item.tieFlag ? 'Tied on score, elapsed time, and incorrect submissions; requires organizer review.' : null,
          approvedByAdminId: adminId,
          approvedAt: now,
        },
      });
  }

  return {
    approvedCount: ranked.length,
    qualifiedCount,
    shortageCount,
    qualifierTarget,
    qualifiersPerBatch: QUALIFIERS_PER_BATCH,
  };
}

export function formatElapsedHms(ms: number): string {
  const totalSec = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function getTimerStatusLabel(
  prog:
    | {
        completedGameAt?: Date | null;
        activeTimerStartedAt?: Date | null;
        startedPlayingAt?: Date | null;
      }
    | undefined
    | null,
  hasFinalResult = false
): 'FINAL' | 'LIVE' | 'PAUSED' | 'IDLE' {
  if (hasFinalResult || prog?.completedGameAt) return 'FINAL';
  if (prog?.activeTimerStartedAt) return 'LIVE';
  if (prog?.startedPlayingAt) return 'PAUSED';
  return 'IDLE';
}

export function buildCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const escapeCell = (val: string | number | boolean | null | undefined) => {
    let s = val === null || val === undefined ? '' : String(val);
    if ((/^[\s]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) && !/^-?\d+(\.\d+)?$/.test(s.trim())) {
      s = `'${s}`;
    }
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
}

export async function fetchEnrichedResults(filters?: { batchId?: number; className?: string }) {
  const rows = await db
    .select({
      resultId: competitionResults.id,
      studentId: students.id,
      competitionId: students.competitionId,
      fullName: students.fullName,
      className: students.className,
      section: students.section,
      batchId: batches.id,
      batchCode: batches.batchCode,
      batchName: batches.name,
      completedChallenges: competitionResults.completedChallenges,
      correctChallenges: competitionResults.correctChallenges,
      incorrectChallenges: competitionResults.incorrectChallenges,
      completedObstacles: competitionResults.completedObstacles,
      completedChapters: competitionResults.completedChapters,
      completedCutscenes: competitionResults.completedCutscenes,
      incorrectSubmissions: competitionResults.incorrectSubmissions,
      officialElapsedMs: competitionResults.officialElapsedMs,
      isValidCompletion: competitionResults.isValidCompletion,
      completedBeforeDeadline: competitionResults.completedBeforeDeadline,
      rankPosition: competitionResults.rankPosition,
      status: competitionResults.status,
      recordedAt: competitionResults.recordedAt,
      startedPlayingAt: playerProgress.startedPlayingAt,
      completedGameAt: playerProgress.completedGameAt,
      minigameBonusPoints: playerProgress.minigameBonusPoints,
      proctorWarningsCount: playerProgress.proctorWarningsCount,
      proctorLocked: playerProgress.proctorLocked,
    })
    .from(competitionResults)
    .innerJoin(students, eq(competitionResults.studentId, students.id))
    .innerJoin(batches, eq(competitionResults.batchId, batches.id))
    .leftJoin(playerProgress, eq(playerProgress.studentId, students.id))
    .orderBy(
      desc(competitionResults.correctChallenges),
      asc(competitionResults.officialElapsedMs),
      asc(competitionResults.incorrectSubmissions)
    );

  const qualRows = await db.select().from(qualificationRecords);
  const qualMap = new Map(qualRows.map((q) => [q.studentId, q]));

  // Compute live per-batch rank across all valid completions (10 qualifiers per batch)
  const batchRankCounters = new Map<number, number>();
  let filtered = rows.map((r) => {
    const q = qualMap.get(r.studentId);
    let batchRank: number | null = null;
    if (r.isValidCompletion && r.completedBeforeDeadline) {
      const next = (batchRankCounters.get(r.batchId) ?? 0) + 1;
      batchRankCounters.set(r.batchId, next);
      batchRank = next;
    }
    return {
      ...r,
      batchRank,
      qualified: q?.qualified ?? false,
      tieBreakerNote: q?.tieBreakerNote ?? null,
    };
  });

  if (filters?.batchId) {
    filtered = filtered.filter((r) => r.batchId === filters.batchId);
  }
  if (filters?.className) {
    filtered = filtered.filter((r) => r.className === filters.className);
  }

  return filtered;
}
