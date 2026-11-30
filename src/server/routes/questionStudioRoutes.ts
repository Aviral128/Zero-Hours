/**
 * ADMIN QUESTION STUDIO ROUTES
 * Supports PDF import, CSV import, Automated Question Creation, Live Bank Inspection,
 * PostgreSQL persistence (CUSTOM variants), and One-Click Default Restore.
 */

import express, { Router } from 'express';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { challenges, challengeVariants } from '../../db/schema.ts';
import type { AdminAuthRequest } from '../auth.ts';
import { ensureChallengesSeeded, logAudit } from '../competition.ts';
import {
  applyChallengeOverride,
  CUSTOM_CHALLENGE_IDS,
  DEFAULT_CHALLENGE_BY_ID,
  restoreDefaultChallengeInMemory,
  SERVER_CHALLENGES,
  toPublicChallenge,
} from '../puzzles/catalog.ts';
import {
  autoGenerateQuestions,
  compileStagedQuestion,
  exportLiveCatalogAsCsv,
  getSampleQuestionsCsvTemplate,
  normalizeSlotId,
  parseQuestionsFromCsv,
  parseQuestionsFromPdfBuffer,
  summarizeValidationRule,
  type AutoTopicKey,
  type StagedQuestionDraft,
} from '../puzzles/questionImporter.ts';
import type { DifficultyLevel } from '../../shared/types.ts';

export const questionStudioRouter = Router();

// Allow up to 14MB JSON payload strictly for PDF base64 upload parsing (global limit stays 2MB)
const pdfJsonParser = express.json({ limit: '14mb' });

questionStudioRouter.get('/questions/bank', async (_req: AdminAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const items = SERVER_CHALLENGES.map((c) => ({
      id: c.id,
      chapterNumber: c.chapterNumber,
      obstacleNumber: c.obstacleNumber,
      obstacleTitle: c.obstacleTitle,
      orderIndex: c.orderIndex,
      category: c.category,
      title: c.title,
      difficulty: c.difficulty,
      estimatedSeconds: c.estimatedSeconds,
      instructions: c.instructions,
      answerSummary: summarizeValidationRule(c.validationRule),
      isCustom: CUSTOM_CHALLENGE_IDS.has(c.id),
      evidenceCount: c.evidenceAssets.length,
    }));

    return res.json({
      total: items.length,
      customCount: CUSTOM_CHALLENGE_IDS.size,
      questions: items,
    });
  } catch (err) {
    console.error('Load question bank error:', err);
    return res.status(500).json({ error: 'Failed to load question bank.' });
  }
});

questionStudioRouter.get('/questions/template.csv', (_req: AdminAuthRequest, res) => {
  const csv = getSampleQuestionsCsvTemplate();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="chronosphere-question-import-template.csv"');
  return res.send(csv);
});

questionStudioRouter.get('/questions/export.csv', async (_req: AdminAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const csv = exportLiveCatalogAsCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chronosphere-live-100-questions.csv"');
    return res.send(csv);
  } catch (err) {
    console.error('Export questions CSV error:', err);
    return res.status(500).json({ error: 'Failed to export questions CSV.' });
  }
});

questionStudioRouter.post('/questions/parse-csv', async (req: AdminAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
    if (!csvText.trim()) {
      return res.status(400).json({ error: 'CSV content is empty.' });
    }
    if (csvText.length > 2_000_000) {
      return res.status(413).json({ error: 'CSV file is too large (max 2 MB).' });
    }

    const startSlot = normalizeSlotId(req.body?.startSlot) || 'Q01';
    const assignmentMode = req.body?.assignmentMode === 'SEQUENTIAL' ? 'SEQUENTIAL' : 'FROM_FILE';
    const parsed = parseQuestionsFromCsv(csvText, { startSlot, assignmentMode });

    return res.json({
      ok: true,
      count: parsed.drafts.length,
      drafts: parsed.drafts,
      warnings: parsed.warnings,
    });
  } catch (err) {
    console.error('Parse CSV questions error:', err);
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to parse CSV file.',
    });
  }
});

