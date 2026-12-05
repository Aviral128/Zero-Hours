import { eq } from 'drizzle-orm';
import { db, isTransientDbError, withDbRetry } from '../db/index.ts';
import { mockBatches, mockStudents, systemSettings } from '../db/schema.ts';
import {
  MOCK_DEFAULT_DURATION_MINUTES,
  MOCK_TOTAL_CHALLENGES,
  TOTAL_CHALLENGES,
  type GameMode,
  type SystemModeSnapshot,
} from '../shared/types.ts';
import { encryptAccessCode, generateReadableAccessCode, hashAccessCode } from './auth.ts';

const MODE_KEY = 'ACTIVE_GAME_MODE';

let cachedMode: { mode: GameMode; updatedAt: string | null; loadedAt: number } | null = null;
let inFlightModeRead: Promise<SystemModeSnapshot> | null = null;
const CACHE_TTL_MS = 5000;

function buildModeSnapshot(mode: GameMode, updatedAt: string | null): SystemModeSnapshot {
  return {
    mode,
    updatedAt,
    realChallengeCount: TOTAL_CHALLENGES,
    mockChallengeCount: MOCK_TOTAL_CHALLENGES,
  };
}

export async function getActiveGameMode(forceRefresh = false): Promise<SystemModeSnapshot> {
  const now = Date.now();
  if (!forceRefresh && cachedMode && now - cachedMode.loadedAt < CACHE_TTL_MS) {
    return buildModeSnapshot(cachedMode.mode, cachedMode.updatedAt);
  }

  if (!forceRefresh && inFlightModeRead) {
    return inFlightModeRead;
  }

  const readPromise = (async (): Promise<SystemModeSnapshot> => {
    try {
      const rows = await withDbRetry(
        () =>
          db
            .select()
            .from(systemSettings)
            .where(eq(systemSettings.key, MODE_KEY))
            .limit(1),
        { maxAttempts: 5, initialDelayMs: 350, maxDelayMs: 2500 },
      );

      const loadedAt = Date.now();
      if (!rows.length) {
        await withDbRetry(
          () =>
            db
              .insert(systemSettings)
              .values({ key: MODE_KEY, value: 'REAL' })
              .onConflictDoNothing(),
          { maxAttempts: 3, initialDelayMs: 300, maxDelayMs: 1500 },
        );
        cachedMode = { mode: 'REAL', updatedAt: null, loadedAt };
      } else {
        const val: GameMode = rows[0].value === 'MOCK' ? 'MOCK' : 'REAL';
        cachedMode = {
          mode: val,
          updatedAt: rows[0].updatedAt ? rows[0].updatedAt.toISOString() : null,
          loadedAt,
        };
      }
    } catch (err) {
      if (!isTransientDbError(err)) {
        console.error('Failed to read system mode:', err);
      }
      if (!cachedMode) {
        return buildModeSnapshot('REAL', null);
      }
    }

    return buildModeSnapshot(cachedMode.mode, cachedMode.updatedAt);
  })();

  if (!forceRefresh) {
    inFlightModeRead = readPromise.finally(() => {
      if (inFlightModeRead === readPromise) {
        inFlightModeRead = null;
      }
    });
    return inFlightModeRead;
  }

  return readPromise;
}

export async function setActiveGameMode(mode: GameMode, adminId: number): Promise<SystemModeSnapshot> {
  const normalized: GameMode = mode === 'MOCK' ? 'MOCK' : 'REAL';
  const now = new Date();
  await withDbRetry(
    () =>
      db
        .insert(systemSettings)
        .values({
          key: MODE_KEY,
          value: normalized,
          updatedByAdminId: adminId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: {
            value: normalized,
            updatedByAdminId: adminId,
            updatedAt: now,
          },
        }),
    { maxAttempts: 4, initialDelayMs: 300, maxDelayMs: 2000 },
  );

  cachedMode = {
    mode: normalized,
    updatedAt: now.toISOString(),
    loadedAt: Date.now(),
  };

  return buildModeSnapshot(normalized, now.toISOString());
}

let mockSeedPromise: Promise<void> | null = null;

/**
 * Ensures at least one ready-to-use Mock Practice Batch and 5 starter Mock Operator logins
 * exist when the mock tables are brand new. Never touches Real competition tables.
 */
export async function ensureMockSeeded(): Promise<void> {
  if (!mockSeedPromise) {
    mockSeedPromise = (async () => {
      try {
        await withDbRetry(
          async () => {
            const existingBatches = await db.select({ id: mockBatches.id }).from(mockBatches).limit(1);
            if (existingBatches.length > 0) return;

            const now = new Date();
            const [batch] = await db
              .insert(mockBatches)
              .values({
                batchCode: 'MOCK-01',
                name: `Mock Practice Arena — Session 01 (${MOCK_TOTAL_CHALLENGES} Stations)`,
                status: 'RUNNING',
                durationMinutes: MOCK_DEFAULT_DURATION_MINUTES,
                loginOpenedAt: now,
                startedAt: now,
                deadlineAt: null,
              })
              .onConflictDoNothing()
              .returning();

            if (!batch) return;

            const starterAccounts = [
              { mockId: 'MOCK-101', fullName: 'Mock Operator 01', className: '9', section: 'MOCK' },
              { mockId: 'MOCK-102', fullName: 'Mock Operator 02', className: '10', section: 'MOCK' },
              { mockId: 'MOCK-103', fullName: 'Mock Operator 03', className: '10', section: 'MOCK' },
              { mockId: 'MOCK-104', fullName: 'Mock Operator 04', className: '11', section: 'MOCK' },
              { mockId: 'MOCK-105', fullName: 'Mock Operator 05', className: '11', section: 'MOCK' },
            ];

            await db
              .insert(mockStudents)
              .values(
                starterAccounts.map((acc) => {
                  const rawCode = generateReadableAccessCode();
                  return {
                    mockId: acc.mockId,
                    fullName: acc.fullName,
                    className: acc.className,
                    section: acc.section,
                    batchId: batch.id,
                    accessCodeHash: hashAccessCode(rawCode),
                    accessCodeEnc: encryptAccessCode(rawCode),
                    isActive: true,
                  };
                }),
              )
              .onConflictDoNothing();
          },
          { maxAttempts: 5, initialDelayMs: 400, maxDelayMs: 2500 },
        );
      } catch (err) {
        mockSeedPromise = null;
        throw err;
      }
    })();
  }
  return mockSeedPromise;
}
