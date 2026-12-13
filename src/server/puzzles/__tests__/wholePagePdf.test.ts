import { describe, expect, it } from 'vitest';
import { extractText, getDocumentProxy } from 'unpdf';
import { generateAllQuestionsPdfBuffer, generateMockQuestionsPdfBuffer } from '../questionsPdf.ts';
import { buildRichTextAnswer } from '../questionVisualRenderer.ts';
import { getChallengesForSet } from '../questionSets.ts';

describe('Whole-Page Illustrated 500-Question & Mock PDF Generator', () => {
  it('generates exact 506-page Whole-Page Illustrated PDF for All 5 Sets (500 Questions) with Image + Text + Answers', async () => {
    const start = Date.now();
    const buf = await generateAllQuestionsPdfBuffer({ setNumber: 'ALL', includeAnswers: true });
    const elapsedMs = Date.now() - start;

    expect(buf.subarray(0, 4).toString('utf8')).toBe('%PDF');
    expect(buf.length).toBeGreaterThan(250_000);
    expect(elapsedMs).toBeLessThan(20_000);

    const pdf = await getDocumentProxy(new Uint8Array(buf));
    // 1 Cover + 5 Set Dividers + 500 Whole-Page Illustrated Questions = 506 exact pages (zero accidental overflow!)
    expect(pdf.numPages).toBe(506);

    const { text } = await extractText(pdf, { mergePages: false });
    // Cover page check
    expect(text[0]).toContain('ALL 5 SETS (500 QUESTIONS)');
    // Set 1 Q01 (page index 2: 0=cover, 1=Set1 divider, 2=S1-Q01)
    expect(text[2]).toContain('S1-Q01');
    expect(text[2]).toContain('STATION CONSOLE IMAGE');
    expect(text[2]).toContain('VISUAL ANSWER OVERLAY');
    expect(text[2]).toContain('OFFICIAL ANSWER KEY (TEXT + VISUAL OVERLAY ABOVE)');
    // Set 5 Q100 (last page: index 505)
    expect(text[505]).toContain('S5-Q100');
    expect(text[505]).toContain('OFFICIAL ANSWER KEY (TEXT + VISUAL OVERLAY ABOVE)');
  }, 30_000);

  it('generates exact 101-page Booklet PDF for a single 100-question set without leaking answers', async () => {
    const buf = await generateAllQuestionsPdfBuffer({ setNumber: 3, includeAnswers: false });
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    expect(pdf.numPages).toBe(101);

    const { text } = await extractText(pdf, { mergePages: false });
    expect(text[1]).toContain('S3-Q01');
    expect(text[1]).toContain('STATION CONSOLE IMAGE');
    expect(text[1]).not.toContain('OFFICIAL ANSWER KEY');
    expect(text[100]).toContain('S3-Q100');
  }, 20_000);

  it('generates exact 24-page Whole-Page Illustrated PDF for Mock 20Q (M01-M20) + 3 Gate Mini-Games', async () => {
    const buf = await generateMockQuestionsPdfBuffer({ includeAnswers: true });
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    // 1 Cover + 20 Whole-Page Illustrated Questions + 3 Whole-Page Illustrated Gate Mini-Games = 24 exact pages
    expect(pdf.numPages).toBe(24);

    const { text } = await extractText(pdf, { mergePages: false });
    expect(text[0]).toContain('3 GATE MINI-GAMES');
    expect(text[1]).toContain('MOCK-M01');
    expect(text[20]).toContain('MOCK-M20');
    expect(text[20]).toContain('OFFICIAL ANSWER KEY');
    expect(text[21]).toContain('MG-01');
    expect(text[21]).toContain('MOCK_GATE_1');
    expect(text[21]).toContain('OFFICIAL MINI-GAME SOLUTION');
    expect(text[22]).toContain('MG-02');
    expect(text[22]).toContain('MOCK_GATE_2');
    expect(text[23]).toContain('MG-03');
    expect(text[23]).toContain('MOCK_GATE_3');
  }, 15_000);

  it('produces concrete rich text answers for all 100 stations including mazes, pipes, and balance scales', () => {
    const set1 = getChallengesForSet(1);
    for (const q of set1) {
      const rich = buildRichTextAnswer(q);
      expect(rich.length, `${q.id} rich text answer should not be empty`).toBeGreaterThan(0);
      if (q.validationRule.type === 'BALANCE_SCALE') {
        expect(rich).toContain('Left Pan:');
        expect(rich).toContain('Right Pan:');
      }
      if (q.validationRule.type === 'MAZE_GRID') {
        expect(rich).toContain('Shortest Valid Path');
        expect(rich).toContain('->');
      }
      if (q.validationRule.type === 'ROTATING_PIPE_GRID') {
        expect(rich).toContain('Solved Flow Path');
      }
    }
  });
});
