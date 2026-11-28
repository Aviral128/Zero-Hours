import { eq, asc, desc } from 'drizzle-orm';
import { db } from '../db/index.ts';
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
  students,
} from '../db/schema.ts';
import { SERVER_CHALLENGES, toPublicChallenge } from './puzzles/catalog.ts';
import { CUTSCENES, CUTSCENE_SEQUENCE } from '../shared/cutscenes.ts';
import {
  TOTAL_CHALLENGES,
  type BatchSnapshot,
  type ChallengeOutcome,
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
        const existing = await db.select({ id: challenges.id }).from(challenges);
        const hasQ100 = existing.some((row) => row.id === 'Q100');
        if (existing.length >= TOTAL_CHALLENGES && hasQ100) return;

        for (const c of SERVER_CHALLENGES) {
          const pub = toPublicChallenge(c);
          await db
            .insert(challenges)
            .values({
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
            })
            .onConflictDoUpdate({
              target: challenges.id,
              set: {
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
              },
            });

          await db
            .insert(challengeVariants)
            .values({
              challengeId: pub.id,
              variantKey: 'DEFAULT',
              interactiveConfig: pub.interactiveConfig,
              validationRule: c.validationRule,
              isDefault: true,
            })
            .onConflictDoUpdate({
              target: [challengeVariants.challengeId, challengeVariants.variantKey],
              set: {
                interactiveConfig: pub.interactiveConfig,
                validationRule: c.validationRule,
                isDefault: true,
              },
            });
        }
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
    loginOpenedAt: batch.loginOpenedAt ? batch.loginOpenedAt.toISOString() : null,
    startedAt: batch.startedAt ? batch.startedAt.toISOString() : null,
    deadlineAt: batch.deadlineAt ? batch.deadlineAt.toISOString() : null,
    closedAt: batch.closedAt ? batch.closedAt.toISOString() : null,
    serverNow: new Date().toISOString(),
  };
}

export async function getOrCreateProgress(studentId: number, batchId: number) {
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
}

export async function buildProgressSnapshot(studentId: number, batchId: number): Promise<StudentProgressSnapshot> {
  const prog = await getOrCreateProgress(studentId, batchId);

  const [cRows, oRows, chRows, csRows, evRows] = await Promise.all([
    db.select().from(challengeCompletions).where(eq(challengeCompletions.studentId, studentId)),
    db.select().from(obstacleCompletions).where(eq(obstacleCompletions.studentId, studentId)),
    db.select().from(chapterCompletions).where(eq(chapterCompletions.studentId, studentId)),
    db.select().from(cutsceneCheckpoints).where(eq(cutsceneCheckpoints.studentId, studentId)),
    db.select().from(evidenceInventory).where(eq(evidenceInventory.studentId, studentId)).orderBy(asc(evidenceInventory.collectedAt)),
  ]);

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
    completedGameAt: prog.completedGameAt ? prog.completedGameAt.toISOString() : null,
    activeCutsceneId,
    activeCutsceneStartedAt,
  };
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

  const ranked = valid.map((item, idx) => {
    const prev = idx > 0 ? valid[idx - 1] : null;
    const isTiedWithPrev =
      prev !== null &&
      prev.correctChallenges === item.correctChallenges &&
      prev.officialElapsedMs === item.officialElapsedMs &&
      prev.incorrectSubmissions === item.incorrectSubmissions;
    return {
      ...item,
      rankPosition: idx + 1,
      qualified: idx < 72,
      tieFlag: isTiedWithPrev,
    };
  });

  const shortageCount = Math.max(0, 72 - ranked.length);
  return { ranked, shortageCount, totalValidCompletions: ranked.length };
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
  const allCutscenesDone = CUTSCENE_SEQUENCE.every((csId) =>
    csRows.some((r) => r.cutsceneId === csId && r.status === 'COMPLETED')
  );

  const correctChallenges = cRows.filter((r) => r.outcome !== 'INCORRECT').length;
  const incorrectChallenges = cRows.filter((r) => r.outcome === 'INCORRECT').length;

  const isValidCompletion =
    cRows.length === TOTAL_CHALLENGES && oRows.length === 20 && chRows.length === 5 && allCutscenesDone;

  const startRef = prog.startedPlayingAt || batch.startedAt || now;
  const completedAt = prog.completedGameAt || now;
  const officialElapsedMs = Math.max(0, completedAt.getTime() - startRef.getTime());
  const completedBeforeDeadline = true;

  if (!prog.completedGameAt) {
    await db
      .update(playerProgress)
      .set({ completedGameAt: completedAt, updatedAt: now })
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
  const { ranked, shortageCount } = computeOfficialRankings(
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

  return { approvedCount: ranked.length, qualifiedCount: Math.min(72, ranked.length), shortageCount };
}

export function buildCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const escapeCell = (val: string | number | boolean | null | undefined) => {
    const s = val === null || val === undefined ? '' : String(val);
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
    })
    .from(competitionResults)
    .innerJoin(students, eq(competitionResults.studentId, students.id))
    .innerJoin(batches, eq(competitionResults.batchId, batches.id))
    .orderBy(
      desc(competitionResults.correctChallenges),
      asc(competitionResults.officialElapsedMs),
      asc(competitionResults.incorrectSubmissions)
    );

  const qualRows = await db.select().from(qualificationRecords);
  const qualMap = new Map(qualRows.map((q) => [q.studentId, q]));

  let filtered = rows.map((r) => {
    const q = qualMap.get(r.studentId);
    return {
      ...r,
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
