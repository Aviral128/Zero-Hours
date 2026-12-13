import { beforeEach, describe, expect, it, vi } from 'vitest';

let mockStoredRow: { key: string; value: string; updatedAt: Date } = {
  key: 'ACTIVE_GAME_MODE',
  value: 'MOCK',
  updatedAt: new Date('2026-12-10T08:13:15.835Z'),
};

vi.mock('../../db/index.ts', () => {
  const selectChain = {
    from: () => ({
      where: () => ({
        limit: async () => [mockStoredRow],
      }),
    }),
  };

  const insertChain = {
    values: (vals: { key: string; value: string; updatedAt?: Date }) => ({
      onConflictDoNothing: async () => [],
      onConflictDoUpdate: async (cfg: { set?: { value?: string; updatedAt?: Date } }) => {
        mockStoredRow = {
          key: vals.key,
          value: cfg?.set?.value ?? vals.value,
          updatedAt: cfg?.set?.updatedAt ?? vals.updatedAt ?? new Date(),
        };
        return [mockStoredRow];
      },
    }),
  };

  return {
    db: {
      select: () => selectChain,
      insert: () => insertChain,
    },
    isTransientDbError: () => false,
    withDbRetry: async <T>(fn: () => Promise<T>) => fn(),
  };
});

import {
  clearSystemModeCacheForTest,
  getActiveGameModeStrict,
  setActiveGameMode,
} from '../systemMode.ts';

describe('systemMode strict read & switch propagation', () => {
  beforeEach(() => {
    mockStoredRow = {
      key: 'ACTIVE_GAME_MODE',
      value: 'MOCK',
      updatedAt: new Date('2026-12-10T08:13:15.835Z'),
    };
    clearSystemModeCacheForTest();
  });

  it('never freezes on the initial inFlightModeRead promise when switching MOCK -> REAL -> MOCK', async () => {
    const initial = await getActiveGameModeStrict();
    expect(initial.mode).toBe('MOCK');

    const switchedReal = await setActiveGameMode('REAL', 5);
    expect(switchedReal.mode).toBe('REAL');

    const afterReal = await getActiveGameModeStrict();
    expect(afterReal.mode).toBe('REAL');
    expect(afterReal.updatedAt).toBe(switchedReal.updatedAt);

    const switchedMock = await setActiveGameMode('MOCK', 5);
    expect(switchedMock.mode).toBe('MOCK');

    const afterMock = await getActiveGameModeStrict();
    expect(afterMock.mode).toBe('MOCK');
    expect(afterMock.updatedAt).toBe(switchedMock.updatedAt);
  });

  it('reflects external DB updates on subsequent strict reads even without setActiveGameMode', async () => {
    expect((await getActiveGameModeStrict()).mode).toBe('MOCK');

    // Simulate another Cloud Run instance updating PostgreSQL directly
    mockStoredRow = {
      key: 'ACTIVE_GAME_MODE',
      value: 'REAL',
      updatedAt: new Date('2026-12-12T10:00:00.000Z'),
    };

    const next = await getActiveGameModeStrict();
    expect(next.mode).toBe('REAL');
    expect(next.updatedAt).toBe('2026-12-12T10:00:00.000Z');
  });
});
