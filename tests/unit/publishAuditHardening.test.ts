import { describe, expect, it, vi, afterEach } from 'vitest';
import type { Response } from 'express';
import { isWeakSecret, validateProductionCryptoConfig } from '../../src/server/auth.ts';
import { buildCsv } from '../../src/server/competition.ts';
import { realtimeHub } from '../../src/server/realtime.ts';
import { parseCsvRows } from '../../src/server/puzzles/questionImporter.ts';
import { useGameStore } from '../../src/store/gameStore.ts';
import { shouldIgnoreNoise } from '../../src/lib/errorReporter.ts';
import { CUTSCENES } from '../../src/shared/cutscenes.ts';
import { isTransientDbError } from '../../src/db/index.ts';

function createMockSseResponse() {
  const frames: string[] = [];
  const listeners = new Map<string, Array<() => void>>();
  let ended = false;
  const res = {
    req: { socket: { setTimeout: vi.fn() } },
    setHeader: vi.fn(),
    flushHeaders: vi.fn(),
    write: vi.fn((chunk: string) => {
      frames.push(chunk);
      return true;
    }),
    end: vi.fn(() => {
      ended = true;
    }),
    on: vi.fn((event: string, cb: () => void) => {
      const list = listeners.get(event) || [];
      list.push(cb);
      listeners.set(event, list);
    }),
    get writableEnded() {
      return ended;
    },
    get destroyed() {
      return ended;
    },
  } as unknown as Response;
  return {
    res,
    frames,
    emitClose: () => {
      for (const cb of listeners.get('close') || []) cb();
    },
  };
}

describe('Publish-readiness audit hardening', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env.NODE_ENV = origEnv.NODE_ENV;
    process.env.ACCESS_CODE_KEY = origEnv.ACCESS_CODE_KEY;
    process.env.SQL_PASSWORD = origEnv.SQL_PASSWORD;
  });

  it('detects weak placeholder secrets and fails fast in production when encryption secret is missing', () => {
    expect(isWeakSecret('')).toBe(true);
    expect(isWeakSecret('change_me_in_production')).toBe(true);
    expect(isWeakSecret('  PASSWORD  ')).toBe(true);
    expect(isWeakSecret('c9f1a7b2e4d80193fa88c7712e4a56b9')).toBe(false);

    process.env.NODE_ENV = 'production';
    process.env.ACCESS_CODE_KEY = '';
    process.env.SQL_PASSWORD = 'change_me_in_production';
    expect(() => validateProductionCryptoConfig()).toThrow(/FATAL/);

    process.env.ACCESS_CODE_KEY = 'a-very-strong-random-production-key-32bytes';
    expect(() => validateProductionCryptoConfig()).not.toThrow();
  });

  it('neutralizes CSV formula injection including leading whitespace and newlines while preserving negative numbers', () => {
    const csv = buildCsv(
      ['Name', 'Formula1', 'Formula2', 'Formula3', 'NegNum'],
      [['Aarav', ' =HYPERLINK("http://evil")', '\t+cmd|a', '\n@SUM(A1)', -42.5]]
    );
    const rows = parseCsvRows(csv);
    expect(rows[1][0]).toBe('Aarav');
    expect(rows[1][1].startsWith("'")).toBe(true);
    expect(rows[1][2].startsWith("'")).toBe(true);
    expect(rows[1][3].startsWith("'")).toBe(true);
    expect(rows[1][4]).toBe('-42.5');
  });

  it('parses RFC-4180 quoted commas cleanly for student roster imports', () => {
    const csv = 'competition_id,full_name,class,section\nMVA-001,"Sharma, Aarav",10,A';
    const rows = parseCsvRows(csv);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual(['MVA-001', 'Sharma, Aarav', '10', 'A']);
  });

  it('caps simultaneous SSE streams per student at 3 and evicts the oldest stream cleanly', () => {
    const s1 = createMockSseResponse();
    const s2 = createMockSseResponse();
    const s3 = createMockSseResponse();
    const s4 = createMockSseResponse();

    const id1 = realtimeHub.register(s1.res, 'BATCH', 999, 77777);
    const id2 = realtimeHub.register(s2.res, 'BATCH', 999, 77777);
    const id3 = realtimeHub.register(s3.res, 'BATCH', 999, 77777);
    expect(s1.res.end).not.toHaveBeenCalled();

    const id4 = realtimeHub.register(s4.res, 'BATCH', 999, 77777);
    expect(s1.res.end).toHaveBeenCalledTimes(1);

    realtimeHub.remove(id1);
    realtimeHub.remove(id2);
    realtimeHub.remove(id3);
    realtimeHub.remove(id4);
  });

  it('persists user Settings/Accessibility changes for graphicsPreset and highContrast', () => {
    const initial = useGameStore.getState().settings;
    expect(initial.graphicsPreset).toBe('HIGH');
    expect(initial.highContrast).toBe(true);

    useGameStore.getState().updateSettings({ graphicsPreset: 'LOW', highContrast: false });
    expect(useGameStore.getState().settings.graphicsPreset).toBe('LOW');
    expect(useGameStore.getState().settings.highContrast).toBe(false);

    // Restore defaults so other tests observe clean store state
    useGameStore.getState().updateSettings({ graphicsPreset: 'HIGH', highContrast: true });
  });

  it('filters benign Vite dev WebSocket noise while preserving genuine client errors', () => {
    expect(shouldIgnoreNoise('Error: WebSocket closed without opened.')).toBe(true);
    expect(shouldIgnoreNoise('Failed to connect to websocket')).toBe(true);
    expect(shouldIgnoreNoise('ResizeObserver loop completed with undelivered notifications.')).toBe(true);
    expect(shouldIgnoreNoise('TypeError: Cannot read properties of undefined')).toBe(false);
  });

  it('uses positive integer durationSec for every cutscene so PostgreSQL checkpoint inserts never fail', () => {
    for (const [id, cs] of Object.entries(CUTSCENES)) {
      expect(Number.isInteger(cs.durationSec), `${id} durationSec must be an integer`).toBe(true);
      expect(cs.durationSec, `${id} durationSec must be > 0`).toBeGreaterThan(0);
    }
  });

  it('classifies Postgres deadlocks, saturation, and socket drops as transient retryable DB errors', () => {
    expect(isTransientDbError({ code: '40P01', message: 'deadlock detected' })).toBe(true);
    expect(isTransientDbError({ code: '53300', message: 'sorry, too many clients already' })).toBe(true);
    expect(isTransientDbError({ code: '08006', message: 'connection failure' })).toBe(true);
    expect(isTransientDbError({ cause: { code: 'ECONNRESET', message: 'socket hang up' } })).toBe(true);
    expect(isTransientDbError({ code: '22P02', message: 'invalid input syntax for type integer' })).toBe(false);
  });
});
