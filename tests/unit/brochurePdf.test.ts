import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { generateOfficialBrochurePdfBuffer } from '../../src/server/puzzles/brochurePdf.ts';

describe('Official 10-Page Event Brochure PDF', () => {
  it('generates a valid 10-page PDF buffer with zero website names or URLs in source', async () => {
    const buf = await generateOfficialBrochurePdfBuffer();
    expect(buf.byteLength).toBeGreaterThan(50_000);
    expect(buf.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    // Verify exact 10 pages in PDF page tree
    const raw = buf.toString('latin1');
    const pageMatches = raw.match(/\/Type\s*\/Page\b(?!s)/g) ?? [];
    expect(pageMatches.length).toBe(10);

    // Ensure the brochure generator source contains zero website names, domains, or URLs
    const srcPath = path.resolve(process.cwd(), 'src', 'server', 'puzzles', 'brochurePdf.ts');
    const srcText = fs.readFileSync(srcPath, 'utf8');
    expect(srcText).not.toMatch(/https?:\/\//i);
    expect(srcText).not.toMatch(/\bwww\./i);
    expect(srcText).not.toMatch(/\b\S+\.(com|in|org|net|app|io)\b/i);
    expect(srcText).not.toMatch(/pdffiller/i);
  });
});
