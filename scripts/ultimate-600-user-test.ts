import 'dotenv/config';
import http from 'http';
import { eq, inArray, like } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import {
  adminSessions,
  auditLogs,
  batches,
  challengeCompletions,
  playerProgress,
  sessions,
  students,
} from '../src/db/schema.ts';
import { encryptAccessCode, hashAccessCode, hashToken } from '../src/server/auth.ts';
import { getShuffledChallengeForStudent } from '../src/server/puzzles/shuffle.ts';

const BASE_URL = 'http://127.0.0.1:3000';
const TOTAL_USERS = 600;
const RUN_TAG = `ST600_${Date.now().toString(36).toUpperCase()}`;
const BATCH_CODE = `STRESS-${RUN_TAG}`;

interface TestCheck {
  suite: string;
  name: string;
  passed: boolean;
  detail: string;
  ms?: number;
}

const checks: TestCheck[] = [];

function record(suite: string, name: string, passed: boolean, detail: string, ms?: number) {
  checks.push({ suite, name, passed, detail, ms });
  const icon = passed ? 'PASS' : 'FAIL';
  const timeStr = ms !== undefined ? ` (${ms}ms)` : '';
  console.log(`[${icon}] [${suite}] ${name}${timeStr} — ${detail}`);
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx]);
}

async function runPool<T, R>(items: T[], concurrency: number, fn: (item: T, idx: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

// Reusable HTTP agent with high socket ceiling for 600 concurrent users
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 700 });

function requestJson(
  method: string,
  path: string,
  options?: {
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  }
): Promise<{ status: number; data: any; ms: number }> {
  const start = performance.now();
  return new Promise((resolve, reject) => {
    const payload = options?.body !== undefined ? JSON.stringify(options.body) : undefined;
    const headers: Record<string, string> = {
      ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(payload)) } : {}),
      ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options?.headers || {}),
    };
    const req = http.request(
      `${BASE_URL}${path}`,
      { method, headers, agent: httpAgent, timeout: 60_000 },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const ms = performance.now() - start;
          const raw = Buffer.concat(chunks).toString('utf8');
          let data: any = raw;
          try {
            data = raw ? JSON.parse(raw) : {};
          } catch {
            // keep text
          }
          resolve({ status: res.statusCode || 0, data, ms });
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error(`Request timeout on ${method} ${path}`));
    });
    if (payload) req.write(payload);
    req.end();
  });
}

interface LiveSseHandle {
  studentId: number;
  connected: boolean;
  batchRunningReceived: boolean;
  broadcastReceived: boolean;
  close: () => void;
}

function openSseStream(studentId: number, token: string): Promise<LiveSseHandle> {
  return new Promise((resolve, reject) => {
    const handle: LiveSseHandle = {
      studentId,
      connected: false,
      batchRunningReceived: false,
      broadcastReceived: false,
      close: () => {},
    };
    let settled = false;
    let buf = '';

    const req = http.request(
      `${BASE_URL}/api/student/events`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        agent: new http.Agent({ keepAlive: true, maxSockets: 1 }),
      },
      (res) => {
        if ((res.statusCode || 0) !== 200) {
          if (!settled) {
            settled = true;
            reject(new Error(`SSE HTTP ${res.statusCode}`));
          }
          return;
        }
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          buf += chunk;
          const frames = buf.split('\n\n');
          buf = frames.pop() || '';
          for (const frame of frames) {
            if (frame.includes('event: connected')) {
              handle.connected = true;
              if (!settled) {
                settled = true;
                resolve(handle);
              }
            }
            if (frame.includes('event: batch:update') && frame.includes('"RUNNING"')) {
              handle.batchRunningReceived = true;
            }
            if (frame.includes('event: admin:broadcast') && frame.includes(RUN_TAG)) {
              handle.broadcastReceived = true;
            }
          }
        });
        res.on('error', () => {});
      }
    );

    handle.close = () => {
      try {
        req.destroy();
      } catch {
        // ignore
      }
    };

    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    req.end();
  });
}

