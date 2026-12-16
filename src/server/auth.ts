import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq, and, gt, lte, or } from 'drizzle-orm';
import { db, isTransientDbError, withDbRetry } from '../db/index.ts';
import { administrators, adminSessions, sessions, students, batches } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getActiveGameModeStrict, SystemModeUnavailableError } from './systemMode.ts';

// Admins & Super Admins are automatically logged out after 5 minutes of inactivity
export const ADMIN_INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000;

export function isAdminSessionInactive(
  lastSeenAt: Date | string | null | undefined,
  now: Date = new Date(),
  timeoutMs: number = ADMIN_INACTIVITY_TIMEOUT_MS
): boolean {
  if (!lastSeenAt) return true;
  const lastMs = lastSeenAt instanceof Date ? lastSeenAt.getTime() : Date.parse(lastSeenAt);
  if (!Number.isFinite(lastMs)) return true;
  return now.getTime() - lastMs >= timeoutMs;
}

export async function purgeInactiveAdminSessions(now: Date = new Date()): Promise<number> {
  const inactiveCutoff = new Date(now.getTime() - ADMIN_INACTIVITY_TIMEOUT_MS);
  const deleted = await db
    .delete(adminSessions)
    .where(or(lte(adminSessions.expiresAt, now), lte(adminSessions.lastSeenAt, inactiveCutoff)))
    .returning({ id: adminSessions.id });
  return deleted.length;
}

function scryptAsync(secret: string, salt: string, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(secret, salt, keylen, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export function hashAccessCode(code: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(code.trim().toUpperCase(), salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyAccessCode(code: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(code.trim().toUpperCase(), salt, 32);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export async function verifyAccessCodeAsync(code: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = await scryptAsync(code.trim().toUpperCase(), salt, 32);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const candidates = storedHash.split('|').filter(Boolean);
  if (candidates.length === 0) return false;
  let matched = false;
  for (const candidate of candidates) {
    const parts = candidate.split(':');
    if (parts.length !== 2) continue;
    const [salt, keyHex] = parts;
    const derived = crypto.scryptSync(password, salt, 32);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length === storedBuf.length && crypto.timingSafeEqual(derived, storedBuf)) {
      matched = true;
    }
  }
  return matched;
}

export async function verifyPasswordAsync(password: string, storedHash: string): Promise<boolean> {
  const candidates = storedHash.split('|').filter(Boolean);
  if (candidates.length === 0) return false;
  let matched = false;
  for (const candidate of candidates) {
    const parts = candidate.split(':');
    if (parts.length !== 2) continue;
    const [salt, keyHex] = parts;
    const derived = await scryptAsync(password, salt, 32);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length === storedBuf.length && crypto.timingSafeEqual(derived, storedBuf)) {
      matched = true;
    }
  }
  return matched;
}

export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateReadableAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[bytes[i] % chars.length];
    if (i === 3) out += '-';
  }
  return out;
}

const WEAK_PLACEHOLDER_SECRETS = new Set([
  'change_me_in_production',
  'changeme',
  'secret',
  'password',
  'default',
  'admin',
]);

export function isWeakSecret(val: string | undefined | null): boolean {
  const trimmed = (val || '').trim();
  if (!trimmed) return true;
  return WEAK_PLACEHOLDER_SECRETS.has(trimmed.toLowerCase());
}

export function validateProductionCryptoConfig(): void {
  if (process.env.NODE_ENV !== 'production') return;
  const key = (process.env.ACCESS_CODE_KEY || '').trim();
  const sqlPw = (process.env.SQL_PASSWORD || '').trim();
  if (isWeakSecret(key) && isWeakSecret(sqlPw)) {
    throw new Error(
      'FATAL: Production requires ACCESS_CODE_KEY (or a non-placeholder SQL_PASSWORD) so encrypted student access codes remain readable across restarts.'
    );
  }
  if (!key && !isWeakSecret(sqlPw)) {
    console.warn(
      '[SECURITY WARNING] ACCESS_CODE_KEY is not set; falling back to SQL_PASSWORD for access-code encryption. Set a dedicated ACCESS_CODE_KEY in production.'
    );
  }
}

let cachedCipherKey: Buffer | null = null;
function getAccessCodeCipherKey(): Buffer {
  if (cachedCipherKey) return cachedCipherKey;
  const configuredKey = (process.env.ACCESS_CODE_KEY || '').trim();
  const sqlPw = (process.env.SQL_PASSWORD || '').trim();

  let material: string;
  if (!isWeakSecret(configuredKey)) {
    material = configuredKey;
  } else if (!isWeakSecret(sqlPw)) {
    material = sqlPw;
  } else if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'ACCESS_CODE_KEY must be configured with a strong secret in production.'
    );
  } else {
    material = crypto.randomBytes(32).toString('hex');
  }

  cachedCipherKey = crypto.scryptSync(material, 'chronosphere-code-vault-v1', 32);
  return cachedCipherKey;
}

