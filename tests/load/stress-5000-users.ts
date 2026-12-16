/**
 * 5,000-User Load & Stress Test Suite — CHRONOSPHERE: ZERO HOUR
 *
 * Provisions an isolated temporary batch + 5,000 synthetic students in PostgreSQL,
 * executes 6 high-concurrency HTTP/DB stages (30,000 real requests across all
 * 5,000 unique users) plus a 2,000-stream live SSE fan-out test (within the single-node
 * httpServer.maxConnections = 2500 ceiling), and guarantees 100% database cleanup.
 *
 * Usage:
 *   Full single run:   npx tsx tests/load/stress-5000-users.ts
 *   Split phase 1:     npx tsx tests/load/stress-5000-users.ts --phase=1
 *   Split phase 2:     npx tsx tests/load/stress-5000-users.ts --phase=2
 */
import 'dotenv/config';
import fs from 'fs';
import http from 'http';
import { eq, inArray, like } from 'drizzle-orm';
import { db, pool } from '../../src/db/index.ts';
import {
  auditLogs,
  batches,
  challengeCompletions,
  cutsceneCheckpoints,
  playerProgress,
  sessions,
  students,
} from '../../src/db/schema.ts';
import { encryptAccessCode, hashAccessCode } from '../../src/server/auth.ts';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';
const TOTAL_USERS = Number(process.env.LOAD_USERS || 5000);
const PHASE_ARG = process.argv.find((a) => a.startsWith('--phase='))?.split('=')[1] || 'all';
const STATE_FILE = '/tmp/chronosphere_load5k_state.json';
const SHARED_CODE = 'LOAD-5000';
const REQ_TIMEOUT_MS = 60_000;
const LOGIN_CONC = Number(process.env.LOAD_LOGIN_CONC || 80);
const IO_CONC = Number(process.env.LOAD_IO_CONC || 150);
const BURST_CONC = Number(process.env.LOAD_BURST_CONC || 250);

interface ReqResult {
  status: number;
  ok: boolean;
  ms: number;
  data?: any;
  error?: string;
}

interface StageSummary {
  stage: string;
  concurrency: number;
  total: number;
  ok: number;
  fail: number;
  errorRatePct: number;
  wallMs: number;
  rps: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  statusBreakdown: Record<string, number>;
}

interface SavedPhaseState {
  runTag: string;
  batchCode: string;
  batchId: number;
  createdStudentIds: number[];
  activeTokens: Array<{ studentId: number; competitionId: string; token: string }>;
  stageSummaries: StageSummary[];
}

const httpAgent = new http.Agent({
  keepAlive: true,
  maxSockets: 400,
  maxFreeSockets: 100,
});

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

function summarize(stage: string, concurrency: number, results: ReqResult[], wallMs: number): StageSummary {
  const latencies = results.map((r) => r.ms).sort((a, b) => a - b);
  const ok = results.filter((r) => r.ok).length;
  const fail = results.length - ok;
  const statusBreakdown: Record<string, number> = {};
  for (const r of results) {
    const key = r.error ? `ERR:${r.error}` : String(r.status);
    statusBreakdown[key] = (statusBreakdown[key] || 0) + 1;
  }
  return {
    stage,
    concurrency,
    total: results.length,
    ok,
    fail,
    errorRatePct: results.length ? Number(((fail / results.length) * 100).toFixed(2)) : 0,
    wallMs: Math.round(wallMs),
    rps: wallMs > 0 ? Number(((results.length / wallMs) * 1000).toFixed(1)) : 0,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    maxMs: Math.round(latencies[latencies.length - 1] || 0),
    statusBreakdown,
  };
}

function printStage(s: StageSummary) {
  console.log(
    `[${s.stage}] N=${s.total} (conc=${s.concurrency}) | OK=${s.ok} Fail=${s.fail} (${s.errorRatePct}%) | ` +
      `Wall=${s.wallMs}ms RPS=${s.rps} | P50=${s.p50Ms}ms P95=${s.p95Ms}ms P99=${s.p99Ms}ms Max=${s.maxMs}ms`
  );
  if (s.fail > 0) {
    console.log(`   Status breakdown: ${JSON.stringify(s.statusBreakdown)}`);
  }
}

