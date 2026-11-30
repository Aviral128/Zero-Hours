import { describe, expect, it } from 'vitest';
import PDFDocument from 'pdfkit';
import {
  applyChallengeOverride,
  CHALLENGE_BY_ID,
  CUSTOM_CHALLENGE_IDS,
  DEFAULT_CHALLENGE_BY_ID,
  restoreDefaultChallengeInMemory,
} from '../../src/server/puzzles/catalog.ts';
import {
  autoGenerateQuestions,
  compileStagedQuestion,
  exportLiveCatalogAsCsv,
  getSampleQuestionsCsvTemplate,
  parseQuestionsFromCsv,
  parseQuestionsFromPdfBuffer,
  summarizeValidationRule,
  type AutoTopicKey,
} from '../../src/server/puzzles/questionImporter.ts';
import { validateChallengeSubmission, type ValidationRule } from '../../src/server/puzzles/validators.ts';

function buildRealPdfBuffer(lines: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(12);
    for (const line of lines) {
      doc.text(line);
    }
    doc.end();
  });
}

function buildValidSubmissionFromRule(rule: ValidationRule): Record<string, unknown> {
  switch (rule.type) {
    case 'EXACT_STRING':
      return { answer: rule.expected };
    case 'EXACT_NUMBER':
      return { answer: rule.expected };
    case 'NUMBER_LIST':
      return { values: rule.expected };
    case 'ORDERED_LIST':
      return { sequence: rule.expected };
    case 'UNORDERED_SET':
      return { selected: rule.expected };
    case 'ANY_OF_MAPS':
      return { switches: rule.expectedList[0] };
    case 'MAP_EXACT':
      return { connections: rule.expected };
    default:
      return { answer: '' };
  }
}

