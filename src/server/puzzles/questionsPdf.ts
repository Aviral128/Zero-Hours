/**
 * SERVER-ONLY PDF GENERATOR FOR ALL 100 CHRONOSPHERE QUESTIONS
 * Supports both Questions-Only and Admin Master Answer Key PDFs.
 * Never import this module from client-side bundles.
 */
import PDFDocument from 'pdfkit';
import { MOCK_SERVER_CHALLENGES } from './mockCatalog.ts';
import {
  formatValidationAnswer as formatSetAnswer,
  getChallengesForSet,
  normalizeQuestionSet,
  QUESTION_SET_METAS,
  TOTAL_QUESTION_SETS,
} from './questionSets.ts';
import type { ServerChallengeDef } from './catalogShared.ts';
import type { ValidationRule } from './validators.ts';

const SECTOR_TITLES: Record<number, { code: string; name: string; range: string }> = {
  1: { code: 'SECTOR 01', name: 'Engineering Wing', range: 'Q01 - Q20' },
  2: { code: 'SECTOR 02', name: 'Communications Laboratory', range: 'Q21 - Q40' },
  3: { code: 'SECTOR 03', name: 'Research Archives', range: 'Q41 - Q60' },
  4: { code: 'SECTOR 04', name: 'Temporal Sector', range: 'Q61 - Q80' },
  5: { code: 'SECTOR 05', name: 'Central Chronosphere Chamber', range: 'Q81 - Q100' },
};

const MOCK_CHAMBER_TITLES: Record<number, { code: string; name: string; range: string }> = {
  1: { code: 'CHAMBER 01', name: 'Orientation Bay', range: 'M01 - M05' },
  2: { code: 'CHAMBER 02', name: 'Diagnostics Wing', range: 'M06 - M10' },
  3: { code: 'CHAMBER 03', name: 'Quantum Relay Vault', range: 'M11 - M15' },
  4: { code: 'CHAMBER 04', name: 'Simulation Core', range: 'M16 - M20' },
};

/**
 * Standard PDF Type1 fonts (Helvetica/Courier) use WinAnsiEncoding.
 * Normalize Unicode symbols so every character prints crisply with zero missing glyphs.
 */
function sanitizePdfText(input: unknown): string {
  return String(input ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2260/g, '!=')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00F7/g, '/')
    .replace(/\u2212/g, '-')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u221E/g, 'INF')
    .replace(/\u221A/g, 'sqrt')
    .replace(/\u03BB/g, 'lambda')
    .replace(/\u03A9/g, 'Ohm')
    .replace(/\u03B1/g, 'Alpha')
    .replace(/\u03B2/g, 'Beta')
    .replace(/\u03B3/g, 'Gamma')
    .replace(/\u03B4/g, 'Delta')
    .replace(/\u00B5|\u03BC/g, 'u')
    .replace(/\u00BD/g, '0.5')
    .replace(/\u00B2/g, '^2')
    .replace(/\u00B1/g, '+/-')
    .replace(/\u00B0/g, ' deg')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