async function runPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, idx: number) => Promise<R>,
  progressLabel?: string
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  let completed = 0;
  const t0 = performance.now();
  const step = Math.max(500, Math.floor(items.length / 5));
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i], i);
      completed++;
      if (progressLabel && completed % step === 0 && completed < items.length) {
        const elapsedSec = ((performance.now() - t0) / 1000).toFixed(1);
        const rps = ((completed / (performance.now() - t0)) * 1000).toFixed(1);
        console.log(`   ... ${progressLabel}: ${completed}/${items.length} (${elapsedSec}s, ${rps} req/s)`);
      }
    }
  });
  await Promise.all(workers);
  return results;
}

function requestJson(
  method: string,
  path: string,
  options?: { token?: string; body?: unknown; parseJson?: boolean }
): Promise<ReqResult> {
  const start = performance.now();
  return new Promise((resolve) => {
    const payload = options?.body !== undefined ? JSON.stringify(options.body) : undefined;
    const headers: Record<string, string> = {
      ...(payload
        ? { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(payload)) }
        : {}),
      ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
    };
    const req = http.request(
      `${BASE_URL}${path}`,
      { method, headers, agent: httpAgent, timeout: REQ_TIMEOUT_MS },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const ms = performance.now() - start;
          const status = res.statusCode || 0;
          let data: any = undefined;
          if (options?.parseJson !== false) {
            const raw = Buffer.concat(chunks).toString('utf8');
            try {
              data = raw ? JSON.parse(raw) : {};
            } catch {
              data = raw;
            }
          }
          resolve({ status, ok: status === 200, ms, data });
        });
      }
    );
    req.on('error', (err) => {
      resolve({ status: 0, ok: false, ms: performance.now() - start, error: err.name || err.message });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 0, ok: false, ms: performance.now() - start, error: 'TIMEOUT' });
    });
    if (payload) req.write(payload);
    req.end();
  });
}

function openSseStream(
  token: string,
  agent: http.Agent,
  timeoutMs = 15_000
): Promise<{ connected: boolean; ms: number; error?: string; close: () => void }> {
  const t0 = performance.now();
  return new Promise((resolve) => {
    let settled = false;
    let buf = '';
    const close = () => {
      try {
        req.destroy();
      } catch {
        // ignore
      }
    };
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        close();
        resolve({ connected: false, ms: performance.now() - t0, error: 'SSE_TIMEOUT', close });
      }
    }, timeoutMs);

    const req = http.request(
      `${BASE_URL}/api/student/events`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        agent,
      },
      (res) => {
        if ((res.statusCode || 0) !== 200) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            close();
            resolve({ connected: false, ms: performance.now() - t0, error: `HTTP_${res.statusCode}`, close });
          }
          return;
        }
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          if (settled) return;
          buf += chunk;
          if (buf.includes('event: connected')) {
            settled = true;
            clearTimeout(timer);
            resolve({ connected: true, ms: performance.now() - t0, close });
          }
        });
        res.on('error', () => {});
      }
    );
    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ connected: false, ms: performance.now() - t0, error: err.message || 'SSE_ERR', close });
      }
    });
    req.end();
  });
}

async function deleteInChunks<T>(ids: T[], chunkSize: number, fn: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < ids.length; i += chunkSize) {
    await fn(ids.slice(i, i + chunkSize));
  }
}

async function cleanupRecords(runTag: string, batchId: number | null, studentIds: number[]) {
  const cleanT0 = performance.now();
  if (studentIds.length > 0) {
    await deleteInChunks(studentIds, 1000, (ids) =>
      db.delete(cutsceneCheckpoints).where(inArray(cutsceneCheckpoints.studentId, ids))
    );
    await deleteInChunks(studentIds, 1000, (ids) =>
      db.delete(challengeCompletions).where(inArray(challengeCompletions.studentId, ids))
    );
    await deleteInChunks(studentIds, 1000, (ids) =>
      db.delete(sessions).where(inArray(sessions.studentId, ids))
    );
    await deleteInChunks(studentIds, 1000, (ids) =>
      db.delete(playerProgress).where(inArray(playerProgress.studentId, ids))
    );
    await deleteInChunks(studentIds, 1000, (ids) =>
      db.delete(students).where(inArray(students.id, ids))
    );
  }
  if (batchId !== null) {
    await db.delete(batches).where(eq(batches.id, batchId));
  }
  await db.delete(auditLogs).where(like(auditLogs.actorId, `${runTag}%`));
  if (fs.existsSync(STATE_FILE)) {
    fs.unlinkSync(STATE_FILE);
  }
  console.log(`Cleaned up all ${studentIds.length} synthetic load-test rows in ${Math.round(performance.now() - cleanT0)}ms.`);
}

