import { describe, expect, it } from 'vitest';
import {
  buildAdminQuestionBankPayload,
  getChallengeByIdForSet,
  getChallengesForSet,
  QUESTION_SET_METAS,
  TOTAL_QUESTION_SETS,
} from '../questionSets.ts';
import { validateChallengeSubmission, type ValidationRule } from '../validators.ts';
import { generateAllQuestionsPdfBuffer } from '../questionsPdf.ts';
import {
  canManageAdminTarget,
  hasSovereignPowers,
  isCoSovereign,
  isPrimarySovereign,
  sortAdminTeam,
} from '../../adminHierarchy.ts';

function solveMazeGrid(grid: string[]): Array<[number, number]> {
  const rows = grid.length;
  const cols = grid[0].length;
  let start: [number, number] = [0, 0];
  let goal: [number, number] = [0, 0];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === 'S') start = [r, c];
      if (grid[r][c] === 'G') goal = [r, c];
    }
  }

  const queue: Array<Array<[number, number]>> = [[start]];
  const visited = new Set<string>([`${start[0]},${start[1]}`]);
  const dirs: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (queue.length > 0) {
    const path = queue.shift()!;
    const [r, c] = path[path.length - 1];
    if (r === goal[0] && c === goal[1]) return path;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (grid[nr][nc] === '#') continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push([...path, [nr, nc]]);
    }
  }
  throw new Error('Maze has no valid path from S to G');
}

function solveBalanceScale(weights: number[]): { left: number[]; right: number[] } {
  const total = weights.reduce((a, b) => a + b, 0);
  const half = total / 2;
  const n = weights.length;
  for (let mask = 1; mask < (1 << n) - 1; mask++) {
    const left: number[] = [];
    const right: number[] = [];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        left.push(weights[i]);
        sum += weights[i];
      } else {
        right.push(weights[i]);
      }
    }
    if (sum === half) return { left, right };
  }
  throw new Error(`No equal partition found for weights [${weights.join(', ')}]`);
}

function solvePipeGrid(rule: Extract<ValidationRule, { type: 'ROTATING_PIPE_GRID' }>): number[][] {
  const { rows, cols, baseTiles, start, goal } = rule;
  const PIPE_OPENINGS: Record<string, number[]> = {
    STRAIGHT: [0, 2],
    CORNER: [0, 1],
    TEE: [0, 1, 2],
    CROSS: [0, 1, 2, 3],
    START: [1, 2],
    GOAL: [0, 3],
    BLOCK: [],
  };
  const dr = [-1, 0, 1, 0];
  const dc = [0, 1, 0, -1];
  const opp = [2, 3, 0, 1];

  // State-space BFS respecting each tile's rotatable pipe geometry (STRAIGHT cannot turn, CORNER cannot go straight)
  type Node = {
    r: number;
    c: number;
    enterDir: number | null;
    trail: Array<{ r: number; c: number; rot: number }>;
  };

  const queue: Node[] = [{ r: start[0], c: start[1], enterDir: null, trail: [{ r: start[0], c: start[1], rot: 0 }] }];
  const visited = new Set<string>([`${start[0]},${start[1]},start`]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const tileType = baseTiles[cur.r][cur.c];
    const baseOpen = PIPE_OPENINGS[tileType] || [];
    const fixed = tileType === 'START' || tileType === 'GOAL' || tileType === 'BLOCK';
    const rotOptions = fixed ? [0] : [0, 1, 2, 3];

    for (const rot of rotOptions) {
      const openDirs = baseOpen.map((d) => (d + rot) % 4);
      if (cur.enterDir !== null && !openDirs.includes(cur.enterDir)) continue;

      if (cur.r === goal[0] && cur.c === goal[1]) {
        const rotations = Array.from({ length: rows }, () => Array(cols).fill(0));
        for (const step of cur.trail) {
          rotations[step.r][step.c] = step.rot;
        }
        rotations[cur.r][cur.c] = rot;
        return rotations;
      }

      for (const outDir of openDirs) {
        if (outDir === cur.enterDir) continue;
        const nr = cur.r + dr[outDir];
        const nc = cur.c + dc[outDir];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (baseTiles[nr][nc] === 'BLOCK') continue;
        const nextEnter = opp[outDir];
        const stateKey = `${nr},${nc},${nextEnter}`;
        if (visited.has(stateKey)) continue;
        visited.add(stateKey);
        const nextTrail = [...cur.trail.slice(0, -1), { r: cur.r, c: cur.c, rot }, { r: nr, c: nc, rot: 0 }];
        queue.push({ r: nr, c: nc, enterDir: nextEnter, trail: nextTrail });
      }
    }
  }
  throw new Error('Pipe grid has no physically solvable rotation configuration');
}