const VALID_OBS1_SOLUTIONS: Record<string, Record<string, unknown>> = {
  Q01: { answer: 'CARD_DESK_B' },
  Q02: { answer: 'CIRCLE' },
  Q03: { connections: { A: 'S3', B: 'S4', C: 'S1', D: 'S2' } },
  Q04: { answer: 79 },
  Q05: { code: 'def boot_temi(power):\n    if power == 100:\n        return "ONLINE"\n    return "STANDBY"' },
  Q06: { connections: { R1: 'TURB', R2: 'COOL', R3: 'TEL', R4: 'SEC' } },
  Q07: { answer: 60 },
  Q08: { answer: 'COOLANT_PUMP' },
  Q09: { switches: { A: true, B: false, C: true, D: false } },
  Q10: { answer: 127 },
  Q11: { sequence: ['ALPHA', 'GAMMA', 'BETA', 'DELTA', 'EPSILON'] },
  Q12: { answer: '4729' },
  Q13: { sequence: ['CIRCLE', 'TRIANGLE', 'STAR', 'SQUARE', 'CIRCLE', 'STAR'] },
  Q14: { answer: 12 },
  Q15: { answer: 'B000' },
  Q16: {
    path: [
      [0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4],
    ],
  },
  Q17: { connections: { U: 'T4', V: 'T2', W: 'T1', BRK: 'T3' } },
  Q18: { answer: 4 },
  Q19: { code: 'def can_open_door(stopped, aligned):\n    if stopped and aligned:\n        return True\n    return False' },
  Q20: { answer: '4248' },
};

