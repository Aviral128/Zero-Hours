import { describe, it, expect } from 'vitest';
import { SERVER_CHALLENGES, CHALLENGE_BY_ID, toPublicChallenge } from '../../src/server/puzzles/catalog.ts';
import { validateChallengeSubmission } from '../../src/server/puzzles/validators.ts';
import { CUTSCENES, CUTSCENE_SEQUENCE } from '../../src/shared/cutscenes.ts';
import { computeOfficialRankings } from '../../src/server/competition.ts';
import { WORLD_MAPS } from '../../src/shared/worldMaps.ts';

const VALID_SOLUTIONS: Record<string, Record<string, unknown>> = {
  // CHAPTER 1 (Q01–Q20)
  Q01: { answer: 'CARD_DESK_B' },
  Q02: { answer: 'CIRCLE' },
  Q03: { connections: { A: 'S3', B: 'S4', C: 'S1', D: 'S2' } },
  Q04: { answer: 112 },
  Q05: { code: 'power = 100\nif power == 100:\n    print("ONLINE")' },
  Q06: { connections: { R1: 'TURB', R2: 'COOL', R3: 'TEL', R4: 'SEC' } },
  Q07: { answer: 95 },
  Q08: { answer: 'COOLANT_PUMP' },
  Q09: { switches: { A: true, B: false, C: true, D: false } },
  Q10: { answer: 157 },
  Q11: { sequence: ['ALPHA', 'GAMMA', 'BETA', 'DELTA', 'EPSILON'] },
  Q12: { answer: '4729' },
  Q13: { sequence: ['CIRCLE', 'TRIANGLE', 'STAR', 'SQUARE', 'CIRCLE', 'STAR'] },
  Q14: { answer: 21 },
  Q15: { answer: 'B000' },
  Q16: {
    path: [
      [0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4],
    ],
  },
  Q17: { connections: { U: 'T4', V: 'T2', W: 'T1', BRK: 'T3' } },
  Q18: { answer: 6 },
  Q19: { code: 'stopped = True\naligned = True\nif stopped and aligned:\n    print("OPEN")' },
  Q20: { answer: '4268' },

  // CHAPTER 2 (Q21–Q40)
  Q21: { answer: 'TAPE_BAND7' },
  Q22: { answer: 745 },
  Q23: { answer: 'MIRA' },
  Q24: { answer: 221 },
  Q25: { answer: 24 },
  Q26: { answer: '8316' },
  Q27: { connections: { N: 'PD', E: 'PB', S: 'PA', W: 'PC' } },
  Q28: { beats: [['D'], ['F'], ['J'], ['K'], ['J'], ['F'], ['D'], ['K']] },
  Q29: { answer: 30 },
  Q30: { answer: 'PLL' },
  Q31: { beats: [['D'], ['REST'], ['J'], ['K'], ['REST'], ['F'], ['D'], ['REST']] },
  Q32: { values: [81, 729] },
  Q33: { switches: { P1: false, P2: true, P3: true, P4: false } },
  Q34: { code: 'for band in range(1, 4):\n    print(band)' },
  Q35: { sequence: ['STAR', 'SQUARE', 'CIRCLE', 'TRIANGLE', 'STAR', 'SQUARE'] },
  Q36: { answer: 'MUX' },
  Q37: {
    path: [
      [0, 0], [0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [2, 2], [2, 1], [2, 0], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4],
    ],
  },
  Q38: { left: [9, 16], right: [5, 7, 13] },
  Q39: { answer: 13 },
  Q40: { answer: 'ECHO_ROOT' },

  // CHAPTER 3 (Q41–Q60)
  Q41: { answer: 'DRIVE_M04' },
  Q42: { answer: 'ENTRY_C' },
  Q43: { answer: 'VIKRAM' },
  Q44: { selected: ['MIRA', 'CHRONO'] },
  Q45: { code: 'status = "OPEN"\nif status == "OPEN":\n    print("OK")' },
  Q46: { sequence: ['CAL', 'TAPE', 'ALERT', 'WIPE', 'AWAKE'] },
  Q47: { connections: { CH1: 'COBALT', CH2: 'AMBER', CH3: 'SILVER' } },
  Q48: { sequence: ['R1', 'R2', 'R3', 'R5', 'R4'] },
  Q49: { answer: 187 },
  Q50: { connections: { BLUE: 'RD2', GREEN: 'RD4', AMBER: 'RD1', IR: 'RD3' } },
  Q51: { answer: 'PROBE' },
  Q52: { answer: 13 },
  Q53: { answer: 800 },
  Q54: { connections: { CORE: 'P3', INDEX: 'P1', BACKUP: 'P4', MIRROR: 'P2' } },
  Q55: { switches: { X: true, Y: true, Z: false, W: false } },
  Q56: { code: 'score = 80\nif score >= 80:\n    print("RESTORED")' },
  Q57: { sequence: ['TRIANGLE', 'CIRCLE', 'SQUARE', 'STAR', 'CIRCLE', 'TRIANGLE', 'SQUARE'] },
  Q58: { answer: 12 },
  Q59: {
    path: [
      [0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 4], [0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5],
    ],
  },
  Q60: { answer: 'FAIRNESS' },

  // CHAPTER 4 (Q61–Q80)
  Q61: { answer: 'KEY_T2' },
  Q62: { answer: '6194' },
  Q63: { values: [49, 97] },
  Q64: { answer: 12 },
  Q65: { answer: 17 },
  Q66: { sequence: ['P2', 'P5', 'P1', 'P3', 'P4'] },
  Q67: { answer: 'SPOOF' },
  Q68: { connections: { ALPHA: 'NULL', BETA: 'CHRONO', GAMMA: 'PHASE' } },
  Q69: { answer: 55 },
  Q70: { sequence: ['SQUARE', 'STAR', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'STAR', 'CIRCLE'] },
  Q71: { beats: [['D'], ['F'], ['D', 'J'], ['K'], ['F', 'K'], ['J'], ['D', 'J'], ['K']] },
  Q72: { code: 'for n in range(1, 6):\n    print(n)' },
  Q73: { beats: [['D', 'K'], ['REST'], ['F', 'J'], ['D'], ['REST'], ['F', 'J'], ['K'], ['D', 'K']] },
  Q74: { connections: { FN: 'A4', FS: 'A2', FE: 'A3', FW: 'A1' } },
  Q75: { answer: 144 },
  Q76: {
    // START(0,0)E -> STRAIGHT(0,1)E-W[rot1] -> CORNER(0,2)S-W[rot2] -> CORNER(1,2)N-W[rot3] -> CORNER(1,1)E-S[rot1] -> CORNER(2,1)N-E[rot0] -> STRAIGHT(2,2)E-W[rot1] -> CORNER(2,3)S-W[rot2] -> GOAL(3,3)
    rotations: [
      [0, 1, 2, 0],
      [0, 1, 3, 0],
      [0, 0, 1, 2],
      [0, 0, 0, 0],
    ],
  },
  Q77: { left: [12, 18], right: [7, 9, 14] },
  Q78: { answer: 'FIELD_STEADY' },
  Q79: { answer: 19 },
  Q80: { answer: 13 },

  // CHAPTER 5 (Q81–Q100)
  Q81: { answer: 'CARD_C3' },
  Q82: { answer: 'FREQ' },
  Q83: { answer: 5850 },
  Q84: { answer: 67 },
  Q85: { connections: { CRYO: 'INJ_B', PLASMA: 'INJ_D', MAG: 'INJ_A', GND: 'INJ_C' } },
  Q86: { switches: { S1: true, S2: false, S3: true, S4: true } },
  Q87: { code: 'level = 5\nif level == 5:\n    print("GRANTED")' },
  Q88: { connections: { V1: 'OMEGA', V2: 'BETA', V3: 'ALPHA' } },
  Q89: { answer: 'MAG_COIL' },
  Q90: { sequence: ['S1', 'S2', 'S3', 'S4', 'S5'] },
  Q91: {
    path: [
      [0, 0], [0, 1], [0, 2], [1, 2], [1, 3], [1, 4], [2, 4], [3, 4], [3, 5], [4, 5], [5, 5],
    ],
  },
  Q92: { answer: 'OUTER' },
  Q93: { values: [135, 1215] },
  Q94: { answer: 16 },
  Q95: {
    // START(0,0)S -> STRAIGHT(1,0)N-S[rot0] -> CORNER(2,0)N-E[rot0] -> CORNER(2,1)N-W[rot3] -> CORNER(1,1)E-S[rot1] -> STRAIGHT(1,2)E-W[rot1] -> CORNER(1,3)S-W[rot2] -> STRAIGHT(2,3)N-S[rot0] -> GOAL(3,3)
    rotations: [
      [0, 0, 0, 0],
      [0, 1, 1, 2],
      [0, 3, 0, 0],
      [0, 0, 0, 0],
    ],
  },
  Q96: { left: [13, 19], right: [7, 9, 16] },
  Q97: { sequence: ['CIRCLE', 'STAR', 'TRIANGLE', 'SQUARE', 'STAR', 'CIRCLE', 'SQUARE', 'TRIANGLE'] },
  Q98: { answer: 'EVALUATION' },
  Q99: { sequence: ['HANDSHAKE', 'MERGE', 'RESTORE', 'SYNC', 'LOCK'] },
  Q100: { section1: '2', section2: '13', section3: '6' },
};

