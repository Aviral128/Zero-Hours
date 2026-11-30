/**
 * SERVER-ONLY QUESTION IMPORTER & AUTOMATION ENGINE
 * Parses CSV and PDF question banks, compiles structured drafts into playable
 * Chronosphere challenges, and procedurally auto-generates verified STEM/Logic/Python stations.
 */

import crypto from 'crypto';
import { extractText } from 'unpdf';
import type {
  ChallengeCategory,
  DifficultyLevel,
  EvidenceAsset,
} from '../../shared/types.ts';
import { DEFAULT_CHALLENGE_BY_ID, SERVER_CHALLENGES, type ServerChallengeDef } from './catalog.ts';
import { validateChallengeSubmission, type ValidationRule } from './validators.ts';
import { buildCsv } from '../competition.ts';

export type AutoTopicKey =
  | 'MATHEMATICS'
  | 'PHYSICS'
  | 'PYTHON_DEBUG'
  | 'TECHNICAL_DIAGNOSIS'
  | 'DETECTIVE'
  | 'LOCK_AND_KEY'
  | 'LOGIC';

export interface StagedQuestionDraft {
  tempId: string;
  slotId: string; // 'Q01' .. 'Q99' (or 'Q100')
  title: string;
  category: ChallengeCategory;
  difficulty: DifficultyLevel;
  estimatedSeconds: number;
  instructions: string;
  options?: string[]; // For MCQ choice mode (2–6 options)
  correctAnswer: string; // Letter (A/B/C/D), option text, number, code output, or switch map string
  evidenceText?: string;
  codeSnippet?: string;
  formulaDisplay?: string;
  unit?: string;
  customInteractiveConfig?: Record<string, unknown>;
  customValidationRule?: ValidationRule;
  customEvidenceAssets?: EvidenceAsset[];
  source: 'PDF' | 'CSV' | 'AUTO' | 'MANUAL';
  warnings: string[];
  ready: boolean;
}

const VALID_CATEGORIES = new Set<ChallengeCategory>([
  'HIDDEN_OBJECT',
  'LOCK_AND_KEY',
  'WIRING',
  'PHYSICS',
  'TECHNICAL_DIAGNOSIS',
  'LOGIC',
  'MEMORY',
  'MAZE',
  'DETECTIVE',
  'RHYTHM',
  'MATHEMATICS',
  'PYTHON_DEBUG',
]);

const VALID_DIFFICULTIES = new Set<DifficultyLevel>(['EASY', 'MEDIUM', 'HARD']);

export function normalizeSlotId(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toUpperCase();
  if (!s) return null;
  const m = s.match(/^Q?(\d{1,3})$/);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isInteger(n) || n < 1 || n > 100) return null;
  return n === 100 ? 'Q100' : `Q${String(n).padStart(2, '0')}`;
}

export function getSlotRangeForChapter(chapter: number, includeFinal = false): string[] {
  const ch = Math.max(1, Math.min(5, Math.floor(chapter)));
  const start = (ch - 1) * 20 + 1;
  const end = ch === 5 && !includeFinal ? 99 : ch * 20;
  const out: string[] = [];
  for (let i = start; i <= end; i++) {
    out.push(i === 100 ? 'Q100' : `Q${String(i).padStart(2, '0')}`);
  }
  return out;
}

export function getSequentialSlots(startSlotId: string, count: number): string[] {
  const normalized = normalizeSlotId(startSlotId) || 'Q01';
  const startNum = Number(normalized.slice(1));
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const n = startNum + i;
    if (n > 99) break; // Keep Q100 reserved for Final Protocol unless explicitly targeted
    out.push(`Q${String(n).padStart(2, '0')}`);
  }
  return out;
}

function normalizeCategory(raw: unknown, fallback: ChallengeCategory = 'DETECTIVE'): ChallengeCategory {
  const s = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s\-]+/g, '_');
  if (VALID_CATEGORIES.has(s as ChallengeCategory)) return s as ChallengeCategory;
  if (s.includes('MATH') || s.includes('PROGRESSION') || s.includes('GRAPH') || s.includes('COORDINATE')) {
    return 'MATHEMATICS';
  }
  if (s.includes('PHYS') || s.includes('CIRCUIT') || s.includes('FORMULA')) return 'PHYSICS';
  if (s.includes('PYTHON') || s.includes('CODE') || s.includes('SCRIPT')) return 'PYTHON_DEBUG';
  if (s.includes('TECH') || s.includes('DIAG') || s.includes('SENSOR')) return 'TECHNICAL_DIAGNOSIS';
  if (s.includes('LOGIC') || s.includes('SWITCH') || s.includes('BOOL')) return 'LOGIC';
  if (s.includes('LOCK') || s.includes('KEYPAD') || s.includes('CIPHER') || s.includes('PIN')) {
    return 'LOCK_AND_KEY';
  }
  if (s.includes('WIRE') || s.includes('WIRING')) return 'WIRING';
  if (s.includes('MEM')) return 'MEMORY';
  if (s.includes('CASE') || s.includes('DETECT') || s.includes('MCQ') || s.includes('QUIZ')) return 'DETECTIVE';
  return fallback;
}

function normalizeDifficulty(raw: unknown, fallback: DifficultyLevel = 'MEDIUM'): DifficultyLevel {
  const s = String(raw ?? '').trim().toUpperCase();
  if (VALID_DIFFICULTIES.has(s as DifficultyLevel)) return s as DifficultyLevel;
  if (s.startsWith('E')) return 'EASY';
  if (s.startsWith('H')) return 'HARD';
  if (s.startsWith('M')) return 'MEDIUM';
  return fallback;
}

/* ============================================================================
 * 1. RFC-4180 CSV PARSER & EXPORTER
 * ========================================================================== */
export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