questionStudioRouter.post('/questions/parse-pdf', pdfJsonParser, async (req: AdminAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const pdfBase64 = typeof req.body?.pdfBase64 === 'string' ? req.body.pdfBase64.trim() : '';
    if (!pdfBase64) {
      return res.status(400).json({ error: 'PDF file payload is required.' });
    }

    // Strip optional data URI prefix
    const cleanBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/i, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
      return res.status(413).json({ error: 'PDF size must be between 1 byte and 10 MB.' });
    }

    const startSlot = normalizeSlotId(req.body?.startSlot) || 'Q01';
    const assignmentMode = req.body?.assignmentMode === 'FROM_FILE' ? 'FROM_FILE' : 'SEQUENTIAL';
    const parsed = await parseQuestionsFromPdfBuffer(buffer, { startSlot, assignmentMode });

    return res.json({
      ok: true,
      count: parsed.drafts.length,
      totalPages: parsed.totalPages,
      extractedChars: parsed.extractedChars,
      drafts: parsed.drafts,
      warnings: parsed.warnings,
    });
  } catch (err) {
    console.error('Parse PDF questions error:', err);
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to extract questions from PDF.',
    });
  }
});

questionStudioRouter.post('/questions/auto-generate', async (req: AdminAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const startSlot = normalizeSlotId(req.body?.startSlot) || 'Q01';
    const count = Math.max(1, Math.min(20, Number(req.body?.count) || 5));
    const rawDiff = String(req.body?.difficulty || 'MIXED').toUpperCase();
    const difficulty: DifficultyLevel | 'MIXED' =
      rawDiff === 'EASY' || rawDiff === 'MEDIUM' || rawDiff === 'HARD' ? rawDiff : 'MIXED';

    const allowedTopics = new Set<AutoTopicKey>([
      'MATHEMATICS',
      'PHYSICS',
      'PYTHON_DEBUG',
      'TECHNICAL_DIAGNOSIS',
      'DETECTIVE',
      'LOCK_AND_KEY',
      'LOGIC',
    ]);
    const topics: AutoTopicKey[] = Array.isArray(req.body?.topics)
      ? req.body.topics
          .map((t: unknown) => String(t).toUpperCase() as AutoTopicKey)
          .filter((t: AutoTopicKey) => allowedTopics.has(t))
      : [];

    const drafts = autoGenerateQuestions({ startSlot, count, difficulty, topics });
    return res.json({
      ok: true,
      count: drafts.length,
      drafts,
    });
  } catch (err) {
    console.error('Auto-generate questions error:', err);
    return res.status(500).json({ error: 'Automated question generation failed.' });
  }
});

questionStudioRouter.post('/questions/publish', async (req: AdminAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const draftsInput = Array.isArray(req.body?.drafts) ? (req.body.drafts as StagedQuestionDraft[]) : [];
    if (draftsInput.length === 0) {
      return res.status(400).json({ error: 'Provide at least one question to publish.' });
    }
    if (draftsInput.length > 100) {
      return res.status(400).json({ error: 'Cannot publish more than 100 questions in a single batch.' });
    }

    const compiledDefs = [];
    const errors: string[] = [];
    for (const draft of draftsInput) {
      const compiled = compileStagedQuestion(draft);
      if (!compiled.ok) {
        errors.push(compiled.error);
      } else {
        compiledDefs.push(compiled.def);
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        error: `Validation failed on ${errors.length} question(s): ${errors.slice(0, 3).join(' ')}`,
        errors,
      });
    }

    // Deduplicate by slotId (last write wins if admin targeted same slot twice)
    const bySlot = new Map(compiledDefs.map((d) => [d.id, d]));
    const uniqueDefs = Array.from(bySlot.values());

    await db.transaction(async (tx) => {
      for (const def of uniqueDefs) {
        const pub = toPublicChallenge(def);
        await tx
          .insert(challenges)
          .values({
            id: pub.id,
            chapterNumber: pub.chapterNumber,
            obstacleNumber: pub.obstacleNumber,
            orderIndex: pub.orderIndex,
            category: pub.category,
            title: pub.title,
            difficulty: pub.difficulty,
            estimatedSeconds: pub.estimatedSeconds,
            instructions: pub.instructions,
            evidenceAssets: pub.evidenceAssets,
            interactiveConfig: pub.interactiveConfig,
            accessibilityConfig: pub.accessibilityConfig,
          })
          .onConflictDoUpdate({
            target: challenges.id,
            set: {
              category: pub.category,
              title: pub.title,
              difficulty: pub.difficulty,
              estimatedSeconds: pub.estimatedSeconds,
              instructions: pub.instructions,
              evidenceAssets: pub.evidenceAssets,
              interactiveConfig: pub.interactiveConfig,
              accessibilityConfig: pub.accessibilityConfig,
            },
          });

        await tx
          .insert(challengeVariants)
          .values({
            challengeId: pub.id,
            variantKey: 'CUSTOM',
            interactiveConfig: pub.interactiveConfig,
            validationRule: def.validationRule,
            isDefault: false,
          })
          .onConflictDoUpdate({
            target: [challengeVariants.challengeId, challengeVariants.variantKey],
            set: {
              interactiveConfig: pub.interactiveConfig,
              validationRule: def.validationRule,
              isDefault: false,
            },
          });
      }
    });

    // Apply live to server memory immediately (updates game, shuffler, and PDF export instantly!)
    for (const def of uniqueDefs) {
      applyChallengeOverride(def);
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'QUESTIONS_PUBLISHED',
      targetType: 'QUESTION_BANK',
      targetId: uniqueDefs.map((d) => d.id).join(',').slice(0, 120),
      details: {
        count: uniqueDefs.length,
        slots: uniqueDefs.map((d) => d.id),
      },
    });

    return res.json({
      ok: true,
      publishedCount: uniqueDefs.length,
      slots: uniqueDefs.map((d) => d.id),
      customCount: CUSTOM_CHALLENGE_IDS.size,
    });
  } catch (err) {
    console.error('Publish questions error:', err);
    return res.status(500).json({ error: 'Failed to publish questions to live facility.' });
  }
});