describe('CHRONOSPHERE: ZERO HOUR — 100-Challenge Catalog, 15 Python Trials & Validators', () => {
  it('defines exactly 100 challenges across 5 chapters and 20 obstacles, including 15 Python challenges', () => {
    expect(SERVER_CHALLENGES).toHaveLength(100);

    const pythonChallenges = SERVER_CHALLENGES.filter((c) => c.category === 'PYTHON_DEBUG');
    expect(pythonChallenges.length).toBe(15);

    // Verify 20 challenges per chapter and 5 per obstacle
    for (let ch = 1; ch <= 5; ch++) {
      expect(SERVER_CHALLENGES.filter((c) => c.chapterNumber === ch)).toHaveLength(20);
    }
    for (let obs = 1; obs <= 20; obs++) {
      expect(SERVER_CHALLENGES.filter((c) => c.obstacleNumber === obs)).toHaveLength(5);
    }

    // Verify all 100 official challenges are mapped inside the 5 interconnected 2.5D competition world maps
    const mappedIds = Object.values(WORLD_MAPS)
      .filter((m) => m.sectorId !== 'MOCK_TRAINING_SECTOR')
      .flatMap((m) => m.interactables.map((n) => n.challengeId));
    expect(new Set(mappedIds).size).toBe(100);
  });

  it('strips private validation rules and evidence rewards from public client payloads', () => {
    for (const c of SERVER_CHALLENGES) {
      const pub = toPublicChallenge(c) as unknown as Record<string, unknown>;
      expect(pub.validationRule).toBeUndefined();
      expect(pub.evidenceReward).toBeUndefined();
    }
  });

  it('validates all 100 canonical solutions and rejects invalid payloads', () => {
    for (const c of SERVER_CHALLENGES) {
      const validPayload = VALID_SOLUTIONS[c.id];
      expect(validPayload, `Missing test payload for ${c.id}`).toBeDefined();
      expect(validateChallengeSubmission(c.validationRule, validPayload), `${c.id} should accept valid solution`).toBe(true);
      expect(validateChallengeSubmission(c.validationRule, { answer: '__INVALID__' }), `${c.id} should reject invalid payload`).toBe(false);
    }
  });

  it('accepts valid alternate Python patches and balance solutions', () => {
    // Q45 also accepts single quotes around 'OPEN'
    expect(
      validateChallengeSubmission(CHALLENGE_BY_ID.Q45.validationRule, {
        code: "status = 'OPEN'\nif status == 'OPEN':\n    print(\"OK\")",
      })
    ).toBe(true);

    // Q38 reversed balance sides (both equal 25)
    expect(validateChallengeSubmission(CHALLENGE_BY_ID.Q38.validationRule, { left: [5, 7, 13], right: [9, 16] })).toBe(true);
    expect(validateChallengeSubmission(CHALLENGE_BY_ID.Q38.validationRule, { left: [5, 7], right: [9, 13, 16] })).toBe(false);
  });

  it('enforces all 10 expanded mandatory official story cutscenes with valid positive durations', () => {
    expect(CUTSCENE_SEQUENCE).toEqual([
      'CS01',
      'CS01B',
      'CS02',
      'CS02B',
      'CS03',
      'CS03B',
      'CS04',
      'CS04B',
      'CS05',
      'CS06',
    ]);
    for (const id of CUTSCENE_SEQUENCE) {
      expect(CUTSCENES[id]).toBeDefined();
      expect(CUTSCENES[id].beats.length).toBeGreaterThanOrEqual(4);
      expect(CUTSCENES[id].durationSec).toBeGreaterThanOrEqual(18);
    }
    const total = CUTSCENE_SEQUENCE.reduce((sum, id) => sum + CUTSCENES[id].durationSec, 0);
    expect(total).toBe(370);
  });

  it('ranks completions by Correct Count DESC, Official Elapsed Time ASC, Wrong Attempts ASC, and selects Top 10 per batch (20 total)', () => {
    const boysBatch = Array.from({ length: 12 }, (_, idx) => ({
      studentId: 100 + idx,
      batchId: 1,
      correctChallenges: 100 - Math.floor(idx / 3),
      officialElapsedMs: 1_500_000 + idx * 10_000,
      incorrectSubmissions: idx % 3,
      isValidCompletion: true,
      completedBeforeDeadline: true,
    }));
    const girlsBatch = Array.from({ length: 11 }, (_, idx) => ({
      studentId: 200 + idx,
      batchId: 2,
      correctChallenges: 94 - Math.floor(idx / 3),
      officialElapsedMs: 1_800_000 + idx * 10_000,
      incorrectSubmissions: idx % 2,
      isValidCompletion: true,
      completedBeforeDeadline: true,
    }));
    const invalidEntry = {
      studentId: 999,
      batchId: 1,
      correctChallenges: 100,
      officialElapsedMs: 900_000,
      incorrectSubmissions: 0,
      isValidCompletion: false,
      completedBeforeDeadline: true,
    };

    const summary = computeOfficialRankings([...girlsBatch, invalidEntry, ...boysBatch]);

    expect(summary.totalValidCompletions).toBe(23);
    expect(summary.qualifierTarget).toBe(20);
    expect(summary.qualifiersPerBatch).toBe(10);
    expect(summary.qualifiedCount).toBe(20);
    expect(summary.shortageCount).toBe(0);

    const qualifiedBoys = summary.ranked.filter((r) => r.batchId === 1 && r.qualified);
    const qualifiedGirls = summary.ranked.filter((r) => r.batchId === 2 && r.qualified);
    expect(qualifiedBoys).toHaveLength(10);
    expect(qualifiedGirls).toHaveLength(10);
    // Boys #11 and #12 must NOT qualify even though their score beats Girls #10
    const boy11 = summary.ranked.find((r) => r.batchId === 1 && r.batchRank === 11);
    expect(boy11?.qualified).toBe(false);
    // Girls #10 MUST qualify
    const girl10 = summary.ranked.find((r) => r.batchId === 2 && r.batchRank === 10);
    expect(girl10?.qualified).toBe(true);
    const girl11 = summary.ranked.find((r) => r.batchId === 2 && r.batchRank === 11);
    expect(girl11?.qualified).toBe(false);
  });

  it('never leaks CRITICAL/NOMINAL/WARNING spoiler flags in TECHNICAL_DIAGNOSIS telemetry', () => {
    const diagChallenges = SERVER_CHALLENGES.filter((c) => c.category === 'TECHNICAL_DIAGNOSIS');
    expect(diagChallenges.length).toBeGreaterThanOrEqual(7);
    for (const c of diagChallenges) {
      const telemetry = (c.interactiveConfig.telemetry as Array<Record<string, unknown>>) || [];
      expect(telemetry.length).toBeGreaterThan(0);
      for (const row of telemetry) {
        expect(row.status, `${c.id} telemetry row "${String(row.label)}" should not expose a status spoiler`).toBeUndefined();
      }
    }
  });

  it('generates both Admin Answer Key PDF and Questions-Only PDF from the updated 100-question catalog', async () => {
    const { generateAllQuestionsPdfBuffer } = await import('../../src/server/puzzles/questionsPdf.ts');
    const [withAnswers, questionsOnly] = await Promise.all([
      generateAllQuestionsPdfBuffer({ includeAnswers: true }),
      generateAllQuestionsPdfBuffer({ includeAnswers: false }),
    ]);

    expect(withAnswers.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(questionsOnly.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(withAnswers.byteLength).toBeGreaterThan(20_000);
    expect(questionsOnly.byteLength).toBeGreaterThan(15_000);
    expect(withAnswers.byteLength).toBeGreaterThan(questionsOnly.byteLength);
  });
});