function summarizeInteractiveConfig(cfg: Record<string, unknown> | undefined): string[] {
  if (!cfg || typeof cfg !== 'object') return [];
  const lines: string[] = [];

  if (typeof cfg.prompt === 'string' && cfg.prompt.trim()) {
    lines.push(`Prompt: ${cfg.prompt.trim()}`);
  }
  if (typeof cfg.objective === 'string' && cfg.objective.trim()) {
    lines.push(`Objective: ${cfg.objective.trim()}`);
  }
  if (typeof cfg.question === 'string' && cfg.question.trim()) {
    lines.push(`Question: ${cfg.question.trim()}`);
  }
  if (typeof cfg.ruleDescription === 'string' && cfg.ruleDescription.trim()) {
    lines.push(`Rule: ${cfg.ruleDescription.trim()}`);
  }
  if (typeof cfg.formulaDisplay === 'string' && cfg.formulaDisplay.trim()) {
    lines.push(`Formula: ${cfg.formulaDisplay.trim()}`);
  }
  if (Array.isArray(cfg.readings) && cfg.readings.length > 0) {
    const rds = cfg.readings.map((r) => {
      const rec = r as Record<string, unknown>;
      return `  - ${rec.label ?? ''}: ${rec.value ?? ''}`;
    });
    lines.push(`Sensor Readings:\n${rds.join('\n')}`);
  }
  if (Array.isArray(cfg.telemetry) && cfg.telemetry.length > 0) {
    const tels = cfg.telemetry.map((t) => {
      const rec = t as Record<string, unknown>;
      return `  - ${rec.label ?? ''}: ${rec.value ?? ''}`;
    });
    lines.push(`Live Telemetry:\n${tels.join('\n')}`);
  }
  if (Array.isArray(cfg.modules) && cfg.modules.length > 0) {
    const mods = cfg.modules.map((m) => {
      const rec = m as Record<string, unknown>;
      return `[${rec.id ?? ''}] ${rec.label ?? ''}`;
    });
    lines.push(`Selectable Modules: ${mods.join(' | ')}`);
  }
  if (typeof cfg.initialCode === 'string' && cfg.initialCode.trim()) {
    lines.push(`Python Code:\n${cfg.initialCode.trim()}`);
  }
  if (typeof cfg.starterCode === 'string' && cfg.starterCode.trim()) {
    lines.push(`Starter Code:\n${cfg.starterCode.trim()}`);
  }
  if (typeof cfg.code === 'string' && cfg.code.trim()) {
    lines.push(`Code:\n${cfg.code.trim()}`);
  }
  if (typeof cfg.snippet === 'string' && cfg.snippet.trim()) {
    lines.push(`Code Snippet:\n${cfg.snippet.trim()}`);
  }
  if (Array.isArray(cfg.sequence) && cfg.sequence.length > 0) {
    lines.push(`Sequence: ${cfg.sequence.join(' -> ')}${cfg.unit ? ` (${String(cfg.unit)})` : ''}`);
  }
  if (Array.isArray(cfg.options) && cfg.options.length > 0) {
    const opts = cfg.options.map((o, i) => {
      if (typeof o === 'string') return `  ${i + 1}. ${o}`;
      if (o && typeof o === 'object') {
        const rec = o as Record<string, unknown>;
        const id = rec.id ?? rec.value ?? i + 1;
        const label = rec.label ?? rec.text ?? rec.title ?? JSON.stringify(rec);
        return `  [${id}] ${label}`;
      }
      return `  ${i + 1}. ${String(o)}`;
    });
    lines.push(`Options:\n${opts.join('\n')}`);
  }
  if (Array.isArray(cfg.tokens) && cfg.tokens.length > 0) {
    const toks = cfg.tokens.map((t) => {
      const rec = t as Record<string, unknown>;
      return `  [${rec.id ?? ''}] ${rec.label ?? ''}${rec.shape ? ` (${rec.shape})` : ''}`;
    });
    lines.push(`Tokens:\n${toks.join('\n')}`);
  }
  if (Array.isArray(cfg.containers) && cfg.containers.length > 0) {
    const conts = cfg.containers.map((c) => {
      const rec = c as Record<string, unknown>;
      const comps = Array.isArray(rec.compartments)
        ? rec.compartments
            .map((cp) => {
              const cpr = cp as Record<string, unknown>;
              return `${cpr.label}: ${cpr.item}${cpr.collectId ? ` [${cpr.collectId}]` : ''}`;
            })
            .join(' | ')
        : '';
      return `  ${rec.label} (${rec.subtitle ?? ''}): ${comps}`;
    });
    lines.push(`Inspectable Containers:\n${conts.join('\n')}`);
  }
  if (Array.isArray(cfg.items) && cfg.items.length > 0) {
    const items = cfg.items.map((it) => {
      if (typeof it === 'string') return `  - ${it}`;
      const rec = it as Record<string, unknown>;
      return `  [${rec.id ?? ''}] ${rec.label ?? rec.title ?? rec.text ?? JSON.stringify(rec)}`;
    });
    lines.push(`Items:\n${items.join('\n')}`);
  }
  if (Array.isArray(cfg.sources) && cfg.sources.length > 0) {
    const srcs = cfg.sources.map((w) => {
      const rec = w as Record<string, unknown>;
      return `[${rec.id ?? ''}] ${rec.label ?? ''}`;
    });
    lines.push(`Left Cables / Sources: ${srcs.join(' | ')}`);
  }
  if (Array.isArray(cfg.targets) && cfg.targets.length > 0) {
    const tgts = cfg.targets.map((s) => {
      const rec = s as Record<string, unknown>;
      return `[${rec.id ?? ''}] ${rec.label ?? ''}`;
    });
    lines.push(`Right Sockets / Targets: ${tgts.join(' | ')}`);
  }
  if (Array.isArray(cfg.keys) && cfg.keys.length > 0 && Array.isArray(cfg.chambers)) {
    const chs = cfg.chambers.map((c) => {
      const rec = c as Record<string, unknown>;
      return `[${rec.id ?? ''}] ${rec.label ?? ''}`;
    });
    lines.push(`Keys: ${(cfg.keys as string[]).join(', ')}  |  Chambers: ${chs.join(' | ')}`);
  }
  if (Array.isArray(cfg.switches) && cfg.switches.length > 0) {
    const sws = cfg.switches.map((s) => {
      const rec = s as Record<string, unknown>;
      return `${rec.id}: ${rec.label ?? ''}`;
    });
    lines.push(`Switches: ${sws.join(' | ')}`);
  }
  if (Array.isArray(cfg.weights) && cfg.weights.length > 0) {
    lines.push(`Weights to Balance: [${(cfg.weights as number[]).join(', ')}]`);
  }
  if (Array.isArray(cfg.grid) && cfg.grid.length > 0 && typeof cfg.grid[0] === 'string') {
    lines.push(`Maze Grid:\n${(cfg.grid as string[]).map((r) => `  ${r}`).join('\n')}`);
  }
  if (Array.isArray(cfg.sections) && cfg.sections.length > 0) {
    const secs = cfg.sections.map((s, idx) => {
      const rec = s as Record<string, unknown>;
      return `  Part ${idx + 1}: ${rec.label ?? ''} - ${rec.description ?? ''}`;
    });
    lines.push(`Multi-Part Protocol:\n${secs.join('\n')}`);
  }

  return lines;
}

