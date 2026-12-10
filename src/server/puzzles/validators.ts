/**
 * SERVER-ONLY PUZZLE VALIDATOR ENGINE
 * Never import this file from client-side bundles.
 */

export type ValidationRule =
  | { type: 'EXACT_STRING'; expected: string; caseInsensitive?: boolean }
  | { type: 'EXACT_NUMBER'; expected: number; tolerance?: number }
  | { type: 'NUMBER_LIST'; expected: number[] }
  | { type: 'ORDERED_LIST'; expected: string[] }
  | { type: 'UNORDERED_SET'; expected: string[] }
  | { type: 'MAP_EXACT'; expected: Record<string, string> }
  | { type: 'ANY_OF_MAPS'; expectedList: Array<Record<string, boolean | number | string>> }
  | { type: 'BALANCE_SCALE'; weights: number[] }
  | { type: 'MAZE_GRID'; grid: string[] }
  | { type: 'ROTATING_PIPE_GRID'; rows: number; cols: number; start: [number, number]; goal: [number, number]; baseTiles: string[][] }
  | { type: 'RHYTHM_PATTERN'; expectedBeats: string[][]; minAccuracy: number }
  | { type: 'PYTHON_PATCH'; requiredPattern: string; forbiddenSubstrings?: string[]; mustContainAll?: string[] }
  | { type: 'FINAL_PROTOCOL_3_PART'; part1: string; part2: string; part3: string; combined: string };

const PIPE_CONNECTIONS: Record<string, number[]> = {
  // Directions: 0=N, 1=E, 2=S, 3=W
  STRAIGHT: [0, 2],
  CORNER: [0, 1],
  TEE: [0, 1, 2],
  CROSS: [0, 1, 2, 3],
  START: [1, 2],
  GOAL: [0, 3],
  BLOCK: [],
};

function rotateDirs(dirs: number[], rotations: number): number[] {
  const r = ((rotations % 4) + 4) % 4;
  return dirs.map((d) => (d + r) % 4);
}

export function validateMazePath(grid: string[], path: unknown): boolean {
  if (!Array.isArray(path) || path.length < 2) return false;
  const rows = grid.length;
  const cols = grid[0].length;

  let startR = -1;
  let startC = -1;
  let goalR = -1;
  let goalC = -1;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === 'S') {
        startR = r;
        startC = c;
      }
      if (grid[r][c] === 'G') {
        goalR = r;
        goalC = c;
      }
    }
  }

  const pts: Array<[number, number]> = [];
  for (const step of path) {
    if (!Array.isArray(step) || step.length !== 2) return false;
    const [r, c] = step;
    if (typeof r !== 'number' || typeof c !== 'number' || !Number.isInteger(r) || !Number.isInteger(c)) {
      return false;
    }
    if (r < 0 || r >= rows || c < 0 || c >= cols) return false;
    if (grid[r][c] === '#') return false;
    pts.push([r, c]);
  }

  if (pts[0][0] !== startR || pts[0][1] !== startC) return false;
  const last = pts[pts.length - 1];
  if (last[0] !== goalR || last[1] !== goalC) return false;

  for (let i = 1; i < pts.length; i++) {
    const dr = Math.abs(pts[i][0] - pts[i - 1][0]);
    const dc = Math.abs(pts[i][1] - pts[i - 1][1]);
    if (dr + dc !== 1) return false; // Strictly orthogonal 1-step moves
  }

  return true;
}

export function validateRotatingPipeGrid(
  rows: number,
  cols: number,
  start: [number, number],
  goal: [number, number],
  baseTiles: string[][],
  rotations: unknown
): boolean {
  if (!Array.isArray(rotations) || rotations.length !== rows) return false;
  const rotGrid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const row = rotations[r];
    if (!Array.isArray(row) || row.length !== cols) return false;
    rotGrid.push(
      row.map((v) => (typeof v === 'number' && Number.isInteger(v) ? ((v % 4) + 4) % 4 : 0))
    );
  }

  const dr = [-1, 0, 1, 0];
  const dc = [0, 1, 0, -1];
  const opp = [2, 3, 0, 1];

  const visited = new Set<string>();
  const queue: Array<[number, number]> = [start];
  visited.add(`${start[0]},${start[1]}`);

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    if (r === goal[0] && c === goal[1]) return true;

    const tileType = baseTiles[r][c];
    const openDirs = rotateDirs(PIPE_CONNECTIONS[tileType] || [], rotGrid[r][c]);

    for (const dir of openDirs) {
      const nr = r + dr[dir];
      const nc = c + dc[dir];
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;

      const neighborType = baseTiles[nr][nc];
      const neighborDirs = rotateDirs(PIPE_CONNECTIONS[neighborType] || [], rotGrid[nr][nc]);
      if (neighborDirs.includes(opp[dir])) {
        visited.add(key);
        queue.push([nr, nc]);
      }
    }
  }

  return false;
}

