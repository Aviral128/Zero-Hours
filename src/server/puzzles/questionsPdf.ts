/**
 * SERVER-ONLY WHOLE-PAGE ILLUSTRATED PDF GENERATOR
 * Generates dedicated 1-Question-Per-Whole-A4-Page booklets & Master Answer Keys
 * for all 5 Official Sets (500 Questions) and Mock Round 2 (20 Questions).
 *
 * Every question page includes:
 *  1. Cyber-facility station header with Set, Question ID, Title, Difficulty & Rules
 *  2. Full-width Chronosphere Station Console Visual Image (with solved visual overlay
 *     when `includeAnswers` is enabled)
 *  3. Complete written question instructions, evidence logs, and station choices (Text)
 *  4. Explicit Written Official Answer Key card (Text) matching the visual solution above
 *
 * Never import this module from client-side bundles.
 */
import PDFDocument from 'pdfkit';
import { MOCK_SERVER_CHALLENGES } from './mockCatalog.ts';
import {
  getChallengesForSet,
  normalizeQuestionSet,
  QUESTION_SET_METAS,
  TOTAL_QUESTION_SETS,
} from './questionSets.ts';
import type { ServerChallengeDef } from './catalogShared.ts';
import {
  buildRichTextAnswer,
  drawStationVisualScreen,
  sanitizePdfText,
} from './questionVisualRenderer.ts';
import { isSingleAttemptChoiceChallenge } from '../../shared/challengeRules.ts';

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

function summarizeInteractiveConfigText(cfg: Record<string, unknown> | undefined): string[] {
  if (!cfg || typeof cfg !== 'object') return [];
  const lines: string[] = [];

  if (typeof cfg.prompt === 'string' && cfg.prompt.trim()) {
    lines.push(`Prompt: ${cfg.prompt.trim()}`);
  }
  if (typeof cfg.objective === 'string' && cfg.objective.trim()) {
    lines.push(`Objective: ${cfg.objective.trim()}`);
  }
  if (typeof cfg.question === 'string' && cfg.question.trim()) {
    lines.push(`Query: ${cfg.question.trim()}`);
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
      return `${rec.label ?? ''}: ${rec.value ?? ''}`;
    });
    lines.push(`Readings: ${rds.join(' | ')}`);
  }
  if (Array.isArray(cfg.telemetry) && cfg.telemetry.length > 0) {
    const tels = cfg.telemetry.map((t) => {
      const rec = t as Record<string, unknown>;
      return `${rec.label ?? ''}: ${rec.value ?? ''}`;
    });
    lines.push(`Telemetry: ${tels.join(' | ')}`);
  }
  if (Array.isArray(cfg.modules) && cfg.modules.length > 0) {
    const mods = cfg.modules.map((m) => {
      const rec = m as Record<string, unknown>;
      return `[${rec.id ?? ''}] ${rec.label ?? ''}`;
    });
    lines.push(`Modules: ${mods.join(' | ')}`);
  }
  if (typeof cfg.initialCode === 'string' && cfg.initialCode.trim()) {
    lines.push(`Python Code:\n${cfg.initialCode.trim()}`);
  } else if (typeof cfg.starterCode === 'string' && cfg.starterCode.trim()) {
    lines.push(`Starter Code:\n${cfg.starterCode.trim()}`);
  }
  if (Array.isArray(cfg.sequence) && cfg.sequence.length > 0) {
    lines.push(`Sequence: ${cfg.sequence.join(' -> ')}${cfg.unit ? ` (${String(cfg.unit)})` : ''}`);
  }
  if (Array.isArray(cfg.options) && cfg.options.length > 0) {
    const opts = cfg.options.map((o, i) => {
      if (typeof o === 'string') return `${i + 1}. ${o}`;
      const rec = o as Record<string, unknown>;
      return `[${rec.id ?? rec.value ?? i + 1}] ${rec.label ?? rec.text ?? ''}`;
    });
    lines.push(`Options: ${opts.join('  |  ')}`);
  }
  if (Array.isArray(cfg.tokens) && cfg.tokens.length > 0) {
    const toks = cfg.tokens.map((t) => {
      const rec = t as Record<string, unknown>;
      return `[${rec.id ?? ''}] ${rec.label ?? ''}`;
    });
    lines.push(`Tokens: ${toks.join(' | ')}`);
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
            .join('; ')
        : '';
      return `${rec.label}: ${comps}`;
    });
    lines.push(`Containers:\n${conts.join('\n')}`);
  }
  if (Array.isArray(cfg.items) && cfg.items.length > 0) {
    const items = cfg.items.map((it) => {
      if (typeof it === 'string') return it;
      const rec = it as Record<string, unknown>;
      return `[${rec.id ?? ''}] ${rec.label ?? rec.title ?? ''}`;
    });
    lines.push(`Items: ${items.join(' | ')}`);
  }
  if (Array.isArray(cfg.sources) && cfg.sources.length > 0) {
    const srcs = cfg.sources.map((w) => {
      const rec = w as Record<string, unknown>;
      return `[${rec.id ?? ''}] ${rec.label ?? ''}`;
    });
    lines.push(`Sources: ${srcs.join(' | ')}`);
  }
  if (Array.isArray(cfg.targets) && cfg.targets.length > 0) {
    const tgts = cfg.targets.map((s) => {
      const rec = s as Record<string, unknown>;
      return `[${rec.id ?? ''}] ${rec.label ?? ''}`;
    });
    lines.push(`Targets: ${tgts.join(' | ')}`);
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
      return `[${rec.id}] ${rec.label ?? ''}`;
    });
    lines.push(`Switches: ${sws.join(' | ')}`);
  }
  if (Array.isArray(cfg.weights) && cfg.weights.length > 0) {
    lines.push(`Weights: [${(cfg.weights as number[]).join(', ')}]`);
  }
  if (Array.isArray(cfg.sections) && cfg.sections.length > 0) {
    const secs = cfg.sections.map((s, idx) => {
      const rec = s as Record<string, unknown>;
      return `Part ${idx + 1}: ${rec.label ?? ''} (${rec.description ?? ''})`;
    });
    lines.push(`Protocol Parts: ${secs.join(' | ')}`);
  }

  return lines;
}