function buildValidPayload(rule: ValidationRule, initialCode?: string): Record<string, unknown> {
  switch (rule.type) {
    case 'EXACT_STRING':
      return { answer: rule.expected };
    case 'EXACT_NUMBER':
      return { answer: rule.expected };
    case 'NUMBER_LIST':
      return { values: rule.expected };
    case 'ORDERED_LIST':
      return { sequence: rule.expected };
    case 'UNORDERED_SET':
      return { selected: [...rule.expected].reverse() };
    case 'MAP_EXACT':
      return { connections: rule.expected };
    case 'ANY_OF_MAPS':
      return { switches: rule.expectedList[0] };
    case 'BALANCE_SCALE':
      return solveBalanceScale(rule.weights);
    case 'MAZE_GRID':
      return { path: solveMazeGrid(rule.grid) };
    case 'ROTATING_PIPE_GRID':
      return { rotations: solvePipeGrid(rule) };
    case 'RHYTHM_PATTERN':
      return { beats: rule.expectedBeats };
    case 'PYTHON_PATCH': {
      // Build a clean snippet containing mustContainAll and matching requiredPattern
      const base = initialCode ?? '';
      let sample = rule.requiredPattern
        .replace(/\\s\*/g, ' ')
        .replace(/\\s\+/g, ' ')
        .replace(/\[\\"\\'\]/g, '"')
        .replace(/\["'\]/g, '"')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\[/g, '[')
        .replace(/\\\]/g, ']')
        .replace(/\\\+/g, '+')
        .replace(/\\\*/g, '*')
        .replace(/\\\./g, '.')
        .replace(/\(\?:([^)|]+)\|[^)]+\)/g, '$1')
        .replace(/\(([^)|]+)\|[^)]+\)/g, '$1')
        .replace(/\[['"]?([^\]'"]+)['"]?\]/g, '$1');
      // If regex still doesn't match, patch common Python patterns cleanly
      const re = new RegExp(rule.requiredPattern, 'm');
      if (!re.test(sample)) {
        const candidates = [
          base.replace(/return\s+([^+\n]+)-\s*([^+\n]+)/, 'return $1 + $2'),
          base.replace(/\s*-\s*/g, ' + '),
          base.replace(/<\s*/g, '>= '),
          base.replace(/>=\s*/g, '< '),
          base.replace(/!=\s*/g, '== '),
          base.replace(/==\s*/g, '!= '),
          base.replace(/%\s*2\s*==\s*1/g, '% 2 == 0'),
          base.replace(/range\(([^,)]+),\s*([^)]+)\)/, 'range($1, $2 + 1)'),
          `${(rule.mustContainAll || []).join('\n')}\n${sample}`,
        ];
        const found = candidates.find(
          (c) =>
            re.test(c) &&
            (rule.mustContainAll || []).every((s) => c.includes(s)) &&
            (rule.forbiddenSubstrings || []).every((f) => !c.includes(f))
        );
        if (found) return { code: found };
      }
      const extras = (rule.mustContainAll || []).filter((s) => !sample.includes(s));
      const finalCode = [...extras, sample].join('\n');
      return { code: finalCode };
    }
    case 'FINAL_PROTOCOL_3_PART':
      return { section1: rule.part1, section2: rule.part2, section3: rule.part3 };
  }
}

describe('5-Set 500-Question Official Catalog', () => {
  it('contains exactly 5 sets × 100 questions = 500 questions with valid answer keys', () => {
    const bank = buildAdminQuestionBankPayload();
    expect(bank.totalSets).toBe(TOTAL_QUESTION_SETS);
    expect(bank.totalQuestionsAcrossAllSets).toBe(500);
    expect(bank.sets).toHaveLength(5);

    for (let setNum = 1; setNum <= 5; setNum++) {
      const list = getChallengesForSet(setNum);
      expect(list).toHaveLength(100);
      const ids = new Set(list.map((c) => c.id));
      expect(ids.size).toBe(100);

      // Every question in every set must pass server validator with its computed solution
      // and reject an empty/invalid payload.
      for (const q of list) {
        const validPayload = buildValidPayload(
          q.validationRule,
          typeof q.interactiveConfig?.initialCode === 'string' ? q.interactiveConfig.initialCode : undefined
        );
        const pass = validateChallengeSubmission(q.validationRule, validPayload);
        expect(pass, `Set ${setNum} ${q.id} (${q.validationRule.type}) failed valid payload`).toBe(true);

        const fail = validateChallengeSubmission(q.validationRule, { answer: '__DEFINITELY_WRONG_99999__' });
        expect(fail, `Set ${setNum} ${q.id} unexpectedly accepted invalid payload`).toBe(false);
      }
    }
  });

  it('produces genuinely distinct prompts/answers across Sets 1–5 and synchronizes Q20/Q80/Q98 -> Q100 per set', () => {
    const finalCodes = new Set<string>();
    for (let setNum = 1; setNum <= 5; setNum++) {
      const meta = QUESTION_SET_METAS[setNum - 1];
      const q80 = getChallengeByIdForSet(setNum, 'Q80')!;
      const q100 = getChallengeByIdForSet(setNum, 'Q100')!;

      expect(validateChallengeSubmission(q80.validationRule, { answer: Number(meta.protocolFragments.part2) })).toBe(true);
      expect(
        validateChallengeSubmission(q100.validationRule, {
          section1: meta.protocolFragments.part1,
          section2: meta.protocolFragments.part2,
          section3: meta.protocolFragments.part3,
        })
      ).toBe(true);
      finalCodes.add(meta.protocolFragments.combined);
    }
    expect(finalCodes.size).toBe(5);

    // Ensure high cross-set differentiation on representative stations
    const set1 = getChallengesForSet(1);
    for (let setNum = 2; setNum <= 5; setNum++) {
      const variant = getChallengesForSet(setNum);
      let diffCount = 0;
      for (let i = 0; i < 100; i++) {
        if (JSON.stringify(set1[i].validationRule) !== JSON.stringify(variant[i].validationRule)) {
          diffCount++;
        }
      }
      expect(diffCount).toBeGreaterThanOrEqual(80);
    }
  });

  it('generates valid set-wise PDFs for single sets and all 500 questions', async () => {
    const set2Pdf = await generateAllQuestionsPdfBuffer({ includeAnswers: true, setNumber: 2 });
    expect(set2Pdf.subarray(0, 4).toString('utf8')).toBe('%PDF');
    expect(set2Pdf.length).toBeGreaterThan(20_000);

    const allPdf = await generateAllQuestionsPdfBuffer({ includeAnswers: true, setNumber: 'ALL' });
    expect(allPdf.subarray(0, 4).toString('utf8')).toBe('%PDF');
    expect(allPdf.length).toBeGreaterThan(set2Pdf.length * 3);
  }, 30_000);
});

