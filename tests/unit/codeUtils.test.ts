import { describe, expect, it } from 'vitest';
import {
  generatePatternAccessCodes,
  parseValidIdArray,
  sanitizeBatchCode,
  sanitizeCustomAccessCode,
} from '../../src/server/codeUtils.ts';

describe('Super Admin access code & batch code utilities', () => {
  it('validates and normalizes custom access codes', () => {
    expect(sanitizeCustomAccessCode('  mva25-101  ')).toEqual({ ok: true, code: 'MVA25-101' });
    expect(sanitizeCustomAccessCode('AB12')).toEqual({ ok: true, code: 'AB12' });

    expect(sanitizeCustomAccessCode('A12').ok).toBe(false);
    expect(sanitizeCustomAccessCode('-MVA-101').ok).toBe(false);
    expect(sanitizeCustomAccessCode('MVA 101').ok).toBe(false);
    expect(sanitizeCustomAccessCode('MVA$101').ok).toBe(false);
  });

  it('validates and normalizes batch codes', () => {
    expect(sanitizeBatchCode('batch_boys-01')).toEqual({ ok: true, batchCode: 'BATCH_BOYS-01' });
    expect(sanitizeBatchCode('A').ok).toBe(false);
    expect(sanitizeBatchCode('BATCH 01').ok).toBe(false);
  });

  it('generates sequential pattern access codes cleanly', () => {
    const res = generatePatternAccessCodes(4, 'mva25', 99, 3);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.codes).toEqual(['MVA25-099', 'MVA25-100', 'MVA25-101', 'MVA25-102']);
    }

    expect(generatePatternAccessCodes(0, 'MVA', 100).ok).toBe(false);
    expect(generatePatternAccessCodes(5, 'X', 100).ok).toBe(false);
  });

  it('deduplicates and sanitizes positive integer ID arrays', () => {
    expect(parseValidIdArray([1, '2', 2, -5, 0, 'abc', 3.5, 4])).toEqual([1, 2, 4]);
    expect(parseValidIdArray('not-an-array')).toEqual([]);
  });
});
