/**
 * Progressive Ramp-Up Load Test: 50 → 400 Simultaneous Virtual Users
 *
 * Tests the live CHRONOSPHERE: ZERO HOUR Express + PostgreSQL server across
 * 8 escalating concurrency waves (50, 100, 150, 200, 250, 300, 350, 400 VUs)
 * plus a sustained 400-VU active gameplay burst.
 *
 * Seeds an isolated temporary batch + 400 synthetic operators and always
 * cleans them up in a finally block.
 *
 * Run with: npx tsx tests/load/ramp-50-to-400.ts
 */
import 'dotenv/config';
import { eq, inArray } from 'drizzle-orm';
import { db, pool } from '../../src/db/index.ts';
import { batches, students, sessions, playerProgress } from '../../src/db/schema.ts';
import { hashAccessCode } from '../../src/server/auth.ts';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const STAGES = [50, 100, 150, 200, 250, 300, 350, 400];
const MAX_VUS = Math.max(...STAGES);
const TEST_BATCH_CODE = 'LOADTEST-400-TMP';
const TEST_ACCESS_CODE = 'LOAD-TEST';
const REQ_TIMEOUT_MS = 25_000;

interface ReqMetric {
  endpoint: 'health' | 'login' | 'session' | 'checkpoint';
  status: number;
  ok: boolean;
  ms: number;
  error?: string;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarize(metrics: ReqMetric[], wallMs: number) {
  const latencies = metrics.map((m) => m.ms).sort((a, b) => a - b);
  const okCount = metrics.filter((m) => m.ok).length;
  const failCount = metrics.length - okCount;
  const avg = latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;
  const statusCounts: Record<string, number> = {};
  for (const m of metrics) {
    const key = m.error ? `ERR:${m.error}` : String(m.status);
    statusCounts[key] = (statusCounts[key] || 0) + 1;
  }

  const byEndpoint: Record<string, { ok: number; fail: number; p50: number; p95: number; max: number }> = {};
  for (const ep of ['health', 'login', 'session', 'checkpoint'] as const) {
    const epMetrics = metrics.filter((m) => m.endpoint === ep);
    if (epMetrics.length === 0) continue;
    const epLat = epMetrics.map((m) => m.ms).sort((a, b) => a - b);
    byEndpoint[ep] = {
      ok: epMetrics.filter((m) => m.ok).length,
      fail: epMetrics.filter((m) => !m.ok).length,
      p50: Math.round(percentile(epLat, 50)),
      p95: Math.round(percentile(epLat, 95)),
      max: Math.round(epLat[epLat.length - 1] || 0),
    };
  }

  return {
    totalRequests: metrics.length,
    okCount,
    failCount,
    errorRatePct: metrics.length ? Number(((failCount / metrics.length) * 100).toFixed(2)) : 0,
    wallMs: Math.round(wallMs),
    rps: wallMs > 0 ? Number(((metrics.length / wallMs) * 1000).toFixed(1)) : 0,
    avgMs: Math.round(avg),
    p50Ms: Math.round(percentile(latencies, 50)),
    p95Ms: Math.round(percentile(latencies, 95)),
    p99Ms: Math.round(percentile(latencies, 99)),
    maxMs: Math.round(latencies[latencies.length - 1] || 0),
    statusCounts,
    byEndpoint,
  };
}

async function timedFetch(
  endpoint: ReqMetric['endpoint'],
  url: string,
  init?: RequestInit
): Promise<{ metric: ReqMetric; json: Record<string, unknown> | null }> {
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
    return {
      metric: { endpoint, status: res.status, ok: res.status === 200, ms },
      json,
    };
  } catch (err) {
    const ms = performance.now() - t0;
    const msg = err instanceof Error ? err.name || err.message : 'FETCH_ERR';
    return {
      metric: { endpoint, status: 0, ok: false, ms, error: msg },
      json: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runSingleVuFullFlow(
  vuIndex: number,
  tokenMap: Map<number, string>
): Promise<ReqMetric[]> {
  const metrics: ReqMetric[] = [];
  const compId = `LOAD-VU-${String(vuIndex).padStart(3, '0')}`;

  // 1. Health check
  const h = await timedFetch('health', `${BASE_URL}/api/health`);
  metrics.push(h.metric);

  // 2. Authenticated student login
  const login = await timedFetch('login', `${BASE_URL}/api/student/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ competitionId: compId, accessCode: TEST_ACCESS_CODE }),
  });
  metrics.push(login.metric);

  const token = typeof login.json?.token === 'string' ? login.json.token : null;
  if (!login.metric.ok || !token) {
    return metrics;
  }
  tokenMap.set(vuIndex, token);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // 3. Session hydration
  const sess = await timedFetch('session', `${BASE_URL}/api/student/session`, {
    headers: authHeaders,
  });
  metrics.push(sess.metric);

  // 4. Gameplay checkpoint write
  const cp = await timedFetch('checkpoint', `${BASE_URL}/api/student/checkpoint`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      posX: 180 + (vuIndex % 40) * 5,
      posY: 220 + (vuIndex % 20) * 4,
      roomId: 'engineering_entrance',
    }),
  });
  metrics.push(cp.metric);

  return metrics;
}

async function runGameplayOnlyVu(vuIndex: number, token: string): Promise<ReqMetric[]> {
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
  const [sess, cp] = await Promise.all([
    timedFetch('session', `${BASE_URL}/api/student/session`, { headers: authHeaders }),
    timedFetch('checkpoint', `${BASE_URL}/api/student/checkpoint`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        posX: 240 + (vuIndex % 50) * 3,
        posY: 260 + (vuIndex % 25) * 3,
        roomId: 'engineering_entrance',
      }),
    }),
  ]);
  return [sess.metric, cp.metric];
}

async function cleanupTestData() {
  const existingBatch = await db
    .select()
    .from(batches)
    .where(eq(batches.batchCode, TEST_BATCH_CODE))
    .limit(1);

  const compIds = Array.from(
    { length: MAX_VUS },
    (_, i) => `LOAD-VU-${String(i + 1).padStart(3, '0')}`
  );
  const existingStudents = await db
    .select({ id: students.id })
    .from(students)
    .where(inArray(students.competitionId, compIds));

  const studentIds = existingStudents.map((s) => s.id);
  if (studentIds.length > 0) {
    await db.delete(sessions).where(inArray(sessions.studentId, studentIds));
    await db.delete(playerProgress).where(inArray(playerProgress.studentId, studentIds));
    await db.delete(students).where(inArray(students.id, studentIds));
  }
  if (existingBatch[0]) {
    await db.delete(batches).where(eq(batches.id, existingBatch[0].id));
  }
}

async function main() {
  console.log(`Target: ${BASE_URL}`);
  console.log(`Stages: ${STAGES.join(' → ')} simultaneous VUs (+ 400-VU active gameplay burst)`);

  // Clean any leftover test records first
  await cleanupTestData();

  // Seed isolated temporary batch + 400 students
  const [batch] = await db
    .insert(batches)
    .values({
      batchCode: TEST_BATCH_CODE,
      name: 'Temporary Load Test Batch (400 VUs)',
      status: 'RUNNING',
      durationMinutes: 60,
      loginOpenedAt: new Date(),
      startedAt: new Date(),
      deadlineAt: null,
    })
    .returning();

  const sharedHash = hashAccessCode(TEST_ACCESS_CODE);
  const studentRows = Array.from({ length: MAX_VUS }, (_, i) => ({
    competitionId: `LOAD-VU-${String(i + 1).padStart(3, '0')}`,
    fullName: `Load Operator ${i + 1}`,
    className: String(9 + (i % 3)),
    section: 'A',
    batchId: batch.id,
    accessCodeHash: sharedHash,
    isActive: true,
  }));

  await db.insert(students).values(studentRows);
  console.log(`Seeded temporary batch ${batch.batchCode} with ${MAX_VUS} synthetic operators.\n`);

  const tokenMap = new Map<number, string>();
  const stageResults: Array<{ stage: string; vus: number; summary: ReturnType<typeof summarize> }> = [];

  try {
    // Progressive ramp: 50 -> 100 -> 150 -> 200 -> 250 -> 300 -> 350 -> 400 VUs
    for (const vus of STAGES) {
      const t0 = performance.now();
      const nested = await Promise.all(
        Array.from({ length: vus }, (_, i) => runSingleVuFullFlow(i + 1, tokenMap))
      );
      const wallMs = performance.now() - t0;
      const flat = nested.flat();
      const summary = summarize(flat, wallMs);
      stageResults.push({ stage: `Ramp ${vus} VUs (Full Login+Session+Checkpoint)`, vus, summary });

      console.log(
        `[${String(vus).padStart(3)} VUs] Reqs=${summary.totalRequests} | OK=${summary.okCount} Fail=${summary.failCount} (${summary.errorRatePct}%) | ` +
          `RPS=${summary.rps} | Avg=${summary.avgMs}ms P50=${summary.p50Ms}ms P95=${summary.p95Ms}ms P99=${summary.p99Ms}ms Max=${summary.maxMs}ms | ` +
          `LoginP95=${summary.byEndpoint.login?.p95 ?? '-'}ms SessP95=${summary.byEndpoint.session?.p95 ?? '-'}ms CpP95=${summary.byEndpoint.checkpoint?.p95 ?? '-'}ms`
      );
      if (summary.failCount > 0) {
        console.log(`   Status breakdown:`, JSON.stringify(summary.statusCounts));
      }

      // Brief cooldown between ramp steps
      await new Promise((r) => setTimeout(r, 1200));
    }

    // Active gameplay burst at 400 concurrent logged-in VUs (Session + Checkpoint simultaneously)
    const activeEntries = Array.from(tokenMap.entries()).slice(0, 400);
    if (activeEntries.length > 0) {
      const t0 = performance.now();
      const nested = await Promise.all(
        activeEntries.map(([vuIdx, token]) => runGameplayOnlyVu(vuIdx, token))
      );
      const wallMs = performance.now() - t0;
      const summary = summarize(nested.flat(), wallMs);
      stageResults.push({
        stage: `Peak ${activeEntries.length} VUs Sustained Active Gameplay (Session+Checkpoint)`,
        vus: activeEntries.length,
        summary,
      });

      console.log(
        `\n[GAMEPLAY ${activeEntries.length} VUs] Reqs=${summary.totalRequests} | OK=${summary.okCount} Fail=${summary.failCount} (${summary.errorRatePct}%) | ` +
          `RPS=${summary.rps} | Avg=${summary.avgMs}ms P50=${summary.p50Ms}ms P95=${summary.p95Ms}ms P99=${summary.p99Ms}ms Max=${summary.maxMs}ms | ` +
          `SessP95=${summary.byEndpoint.session?.p95 ?? '-'}ms CpP95=${summary.byEndpoint.checkpoint?.p95 ?? '-'}ms`
      );
    }

    console.log('\n=== JSON_SUMMARY_START ===');
    console.log(JSON.stringify(stageResults, null, 2));
    console.log('=== JSON_SUMMARY_END ===');
  } finally {
    await cleanupTestData();
    await pool.end();
    console.log('\nCleaned up all temporary load-test data from PostgreSQL.');
  }
}

main().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
