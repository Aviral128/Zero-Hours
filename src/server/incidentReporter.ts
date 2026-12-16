import { Router, type Request, type Response, type NextFunction } from 'express';
import { db, isTransientDbError } from '../db/index.ts';
import { technicalIncidents } from '../db/schema.ts';
import { realtimeHub } from './realtime.ts';
import { resolveStudentSession } from './auth.ts';
import { resolveMockStudentSession } from './mockEngine.ts';

const ALLOWED_TECH_CATEGORIES = new Set([
  'AUTO_CLIENT',
  'AUTO_SERVER',
  'API_ERROR',
  'MINIGAME',
  'NETWORK',
  'WORKSTATION',
  'SESSION',
  'DATABASE',
  'AUDIO',
  'OTHER',
]);

// Deduplicate identical auto-reported errors for 60 seconds so error loops never flood PostgreSQL
const DEDUPE_WINDOW_MS = 60_000;
const recentIncidentMap = new Map<string, number>();

// Per-IP sliding-window rate limiter for client auto-reports (max 15 reports / 60s per IP)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_IP = 15;
const ipRateBuckets = new Map<string, number[]>();

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeTechCategory(raw: unknown, fallback = 'AUTO_CLIENT'): string {
  const upper = sanitizeText(raw, 32).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  if (ALLOWED_TECH_CATEGORIES.has(upper)) return upper;
  return fallback;
}

function pruneDedupeMap(now: number): void {
  if (recentIncidentMap.size <= 400) return;
  for (const [k, ts] of recentIncidentMap.entries()) {
    if (now - ts > DEDUPE_WINDOW_MS) {
      recentIncidentMap.delete(k);
    }
  }
}

export interface RecordTechnicalIncidentInput {
  category: string;
  description: string;
  studentId?: number | null;
  batchId?: number | null;
  reportedByAdminId?: number | null;
  dedupeKey?: string;
}

/**
 * Persists a technical incident or auto-captured error into `technical_incidents`
 * (strictly excluding proctoring warnings/lockouts, which have their own channel)
 * and broadcasts a live SSE notification to signed-in administrators.
 */
export async function recordTechnicalIncident(
  input: RecordTechnicalIncidentInput,
): Promise<{ recorded: boolean; id?: number }> {
  const category = normalizeTechCategory(input.category, 'AUTO_SERVER');
  const description = sanitizeText(input.description, 480);
  if (!description) return { recorded: false };

  const now = Date.now();
  const dedupeKey = input.dedupeKey || `${category}::${description.slice(0, 160)}`;
  const lastSeen = recentIncidentMap.get(dedupeKey);
  if (lastSeen && now - lastSeen < DEDUPE_WINDOW_MS) {
    return { recorded: false };
  }
  recentIncidentMap.set(dedupeKey, now);
  pruneDedupeMap(now);

  try {
    const inserted = await db
      .insert(technicalIncidents)
      .values({
        category,
        description,
        studentId: input.studentId ?? null,
        batchId: input.batchId ?? null,
        reportedByAdminId: input.reportedByAdminId ?? null,
        status: 'OPEN',
      })
      .returning();

    const row = inserted[0];
    if (row) {
      realtimeHub.broadcastAdminEvent('admin:incident_logged', {
        id: row.id,
        category: row.category,
        description: row.description,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
        autoReported: row.reportedByAdminId === null,
      });
      return { recorded: true, id: row.id };
    }
    return { recorded: false };
  } catch (err) {
    // Never crash caller if DB itself is briefly unavailable while logging an incident
    console.error('recordTechnicalIncident failed:', err);
    return { recorded: false };
  }
}