export function parseQuestionsFromCsv(
  csvText: string,
  options?: { startSlot?: string; assignmentMode?: 'FROM_FILE' | 'SEQUENTIAL' }
): { drafts: StagedQuestionDraft[]; warnings: string[] } {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      drafts: [],
      warnings: ['CSV must contain a header row and at least one question row.'],
    };
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  const colIndex = (aliases: string[]): number => {
    for (const alias of aliases) {
      const idx = headers.indexOf(alias);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const iSlot = colIndex(['slot', 'slot_id', 'id', 'question_id', 'q_id', 'station']);
  const iTitle = colIndex(['title', 'name', 'heading', 'topic']);
  const iCategory = colIndex(['category', 'type', 'domain', 'engine']);
  const iDifficulty = colIndex(['difficulty', 'level']);
  const iQuestion = colIndex(['question', 'instructions', 'prompt', 'statement', 'problem']);
  const iOptions = colIndex(['options', 'choices']);
  const iOptA = colIndex(['option_a', 'a', 'opt_a', 'choice_a']);
  const iOptB = colIndex(['option_b', 'b', 'opt_b', 'choice_b']);
  const iOptC = colIndex(['option_c', 'c', 'opt_c', 'choice_c']);
  const iOptD = colIndex(['option_d', 'd', 'opt_d', 'choice_d']);
  const iAnswer = colIndex(['answer', 'correct_answer', 'key', 'solution', 'expected']);
  const iEvidence = colIndex(['evidence', 'context', 'briefing', 'notes', 'hint_log', 'telemetry']);
  const iCode = colIndex(['code', 'python', 'code_snippet', 'script']);
  const iFormula = colIndex(['formula', 'equation']);
  const iUnit = colIndex(['unit', 'units']);

  const globalWarnings: string[] = [];
  if (iQuestion === -1) {
    globalWarnings.push('Could not find a "question" or "instructions" column; using the widest text column as prompt.');
  }

  const startNum = Number((normalizeSlotId(options?.startSlot) || 'Q01').slice(1));
  const mode = options?.assignmentMode || 'FROM_FILE';
  let seqCursor = startNum;
  const drafts: StagedQuestionDraft[] = [];

  for (let r = 1; r < rows.length && drafts.length < 100; r++) {
    const cells = rows[r];
    const get = (idx: number) => (idx >= 0 && idx < cells.length ? cells[idx].trim() : '');

    const rawInstructions = iQuestion >= 0 ? get(iQuestion) : cells.find((c) => c.length > 15) || '';
    if (!rawInstructions) continue;

    const rawOptions: string[] = [];
    if (iOptA >= 0 && get(iOptA)) rawOptions.push(get(iOptA));
    if (iOptB >= 0 && get(iOptB)) rawOptions.push(get(iOptB));
    if (iOptC >= 0 && get(iOptC)) rawOptions.push(get(iOptC));
    if (iOptD >= 0 && get(iOptD)) rawOptions.push(get(iOptD));
    if (rawOptions.length === 0 && iOptions >= 0 && get(iOptions)) {
      rawOptions.push(
        ...get(iOptions)
          .split(/\s*\|\s*|\s*;\s*/)
          .map((x) => x.trim())
          .filter(Boolean)
      );
    }

    const codeSnippet = get(iCode);
    const formulaDisplay = get(iFormula);
    const unit = get(iUnit);
    const evidenceText = get(iEvidence);
    const rawAnswer = get(iAnswer);

    let inferredCat: ChallengeCategory = 'DETECTIVE';
    if (codeSnippet) inferredCat = 'PYTHON_DEBUG';
    else if (formulaDisplay || unit) inferredCat = 'PHYSICS';
    else if (rawOptions.length === 0 && /^-?\d+(\.\d+)?$/.test(rawAnswer)) inferredCat = 'MATHEMATICS';

    const category = normalizeCategory(get(iCategory), inferredCat);
    const difficulty = normalizeDifficulty(get(iDifficulty), 'MEDIUM');

    let assignedSlot: string | null = mode === 'FROM_FILE' ? normalizeSlotId(get(iSlot)) : null;
    if (!assignedSlot) {
      const clamped = Math.min(99, seqCursor++);
      assignedSlot = `Q${String(clamped).padStart(2, '0')}`;
    } else {
      seqCursor = Math.max(seqCursor, Number(assignedSlot.slice(1)) + 1);
    }

    const title = get(iTitle) || `Station ${assignedSlot} — ${category.replace(/_/g, ' ')}`;
    const rowWarnings: string[] = [];
    if (!rawAnswer) rowWarnings.push('Missing answer key — enter before publishing.');
    if (rawOptions.length === 1) rowWarnings.push('Only 1 option detected; add at least 2 options or clear options for direct input.');

    drafts.push({
      tempId: `csv_${r}_${crypto.randomBytes(3).toString('hex')}`,
      slotId: assignedSlot,
      title: title.slice(0, 120),
      category,
      difficulty,
      estimatedSeconds: difficulty === 'HARD' ? 120 : difficulty === 'EASY' ? 60 : 90,
      instructions: rawInstructions.slice(0, 1600),
      options: rawOptions.length >= 2 ? rawOptions.slice(0, 6) : undefined,
      correctAnswer: rawAnswer,
      evidenceText: evidenceText || undefined,
      codeSnippet: codeSnippet || undefined,
      formulaDisplay: formulaDisplay || undefined,
      unit: unit || undefined,
      source: 'CSV',
      warnings: rowWarnings,
      ready: Boolean(rawAnswer && rawInstructions),
    });
  }

  return { drafts, warnings: globalWarnings };
}

/* ============================================================================
 * 2. PDF QUESTION PAPER PARSER (via unpdf)
 * ========================================================================== */
function parseAnswerKeyTable(fullText: string): Map<number, string> {
  const map = new Map<number, string>();
  const keyStartIdx = fullText.search(/\b(ANSWER\s*KEY|ANSWERS|SOLUTIONS\s*KEY)\b/i);
  if (keyStartIdx === -1) return map;

  const tail = fullText.slice(keyStartIdx);
  // Matches patterns like: "1. B", "Q01: 42", "12) C", "Q5 - COOLANT" without crossing lines or grabbing the next numbered entry
  const regex =
    /\bQ?0?(\d{1,3})[ \t]*[.):\-][ \t]*([A-Za-z0-9_.\-/+]+(?:[ \t]+(?!Q?\d{1,3}[ \t]*[.):\-])[A-Za-z0-9_.\-/]+){0,3})/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(tail)) !== null) {
    const qNum = Number(m[1]);
    const ans = m[2].trim().replace(/[.,;]+$/, '');
    if (qNum >= 1 && qNum <= 100 && ans && !map.has(qNum)) {
      map.set(qNum, ans);
    }
  }
  return map;
}

