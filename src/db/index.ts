import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_DISCONNECT_CODES = new Set([
  'ENOENT',
  'ECONNREFUSED',
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  'EAGAIN',
  'EAI_AGAIN',
  'ENOTFOUND',
  '40001',
  '40P01',
  '53300',
  '57014',
  '57P01',
  '57P02',
  '57P03',
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
]);

export function isTransientDbError(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth++) {
    const e = current as { code?: string; errno?: string | number; message?: string; cause?: unknown };
    if (e.code && TRANSIENT_DISCONNECT_CODES.has(String(e.code))) return true;
    const msg = String(e.message || '');
    if (
      /connection terminated|server closed the connection|socket hang up|econnreset|econnrefused|enoent.*\.s\.pgsql|the database system is starting up|timeout expired|deadlock detected|too many clients|too many connections/i.test(
        msg,
      )
    ) {
      return true;
    }
    current = e.cause;
  }
  return false;
}

export async function withDbRetry<T>(
  fn: () => Promise<T>,
  options?: { maxAttempts?: number; initialDelayMs?: number; maxDelayMs?: number },
): Promise<T> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? 4);
  const initialDelayMs = Math.max(50, options?.initialDelayMs ?? 300);
  const maxDelayMs = Math.max(initialDelayMs, options?.maxDelayMs ?? 2500);

  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt >= maxAttempts || !isTransientDbError(err)) {
        throw err;
      }
      const baseDelay = Math.min(maxDelayMs, initialDelayMs * Math.pow(2, attempt - 1));
      const jitter = Math.floor(Math.random() * 120);
      await new Promise((resolve) => setTimeout(resolve, baseDelay + jitter));
    }
  }
  throw lastErr;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 20,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 30000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      maxUses: 7500,
    });

    global._postgresPool.on('error', (err) => {
      // Cloud SQL scale-to-zero or proxy socket restarts periodically close idle sockets;
      // pg.Pool automatically discards the broken client and opens a fresh one on next query.
      if (isTransientDbError(err)) return;
      console.warn('SQL pool idle client warning:', err instanceof Error ? err.message : String(err));
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
export { pool };
