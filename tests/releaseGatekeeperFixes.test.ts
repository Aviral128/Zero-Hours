import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildCsv, computeOfficialRankings } from '../src/server/competition.ts';
import { sanitizeBatchCode } from '../src/server/codeUtils.ts';
import { validateChallengeSubmission } from '../src/server/puzzles/validators.ts';
import { checkMockCutsceneEligibility, checkRealCutsceneEligibility } from '../src/server/cutsceneGuards.ts';
import { canvasToBlobWithFallback, dataUrlToBlob } from '../src/utils/certificateGenerator.ts';

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('Release Gatekeeper Security & Correctness Fixes', () => {
  it('F-04: neutralizes spreadsheet formula injection in CSV exports while preserving negative numbers', () => {
    const csv = buildCsv(
      ['Name', 'Formula', 'Offset'],
      [
        ['=HYPERLINK("http://evil.test","Click")', '+cmd|\' /C calc\'!A0', -42],
        ['@SUM(A1:A2)', '-1+1', -3.14],
        ['\t=1+1', 'Normal Name', 'A, "B"'],
      ]
    );
    const lines = csv.split('\n');
    expect(lines[1]).toBe('"\'=HYPERLINK(""http://evil.test"",""Click"")",\'+cmd|\' /C calc\'!A0,-42');
    expect(lines[2]).toBe('\'@SUM(A1:A2),\'-1+1,-3.14');
    expect(lines[3]).toBe('\'\t=1+1,Normal Name,"A, ""B"""');
  });

  it('F-06: accepts valid 2-character batch codes like B1 and rejects invalid ones', () => {
    expect(sanitizeBatchCode('B1')).toEqual({ ok: true, batchCode: 'B1' });
    expect(sanitizeBatchCode('M9')).toEqual({ ok: true, batchCode: 'M9' });
    expect(sanitizeBatchCode('BATCH-01')).toEqual({ ok: true, batchCode: 'BATCH-01' });
    expect(sanitizeBatchCode('A').ok).toBe(false);
    expect(sanitizeBatchCode('-B1').ok).toBe(false);
    expect(sanitizeBatchCode('B1!').ok).toBe(false);
  });

  it('F-13: safely returns false instead of throwing on malformed PYTHON_PATCH regex patterns', () => {
    const badRule = {
      type: 'PYTHON_PATCH' as const,
      expectedSnippet: 'return x',
      requiredPattern: '[unclosed_regex(',
    };
    expect(() => validateChallengeSubmission(badRule, { code: 'return x' })).not.toThrow();
    expect(validateChallengeSubmission(badRule, { code: 'return x' })).toBe(false);
  });

  it('F-02: blocks premature cutscene progression (including CS06/MCS02) until prerequisites are satisfied', () => {
    const freshReal = {
      currentChapter: 1,
      completedChapters: [],
      completedObstacles: [],
      completedChallenges: [],
    };
    expect(checkRealCutsceneEligibility('CS01', freshReal).allowed).toBe(true);
    expect(checkRealCutsceneEligibility('CS01B', freshReal).allowed).toBe(false);
    expect(checkRealCutsceneEligibility('CS02', freshReal).allowed).toBe(false);
    expect(checkRealCutsceneEligibility('CS06', freshReal).allowed).toBe(false);
    expect(checkRealCutsceneEligibility('MCS01', freshReal).allowed).toBe(false);

    const all100 = Array.from({ length: 100 }, (_, i) => `Q${String(i + 1).padStart(2, '0')}`);
    expect(
      checkRealCutsceneEligibility('CS06', {
        currentChapter: 5,
        completedChapters: [1, 2, 3, 4, 5],
        completedObstacles: Array.from({ length: 20 }, (_, i) => i + 1),
        completedChallenges: all100,
      }).allowed
    ).toBe(true);

    const freshMock = { completedObstacles: [], completedChallenges: [] };
    expect(checkMockCutsceneEligibility('MCS01', freshMock).allowed).toBe(true);
    expect(checkMockCutsceneEligibility('MCS01B', freshMock).allowed).toBe(false);
    expect(checkMockCutsceneEligibility('MCS02A', freshMock).allowed).toBe(false);
    expect(checkMockCutsceneEligibility('MCS02', freshMock).allowed).toBe(false);

    const all20 = Array.from({ length: 20 }, (_, i) => `M${String(i + 1).padStart(2, '0')}`);
    expect(
      checkMockCutsceneEligibility('MCS02', {
        completedObstacles: [1, 2, 3, 4],
        completedChallenges: all20,
      }).allowed
    ).toBe(true);
  });

  it('Gatekeeper F-02: contains zero raw /src/assets/ URL literals in client source code', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const offenders: string[] = [];
    for (const file of collectTsFiles(srcRoot)) {
      if (file.endsWith(path.join('shared', 'imageAssets.ts'))) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('/src/assets/')) {
        offenders.push(path.relative(process.cwd(), file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('Gatekeeper F-14: computeOfficialRankings scales qualifierTarget dynamically by active batches', () => {
    const res = computeOfficialRankings([
      {
        studentId: 1,
        batchId: 10,
        correctChallenges: 95,
        officialElapsedMs: 2_000_000,
        incorrectSubmissions: 2,
        isValidCompletion: true,
        completedBeforeDeadline: true,
      },
      {
        studentId: 2,
        batchId: 20,
        correctChallenges: 95,
        officialElapsedMs: 1_900_000,
        incorrectSubmissions: 5,
        isValidCompletion: true,
        completedBeforeDeadline: true,
      },
      {
        studentId: 3,
        batchId: 20,
        correctChallenges: 95,
        officialElapsedMs: 1_900_000,
        incorrectSubmissions: 1,
        isValidCompletion: true,
        completedBeforeDeadline: true,
      },
    ]);
    expect(res.qualifierTarget).toBe(2 * res.qualifiersPerBatch);
    expect(res.ranked.map((r) => r.studentId)).toEqual([3, 2, 1]);
  });

  it('Gatekeeper F-12: certificate export falls back to dataURL when canvas.toBlob returns null', async () => {
    const tinyPngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const fakeCanvas = {
      toBlob: (cb: (b: Blob | null) => void) => cb(null),
      toDataURL: () => tinyPngDataUrl,
    } as unknown as HTMLCanvasElement;

    const blob = await canvasToBlobWithFallback(fakeCanvas, 'image/png', 1.0);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBeGreaterThan(20);

    const direct = dataUrlToBlob(tinyPngDataUrl, 'image/png');
    expect(direct.size).toBe(blob.size);
  });

  it('Gatekeeper F-01: server.ts restricts /assets/aistudio/* strictly to allowlisted brand assets', () => {
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    expect(serverSrc).toContain('/assets/aistudio/');
    expect(serverSrc).toContain('PUBLIC_AISTUDIO_ASSETS');
    expect(serverSrc).toContain('/assets/aistudio/chronosphere-logo_d1f2b608.webp');
  });
});
