/**
 * Full End-to-End 500-Student Parallel Gameplay Load Test
 *
 * Exercises the COMPLETE real CHRONOSPHERE: ZERO HOUR student lifecycle
 * for 500 simultaneous students running in parallel from login to mission completion:
 *   1. POST /api/student/login (all 500 simultaneously)
 *   2. GET  /api/student/session
 *   3. GET  /api/student/events (persistent SSE stream held open during gameplay)
 *   4. Chapters 1 -> 5:
 *        - POST /api/student/advance-chapter (for Ch 2..5)
 *        - POST /api/student/cutscene/start + wait anti-bot floor + POST /api/student/cutscene/complete (CS01..CS05)
 *        - All 100 puzzles Q01..Q100:
 *            - GET  /api/student/challenges/:id
 *            - POST /api/student/challenges/:id/submit (genuine solved answer payload)
 *            - POST /api/student/checkpoint (every obstacle / 5 puzzles)
 *   5. Final Cutscene CS06 completion -> official competition_results record & COMPLETED session
 *   6. Database verification of all 500 completions, followed by guaranteed cleanup
 *
 * Run with: npx tsx tests/load/e2e-500-full-game.ts
 * Optional env: BASE_URL=https://... TOTAL_VUS=500
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { eq, inArray, sql } from 'drizzle-orm';
import { db, pool } from '../../src/db/index.ts';
import {
  attempts,
  batches,
  challengeCompletions,
  chapterCompletions,
  competitionResults,
  cutsceneCheckpoints,
  evidenceInventory,
  obstacleCompletions,
  playerProgress,
  sessions,
  students,
} from '../../src/db/schema.ts';
import { hashAccessCode } from '../../src/server/auth.ts';
import { CHALLENGE_BY_ID, type ServerChallengeDef } from '../../src/server/puzzles/catalog.ts';
import {
  validateChallengeSubmission,
  validateRotatingPipeGrid,
  type ValidationRule,
} from '../../src/server/puzzles/validators.ts';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const TOTAL_VUS = Number(process.env.TOTAL_VUS || 500);
const TEST_BATCH_CODE = 'LOADTEST-E2E-500-TMP';
const TEST_ACCESS_CODE = 'E2E-500-TEST';
const REQ_TIMEOUT_MS = 60_000;
const CUTSCENE_WAIT_MS = 2_200; // Satisfies server's 1-2s anti-bot cutscene floor
const MAX_RETRIES_ON_TRANSIENT = 0; // 0 = strictly measure raw first-try reliability without hiding errors

type EndpointKey =
  | 'login'
  | 'session'
  | 'sse_open'
  | 'advance_chapter'
  | 'cutscene_start'
  | 'cutscene_complete'
  | 'challenge_get'
  | 'challenge_submit'
  | 'checkpoint';

interface EndpointAgg {
  ok: number;
  fail: number;
  latencies: number[];
  statuses: Record<string, number>;
}

const agg: Record<EndpointKey, EndpointAgg> = {
  login: { ok: 0, fail: 0, latencies: [], statuses: {} },
  session: { ok: 0, fail: 0, latencies: [], statuses: {} },
  sse_open: { ok: 0, fail: 0, latencies: [], statuses: {} },
  advance_chapter: { ok: 0, fail: 0, latencies: [], statuses: {} },
  cutscene_start: { ok: 0, fail: 0, latencies: [], statuses: {} },
  cutscene_complete: { ok: 0, fail: 0, latencies: [], statuses: {} },
  challenge_get: { ok: 0, fail: 0, latencies: [], statuses: {} },
  challenge_submit: { ok: 0, fail: 0, latencies: [], statuses: {} },
  checkpoint: { ok: 0, fail: 0, latencies: [], statuses: {} },
};

let activeSseStreams = 0;
let sseDrops = 0;
let totalPuzzlesSolved = 0;
let studentsCompleted = 0;
let studentsFailed = 0;
const failureSamples: Array<{ vu: number; step: string; detail: string }> = [];

function recordMetric(ep: EndpointKey, ok: boolean, statusKey: string, ms: number) {
  const bucket = agg[ep];
  if (ok) bucket.ok++;
  else bucket.fail++;
  bucket.latencies.push(ms);
  bucket.statuses[statusKey] = (bucket.statuses[statusKey] || 0) + 1;
}

function recordFailure(vu: number, step: string, detail: string) {
  if (failureSamples.length < 30) {
    failureSamples.push({ vu, step, detail });
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// DETERMINISTIC PUZZLE SOLVER (generates valid answer payloads for all 100 Qs)
// ============================================================================

const PYTHON_SOLUTIONS: Record<string, string> = {
  Q05: `def boot_temi(power):\n    if power == 100:\n        return "ONLINE"\n    return "STANDBY"`,
  Q19: `def can_open_door(stopped, aligned):\n    if stopped and aligned:\n        return True\n    return False`,
  Q34: `calibrated = []\nfor band in range(1, 6):\n    calibrated.append(band)`,
  Q45: `n = 0\nfor status in logs:\n    if status == "ARCHIVED":\n        n += 1\nreturn n`,
  Q56: `def restore_sector(integrity):\n    if integrity >= 80:\n        return "RESTORED"\n    return "DAMAGED"`,
  Q72: `phase_sum = 0\nfor hz in range(2, 11, 2):\n    phase_sum += hz`,
  Q87: `def authorize_zero(clearance, verified):\n    if clearance >= 5 and verified:\n        return "GRANTED"\n    return "DENIED"`,
};

function solveBalanceScale(weights: number[]): { left: number[]; right: number[] } {
  const total = weights.reduce((a, b) => a + b, 0);
  const target = total / 2;
  const n = weights.length;
  for (let mask = 1; mask < (1 << n) - 1; mask++) {
    let sum = 0;
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < n; i++) {
      if ((mask >> i) & 1) {
        sum += weights[i];
        left.push(weights[i]);
      } else {
        right.push(weights[i]);
      }
    }
    if (sum === target && left.length > 0 && right.length > 0) {
      return { left, right };
    }
  }
  throw new Error(`No balanced partition found for weights: ${weights.join(',')}`);
}

function solveMaze(grid: string[]): Array<[number, number]> {
  const rows = grid.length;
  const cols = grid[0].length;
  let sr = -1;
  let sc = -1;
  let gr = -1;
  let gc = -1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === 'S') {
        sr = r;
        sc = c;
      }
      if (grid[r][c] === 'G') {
        gr = r;
        gc = c;
      }
    }
  }
  const queue: Array<[number, number]> = [[sr, sc]];
  const parent = new Map<string, string | null>();
  parent.set(`${sr},${sc}`, null);
  const dr = [-1, 0, 1, 0];
  const dc = [0, 1, 0, -1];

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    if (r === gr && c === gc) {
      const path: Array<[number, number]> = [];
      let cur: string | null = `${r},${c}`;
      while (cur) {
        const [pr, pc] = cur.split(',').map(Number);
        path.push([pr, pc]);
        cur = parent.get(cur) ?? null;
      }
      return path.reverse();
    }
    for (let d = 0; d < 4; d++) {
      const nr = r + dr[d];
      const nc = c + dc[d];
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (grid[nr][nc] === '#') continue;
      const key = `${nr},${nc}`;
      if (!parent.has(key)) {
        parent.set(key, `${r},${c}`);
        queue.push([nr, nc]);
      }
    }
  }
  throw new Error('No maze path found');
}

const PIPE_CONNECTIONS: Record<string, number[]> = {
  STRAIGHT: [0, 2],
  CORNER: [0, 1],
  TEE: [0, 1, 2],
  CROSS: [0, 1, 2, 3],
  START: [1, 2],
  GOAL: [0, 3],
  BLOCK: [],
};

function rotateDirs(dirs: number[], rot: number): number[] {
  const r = ((rot % 4) + 4) % 4;
  return dirs.map((d) => (d + r) % 4);
}

function solveRotatingPipeGrid(
  rows: number,
  cols: number,
  start: [number, number],
  goal: [number, number],
  baseTiles: string[][]
): number[][] {
  // Find a simple path from start to goal avoiding BLOCK tiles, then orient each tile along the path.
  const dr = [-1, 0, 1, 0];
  const dc = [0, 1, 0, -1];
  const opp = [2, 3, 0, 1];

  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const path: Array<[number, number]> = [];

  function findPath(r: number, c: number): boolean {
    path.push([r, c]);
    visited[r][c] = true;
    if (r === goal[0] && c === goal[1]) {
      // Check if every tile on path can be rotated to connect to prev & next
      const rots = Array.from({ length: rows }, () => Array(cols).fill(0));
      let possible = true;
      for (let i = 0; i < path.length; i++) {
        const [cr, cc] = path[i];
        const neededDirs: number[] = [];
        if (i > 0) {
          const [pr, pc] = path[i - 1];
          for (let d = 0; d < 4; d++) {
            if (cr + dr[d] === pr && cc + dc[d] === pc) neededDirs.push(d);
          }
        }
        if (i < path.length - 1) {
          const [nr, nc] = path[i + 1];
          for (let d = 0; d < 4; d++) {
            if (cr + dr[d] === nr && cc + dc[d] === nc) neededDirs.push(d);
          }
        }
        const base = PIPE_CONNECTIONS[baseTiles[cr][cc]] || [];
        let foundRot = -1;
        for (let rot = 0; rot < 4; rot++) {
          const dirs = rotateDirs(base, rot);
          if (neededDirs.every((nd) => dirs.includes(nd))) {
            foundRot = rot;
            break;
          }
        }
        if (foundRot === -1) {
          possible = false;
          break;
        }
        rots[cr][cc] = foundRot;
      }
      if (possible && validateRotatingPipeGrid(rows, cols, start, goal, baseTiles, rots)) {
        solvedPipeResult = rots;
        return true;
      }
    } else {
      for (let d = 0; d < 4; d++) {
        const nr = r + dr[d];
        const nc = c + dc[d];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (visited[nr][nc]) continue;
        if (baseTiles[nr][nc] === 'BLOCK') continue;
        // Quick pruning: check neighbor can theoretically accept opp[d]
        const nBase = PIPE_CONNECTIONS[baseTiles[nr][nc]] || [];
        if (nBase.length === 0) continue;
        // Also ensure current tile can connect to previous + d
        if (findPath(nr, nc)) return true;
      }
    }
    visited[r][c] = false;
    path.pop();
    return false;
  }

  let solvedPipeResult: number[][] | null = null;
  findPath(start[0], start[1]);
  if (!solvedPipeResult) {
    throw new Error('Could not solve rotating pipe grid');
  }
  return solvedPipeResult;
}

function buildValidPayload(def: ServerChallengeDef): Record<string, unknown> {
  const rule: ValidationRule = def.validationRule;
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
      return { selected: rule.expected };
    case 'MAP_EXACT':
      return { connections: rule.expected };
    case 'ANY_OF_MAPS':
      return { switches: rule.expectedList[0] };
    case 'BALANCE_SCALE':
      return solveBalanceScale(rule.weights);
    case 'MAZE_GRID':
      return { path: solveMaze(rule.grid) };
    case 'ROTATING_PIPE_GRID':
      return {
        rotations: solveRotatingPipeGrid(rule.rows, rule.cols, rule.start, rule.goal, rule.baseTiles),
      };
    case 'RHYTHM_PATTERN':
      return { beats: rule.expectedBeats };
    case 'PYTHON_PATCH': {
      const code = PYTHON_SOLUTIONS[def.id];
      if (!code) throw new Error(`Missing Python solution for ${def.id}`);
      return { code };
    }
    case 'FINAL_PROTOCOL_3_PART':
      return { section1: rule.part1, section2: rule.part2, section3: rule.part3 };
  }
}

// Precompute and self-verify all 100 payloads before starting the load test
const PAYLOAD_BY_ID: Record<string, Record<string, unknown>> = {};
for (let i = 1; i <= 100; i++) {
  const id = `Q${String(i).padStart(2, '0')}`;
  const def = CHALLENGE_BY_ID[id];
  if (!def) throw new Error(`Missing challenge definition for ${id}`);
  const payload = buildValidPayload(def);
  if (!validateChallengeSubmission(def.validationRule, payload)) {
    throw new Error(`Pre-verification failed for generated payload on ${id}`);
  }
  PAYLOAD_BY_ID[id] = payload;
}

// ============================================================================
// HTTP & SSE HELPERS
// ============================================================================

async function timedJsonFetch(
  ep: EndpointKey,
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; json: Record<string, unknown> | null; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQ_TIMEOUT_MS);
  const t0 = performance.now();
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const ms = performance.now() - t0;
    let json: Record<string, unknown> | null = null;
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      json = null;
    }
    const ok = res.status === 200;
    recordMetric(ep, ok, String(res.status), ms);
    return { ok, status: res.status, json };
  } catch (err) {
    const ms = performance.now() - t0;
    const msg = err instanceof Error ? err.name || err.message : 'FETCH_ERR';
    recordMetric(ep, false, `ERR:${msg}`, ms);
    return { ok: false, status: 0, json: null, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

async function openStudentSseStream(
  token: string
): Promise<{ close: () => void; ok: boolean; status: number }> {
  const controller = new AbortController();
  const t0 = performance.now();
  try {
    const res = await fetch(`${BASE_URL}/api/student/events`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
      },
      signal: controller.signal,
    });
    const ms = performance.now() - t0;
    const ok = res.status === 200 && Boolean(res.body);
    recordMetric('sse_open', ok, String(res.status), ms);
    if (!ok || !res.body) {
      controller.abort();
      return { close: () => {}, ok: false, status: res.status };
    }

    activeSseStreams++;
    let closedByUs = false;
    const reader = res.body.getReader();

    // Drain SSE chunks in background so TCP buffers never stall
    (async () => {
      try {
        while (true) {
          const { done } = await reader.read();
          if (done) break;
        }
      } catch {
        if (!closedByUs) sseDrops++;
      } finally {
        activeSseStreams = Math.max(0, activeSseStreams - 1);
      }
    })();

    return {
      ok: true,
      status: res.status,
      close: () => {
        closedByUs = true;
        controller.abort();
        reader.cancel().catch(() => {});
      },
    };
  } catch (err) {
    const ms = performance.now() - t0;
    const msg = err instanceof Error ? err.name || err.message : 'SSE_ERR';
    recordMetric('sse_open', false, `ERR:${msg}`, ms);
    return { close: () => {}, ok: false, status: 0 };
  }
}

// ============================================================================
// SINGLE VIRTUAL STUDENT COMPLETE GAMEPLAY FLOW (LOGIN -> Q01..Q100 -> END)
// ============================================================================

async function runFullStudentGame(vuIndex: number): Promise<boolean> {
  const compId = `E2E-VU-${String(vuIndex).padStart(3, '0')}`;
  let closeSse: () => void = () => {};

  try {
    // 1. Login
    const loginRes = await timedJsonFetch('login', `${BASE_URL}/api/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ competitionId: compId, accessCode: TEST_ACCESS_CODE }),
    });
    const token = typeof loginRes.json?.token === 'string' ? loginRes.json.token : null;
    if (!loginRes.ok || !token) {
      recordFailure(vuIndex, 'login', `status=${loginRes.status} err=${loginRes.error || JSON.stringify(loginRes.json)}`);
      studentsFailed++;
      return false;
    }

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // 2. Session hydration
    const sessRes = await timedJsonFetch('session', `${BASE_URL}/api/student/session`, {
      headers: authHeaders,
    });
    if (!sessRes.ok) {
      recordFailure(vuIndex, 'session', `status=${sessRes.status} err=${sessRes.error || ''}`);
      studentsFailed++;
      return false;
    }

    // 3. Open live SSE event stream (kept open throughout gameplay)
    const sse = await openStudentSseStream(token);
    closeSse = sse.close;
    if (!sse.ok) {
      recordFailure(vuIndex, 'sse_open', `status=${sse.status}`);
    }

    // Track this student's own sliding window so we respect the real 12 attempts / 15s rule
    const submitTimestamps: number[] = [];

    // 4. Chapters 1 through 5 (all 100 puzzles Q01..Q100)
    for (let ch = 1; ch <= 5; ch++) {
      const csId = `CS0${ch}`;

      if (ch > 1) {
        const advRes = await timedJsonFetch('advance_chapter', `${BASE_URL}/api/student/advance-chapter`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ targetChapter: ch }),
        });
        if (!advRes.ok) {
          recordFailure(vuIndex, `advance_ch${ch}`, `status=${advRes.status} body=${JSON.stringify(advRes.json)}`);
          studentsFailed++;
          return false;
        }
      } else {
        // Chapter 1 starts with CS01 start call
        const csStart = await timedJsonFetch('cutscene_start', `${BASE_URL}/api/student/cutscene/start`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ cutsceneId: csId }),
        });
        if (!csStart.ok) {
          recordFailure(vuIndex, `cs_start_${csId}`, `status=${csStart.status} body=${JSON.stringify(csStart.json)}`);
          studentsFailed++;
          return false;
        }
      }

      // Wait server's mandatory anti-bot cutscene floor before completing cutscene
      await sleep(CUTSCENE_WAIT_MS);

      const csDone = await timedJsonFetch('cutscene_complete', `${BASE_URL}/api/student/cutscene/complete`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cutsceneId: csId }),
      });
      if (!csDone.ok) {
        recordFailure(vuIndex, `cs_complete_${csId}`, `status=${csDone.status} body=${JSON.stringify(csDone.json)}`);
        studentsFailed++;
        return false;
      }

      const startQ = (ch - 1) * 20 + 1;
      const endQ = ch * 20;

      for (let qNum = startQ; qNum <= endQ; qNum++) {
        const qId = `Q${String(qNum).padStart(2, '0')}`;

        // Load station challenge
        const getRes = await timedJsonFetch('challenge_get', `${BASE_URL}/api/student/challenges/${qId}`, {
          headers: authHeaders,
        });
        if (!getRes.ok) {
          recordFailure(vuIndex, `get_${qId}`, `status=${getRes.status} body=${JSON.stringify(getRes.json)}`);
          studentsFailed++;
          return false;
        }

        // Respect the server's real per-student sliding-window rate limit (max 12 submits per 15s)
        const now = Date.now();
        while (submitTimestamps.length > 0 && now - submitTimestamps[0] >= 15_400) {
          submitTimestamps.shift();
        }
        if (submitTimestamps.length >= 11) {
          const waitMs = 15_450 - (now - submitTimestamps[0]);
          if (waitMs > 0) await sleep(waitMs);
        }

        submitTimestamps.push(Date.now());
        const subRes = await timedJsonFetch(
          'challenge_submit',
          `${BASE_URL}/api/student/challenges/${qId}/submit`,
          {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ payload: PAYLOAD_BY_ID[qId] }),
          }
        );

        if (!subRes.ok || subRes.json?.accepted !== true) {
          recordFailure(
            vuIndex,
            `submit_${qId}`,
            `status=${subRes.status} accepted=${String(subRes.json?.accepted)} body=${JSON.stringify(subRes.json)}`
          );
          if (MAX_RETRIES_ON_TRANSIENT === 0) {
            studentsFailed++;
            return false;
          }
        }

        totalPuzzlesSolved++;

        // Save position checkpoint once per obstacle (every 5 puzzles)
        if (qNum % 5 === 0) {
          const cpRes = await timedJsonFetch('checkpoint', `${BASE_URL}/api/student/checkpoint`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
              posX: 200 + ((qNum * 17) % 900),
              posY: 220 + ((vuIndex * 11) % 500),
              roomId: `ch${ch}_obs_${Math.ceil(qNum / 5)}`,
            }),
          });
          if (!cpRes.ok) {
            recordFailure(vuIndex, `cp_${qId}`, `status=${cpRes.status}`);
          }
        }
      }
    }

    // 5. Q100 automatically triggers CS06 -> wait anti-bot floor -> complete CS06 to record official completion
    await sleep(CUTSCENE_WAIT_MS);
    const cs06Res = await timedJsonFetch('cutscene_complete', `${BASE_URL}/api/student/cutscene/complete`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ cutsceneId: 'CS06' }),
    });
    if (!cs06Res.ok || !cs06Res.json?.completionRecord) {
      recordFailure(
        vuIndex,
        'cs_complete_CS06',
        `status=${cs06Res.status} body=${JSON.stringify(cs06Res.json)}`
      );
      studentsFailed++;
      return false;
    }

    studentsCompleted++;
    return true;
  } catch (err) {
    recordFailure(vuIndex, 'unhandled', err instanceof Error ? err.message : String(err));
    studentsFailed++;
    return false;
  } finally {
    closeSse();
  }
}

// ============================================================================
// DATABASE SEEDING, VERIFICATION, AND GUARANTEED CLEANUP
// ============================================================================

async function cleanupTestData() {
  const existingBatch = await db
    .select()
    .from(batches)
    .where(eq(batches.batchCode, TEST_BATCH_CODE))
    .limit(1);

  const compIds = Array.from(
    { length: TOTAL_VUS },
    (_, i) => `E2E-VU-${String(i + 1).padStart(3, '0')}`
  );
  const existingStudents = await db
    .select({ id: students.id })
    .from(students)
    .where(inArray(students.competitionId, compIds));

  const studentIds = existingStudents.map((s) => s.id);
  if (studentIds.length > 0) {
    // Delete in batches of 200 to keep parameter lists lean
    for (let i = 0; i < studentIds.length; i += 200) {
      const slice = studentIds.slice(i, i + 200);
      await db.delete(attempts).where(inArray(attempts.studentId, slice));
      await db.delete(challengeCompletions).where(inArray(challengeCompletions.studentId, slice));
      await db.delete(obstacleCompletions).where(inArray(obstacleCompletions.studentId, slice));
      await db.delete(chapterCompletions).where(inArray(chapterCompletions.studentId, slice));
      await db.delete(cutsceneCheckpoints).where(inArray(cutsceneCheckpoints.studentId, slice));
      await db.delete(evidenceInventory).where(inArray(evidenceInventory.studentId, slice));
      await db.delete(competitionResults).where(inArray(competitionResults.studentId, slice));
      await db.delete(sessions).where(inArray(sessions.studentId, slice));
      await db.delete(playerProgress).where(inArray(playerProgress.studentId, slice));
      await db.delete(students).where(inArray(students.id, slice));
    }
  }
  if (existingBatch[0]) {
    await db.delete(batches).where(eq(batches.id, existingBatch[0].id));
  }
}

async function verifyDatabaseState(batchId: number) {
  const [resRow] = await db
    .select({
      resultsTotal: sql<number>`count(*)::int`,
      full100Correct: sql<number>`count(*) filter (where ${competitionResults.completedChallenges} = 100 and ${competitionResults.correctChallenges} = 100)::int`,
      completedStatus: sql<number>`count(*) filter (where ${competitionResults.status} = 'COMPLETED')::int`,
      avgElapsedMs: sql<number>`coalesce(round(avg(${competitionResults.officialElapsedMs}))::int, 0)`,
      minElapsedMs: sql<number>`coalesce(min(${competitionResults.officialElapsedMs})::int, 0)`,
      maxElapsedMs: sql<number>`coalesce(max(${competitionResults.officialElapsedMs})::int, 0)`,
    })
    .from(competitionResults)
    .where(eq(competitionResults.batchId, batchId));

  const studentRows = await db
    .select({ id: students.id })
    .from(students)
    .where(eq(students.batchId, batchId));
  const ids = studentRows.map((s) => s.id);

  let challengeCompCount = 0;
  let chapterCompCount = 0;
  let obstacleCompCount = 0;
  let completedSessions = 0;

  if (ids.length > 0) {
    const [cc] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(challengeCompletions)
      .where(inArray(challengeCompletions.studentId, ids));
    const [chc] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(chapterCompletions)
      .where(inArray(chapterCompletions.studentId, ids));
    const [oc] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(obstacleCompletions)
      .where(inArray(obstacleCompletions.studentId, ids));
    const [cs] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(sessions)
      .where(inArray(sessions.studentId, ids));

    challengeCompCount = cc?.n ?? 0;
    chapterCompCount = chc?.n ?? 0;
    obstacleCompCount = oc?.n ?? 0;
    completedSessions = cs?.n ?? 0;
  }

  return {
    competitionResults: resRow,
    challengeCompletionsCount: challengeCompCount,
    expectedChallengeCompletions: TOTAL_VUS * 100,
    chapterCompletionsCount: chapterCompCount,
    expectedChapterCompletions: TOTAL_VUS * 5,
    obstacleCompletionsCount: obstacleCompCount,
    expectedObstacleCompletions: TOTAL_VUS * 20,
    sessionsCount: completedSessions,
  };
}

async function main() {
  const logPath = path.resolve('tests/load/e2e-500-progress.log');
  const reportPath = path.resolve('tests/load/e2e-500-report.json');
  const logLine = (msg: string) => {
    console.log(msg);
    try {
      fs.appendFileSync(logPath, `${new Date().toISOString()} ${msg}\n`);
    } catch {
      // ignore
    }
  };
  try {
    fs.writeFileSync(logPath, '');
    if (fs.existsSync(reportPath)) fs.unlinkSync(reportPath);
  } catch {
    // ignore
  }

  logLine(`=== FULL END-TO-END ${TOTAL_VUS}-STUDENT PARALLEL GAMEPLAY TEST ===`);
  logLine(`Target: ${BASE_URL}`);
  logLine(`Pre-verified 100/100 deterministic puzzle payloads successfully.`);

  await cleanupTestData();

  const [batch] = await db
    .insert(batches)
    .values({
      batchCode: TEST_BATCH_CODE,
      name: `Temporary E2E ${TOTAL_VUS}-VU Full Game Test`,
      status: 'RUNNING',
      durationMinutes: 60,
      loginOpenedAt: new Date(),
      startedAt: new Date(),
      deadlineAt: null,
    })
    .returning();

  const sharedHash = hashAccessCode(TEST_ACCESS_CODE);
  const studentRows = Array.from({ length: TOTAL_VUS }, (_, i) => ({
    competitionId: `E2E-VU-${String(i + 1).padStart(3, '0')}`,
    fullName: `E2E Operator ${i + 1}`,
    className: String(9 + (i % 3)),
    section: ['A', 'B', 'C', 'D'][i % 4],
    batchId: batch.id,
    accessCodeHash: sharedHash,
    isActive: true,
  }));

  await db.insert(students).values(studentRows);
  logLine(`Seeded isolated batch ${batch.batchCode} with ${TOTAL_VUS} students.`);
  logLine(`Launching all ${TOTAL_VUS} students IN PARALLEL (Login -> SSE -> CS01..CS05 -> Q01..Q100 -> CS06)...`);

  const runStart = performance.now();
  const progressTimer = setInterval(() => {
    const elapsedSec = Math.round((performance.now() - runStart) / 1000);
    const totalOk = Object.values(agg).reduce((s, a) => s + a.ok, 0);
    const totalFail = Object.values(agg).reduce((s, a) => s + a.fail, 0);
    const rps = elapsedSec > 0 ? Math.round((totalOk + totalFail) / elapsedSec) : 0;
    logLine(
      `[+${String(elapsedSec).padStart(3)}s] Completed=${studentsCompleted}/${TOTAL_VUS} | Failed=${studentsFailed} | ` +
        `Solved=${totalPuzzlesSolved}/${TOTAL_VUS * 100} | ActiveSSE=${activeSseStreams} (Drops=${sseDrops}) | ` +
        `ReqsOK=${totalOk} Fail=${totalFail} (~${rps} req/s)`
    );
  }, 10_000);

  let dbVerification: Awaited<ReturnType<typeof verifyDatabaseState>> | null = null;

  try {
    await Promise.all(Array.from({ length: TOTAL_VUS }, (_, i) => runFullStudentGame(i + 1)));
    clearInterval(progressTimer);

    const wallMs = performance.now() - runStart;
    dbVerification = await verifyDatabaseState(batch.id);

    const endpointSummary: Record<
      string,
      {
        ok: number;
        fail: number;
        errorPct: number;
        avgMs: number;
        p50Ms: number;
        p95Ms: number;
        p99Ms: number;
        maxMs: number;
        statuses: Record<string, number>;
      }
    > = {};

    let grandOk = 0;
    let grandFail = 0;
    const allLatencies: number[] = [];

    for (const [key, data] of Object.entries(agg)) {
      grandOk += data.ok;
      grandFail += data.fail;
      const sorted = [...data.latencies].sort((a, b) => a - b);
      for (const l of sorted) allLatencies.push(l);
      const total = data.ok + data.fail;
      const avg = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;
      endpointSummary[key] = {
        ok: data.ok,
        fail: data.fail,
        errorPct: total ? Number(((data.fail / total) * 100).toFixed(3)) : 0,
        avgMs: Math.round(avg),
        p50Ms: Math.round(percentile(sorted, 50)),
        p95Ms: Math.round(percentile(sorted, 95)),
        p99Ms: Math.round(percentile(sorted, 99)),
        maxMs: Math.round(sorted[sorted.length - 1] || 0),
        statuses: data.statuses,
      };
    }

    allLatencies.sort((a, b) => a - b);
    const totalReqs = grandOk + grandFail;
    const overallAvg = allLatencies.length
      ? allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length
      : 0;

    const finalReport = {
      target: BASE_URL,
      totalStudents: TOTAL_VUS,
      studentsCompleted,
      studentsFailed,
      totalPuzzlesSolved,
      expectedPuzzlesSolved: TOTAL_VUS * 100,
      sseDrops,
      wallTimeSec: Number((wallMs / 1000).toFixed(1)),
      totalRequests: totalReqs,
      okRequests: grandOk,
      failedRequests: grandFail,
      errorRatePct: totalReqs ? Number(((grandFail / totalReqs) * 100).toFixed(3)) : 0,
      avgRps: Number(((totalReqs / wallMs) * 1000).toFixed(1)),
      overallLatencyMs: {
        avg: Math.round(overallAvg),
        p50: Math.round(percentile(allLatencies, 50)),
        p95: Math.round(percentile(allLatencies, 95)),
        p99: Math.round(percentile(allLatencies, 99)),
        max: Math.round(allLatencies[allLatencies.length - 1] || 0),
      },
      byEndpoint: endpointSummary,
      dbVerification,
      failureSamples,
    };

    fs.writeFileSync(reportPath, JSON.stringify(finalReport, null, 2));
    logLine('\n=== FINAL_E2E_500_REPORT_START ===');
    logLine(JSON.stringify(finalReport, null, 2));
    logLine('=== FINAL_E2E_500_REPORT_END ===');
  } finally {
    clearInterval(progressTimer);
    logLine('\nCleaning up all temporary 500-student E2E load-test data from PostgreSQL...');
    await cleanupTestData();
    await pool.end();
    logLine('Cleanup complete.');
  }
}

main().catch(async (err) => {
  console.error('Fatal E2E load test error:', err);
  try {
    await cleanupTestData();
    await pool.end();
  } catch {
    // ignore
  }
  process.exit(1);
});