questionStudioRouter.post('/questions/:id/restore', async (req: AdminAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const slotId = normalizeSlotId(req.params.id);
    if (!slotId || !DEFAULT_CHALLENGE_BY_ID[slotId]) {
      return res.status(404).json({ error: 'Station slot not found.' });
    }

    const def = DEFAULT_CHALLENGE_BY_ID[slotId];
    const pub = toPublicChallenge(def);

    await db.transaction(async (tx) => {
      await tx
        .delete(challengeVariants)
        .where(and(eq(challengeVariants.challengeId, slotId), eq(challengeVariants.variantKey, 'CUSTOM')));

      await tx
        .update(challenges)
        .set({
          category: pub.category,
          title: pub.title,
          difficulty: pub.difficulty,
          estimatedSeconds: pub.estimatedSeconds,
          instructions: pub.instructions,
          evidenceAssets: pub.evidenceAssets,
          interactiveConfig: pub.interactiveConfig,
          accessibilityConfig: pub.accessibilityConfig,
        })
        .where(eq(challenges.id, slotId));
    });

    restoreDefaultChallengeInMemory(slotId);

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'QUESTION_RESTORED_DEFAULT',
      targetType: 'CHALLENGE',
      targetId: slotId,
    });

    return res.json({ ok: true, slotId, customCount: CUSTOM_CHALLENGE_IDS.size });
  } catch (err) {
    console.error('Restore question error:', err);
    return res.status(500).json({ error: 'Failed to restore default question.' });
  }
});

questionStudioRouter.post('/questions/restore-all', async (req: AdminAuthRequest, res) => {
  try {
    await ensureChallengesSeeded();
    const chapterNum = req.body?.chapterNumber ? Number(req.body.chapterNumber) : null;
    const targetIds = Array.from(CUSTOM_CHALLENGE_IDS).filter((id) => {
      if (!chapterNum) return true;
      return DEFAULT_CHALLENGE_BY_ID[id]?.chapterNumber === chapterNum;
    });

    if (targetIds.length === 0) {
      return res.json({ ok: true, restoredCount: 0, customCount: CUSTOM_CHALLENGE_IDS.size });
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(challengeVariants)
        .where(and(inArray(challengeVariants.challengeId, targetIds), eq(challengeVariants.variantKey, 'CUSTOM')));

      for (const slotId of targetIds) {
        const def = DEFAULT_CHALLENGE_BY_ID[slotId];
        if (!def) continue;
        const pub = toPublicChallenge(def);
        await tx
          .update(challenges)
          .set({
            category: pub.category,
            title: pub.title,
            difficulty: pub.difficulty,
            estimatedSeconds: pub.estimatedSeconds,
            instructions: pub.instructions,
            evidenceAssets: pub.evidenceAssets,
            interactiveConfig: pub.interactiveConfig,
            accessibilityConfig: pub.accessibilityConfig,
          })
          .where(eq(challenges.id, slotId));
      }
    });

    for (const slotId of targetIds) {
      restoreDefaultChallengeInMemory(slotId);
    }

    await logAudit({
      actorType: 'ADMIN',
      actorId: req.adminUser!.email,
      action: 'QUESTIONS_RESTORED_BULK',
      targetType: 'QUESTION_BANK',
      targetId: chapterNum ? `CHAPTER_${chapterNum}` : 'ALL',
      details: { restoredCount: targetIds.length },
    });

    return res.json({
      ok: true,
      restoredCount: targetIds.length,
      customCount: CUSTOM_CHALLENGE_IDS.size,
    });
  } catch (err) {
    console.error('Restore all questions error:', err);
    return res.status(500).json({ error: 'Failed to restore default questions.' });
  }
});
