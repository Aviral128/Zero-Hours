const CUSTOM_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{2,30}[A-Z0-9]$/;
const BATCH_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,30}[A-Z0-9]$/;

export function sanitizeCustomAccessCode(
  raw: unknown
): { ok: true; code: string } | { ok: false; error: string } {
  const normalized = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (normalized.length < 4 || normalized.length > 32) {
    return { ok: false, error: 'Access code must be between 4 and 32 characters.' };
  }
  if (!CUSTOM_CODE_REGEX.test(normalized)) {
    return {
      ok: false,
      error: 'Access code may only contain letters, numbers, and hyphens (cannot start or end with a hyphen).',
    };
  }
  return { ok: true, code: normalized };
}

export function sanitizeBatchCode(
  raw: unknown
): { ok: true; batchCode: string } | { ok: false; error: string } {
  const normalized = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (normalized.length < 2 || normalized.length > 32) {
    return { ok: false, error: 'Batch code must be between 2 and 32 characters.' };
  }
  if (!BATCH_CODE_REGEX.test(normalized)) {
    return {
      ok: false,
      error: 'Batch code may only contain letters, numbers, hyphens, and underscores.',
    };
  }
  return { ok: true, batchCode: normalized };
}

export function generatePatternAccessCodes(
  count: number,
  rawPrefix: unknown,
  rawStartNumber: unknown,
  rawPadLength?: unknown
): { ok: true; prefix: string; startNumber: number; codes: string[] } | { ok: false; error: string } {
  if (!Number.isInteger(count) || count < 1 || count > 500) {
    return { ok: false, error: 'Bulk count must be between 1 and 500.' };
  }
  const prefix = String(rawPrefix ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (prefix.length < 2 || prefix.length > 16) {
    return { ok: false, error: 'Code prefix must be 2–16 alphanumeric characters (e.g. MVA25).' };
  }
  const startNum = Number(rawStartNumber);
  if (!Number.isInteger(startNum) || startNum < 0 || startNum > 999_999) {
    return { ok: false, error: 'Start number must be an integer between 0 and 999999.' };
  }
  const padLength = Math.max(
    1,
    Math.min(6, Number.isInteger(Number(rawPadLength)) ? Number(rawPadLength) : 3)
  );

  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const seq = String(startNum + i).padStart(padLength, '0');
    const candidate = `${prefix}-${seq}`;
    const check = sanitizeCustomAccessCode(candidate);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    codes.push(check.code);
  }
  return { ok: true, prefix, startNumber: startNum, codes };
}

export function parseValidIdArray(raw: unknown, maxCount = 500): number[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<number>();
  for (const item of raw) {
    const n = Number(item);
    if (Number.isInteger(n) && n > 0) {
      unique.add(n);
      if (unique.size >= maxCount) break;
    }
  }
  return Array.from(unique);
}
