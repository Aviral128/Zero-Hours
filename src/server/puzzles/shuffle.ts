import crypto from 'crypto';
import { CHALLENGE_BY_ID, SERVER_CHALLENGES, type ServerChallengeDef } from './catalog.ts';
import { getChallengeByIdForSet, normalizeQuestionSet } from './questionSets.ts';

const SHUFFLE_SALT = 'chronosphere-zero-hour-shuffle-v1';

/**
 * Deterministic 32-bit PRNG (Mulberry32) seeded from SHA-256(salt + studentId + chapter).
 * Guarantees:
 * - Same student ALWAYS gets the exact same shuffled question order across refreshes, logins, and crash recovery.
 * - Every distinct student gets a different shuffled question set within each chapter.
 */
function createSeededRng(studentId: number, chapterNumber: number): () => number {
  const hash = crypto
    .createHash('sha256')
    .update(`${SHUFFLE_SALT}:student:${studentId}:chapter:${chapterNumber}`)
    .digest();
  let state = hash.readUInt32BE(0) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes a deterministic mapping from physical facility station slot ID (Q01–Q100)
 * to the content challenge ID assigned to that student.
 *
 * Shuffles within each sector/chapter:
 * - Chapter 1: Q01–Q20 shuffled among slots Q01–Q20
 * - Chapter 2: Q21–Q40 shuffled among slots Q21–Q40
 * - Chapter 3: Q41–Q60 shuffled among slots Q41–Q60
 * - Chapter 4: Q61–Q80 shuffled among slots Q61–Q80
 * - Chapter 5: Q81–Q99 shuffled among slots Q81–Q99; Q100 remains pinned as the Final Protocol
 */
export function getStudentSlotMapping(studentId: number): Map<string, string> {
  const mapping = new Map<string, string>();

  for (let chapter = 1; chapter <= 5; chapter++) {
    const chapterSlots = SERVER_CHALLENGES.filter(
      (c) => c.chapterNumber === chapter && c.id !== 'Q100'
    ).map((c) => c.id);

    const shuffled = [...chapterSlots];
    const rng = createSeededRng(studentId, chapter);

    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    for (let i = 0; i < chapterSlots.length; i++) {
      mapping.set(chapterSlots[i], shuffled[i]);
    }
  }

  // Final Protocol console Q100 is always pinned to slot Q100
  if (CHALLENGE_BY_ID['Q100']) {
    mapping.set('Q100', 'Q100');
  }

  return mapping;
}

/**
 * Returns the effective ServerChallengeDef for a student interacting with a physical station slot (`slotId`).
 * Preserves the physical slot's spatial identity (`id`, `chapterNumber`, `obstacleNumber`, `obstacleTitle`,
 * `orderIndex`, `environmentEffect`) while substituting the student's deterministically shuffled question
 * content from the batch's assigned Question Set (Set 1..5).
 */
export function getShuffledChallengeForStudent(
  studentId: number,
  slotId: string,
  questionSet: number = 1
): { effectiveDef: ServerChallengeDef; sourceChallengeId: string; questionSet: number } | null {
  const normalizedSlot = slotId.trim().toUpperCase();
  const slotDef = CHALLENGE_BY_ID[normalizedSlot];
  if (!slotDef) return null;

  const setNum = normalizeQuestionSet(questionSet);
  const mapping = getStudentSlotMapping(studentId);
  const sourceId = mapping.get(normalizedSlot) || normalizedSlot;
  const contentDef = getChallengeByIdForSet(setNum, sourceId) || CHALLENGE_BY_ID[sourceId] || slotDef;

  const effectiveDef: ServerChallengeDef = {
    ...contentDef,
    id: slotDef.id,
    chapterNumber: slotDef.chapterNumber,
    obstacleNumber: slotDef.obstacleNumber,
    obstacleTitle: slotDef.obstacleTitle,
    orderIndex: slotDef.orderIndex,
    environmentEffect: slotDef.environmentEffect,
  };

  return { effectiveDef, sourceChallengeId: contentDef.id, questionSet: setNum };
}
