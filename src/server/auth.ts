import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq, and, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { administrators, adminSessions, sessions, students, batches } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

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

let cachedCipherKey: Buffer | null = null;
function getAccessCodeCipherKey(): Buffer {
  if (cachedCipherKey) return cachedCipherKey;
  const material =
    process.env.ACCESS_CODE_KEY ||
    process.env.SQL_PASSWORD ||
    crypto.randomBytes(32).toString('hex');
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
    competitionId: string;
    fullName: string;
    className: string;
    section: string;
    sessionStatus: string;
    sessionExpiresAt: string;
  };
}

export interface AdminAuthRequest extends Request {
  adminUser?: {
    id: number;
    uid: string;
    username: string | null;
    email: string;
    displayName: string;
    role: string;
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
  return true;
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
  const rows = await db
    .select({
      sessionId: sessions.id,
      studentId: sessions.studentId,
      batchId: sessions.batchId,
      sessionStatus: sessions.status,
      expiresAt: sessions.expiresAt,
      competitionId: students.competitionId,
      fullName: students.fullName,
      className: students.className,
      section: students.section,
      isActive: students.isActive,
      batchStatus: batches.status,
      batchDeadlineAt: batches.deadlineAt,
    })
    .from(sessions)
    .innerJoin(students, eq(sessions.studentId, students.id))
    .innerJoin(batches, eq(sessions.batchId, batches.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);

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

  // Update heartbeat
  await db
    .update(sessions)
    .set({ lastHeartbeatAt: now, connected: true })
    .where(and(eq(sessions.id, row.sessionId)));

  return {
    ok: true,
    studentSession: {
      sessionId: row.sessionId,
      studentId: row.studentId,
      batchId: row.batchId,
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
    const resolved = await resolveStudentSession(req);
    if (!resolved.ok) {
      return res.status(401).json({ error: resolved.message });
    }
    req.studentSession = resolved.studentSession;
    return next();
  } catch (err) {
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
      const localSessionRows = await db
        .select({
          id: administrators.id,
          uid: administrators.uid,
          username: administrators.username,
          email: administrators.email,
          displayName: administrators.displayName,
          role: administrators.role,
        })
        .from(adminSessions)
        .innerJoin(administrators, eq(adminSessions.adminId, administrators.id))
        .where(and(eq(adminSessions.tokenHash, tokenHash), gt(adminSessions.expiresAt, now)))
        .limit(1);

      if (localSessionRows.length > 0) {
        req.adminUser = localSessionRows[0];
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

    const existing = await db.select().from(administrators);
    let adminRecord = existing.find((a) => a.uid === decoded.uid || a.email.toLowerCase() === email);

    if (!adminRecord) {
      if (existing.length === 0) {
        const inserted = await db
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
          .returning();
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
    console.error('Admin auth middleware error:', err);
    return res.status(500).json({ error: 'Administrator authentication check failed.' });
  }
}