export function validateChallengeSubmission(rule: ValidationRule, payload: Record<string, unknown>): boolean {
  if (!payload || typeof payload !== 'object') return false;

  switch (rule.type) {
    case 'EXACT_STRING': {
      const val = String(payload.answer ?? '').trim();
      if (rule.caseInsensitive) {
        return val.toLowerCase() === rule.expected.toLowerCase();
      }
      return val === rule.expected;
    }

    case 'EXACT_NUMBER': {
      const raw = typeof payload.answer === 'string'
        ? payload.answer.replace(/[^0-9.\-]/g, '').trim()
        : String(payload.answer ?? '');
      if (!raw) return false;
      const num = Number(raw);
      if (!Number.isFinite(num)) return false;
      const tol = rule.tolerance ?? 1e-6;
      return Math.abs(num - rule.expected) <= tol;
    }

    case 'NUMBER_LIST': {
      const list = payload.values;
      if (!Array.isArray(list) || list.length !== rule.expected.length) return false;
      return rule.expected.every((exp, idx) => {
        const n = Number(String(list[idx] ?? '').trim());
        return Number.isFinite(n) && Math.abs(n - exp) <= 1e-6;
      });
    }

    case 'ORDERED_LIST': {
      const list = payload.sequence;
      if (!Array.isArray(list) || list.length !== rule.expected.length) return false;
      return rule.expected.every((exp, idx) => String(list[idx]).trim() === exp);
    }

    case 'UNORDERED_SET': {
      const items = payload.selected;
      if (!Array.isArray(items) || items.length !== rule.expected.length) return false;
      const a = [...new Set(items.map((x) => String(x).trim()))].sort();
      const b = [...new Set(rule.expected)].sort();
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }

    case 'MAP_EXACT': {
      const mapping = payload.connections;
      if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) return false;
      const mapObj = mapping as Record<string, unknown>;
      const expectedKeys = Object.keys(rule.expected);
      if (Object.keys(mapObj).length !== expectedKeys.length) return false;
      return expectedKeys.every((k) => String(mapObj[k] ?? '').trim() === rule.expected[k]);
    }

    case 'ANY_OF_MAPS': {
      const state = payload.switches;
      if (!state || typeof state !== 'object' || Array.isArray(state)) return false;
      const sObj = state as Record<string, unknown>;
      return rule.expectedList.some((candidate) => {
        const keys = Object.keys(candidate);
        return keys.every((k) => {
          const val = sObj[k];
          const exp = candidate[k];
          if (typeof exp === 'boolean') return Boolean(val) === exp;
          return String(val) === String(exp);
        });
      });
    }

    case 'BALANCE_SCALE': {
      const left = payload.left;
      const right = payload.right;
      if (!Array.isArray(left) || !Array.isArray(right)) return false;
      const leftNums = left.map(Number);
      const rightNums = right.map(Number);
      if (leftNums.some((n) => !Number.isFinite(n)) || rightNums.some((n) => !Number.isFinite(n))) {
        return false;
      }
      const combined = [...leftNums, ...rightNums].sort((a, b) => a - b);
      const expected = [...rule.weights].sort((a, b) => a - b);
      if (combined.length !== expected.length || !combined.every((v, i) => v === expected[i])) {
        return false;
      }
      const leftSum = leftNums.reduce((s, n) => s + n, 0);
      const rightSum = rightNums.reduce((s, n) => s + n, 0);
      return leftSum === rightSum && leftNums.length > 0 && rightNums.length > 0;
    }

    case 'MAZE_GRID': {
      return validateMazePath(rule.grid, payload.path);
    }

    case 'ROTATING_PIPE_GRID': {
      return validateRotatingPipeGrid(
        rule.rows,
        rule.cols,
        rule.start,
        rule.goal,
        rule.baseTiles,
        payload.rotations
      );
    }

    case 'RHYTHM_PATTERN': {
      const hits = payload.beats;
      if (!Array.isArray(hits) || hits.length !== rule.expectedBeats.length) return false;
      let matched = 0;
      for (let i = 0; i < rule.expectedBeats.length; i++) {
        const expSet = [...rule.expectedBeats[i]].map((k) => k.toUpperCase()).sort();
        const gotRaw = Array.isArray(hits[i]) ? hits[i] : [];
        const gotSet = [...new Set(gotRaw.map((k: unknown) => String(k).toUpperCase()))].sort();
        const isRest = expSet.length === 1 && expSet[0] === 'REST';
        if (isRest) {
          if (gotSet.length === 0 || (gotSet.length === 1 && gotSet[0] === 'REST')) {
            matched++;
          }
        } else {
          if (expSet.length === gotSet.length && expSet.every((v, idx) => v === gotSet[idx])) {
            matched++;
          }
        }
      }
      return matched / rule.expectedBeats.length >= rule.minAccuracy;
    }

    case 'PYTHON_PATCH': {
      const code = String(payload.code ?? '');
      if (!code || code.length > 1000) return false;
      const normalized = code.replace(/\r\n/g, '\n').trim();
      if (rule.forbiddenSubstrings) {
        for (const bad of rule.forbiddenSubstrings) {
          if (normalized.includes(bad)) return false;
        }
      }
      if (rule.mustContainAll) {
        for (const req of rule.mustContainAll) {
          if (!normalized.includes(req)) return false;
        }
      }
      try {
        const regex = new RegExp(rule.requiredPattern, 'm');
        return regex.test(normalized);
      } catch {
        return false;
      }
    }

    case 'FINAL_PROTOCOL_3_PART': {
      const p1 = String(payload.section1 ?? '').trim();
      const p2 = String(payload.section2 ?? '').trim();
      const p3 = String(payload.section3 ?? '').trim();
      return (
        p1 === rule.part1 &&
        p2 === rule.part2 &&
        p3 === rule.part3 &&
        `${p1}${p2}${p3}` === rule.combined
      );
    }

    default:
      return false;
  }
}