async function main() {
  console.log(`\n======================================================================`);
  console.log(`CHRONOSPHERE: ZERO HOUR — ULTIMATE 600-USER STRESS & SECURITY SUITE`);
  console.log(`Run Tag: ${RUN_TAG} | Target: ${BASE_URL}`);
  console.log(`======================================================================\n`);

  let batchId: number | null = null;
  let createdStudentIds: number[] = [];
  let superAdminToken = '';
  let superAdminToken2 = '';
  let regularAdminToken = '';
  const sseHandles: LiveSseHandle[] = [];

  try {
    // ------------------------------------------------------------------
    // PHASE 0: HEALTH + ADMIN AUTH + DUAL-LOGIN FOR ADMINS + RBAC SETUP
    // ------------------------------------------------------------------
    const health = await requestJson('GET', '/api/health');
    record('0. Boot', 'API health endpoint responds 200 OK', health.status === 200 && health.data?.status === 'ok', `status=${health.status}`, Math.round(health.ms));

    const saLogin1 = await requestJson('POST', '/api/admin/login', {
      body: { username: 'tanaygiriya', password: 'tanaygiriya@27052010', deviceMeta: { platform: 'StressTest-A' } },
    });
    const saLogin2 = await requestJson('POST', '/api/admin/login', {
      body: { username: 'tanaygiriya', password: 'tanaygiriya@27052010', deviceMeta: { platform: 'StressTest-B' } },
    });
    superAdminToken = saLogin1.data?.token || '';
    superAdminToken2 = saLogin2.data?.token || '';
    record(
      '1. Admin Auth',
      'Super Admin dual login allowed across 2 simultaneous devices',
      saLogin1.status === 200 && saLogin2.status === 200 && superAdminToken !== superAdminToken2,
      `dev1=${saLogin1.status}, dev2=${saLogin2.status}`
    );

    const regLogin = await requestJson('POST', '/api/admin/login', {
      body: { username: 'akhandsahu', password: 'akhandsahu@chrono2026', deviceMeta: { platform: 'StressTest-Admin' } },
    });
    regularAdminToken = regLogin.data?.token || '';
    record('1. Admin Auth', 'Regular Admin login succeeds', regLogin.status === 200 && Boolean(regularAdminToken), `role=${regLogin.data?.admin?.role}`);

    // Verify Super Admin sees both active devices for tanaygiriya
    const teamRes = await requestJson('GET', '/api/admin/team', { token: superAdminToken });
    const tanayEntry = (teamRes.data?.admins || []).find((a: any) => a.username === 'tanaygiriya');
    record(
      '1. Admin Auth',
      'Super Admin device telemetry lists active sessions for admin',
      teamRes.status === 200 && (tanayEntry?.activeSessions ?? 0) >= 2,
      `activeSessions=${tanayEntry?.activeSessions}`
    );

    // ------------------------------------------------------------------
    // PHASE 1: PROVISION ISOLATED BATCH + 600 REAL STUDENTS IN POSTGRES
    // ------------------------------------------------------------------
    const createBatch = await requestJson('POST', '/api/admin/batches', {
      token: superAdminToken,
      body: { batchCode: BATCH_CODE, name: `Ultimate 600-User Stress Batch (${RUN_TAG})`, durationMinutes: 60 },
    });
    batchId = createBatch.data?.batch?.id ?? null;
    record('2. Provisioning', 'Create isolated stress-test batch', createBatch.status === 201 && Boolean(batchId), `batchId=${batchId}`);

    const openLogin = await requestJson('POST', `/api/admin/batches/${batchId}/transition`, {
      token: superAdminToken,
      body: { action: 'OPEN_LOGIN' },
    });
    record('2. Provisioning', 'Transition batch to LOGIN_OPEN', openLogin.status === 200 && openLogin.data?.batch?.status === 'LOGIN_OPEN', `status=${openLogin.data?.batch?.status}`);

    // Bulk insert 600 students + 2 extra for race & stopwatch tests (602 total)
    const provisionStart = performance.now();
    const sharedCode = 'STRS-2026';
    const sharedHash = hashAccessCode(sharedCode);
    const sharedEnc = encryptAccessCode(sharedCode);
    const studentDefs = Array.from({ length: TOTAL_USERS + 2 }, (_, idx) => ({
      competitionId: `${RUN_TAG}-${String(idx + 1).padStart(4, '0')}`,
      fullName: `Stress Operator ${idx + 1}`,
      className: idx % 3 === 0 ? '9' : idx % 3 === 1 ? '10' : '11',
      section: ['A', 'B', 'C', 'D'][idx % 4],
      batchId: batchId!,
      accessCodeHash: sharedHash,
      accessCodeEnc: sharedEnc,
      isActive: true,
    }));

    const insertedStudents = await db.insert(students).values(studentDefs).returning({
      id: students.id,
      competitionId: students.competitionId,
    });
    createdStudentIds = insertedStudents.map((s) => s.id);
    const main600 = insertedStudents.slice(0, TOTAL_USERS);
    const raceStudent = insertedStudents[TOTAL_USERS];
    const stopwatchStudent = insertedStudents[TOTAL_USERS + 1];
    record(
      '2. Provisioning',
      `Inserted ${insertedStudents.length} real students into PostgreSQL`,
      insertedStudents.length === TOTAL_USERS + 2,
      `600 main + 2 special test operators`,
      Math.round(performance.now() - provisionStart)
    );

    // ------------------------------------------------------------------
    // PHASE 2: 600-USER SIMULTANEOUS LOGIN STAMPEDE
    // ------------------------------------------------------------------
    const loginStart = performance.now();
    const loginResults = await runPool(main600, 150, async (st) => {
      const res = await requestJson('POST', '/api/student/login', {
        body: { competitionId: st.competitionId, accessCode: sharedCode },
      });
      return { studentId: st.id, competitionId: st.competitionId, ...res };
    });
    const loginTotalMs = Math.round(performance.now() - loginStart);
    const loginOk = loginResults.filter((r) => r.status === 200 && Boolean(r.data?.token));
    const login5xx = loginResults.filter((r) => r.status >= 500);
    const loginLatencies = loginResults.map((r) => r.ms);
    const uniqueTokens = new Set(loginOk.map((r) => r.data.token));
    record(
      '3. 600-User Stampede',
      `600 simultaneous student logins (concurrency 150)`,
      loginOk.length === TOTAL_USERS && login5xx.length === 0 && uniqueTokens.size === TOTAL_USERS,
      `ok=${loginOk.length}/${TOTAL_USERS}, 5xx=${login5xx.length}, p50=${percentile(loginLatencies, 50)}ms, p95=${percentile(loginLatencies, 95)}ms, p99=${percentile(loginLatencies, 99)}ms, throughput=${Math.round((TOTAL_USERS / loginTotalMs) * 1000)} req/s`,
      loginTotalMs
    );

    const activeUsers = loginOk.map((r) => ({
      studentId: r.studentId,
      competitionId: r.competitionId,
      token: r.data.token as string,
    }));

    // ------------------------------------------------------------------
    // PHASE 3: 600 SIMULTANEOUS LIVE SSE CONNECTIONS + BATCH START + BROADCAST
    // ------------------------------------------------------------------
    const sseStart = performance.now();
    const sseOpened = await runPool(activeUsers, 120, async (u) => {
      const h = await openSseStream(u.studentId, u.token);
      sseHandles.push(h);
      return h;
    });
    const sseOpenMs = Math.round(performance.now() - sseStart);
    const sseConnectedCount = sseOpened.filter((h) => h.connected).length;
    record(
      '4. 600-User Realtime SSE',
      `600 simultaneous live SSE event streams opened`,
      sseConnectedCount === TOTAL_USERS,
      `connected=${sseConnectedCount}/${TOTAL_USERS}`,
      sseOpenMs
    );

    // Start the batch while all 600 SSE streams are live (tests bulk 600-student stopwatch SQL + 600-socket broadcast!)
    const batchStartRes = await requestJson('POST', `/api/admin/batches/${batchId}/transition`, {
      token: superAdminToken,
      body: { action: 'START_BATCH' },
    });
    // Wait briefly for all 600 local sockets to flush incoming SSE frames
    await new Promise((r) => setTimeout(r, 350));
    const receivedRunningCount = sseHandles.filter((h) => h.batchRunningReceived).length;
    record(
      '4. 600-User Realtime SSE',
      'START_BATCH bulk-starts 600 stopwatches & pushes live SSE to all 600 streams',
      batchStartRes.status === 200 && receivedRunningCount === TOTAL_USERS,
      `http=${batchStartRes.status}, sseDelivered=${receivedRunningCount}/${TOTAL_USERS}`,
      Math.round(batchStartRes.ms)
    );

    // Live Admin Broadcast to all 600 students
    const broadcastRes = await requestJson('POST', '/api/admin/broadcast', {
      token: superAdminToken,
      body: {
        message: `Stress broadcast verification ${RUN_TAG}`,
        severity: 'INFO',
        batchId,
      },
    });
    await new Promise((r) => setTimeout(r, 350));
    const receivedBroadcastCount = sseHandles.filter((h) => h.broadcastReceived).length;
    record(
      '4. 600-User Realtime SSE',
      'Live Admin Broadcast reaches all 600 connected students',
      broadcastRes.status === 200 && receivedBroadcastCount === TOTAL_USERS,
      `reportedDelivered=${broadcastRes.data?.deliveredSockets}, verifiedReceived=${receivedBroadcastCount}/${TOTAL_USERS}`,
      Math.round(broadcastRes.ms)
    );

    // ------------------------------------------------------------------
    // PHASE 4: 600-USER FULL GAMEPLAY WAVE (CUTSCENE + SHUFFLE + SUBMIT + CHECKPOINT)
    // ------------------------------------------------------------------
    const csStartT0 = performance.now();
    const csStarts = await runPool(activeUsers, 120, (u) =>
      requestJson('POST', '/api/student/cutscene/start', { token: u.token, body: { cutsceneId: 'CS01' } })
    );
    const csStartsOk = csStarts.filter((r) => r.status === 200).length;
    record(
      '5. 600-User Gameplay',
      '600 concurrent cutscene/start (CS01) calls',
      csStartsOk === TOTAL_USERS,
      `ok=${csStartsOk}/${TOTAL_USERS}, p95=${percentile(csStarts.map((r) => r.ms), 95)}ms`,
      Math.round(performance.now() - csStartT0)
    );

    // Verify cutscene cannot be skipped immediately
    const earlySkip = await requestJson('POST', '/api/student/cutscene/complete', {
      token: activeUsers[0].token,
      body: { cutsceneId: 'CS01' },
    });
    record(
      '5. 600-User Gameplay',
      'Unskippable cutscene blocks premature completion',
      earlySkip.status === 403,
      `status=${earlySkip.status} (${earlySkip.data?.error || ''})`
    );

    // Wait for CS01 minimum playback duration (CS01 has 9 beats => minPlaybackSec = 8s)
    await new Promise((r) => setTimeout(r, 8300));

    const csDoneT0 = performance.now();
    const csDones = await runPool(activeUsers, 120, (u) =>
      requestJson('POST', '/api/student/cutscene/complete', { token: u.token, body: { cutsceneId: 'CS01' } })
    );
    const csDonesOk = csDones.filter((r) => r.status === 200 && r.data?.ok === true).length;
    record(
      '5. 600-User Gameplay',
      '600 concurrent cutscene/complete (CS01) calls after playback',
      csDonesOk === TOTAL_USERS,
      `ok=${csDonesOk}/${TOTAL_USERS}, p95=${percentile(csDones.map((r) => r.ms), 95)}ms`,
      Math.round(performance.now() - csDoneT0)
    );

    // 600 simultaneous challenge fetches (Q01) + answer-key leak check + shuffle check
    const fetchT0 = performance.now();
    const q01Fetches = await runPool(activeUsers, 120, (u) =>
      requestJson('GET', '/api/student/challenges/Q01', { token: u.token })
    );
    const q01Ok = q01Fetches.filter((r) => r.status === 200 && Boolean(r.data?.challenge?.id));
    const leakedKeyCount = q01Ok.filter((r) => {
      const s = JSON.stringify(r.data);
      return s.includes('validationRule') || s.includes('referenceSolution') || s.includes('expectedOrder');
    }).length;
    const distinctTitles = new Set(q01Ok.map((r) => r.data.challenge.title));
    // Verify deterministic repeat fetch for same student returns identical challenge
    const repeatFetch = await requestJson('GET', '/api/student/challenges/Q01', { token: activeUsers[0].token });
    const sameQuestionForSameUser = repeatFetch.data?.challenge?.title === q01Fetches[0].data?.challenge?.title;
    record(
      '5. 600-User Gameplay',
      '600 concurrent GET /challenges/Q01 with zero answer-key leaks & locked per-user shuffle',
      q01Ok.length === TOTAL_USERS && leakedKeyCount === 0 && distinctTitles.size > 1 && sameQuestionForSameUser,
      `ok=${q01Ok.length}/${TOTAL_USERS}, leaks=${leakedKeyCount}, distinctQ01Variants=${distinctTitles.size}, deterministicForSameUser=${sameQuestionForSameUser}, p95=${percentile(q01Fetches.map((r) => r.ms), 95)}ms`,
      Math.round(performance.now() - fetchT0)
    );

    // 600 simultaneous WRONG submissions followed by 600 simultaneous CORRECT submissions + 600 checkpoints!
    const wrongT0 = performance.now();
    const wrongSubs = await runPool(activeUsers, 100, (u) =>
      requestJson('POST', '/api/student/challenges/Q01/submit', {
        token: u.token,
        body: { payload: { value: '__WRONG_STRESS_PAYLOAD__' } },
      })
    );
    const wrongOk = wrongSubs.filter((r) => r.status === 200 && r.data?.accepted === false).length;
    record(
      '5. 600-User Gameplay',
      '600 concurrent incorrect Q01 submissions cleanly rejected & counted',
      wrongOk === TOTAL_USERS,
      `rejectedCleanly=${wrongOk}/${TOTAL_USERS}, p95=${percentile(wrongSubs.map((r) => r.ms), 95)}ms`,
      Math.round(performance.now() - wrongT0)
    );

    const solveT0 = performance.now();
    const solveSubs = await runPool(activeUsers, 80, (u) => {
      const shuffled = getShuffledChallengeForStudent(u.studentId, 'Q01')!;
      const validPayload = VALID_OBS1_SOLUTIONS[shuffled.sourceChallengeId] || {};
      return requestJson('POST', '/api/student/challenges/Q01/submit', {
        token: u.token,
        body: { payload: validPayload },
      });
    });
    const solveOk = solveSubs.filter((r) => r.status === 200 && r.data?.accepted === true && r.data?.outcome === 'CORRECT').length;
    const solve5xx = solveSubs.filter((r) => r.status >= 500).length;
    record(
      '5. 600-User Gameplay',
      '600 concurrent valid Q01 submissions (DB transactions + progress updates)',
      solveOk === TOTAL_USERS && solve5xx === 0,
      `solved=${solveOk}/${TOTAL_USERS}, 5xx=${solve5xx}, p50=${percentile(solveSubs.map((r) => r.ms), 50)}ms, p95=${percentile(solveSubs.map((r) => r.ms), 95)}ms`,
      Math.round(performance.now() - solveT0)
    );

    // Verify DB consistency: all 600 have exactly 1 challenge_completions row for Q01
    const dbCompletions = await db
      .select({ studentId: challengeCompletions.studentId })
      .from(challengeCompletions)
      .where(inArray(challengeCompletions.studentId, activeUsers.map((u) => u.studentId)));
    record(
      '5. 600-User Gameplay',
      'PostgreSQL integrity: 600/600 Q01 completions persisted with zero lost writes',
      dbCompletions.length === TOTAL_USERS,
      `dbRows=${dbCompletions.length}/${TOTAL_USERS}`
    );

    // 600 concurrent position checkpoints
    const cpT0 = performance.now();
    const cpRes = await runPool(activeUsers, 120, (u, idx) =>
      requestJson('POST', '/api/student/checkpoint', {
        token: u.token,
        body: { posX: 200 + (idx % 400), posY: 200 + (idx % 300), roomId: 'engineering_entrance' },
      })
    );
    const cpOk = cpRes.filter((r) => r.status === 200 && r.data?.ok === true).length;
    record(
      '5. 600-User Gameplay',
      '600 concurrent position checkpoints saved cleanly',
      cpOk === TOTAL_USERS,
      `ok=${cpOk}/${TOTAL_USERS}, p95=${percentile(cpRes.map((r) => r.ms), 95)}ms`,
      Math.round(performance.now() - cpT0)
    );

    // ------------------------------------------------------------------
    // PHASE 5: HACKER / SECURITY / RACE-CONDITION / INTEGRITY PEN-TESTS
    // ------------------------------------------------------------------

    // 5A. Simultaneous Millisecond Dual-Login Race Attack (20 parallel logins for same ID!)
    const raceWave = await Promise.all(
      Array.from({ length: 20 }, () =>
        requestJson('POST', '/api/student/login', {
          body: { competitionId: raceStudent.competitionId, accessCode: sharedCode },
        })
      )
    );
    const race200 = raceWave.filter((r) => r.status === 200).length;
    const race409 = raceWave.filter((r) => r.status === 409).length;
    record(
      '6. Security & Anti-Cheat',
      '20x simultaneous millisecond dual-login race attack blocked atomically',
      race200 === 1 && race409 === 19,
      `200_OK=${race200}, 409_BLOCKED=${race409}`
    );

    // 5B. Sequential dual-login attempt on active user
    const dual2 = await requestJson('POST', '/api/student/login', {
      body: { competitionId: activeUsers[0].competitionId, accessCode: sharedCode },
    });
    record(
      '6. Security & Anti-Cheat',
      'Second device login blocked while student session is active',
      dual2.status === 409,
      `status=${dual2.status}`
    );

    // 5C. Student brute-force login rate limiter (per Competition ID, never blocks other classmates)
    let hit429Login = false;
    const bfId = `BRUTE_${RUN_TAG}`;
    for (let i = 0; i < 18; i++) {
      const r = await requestJson('POST', '/api/student/login', {
        body: { competitionId: bfId, accessCode: 'BAD-CODE' },
      });
      if (r.status === 429) {
        hit429Login = true;
        break;
      }
    }
    record(
      '6. Security & Anti-Cheat',
      'Per-ID student brute-force login rate limiter triggers 429',
      hit429Login,
      `rateLimited=${hit429Login}`
    );

    // 5D. Submission flood rate limiter (>12 in 15s)
    let hit429Submit = false;
    for (let i = 0; i < 15; i++) {
      const r = await requestJson('POST', '/api/student/challenges/Q02/submit', {
        token: activeUsers[1].token,
        body: { payload: { value: 'FLOOD' } },
      });
      if (r.status === 429) {
        hit429Submit = true;
        break;
      }
    }
    record(
      '6. Security & Anti-Cheat',
      'Submission flood rate limiter triggers 429',
      hit429Submit,
      `rateLimited=${hit429Submit}`
    );

    // 5E. RBAC Privilege Escalation Block (Standard Admin tries Super-Admin-only endpoints)
    const [escTeam, escAcc, escPw, escXray, escGodAction] = await Promise.all([
      requestJson('GET', '/api/admin/team', { token: regularAdminToken }),
      requestJson('GET', '/api/admin/accounts', { token: regularAdminToken }),
      requestJson('POST', '/api/admin/passwords', {
        token: regularAdminToken,
        body: { username: 'akhandsahu', password: 'hacked123' },
      }),
      requestJson('GET', `/api/admin/students/${activeUsers[0].studentId}/dossier`, { token: regularAdminToken }),
      requestJson('POST', `/api/admin/students/${activeUsers[0].studentId}/god-action`, {
        token: regularAdminToken,
        body: { action: 'FORCE_SOLVE', challengeId: 'Q02' },
      }),
    ]);
    const allEscBlocked =
      escTeam.status === 403 &&
      escAcc.status === 403 &&
      escPw.status === 403 &&
      escXray.status === 403 &&
      escGodAction.status === 403;
    record(
      '6. Security & Anti-Cheat',
      'Standard Admin blocked from Super-Admin, X-Ray Dossier & God-Action routes (RBAC)',
      allEscBlocked,
      `team=${escTeam.status}, accounts=${escAcc.status}, passwords=${escPw.status}, dossier=${escXray.status}, godAction=${escGodAction.status}`
    );

    // 5F. Unauthenticated, forged & cross-role tokens
    const [noTok, badTok, studentAsAdmin] = await Promise.all([
      requestJson('GET', '/api/admin/overview'),
      requestJson('GET', '/api/student/challenges/Q01', { token: 'forged_token_xyz' }),
      requestJson('GET', '/api/admin/overview', { token: activeUsers[0].token }),
    ]);
    record(
      '6. Security & Anti-Cheat',
      'Unauthenticated, forged, and student-on-admin tokens rejected with 401',
      noTok.status === 401 && badTok.status === 401 && studentAsAdmin.status === 401,
      `noTok=${noTok.status}, badTok=${badTok.status}, studentAsAdmin=${studentAsAdmin.status}`
    );

    // 5G. Progression / Sequence-Skip Cheat Attempts
    const [skipBulkhead, skipChapter, skipQ100, skipAdvance] = await Promise.all([
      requestJson('GET', '/api/student/challenges/Q06', { token: activeUsers[0].token }),
      requestJson('GET', '/api/student/challenges/Q21', { token: activeUsers[0].token }),
      requestJson('POST', '/api/student/challenges/Q100/submit', { token: activeUsers[0].token, body: { payload: {} } }),
      requestJson('POST', '/api/student/advance-chapter', { token: activeUsers[0].token, body: { targetChapter: 2 } }),
    ]);
    record(
      '6. Security & Anti-Cheat',
      'Locked bulkhead, chapter skip, Q100 jump & advance-chapter cheats blocked (403)',
      skipBulkhead.status === 403 && skipChapter.status === 403 && skipQ100.status === 403 && skipAdvance.status === 403,
      `Q06=${skipBulkhead.status}, Q21=${skipChapter.status}, Q100=${skipQ100.status}, advance=${skipAdvance.status}`
    );

    // 5H. Bypass without prior attempt blocked
    const prematureBypass = await requestJson('POST', '/api/student/challenges/Q03/bypass', {
      token: activeUsers[0].token,
    });
    record(
      '6. Security & Anti-Cheat',
      'Mark-Incorrect bypass blocked before at least 1 attempt (400)',
      prematureBypass.status === 400,
      `status=${prematureBypass.status}`
    );

    // 5I. Cross-Origin CSRF Guard
    const csrfTest = await requestJson('POST', '/api/student/login', {
      headers: { Origin: 'https://evil-attacker.example' },
      body: { competitionId: 'TEST', accessCode: 'TEST' },
    });
    record(
      '6. Security & Anti-Cheat',
      'Cross-origin mutating request without Bearer rejected (403)',
      csrfTest.status === 403,
      `status=${csrfTest.status}`
    );

    // 5J. SQL Injection & Malformed Input Resilience
    const [sqliLogin, sqliChallenge, badChapter] = await Promise.all([
      requestJson('POST', '/api/student/login', {
        body: { competitionId: "' OR '1'='1; DROP TABLE students;--", accessCode: "' OR 1=1--" },
      }),
      requestJson('GET', "/api/student/challenges/Q01'%20OR%201=1--", { token: activeUsers[0].token }),
      requestJson('POST', '/api/student/advance-chapter', {
        token: activeUsers[0].token,
        body: { targetChapter: 999 },
      }),
    ]);
    record(
      '6. Security & Anti-Cheat',
      'SQL injection payloads & malformed inputs handled cleanly without 500s',
      sqliLogin.status === 401 && sqliChallenge.status === 404 && badChapter.status === 400,
      `sqliLogin=${sqliLogin.status}, sqliChallenge=${sqliChallenge.status}, badChapter=${badChapter.status}`
    );

    // 5K. Stopwatch Pause on Logout & Resume on Re-Login
    const swLogin1 = await requestJson('POST', '/api/student/login', {
      body: { competitionId: stopwatchStudent.competitionId, accessCode: sharedCode },
    });
    const swTok1 = swLogin1.data?.token as string;
    await new Promise((r) => setTimeout(r, 700));
    await requestJson('POST', '/api/student/logout', { token: swTok1 });
    const [progAfterLogout] = await db
      .select()
      .from(playerProgress)
      .where(eq(playerProgress.studentId, stopwatchStudent.id))
      .limit(1);
    const bankedAfterLogout = progAfterLogout?.accumulatedElapsedMs ?? 0;
    const pausedCleanly = progAfterLogout?.activeTimerStartedAt === null && bankedAfterLogout >= 500;
    // Wait 1.2s while logged out — stopwatch MUST NOT tick!
    await new Promise((r) => setTimeout(r, 1200));
    const swLogin2 = await requestJson('POST', '/api/student/login', {
      body: { competitionId: stopwatchStudent.competitionId, accessCode: sharedCode },
    });
    const [progAfterRelogin] = await db
      .select()
      .from(playerProgress)
      .where(eq(playerProgress.studentId, stopwatchStudent.id))
      .limit(1);
    const resumedWithoutOfflineTime =
      swLogin2.status === 200 &&
      progAfterRelogin?.activeTimerStartedAt !== null &&
      progAfterRelogin?.accumulatedElapsedMs === bankedAfterLogout;
    record(
      '6. Security & Anti-Cheat',
      'Personal stopwatch pauses on logout (no offline ticking) and resumes on login',
      pausedCleanly && resumedWithoutOfflineTime,
      `banked=${bankedAfterLogout}ms, afterReloginBase=${progAfterRelogin?.accumulatedElapsedMs}ms, running=${Boolean(progAfterRelogin?.activeTimerStartedAt)}`
    );

    // 5L. Admin Inactivity Auto-Logout Enforcement (backdate superAdminToken2 by 6 minutes)
    const sa2Hash = hashToken(superAdminToken2);
    const sixMinAgo = new Date(Date.now() - 6 * 60 * 1000);
    await db
      .update(adminSessions)
      .set({ lastSeenAt: sixMinAgo })
      .where(eq(adminSessions.tokenHash, sa2Hash));
    const inactiveCheck = await requestJson('GET', '/api/admin/me', { token: superAdminToken2 });
    const remainingSa2 = await db
      .select({ id: adminSessions.id })
      .from(adminSessions)
      .where(eq(adminSessions.tokenHash, sa2Hash));
    record(
      '6. Security & Anti-Cheat',
      'Inactive Admin/Super Admin automatically logged out (401 ADMIN_INACTIVE) & purged from DB',
      inactiveCheck.status === 401 && inactiveCheck.data?.code === 'ADMIN_INACTIVE' && remainingSa2.length === 0,
      `status=${inactiveCheck.status}, code=${inactiveCheck.data?.code}, dbRowsRemaining=${remainingSa2.length}`
    );

    // ------------------------------------------------------------------
    // PHASE 6: ADMIN DASHBOARD SCALE CHECK WITH 600 ACTIVE PARTICIPANTS + CLOSE BATCH
    // ------------------------------------------------------------------
    const [monRes, ovRes, perfRes] = await Promise.all([
      requestJson('GET', `/api/admin/monitor?batchId=${batchId}`, { token: superAdminToken }),
      requestJson('GET', '/api/admin/overview', { token: superAdminToken }),
      requestJson('GET', '/api/admin/batch-performance', { token: superAdminToken }),
    ]);
    record(
      '7. Admin Scale (600 Users)',
      'Admin Monitor, Overview & Batch Performance load all 600 live participants rapidly',
      monRes.status === 200 &&
        (monRes.data?.participants?.length ?? 0) === TOTAL_USERS + 2 &&
        ovRes.status === 200 &&
        perfRes.status === 200,
      `monitorCount=${monRes.data?.participants?.length}, monitor=${Math.round(monRes.ms)}ms, overview=${Math.round(ovRes.ms)}ms, perf=${Math.round(perfRes.ms)}ms`
    );

    // Bulk CLOSE_BATCH pauses all 600+ stopwatches atomically
    const closeBatchRes = await requestJson('POST', `/api/admin/batches/${batchId}/transition`, {
      token: superAdminToken,
      body: { action: 'CLOSE_BATCH' },
    });
    const stillRunningTimers = await db
      .select({ id: playerProgress.id })
      .from(playerProgress)
      .where(eq(playerProgress.batchId, batchId!));
    const activeTimersRemaining = stillRunningTimers.length
      ? (
          await db
            .select({ active: playerProgress.activeTimerStartedAt })
            .from(playerProgress)
            .where(eq(playerProgress.batchId, batchId!))
        ).filter((r) => r.active !== null).length
      : 0;
    record(
      '7. Admin Scale (600 Users)',
      'CLOSE_BATCH atomically pauses all 600+ stopwatches in bulk SQL',
      closeBatchRes.status === 200 && activeTimersRemaining === 0,
      `status=${closeBatchRes.status}, activeTimersRemaining=${activeTimersRemaining}`,
      Math.round(closeBatchRes.ms)
    );
  } finally {
    // ------------------------------------------------------------------
    // PHASE 7: 100% CLEANUP OF ALL 600 SYNTHETIC TEST RECORDS & SOCKETS
    // ------------------------------------------------------------------
    for (const h of sseHandles) h.close();

    if (createdStudentIds.length > 0) {
      await db.delete(students).where(inArray(students.id, createdStudentIds));
    }
    if (batchId) {
      await db.delete(batches).where(eq(batches.id, batchId));
    }
    await db.delete(auditLogs).where(like(auditLogs.actorId, `${RUN_TAG}%`));
    await db.delete(auditLogs).where(like(auditLogs.targetId, `${BATCH_CODE}%`));

    if (superAdminToken) {
      await requestJson('POST', '/api/admin/logout', { token: superAdminToken, body: { token: superAdminToken } }).catch(() => {});
    }
    if (regularAdminToken) {
      await requestJson('POST', '/api/admin/logout', { token: regularAdminToken, body: { token: regularAdminToken } }).catch(() => {});
    }

    httpAgent.destroy();
    await pool.end();
  }

  const passedCount = checks.filter((c) => c.passed).length;
  const failedCount = checks.length - passedCount;
  console.log(`\n======================================================================`);
  console.log(`FINAL VERDICT: ${passedCount}/${checks.length} PASSED | ${failedCount} FAILED`);
  console.log(`======================================================================\n`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal stress suite error:', err);
  process.exit(1);
});