export function encryptAccessCode(code: string): string {
  const normalized = code.trim().toUpperCase();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAccessCodeCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(normalized, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptAccessCode(payload: string | null | undefined): string | null {
  if (!payload) return null;
  try {
    const parts = payload.split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getAccessCodeCipherKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export interface StudentAuthRequest extends Request {
  studentSession?: {
    sessionId: number;
    studentId: number;
    batchId: number;
    batchStatus: string;
    batchQuestionSet: number;
    competitionId: string;
    fullName: string;
    className: string;
    section: string;
    sessionStatus: string;
    sessionExpiresAt: string;
  };
}

export interface AdminDeviceInfo {
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  browser: string;
  os: string;
  platform?: string | null;
  screen?: string | null;
  viewport?: string | null;
  timezone?: string | null;
  language?: string | null;
  cores?: number | null;
  memoryGb?: number | null;
  touchSupport?: boolean | null;
}

export function extractClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const raw =
    (typeof xff === 'string' ? xff.split(',')[0] : Array.isArray(xff) ? xff[0] : '') ||
    (typeof req.headers['x-real-ip'] === 'string' ? req.headers['x-real-ip'] : '') ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown';
  return raw.trim().replace(/^::ffff:/, '').slice(0, 96) || 'unknown';
}

export function parseUserAgentInfo(uaRaw: string): Pick<AdminDeviceInfo, 'deviceType' | 'browser' | 'os'> {
  const ua = uaRaw || '';

  let deviceType: 'Desktop' | 'Mobile' | 'Tablet' = 'Desktop';
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = 'Tablet';
  } else if (/Mobile|iPhone|iPod|Windows Phone|BlackBerry|Opera Mini|IEMobile/i.test(ua)) {
    deviceType = 'Mobile';
  }

  let browser = 'Unknown Browser';
  const edg = ua.match(/Edg(?:A|iOS)?\/(\d+)/);
  const opr = ua.match(/(?:OPR|Opera)\/(\d+)/);
  const samsung = ua.match(/SamsungBrowser\/(\d+)/);
  const firefox = ua.match(/(?:Firefox|FxiOS)\/(\d+)/);
  const chrome = ua.match(/(?:Chrome|CriOS)\/(\d+)/);
  const safari = ua.match(/Version\/(\d+(?:\.\d+)?).*Safari/);
  if (edg) browser = `Microsoft Edge ${edg[1]}`;
  else if (opr) browser = `Opera ${opr[1]}`;
  else if (samsung) browser = `Samsung Internet ${samsung[1]}`;
  else if (firefox) browser = `Firefox ${firefox[1]}`;
  else if (chrome) browser = `Chrome ${chrome[1]}`;
  else if (safari) browser = `Safari ${safari[1]}`;
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  else if (/curl\//i.test(ua)) browser = 'cURL Client';

  let os = 'Unknown OS';
  const ios = ua.match(/(?:iPhone OS|CPU OS)\s(\d+[_\d]*)/);
  const android = ua.match(/Android\s(\d+(?:\.\d+)?)/);
  const mac = ua.match(/Mac OS X\s(\d+[_\d]*)/);
  const win = ua.match(/Windows NT\s(\d+\.\d+)/);
  if (ios) os = `iOS ${ios[1].replace(/_/g, '.')}`;
  else if (android) os = `Android ${android[1]}`;
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (win) {
    const map: Record<string, string> = {
      '10.0': 'Windows 10/11',
      '6.3': 'Windows 8.1',
      '6.2': 'Windows 8',
      '6.1': 'Windows 7',
    };
    os = map[win[1]] || `Windows NT ${win[1]}`;
  } else if (mac) {
    os = `macOS ${mac[1].replace(/_/g, '.')}`;
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  return { deviceType, browser, os };
}

export interface AdminAuthRequest extends Request {
  adminUser?: {
    id: number;
    uid: string;
    username: string | null;
    email: string;
    displayName: string;
    role: string;
    sessionId?: number;
  };
}

// Per-student submission rate limiter (sliding window: max 12 attempts per 15s)
const submissionRateMap = new Map<number, number[]>();

export function checkSubmissionRateLimit(studentId: number): boolean {
  const now = Date.now();
  const windowMs = 15_000;
  const maxAttempts = 12;
  const history = (submissionRateMap.get(studentId) || []).filter((t) => now - t < windowMs);
  if (history.length >= maxAttempts) {
    submissionRateMap.set(studentId, history);
    return false;
  }
  history.push(now);
  submissionRateMap.set(studentId, history);
  if (submissionRateMap.size > 2000) {
    for (const [k, v] of submissionRateMap) {
      if (!v.length || now - v[v.length - 1] >= windowMs) submissionRateMap.delete(k);
    }
  }
  return true;
}

// Per-Competition-ID failed login rate limiter (max 15 failures per 60s — safe for 600 classmates on shared school NAT IP)
const studentLoginFailMap = new Map<string, number[]>();

export function isStudentLoginRateLimited(competitionId: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxFailures = 15;
  const key = competitionId.trim().toUpperCase();
  const history = (studentLoginFailMap.get(key) || []).filter((t) => now - t < windowMs);
  if (history.length === 0) {
    studentLoginFailMap.delete(key);
    return false;
  }
  studentLoginFailMap.set(key, history);
  return history.length >= maxFailures;
}

export function recordStudentLoginFailure(competitionId: string): void {
  const now = Date.now();
  const windowMs = 60_000;
  const key = competitionId.trim().toUpperCase();
  const history = (studentLoginFailMap.get(key) || []).filter((t) => now - t < windowMs);
  history.push(now);
  studentLoginFailMap.set(key, history);
  if (studentLoginFailMap.size > 2000) {
    for (const [k, v] of studentLoginFailMap) {
      if (!v.length || now - v[v.length - 1] >= windowMs) studentLoginFailMap.delete(k);
    }
  }
}

export function clearStudentLoginFailures(competitionId: string): void {
  studentLoginFailMap.delete(competitionId.trim().toUpperCase());
}

// Admin login rate limiter (sliding window: max 10 attempts per 60s per key)
const adminLoginRateMap = new Map<string, number[]>();

export function checkAdminLoginRateLimit(key: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxAttempts = 10;
  const history = (adminLoginRateMap.get(key) || []).filter((t) => now - t < windowMs);
  if (history.length >= maxAttempts) {
    adminLoginRateMap.set(key, history);
    return false;
  }
  history.push(now);
  adminLoginRateMap.set(key, history);
  if (adminLoginRateMap.size > 2000) {
    for (const [k, v] of adminLoginRateMap) {
      if (!v.length || now - v[v.length - 1] >= windowMs) adminLoginRateMap.delete(k);
    }
  }
  return true;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = (req as Request & { cookies?: Record<string, string> }).cookies?.cs_session;
  if (cookieToken) return cookieToken;
  return null;
}

export type StudentSessionResolution =
  | {
      ok: true;
      studentSession: NonNullable<StudentAuthRequest['studentSession']>;
    }
  | {
      ok: false;
      reason: 'MISSING' | 'NOT_FOUND' | 'REVOKED' | 'EXPIRED';
      message: string;
    };

export async function resolveStudentSession(req: Request): Promise<StudentSessionResolution> {
  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    return { ok: false, reason: 'MISSING', message: 'Authentication required.' };
  }
  const tokenHash = hashToken(rawToken);
  const rows = await withDbRetry(() =>
    db
      .select({
        sessionId: sessions.id,
        studentId: sessions.studentId,
        batchId: sessions.batchId,
        sessionStatus: sessions.status,
        connected: sessions.connected,
        lastHeartbeatAt: sessions.lastHeartbeatAt,
        expiresAt: sessions.expiresAt,
        competitionId: students.competitionId,
        fullName: students.fullName,
        className: students.className,
        section: students.section,
        isActive: students.isActive,
        batchStatus: batches.status,
        batchDeadlineAt: batches.deadlineAt,
        batchQuestionSet: batches.questionSet,
      })
      .from(sessions)
      .innerJoin(students, eq(sessions.studentId, students.id))
      .innerJoin(batches, eq(sessions.batchId, batches.id))
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1)
  );

  if (!rows.length) {
    return {
      ok: false,
      reason: 'NOT_FOUND',
      message: 'Session not recognized or superseded by another login.',
    };
  }

  const row = rows[0];
  if (!row.isActive || row.sessionStatus === 'REVOKED') {
    return {
      ok: false,
      reason: 'REVOKED',
      message: 'Operator session is no longer active.',
    };
  }

  const now = new Date();
  if (row.expiresAt < now && row.sessionStatus !== 'COMPLETED') {
    await db.update(sessions).set({ status: 'EXPIRED', connected: false }).where(eq(sessions.id, row.sessionId));
    return { ok: false, reason: 'EXPIRED', message: 'Session expired.' };
  }

  // Throttle session heartbeat writes (at most once every 15s per student) to prevent DB write contention at 600+ concurrent users
  if (!row.connected || !row.lastHeartbeatAt || now.getTime() - row.lastHeartbeatAt.getTime() > 15_000) {
    db.update(sessions)
      .set({ lastHeartbeatAt: now, connected: true })
      .where(eq(sessions.id, row.sessionId))
      .catch(() => {});
  }

  return {
    ok: true,
    studentSession: {
      sessionId: row.sessionId,
      studentId: row.studentId,
      batchId: row.batchId,
      batchStatus: row.batchStatus,
      batchQuestionSet: row.batchQuestionSet ?? 1,
      competitionId: row.competitionId,
      fullName: row.fullName,
      className: row.className,
      section: row.section,
      sessionStatus: row.sessionStatus,
      sessionExpiresAt: row.expiresAt.toISOString(),
    },
  };
}

export async function requireStudent(req: StudentAuthRequest, res: Response, next: NextFunction) {
  try {
    if (req.path !== '/logout') {
      const modeSnap = await getActiveGameModeStrict();
      if (modeSnap.mode !== 'REAL') {
        return res.status(403).json({
          error: 'Competition arena is currently in Mock Practice Mode.',
          modeMismatch: true,
          activeMode: modeSnap.mode,
        });
      }
    }
    const resolved = await resolveStudentSession(req);
    if (!resolved.ok) {
      return res.status(401).json({ error: resolved.message });
    }
    req.studentSession = resolved.studentSession;
    return next();
  } catch (err) {
    if (err instanceof SystemModeUnavailableError || isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Student auth middleware error:', err);
    return res.status(500).json({ error: 'Authentication verification failed.' });
  }
}

const JWT_TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const EXPECTED_FIREBASE_TOKEN_ERRORS = new Set([
  'auth/argument-error',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-id-token',
]);

function isFirebaseJwtToken(token: string): boolean {
  return token.length <= 8192 && JWT_TOKEN_PATTERN.test(token);
}

export async function requireAdmin(req: AdminAuthRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Administrator authentication required.' });
    }
    const token = authHeader.slice(7).trim();
    if (!token || token === 'null' || token === 'undefined') {
      return res.status(401).json({ error: 'Administrator authentication required.' });
    }

    // 1. Opaque server-issued admin session token (username/password sign-in)
    if (!isFirebaseJwtToken(token)) {
      const tokenHash = hashToken(token);
      const now = new Date();
      const localSessionRows = await withDbRetry(() =>
        db
          .select({
            id: administrators.id,
            uid: administrators.uid,
            username: administrators.username,
            email: administrators.email,
            displayName: administrators.displayName,
            role: administrators.role,
            sessionId: adminSessions.id,
            lastSeenAt: adminSessions.lastSeenAt,
            ipAddress: adminSessions.ipAddress,
            userAgent: adminSessions.userAgent,
            deviceInfo: adminSessions.deviceInfo,
          })
          .from(adminSessions)
          .innerJoin(administrators, eq(adminSessions.adminId, administrators.id))
          .where(and(eq(adminSessions.tokenHash, tokenHash), gt(adminSessions.expiresAt, now)))
          .limit(1)
      );

      if (localSessionRows.length > 0) {
        const row = localSessionRows[0];

        // Auto-logout admin / super admin if session has been inactive beyond timeout
        if (isAdminSessionInactive(row.lastSeenAt, now)) {
          await db.delete(adminSessions).where(eq(adminSessions.id, row.sessionId)).catch(() => {});
          return res.status(401).json({
            error: 'Session automatically logged out due to inactivity. Please sign in again.',
            code: 'ADMIN_INACTIVE',
          });
        }

        req.adminUser = {
          id: row.id,
          uid: row.uid,
          username: row.username,
          email: row.email,
          displayName: row.displayName,
          role: row.role,
          sessionId: row.sessionId,
        };

        const isBackgroundPoll = req.headers['x-admin-background-poll'] === '1';
        const needsHeartbeat =
          !isBackgroundPoll && (!row.lastSeenAt || now.getTime() - row.lastSeenAt.getTime() > 15_000);
        const needsBackfill = !row.ipAddress || !row.userAgent || !row.deviceInfo;
        if (needsHeartbeat || needsBackfill) {
          const ua = String(req.headers['user-agent'] || '').slice(0, 500);
          const ip = extractClientIp(req);
          const updateFields: Partial<typeof adminSessions.$inferInsert> = {};
          if (needsHeartbeat) updateFields.lastSeenAt = now;
          if (!row.ipAddress) updateFields.ipAddress = ip;
          if (!row.userAgent && ua) updateFields.userAgent = ua;
          if (!row.deviceInfo) updateFields.deviceInfo = parseUserAgentInfo(ua);
          if (Object.keys(updateFields).length > 0) {
            db.update(adminSessions)
              .set(updateFields)
              .where(eq(adminSessions.id, row.sessionId))
              .catch(() => {});
          }
        }
        return next();
      }

      return res.status(401).json({ error: 'Invalid or expired administrator session. Please sign in again.' });
    }

    // 2. Firebase Google Sign-In ID Token (verified 3-segment JWT)
    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(token);
    } catch (verifyErr: unknown) {
      const code =
        typeof verifyErr === 'object' && verifyErr !== null && 'code' in verifyErr
          ? String((verifyErr as { code?: unknown }).code)
          : '';
      if (!EXPECTED_FIREBASE_TOKEN_ERRORS.has(code)) {
        console.error('Admin Firebase ID token verification failed:', verifyErr);
      }
      return res.status(401).json({ error: 'Invalid or expired administrator credentials. Please sign in again.' });
    }

    const email = (decoded.email || '').toLowerCase();
    if (!email) {
      return res.status(403).json({ error: 'Administrator account must have a verified email.' });
    }

    const matchedByUid = await withDbRetry(() =>
      db
        .select()
        .from(administrators)
        .where(eq(administrators.uid, decoded.uid))
        .limit(1)
    );
    let adminRecord = matchedByUid[0];

    if (!adminRecord) {
      const matchedByEmail = await withDbRetry(() =>
        db
          .select()
          .from(administrators)
          .where(eq(administrators.email, email))
          .limit(1)
      );
      adminRecord = matchedByEmail[0];
    }

    if (!adminRecord) {
      const anyAdmin = await withDbRetry(() =>
        db.select({ id: administrators.id }).from(administrators).limit(1)
      );
      if (anyAdmin.length === 0) {
        const inserted = await withDbRetry(() =>
          db
            .insert(administrators)
            .values({
              uid: decoded.uid,
              email,
              displayName: decoded.name || email.split('@')[0],
              role: 'SUPER_ADMIN',
            })
            .onConflictDoUpdate({
              target: administrators.uid,
              set: { email, displayName: decoded.name || email.split('@')[0] },
            })
            .returning()
        );
        adminRecord = inserted[0];
      } else {
        return res.status(403).json({ error: 'This account is not authorized as a Chronosphere administrator.' });
      }
    }

    req.adminUser = {
      id: adminRecord.id,
      uid: adminRecord.uid,
      username: adminRecord.username,
      email: adminRecord.email,
      displayName: adminRecord.displayName,
      role: adminRecord.role,
    };
    return next();
  } catch (err) {
    if (isTransientDbError(err)) {
      return res.status(503).json({ error: 'Database temporarily reconnecting. Please retry.' });
    }
    console.error('Admin auth middleware error:', err);
    return res.status(500).json({ error: 'Administrator authentication check failed.' });
  }
}

export function requireSuperAdmin(req: AdminAuthRequest, res: Response, next: NextFunction) {
  if (!req.adminUser || req.adminUser.role !== 'SUPER_ADMIN') {
    return res.status(403).json({
      error: 'S Admin clearance required for this operation.',
    });
  }
  return next();
}