function formatValidationAnswer(rule: ValidationRule): string {
  switch (rule.type) {
    case 'EXACT_STRING':
      return `${rule.expected}${rule.caseInsensitive ? ' (case-insensitive)' : ''}`;
    case 'EXACT_NUMBER':
      return `${rule.expected}${rule.tolerance ? ` (+/- ${rule.tolerance})` : ''}`;
    case 'NUMBER_LIST':
      return `[${rule.expected.join(', ')}]`;
    case 'ORDERED_LIST':
      return rule.expected.join(' -> ');
    case 'UNORDERED_SET':
      return `{ ${rule.expected.join(', ')} } (any order)`;
    case 'MAP_EXACT':
      return Object.entries(rule.expected)
        .map(([k, v]) => `${k} -> ${v}`)
        .join(' | ');
    case 'ANY_OF_MAPS':
      return rule.expectedList
        .map((m, idx) => {
          const pairs = Object.entries(m)
            .map(([k, v]) => `${k}=${String(v)}`)
            .join(', ');
          return rule.expectedList.length > 1 ? `Option ${idx + 1}: { ${pairs} }` : `{ ${pairs} }`;
        })
        .join('  OR  ');
    case 'BALANCE_SCALE':
      return `Equal left & right pan weight sum using weights [${rule.weights.join(', ')}] (target each side = ${rule.weights.reduce((a, b) => a + b, 0) / 2})`;
    case 'MAZE_GRID':
      return `Valid orthogonal path from S to G avoiding '#' walls on ${rule.grid.length}x${rule.grid[0]?.length ?? 0} grid`;
    case 'ROTATING_PIPE_GRID':
      return `Continuous pipe flow from [${rule.start.join(',')}] to [${rule.goal.join(',')}] on ${rule.rows}x${rule.cols} grid`;
    case 'RHYTHM_PATTERN':
      return `Beats: ${rule.expectedBeats.map((b, i) => `#${i + 1}[${b.join('+')}]`).join(' ')} (min accuracy ${Math.round(rule.minAccuracy * 100)}%)`;
    case 'PYTHON_PATCH': {
      const parts = [`Pattern: ${rule.requiredPattern}`];
      if (rule.mustContainAll?.length) parts.push(`Must include: ${rule.mustContainAll.join(', ')}`);
      if (rule.forbiddenSubstrings?.length) parts.push(`Forbidden: ${rule.forbiddenSubstrings.join(', ')}`);
      return parts.join(' | ');
    }
    case 'FINAL_PROTOCOL_3_PART':
      return `Part 1: ${rule.part1} | Part 2: ${rule.part2} | Part 3: ${rule.part3} | Combined: ${rule.combined}`;
    default:
      return JSON.stringify(rule);
  }
}

