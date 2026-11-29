import { describe, expect, it } from 'vitest';
import { ADMIN_INACTIVITY_TIMEOUT_MS, isAdminSessionInactive } from '../../src/server/auth.ts';

describe('Admin & Super Admin inactivity timeout', () => {
  it('uses a 5-minute default inactivity timeout', () => {
    expect(ADMIN_INACTIVITY_TIMEOUT_MS).toBe(5 * 60 * 1000);
  });

  it('keeps an active session logged in while under the timeout', () => {
    const now = new Date('2026-11-29T10:05:00.000Z');
    const seenJustNow = new Date('2026-11-29T10:04:30.000Z');
    const seenAlmostFiveMinAgo = new Date('2026-11-29T10:00:00.001Z');

    expect(isAdminSessionInactive(seenJustNow, now)).toBe(false);
    expect(isAdminSessionInactive(seenAlmostFiveMinAgo, now)).toBe(false);
  });

  it('marks a session inactive at or beyond the timeout boundary', () => {
    const now = new Date('2026-11-29T10:05:00.000Z');
    const seenExactlyFiveMinAgo = new Date('2026-11-29T10:00:00.000Z');
    const seenTenMinAgo = new Date('2026-11-29T09:55:00.000Z');

    expect(isAdminSessionInactive(seenExactlyFiveMinAgo, now)).toBe(true);
    expect(isAdminSessionInactive(seenTenMinAgo, now)).toBe(true);
  });

  it('fails closed when lastSeenAt is missing or invalid', () => {
    const now = new Date('2026-11-29T10:05:00.000Z');
    expect(isAdminSessionInactive(null, now)).toBe(true);
    expect(isAdminSessionInactive(undefined, now)).toBe(true);
    expect(isAdminSessionInactive('not-a-date', now)).toBe(true);
  });
});