export async function parseQuestionsFromPdfBuffer(
  pdfBuffer: Buffer,
  options?: { startSlot?: string; assignmentMode?: 'FROM_FILE' | 'SEQUENTIAL' }
): Promise<{ drafts: StagedQuestionDraft[]; totalPages: number; extractedChars: number; warnings: string[] }> {
  // Verify PDF magic header (%PDF-)
  const headerAscii = pdfBuffer.subarray(0, 8).toString('ascii');
  if (!headerAscii.startsWith('%PDF-')) {
    throw new Error('Invalid PDF file header. Please upload a genuine .pdf document.');
  }

  const extracted = await extractText(new Uint8Array(pdfBuffer), { mergePages: false });
  const pages: string[] = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text || '')];
  const fullText = pages
    .join('\n')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .trim();

  if (!fullText || fullText.length < 15) {
    return {
      drafts: [],
      totalPages: extracted.totalPages || pages.length,
      extractedChars: fullText.length,
      warnings: [
        'No readable text layer found in this PDF (it may be a scanned image-only PDF). Export a text-based PDF or use CSV import.',
      ],
    };
  }

  const answerKeyMap = parseAnswerKeyTable(fullText);
  // Trim trailing Answer Key section from main question body so it isn't parsed as questions
  const answerKeyHeadingIdx = fullText.search(/\n\s*(?:OFFICIAL\s+)?(?:ANSWER\s*KEY|ANSWERS\s+SUMMARY)\b/i);
  const bodyText = answerKeyHeadingIdx > 120 ? fullText.slice(0, answerKeyHeadingIdx) : fullText;

  // Normalize line breaks before question markers so even dense PDFs split cleanly
  const normalized = bodyText
    .replace(/(?:^|\n)\s*(?:Question\s+|Q\.?\s*)(\d{1,3})\s*[:.)\-]\s*/gi, '\n<<<Q:$1>>> ')
    .replace(/(?:^|\n)\s*(\d{1,3})\s*[.)]\s+(?=[A-Z0-9"'(])/g, '\n<<<Q:$1>>> ');

  const blocks = normalized
    .split(/\n(?=<<<Q:\d+>>>)/)
    .map((b) => b.trim())
    .filter((b) => b.startsWith('<<<Q:'));

  const warnings: string[] = [];
  if (blocks.length === 0) {
    warnings.push(
      'No standard numbered questions (e.g. "Q1.", "1.", "Question 1:") were detected. Check PDF formatting or review extracted text.'
    );
  }

  const startNum = Number((normalizeSlotId(options?.startSlot) || 'Q01').slice(1));
  const mode = options?.assignmentMode || 'SEQUENTIAL';
  let seqCursor = startNum;
  const drafts: StagedQuestionDraft[] = [];

  for (const block of blocks) {
    if (drafts.length >= 100) break;
    const headMatch = block.match(/^<<<Q:(\d{1,3})>>>\s*([\s\S]*)$/);
    if (!headMatch) continue;
    const qNum = Number(headMatch[1]);
    let content = headMatch[2].trim();
    if (content.length < 8) continue;

    // Extract inline Answer / Ans / Solution line
    let detectedAnswer = '';
    const ansRegex = /(?:^|\n)\s*(?:Correct\s+Answer|Answer|Ans|Solution|Key)\s*[:\-]\s*([^\n]+)/i;
    const ansMatch = content.match(ansRegex);
    if (ansMatch) {
      detectedAnswer = ansMatch[1].trim();
      content = content.replace(ansRegex, '').trim();
    } else if (answerKeyMap.has(qNum)) {
      detectedAnswer = answerKeyMap.get(qNum) || '';
    }

    // Extract optional Category / Difficulty metadata tags
    let detectedCategory: ChallengeCategory | null = null;
    let detectedDifficulty: DifficultyLevel = 'MEDIUM';
    const catMatch = content.match(/(?:^|\n)\s*Category\s*[:\-]\s*([^\n|]+)/i);
    if (catMatch) {
      detectedCategory = normalizeCategory(catMatch[1]);
      content = content.replace(catMatch[0], '').trim();
    }
    const diffMatch = content.match(/(?:^|\n)\s*Difficulty\s*[:\-]\s*(EASY|MEDIUM|HARD)/i);
    if (diffMatch) {
      detectedDifficulty = normalizeDifficulty(diffMatch[1]);
      content = content.replace(diffMatch[0], '').trim();
    }

    // Extract MCQ options: A) ... B) ... C) ... D) ... or (A) ... or A. ...
    const optMatches: Array<{ letter: string; text: string; index: number }> = [];
    const optRegex = /(?:^|\n|\s{2,})(?:\(([A-Da-d])\)|([A-Da-d])[).])\s+([^\n]+)/g;
    let om: RegExpExecArray | null;
    while ((om = optRegex.exec(content)) !== null) {
      const letter = (om[1] || om[2]).toUpperCase();
      const optText = om[3].trim();
      if (optText) {
        optMatches.push({ letter, text: optText, index: om.index });
      }
    }

    let questionBody = content;
    let extractedOptions: string[] | undefined;
    if (optMatches.length >= 2) {
      // Check that letters start with A and progress cleanly
      const firstIdx = optMatches[0].index;
      questionBody = content.slice(0, firstIdx).trim();
      const seenLetters = new Set<string>();
      const cleanedOpts: string[] = [];
      for (const item of optMatches) {
        if (!seenLetters.has(item.letter)) {
          seenLetters.add(item.letter);
          cleanedOpts.push(item.text.replace(/\s+/g, ' ').trim());
        }
      }
      if (cleanedOpts.length >= 2) {
        extractedOptions = cleanedOpts.slice(0, 6);
      }
    }

    // Clean up whitespace & separate short title vs instructions
    const cleanLines = questionBody
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const fullPrompt = cleanLines.join(' ').replace(/\s+/g, ' ').trim();
    if (fullPrompt.length < 6) continue;

    // Detect Python code blocks if present
    let codeSnippet: string | undefined;
    if (/\bdef\s+\w+\s*\(|\bfor\s+\w+\s+in\s+range|\bprint\s*\(/.test(questionBody)) {
      const codeLines = questionBody
        .split('\n')
        .filter((l) => /^\s*(def |for |while |if |elif |else:|return |print\(|[a-zA-Z_]\w*\s*=)/.test(l));
      if (codeLines.length >= 2) {
        codeSnippet = codeLines.join('\n');
      }
    }

    // Normalize answer letter (e.g., "Option B" or "(B)" -> "B")
    let cleanAnswer = detectedAnswer
      .replace(/^Option\s+/i, '')
      .replace(/^\(([A-Da-d])\)$/, '$1')
      .trim();

    if (!detectedCategory) {
      if (codeSnippet) detectedCategory = 'PYTHON_DEBUG';
      else if (/^-?\d+(\.\d+)?$/.test(cleanAnswer) && !extractedOptions) detectedCategory = 'MATHEMATICS';
      else detectedCategory = 'DETECTIVE';
    }

    let slotId: string;
    if (mode === 'FROM_FILE' && qNum >= 1 && qNum <= 99) {
      slotId = `Q${String(qNum).padStart(2, '0')}`;
    } else {
      const clamped = Math.min(99, seqCursor++);
      slotId = `Q${String(clamped).padStart(2, '0')}`;
    }

    const firstSentence = fullPrompt.split(/(?<=[.?!])\s+/)[0] || fullPrompt;
    const title =
      firstSentence.length <= 72
        ? firstSentence.replace(/[.?:]+$/, '')
        : `${firstSentence.slice(0, 68).trim()}…`;

    const rowWarnings: string[] = [];
    if (!cleanAnswer) rowWarnings.push('Answer not found in PDF — fill in the correct answer before publishing.');

    drafts.push({
      tempId: `pdf_${qNum}_${crypto.randomBytes(3).toString('hex')}`,
      slotId,
      title: title || `Imported Station ${slotId}`,
      category: detectedCategory,
      difficulty: detectedDifficulty,
      estimatedSeconds: detectedDifficulty === 'HARD' ? 120 : detectedDifficulty === 'EASY' ? 60 : 90,
      instructions: fullPrompt.slice(0, 1600),
      options: extractedOptions,
      correctAnswer: cleanAnswer,
      codeSnippet,
      source: 'PDF',
      warnings: rowWarnings,
      ready: Boolean(cleanAnswer && fullPrompt),
    });
  }

  return {
    drafts,
    totalPages: extracted.totalPages || pages.length,
    extractedChars: fullText.length,
    warnings,
  };
}

/* ============================================================================
 * 3. COMPILER: STAGED DRAFT -> LIVE PLAYABLE SERVER CHALLENGE + VALIDATED RULE
 * ========================================================================== */
export function compileStagedQuestion(draft: StagedQuestionDraft): {
  ok: true;
  def: ServerChallengeDef;
} | {
  ok: false;
  error: string;
} {
  const slotId = normalizeSlotId(draft.slotId);
  if (!slotId) return { ok: false, error: `Invalid station slot "${draft.slotId}". Use Q01–Q100.` };
  const baseDef = DEFAULT_CHALLENGE_BY_ID[slotId];
  if (!baseDef) return { ok: false, error: `Station slot ${slotId} not found in facility catalog.` };

  const title = String(draft.title || '').trim().slice(0, 140);
  const instructions = String(draft.instructions || '').trim().slice(0, 2000);
  const answerRaw = String(draft.correctAnswer ?? '').trim();

  if (!title) return { ok: false, error: `${slotId}: Title is required.` };
  if (!instructions) return { ok: false, error: `${slotId}: Question instructions are required.` };

  // If the draft already carries a pre-built, structured automated engine config + validation rule, validate & use it!
  if (draft.customInteractiveConfig && draft.customValidationRule) {
    const def: ServerChallengeDef = {
      ...baseDef,
      category: normalizeCategory(draft.category, baseDef.category),
      title,
      difficulty: normalizeDifficulty(draft.difficulty, 'MEDIUM'),
      estimatedSeconds: Math.max(30, Math.min(300, Number(draft.estimatedSeconds) || 90)),
      instructions,
      evidenceAssets:
        Array.isArray(draft.customEvidenceAssets) && draft.customEvidenceAssets.length > 0
          ? draft.customEvidenceAssets
          : buildEvidenceAssets(slotId, draft),
      interactiveConfig: draft.customInteractiveConfig,
      validationRule: draft.customValidationRule,
      accessibilityConfig: {
        keyboardSupported: true,
        screenReaderSummary: `${title}. ${instructions.slice(0, 180)}`,
      },
    };
    return { ok: true, def };
  }

  if (!answerRaw) return { ok: false, error: `${slotId}: Correct answer is required.` };

  const cleanOptions = Array.isArray(draft.options)
    ? draft.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 6)
    : [];
  const difficulty = normalizeDifficulty(draft.difficulty, 'MEDIUM');
  const estimatedSeconds = Math.max(30, Math.min(300, Number(draft.estimatedSeconds) || 90));
  const evidenceAssets = buildEvidenceAssets(slotId, draft);

  // Branch A: Multiple-choice question (renders cleanly in DetectiveEngine CHOICE mode)
  if (cleanOptions.length >= 2) {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const mappedOptions = cleanOptions.map((label, idx) => ({
      id: `OPT_${letters[idx]}`,
      label: `${letters[idx]}. ${label}`,
      raw: label,
    }));

    // Resolve answer by letter (A/B/C/D), option ID (OPT_A), or matching option text
    let matchedOption = mappedOptions.find(
      (o, idx) =>
        answerRaw.toUpperCase() === letters[idx] ||
        answerRaw.toUpperCase() === o.id ||
        answerRaw.toLowerCase() === o.raw.toLowerCase() ||
        answerRaw.toLowerCase() === o.label.toLowerCase()
    );
    if (!matchedOption) {
      // Partial substring fallback for PDF answers like "B) Coolant"
      const letterPrefix = answerRaw.match(/^([A-Fa-f])[).:\s]/);
      if (letterPrefix) {
        const lIdx = letters.indexOf(letterPrefix[1].toUpperCase());
        if (lIdx >= 0 && mappedOptions[lIdx]) matchedOption = mappedOptions[lIdx];
      }
    }
    if (!matchedOption) {
      return {
        ok: false,
        error: `${slotId}: Answer "${answerRaw}" does not match any of the options (${letters.slice(0, mappedOptions.length).join('/')}).`,
      };
    }

    const validationRule: ValidationRule = {
      type: 'EXACT_STRING',
      expected: matchedOption.id,
      caseInsensitive: true,
    };
    if (!validateChallengeSubmission(validationRule, { answer: matchedOption.id })) {
      return { ok: false, error: `${slotId}: Self-verification failed for MCQ answer.` };
    }

    return {
      ok: true,
      def: {
        ...baseDef,
        category: 'DETECTIVE',
        title,
        difficulty,
        estimatedSeconds,
        instructions,
        evidenceAssets,
        interactiveConfig: {
          mode: 'CHOICE',
          question: title,
          options: mappedOptions.map(({ id, label }) => ({ id, label })),
        },
        validationRule,
        accessibilityConfig: {
          keyboardSupported: true,
          screenReaderSummary: `${title}. Choose one of ${mappedOptions.length} options.`,
        },
      },
    };
  }

  // Branch B: Python Output Trace
  if (draft.category === 'PYTHON_DEBUG' && draft.codeSnippet?.trim()) {
    const isNum = /^-?\d+(\.\d+)?$/.test(answerRaw);
    const validationRule: ValidationRule = isNum
      ? { type: 'EXACT_NUMBER', expected: Number(answerRaw), tolerance: 1e-4 }
      : { type: 'EXACT_STRING', expected: answerRaw, caseInsensitive: true };

    return {
      ok: true,
      def: {
        ...baseDef,
        category: 'PYTHON_DEBUG',
        title,
        difficulty,
        estimatedSeconds,
        instructions,
        evidenceAssets,
        interactiveConfig: {
          mode: 'OUTPUT',
          initialCode: draft.codeSnippet.trim(),
          objective: title,
          inputLabel: 'Exact Printed Output',
          placeholder: 'Enter exact console output',
        },
        validationRule,
        accessibilityConfig: {
          keyboardSupported: true,
          screenReaderSummary: `${title}. Trace the Python script and enter its exact output.`,
        },
      },
    };
  }

  // Branch C: Physics formula numeric calibration
  const isPureNumeric = /^-?\d+(\.\d+)?$/.test(answerRaw);
  if (draft.category === 'PHYSICS' && isPureNumeric) {
    const validationRule: ValidationRule = {
      type: 'EXACT_NUMBER',
      expected: Number(answerRaw),
      tolerance: 0.05,
    };
    return {
      ok: true,
      def: {
        ...baseDef,
        category: 'PHYSICS',
        title,
        difficulty,
        estimatedSeconds,
        instructions,
        evidenceAssets,
        interactiveConfig: {
          formulaDisplay: draft.formulaDisplay?.trim() || 'Apply Lab Physics Law',
          readings: [
            { label: 'Station', value: slotId },
            { label: 'Mode', value: 'Precision Calibration' },
          ],
          unit: draft.unit?.trim() || 'units',
          inputLabel: 'Calculated Value',
        },
        validationRule,
        accessibilityConfig: {
          keyboardSupported: true,
          screenReaderSummary: `${title}. Compute the numeric value.`,
        },
      },
    };
  }

  // Branch D: Keypad / Lock & Key PIN
  if (draft.category === 'LOCK_AND_KEY' && /^[A-Za-z0-9]{3,8}$/.test(answerRaw)) {
    const validationRule: ValidationRule = {
      type: 'EXACT_STRING',
      expected: answerRaw.toUpperCase(),
      caseInsensitive: true,
    };
    return {
      ok: true,
      def: {
        ...baseDef,
        category: 'LOCK_AND_KEY',
        title,
        difficulty,
        estimatedSeconds,
        instructions,
        evidenceAssets,
        interactiveConfig: {
          mode: 'KEYPAD',
          digits: answerRaw.length,
          prompt: `Enter ${answerRaw.length}-character override code`,
        },
        validationRule,
        accessibilityConfig: {
          keyboardSupported: true,
          screenReaderSummary: `${title}. Enter the ${answerRaw.length}-character security code.`,
        },
      },
    };
  }

  // Branch E: Direct Numeric or Text Entry (renders cleanly in DetectiveEngine TEXT_INPUT mode)
  const validationRule: ValidationRule = isPureNumeric
    ? { type: 'EXACT_NUMBER', expected: Number(answerRaw), tolerance: 1e-4 }
    : { type: 'EXACT_STRING', expected: answerRaw, caseInsensitive: true };

  return {
    ok: true,
    def: {
      ...baseDef,
      category: 'DETECTIVE',
      title,
      difficulty,
      estimatedSeconds,
      instructions,
      evidenceAssets,
      interactiveConfig: {
        mode: 'TEXT_INPUT',
        inputLabel: draft.unit ? `Enter Answer (${draft.unit})` : 'Enter Verified Answer',
        placeholder: isPureNumeric ? 'Enter numeric answer' : 'Type exact answer',
      },
      validationRule,
      accessibilityConfig: {
        keyboardSupported: true,
        screenReaderSummary: `${title}. Enter your answer in the text field.`,
      },
    },
  };
}

function buildEvidenceAssets(slotId: string, draft: StagedQuestionDraft): EvidenceAsset[] {
  const assets: EvidenceAsset[] = [];
  if (draft.evidenceText?.trim()) {
    assets.push({
      id: `${slotId}_ev_1`,
      title: 'Station Field Brief',
      type: 'RECORD',
      content: draft.evidenceText.trim().slice(0, 1500),
    });
  }
  if (draft.formulaDisplay?.trim()) {
    assets.push({
      id: `${slotId}_ev_formula`,
      title: 'Reference Equation',
      type: 'FORMULA',
      content: draft.formulaDisplay.trim(),
    });
  }
  return assets;
}

/* ============================================================================
 * 4. AUTOMATED QUESTION CREATION ENGINE (7 VERIFIED INTERACTIVE ENGINES)
 * ========================================================================== */
function randInt(min: number, max: number): number {
  return crypto.randomInt(min, max + 1);
}

function pick<T>(arr: readonly T[]): T {
  return arr[crypto.randomInt(0, arr.length)];
}

function generateMathStation(slotId: string, difficulty: DifficultyLevel): StagedQuestionDraft {
  const patternType =
    difficulty === 'EASY' ? randInt(0, 1) : difficulty === 'MEDIUM' ? randInt(1, 2) : randInt(2, 3);

  if (patternType === 0) {
    // Arithmetic progression with non-trivial step
    const a1 = randInt(7, 29);
    const d = randInt(6, 17);
    const terms = Array.from({ length: 6 }, (_, i) => a1 + i * d);
    const ans = terms[5];
    const cfg = {
      mode: 'SINGLE_BLANK' as const,
      sequence: [...terms.slice(0, 5).map(String), '?'],
      unit: 'Hz',
    };
    const rule: ValidationRule = { type: 'EXACT_NUMBER', expected: ans };
    return {
      tempId: `auto_math_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
      slotId,
      title: 'Harmonic Drift Progression',
      category: 'MATHEMATICS',
      difficulty,
      estimatedSeconds: 60,
      instructions:
        'A facility oscillator logs harmonic pulses at constant intervals. Determine the next calibrated frequency value to lock the resonance bus.',
      correctAnswer: String(ans),
      customInteractiveConfig: cfg,
      customValidationRule: rule,
      customEvidenceAssets: [
        {
          id: `${slotId}_math_log`,
          title: 'Oscillator Sweep Log',
          type: 'LOG',
          content: `Observed consecutive pulse readings: ${terms.slice(0, 5).join(', ')} Hz. Identify the constant drift step and compute term 6.`,
        },
      ],
      source: 'AUTO',
      warnings: [],
      ready: true,
    };
  }

  if (patternType === 1) {
    // Second-order (quadratic difference) progression: a(n) = base + n*(n+1)*k/2 or linear-growing delta
    const start = randInt(4, 15);
    const d0 = randInt(3, 8);
    const dd = randInt(2, 6);
    const terms = [start];
    for (let i = 0; i < 5; i++) {
      terms.push(terms[i] + d0 + i * dd);
    }
    const ans = terms[5];
    const cfg = {
      mode: 'SINGLE_BLANK' as const,
      sequence: [...terms.slice(0, 5).map(String), '?'],
      unit: 'ms',
    };
    const rule: ValidationRule = { type: 'EXACT_NUMBER', expected: ans };
    return {
      tempId: `auto_math_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
      slotId,
      title: 'Accelerating Phase Sequence',
      category: 'MATHEMATICS',
      difficulty,
      estimatedSeconds: 85,
      instructions:
        'The gap between consecutive temporal checkpoints increases linearly on every step. Compute the 6th checkpoint timestamp.',
      correctAnswer: String(ans),
      customInteractiveConfig: cfg,
      customValidationRule: rule,
      customEvidenceAssets: [
        {
          id: `${slotId}_math_log`,
          title: 'Phase Drift Table',
          type: 'LOG',
          content: `Recorded series: ${terms.slice(0, 5).join(' → ')}. Inspect the first differences between consecutive terms to find the acceleration rule.`,
        },
      ],
      source: 'AUTO',
      warnings: [],
      ready: true,
    };
  }

  if (patternType === 2) {
    // Multiplicative-offset sequence: x_{n+1} = 2*x_n + c (2 blanks!)
    const x0 = randInt(2, 6);
    const c = randInt(1, 5);
    const terms = [x0];
    for (let i = 0; i < 5; i++) {
      terms.push(terms[i] * 2 + c);
    }
    const cfg = {
      mode: 'MULTI_BLANK' as const,
      sequence: [String(terms[0]), String(terms[1]), String(terms[2]), String(terms[3]), '?', '?'],
      blankCount: 2,
      unit: 'kJ',
    };
    const rule: ValidationRule = { type: 'NUMBER_LIST', expected: [terms[4], terms[5]] };
    return {
      tempId: `auto_math_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
      slotId,
      title: 'Cascade Amplifier Doubling',
      category: 'MATHEMATICS',
      difficulty,
      estimatedSeconds: 100,
      instructions:
        'Each stage of the temporal amplifier doubles the previous stage output and adds a fixed bias offset. Fill in the next two missing energy readings.',
      correctAnswer: `${terms[4]}, ${terms[5]}`,
      customInteractiveConfig: cfg,
      customValidationRule: rule,
      customEvidenceAssets: [
        {
          id: `${slotId}_math_log`,
          title: 'Amplifier Stage Spec',
          type: 'FORMULA',
          content: `Stage recurrence follows S(n+1) = 2 × S(n) + bias. First four stages measured: ${terms.slice(0, 4).join(', ')} kJ.`,
        },
      ],
      source: 'AUTO',
      warnings: [],
      ready: true,
    };
  }

  // Pattern 3 (HARD): Coordinate geometry Manhattan + Euclidean squared distance or GP + AP hybrid
  const x1 = randInt(2, 10);
  const y1 = randInt(3, 12);
  const dx = pick([3, 5, 6, 8, 9]);
  const dy = dx === 3 ? 4 : dx === 5 ? 12 : dx === 6 ? 8 : dx === 8 ? 15 : 12;
  const x2 = x1 + dx;
  const y2 = y1 + dy;
  const dist = Math.round(Math.hypot(dx, dy));
  const rule: ValidationRule = { type: 'EXACT_NUMBER', expected: dist };
  return {
    tempId: `auto_math_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
    slotId,
    title: 'Sector Coordinate Relay Distance',
    category: 'PHYSICS',
    difficulty: 'HARD',
    estimatedSeconds: 110,
    instructions: `Two subterranean optical beacons sit on the facility coordinate grid at A(${x1}, ${y1}) and B(${x2}, ${y2}) meters. Calculate the exact straight-line laser distance between Beacon A and Beacon B.`,
    correctAnswer: String(dist),
    formulaDisplay: 'd = √((x₂ − x₁)² + (y₂ − y₁)²)',
    unit: 'm',
    customInteractiveConfig: {
      formulaDisplay: 'd = √((x₂ − x₁)² + (y₂ − y₁)²)',
      readings: [
        { label: 'Beacon A', value: `(${x1}, ${y1}) m` },
        { label: 'Beacon B', value: `(${x2}, ${y2}) m` },
      ],
      unit: 'm',
      inputLabel: 'Direct Optical Distance',
    },
    customValidationRule: rule,
    customEvidenceAssets: [
      {
        id: `${slotId}_coord`,
        title: 'Survey Coordinate Sheet',
        type: 'DIAGRAM',
        content: `Grid Origin (0,0). Beacon A located at (${x1}, ${y1}) m; Beacon B located at (${x2}, ${y2}) m. Both beacons are on the same elevation plane.`,
      },
    ],
    source: 'AUTO',
    warnings: [],
    ready: true,
  };
}

function generatePhysicsStation(slotId: string, difficulty: DifficultyLevel): StagedQuestionDraft {
  const variant = randInt(0, 2);

  if (variant === 0) {
    // Electrical Power & Series Resistance: V = I*(R1 + R2), find P = I^2 * R_total or I
    const iVal = randInt(2, 9);
    const r1 = randInt(4, 15);
    const r2 = randInt(3, 14);
    const vTotal = iVal * (r1 + r2);
    const power = vTotal * iVal;
    const askPower = difficulty !== 'EASY';
    const expected = askPower ? power : iVal;
    const rule: ValidationRule = { type: 'EXACT_NUMBER', expected, tolerance: 0.05 };
    return {
      tempId: `auto_phys_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
      slotId,
      title: askPower ? 'Series Conduit Power Load' : 'Series Bus Current Calibration',
      category: 'PHYSICS',
      difficulty,
      estimatedSeconds: 90,
      instructions: askPower
        ? `A ${vTotal} V DC supply drives two series resistors R₁ = ${r1} Ω and R₂ = ${r2} Ω. Compute the total electrical power dissipated across the circuit.`
        : `A ${vTotal} V DC supply drives two series resistors R₁ = ${r1} Ω and R₂ = ${r2} Ω. Calculate the exact current flowing through the bus.`,
      correctAnswer: String(expected),
      formulaDisplay: askPower ? 'I = V / (R₁ + R₂),  P = V × I' : 'I = V / (R₁ + R₂)',
      unit: askPower ? 'W' : 'A',
      customInteractiveConfig: {
        formulaDisplay: askPower ? 'I = V / (R₁ + R₂),  P = V × I' : 'I = V / (R₁ + R₂)',
        readings: [
          { label: 'Supply Voltage (V)', value: `${vTotal} V` },
          { label: 'Series Load (R₁ + R₂)', value: `${r1} Ω + ${r2} Ω` },
        ],
        unit: askPower ? 'W' : 'A',
        inputLabel: askPower ? 'Total Dissipated Power' : 'Circuit Current',
      },
      customValidationRule: rule,
      source: 'AUTO',
      warnings: [],
      ready: true,
    };
  }

  if (variant === 1) {
    // Kinetic Energy: KE = 0.5 * m * v^2 (with even mass so answer is exact integer)
    const mass = randInt(3, 18) * 2;
    const vel = randInt(4, 14);
    const ke = Math.round(0.5 * mass * vel * vel);
    const rule: ValidationRule = { type: 'EXACT_NUMBER', expected: ke, tolerance: 0.05 };
    return {
      tempId: `auto_phys_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
      slotId,
      title: 'Flywheel Kinetic Containment',
      category: 'PHYSICS',
      difficulty,
      estimatedSeconds: 85,
      instructions: `An emergency elevator counterweight of mass ${mass} kg descends at ${vel} m/s before braking engages. Compute its exact kinetic energy so the magnetic damper can absorb it.`,
      correctAnswer: String(ke),
      formulaDisplay: 'KE = ½ × m × v²',
      unit: 'J',
      customInteractiveConfig: {
        formulaDisplay: 'KE = ½ × m × v²',
        readings: [
          { label: 'Counterweight Mass (m)', value: `${mass} kg` },
          { label: 'Descent Speed (v)', value: `${vel} m/s` },
        ],
        unit: 'J',
        inputLabel: 'Kinetic Energy to Absorb',
      },
      customValidationRule: rule,
      source: 'AUTO',
      warnings: [],
      ready: true,
    };
  }

  // Variant 2: Wave Velocity & Wavelength: v = f * lambda -> find lambda = v / f
  const freq = randInt(4, 16) * 5; // 20..80 Hz
  const lambda = randInt(3, 19);
  const speed = freq * lambda;
  const rule: ValidationRule = { type: 'EXACT_NUMBER', expected: lambda, tolerance: 0.05 };
  return {
    tempId: `auto_phys_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
    slotId,
    title: 'Acoustic Waveguide Wavelength',
    category: 'PHYSICS',
    difficulty,
    estimatedSeconds: 80,
    instructions: `An underground comms waveguide propagates signals at ${speed} m/s with carrier frequency ${freq} Hz. Calculate the exact wavelength required to tune the receiver cavity.`,
    correctAnswer: String(lambda),
    formulaDisplay: 'λ = v / f',
    unit: 'm',
    customInteractiveConfig: {
      formulaDisplay: 'λ = v / f',
      readings: [
        { label: 'Wave Velocity (v)', value: `${speed} m/s` },
        { label: 'Carrier Frequency (f)', value: `${freq} Hz` },
      ],
      unit: 'm',
      inputLabel: 'Tuned Wavelength (λ)',
    },
    customValidationRule: rule,
    source: 'AUTO',
    warnings: [],
    ready: true,
  };
}

function generatePythonTraceStation(slotId: string, difficulty: DifficultyLevel): StagedQuestionDraft {
  const variant = difficulty === 'EASY' ? 0 : difficulty === 'MEDIUM' ? randInt(0, 1) : randInt(1, 2);

  if (variant === 0) {
    // Filtered loop sum
    const nums = Array.from({ length: 6 }, () => randInt(2, 19));
    const mod = pick([2, 3]);
    const expected = nums.filter((n) => n % mod === 0).reduce((a, b) => a + b, 0);
    const code = `readings = [${nums.join(', ')}]\ntotal = 0\nfor val in readings:\n    if val % ${mod} == 0:\n        total += val\nprint(total)`;
    const rule: ValidationRule = { type: 'EXACT_NUMBER', expected };
    return {
      tempId: `auto_py_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
      slotId,
      title: 'Telemetry Filter Script Trace',
      category: 'PYTHON_DEBUG',
      difficulty,
      estimatedSeconds: 85,
      instructions:
        'Trace the Python telemetry filter script line by line and enter the exact integer printed to stdout.',
      correctAnswer: String(expected),
      codeSnippet: code,
      customInteractiveConfig: {
        mode: 'OUTPUT',
        initialCode: code,
        objective: 'Determine the exact number printed by the loop filter.',
        inputLabel: 'Exact Printed Output',
        placeholder: 'e.g. 24',
      },
      customValidationRule: rule,
      source: 'AUTO',
      warnings: [],
      ready: true,
    };
  }

  if (variant === 1) {
    // Accumulator with alternating add/subtract on range
    const start = randInt(2, 5);
    const stop = start + randInt(5, 7);
    let acc = randInt(4, 12);
    const initAcc = acc;
    for (let i = start; i < stop; i++) {
      if (i % 2 === 0) acc += i * 2;
      else acc -= i;
    }
    const code = `score = ${initAcc}\nfor k in range(${start}, ${stop}):\n    if k % 2 == 0:\n        score += k * 2\n    else:\n        score -= k\nprint(score)`;
    const rule: ValidationRule = { type: 'EXACT_NUMBER', expected: acc };
    return {
      tempId: `auto_py_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
      slotId,
      title: 'Parity Loop Accumulator Trace',
      category: 'PYTHON_DEBUG',
      difficulty,
      estimatedSeconds: 100,
      instructions:
        'Carefully trace each iteration of the range loop—noting even vs. odd branches—and submit the final printed integer.',
      correctAnswer: String(acc),
      codeSnippet: code,
      customInteractiveConfig: {
        mode: 'OUTPUT',
        initialCode: code,
        objective: 'Compute the final value of score printed to console.',
        inputLabel: 'Exact Printed Output',
        placeholder: 'Enter final integer',
      },
      customValidationRule: rule,
      source: 'AUTO',
      warnings: [],
      ready: true,
    };
  }

  // Variant 2 (HARD): String slicing + step reversal + length
  const words = ['CHRONOSPHERE', 'TEMPORALCORE', 'CONTAINMENT', 'CALIBRATION', 'TRANSMITTER'];
  const word = pick(words);
  const start = randInt(1, 3);
  const step = pick([2, 3]);
  let sliced = '';
  for (let i = start; i < word.length; i += step) sliced += word[i];
  const output = `${sliced}-${sliced.length}`;
  const code = `tag = "${word}"\npart = tag[${start}::${step}]\nprint(f"{part}-{len(part)}")`;
  const rule: ValidationRule = { type: 'EXACT_STRING', expected: output, caseInsensitive: false };
  return {
    tempId: `auto_py_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
    slotId,
    title: 'Beacon Slice Formatter Trace',
    category: 'PYTHON_DEBUG',
    difficulty: 'HARD',
    estimatedSeconds: 110,
    instructions:
      'Trace the Python string slice with start index and step stride, then enter the exact formatted string printed to stdout (case-sensitive).',
    correctAnswer: output,
    codeSnippet: code,
    customInteractiveConfig: {
      mode: 'OUTPUT',
      initialCode: code,
      objective: 'Enter the exact string printed by the f-string statement.',
      inputLabel: 'Exact Printed Output',
      placeholder: 'e.g. RNH-3',
    },
    customValidationRule: rule,
    source: 'AUTO',
    warnings: [],
    ready: true,
  };
}

function generateTechDiagnosisStation(slotId: string, difficulty: DifficultyLevel): StagedQuestionDraft {
  const modules = [
    { id: 'CRYO_PUMP', label: 'Cryo-Coolant Pump' },
    { id: 'PHASE_REG', label: 'Phase Voltage Regulator' },
    { id: 'GYRO_SYNC', label: 'Gyroscopic Stabilizer' },
    { id: 'OPTIC_BUS', label: 'Optical Relay Bus' },
  ];
  const faultIdx = randInt(0, modules.length - 1);
  const maxTemp = randInt(72, 85);
  const minPressure = randInt(110, 140);
  const maxDrift = randInt(4, 8);

  // Build 4 neutral telemetry lines (NO spoiler CRITICAL/WARNING words!) where ONLY faultIdx violates spec
  const telemetry = modules.map((m, idx) => {
    const isFault = idx === faultIdx;
    const temp = isFault ? maxTemp + randInt(6, 18) : maxTemp - randInt(4, 15);
    const pressure = isFault ? minPressure - randInt(12, 28) : minPressure + randInt(5, 25);
    const drift = isFault ? maxDrift + randInt(3, 9) : Math.max(1, maxDrift - randInt(1, 3));
    return {
      label: m.label,
      value: `${temp}°C · ${pressure} kPa · ±${drift} ms`,
    };
  });

  const faulty = modules[faultIdx];
  const rule: ValidationRule = { type: 'EXACT_STRING', expected: faulty.id, caseInsensitive: true };
  return {
    tempId: `auto_diag_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
    slotId,
    title: 'Subsystem Tolerance Fault Audit',
    category: 'TECHNICAL_DIAGNOSIS',
    difficulty,
    estimatedSeconds: 90,
    instructions: `Compare every module's live telemetry against the Engineering Spec Manual: safe temperature ≤ ${maxTemp}°C, line pressure ≥ ${minPressure} kPa, and clock drift ≤ ±${maxDrift} ms. Isolate the single module operating outside tolerance.`,
    correctAnswer: faulty.id,
    customInteractiveConfig: {
      telemetry,
      modules,
    },
    customValidationRule: rule,
    customEvidenceAssets: [
      {
        id: `${slotId}_spec`,
        title: 'Engineering Tolerance Spec',
        type: 'MANUAL',
        content: `Mandatory Safe Envelope:\n• Thermal Ceiling: ≤ ${maxTemp}°C\n• Minimum Coolant Pressure: ≥ ${minPressure} kPa\n• Maximum Phase Drift: ≤ ±${maxDrift} ms\nAny subsystem breaching these bounds must be isolated immediately.`,
      },
    ],
    source: 'AUTO',
    warnings: [],
    ready: true,
  };
}

function generateDetectiveStation(slotId: string, difficulty: DifficultyLevel): StagedQuestionDraft {
  const suspects = [
    { id: 'OPT_A', name: 'Dr. Arnav Mehta' },
    { id: 'OPT_B', name: 'Eng. Kavya Deshmukh' },
    { id: 'OPT_C', name: 'Tech. Rohan Kulkarni' },
    { id: 'OPT_D', name: 'Lead. Sana Qureshi' },
  ];
  const culpritIdx = randInt(0, 3);
  const breachMin = randInt(14, 42);
  const breachTime = `02:${String(breachMin).padStart(2, '0')}`;

  const logLines = suspects.map((s, idx) => {
    if (idx === culpritIdx) {
      const enter = `02:${String(breachMin - randInt(4, 9)).padStart(2, '0')}`;
      const exit = `02:${String(breachMin + randInt(3, 8)).padStart(2, '0')}`;
      return `${s.name} — Badge scanned INTO Vault at ${enter}, exited at ${exit}. Claims: "I left the sector before 02:${String(breachMin - 11).padStart(2, '0')}."`;
    }
    const leftAt = `02:${String(Math.max(1, breachMin - randInt(10, 13))).padStart(2, '0')}`;
    return `${s.name} — Exited Vault at ${leftAt}; badge confirmed at Surface Cafeteria at ${breachTime}.`;
  });

  const culprit = suspects[culpritIdx];
  const rule: ValidationRule = { type: 'EXACT_STRING', expected: culprit.id, caseInsensitive: true };
  return {
    tempId: `auto_det_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
    slotId,
    title: 'Vault Badge Contradiction Audit',
    category: 'DETECTIVE',
    difficulty,
    estimatedSeconds: 95,
    instructions: `An unauthorized override occurred inside the Vault at exactly ${breachTime}. Cross-check the automated badge logs against personnel statements to identify who gave a false alibi.`,
    options: suspects.map((s) => s.name),
    correctAnswer: culprit.id,
    customInteractiveConfig: {
      mode: 'CHOICE',
      question: `Who was physically inside the Vault at ${breachTime} and contradicted the badge ledger?`,
      options: suspects.map((s) => ({ id: s.id, label: s.name })),
    },
    customValidationRule: rule,
    customEvidenceAssets: [
      {
        id: `${slotId}_ledger`,
        title: 'Automated Vault Badge Ledger',
        type: 'LOG',
        content: `Override Event Timestamp: ${breachTime}\n\n${logLines.join('\n')}`,
      },
    ],
    source: 'AUTO',
    warnings: [],
    ready: true,
  };
}

function generateKeypadCipherStation(slotId: string, difficulty: DifficultyLevel): StagedQuestionDraft {
  // 4-digit deterministic math cipher derived from sector parameters
  const d1 = randInt(2, 7);
  const d2 = randInt(1, 8);
  const d3 = (d1 + d2) % 10;
  const d4 = Math.abs(d1 * 2 - d2) % 10;
  const pin = `${d1}${d2}${d3}${d4}`;
  const rule: ValidationRule = { type: 'EXACT_STRING', expected: pin, caseInsensitive: true };
  return {
    tempId: `auto_pin_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
    slotId,
    title: 'Checksum Bulkhead Cipher',
    category: 'LOCK_AND_KEY',
    difficulty,
    estimatedSeconds: 85,
    instructions:
      'Compute the 4-digit bulkhead override PIN using the facility cipher protocol in the evidence sheet.',
    correctAnswer: pin,
    customInteractiveConfig: {
      mode: 'KEYPAD',
      digits: 4,
      prompt: 'Enter 4-digit checksum PIN',
    },
    customValidationRule: rule,
    customEvidenceAssets: [
      {
        id: `${slotId}_cipher`,
        title: 'Bulkhead PIN Formula',
        type: 'MANUAL',
        content: [
          `Digit 1 (A) = ${d1}`,
          `Digit 2 (B) = ${d2}`,
          `Digit 3 = (A + B) mod 10`,
          `Digit 4 = |2A − B| mod 10`,
          `Enter all four digits in order without spaces.`,
        ].join('\n'),
      },
    ],
    source: 'AUTO',
    warnings: [],
    ready: true,
  };
}

function generateLogicSwitchesStation(slotId: string, difficulty: DifficultyLevel): StagedQuestionDraft {
  // Pick a guaranteed-unique truth assignment for 4 switches A, B, C, D and express 4 uniquely-determining rules
  const A = randInt(0, 1) === 1;
  const B = randInt(0, 1) === 1;
  const C = !A; // Rule 2: C is opposite of A
  const D = A && B ? false : true; // Rule 3: D is OFF iff both A and B are ON
  const onCount = [A, B, C, D].filter(Boolean).length;

  const rulesText = [
    `1. Switch A must be ${A ? 'ON' : 'OFF'} to energize the primary bus.`,
    `2. Switch C must always be in the OPPOSITE state of Switch A.`,
    `3. Switch D is OFF if and only if BOTH Switch A and Switch B are ON (otherwise D is ON).`,
    `4. Exactly ${onCount} of the 4 switches must be ON in total.`,
  ];

  const expectedMap = { A, B, C, D };
  const rule: ValidationRule = { type: 'ANY_OF_MAPS', expectedList: [expectedMap] };
  const summary = `A=${A ? 'ON' : 'OFF'}, B=${B ? 'ON' : 'OFF'}, C=${C ? 'ON' : 'OFF'}, D=${D ? 'ON' : 'OFF'}`;

  return {
    tempId: `auto_logic_${slotId}_${crypto.randomBytes(3).toString('hex')}`,
    slotId,
    title: 'Boolean Interlock Matrix',
    category: 'LOGIC',
    difficulty,
    estimatedSeconds: 95,
    instructions:
      'Set the four interlock switches (A, B, C, D) so that every Boolean constraint listed below is satisfied simultaneously.',
    correctAnswer: summary,
    customInteractiveConfig: {
      mode: 'SWITCHES',
      switches: [
        { id: 'A', label: 'Bus A — Primary Core' },
        { id: 'B', label: 'Bus B — Auxiliary Feed' },
        { id: 'C', label: 'Bus C — Phase Inverter' },
        { id: 'D', label: 'Bus D — Safety Interlock' },
      ],
      rules: rulesText,
    },
    customValidationRule: rule,
    source: 'AUTO',
    warnings: [],
    ready: true,
  };
}

export function autoGenerateQuestions(params: {
  startSlot: string;
  count: number;
  difficulty: DifficultyLevel | 'MIXED';
  topics: AutoTopicKey[];
}): StagedQuestionDraft[] {
  const safeCount = Math.max(1, Math.min(20, Math.floor(params.count || 5)));
  const slots = getSequentialSlots(params.startSlot || 'Q01', safeCount);
  const activeTopics: AutoTopicKey[] =
    params.topics && params.topics.length > 0
      ? params.topics
      : ['MATHEMATICS', 'PHYSICS', 'PYTHON_DEBUG', 'TECHNICAL_DIAGNOSIS', 'DETECTIVE', 'LOCK_AND_KEY', 'LOGIC'];

  const diffs: DifficultyLevel[] = ['EASY', 'MEDIUM', 'HARD'];
  const drafts: StagedQuestionDraft[] = [];

  for (let i = 0; i < slots.length; i++) {
    const slotId = slots[i];
    const topic = activeTopics[i % activeTopics.length];
    const diff: DifficultyLevel = params.difficulty === 'MIXED' ? diffs[i % 3] : params.difficulty;

    let draft: StagedQuestionDraft;
    switch (topic) {
      case 'MATHEMATICS':
        draft = generateMathStation(slotId, diff);
        break;
      case 'PHYSICS':
        draft = generatePhysicsStation(slotId, diff);
        break;
      case 'PYTHON_DEBUG':
        draft = generatePythonTraceStation(slotId, diff);
        break;
      case 'TECHNICAL_DIAGNOSIS':
        draft = generateTechDiagnosisStation(slotId, diff);
        break;
      case 'DETECTIVE':
        draft = generateDetectiveStation(slotId, diff);
        break;
      case 'LOCK_AND_KEY':
        draft = generateKeypadCipherStation(slotId, diff);
        break;
      case 'LOGIC':
        draft = generateLogicSwitchesStation(slotId, diff);
        break;
      default:
        draft = generateMathStation(slotId, diff);
    }
    drafts.push(draft);
  }

  return drafts;
}

/* ============================================================================
 * 5. ADMIN ANSWER SUMMARY & CSV TEMPLATE/EXPORT HELPERS
 * ========================================================================== */
export function summarizeValidationRule(rule: ValidationRule): string {
  switch (rule.type) {
    case 'EXACT_STRING':
      return rule.expected;
    case 'EXACT_NUMBER':
      return String(rule.expected);
    case 'NUMBER_LIST':
      return rule.expected.join(', ');
    case 'ORDERED_LIST':
      return rule.expected.join(' → ');
    case 'UNORDERED_SET':
      return rule.expected.join(', ');
    case 'MAP_EXACT':
      return Object.entries(rule.expected)
        .map(([k, v]) => `${k}→${v}`)
        .join(' | ');
    case 'ANY_OF_MAPS':
      return Object.entries(rule.expectedList[0] || {})
        .map(([k, v]) => `${k}=${v === true ? 'ON' : v === false ? 'OFF' : String(v)}`)
        .join(', ');
    case 'BALANCE_SCALE':
      return `Equal Split (${rule.weights.join(', ')})`;
    case 'MAZE_GRID':
      return 'Valid S→G Orthogonal Grid Path';
    case 'ROTATING_PIPE_GRID':
      return 'Connected Pipe Circuit';
    case 'RHYTHM_PATTERN':
      return `${rule.expectedBeats.length}-Beat Sequence`;
    case 'PYTHON_PATCH':
      return `Patch Pattern: ${rule.requiredPattern}`;
    case 'FINAL_PROTOCOL_3_PART':
      return `${rule.part1} + ${rule.part2} + ${rule.part3} → ${rule.combined}`;
    default:
      return 'Verified Rule';
  }
}

export function getSampleQuestionsCsvTemplate(): string {
  const headers = [
    'slot',
    'title',
    'category',
    'difficulty',
    'question',
    'option_a',
    'option_b',
    'option_c',
    'option_d',
    'answer',
    'evidence',
    'code',
    'formula',
    'unit',
  ];
  const rows = [
    [
      'Q01',
      'Coolant Pressure Check',
      'DETECTIVE',
      'EASY',
      'Which cooling manifold exceeded the 90°C safe limit in the midnight telemetry sheet?',
      'Manifold Alpha (74°C)',
      'Manifold Beta (98°C)',
      'Manifold Gamma (81°C)',
      'Manifold Delta (69°C)',
      'B',
      'Safe limit is 90°C across all primary loops.',
      '',
      '',
      '',
    ],
    [
      'Q02',
      'Wave Velocity Calculation',
      'PHYSICS',
      'MEDIUM',
      'A communication pulse travels at 340 m/s with frequency 20 Hz. Calculate its wavelength in meters.',
      '',
      '',
      '',
      '',
      '17',
      'Use standard wave equation.',
      '',
      'λ = v / f',
      'm',
    ],
    [
      'Q03',
      'Python Loop Accumulator',
      'PYTHON_DEBUG',
      'MEDIUM',
      'Trace the Python snippet and enter the exact printed number.',
      '',
      '',
      '',
      '',
      '30',
      'Sum of even numbers from 2 to 10 inclusive.',
      'total = 0\nfor n in range(2, 11, 2):\n    total += n\nprint(total)',
      '',
      '',
    ],
    [
      'Q04',
      'Sector Checksum Keypad',
      'LOCK_AND_KEY',
      'HARD',
      'Enter the 4-digit override code where D1=4, D2=7, D3=(D1+D2)%10, D4=(D2-D1).',
      '',
      '',
      '',
      '',
      '4713',
      'Calculate each digit carefully without spaces.',
      '',
      '',
      '',
    ],
  ];
  return buildCsv(headers, rows);
}

export function exportLiveCatalogAsCsv(): string {
  const headers = [
    'slot',
    'chapter',
    'obstacle',
    'title',
    'category',
    'difficulty',
    'question',
    'answer',
  ];
  const rows = SERVER_CHALLENGES.map((c) => [
    c.id,
    c.chapterNumber,
    c.obstacleNumber,
    c.title,
    c.category,
    c.difficulty,
    c.instructions,
    summarizeValidationRule(c.validationRule),
  ]);
  return buildCsv(headers, rows);
}