describe('Admin Hierarchy & Sovereign Protection Rules', () => {
  const aviral = { id: 5, username: 'aviralsultaniya', displayName: 'Aviral Sultaniya', role: 'SUPER_ADMIN' };
  const ridhima = { id: 16, username: 'ridhimabaghel', displayName: 'Ridhima Baghel', role: 'SUPER_ADMIN' };
  const otherSAdmin = { id: 20, username: 'tanaygiriya', displayName: 'Tanay Giriya', role: 'SUPER_ADMIN' };
  const stdAdmin = { id: 21, username: 'normaladmin', displayName: 'Standard Admin', role: 'ADMIN' };

  it('identifies sovereign accounts and grants silent special powers to both Aviral and Ridhima only', () => {
    expect(isPrimarySovereign(aviral)).toBe(true);
    expect(isCoSovereign(ridhima)).toBe(true);
    expect(hasSovereignPowers(aviral)).toBe(true);
    expect(hasSovereignPowers(ridhima)).toBe(true);
    expect(hasSovereignPowers(otherSAdmin)).toBe(false);
    expect(hasSovereignPowers(stdAdmin)).toBe(false);
  });

  it('prevents anyone (including Ridhima) from demoting, deleting, or modifying Aviral', () => {
    expect(canManageAdminTarget(ridhima, aviral, 'DEMOTE').allowed).toBe(false);
    expect(canManageAdminTarget(ridhima, aviral, 'DELETE').allowed).toBe(false);
    expect(canManageAdminTarget(ridhima, aviral, 'PASSWORD').allowed).toBe(false);
    expect(canManageAdminTarget(ridhima, aviral, 'REVOKE_SESSIONS').allowed).toBe(false);
    expect(canManageAdminTarget(otherSAdmin, aviral, 'DEMOTE').allowed).toBe(false);
    expect(canManageAdminTarget(aviral, aviral, 'DEMOTE').allowed).toBe(false);
    expect(canManageAdminTarget(aviral, aviral, 'DELETE').allowed).toBe(false);
    expect(canManageAdminTarget(aviral, aviral, 'PASSWORD').allowed).toBe(true);
  });

  it('protects Ridhima from everyone except Aviral', () => {
    expect(canManageAdminTarget(otherSAdmin, ridhima, 'DEMOTE').allowed).toBe(false);
    expect(canManageAdminTarget(otherSAdmin, ridhima, 'DELETE').allowed).toBe(false);
    expect(canManageAdminTarget(otherSAdmin, ridhima, 'PASSWORD').allowed).toBe(false);
    expect(canManageAdminTarget(otherSAdmin, ridhima, 'REVOKE_SESSIONS').allowed).toBe(false);
    expect(canManageAdminTarget(aviral, ridhima, 'DEMOTE').allowed).toBe(true);
    expect(canManageAdminTarget(aviral, ridhima, 'PASSWORD').allowed).toBe(true);
    expect(canManageAdminTarget(ridhima, otherSAdmin, 'DEMOTE').allowed).toBe(true);
    expect(canManageAdminTarget(ridhima, stdAdmin, 'DELETE').allowed).toBe(true);
  });

  it('sorts S Admins strictly above Admins on the Admin Team roster', () => {
    const sorted = sortAdminTeam([stdAdmin, otherSAdmin, ridhima, aviral]);
    const roles = sorted.map((a) => a.role);
    expect(roles).toEqual(['SUPER_ADMIN', 'SUPER_ADMIN', 'SUPER_ADMIN', 'ADMIN']);
    expect(sorted[0].username).toBe('aviralsultaniya');
    expect(sorted[1].username).toBe('ridhimabaghel');
  });
});