/**
 * Renders ONE dedicated whole A4 page for a single question:
 *  - Header banner (Set/ID, Title, Difficulty, Sector/Chamber)
 *  - Large visual Station Screen Image (with visual solution overlay if includeAnswers)
 *  - Complete written text briefing, evidence clues, and console options
 *  - Prominent Written Answer Key card (if includeAnswers)
 *
 * Strictly stays inside single-page coordinates (y <= 804) so PDFKit never spawns
 * accidental overflow pages.
 */
function renderWholePageQuestion(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  params: {
    includeAnswers: boolean;
    accentHex: string;
    badgePrefix: string;
    setLabel: string;
    locationLine: string;
    isMock?: boolean;
  }
) {
  doc.addPage();
  const pageWidth = doc.page.width; // 595.28
  const leftX = 34;
  const contentWidth = pageWidth - leftX * 2; // 527.28
  const { includeAnswers, accentHex, badgePrefix, setLabel, locationLine, isMock } = params;
  const isSingleAttempt = isSingleAttemptChoiceChallenge(q);

  const diffColor =
    q.difficulty === 'HARD' ? '#F87171' : q.difficulty === 'MEDIUM' ? '#FBBF24' : '#34D399';

  /* --------------------------------------------------------------------------
   * 1. TOP CYBER-FACILITY STATION HEADER (y = 24 .. 78)
   * ------------------------------------------------------------------------ */
  const hdrY = 24;
  const hdrH = 54;
  doc.save();
  doc.roundedRect(leftX, hdrY, contentWidth, hdrH, 6).fill(isMock ? '#14110B' : '#070D19');
  doc.rect(leftX, hdrY, 5, hdrH).fill(accentHex);

  // Station ID pill
  const idBadgeText = `${badgePrefix}-${q.id}`;
  doc.roundedRect(leftX + 13, hdrY + 9, 64, 18, 3).fill('#10233D').stroke(accentHex);
  doc
    .fillColor(accentHex)
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text(idBadgeText, leftX + 13, hdrY + 13.5, { width: 64, align: 'center', lineBreak: false });

  // Title
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(12.5)
    .text(sanitizePdfText(q.title), leftX + 86, hdrY + 11.5, {
      width: contentWidth - 268,
      height: 18,
      ellipsis: true,
    });

  // Right Difficulty & Category Pill
  doc
    .fillColor(diffColor)
    .font('Helvetica-Bold')
    .fontSize(8.2)
    .text(
      `${q.difficulty}  |  ${q.category.replace(/_/g, ' ')}`,
      leftX + contentWidth - 178,
      hdrY + 12,
      { width: 168, align: 'right', lineBreak: false }
    );

  // Sub-line: Location, Order, Est Time, Single-Attempt Flag
  doc
    .fillColor('#94A3B8')
    .font('Helvetica')
    .fontSize(8)
    .text(
      sanitizePdfText(
        `${locationLine}  |  Est. ${q.estimatedSeconds}s${isSingleAttempt ? '  |  SINGLE ATTEMPT ONLY' : ''}`
      ),
      leftX + 14,
      hdrY + 35,
      { width: contentWidth - 26, lineBreak: false, ellipsis: true }
    );
  doc.restore();

  /* --------------------------------------------------------------------------
   * 2. WHOLE-WIDTH STATION CONSOLE IMAGE (y = 86 .. 398, height = 312 pt!)
   * ------------------------------------------------------------------------ */
  const visualY = 86;
  const visualH = 312;
  drawStationVisualScreen(
    doc,
    q,
    { x: leftX, y: visualY, w: contentWidth, h: visualH },
    { includeAnswers, accentHex, setLabel }
  );

  /* --------------------------------------------------------------------------
   * 3. WRITTEN QUESTION TEXT, EVIDENCE & CONSOLE DATA (y = 408 .. 714 or 798)
   * ------------------------------------------------------------------------ */
  const textTop = visualY + visualH + 10; // 408
  const answerReserve = includeAnswers ? 92 : 0; // Bottom answer card y = 716 .. 800
  const textBottomLimit = 800 - answerReserve; // 708 (with answers) or 800 (booklet)
  const textAreaH = textBottomLimit - textTop; // 300 pt (with answers) or 392 pt (booklet)

  // Assemble clean full written text blocks
  const instructionsText = sanitizePdfText(q.instructions);
  const assets = (q.evidenceAssets || []).filter((a) => a.id !== 'python-ref');
  const evidenceBlocks = assets.map((ev) => ({
    title: sanitizePdfText(`[${ev.type}] ${ev.title}`),
    body: sanitizePdfText(ev.content),
  }));
  const cfgSummaryLines = summarizeInteractiveConfigText(q.interactiveConfig as Record<string, unknown>);
  const cfgText = cfgSummaryLines.length > 0 ? sanitizePdfText(cfgSummaryLines.join('\n')) : '';

  // Outer light card holding all written text neatly
  doc.save();
  doc.roundedRect(leftX, textTop, contentWidth, textAreaH, 6).fill('#F8FAFC').stroke('#CBD5E1');
  doc.roundedRect(leftX + 1, textTop + 1, contentWidth - 2, 18, 5).fill('#E2E8F0');
  doc.rect(leftX + 1, textTop + 13, contentWidth - 2, 6).fill('#E2E8F0');
  doc
    .fillColor('#0F172A')
    .font('Helvetica-Bold')
    .fontSize(7.8)
    .text('WRITTEN QUESTION TEXT, EVIDENCE LOGS & STATION DETAILS', leftX + 10, textTop + 5.5, {
      width: contentWidth - 20,
      lineBreak: false,
    });
  doc.restore();

  // Compute adaptive font size so 100% of instructions + evidence + config fit cleanly inside textAreaH
  const innerX = leftX + 10;
  const innerW = contentWidth - 20;
  const usableBodyH = textAreaH - 26;

  const measureBodyAtScale = (scale: number) => {
    const instrFont = 8.8 * scale;
    const labelFont = 7.8 * scale;
    const monoFont = 7.7 * scale;
    let total = 0;

    total += doc.font('Helvetica-Bold').fontSize(labelFont).heightOfString('Instructions:', { width: innerW }) + 2;
    total +=
      doc.font('Helvetica').fontSize(instrFont).heightOfString(instructionsText, { width: innerW, lineGap: 1.3 }) + 6;

    for (const ev of evidenceBlocks) {
      total += doc.font('Helvetica-Bold').fontSize(labelFont).heightOfString(ev.title, { width: innerW }) + 2;
      total +=
        doc.font('Courier').fontSize(monoFont).heightOfString(ev.body, { width: innerW - 12, lineGap: 1.2 }) + 12;
    }

    if (cfgText) {
      total += doc.font('Helvetica-Bold').fontSize(labelFont).heightOfString('Station Data:', { width: innerW }) + 2;
      total += doc.font('Courier').fontSize(monoFont).heightOfString(cfgText, { width: innerW - 8, lineGap: 1.2 }) + 6;
    }

    return { total, instrFont, labelFont, monoFont };
  };

  let chosen = measureBodyAtScale(1.0);
  for (const s of [0.92, 0.85, 0.78, 0.72, 0.66]) {
    if (chosen.total <= usableBodyH) break;
    chosen = measureBodyAtScale(s);
  }

  let curY = textTop + 24;
  const hardMaxY = textBottomLimit - 6;

  // Render Instructions
  doc
    .fillColor('#0369A1')
    .font('Helvetica-Bold')
    .fontSize(chosen.labelFont)
    .text('Instructions:', innerX, curY, { width: innerW, lineBreak: false });
  curY += chosen.labelFont + 3;

  const instrH = Math.min(
    hardMaxY - curY,
    doc.font('Helvetica').fontSize(chosen.instrFont).heightOfString(instructionsText, { width: innerW, lineGap: 1.3 })
  );
  if (instrH > 6) {
    doc
      .fillColor('#0F172A')
      .font('Helvetica')
      .fontSize(chosen.instrFont)
      .text(instructionsText, innerX, curY, { width: innerW, height: instrH + 2, lineGap: 1.3, ellipsis: true });
    curY += instrH + 6;
  }

  // Render Evidence Blocks
  for (const ev of evidenceBlocks) {
    if (curY + 18 >= hardMaxY) break;
    doc
      .fillColor(isMock ? '#B45309' : '#0369A1')
      .font('Helvetica-Bold')
      .fontSize(chosen.labelFont)
      .text(ev.title, innerX, curY, { width: innerW, lineBreak: false, ellipsis: true });
    curY += chosen.labelFont + 2.5;

    const rawH = doc.font('Courier').fontSize(chosen.monoFont).heightOfString(ev.body, {
      width: innerW - 12,
      lineGap: 1.2,
    });
    const availForBox = Math.max(12, hardMaxY - curY - 4);
    const drawH = Math.min(rawH, availForBox - 8);
    if (drawH > 6) {
      doc.save();
      doc.roundedRect(innerX, curY, innerW, drawH + 8, 3).fill('#FFFFFF').stroke('#CBD5E1');
      doc.restore();
      doc
        .fillColor('#1E293B')
        .font('Courier')
        .fontSize(chosen.monoFont)
        .text(ev.body, innerX + 6, curY + 4, {
          width: innerW - 12,
          height: drawH + 2,
          lineGap: 1.2,
          ellipsis: true,
        });
      curY += drawH + 12;
    }
  }

  // Render Station Console Text Details (Options, Modules, Code, Readings, etc.)
  if (cfgText && curY + 18 < hardMaxY) {
    doc
      .fillColor('#334155')
      .font('Helvetica-Bold')
      .fontSize(chosen.labelFont)
      .text('Station Console Input / Choices (Text Reference):', innerX, curY, { width: innerW, lineBreak: false });
    curY += chosen.labelFont + 2.5;

    const avail = Math.max(10, hardMaxY - curY);
    doc
      .fillColor('#1E293B')
      .font('Courier')
      .fontSize(chosen.monoFont)
      .text(cfgText, innerX + 4, curY, {
        width: innerW - 8,
        height: avail,
        lineGap: 1.2,
        ellipsis: true,
      });
  }

  /* --------------------------------------------------------------------------
   * 4. WRITTEN OFFICIAL ANSWER KEY CARD (y = 716 .. 800, height = 84 pt)
   * ------------------------------------------------------------------------ */
  if (includeAnswers) {
    const ansY = 716;
    const ansH = 84;
    const richAns = sanitizePdfText(buildRichTextAnswer(q));

    doc.save();
    doc.roundedRect(leftX, ansY, contentWidth, ansH, 6).fill('#ECFDF5').stroke('#10B981');
    doc.rect(leftX, ansY, 5, ansH).fill('#059669');
    doc.roundedRect(leftX + 5, ansY + 1, contentWidth - 6, 18, 4).fill('#D1FAE5');

    doc
      .fillColor('#065F46')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(
        `OFFICIAL ANSWER KEY (TEXT + VISUAL OVERLAY ABOVE)   |   VALIDATOR: ${q.validationRule.type}`,
        leftX + 13,
        ansY + 5.5,
        { width: contentWidth - 24, lineBreak: false, ellipsis: true }
      );

    // Choose readable font size that fits full answer inside ansH - 26
    let ansFont = 9.6;
    for (const candidate of [9.6, 8.8, 8.0, 7.3]) {
      ansFont = candidate;
      const hNeeded = doc.font('Courier-Bold').fontSize(candidate).heightOfString(richAns, {
        width: contentWidth - 26,
        lineGap: 1.5,
      });
      if (hNeeded <= ansH - 28) break;
    }

    doc
      .fillColor('#064E3B')
      .font('Courier-Bold')
      .fontSize(ansFont)
      .text(richAns, leftX + 13, ansY + 24, {
        width: contentWidth - 26,
        height: ansH - 28,
        lineGap: 1.5,
        ellipsis: true,
      });
    doc.restore();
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
      margins: { top: 26, bottom: 16, left: 34, right: 34 },
      bufferPages: true,
      info: {
        Title: includeAnswers
          ? `CHRONOSPHERE: ZERO HOUR - ${setLabelShort} Illustrated Whole-Page Master Key`
          : `CHRONOSPHERE: ZERO HOUR - ${setLabelShort} Illustrated Whole-Page Booklet`,
        Author: 'Macro Vision Academy, Burhanpur - MVA Chronosphere',
        Subject: `Official Whole-Page Illustrated Competition Bank - ${setLabelShort}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const leftX = 34;
    const contentWidth = pageWidth - leftX * 2;

    /* ========================================================================
     * COVER / TITLE PAGE (PAGE 1)
     * ====================================================================== */
    doc.save();
    doc.rect(0, 0, pageWidth, 190).fill('#070D19');
    doc.rect(0, 190, pageWidth, 4).fill('#00C2D9');

    doc
      .fillColor('#00E5FF')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('MACRO VISION ACADEMY, BURHANPUR  |  MVA CHRONOSPHERE', leftX, 34, {
        characterSpacing: 1.4,
      });

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(27)
      .text('CHRONOSPHERE: ZERO HOUR', leftX, 58);

    doc
      .fillColor('#00FF9D')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(
        includeAnswers
          ? `${setLabelShort} - WHOLE-PAGE VISUAL & TEXT MASTER ANSWER KEY`
          : `${setLabelShort} - WHOLE-PAGE VISUAL & TEXT QUESTION BOOKLET`,
        leftX,
        96,
        { width: contentWidth }
      );

    doc
      .fillColor('#CBD5E1')
      .font('Helvetica')
      .fontSize(9.5)
      .text(
        `Format: 1 Dedicated Whole A4 Page per Question (Full Station Image + Written Text${includeAnswers ? ' + Visual & Text Answer Key' : ''})`,
        leftX,
        122,
        { width: contentWidth }
      );

    doc
      .fillColor('#94A3B8')
      .font('Helvetica')
      .fontSize(9)
      .text(
        `Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC  |  Total Questions: ${totalQuestionCount}  |  5 Sectors per Set`,
        leftX,
        142,
        { width: contentWidth }
      );

    if (includeAnswers) {
      doc
        .fillColor('#FF6B8E')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('CONFIDENTIAL - ADMINISTRATOR / ORGANIZER COPY ONLY (CONTAINS VISUAL & TEXT ANSWER KEYS)', leftX, 164);
    }
    doc.restore();

    let curY = 214;
    const firstSetChallenges = getChallengesForSet(activeSets[0]);

    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(
        isAllSets ? '5-SET ILLUSTRATED COMPETITION BANK (500 WHOLE-PAGE QUESTIONS)' : `COMPETITION OVERVIEW - ${setLabelShort}`,
        leftX,
        curY
      );
    curY += 24;

    if (isAllSets) {
      for (const meta of QUESTION_SET_METAS) {
        doc
          .save()
          .roundedRect(leftX, curY, contentWidth, 42, 5)
          .fill('#F1F5F9')
          .stroke('#CBD5E1')
          .restore();

        doc
          .fillColor('#0284C7')
          .font('Helvetica-Bold')
          .fontSize(10.5)
          .text(`SET 0${meta.setNumber} - ${meta.label}`, leftX + 12, curY + 8);
        doc
          .fillColor('#334155')
          .font('Helvetica')
          .fontSize(8.8)
          .text(
            sanitizePdfText(
              includeAnswers
                ? `100 Whole-Page Illustrated Questions (Q01 - Q100)  |  Final Core Code: ${meta.protocolFragments.combined}  |  Fragments: ${meta.protocolFragments.part1} / ${meta.protocolFragments.part2} / ${meta.protocolFragments.part3}`
                : `100 Whole-Page Illustrated Questions (Q01 - Q100)  |  5 Sectors  |  20 Obstacles`
            ),
            leftX + 12,
            curY + 24,
            { width: contentWidth - 24 }
          );
        curY += 50;
      }
    } else {
      for (let ch = 1; ch <= 5; ch++) {
        const sec = SECTOR_TITLES[ch];
        const chList = firstSetChallenges.filter((c) => c.chapterNumber === ch);
        const easy = chList.filter((c) => c.difficulty === 'EASY').length;
        const med = chList.filter((c) => c.difficulty === 'MEDIUM').length;
        const hard = chList.filter((c) => c.difficulty === 'HARD').length;

        doc
          .save()
          .roundedRect(leftX, curY, contentWidth, 42, 5)
          .fill('#F1F5F9')
          .stroke('#CBD5E1')
          .restore();

        doc
          .fillColor('#0284C7')
          .font('Helvetica-Bold')
          .fontSize(10.5)
          .text(`${sec.code} - ${sec.name}`, leftX + 12, curY + 8);
        doc
          .fillColor('#334155')
          .font('Helvetica')
          .fontSize(9)
          .text(
            `${sec.range} (${chList.length} Whole-Page Illustrated Questions)  |  Mix: ${easy} Easy, ${med} Medium, ${hard} Hard`,
            leftX + 12,
            curY + 24
          );
        curY += 50;
      }
    }

    // Visual Legend / Features Box on Cover
    curY += 12;
    doc.save();
    doc.roundedRect(leftX, curY, contentWidth, 128, 6).fill('#0B1324').stroke('#00C2D9');
    doc
      .fillColor('#00E5FF')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('WHAT IS INCLUDED ON EVERY QUESTION PAGE (1 WHOLE PAGE = 1 QUESTION)', leftX + 14, curY + 12);

    const bullets = [
      '1. FULL STATION CONSOLE IMAGE: High-resolution diagram of the exact interactive puzzle (Mazes, Pipes, Wiring Cables, Balance Scales, Toggle Breakers, 4-Option Detective Boards, Telemetry Modules, Lockers, Keypads, Rhythm Tracks, Memory Pads, Python IDE, Math & Physics Gauges, Final Core Ring).',
      includeAnswers
        ? '2. VISUAL SOLUTION OVERLAY IN THE IMAGE: Every diagram highlights the exact solved answer in neon emerald (traced path, glowing flow pipes, connected wires, balanced pans, flipped switches, checked option/module/locker, filled code & numbers).'
        : '2. CLEAN STUDENT CONSOLE VIEW: Unsolved interactive visual diagrams ready for practice or print review without spoiling keys.',
      includeAnswers
        ? '3. COMPLETE TEXT + WRITTEN ANSWER KEY: Full written instructions, evidence logs, console options, AND an emerald Written Answer Key box below every image.'
        : '3. COMPLETE WRITTEN TEXT & EVIDENCE: Full written instructions, evidence logs, and all selectable console options below every image.',
    ];
    let by = curY + 32;
    for (const b of bullets) {
      doc
        .fillColor('#E2E8F0')
        .font('Helvetica')
        .fontSize(8.5)
        .text(b, leftX + 14, by, { width: contentWidth - 28, lineGap: 2 });
      by += 29;
    }
    doc.restore();

    // Category breakdown footer on cover
    curY += 144;
    const catCounts = new Map<string, number>();
    for (const q of firstSetChallenges) {
      catCounts.set(q.category, (catCounts.get(q.category) ?? 0) + 1);
    }
    const catSummary = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat, count]) => `${cat.replace(/_/g, ' ')}: ${count}`)
      .join('   |   ');

    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('PUZZLE ENGINE DISTRIBUTION PER 100-QUESTION SET', leftX, curY);
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8.8)
      .text(sanitizePdfText(catSummary), leftX, curY + 15, { width: contentWidth, lineGap: 2.5 });

    /* ========================================================================
     * WHOLE-PAGE ILLUSTRATED QUESTIONS (1 FULL PAGE PER QUESTION)
     * ====================================================================== */
    for (const setNum of activeSets) {
      const setMeta = QUESTION_SET_METAS[setNum - 1];
      const setChallenges = getChallengesForSet(setNum);

      // In All-500 mode, include a crisp full-page Set Divider Sheet before each 100-question set
      if (isAllSets) {
        doc.addPage();
        doc.save();
        doc.rect(0, 0, pageWidth, doc.page.height).fill('#070D19');
        doc.rect(0, 0, pageWidth, 6).fill('#00E5FF');
        doc.rect(0, doc.page.height - 6, pageWidth, 6).fill('#00FF9D');

        doc
          .fillColor('#00E5FF')
          .font('Helvetica-Bold')
          .fontSize(13)
          .text(`CHRONOSPHERE: ZERO HOUR  |  OFFICIAL VARIANT ${setNum} OF ${TOTAL_QUESTION_SETS}`, leftX, 220, {
            width: contentWidth,
            align: 'center',
            characterSpacing: 1.5,
          });
        doc
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(38)
          .text(`QUESTION SET 0${setNum}`, leftX, 252, { width: contentWidth, align: 'center' });
        doc
          .fillColor('#00FF9D')
          .font('Helvetica-Bold')
          .fontSize(18)
          .text(sanitizePdfText(setMeta?.label ?? 'STANDARD EDITION'), leftX, 304, {
            width: contentWidth,
            align: 'center',
          });

        doc.roundedRect(leftX + 55, 360, contentWidth - 110, 128, 8).fill('#0E172A').stroke('#1E3A5F');
        doc
          .fillColor('#CBD5E1')
          .font('Helvetica')
          .fontSize(10.5)
          .text(
            '100 Dedicated Whole-Page Illustrated Questions (Q01 - Q100)\n5 Sectors  |  20 Obstacles  |  Station Console Images + Full Text',
            leftX + 70,
            382,
            { width: contentWidth - 140, align: 'center', lineGap: 4 }
          );

        if (includeAnswers && setMeta) {
          doc
            .fillColor('#00FF9D')
            .font('Courier-Bold')
            .fontSize(12)
            .text(
              `FINAL CORE PROTOCOL CODE: ${setMeta.protocolFragments.combined}\n(Part 1: ${setMeta.protocolFragments.part1}  |  Part 2: ${setMeta.protocolFragments.part2}  |  Part 3: ${setMeta.protocolFragments.part3})`,
              leftX + 70,
              432,
              { width: contentWidth - 140, align: 'center', lineGap: 3 }
            );
        }
        doc.restore();
      }

      for (const q of setChallenges) {
        const sec = SECTOR_TITLES[q.chapterNumber] ?? { code: `SECTOR 0${q.chapterNumber}`, name: '', range: '' };
        renderWholePageQuestion(doc, q, {
          includeAnswers,
          accentHex: '#00C2D9',
          badgePrefix: `S${setNum}`,
          setLabel: `SET 0${setNum} (${setMeta?.label ?? 'STANDARD'})`,
          locationLine: `${sec.code} (${sec.name})  |  Obstacle ${q.obstacleNumber}: ${q.obstacleTitle}  |  Station #${q.orderIndex} of 100`,
        });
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
      const footerY = doc.page.height - 26;

      // Dark divider pages use lighter text
      const isDarkDivider = isAllSets && i > 0 && (i - 1) % 101 === 0;

      doc
        .save()
        .moveTo(leftX, footerY - 5)
        .lineTo(leftX + contentWidth, footerY - 5)
        .lineWidth(0.5)
        .stroke(isDarkDivider ? '#1E293B' : '#CBD5E1')
        .restore();

      doc
        .fillColor(isDarkDivider ? '#94A3B8' : '#64748B')
        .font('Helvetica')
        .fontSize(7.6)
        .text(
          includeAnswers
            ? `CHRONOSPHERE: ZERO HOUR - ${setLabelShort} Whole-Page Illustrated Master Key (Admin Confidential)`
            : `CHRONOSPHERE: ZERO HOUR - ${setLabelShort} Whole-Page Illustrated Booklet`,
          leftX,
          footerY,
          { lineBreak: false }
        );

      doc
        .fillColor(isDarkDivider ? '#CBD5E1' : '#475569')
        .font('Helvetica-Bold')
        .fontSize(7.6)
        .text(`Page ${i + 1} of ${range.count}`, leftX + contentWidth - 90, footerY, {
          width: 90,
          align: 'right',
          lineBreak: false,
        });

      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}

