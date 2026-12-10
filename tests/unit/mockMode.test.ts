import { describe, expect, it } from 'vitest';
import {
  getMockStudentSlotMapping,
  getShuffledMockChallengeForStudent,
  MOCK_SERVER_CHALLENGES,
} from '../../src/server/puzzles/mockCatalog.ts';
import { generateMockQuestionsPdfBuffer } from '../../src/server/puzzles/questionsPdf.ts';
import { SERVER_CHALLENGES } from '../../src/server/puzzles/catalog.ts';
import { validateChallengeSubmission, validateMazePath } from '../../src/server/puzzles/validators.ts';
import { WORLD_MAPS } from '../../src/shared/worldMaps.ts';
import { CUTSCENES, MOCK_CUTSCENE_SEQUENCE } from '../../src/shared/cutscenes.ts';
import { MOCK_OBSTACLES_COUNT, MOCK_TOTAL_CHALLENGES } from '../../src/shared/types.ts';

describe('Isolated 20-Question Mock Mode Round 2 Catalog & Map', () => {
  it('defines exactly 20 unique mock challenges (M01-M20) with zero ID overlap with official 100Q catalog', () => {
    expect(MOCK_SERVER_CHALLENGES.length).toBe(MOCK_TOTAL_CHALLENGES);
    expect(MOCK_TOTAL_CHALLENGES).toBe(20);
    expect(MOCK_OBSTACLES_COUNT).toBe(4);

    const mockIds = new Set(MOCK_SERVER_CHALLENGES.map((c) => c.id));
    const realIds = new Set(SERVER_CHALLENGES.map((c) => c.id));
    expect(mockIds.size).toBe(20);

    for (let i = 1; i <= 20; i++) {
      const id = `M${String(i).padStart(2, '0')}`;
      expect(mockIds.has(id)).toBe(true);
      expect(realIds.has(id)).toBe(false);
    }
  });

  it('covers all 12 interactive puzzle engines across the 20 mock stations', () => {
    const categories = new Set(MOCK_SERVER_CHALLENGES.map((c) => c.category));
    const required = [
      'HIDDEN_OBJECT',
      'LOCK_AND_KEY',
      'WIRING',
      'MAZE',
      'DETECTIVE',
      'TECHNICAL_DIAGNOSIS',
      'LOGIC',
      'MEMORY',
      'RHYTHM',
      'PHYSICS',
      'MATHEMATICS',
      'PYTHON_DEBUG',
    ];
    for (const cat of required) {
      expect(categories.has(cat as (typeof MOCK_SERVER_CHALLENGES)[number]['category'])).toBe(true);
    }
  });

  it('matches MOCK_TRAINING_SECTOR map interactables (20 stations across 4 chambers) and mock cutscenes', () => {
    const map = WORLD_MAPS.MOCK_TRAINING_SECTOR;
    expect(map).toBeDefined();
    expect(map.rooms.length).toBe(4);
    expect(map.doors.length).toBe(MOCK_OBSTACLES_COUNT - 1);
    expect(map.interactables.length).toBe(20);

    const mapChallengeIds = new Set(map.interactables.map((n) => n.challengeId));
    for (const c of MOCK_SERVER_CHALLENGES) {
      expect(mapChallengeIds.has(c.id)).toBe(true);
    }

    for (const csId of MOCK_CUTSCENE_SEQUENCE) {
      expect(CUTSCENES[csId]).toBeDefined();
    }
  });

  it('validates M11 6x6 maze solvability, M10/M14/M19 answers, and M20 three-part finale code 9584 (9, 58, 4)', () => {
    const m11 = MOCK_SERVER_CHALLENGES.find((c) => c.id === 'M11')!;
    expect(m11.validationRule.type).toBe('MAZE_GRID');
    if (m11.validationRule.type === 'MAZE_GRID') {
      const validPath = [
        [0, 0],
        [0, 1],
        [0, 2],
        [1, 2],
        [2, 2],
        [2, 1],
        [2, 0],
        [3, 0],
        [4, 0],
        [4, 1],
        [4, 2],
        [4, 3],
        [4, 4],
        [5, 4],
        [5, 5],
      ];
      expect(validateMazePath(m11.validationRule.grid, validPath)).toBe(true);
    }

    const m10 = MOCK_SERVER_CHALLENGES.find((c) => c.id === 'M10')!;
    expect(
      validateChallengeSubmission(m10.validationRule, {
        code: 'total = 0\nfor k in range(2, 7):\n    total = total + k\nprint(total)',
      })
    ).toBe(true);
    expect(
      validateChallengeSubmission(m10.validationRule, {
        code: 'total = 0\nfor k in range(2, 7):\n    total += k\nprint(total)',
      })
    ).toBe(true);

    const m14 = MOCK_SERVER_CHALLENGES.find((c) => c.id === 'M14')!;
    expect(validateChallengeSubmission(m14.validationRule, { values: [31, 127] })).toBe(true);
    expect(validateChallengeSubmission(m14.validationRule, { values: [31, 125] })).toBe(false);

    const m19 = MOCK_SERVER_CHALLENGES.find((c) => c.id === 'M19')!;
    expect(validateChallengeSubmission(m19.validationRule, { answer: '24' })).toBe(true);

    const m20 = MOCK_SERVER_CHALLENGES.find((c) => c.id === 'M20')!;
    expect(m20).toBeDefined();
    expect(
      validateChallengeSubmission(m20.validationRule, {
        section1: '9',
        section2: '58',
        section3: '4',
      })
    ).toBe(true);
    expect(
      validateChallengeSubmission(m20.validationRule, {
        section1: '7',
        section2: '43',
        section3: '8',
      })
    ).toBe(false);
  });

  it('shuffles mock stations deterministically per student while pinning M20 at slot 20', () => {
    const s1 = getShuffledMockChallengeForStudent(101, 'M20');
    const s2 = getShuffledMockChallengeForStudent(999, 'M20');
    expect(s1?.sourceChallengeId).toBe('M20');
    expect(s2?.sourceChallengeId).toBe('M20');
    expect(s1?.effectiveDef.id).toBe('M20');

    const a1 = getShuffledMockChallengeForStudent(101, 'M02');
    const a2 = getShuffledMockChallengeForStudent(101, 'M02');
    expect(a1?.sourceChallengeId).toBe(a2?.sourceChallengeId);
    expect(a1?.effectiveDef.title).toBe(a2?.effectiveDef.title);

    const slotMap = getMockStudentSlotMapping(101);
    expect(slotMap.size).toBe(20);
    expect(slotMap.get('M20')).toBe('M20');
  });

  it('generates both Mock 20-Question Master Answer Key PDF and Questions-Only Booklet PDF', async () => {
    const [masterPdf, bookletPdf] = await Promise.all([
      generateMockQuestionsPdfBuffer({ includeAnswers: true }),
      generateMockQuestionsPdfBuffer({ includeAnswers: false }),
    ]);

    expect(masterPdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(bookletPdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(masterPdf.length).toBeGreaterThan(8000);
    expect(bookletPdf.length).toBeGreaterThan(6000);
    expect(masterPdf.length).toBeGreaterThan(bookletPdf.length);
  });
});