async function main() {
  const suiteStart = performance.now();
  const runPhase1 = PHASE_ARG === 'all' || PHASE_ARG === '1';
  const runPhase2 = PHASE_ARG === 'all' || PHASE_ARG === '2';

  let runTag = `LT5K_${Date.now().toString(36).toUpperCase()}`;
  let batchCode = `LOAD-${runTag}`;
  let batchId: number | null = null;
  let createdStudentIds: number[] = [];
  let activeTokens: Array<{ studentId: number; competitionId: string; token: string }> = [];
  let stageSummaries: StageSummary[] = [];

  const sseHandles: Array<{ close: () => void }> = [];
  const sseAgent = new http.Agent({ keepAlive: false, maxSockets: 2200 });
  let shouldCleanup = runPhase2;

  try {
    if (runPhase1) {
      console.log('======================================================================');
      console.log(`CHRONOSPHERE: ZERO HOUR — ${TOTAL_USERS}-USER LOAD & STRESS TEST (Phase: ${PHASE_ARG})`);
      console.log(`Run Tag: ${runTag} | Target: ${BASE_URL}`);
      console.log('======================================================================\n');

      // 0. PROVISION ISOLATED BATCH + 5,000 SYNTHETIC STUDENTS + PRE-WATCHED CS01 PROGRESS
      const seedT0 = performance.now();
      const [batch] = await db
        .insert(batches)
        .values({
          batchCode,
          name: `Temporary 5000-User Load Batch (${runTag})`,
          status: 'RUNNING',
          durationMinutes: 60,
          loginOpenedAt: new Date(),
          startedAt: new Date(),
          deadlineAt: null,
        })
        .returning();
      batchId = batch.id;

      const sharedHash = hashAccessCode(SHARED_CODE);
      const sharedEnc = encryptAccessCode(SHARED_CODE);
      const seededUsers: Array<{ id: number; competitionId: string }> = [];

      const CHUNK = 1000;
      for (let offset = 0; offset < TOTAL_USERS; offset += CHUNK) {
        const size = Math.min(CHUNK, TOTAL_USERS - offset);
        const rows = Array.from({ length: size }, (_, i) => {
          const num = offset + i + 1;
          return {
            competitionId: `${runTag}-${String(num).padStart(4, '0')}`,
            fullName: `Load Operator ${num}`,
            className: String(9 + (num % 3)),
            section: ['A', 'B', 'C', 'D'][num % 4],
            batchId: batch.id,
            accessCodeHash: sharedHash,
            accessCodeEnc: sharedEnc,
            isActive: true,
          };
        });
        const inserted = await db
          .insert(students)
          .values(rows)
          .returning({ id: students.id, competitionId: students.competitionId });
        for (const s of inserted) {
          seededUsers.push(s);
          createdStudentIds.push(s.id);
        }
        // Pre-seed player_progress + completed CS01 checkpoint so Q01 challenge fetch tests real 200 OK gameplay
        const now = new Date();
        await db.insert(playerProgress).values(
          inserted.map((s) => ({
            studentId: s.id,
            batchId: batch.id,
            currentChapter: 1,
            discoveredRooms: ['engineering_entrance'],
            posX: 180,
            posY: 220,
          }))
        );
        await db.insert(cutsceneCheckpoints).values(
          inserted.map((s) => ({
            studentId: s.id,
            cutsceneId: 'CS01',
            requiredDurationSec: 8,
            status: 'COMPLETED',
            startedAt: now,
            completedAt: now,
          }))
        );
      }
      console.log(
        `Provisioned isolated batch ${batchCode} (id=${batchId}) with ${seededUsers.length} synthetic users in ${Math.round(
          performance.now() - seedT0
        )}ms.\n`
      );

      // STAGE 1: 5,000 CONCURRENT HEALTH CHECKS
      {
        const conc = 250;
        const t0 = performance.now();
        const res = await runPool(seededUsers, conc, () => requestJson('GET', '/api/health', { parseJson: false }));
        const sum = summarize(`1. Health Baseline (${TOTAL_USERS} reqs)`, conc, res, performance.now() - t0);
        stageSummaries.push(sum);
        printStage(sum);
      }

      // STAGE 2: 5,000 UNIQUE STUDENT LOGINS
      {
        const conc = LOGIN_CONC;
        const t0 = performance.now();
        const res = await runPool(
          seededUsers,
          conc,
          async (u) => {
            const r = await requestJson('POST', '/api/student/login', {
              body: { competitionId: u.competitionId, accessCode: SHARED_CODE },
            });
            if (r.ok && typeof r.data?.token === 'string') {
              activeTokens.push({ studentId: u.id, competitionId: u.competitionId, token: r.data.token });
            }
            return r;
          },
          'Logins'
        );
        const sum = summarize(`2. ${TOTAL_USERS} Unique Logins`, conc, res, performance.now() - t0);
        stageSummaries.push(sum);
        printStage(sum);
        const uniqueTokCount = new Set(activeTokens.map((t) => t.token)).size;
        console.log(`   Active unique tokens issued: ${uniqueTokCount}/${TOTAL_USERS}`);
      }

      if (!runPhase2) {
        const saved: SavedPhaseState = {
          runTag,
          batchCode,
          batchId,
          createdStudentIds,
          activeTokens,
          stageSummaries,
        };
        fs.writeFileSync(STATE_FILE, JSON.stringify(saved), 'utf8');
        console.log(`\nPhase 1 complete in ${((performance.now() - suiteStart) / 1000).toFixed(1)}s. State saved for Phase 2.`);
      }
    }

    if (runPhase2) {
      if (!runPhase1) {
        const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as SavedPhaseState;
        runTag = saved.runTag;
        batchCode = saved.batchCode;
        batchId = saved.batchId;
        createdStudentIds = saved.createdStudentIds;
        activeTokens = saved.activeTokens;
        stageSummaries = saved.stageSummaries;
        console.log(`Resuming Phase 2 for ${batchCode} with ${activeTokens.length} authenticated users...\n`);
      }

      // STAGE 3: 5,000 AUTHENTICATED SESSION HYDRATIONS
      {
        const conc = IO_CONC;
        const t0 = performance.now();
        const res = await runPool(
          activeTokens,
          conc,
          (u) => requestJson('GET', '/api/student/session', { token: u.token, parseJson: false }),
          'Sessions'
        );
        const sum = summarize(`3. ${activeTokens.length} Session Hydrations`, conc, res, performance.now() - t0);
        stageSummaries.push(sum);
        printStage(sum);
      }

      // STAGE 4: 5,000 AUTHENTICATED GAMEPLAY CHECKPOINTS
      {
        const conc = IO_CONC;
        const t0 = performance.now();
        const res = await runPool(
          activeTokens,
          conc,
          (u, idx) =>
            requestJson('POST', '/api/student/checkpoint', {
              token: u.token,
              body: {
                posX: 180 + (idx % 400),
                posY: 200 + (idx % 250),
                roomId: 'engineering_entrance',
              },
              parseJson: false,
            }),
          'Checkpoints'
        );
        const sum = summarize(`4. ${activeTokens.length} Gameplay Checkpoints`, conc, res, performance.now() - t0);
        stageSummaries.push(sum);
        printStage(sum);
      }

      // STAGE 5: 5,000 AUTHENTICATED CHALLENGE Q01 FETCHES + ANSWER-KEY LEAK CHECK
      let leakCount = 0;
      const distinctTitles = new Set<string>();
      {
        const conc = IO_CONC;
        const t0 = performance.now();
        const res = await runPool(
          activeTokens,
          conc,
          async (u) => {
            const r = await requestJson('GET', '/api/student/challenges/Q01', { token: u.token });
            if (r.ok && r.data) {
              if (r.data?.challenge?.title) distinctTitles.add(String(r.data.challenge.title));
              const s = JSON.stringify(r.data);
              if (s.includes('validationRule') || s.includes('referenceSolution') || s.includes('expectedOrder')) {
                leakCount++;
              }
            }
            return r;
          },
          'Challenges'
        );
        const sum = summarize(`5. ${activeTokens.length} Challenge Q01 Fetches`, conc, res, performance.now() - t0);
        stageSummaries.push(sum);
        printStage(sum);
        console.log(`   Answer-key leaks: ${leakCount} | Distinct shuffled Q01 variants served: ${distinctTitles.size}`);
      }

      // STAGE 6: 5,000 MIXED READ/WRITE PEAK BURST
      {
        const conc = BURST_CONC;
        const t0 = performance.now();
        const res = await runPool(
          activeTokens,
          conc,
          (u, idx) => {
            if (idx % 2 === 0) {
              return requestJson('GET', '/api/student/session', { token: u.token, parseJson: false });
            }
            return requestJson('POST', '/api/student/checkpoint', {
              token: u.token,
              body: {
                posX: 300 + (idx % 300),
                posY: 260 + (idx % 200),
                roomId: 'engineering_entrance',
              },
              parseJson: false,
            });
          },
          'MixedBurst'
        );
        const sum = summarize(`6. ${activeTokens.length} Mixed Read/Write Burst`, conc, res, performance.now() - t0);
        stageSummaries.push(sum);
        printStage(sum);
      }

      // STAGE 7: 2,000 SIMULTANEOUS PERSISTENT SSE STREAMS (SINGLE-NODE SOCKET TEST)
      const sseTarget = Math.min(2000, activeTokens.length);
      let sseConnected = 0;
      let sseFailed = 0;
      let sseWallMs = 0;
      let sseP95Ms = 0;
      {
        const sseSlice = activeTokens.slice(0, sseTarget);
        const t0 = performance.now();
        const sseRes = await runPool(
          sseSlice,
          150,
          async (u) => {
            const h = await openSseStream(u.token, sseAgent);
            sseHandles.push(h);
            return h;
          },
          'SSE'
        );
        sseWallMs = Math.round(performance.now() - t0);
        sseConnected = sseRes.filter((r) => r.connected).length;
        sseFailed = sseRes.length - sseConnected;
        const sseLat = sseRes.map((r) => r.ms).sort((a, b) => a - b);
        sseP95Ms = percentile(sseLat, 95);
        console.log(
          `[7. Live Persistent SSE Fan-Out] Target=${sseTarget} (server maxConnections=2500) | ` +
            `Connected=${sseConnected} Fail=${sseFailed} | Wall=${sseWallMs}ms P95=${sseP95Ms}ms`
        );
        if (sseFailed > 0) {
          const errs: Record<string, number> = {};
          for (const r of sseRes) {
            if (!r.connected) errs[r.error || 'UNKNOWN'] = (errs[r.error || 'UNKNOWN'] || 0) + 1;
          }
          console.log(`   SSE errors: ${JSON.stringify(errs)}`);
        }
        for (const h of sseHandles) h.close();
        sseHandles.length = 0;
      }

      const postHealth = await requestJson('GET', '/api/health');

      const totalReqs = stageSummaries.reduce((acc, s) => acc + s.total, 0);
      const totalOk = stageSummaries.reduce((acc, s) => acc + s.ok, 0);
      const totalFail = stageSummaries.reduce((acc, s) => acc + s.fail, 0);

      console.log('\n======================================================================');
      console.log(
        `TOTAL HTTP REQUESTS: ${totalReqs} | OK: ${totalOk} | FAIL: ${totalFail} (${((totalFail / totalReqs) * 100).toFixed(2)}%)`
      );
      console.log(`SIMULTANEOUS LIVE SSE STREAMS: ${sseConnected}/${sseTarget} (single-node cap: 2500)`);
      console.log(`ANSWER-KEY LEAKS: ${leakCount} | POST-LOAD HEALTH: HTTP ${postHealth.status}`);
      console.log(`PHASE 2 TIME: ${((performance.now() - suiteStart) / 1000).toFixed(1)}s`);
      console.log('======================================================================');
    }
  } catch (err) {
    shouldCleanup = true;
    throw err;
  } finally {
    for (const h of sseHandles) h.close();
    sseAgent.destroy();
    httpAgent.destroy();
    if (shouldCleanup) {
      await cleanupRecords(runTag, batchId, createdStudentIds);
    }
    await pool.end();
  }
}

main().catch((err) => {
  console.error('5000-user load test crashed:', err);
  process.exit(1);
});