/**
 * Generates the Mock Practice Edition (Round 2) Whole-Page Illustrated 20-Question PDF (M01 - M20)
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
      margins: { top: 26, bottom: 16, left: 34, right: 34 },
      bufferPages: true,
      info: {
        Title: includeAnswers
          ? 'CHRONOSPHERE: ZERO HOUR - Mock Round 2 Illustrated Whole-Page Master Key (M01-M20)'
          : 'CHRONOSPHERE: ZERO HOUR - Mock Round 2 Illustrated Whole-Page Booklet (M01-M20)',
        Author: 'Macro Vision Academy, Burhanpur - MVA Chronosphere',
        Subject: 'Mock Practice Arena Round 2 Illustrated Whole-Page Bank (M01-M20)',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const leftX = 34;
    const contentWidth = pageWidth - leftX * 2;

    /* ========================================================================
     * COVER PAGE (AMBER MOCK ARENA THEME)
     * ====================================================================== */
    doc.save();
    doc.rect(0, 0, pageWidth, 186).fill('#0B0A07');
    doc.rect(0, 186, pageWidth, 4).fill('#F59E0B');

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
      .fontSize(12)
      .text(
        includeAnswers
          ? `20 WHOLE-PAGE ILLUSTRATED MOCK QUESTIONS & MASTER ANSWER KEY (M01 - M20)`
          : `20 WHOLE-PAGE ILLUSTRATED MOCK PRACTICE BOOKLET (M01 - M20)`,
        leftX,
        96
      );

    doc
      .fillColor('#D6CFC2')
      .font('Helvetica')
      .fontSize(9.2)
      .text(
        `Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC  |  1 Dedicated Whole A4 Page per Question  |  4 Training Chambers`,
        leftX,
        126,
        { width: contentWidth }
      );

    if (includeAnswers) {
      doc
        .fillColor('#FF6B8E')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('CONFIDENTIAL - ADMINISTRATOR / ORGANIZER COPY ONLY (CONTAINS VISUAL & TEXT ANSWER KEYS)', leftX, 152);
    }
    doc.restore();

    let curY = 212;
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text('MOCK ARENA TRAINING CHAMBER OVERVIEW', leftX, curY);
    curY += 24;

    for (let ch = 1; ch <= 4; ch++) {
      const chamber = MOCK_CHAMBER_TITLES[ch];
      const chList = MOCK_SERVER_CHALLENGES.filter((c) => c.obstacleNumber === ch);
      const easy = chList.filter((c) => c.difficulty === 'EASY').length;
      const med = chList.filter((c) => c.difficulty === 'MEDIUM').length;
      const hard = chList.filter((c) => c.difficulty === 'HARD').length;

      doc
        .save()
        .roundedRect(leftX, curY, contentWidth, 42, 5)
        .fill('#FFFBEB')
        .stroke('#FDE68A')
        .restore();

      doc
        .fillColor('#B45309')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(`${chamber.code} - ${chamber.name}`, leftX + 12, curY + 8);
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(9)
        .text(
          `${chamber.range} (${chList.length} Whole-Page Illustrated Questions)  |  Mix: ${easy} Easy, ${med} Medium, ${hard} Hard`,
          leftX + 12,
          curY + 24
        );
      curY += 50;
    }

    /* ========================================================================
     * ALL 20 MOCK QUESTIONS (1 WHOLE ILLUSTRATED PAGE EACH)
     * ====================================================================== */
    for (const q of MOCK_SERVER_CHALLENGES) {
      const chamber = MOCK_CHAMBER_TITLES[q.obstacleNumber] ?? { code: `CHAMBER 0${q.obstacleNumber}`, name: q.obstacleTitle };
      renderWholePageQuestion(doc, q, {
        includeAnswers,
        accentHex: '#F59E0B',
        badgePrefix: 'MOCK',
        setLabel: 'MOCK ROUND 2',
        locationLine: `${chamber.code} (${chamber.name})  |  Station #${q.orderIndex} of ${MOCK_SERVER_CHALLENGES.length}`,
        isMock: true,
      });
    }

    /* ========================================================================
     * PAGE FOOTERS ON ALL PAGES
     * ====================================================================== */
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - 26;

      doc
        .save()
        .moveTo(leftX, footerY - 5)
        .lineTo(leftX + contentWidth, footerY - 5)
        .lineWidth(0.5)
        .stroke('#CBD5E1')
        .restore();

      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(7.6)
        .text(
          includeAnswers
            ? 'CHRONOSPHERE: ZERO HOUR - Mock Round 2 Whole-Page Illustrated Master Key (Admin Confidential)'
            : 'CHRONOSPHERE: ZERO HOUR - Mock Round 2 Whole-Page Illustrated Booklet',
          leftX,
          footerY,
          { lineBreak: false }
        );

      doc
        .fillColor('#475569')
        .font('Helvetica-Bold')
        .fontSize(7.6)
        .text(`Page ${i + 1} of ${range.count}`, leftX + contentWidth - 90, footerY, {
          width: 90,
          align: 'right',
          lineBreak: false,
        });

      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}