describe('Question Studio Importer & Automation Engine', () => {
  it('parses the sample CSV template and compiles every row into a valid challenge', () => {
    const csv = getSampleQuestionsCsvTemplate();
    const parsed = parseQuestionsFromCsv(csv, { startSlot: 'Q01', assignmentMode: 'FROM_FILE' });
    expect(parsed.drafts.length).toBeGreaterThanOrEqual(4);

    for (const draft of parsed.drafts) {
      expect(draft.ready).toBe(true);
      const compiled = compileStagedQuestion(draft);
      expect(compiled.ok).toBe(true);
      if (compiled.ok) {
        const rightPayload = buildValidSubmissionFromRule(compiled.def.validationRule);
        expect(validateChallengeSubmission(compiled.def.validationRule, rightPayload)).toBe(true);
        expect(
          validateChallengeSubmission(compiled.def.validationRule, { value: '__DEFINITELY_WRONG__' }),
        ).toBe(false);
      }
    }
  });

  it('supports sequential slot assignment and option_a..option_d columns in CSV', () => {
    const csv = [
      'title,category,difficulty,instructions,option_a,option_b,option_c,option_d,correct_answer',
      '"Relay Gate Test",DETECTIVE,MEDIUM,"Which gate outputs 1 only when both inputs are identical?",XOR,XNOR,NAND,OR,B',
      '"Power Calculation",PHYSICS,EASY,"Compute power in watts for 10V and 3.5A.",,,,,35',
    ].join('\n');

    const parsed = parseQuestionsFromCsv(csv, { startSlot: 'Q21', assignmentMode: 'SEQUENTIAL' });
    expect(parsed.drafts).toHaveLength(2);
    expect(parsed.drafts[0].slotId).toBe('Q21');
    expect(parsed.drafts[0].options).toEqual(['XOR', 'XNOR', 'NAND', 'OR']);
    expect(parsed.drafts[1].slotId).toBe('Q22');

    const c0 = compileStagedQuestion(parsed.drafts[0]);
    expect(c0.ok).toBe(true);
    if (c0.ok) {
      expect(validateChallengeSubmission(c0.def.validationRule, { answer: 'OPT_B' })).toBe(true);
      expect(validateChallengeSubmission(c0.def.validationRule, { answer: 'OPT_A' })).toBe(false);
    }

    const c1 = compileStagedQuestion(parsed.drafts[1]);
    expect(c1.ok).toBe(true);
    if (c1.ok) {
      expect(validateChallengeSubmission(c1.def.validationRule, { answer: 35 })).toBe(true);
      expect(validateChallengeSubmission(c1.def.validationRule, { answer: 99 })).toBe(false);
    }
  });

  it('extracts questions, MCQ choices, inline answers, and trailing Answer Keys from a real PDF buffer', async () => {
    const pdfBuf = await buildRealPdfBuffer([
      'CHRONOSPHERE SAMPLE QUESTION PAPER',
      '1. Which protocol provides encrypted transport over TCP?',
      'A) HTTP',
      'B) TLS',
      'C) ARP',
      'D) ICMP',
      'Answer: B',
      '',
      '2. A 15-volt rail drives 4 amperes through a load. What is the power in watts?',
      'A) 45 W',
      'B) 60 W',
      'C) 75 W',
      'D) 19 W',
      '',
      '3. What is the next number in the sequence: 4, 9, 19, 39, ?',
      '',
      'Answer Key:',
      '2. B',
      '3. 79',
    ]);

    const parsed = await parseQuestionsFromPdfBuffer(pdfBuf, {
      startSlot: 'Q41',
      assignmentMode: 'SEQUENTIAL',
    });

    expect(parsed.totalPages).toBeGreaterThanOrEqual(1);
    expect(parsed.drafts.length).toBe(3);
    expect(parsed.drafts[0].slotId).toBe('Q41');
    expect(parsed.drafts[0].options).toHaveLength(4);
    expect(parsed.drafts[0].correctAnswer.toUpperCase()).toBe('B');

    expect(parsed.drafts[1].slotId).toBe('Q42');
    expect(parsed.drafts[1].correctAnswer.toUpperCase()).toBe('B');

    expect(parsed.drafts[2].slotId).toBe('Q43');
    expect(parsed.drafts[2].correctAnswer).toBe('79');

    for (const draft of parsed.drafts) {
      const compiled = compileStagedQuestion(draft);
      expect(compiled.ok).toBe(true);
      if (compiled.ok) {
        const rightPayload = buildValidSubmissionFromRule(compiled.def.validationRule);
        expect(validateChallengeSubmission(compiled.def.validationRule, rightPayload)).toBe(true);
      }
    }
  });

  it('rejects non-PDF binary buffers cleanly', async () => {
    const fakeBuffer = Buffer.from('NOT_A_PDF_FILE_CONTENT', 'utf8');
    await expect(
      parseQuestionsFromPdfBuffer(fakeBuffer, { startSlot: 'Q01', assignmentMode: 'SEQUENTIAL' }),
    ).rejects.toThrow(/valid PDF/i);
  });

  it('auto-generates mathematically verified questions across all 7 engines and validates every one', () => {
    const allTopics: AutoTopicKey[] = [
      'MATHEMATICS',
      'PHYSICS',
      'PYTHON_DEBUG',
      'TECHNICAL_DIAGNOSIS',
      'DETECTIVE',
      'LOCK_AND_KEY',
      'LOGIC',
    ];

    const drafts = autoGenerateQuestions({
      startSlot: 'Q01',
      count: 14,
      difficulty: 'MIXED',
      topics: allTopics,
    });

    expect(drafts).toHaveLength(14);
    const seenCategories = new Set(drafts.map((d) => d.category));
    for (const topic of allTopics) {
      expect(seenCategories.has(topic)).toBe(true);
    }

    for (const draft of drafts) {
      expect(draft.ready).toBe(true);
      const compiled = compileStagedQuestion(draft);
      expect(compiled.ok).toBe(true);
      if (compiled.ok) {
        const rightPayload = buildValidSubmissionFromRule(compiled.def.validationRule);
        expect(validateChallengeSubmission(compiled.def.validationRule, rightPayload)).toBe(true);
        expect(summarizeValidationRule(compiled.def.validationRule).length).toBeGreaterThan(0);
      }
    }
  });

  it('applies live catalog overrides and restores defaults cleanly in memory', () => {
    const original = DEFAULT_CHALLENGE_BY_ID['Q05'];
    expect(original).toBeDefined();

    const [generated] = autoGenerateQuestions({
      startSlot: 'Q05',
      count: 1,
      difficulty: 'HARD',
      topics: ['MATHEMATICS'],
    });
    const compiled = compileStagedQuestion(generated);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    applyChallengeOverride(compiled.def);
    expect(CUSTOM_CHALLENGE_IDS.has('Q05')).toBe(true);
    expect(CHALLENGE_BY_ID['Q05'].title).toBe(compiled.def.title);

    const exportedCsv = exportLiveCatalogAsCsv();
    expect(exportedCsv).toContain('Q05');
    expect(exportedCsv).toContain(compiled.def.title);

    restoreDefaultChallengeInMemory('Q05');
    expect(CUSTOM_CHALLENGE_IDS.has('Q05')).toBe(false);
    expect(CHALLENGE_BY_ID['Q05'].title).toBe(original.title);
  });
});