function allowClientReportIp(ip: string): boolean {
  const now = Date.now();
  const bucket = (ipRateBuckets.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (bucket.length >= RATE_MAX_PER_IP) {
    ipRateBuckets.set(ip, bucket);
    return false;
  }
  bucket.push(now);
  ipRateBuckets.set(ip, bucket);
  if (ipRateBuckets.size > 1000) {
    for (const [k, arr] of ipRateBuckets.entries()) {
      if (!arr.some((ts) => now - ts < RATE_WINDOW_MS)) {
        ipRateBuckets.delete(k);
      }
    }
  }
  return true;
}

export const incidentsPublicRouter = Router();

/**
 * POST /api/incidents/report
 * Accepts sanitized automatic client-side error/crash/minigame/network reports
 * and persists them into `technical_incidents` for live administrator visibility.
 */
incidentsPublicRouter.post('/report', async (req: Request, res: Response) => {
  try {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    if (!allowClientReportIp(ip)) {
      return res.status(429).json({ ok: false, error: 'Too many error reports.' });
    }

    const category = normalizeTechCategory(req.body?.category, 'AUTO_CLIENT');
    const message = sanitizeText(req.body?.message, 260);
    const context = sanitizeText(req.body?.context, 120);
    const route = sanitizeText(req.body?.route, 80);
    const modeTag = sanitizeText(req.body?.mode, 16).toUpperCase();

    if (!message) {
      return res.status(400).json({ ok: false, error: 'Error message is required.' });
    }

    const lowerMsg = message.toLowerCase();
    if (
      lowerMsg.includes('websocket closed without opened') ||
      lowerMsg.includes('failed to connect to websocket') ||
      lowerMsg.includes('resizeobserver loop') ||
      (lowerMsg.includes('websocket') && (lowerMsg.includes('hmr') || lowerMsg.includes('vite')))
    ) {
      return res.status(202).json({ ok: true, ignored: true });
    }

    // Best-effort actor identification without blocking unauthenticated crash reports
    let actorTag = modeTag === 'MOCK' ? 'MOCK-CLIENT' : modeTag === 'ADMIN' ? 'ADMIN-CLIENT' : 'CLIENT';
    let studentId: number | null = null;
    let batchId: number | null = null;

    try {
      if (modeTag === 'MOCK') {
        const mockRes = await resolveMockStudentSession(req);
        if (mockRes.ok) {
          actorTag = `MOCK · ${mockRes.mockSession.mockId} (${mockRes.mockSession.fullName})`;
        }
      } else if (modeTag === 'ADMIN') {
        actorTag = 'ADMIN-CONSOLE';
      } else {
        const studentRes = await resolveStudentSession(req);
        if (studentRes.ok) {
          studentId = studentRes.studentSession.studentId;
          batchId = studentRes.studentSession.batchId;
          actorTag = `REAL · ${studentRes.studentSession.competitionId} (${studentRes.studentSession.fullName})`;
        } else {
          const mockRes = await resolveMockStudentSession(req);
          if (mockRes.ok) {
            actorTag = `MOCK · ${mockRes.mockSession.mockId} (${mockRes.mockSession.fullName})`;
          }
        }
      }
    } catch {
      // ignore lookup failures during error reporting
    }

    const parts = [`[AUTO · ${actorTag}]`, message];
    if (context) parts.push(`(${context})`);
    if (route) parts.push(`@ ${route}`);
    const description = parts.join(' ').slice(0, 480);

    await recordTechnicalIncident({
      category,
      description,
      studentId,
      batchId,
      reportedByAdminId: null,
      dedupeKey: `CLIENT::${category}::${message.slice(0, 140)}`,
    });

    return res.status(202).json({ ok: true });
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ ok: false, retryable: true });
    }
    console.error('Client incident report handler error:', err);
    return res.status(500).json({ ok: false });
  }
});

/**
 * Middleware that automatically captures any 5xx API response across all routes
 * and logs it into `technical_incidents` without affecting request latency.
 */
export function apiErrorAutoCaptureMiddleware(req: Request, res: Response, next: NextFunction) {
  if (req.path.startsWith('/incidents/report') || req.path === '/health') {
    return next();
  }

  let capturedErrorDetail = '';
  const origJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 500 && body && typeof body === 'object' && 'error' in body) {
      const e = (body as { error?: unknown }).error;
      if (typeof e === 'string') {
        capturedErrorDetail = sanitizeText(e, 180);
      }
    }
    return origJson(body);
  }) as typeof res.json;

  res.on('finish', () => {
    if (res.statusCode >= 500) {
      const pathClean = sanitizeText(req.originalUrl.split('?')[0], 100);
      const detail = capturedErrorDetail ? ` — ${capturedErrorDetail}` : '';
      const desc = `[AUTO · SERVER ${res.statusCode}] ${req.method} ${pathClean}${detail}`;
      void recordTechnicalIncident({
        category: res.statusCode === 503 ? 'DATABASE' : 'AUTO_SERVER',
        description: desc,
        dedupeKey: `SERVER::${res.statusCode}::${req.method}::${pathClean}::${capturedErrorDetail.slice(0, 80)}`,
      });
    }
  });

  return next();
}

/**
 * Express 4-argument fallback error handler for unhandled exceptions in routes.
 */
export function apiUnhandledErrorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const errMsg = err instanceof Error ? err.message : String(err ?? 'Unknown server exception');
  const pathClean = sanitizeText(req.originalUrl.split('?')[0], 100);
  console.error(`Unhandled API error on ${req.method} ${pathClean}:`, err);

  void recordTechnicalIncident({
    category: 'AUTO_SERVER',
    description: `[AUTO · UNHANDLED] ${req.method} ${pathClean} — ${sanitizeText(errMsg, 220)}`,
    dedupeKey: `UNHANDLED::${req.method}::${pathClean}::${sanitizeText(errMsg, 80)}`,
  });

  if (!res.headersSent) {
    res.status(500).json({ error: 'Unexpected server error occurred.' });
  }
}
