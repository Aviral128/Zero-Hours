import { describe, expect, it } from 'vitest';
import { isTransientDbError, withDbRetry } from '../../src/db/index.ts';

describe('Cloud SQL Transient Socket Error Detection & Retry', () => {
  it('recognizes nested DrizzleQueryError wrapping Cloud SQL ENOENT socket error', () => {
    const socketErr = Object.assign(
      new Error('connect ENOENT /app/cloudsql/project:region:instance/.s.PGSQL.5432'),
      { code: 'ENOENT' },
    );
    const drizzleErr = Object.assign(
      new Error('Failed query: select "key", "value" from "system_settings"'),
      { cause: socketErr },
    );

    expect(isTransientDbError(socketErr)).toBe(true);
    expect(isTransientDbError(drizzleErr)).toBe(true);
  });

  it('does not treat permanent SQL syntax or constraint errors as transient', () => {
    const syntaxErr = Object.assign(new Error('syntax error at or near "FROM"'), { code: '42601' });
    expect(isTransientDbError(syntaxErr)).toBe(false);
  });

  it('retries transient ENOENT errors and resolves once socket recovers', async () => {
    let attempts = 0;
    const result = await withDbRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          const cause = Object.assign(new Error('connect ENOENT /app/cloudsql/.s.PGSQL.5432'), {
            code: 'ENOENT',
          });
          throw Object.assign(new Error('Failed query'), { cause });
        }
        return 'MOCK';
      },
      { maxAttempts: 4, initialDelayMs: 50, maxDelayMs: 100 },
    );

    expect(result).toBe('MOCK');
    expect(attempts).toBe(3);
  });
});