export async function generateAllQuestionsPdfBuffer(options?: {
  includeAnswers?: boolean;
  setNumber?: number | 'ALL';
}): Promise<Buffer> {
  const includeAnswers = options?.includeAnswers !== false;
  const isAllSets = options?.setNumber === 'ALL';
  const activeSets: number[] = isAllSets
    ? Array.from({ length: TOTAL_QUESTION_SETS }, (_, i) => i + 1)
    : [normalizeQuestionSet(options?.setNumber ?? 1)];
  const totalQuestionCount = activeSets.length * 100;
  const setLabelShort = isAllSets
    ? 'ALL 5 SETS (500 QUESTIONS)'
    : `SET ${activeSets[0]} (${QUESTION_SET_METAS[activeSets[0] - 1]?.label ?? 'STANDARD'})`;

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 52, bottom: 52, left: 46, right: 46 },
      bufferPages: true,
      info: {
        Title: includeAnswers
          ? `CHRONOSPHERE: ZERO HOUR - ${setLabelShort} & Official Answer Key`
          : `CHRONOSPHERE: ZERO HOUR - ${setLabelShort} Booklet`,
        Author: 'Macro Vision Academy, Burhanpur - MVA Chronosphere',
        Subject: `Official Competition Bank - ${setLabelShort}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - doc.page.margins.left - doc.page.margins.right;
    const leftX = doc.page.margins.left;

    const ensureSpace = (neededHeight: number) => {
      const bottomLimit = doc.page.height - doc.page.margins.bottom - 18;
      if (doc.y + neededHeight > bottomLimit) {
        doc.addPage();
      }
    };

    /* ========================================================================
     * COVER / TITLE PAGE
     * ====================================================================== */
    doc.save();
    doc.rect(0, 0, pageWidth, 175).fill('#070D19');
    doc.rect(0, 175, pageWidth, 4).fill('#00C2D9');

    doc
      .fillColor('#00E5FF')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('MACRO VISION ACADEMY, BURHANPUR  |  MVA CHRONOSPHERE', leftX, 34, {
        characterSpacing: 1.5,
      });

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(28)
      .text('CHRONOSPHERE: ZERO HOUR', leftX, 58);

    doc
      .fillColor('#00FF9D')
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .text(
        includeAnswers
          ? `${setLabelShort} - MASTER BANK & OFFICIAL ANSWER KEY`
          : `${setLabelShort} - COMPETITION QUESTIONS BOOKLET`,
        leftX,
        98
      );

    doc
      .fillColor('#B6C6DC')
      .font('Helvetica')
      .fontSize(10)
      .text(
        `Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC  |  Total Challenges: ${totalQuestionCount}  |  5 Sectors per Set  |  20 Obstacles`,
        leftX,
        130
      );

    if (includeAnswers) {
      doc
        .fillColor('#FF6B8E')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('CONFIDENTIAL - ADMINISTRATOR / ORGANIZER COPY ONLY (CONTAINS PRIVATE VALIDATION KEYS)', leftX, 150);
    }
    doc.restore();

    doc.y = 205;

    const firstSetChallenges = getChallengesForSet(activeSets[0]);

    // Overview Summary Table
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(isAllSets ? '5-SET COMPETITION BANK OVERVIEW (500 QUESTIONS)' : `COMPETITION STRUCTURE OVERVIEW - ${setLabelShort}`, leftX, doc.y);
    doc.moveDown(0.5);

    if (isAllSets) {
      for (const meta of QUESTION_SET_METAS) {
        const boxY = doc.y;
        doc
          .save()
          .roundedRect(leftX, boxY, contentWidth, 38, 4)
          .fill('#F1F5F9')
          .stroke('#CBD5E1')
          .restore();

        doc
          .fillColor('#0284C7')
          .font('Helvetica-Bold')
          .fontSize(10)
          .text(`SET 0${meta.setNumber} - ${meta.label}`, leftX + 12, boxY + 8);
        doc
          .fillColor('#334155')
          .font('Helvetica')
          .fontSize(9)
          .text(
            sanitizePdfText(
              `100 Stations (Q01 - Q100)  |  Final Protocol Code: ${meta.protocolFragments.combined}  |  Parts: ${meta.protocolFragments.part1} / ${meta.protocolFragments.part2} / ${meta.protocolFragments.part3}`
            ),
            leftX + 12,
            boxY + 22,
            { width: contentWidth - 24 }
          );
        doc.y = boxY + 46;
      }
    } else {
      for (let ch = 1; ch <= 5; ch++) {
        const sec = SECTOR_TITLES[ch];
        const chList = firstSetChallenges.filter((c) => c.chapterNumber === ch);
        const easy = chList.filter((c) => c.difficulty === 'EASY').length;
        const med = chList.filter((c) => c.difficulty === 'MEDIUM').length;
        const hard = chList.filter((c) => c.difficulty === 'HARD').length;

        const boxY = doc.y;
        doc
          .save()
          .roundedRect(leftX, boxY, contentWidth, 38, 4)
          .fill('#F1F5F9')
          .stroke('#CBD5E1')
          .restore();

        doc
          .fillColor('#0284C7')
          .font('Helvetica-Bold')
          .fontSize(10)
          .text(`${sec.code} - ${sec.name}`, leftX + 12, boxY + 8);
        doc
          .fillColor('#334155')
          .font('Helvetica')
          .fontSize(9)
          .text(
            `${sec.range} (${chList.length} Questions)  |  Difficulty Mix: ${easy} Easy, ${med} Medium, ${hard} Hard`,
            leftX + 12,
            boxY + 22
          );

        doc.y = boxY + 46;
      }
    }

    // Category Breakdown
    doc.moveDown(0.6);
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('QUESTION CATEGORIES PER 100-STATION SET', leftX, doc.y);
    doc.moveDown(0.35);

    const catCounts = new Map<string, number>();
    for (const q of firstSetChallenges) {
      catCounts.set(q.category, (catCounts.get(q.category) ?? 0) + 1);
    }
    const catSummary = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat, count]) => `${cat.replace(/_/g, ' ')}: ${count}`)
      .join('   |   ');

    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(9.5)
      .text(sanitizePdfText(catSummary), leftX, doc.y, { width: contentWidth, lineGap: 3 });

    /* ========================================================================
     * QUESTIONS BY SET & SECTOR
     * ====================================================================== */
    const renderQuestion = (q: ServerChallengeDef, setNum: number) => {
      ensureSpace(145);

      const cardTop = doc.y;
      const diffColor =
        q.difficulty === 'HARD' ? '#DC2626' : q.difficulty === 'MEDIUM' ? '#D97706' : '#059669';

      // Header bar for question
      doc.save();
      doc.roundedRect(leftX, cardTop, contentWidth, 24, 3).fill('#0F172A');
      doc.rect(leftX, cardTop, 4, 24).fill('#00C2D9');

      doc
        .fillColor('#00E5FF')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(`S${setNum}-${q.id}`, leftX + 10, cardTop + 6, { continued: true });

      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(`  -  ${sanitizePdfText(q.title)}`, { width: contentWidth - 190 });

      doc
        .fillColor(diffColor)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(
          `${q.difficulty}  |  ${q.category.replace(/_/g, ' ')}`,
          leftX + contentWidth - 175,
          cardTop + 7,
          { width: 168, align: 'right' }
        );
      doc.restore();

      doc.y = cardTop + 30;

      // Meta sub-line
      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          sanitizePdfText(
            `Chapter 0${q.chapterNumber}  |  Obstacle ${q.obstacleNumber}: ${q.obstacleTitle}  |  Est. ${q.estimatedSeconds}s`
          ),
          leftX + 4,
          doc.y,
          { width: contentWidth - 8 }
        );
      doc.moveDown(0.35);

      // Instructions
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('Instructions:', leftX + 4, doc.y);
      doc
        .fillColor('#1E293B')
        .font('Helvetica')
        .fontSize(9.5)
        .text(sanitizePdfText(q.instructions), leftX + 4, doc.y + 1, {
          width: contentWidth - 8,
          lineGap: 2,
        });
      doc.moveDown(0.4);

      // Evidence Assets (skip generic syntax ref duplicate clutter unless informative)
      const assets = (q.evidenceAssets || []).filter((a) => a.id !== 'python-ref');
      if (assets.length > 0) {
        for (const ev of assets) {
          ensureSpace(46);
          const evTitle = sanitizePdfText(`[${ev.type}] ${ev.title}`);
          const evBody = sanitizePdfText(ev.content);

          doc
            .fillColor('#0369A1')
            .font('Helvetica-Bold')
            .fontSize(8.5)
            .text(evTitle, leftX + 8, doc.y, { width: contentWidth - 16 });

          const bodyH = doc.font('Courier').fontSize(8.2).heightOfString(evBody, {
            width: contentWidth - 22,
            lineGap: 1.5,
          });
          ensureSpace(Math.min(bodyH + 14, 180));
          const boxY = doc.y + 2;
          doc
            .save()
            .rect(leftX + 8, boxY, contentWidth - 16, bodyH + 10)
            .fill('#F8FAFC')
            .stroke('#E2E8F0')
            .restore();

          doc
            .fillColor('#0F172A')
            .font('Courier')
            .fontSize(8.2)
            .text(evBody, leftX + 14, boxY + 5, {
              width: contentWidth - 28,
              lineGap: 1.5,
            });
          doc.y = boxY + bodyH + 14;
        }
      }

      // Interactive Config Details (Prompt, Options, Starter Code, etc.)
      const cfgLines = summarizeInteractiveConfig(q.interactiveConfig as Record<string, unknown>);
      if (cfgLines.length > 0) {
        const cfgText = sanitizePdfText(cfgLines.join('\n'));
        const cfgH = doc.font('Courier').fontSize(8.2).heightOfString(cfgText, {
          width: contentWidth - 20,
          lineGap: 1.5,
        });
        ensureSpace(Math.min(cfgH + 22, 160));
        doc
          .fillColor('#334155')
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text('Station Console Input / Choices:', leftX + 8, doc.y);
        doc
          .fillColor('#1E293B')
          .font('Courier')
          .fontSize(8.2)
          .text(cfgText, leftX + 12, doc.y + 2, {
            width: contentWidth - 20,
            lineGap: 1.5,
          });
        doc.moveDown(0.35);
      }

      // Official Answer Key (Admin Master Copy Only)
      if (includeAnswers) {
        const ansText = sanitizePdfText(`OFFICIAL ANSWER (${q.validationRule.type}): ${formatSetAnswer(q.validationRule)}`);
        const ansH = doc.font('Helvetica-Bold').fontSize(8.8).heightOfString(ansText, {
          width: contentWidth - 22,
          lineGap: 1.5,
        });
        ensureSpace(ansH + 18);
        const ansY = doc.y + 2;
        doc
          .save()
          .roundedRect(leftX + 4, ansY, contentWidth - 8, ansH + 10, 3)
          .fill('#ECFDF5')
          .stroke('#10B981')
          .restore();

        doc
          .fillColor('#065F46')
          .font('Helvetica-Bold')
          .fontSize(8.8)
          .text(ansText, leftX + 12, ansY + 5, {
            width: contentWidth - 24,
            lineGap: 1.5,
          });
        doc.y = ansY + ansH + 16;
      } else {
        doc.moveDown(0.45);
      }

      // Thin separator
      doc
        .save()
        .moveTo(leftX, doc.y)
        .lineTo(leftX + contentWidth, doc.y)
        .lineWidth(0.5)
        .stroke('#CBD5E1')
        .restore();
      doc.y += 10;
    };

    for (const setNum of activeSets) {
      const setMeta = QUESTION_SET_METAS[setNum - 1];
      const setChallenges = getChallengesForSet(setNum);

      for (let ch = 1; ch <= 5; ch++) {
        doc.addPage();
        const sec = SECTOR_TITLES[ch];

        // Full-width Sector Banner
        const banY = doc.y;
        doc.save();
        doc.roundedRect(leftX, banY, contentWidth, 42, 4).fill('#070D19');
        doc.rect(leftX, banY + 39, contentWidth, 3).fill('#00C2D9');
        doc
          .fillColor('#00E5FF')
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(
            `SET 0${setNum} (${setMeta?.label ?? 'STANDARD'})  |  ${sec.code}  |  ${sec.range}`,
            leftX + 14,
            banY + 8
          );
        doc
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(15)
          .text(sec.name, leftX + 14, banY + 21);
        doc.restore();
        doc.y = banY + 54;

        const chQuestions = setChallenges.filter((c) => c.chapterNumber === ch);
        for (const q of chQuestions) {
          renderQuestion(q, setNum);
        }
      }
    }

    /* ========================================================================
     * PAGE HEADERS & FOOTERS ON ALL PAGES
     * ====================================================================== */
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - 34;

      doc
        .save()
        .moveTo(leftX, footerY - 6)
        .lineTo(leftX + contentWidth, footerY - 6)
        .lineWidth(0.5)
        .stroke('#CBD5E1')
        .restore();

      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8)
        .text(
          includeAnswers
            ? `CHRONOSPHERE: ZERO HOUR - ${setLabelShort} Master Answer Key (Admin Confidential)`
            : `CHRONOSPHERE: ZERO HOUR - ${setLabelShort} Competition Booklet`,
          leftX,
          footerY,
          { lineBreak: false }
        );

      doc
        .fillColor('#475569')
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(`Page ${i + 1} of ${range.count}`, leftX + contentWidth - 80, footerY, {
          width: 80,
          align: 'right',
          lineBreak: false,
        });

      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}

/**
 * Generates the Mock Practice Edition (Round 2) 20-Question PDF (M01 - M20)
 * across all 4 Mock Training Chambers. Supports both Questions-Only Booklet
 * and Admin Confidential Master Answer Key editions.
 */
export async function generateMockQuestionsPdfBuffer(options?: {
  includeAnswers?: boolean;
}): Promise<Buffer> {
  const includeAnswers = options?.includeAnswers !== false;

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 52, bottom: 52, left: 46, right: 46 },
      bufferPages: true,
      info: {
        Title: includeAnswers
          ? 'CHRONOSPHERE: ZERO HOUR - Mock Round 2 (20 Questions & Official Answer Key)'
          : 'CHRONOSPHERE: ZERO HOUR - Mock Round 2 Questions Booklet (M01-M20)',
        Author: 'Macro Vision Academy, Burhanpur - MVA Chronosphere',
        Subject: 'Mock Practice Arena Round 2 Bank (M01-M20)',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - doc.page.margins.left - doc.page.margins.right;
    const leftX = doc.page.margins.left;

    const ensureSpace = (neededHeight: number) => {
      const bottomLimit = doc.page.height - doc.page.margins.bottom - 18;
      if (doc.y + neededHeight > bottomLimit) {
        doc.addPage();
      }
    };

    /* ========================================================================
     * COVER / TITLE HEADER (AMBER MOCK ARENA THEME)
     * ====================================================================== */
    doc.save();
    doc.rect(0, 0, pageWidth, 178).fill('#0B0A07');
    doc.rect(0, 178, pageWidth, 4).fill('#F59E0B');

    doc
      .fillColor('#FCD34D')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('MACRO VISION ACADEMY, BURHANPUR  |  MVA CHRONOSPHERE  |  MOCK ARENA', leftX, 34, {
        characterSpacing: 1.4,
      });

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(26)
      .text('CHRONOSPHERE: MOCK ROUND 2', leftX, 58);

    doc
      .fillColor('#00FF9D')
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .text(
        includeAnswers
          ? `COMPLETE ${MOCK_SERVER_CHALLENGES.length}-QUESTION MOCK BANK & OFFICIAL ANSWER KEY (M01 - M20)`
          : `COMPLETE ${MOCK_SERVER_CHALLENGES.length}-QUESTION MOCK PRACTICE BOOKLET (M01 - M20)`,
        leftX,
        96
      );

    doc
      .fillColor('#D6CFC2')
      .font('Helvetica')
      .fontSize(9.5)
      .text(
        `Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC  |  Total Mock Stations: ${MOCK_SERVER_CHALLENGES.length}  |  4 Training Chambers  |  Zero Overlap with Official 100Q Bank`,
        leftX,
        128,
        { width: contentWidth }
      );

    if (includeAnswers) {
      doc
        .fillColor('#FF6B8E')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('CONFIDENTIAL - ADMINISTRATOR / ORGANIZER COPY ONLY (CONTAINS PRIVATE VALIDATION KEYS)', leftX, 152);
    }
    doc.restore();

    doc.y = 206;

    // Chamber Structure Overview
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text('MOCK ARENA TRAINING CHAMBER OVERVIEW', leftX, doc.y);
    doc.moveDown(0.5);

    for (let ch = 1; ch <= 4; ch++) {
      const chamber = MOCK_CHAMBER_TITLES[ch];
      const chList = MOCK_SERVER_CHALLENGES.filter((c) => c.obstacleNumber === ch);
      const easy = chList.filter((c) => c.difficulty === 'EASY').length;
      const med = chList.filter((c) => c.difficulty === 'MEDIUM').length;
      const hard = chList.filter((c) => c.difficulty === 'HARD').length;

      const boxY = doc.y;
      doc
        .save()
        .roundedRect(leftX, boxY, contentWidth, 38, 4)
        .fill('#FFFBEB')
        .stroke('#FDE68A')
        .restore();

      doc
        .fillColor('#B45309')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`${chamber.code} - ${chamber.name}`, leftX + 12, boxY + 8);
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(9)
        .text(
          `${chamber.range} (${chList.length} Questions)  |  Difficulty Mix: ${easy} Easy, ${med} Medium, ${hard} Hard`,
          leftX + 12,
          boxY + 22
        );

      doc.y = boxY + 46;
    }

    // Category Breakdown
    doc.moveDown(0.6);
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(`PUZZLE ENGINES ACROSS ALL ${MOCK_SERVER_CHALLENGES.length} MOCK STATIONS`, leftX, doc.y);
    doc.moveDown(0.35);

    const catCounts = new Map<string, number>();
    for (const q of MOCK_SERVER_CHALLENGES) {
      catCounts.set(q.category, (catCounts.get(q.category) ?? 0) + 1);
    }
    const catSummary = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat, count]) => `${cat.replace(/_/g, ' ')}: ${count}`)
      .join('   |   ');

    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(9.5)
      .text(sanitizePdfText(catSummary), leftX, doc.y, { width: contentWidth, lineGap: 3 });

    /* ========================================================================
     * ALL 20 MOCK QUESTIONS BY TRAINING CHAMBER
     * ====================================================================== */
    const renderMockQuestion = (q: ServerChallengeDef) => {
      ensureSpace(145);

      const cardTop = doc.y;
      const diffColor =
        q.difficulty === 'HARD' ? '#DC2626' : q.difficulty === 'MEDIUM' ? '#D97706' : '#059669';

      doc.save();
      doc.roundedRect(leftX, cardTop, contentWidth, 24, 3).fill('#111827');
      doc.rect(leftX, cardTop, 4, 24).fill('#F59E0B');

      doc
        .fillColor('#FCD34D')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(q.id, leftX + 10, cardTop + 6, { continued: true });

      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(`  -  ${sanitizePdfText(q.title)}`, { width: contentWidth - 190 });

      doc
        .fillColor(diffColor)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(
          `${q.difficulty}  |  ${q.category.replace(/_/g, ' ')}`,
          leftX + contentWidth - 175,
          cardTop + 7,
          { width: 168, align: 'right' }
        );
      doc.restore();

      doc.y = cardTop + 30;

      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          sanitizePdfText(
            `Chamber 0${q.obstacleNumber}: ${q.obstacleTitle}  |  Station #${q.orderIndex} of ${MOCK_SERVER_CHALLENGES.length}  |  Est. ${q.estimatedSeconds}s`
          ),
          leftX + 4,
          doc.y,
          { width: contentWidth - 8 }
        );
      doc.moveDown(0.35);

      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('Instructions:', leftX + 4, doc.y);
      doc
        .fillColor('#1E293B')
        .font('Helvetica')
        .fontSize(9.5)
        .text(sanitizePdfText(q.instructions), leftX + 4, doc.y + 1, {
          width: contentWidth - 8,
          lineGap: 2,
        });
      doc.moveDown(0.4);

      const assets = (q.evidenceAssets || []).filter((a) => a.id !== 'python-ref');
      if (assets.length > 0) {
        for (const ev of assets) {
          ensureSpace(46);
          const evTitle = sanitizePdfText(`[${ev.type}] ${ev.title}`);
          const evBody = sanitizePdfText(ev.content);

          doc
            .fillColor('#B45309')
            .font('Helvetica-Bold')
            .fontSize(8.5)
            .text(evTitle, leftX + 8, doc.y, { width: contentWidth - 16 });

          const bodyH = doc.font('Courier').fontSize(8.2).heightOfString(evBody, {
            width: contentWidth - 22,
            lineGap: 1.5,
          });
          ensureSpace(Math.min(bodyH + 14, 180));
          const boxY = doc.y + 2;
          doc
            .save()
            .rect(leftX + 8, boxY, contentWidth - 16, bodyH + 10)
            .fill('#F8FAFC')
            .stroke('#E2E8F0')
            .restore();

          doc
            .fillColor('#0F172A')
            .font('Courier')
            .fontSize(8.2)
            .text(evBody, leftX + 14, boxY + 5, {
              width: contentWidth - 28,
              lineGap: 1.5,
            });
          doc.y = boxY + bodyH + 14;
        }
      }

      const cfgLines = summarizeInteractiveConfig(q.interactiveConfig as Record<string, unknown>);
      if (cfgLines.length > 0) {
        const cfgText = sanitizePdfText(cfgLines.join('\n'));
        const cfgH = doc.font('Courier').fontSize(8.2).heightOfString(cfgText, {
          width: contentWidth - 20,
          lineGap: 1.5,
        });
        ensureSpace(Math.min(cfgH + 22, 160));
        doc
          .fillColor('#334155')
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text('Station Console Input / Choices:', leftX + 8, doc.y);
        doc
          .fillColor('#1E293B')
          .font('Courier')
          .fontSize(8.2)
          .text(cfgText, leftX + 12, doc.y + 2, {
            width: contentWidth - 20,
            lineGap: 1.5,
          });
        doc.moveDown(0.35);
      }

      if (includeAnswers) {
        const ansText = sanitizePdfText(
          `OFFICIAL MOCK ANSWER (${q.validationRule.type}): ${formatValidationAnswer(q.validationRule)}`
        );
        const ansH = doc.font('Helvetica-Bold').fontSize(8.8).heightOfString(ansText, {
          width: contentWidth - 22,
          lineGap: 1.5,
        });
        ensureSpace(ansH + 18);
        const ansY = doc.y + 2;
        doc
          .save()
          .roundedRect(leftX + 4, ansY, contentWidth - 8, ansH + 10, 3)
          .fill('#ECFDF5')
          .stroke('#10B981')
          .restore();

        doc
          .fillColor('#065F46')
          .font('Helvetica-Bold')
          .fontSize(8.8)
          .text(ansText, leftX + 12, ansY + 5, {
            width: contentWidth - 24,
            lineGap: 1.5,
          });
        doc.y = ansY + ansH + 16;
      } else {
        doc.moveDown(0.45);
      }

      doc
        .save()
        .moveTo(leftX, doc.y)
        .lineTo(leftX + contentWidth, doc.y)
        .lineWidth(0.5)
        .stroke('#CBD5E1')
        .restore();
      doc.y += 10;
    };

    for (let ch = 1; ch <= 4; ch++) {
      doc.addPage();
      const chamber = MOCK_CHAMBER_TITLES[ch];

      const banY = doc.y;
      doc.save();
      doc.roundedRect(leftX, banY, contentWidth, 42, 4).fill('#111318');
      doc.rect(leftX, banY + 39, contentWidth, 3).fill('#F59E0B');
      doc
        .fillColor('#FCD34D')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`${chamber.code}  |  ${chamber.range}`, leftX + 14, banY + 8);
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(15)
        .text(chamber.name, leftX + 14, banY + 21);
      doc.restore();
      doc.y = banY + 54;

      const chQuestions = MOCK_SERVER_CHALLENGES.filter((c) => c.obstacleNumber === ch);
      for (const q of chQuestions) {
        renderMockQuestion(q);
      }
    }

    /* ========================================================================
     * PAGE FOOTERS ON ALL PAGES
     * ====================================================================== */
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - 34;

      doc
        .save()
        .moveTo(leftX, footerY - 6)
        .lineTo(leftX + contentWidth, footerY - 6)
        .lineWidth(0.5)
        .stroke('#CBD5E1')
        .restore();

      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8)
        .text(
          includeAnswers
            ? 'CHRONOSPHERE: ZERO HOUR - Mock Round 2 (20-Question Master Answer Key - Admin Confidential)'
            : 'CHRONOSPHERE: ZERO HOUR - Mock Round 2 (20-Question Practice Booklet)',
          leftX,
          footerY,
          { lineBreak: false }
        );

      doc
        .fillColor('#475569')
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(`Page ${i + 1} of ${range.count}`, leftX + contentWidth - 80, footerY, {
          width: 80,
          align: 'right',
          lineBreak: false,
        });

      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}

