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
import fs from 'node:fs';
import path from 'node:path';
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
import {
  GATE_REWARD_CONFIG,
  MOCK_GATE_MINIGAMES,
  type GateMinigameDef,
} from '../../shared/gateMinigames.ts';

const SECTOR_TITLES: Record<number, { code: string; name: string; range: string }> = {
  1: { code: 'SECTOR 01', name: 'Engineering Wing', range: 'Q01 - Q20' },
  2: { code: 'SECTOR 02', name: 'Communications Laboratory', range: 'Q21 - Q40' },
  3: { code: 'SECTOR 03', name: 'Research Archives', range: 'Q41 - Q60' },
  4: { code: 'SECTOR 04', name: 'Temporal Sector', range: 'Q61 - Q80' },
  5: { code: 'SECTOR 05', name: 'Central Chronosphere Chamber', range: 'Q81 - Q100' },
};

const MOCK_CHAMBER_TITLES: Record<number, { code: string; name: string; range: string; image: string }> = {
  1: {
    code: 'CHAMBER 01',
    name: 'Orientation Bay',
    range: 'M01 - M05',
    image: 'sector_lab_environment_1795774813947.jpg',
  },
  2: {
    code: 'CHAMBER 02',
    name: 'Diagnostics Wing',
    range: 'M06 - M10',
    image: 'cutscene_comms_array_1795780275901.jpg',
  },
  3: {
    code: 'CHAMBER 03',
    name: 'Quantum Relay Vault',
    range: 'M11 - M15',
    image: 'cutscene_research_archives_1795780278381.jpg',
  },
  4: {
    code: 'CHAMBER 04',
    name: 'Simulation Core',
    range: 'M16 - M20',
    image: 'central_chronosphere_chamber_1795605247717.jpg',
  },
};

const SRC_IMAGES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');
const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets');
const DIST_ASSETS_DIR = path.resolve(process.cwd(), 'dist', 'assets');

function resolvePdfImage(kind: 'images' | 'public', filename: string): string | null {
  const safeName = path.basename(filename);
  const candidates =
    kind === 'images'
      ? [path.resolve(SRC_IMAGES_DIR, safeName)]
      : [path.resolve(PUBLIC_ASSETS_DIR, safeName), path.resolve(DIST_ASSETS_DIR, safeName)];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function drawClippedPhoto(
  doc: PDFKit.PDFDocument,
  imgPath: string | null,
  x: number,
  y: number,
  w: number,
  h: number,
  opts?: { radius?: number; borderColor?: string; fitMode?: 'cover' | 'fit' }
) {
  if (!imgPath) return false;
  const radius = opts?.radius ?? 5;
  const fitMode = opts?.fitMode ?? 'cover';
  try {
    doc.save();
    doc.roundedRect(x, y, w, h, radius).clip();
    if (fitMode === 'fit') {
      doc.image(imgPath, x, y, { fit: [w, h], align: 'center', valign: 'center' });
    } else {
      doc.image(imgPath, x, y, { cover: [w, h], align: 'center', valign: 'center' });
    }
    doc.restore();
    if (opts?.borderColor) {
      doc.save().roundedRect(x, y, w, h, radius).lineWidth(0.9).stroke(opts.borderColor).restore();
    }
    return true;
  } catch {
    return false;
  }
}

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
    headerImagePath?: string | null;
  }
) {
  doc.addPage();
  const pageWidth = doc.page.width; // 595.28
  const leftX = 34;
  const contentWidth = pageWidth - leftX * 2; // 527.28
  const { includeAnswers, accentHex, badgePrefix, setLabel, locationLine, isMock, headerImagePath } = params;
  const isSingleAttempt = isSingleAttemptChoiceChallenge(q);

  const diffColor =
    q.difficulty === 'HARD' ? '#F87171' : q.difficulty === 'MEDIUM' ? '#FBBF24' : '#34D399';

  /* --------------------------------------------------------------------------
   * 1. TOP CYBER-FACILITY STATION HEADER (y = 24 .. 78)
   * ------------------------------------------------------------------------ */
  const hdrY = 24;
  const hdrH = 54;
  const hasThumb = Boolean(headerImagePath);
  const thumbW = 68;
  const thumbH = 42;
  const textShiftX = hasThumb ? thumbW + 10 : 0;

  doc.save();
  doc.roundedRect(leftX, hdrY, contentWidth, hdrH, 6).fill(isMock ? '#14110B' : '#070D19');
  doc.rect(leftX, hdrY, 5, hdrH).fill(accentHex);

  if (hasThumb && headerImagePath) {
    drawClippedPhoto(doc, headerImagePath, leftX + 12, hdrY + 6, thumbW, thumbH, {
      radius: 4,
      borderColor: accentHex,
    });
  }

  // Station ID pill
  const idBadgeText = `${badgePrefix}-${q.id}`;
  doc.roundedRect(leftX + 13 + textShiftX, hdrY + 9, 64, 18, 3).fill('#10233D').stroke(accentHex);
  doc
    .fillColor(accentHex)
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text(idBadgeText, leftX + 13 + textShiftX, hdrY + 13.5, { width: 64, align: 'center', lineBreak: false });

  // Title
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(12.2)
    .text(sanitizePdfText(q.title), leftX + 86 + textShiftX, hdrY + 11.5, {
      width: contentWidth - 258 - textShiftX,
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
      leftX + contentWidth - 168,
      hdrY + 12,
      { width: 158, align: 'right', lineBreak: false }
    );

  // Sub-line: Location, Order, Est Time, Single-Attempt Flag
  doc
    .fillColor('#94A3B8')
    .font('Helvetica')
    .fontSize(7.9)
    .text(
      sanitizePdfText(
        `${locationLine}  |  Est. ${q.estimatedSeconds}s${isSingleAttempt ? '  |  SINGLE ATTEMPT ONLY' : ''}`
      ),
      leftX + 14 + textShiftX,
      hdrY + 35,
      { width: contentWidth - 26 - textShiftX, lineBreak: false, ellipsis: true }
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
/* ============================================================================
 * WHOLE-PAGE ILLUSTRATED MOCK GATE-BREAKER MINI-GAME RENDERER (MG-01 .. MG-03)
 * Draws a crisp live arcade screen diagram + real facility/character image +
 * complete rules, controls, parameters, and official winning solution/answer key.
 * ========================================================================== */
function renderWholePageMockMinigame(
  doc: PDFKit.PDFDocument,
  gate: GateMinigameDef,
  idx: number,
  includeAnswers: boolean
) {
  doc.addPage();
  const pageWidth = doc.page.width;
  const leftX = 34;
  const contentWidth = pageWidth - leftX * 2;
  const accentHex = '#F59E0B';
  const mgCode = `MG-0${idx + 1}`;

  const artFiles = [
    {
      headerImg: 'temi_realistic_happy_1795832587616.jpg',
      sideImg: 'cutscene_elevator_shaft_1795780274618.jpg',
      sideCaption: 'Chamber 01 -> 02 Airlock Bulkhead',
    },
    {
      headerImg: 'temi_realistic_thinking_1795832590990.jpg',
      sideImg: 'temporal_sector_chamber_1795774814711.jpg',
      sideCaption: 'Chamber 02 -> 03 Quantum Ring Vault',
    },
    {
      headerImg: 'echo_realistic_portrait_1795832591344.jpg',
      sideImg: 'temi_realistic_alert_1795832589549.jpg',
      sideCaption: 'Chamber 03 -> 04 Core Defense Grid',
    },
  ][idx] ?? {
    headerImg: 'temi_realistic_calm_1795832586930.jpg',
    sideImg: 'central_chronosphere_chamber_1795605247717.jpg',
    sideCaption: 'Chronosphere Mock Sector Gate',
  };

  const headerPhoto = resolvePdfImage('images', artFiles.headerImg);
  const sidePhoto = resolvePdfImage('images', artFiles.sideImg);

  /* --------------------------------------------------------------------------
   * 1. TOP CYBER MINI-GAME HEADER (y = 24 .. 78)
   * ------------------------------------------------------------------------ */
  const hdrY = 24;
  const hdrH = 54;
  const thumbW = 68;
  const thumbH = 42;
  const shiftX = headerPhoto ? thumbW + 10 : 0;

  doc.save();
  doc.roundedRect(leftX, hdrY, contentWidth, hdrH, 6).fill('#161007');
  doc.rect(leftX, hdrY, 5, hdrH).fill(accentHex);

  if (headerPhoto) {
    drawClippedPhoto(doc, headerPhoto, leftX + 12, hdrY + 6, thumbW, thumbH, {
      radius: 4,
      borderColor: accentHex,
    });
  }

  doc.roundedRect(leftX + 13 + shiftX, hdrY + 9, 64, 18, 3).fill('#2A1C08').stroke(accentHex);
  doc
    .fillColor('#FCD34D')
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text(mgCode, leftX + 13 + shiftX, hdrY + 13.5, { width: 64, align: 'center', lineBreak: false });

  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(12.2)
    .text(sanitizePdfText(gate.title), leftX + 86 + shiftX, hdrY + 11.5, {
      width: contentWidth - 260 - shiftX,
      height: 18,
      ellipsis: true,
    });

  doc
    .fillColor('#00FF9D')
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(
      `GATE MINI-GAME  |  ${gate.minigameType.replace(/_/g, ' ')}`,
      leftX + contentWidth - 170,
      hdrY + 12,
      { width: 160, align: 'right', lineBreak: false }
    );

  doc
    .fillColor('#D6CFC2')
    .font('Helvetica')
    .fontSize(8)
    .text(
      sanitizePdfText(
        `Gate ID: ${gate.id}  |  Unlocks after Chamber 0${gate.requiredObstacle} (${gate.subtitle})  |  Max Bonus: +${GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_POINTS} pts & +${GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_BATTERY_PCT}% Battery`
      ),
      leftX + 14 + shiftX,
      hdrY + 35,
      { width: contentWidth - 26 - shiftX, lineBreak: false, ellipsis: true }
    );
  doc.restore();

  /* --------------------------------------------------------------------------
   * 2. ILLUSTRATED ARCADE VISUAL SCREEN + REAL PHOTO INSET (y = 86 .. 398)
   * ------------------------------------------------------------------------ */
  const visY = 86;
  const visH = 312;
  doc.save();
  doc.roundedRect(leftX, visY, contentWidth, visH, 7).fill('#050A14').stroke('#F59E0B');

  // Console top chrome bar
  doc.roundedRect(leftX + 1, visY + 1, contentWidth - 2, 24, 6).fill('#0B1324');
  doc.rect(leftX + 1, visY + 18, contentWidth - 2, 7).fill('#0B1324');
  doc
    .fillColor('#FCD34D')
    .font('Helvetica-Bold')
    .fontSize(8.2)
    .text(
      sanitizePdfText(
        `LIVE GATE-BREAKER ARCADE SCREEN  |  ${gate.id}  |  ${includeAnswers ? 'WITH SOLUTION & STRATEGY OVERLAY' : 'PRACTICE PREVIEW'}`
      ),
      leftX + 12,
      visY + 8,
      { width: contentWidth - 24, lineBreak: false }
    );

  // Split interior: Left 356pt interactive arcade diagram, Right 152pt real facility photo + quick badge
  const stageX = leftX + 12;
  const stageY = visY + 34;
  const stageW = 352;
  const stageH = visH - 46;

  const sideX = stageX + stageW + 10;
  const sideW = contentWidth - stageW - 34;
  const sideImgH = 176;

  doc.roundedRect(stageX, stageY, stageW, stageH, 6).fill('#070F1F').stroke('#1E3356');

  if (sidePhoto) {
    drawClippedPhoto(doc, sidePhoto, sideX, stageY, sideW, sideImgH, {
      radius: 6,
      borderColor: '#F59E0B',
    });
  } else {
    doc.roundedRect(sideX, stageY, sideW, sideImgH, 6).fill('#0D182D').stroke('#F59E0B');
  }
  doc
    .fillColor('#FCD34D')
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .text(sanitizePdfText(artFiles.sideCaption), sideX, stageY + sideImgH + 6, {
      width: sideW,
      align: 'center',
    });

  // Mini Reward Summary Box below right-hand photo
  const rewBoxY = stageY + sideImgH + 22;
  const rewBoxH = stageH - sideImgH - 22;
  doc.roundedRect(sideX, rewBoxY, sideW, rewBoxH, 5).fill('#0C1526').stroke('#334155');
  doc
    .fillColor('#00FF9D')
    .font('Helvetica-Bold')
    .fontSize(7.4)
    .text('CLEAR REWARDS', sideX + 8, rewBoxY + 7, { width: sideW - 16, lineBreak: false });
  doc
    .fillColor('#E2E8F0')
    .font('Courier')
    .fontSize(7.1)
    .text(
      `1st Try: +${GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_POINTS} pts\n         +${GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_BATTERY_PCT}% Battery\nRetry:   +${GATE_REWARD_CONFIG.RETRY_CLEAR_POINTS} pts\n         +${GATE_REWARD_CONFIG.RETRY_CLEAR_BATTERY_PCT}% Battery\nBypass:  0 pts (+${GATE_REWARD_CONFIG.OVERRIDE_BATTERY_PCT}%)`,
      sideX + 8,
      rewBoxY + 20,
      { width: sideW - 16, lineGap: 1.5 }
    );

  // Draw the specific Mock Mini-Game visual diagram inside stageX..stageX+stageW
  if (gate.minigameType === 'NEURAL_GRID_MEMORY') {
    doc
      .fillColor('#94A3B8')
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .text('ROUND 1: 3 TILES   |   ROUND 2: 4 TILES   |   ROUND 3: 5 TILES', stageX + 10, stageY + 10, {
        width: stageW - 20,
        align: 'center',
      });

    // 3x3 glowing neural plasma grid
    const cell = 56;
    const gap = 10;
    const gridW = cell * 3 + gap * 2;
    const gx = stageX + (stageW - gridW) / 2;
    const gy = stageY + 34;

    // Sample 5-step sequence [1, 5, 3, 8, 6] (1-based: Tiles 2 -> 6 -> 4 -> 9 -> 7)
    const demoOrder: Record<number, number> = { 1: 1, 5: 2, 3: 3, 8: 4, 6: 5 };
    const centers: Array<{ x: number; y: number }> = [];

    for (let i = 0; i < 9; i++) {
      const r = Math.floor(i / 3);
      const c = i % 3;
      const cx = gx + c * (cell + gap);
      const cy = gy + r * (cell + gap);
      centers.push({ x: cx + cell / 2, y: cy + cell / 2 });
      const stepNum = demoOrder[i];
      const lit = Boolean(stepNum);

      doc
        .roundedRect(cx, cy, cell, cell, 8)
        .fill(lit ? (includeAnswers ? '#073B3A' : '#0B2F4A') : '#0C1628')
        .lineWidth(lit ? 2 : 1)
        .stroke(lit ? (includeAnswers ? '#00FF9D' : '#00F0FF') : '#2A3A57');

      doc
        .fillColor(lit ? '#FFFFFF' : '#94A3B8')
        .font('Helvetica-Bold')
        .fontSize(15)
        .text(String(i + 1), cx, cy + 16, { width: cell, align: 'center', lineBreak: false });

      if (lit && includeAnswers) {
        doc.roundedRect(cx + 8, cy + cell - 16, cell - 16, 12, 3).fill('#00FF9D');
        doc
          .fillColor('#041510')
          .font('Helvetica-Bold')
          .fontSize(6.8)
          .text(`STEP ${stepNum}`, cx + 8, cy + cell - 13.5, {
            width: cell - 16,
            align: 'center',
            lineBreak: false,
          });
      }
    }

    // Draw step sequence connecting arrows when includeAnswers
    if (includeAnswers) {
      const seqIdxs = [1, 5, 3, 8, 6];
      doc.save().lineWidth(1.5).strokeColor('#FCD34D').dash(4, { space: 3 });
      for (let s = 0; s < seqIdxs.length - 1; s++) {
        const a = centers[seqIdxs[s]];
        const b = centers[seqIdxs[s + 1]];
        doc.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke();
      }
      doc.restore();
    }

    doc
      .fillColor(includeAnswers ? '#00FF9D' : '#CBD5E1')
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .text(
        includeAnswers
          ? 'EXAMPLE ROUND 3 ANSWER FLOW: Press Keys 2 -> 6 -> 4 -> 9 -> 7 in exact flash order'
          : 'Watch the cyan plasma flash pattern, then click tiles or press keys 1-9 in order.',
        stageX + 10,
        stageY + stageH - 22,
        { width: stageW - 20, align: 'center' }
      );
  } else if (gate.minigameType === 'QUANTUM_RING_ALIGN') {
    doc
      .fillColor('#00FF9D')
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .text("TARGET: LOCK ALL 3 CONCENTRIC RINGS INSIDE 12 O'CLOCK GREEN NOTCH", stageX + 10, stageY + 10, {
        width: stageW - 20,
        align: 'center',
      });

    const cx = stageX + stageW / 2;
    const cy = stageY + 136;
    const radii = [92, 64, 38];

    // 12 o'clock green target wedge
    doc.save();
    doc
      .moveTo(cx, cy)
      .lineTo(cx - 32, cy - 98)
      .lineTo(cx + 32, cy - 98)
      .closePath()
      .fillOpacity(0.22)
      .fill('#00FF9D');
    doc.restore();
    doc.save().moveTo(cx, cy - 102).lineTo(cx, cy - 82).lineWidth(2.6).stroke('#00FF9D').restore();

    const sampleAngles = includeAnswers ? [4, -6, 2] : [215, 78, 310];
    const ringColors = includeAnswers ? ['#00FF9D', '#00FF9D', '#00FF9D'] : ['#00F0FF', '#FCD34D', '#94A3B8'];

    radii.forEach((r, i) => {
      doc
        .save()
        .circle(cx, cy, r)
        .lineWidth(i === 0 ? 3.2 : 2.6)
        .dash(8, { space: 5 })
        .stroke(ringColors[i])
        .restore();

      const rad = ((sampleAngles[i] - 90) * Math.PI) / 180;
      const px = cx + Math.cos(rad) * r;
      const py = cy + Math.sin(rad) * r;
      doc
        .save()
        .circle(px, py, 6.5)
        .fill(includeAnswers ? '#00FF9D' : '#FCD34D')
        .lineWidth(1.5)
        .stroke('#050A14')
        .restore();
    });

    doc.save().circle(cx, cy, 14).fill('#0B1628').lineWidth(2).stroke('#00F0FF').restore();
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .text('DIAL', cx - 12, cy - 3, { width: 24, align: 'center', lineBreak: false });

    // Side callouts for ring speeds & tolerances
    doc
      .fillColor('#94A3B8')
      .font('Courier-Bold')
      .fontSize(7.1)
      .text('R1: 122 deg/s CW  (+/-28 deg)\nR2: 152 deg/s CCW (+/-24 deg)\nR3: 184 deg/s CW  (+/-21 deg)', stageX + 12, stageY + stageH - 36, {
        width: stageW - 24,
        align: 'center',
        lineGap: 1.5,
      });
  } else {
    // EMP_CORE_INTERCEPTOR
    doc
      .fillColor('#00F0FF')
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .text('SHIELD INTEGRITY: 3 / 3 HP   |   SURVIVE: 12 SECONDS   |   CLICK RED EMP DRONES', stageX + 10, stageY + 10, {
        width: stageW - 20,
        align: 'center',
      });

    const cx = stageX + stageW / 2;
    const cy = stageY + 136;

    // Radar rings + crosshairs
    doc.save().lineWidth(0.8).strokeColor('#1B3B5F');
    for (const r of [42, 78, 110]) {
      doc.circle(cx, cy, r).stroke();
    }
    doc.moveTo(cx, stageY + 26).lineTo(cx, stageY + stageH - 28).stroke();
    doc.moveTo(stageX + 18, cy).lineTo(stageX + stageW - 18, cy).stroke();
    doc.restore();

    // Central Core
    doc.save().circle(cx, cy, 22).fill('#0C2D48').lineWidth(2.2).stroke('#00F0FF').restore();
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('CORE', cx - 18, cy - 4, { width: 36, align: 'center', lineBreak: false });

    // Incoming EMP drones & cyan interceptor beams
    const drones = [
      { x: cx - 96, y: cy - 58, zapped: true },
      { x: cx + 92, y: cy - 46, zapped: includeAnswers },
      { x: cx + 64, y: cy + 68, zapped: false },
      { x: cx - 72, y: cy + 54, zapped: includeAnswers },
    ];

    for (const d of drones) {
      // Trajectory dashed vector toward core
      doc.save().lineWidth(1).strokeColor('#FF2A5F').dash(3, { space: 3 }).moveTo(d.x, d.y).lineTo(cx, cy).stroke().restore();

      if (d.zapped) {
        // Cyan interceptor laser beam from core
        doc.save().lineWidth(2.4).strokeColor('#00F0FF').moveTo(cx, cy).lineTo(d.x, d.y).stroke().restore();
        doc.save().circle(d.x, d.y, 16).fillOpacity(0.25).fill('#00FF9D').restore();
        doc.save().circle(d.x, d.y, 12).lineWidth(1.6).stroke('#00FF9D').restore();
        doc
          .fillColor('#00FF9D')
          .font('Helvetica-Bold')
          .fontSize(6.5)
          .text('HIT!', d.x - 12, d.y - 3, { width: 24, align: 'center', lineBreak: false });
      } else {
        doc.save().circle(d.x, d.y, 13).fill('#FF2A5F').lineWidth(1.6).stroke('#FFD1DC').restore();
        doc
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(6.5)
          .text('EMP', d.x - 12, d.y - 3, { width: 24, align: 'center', lineBreak: false });
      }
    }

    doc
      .fillColor(includeAnswers ? '#00FF9D' : '#CBD5E1')
      .font('Helvetica-Bold')
      .fontSize(7.6)
      .text(
        includeAnswers
          ? 'INTERCEPT STRATEGY: Click nearest inner-ring red EMP drones first (32px generous hit radius)'
          : 'Click or tap incoming red EMP drones before they collide with the central Mock Core.',
        stageX + 10,
        stageY + stageH - 22,
        { width: stageW - 20, align: 'center' }
      );
  }
  doc.restore();

  /* --------------------------------------------------------------------------
   * 3. WRITTEN MINI-GAME RULES, PARAMETERS & CONTROLS CARD (y = 408 .. 708/800)
   * ------------------------------------------------------------------------ */
  const textTop = visY + visH + 10;
  const answerReserve = includeAnswers ? 92 : 0;
  const textBottom = 800 - answerReserve;
  const textH = textBottom - textTop;

  const specLines =
    gate.minigameType === 'NEURAL_GRID_MEMORY'
      ? [
          'Rounds: 3 escalating memory phases (Round 1 = 3 flashes, Round 2 = 4 flashes, Round 3 = 5 flashes).',
          'Grid Layout: 3x3 numbered plasma matrix (Tiles 1 through 9, no immediate back-to-back duplicate tiles).',
          'Flash Cadence: 560 ms per step (347 ms lit glow) before switching from OBSERVE to INPUT mode.',
          'Failure Condition: Clicking or pressing any wrong tile breaks the cipher pulse and ends the attempt.',
        ]
      : gate.minigameType === 'QUANTUM_RING_ALIGN'
        ? [
            'Rings: 3 concentric rotating dials locked sequentially from Outer Ring (R1) to Inner Ring (R3).',
            'Rotation Speeds: Ring 1 = 122 deg/s clockwise | Ring 2 = 152 deg/s counter-clockwise | Ring 3 = 184 deg/s clockwise.',
            'Alignment Target: Top 12 o-clock green notch (0 deg). Passing tolerances: R1 +/-28 deg, R2 +/-24 deg, R3 +/-21 deg.',
            'Failure Condition: Locking any ring outside its green angular tolerance resets the attempt.',
          ]
        : [
            `Survival Timer: Defend the central Mock Core for ${gate.surviveSeconds ?? 12} continuous seconds.`,
            'Shield Integrity: Core starts with 3 / 3 Shield HP. Each unintercepted EMP collision deducts 1 HP.',
            'Drone Spawns: Red EMP drones enter from all 4 radar edges at 62-90 px/s; spawn interval accelerates from 1.08s down to 0.68s.',
            'Interceptor Hitbox: Clicking/tapping within 32 px of a drone center fires a cyan beam and neutralizes it immediately.',
          ];

  doc.save();
  doc.roundedRect(leftX, textTop, contentWidth, textH, 6).fill('#F8FAFC').stroke('#CBD5E1');
  doc.roundedRect(leftX + 1, textTop + 1, contentWidth - 2, 18, 5).fill('#FEF3C7');
  doc.rect(leftX + 1, textTop + 13, contentWidth - 2, 6).fill('#FEF3C7');
  doc
    .fillColor('#92400E')
    .font('Helvetica-Bold')
    .fontSize(7.8)
    .text('MINI-GAME BRIEFING, CONTROLS, TECHNICAL MECHANICS & REWARD RULES', leftX + 10, textTop + 5.5, {
      width: contentWidth - 20,
      lineBreak: false,
    });

  let cy = textTop + 26;
  const innerX = leftX + 12;
  const innerW = contentWidth - 24;

  doc.fillColor('#B45309').font('Helvetica-Bold').fontSize(8.2).text('Mission Briefing:', innerX, cy);
  cy += 11;
  doc
    .fillColor('#0F172A')
    .font('Helvetica')
    .fontSize(8.8)
    .text(sanitizePdfText(gate.briefing), innerX, cy, { width: innerW, lineGap: 1.4 });
  cy = doc.y + 8;

  doc.fillColor('#B45309').font('Helvetica-Bold').fontSize(8.2).text('Player Controls:', innerX, cy);
  cy += 11;
  doc
    .fillColor('#0F172A')
    .font('Helvetica')
    .fontSize(8.6)
    .text(sanitizePdfText(gate.controlsHint), innerX, cy, { width: innerW, lineGap: 1.4 });
  cy = doc.y + 8;

  doc.fillColor('#B45309').font('Helvetica-Bold').fontSize(8.2).text('Exact Engine Parameters & Rules:', innerX, cy);
  cy += 11;
  for (const line of specLines) {
    doc
      .fillColor('#1E293B')
      .font('Helvetica')
      .fontSize(8.3)
      .text(`* ${sanitizePdfText(line)}`, innerX + 4, cy, { width: innerW - 4, lineGap: 1.3 });
    cy = doc.y + 4;
  }

  cy += 4;
  if (cy + 34 < textBottom) {
    doc.roundedRect(innerX, cy, innerW, 38, 4).fill('#FFFFFF').stroke('#CBD5E1');
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .text('Scoring, Battery Recharge & Bypass Option:', innerX + 8, cy + 6);
    doc
      .fillColor('#334155')
      .font('Courier')
      .fontSize(7.6)
      .text(
        `Clean 1st-Try Clear: +${GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_POINTS} Bonus Pts & +${GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_BATTERY_PCT}% Battery  |  Retry Clear: +${GATE_REWARD_CONFIG.RETRY_CLEAR_POINTS} Bonus Pts & +${GATE_REWARD_CONFIG.RETRY_CLEAR_BATTERY_PCT}% Battery\nMark Incorrect & Unlock Gate (Bypass): 0 Bonus Pts & +${GATE_REWARD_CONFIG.OVERRIDE_BATTERY_PCT}% Battery (always unlocks next chamber)`,
        innerX + 8,
        cy + 17,
        { width: innerW - 16, lineGap: 1.5 }
      );
  }
  doc.restore();

  /* --------------------------------------------------------------------------
   * 4. OFFICIAL SOLUTION & WINNING STRATEGY KEY CARD (y = 716 .. 800)
   * ------------------------------------------------------------------------ */
  if (includeAnswers) {
    const ansY = 716;
    const ansH = 84;
    const answerText =
      gate.minigameType === 'NEURAL_GRID_MEMORY'
        ? 'WIN CONDITION: Complete all 3 dynamically generated sequences (lengths 3, 4, 5) with 100% order accuracy.\nPRO STRATEGY: Read tiles aloud by keypad number (1-9) during OBSERVE phase, then tap 1-9 keys on keyboard for instant zero-misclick input.'
        : gate.minigameType === 'QUANTUM_RING_ALIGN'
          ? 'WIN CONDITION: Lock Ring 1 (+/-28 deg), Ring 2 (+/-24 deg), and Ring 3 (+/-21 deg) inside the 12 o-clock green wedge.\nPRO STRATEGY: Press Spacebar ~80 ms BEFORE the golden pointer reaches 12 o-clock; watch the direction flip (CW -> CCW -> CW) between rings.'
          : 'WIN CONDITION: Survive the full 12-second wave with at least 1/3 Shield HP remaining.\nPRO STRATEGY: Keep cursor near the inner 55px ring, prioritize closest red EMP drones first, and use rapid left-clicks (hitbox is generously padded +16px).';

    doc.save();
    doc.roundedRect(leftX, ansY, contentWidth, ansH, 6).fill('#ECFDF5').stroke('#10B981');
    doc.rect(leftX, ansY, 5, ansH).fill('#059669');
    doc.roundedRect(leftX + 5, ansY + 1, contentWidth - 6, 18, 4).fill('#D1FAE5');
    doc
      .fillColor('#065F46')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(
        `OFFICIAL MINI-GAME SOLUTION, PASS CRITERIA & STRATEGY KEY   |   ${gate.id}`,
        leftX + 13,
        ansY + 5.5,
        { width: contentWidth - 24, lineBreak: false }
      );
    doc
      .fillColor('#064E3B')
      .font('Courier-Bold')
      .fontSize(8.2)
      .text(sanitizePdfText(answerText), leftX + 13, ansY + 24, {
        width: contentWidth - 26,
        height: ansH - 28,
        lineGap: 1.6,
      });
    doc.restore();
  }
}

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
          ? 'CHRONOSPHERE: ZERO HOUR - Mock 20Q + 3 Mini-Games Illustrated Master Key (With Images)'
          : 'CHRONOSPHERE: ZERO HOUR - Mock 20Q + 3 Mini-Games Illustrated Booklet (With Images)',
        Author: 'Macro Vision Academy, Burhanpur - MVA Chronosphere',
        Subject: 'Mock Practice Arena 20 Questions (M01-M20) + 3 Gate-Breaker Mini-Games Illustrated Bank',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const leftX = 34;
    const contentWidth = pageWidth - leftX * 2;

    const heroBackdrop = resolvePdfImage('images', 'title_lab_backdrop_1795605244313.jpg');
    const mvaLogo = resolvePdfImage('public', 'mva-25-fullcolor-logo.png');

    /* ========================================================================
     * COVER PAGE (AMBER MOCK ARENA THEME + REAL FACILITY & LOGO IMAGES)
     * ====================================================================== */
    doc.save();
    doc.rect(0, 0, pageWidth, 196).fill('#0B0A07');
    if (heroBackdrop) {
      try {
        doc.save();
        doc.rect(0, 0, pageWidth, 196).clip();
        doc.image(heroBackdrop, 0, 0, { cover: [pageWidth, 196], align: 'center', valign: 'center' });
        doc.rect(0, 0, pageWidth, 196).fillOpacity(0.76).fill('#08090F');
        doc.restore();
      } catch {
        // Fallback to solid dark header
      }
    }
    doc.rect(0, 196, pageWidth, 4).fill('#F59E0B');

    if (mvaLogo) {
      doc.save();
      doc.roundedRect(pageWidth - leftX - 96, 22, 96, 54, 6).fillOpacity(0.95).fill('#FFFFFF');
      doc.restore();
      drawClippedPhoto(doc, mvaLogo, pageWidth - leftX - 92, 26, 88, 46, {
        radius: 4,
        fitMode: 'fit',
      });
    }

    doc
      .fillColor('#FCD34D')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text('MACRO VISION ACADEMY, BURHANPUR  |  MVA CHRONOSPHERE  |  MOCK ARENA', leftX, 30, {
        width: contentWidth - 110,
        characterSpacing: 1.1,
      });

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(25)
      .text('CHRONOSPHERE: MOCK ARENA', leftX, 54, { width: contentWidth - 110 });

    doc
      .fillColor('#00FF9D')
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .text(
        includeAnswers
          ? '20 ILLUSTRATED QUESTIONS (M01-M20) + 3 GATE MINI-GAMES & MASTER ANSWER KEY'
          : '20 ILLUSTRATED QUESTIONS (M01-M20) + 3 GATE MINI-GAMES PRACTICE BOOKLET',
        leftX,
        92,
        { width: contentWidth }
      );

    doc
      .fillColor('#E2E8F0')
      .font('Helvetica')
      .fontSize(9)
      .text(
        `Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC  |  24 Full A4 Pages  |  Chamber Artwork + Visual Game Screens + Complete Keys`,
        leftX,
        124,
        { width: contentWidth }
      );

    if (includeAnswers) {
      doc
        .fillColor('#FF6B8E')
        .font('Helvetica-Bold')
        .fontSize(8.8)
        .text(
          'CONFIDENTIAL - ADMINISTRATOR / ORGANIZER COPY ONLY (CONTAINS VISUAL & TEXT ANSWER KEYS)',
          leftX,
          156,
          { width: contentWidth }
        );
    }
    doc.restore();

    // Section 1 on Cover: 4 Training Chambers with Real Artwork Thumbnails
    let curY = 212;
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('SECTION 1: 4 MOCK TRAINING CHAMBERS (20 QUESTIONS · PAGES 2 - 21)', leftX, curY);
    curY += 18;

    for (let ch = 1; ch <= 4; ch++) {
      const chamber = MOCK_CHAMBER_TITLES[ch];
      const chList = MOCK_SERVER_CHALLENGES.filter((c) => c.obstacleNumber === ch);
      const easy = chList.filter((c) => c.difficulty === 'EASY').length;
      const med = chList.filter((c) => c.difficulty === 'MEDIUM').length;
      const hard = chList.filter((c) => c.difficulty === 'HARD').length;
      const chImg = resolvePdfImage('images', chamber.image);

      doc
        .save()
        .roundedRect(leftX, curY, contentWidth, 56, 6)
        .fill('#FFFBEB')
        .stroke('#FDE68A')
        .restore();

      const imgW = 78;
      const imgH = 44;
      if (chImg) {
        drawClippedPhoto(doc, chImg, leftX + 8, curY + 6, imgW, imgH, {
          radius: 4,
          borderColor: '#F59E0B',
        });
      }

      const txtX = chImg ? leftX + imgW + 18 : leftX + 12;
      const pageStart = 2 + (ch - 1) * 5;
      const pageEnd = pageStart + chList.length - 1;

      doc
        .fillColor('#B45309')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(`${chamber.code} - ${chamber.name}  (Pages ${pageStart}-${pageEnd})`, txtX, curY + 10);
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(8.8)
        .text(
          `${chamber.range} (${chList.length} Illustrated Whole-Page Stations)  |  Difficulty: ${easy} Easy, ${med} Medium, ${hard} Hard`,
          txtX,
          curY + 27,
          { width: contentWidth - (txtX - leftX) - 10 }
        );
      doc
        .fillColor('#64748B')
        .font('Courier')
        .fontSize(7.6)
        .text(
          chList.map((q) => `${q.id} (${q.category.replace(/_/g, ' ')})`).join(' · '),
          txtX,
          curY + 41,
          { width: contentWidth - (txtX - leftX) - 10, lineBreak: false, ellipsis: true }
        );
      curY += 64;
    }

    // Section 2 on Cover: 3 Mock Gate-Breaker Mini-Games
    curY += 8;
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('SECTION 2: 3 MOCK GATE-BREAKER MINI-GAMES & ANSWERS (PAGES 22 - 24)', leftX, curY);
    curY += 18;

    const mgThumbs = [
      'temi_realistic_happy_1795832587616.jpg',
      'temporal_sector_chamber_1795774814711.jpg',
      'echo_realistic_portrait_1795832591344.jpg',
    ];

    MOCK_GATE_MINIGAMES.forEach((gate, i) => {
      const thumbPath = resolvePdfImage('images', mgThumbs[i] || 'temi_realistic_calm_1795832586930.jpg');
      doc
        .save()
        .roundedRect(leftX, curY, contentWidth, 56, 6)
        .fill('#F0FDF4')
        .stroke('#86EFAC')
        .restore();

      const imgW = 78;
      const imgH = 44;
      if (thumbPath) {
        drawClippedPhoto(doc, thumbPath, leftX + 8, curY + 6, imgW, imgH, {
          radius: 4,
          borderColor: '#10B981',
        });
      }

      const txtX = thumbPath ? leftX + imgW + 18 : leftX + 12;
      doc
        .fillColor('#065F46')
        .font('Helvetica-Bold')
        .fontSize(10.2)
        .text(
          sanitizePdfText(`MG-0${i + 1} (${gate.id}) - ${gate.title}  (Page ${22 + i})`),
          txtX,
          curY + 9,
          { width: contentWidth - (txtX - leftX) - 10, lineBreak: false, ellipsis: true }
        );
      doc
        .fillColor('#1E293B')
        .font('Helvetica')
        .fontSize(8.4)
        .text(
          sanitizePdfText(`Unlocks: ${gate.subtitle}  |  Mode: ${gate.minigameType.replace(/_/g, ' ')}`),
          txtX,
          curY + 25,
          { width: contentWidth - (txtX - leftX) - 10, lineBreak: false, ellipsis: true }
        );
      doc
        .fillColor('#047857')
        .font('Courier')
        .fontSize(7.5)
        .text(
          sanitizePdfText(
            `1st-Try: +${GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_POINTS} pts (+${GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_BATTERY_PCT}% Battery)  |  Retry: +${GATE_REWARD_CONFIG.RETRY_CLEAR_POINTS} pts  |  Bypass: 0 pts (+${GATE_REWARD_CONFIG.OVERRIDE_BATTERY_PCT}%)`
          ),
          txtX,
          curY + 39,
          { width: contentWidth - (txtX - leftX) - 10, lineBreak: false, ellipsis: true }
        );
      curY += 64;
    });

    /* ========================================================================
     * ALL 20 MOCK QUESTIONS (1 WHOLE ILLUSTRATED PAGE EACH + CHAMBER IMAGE)
     * ====================================================================== */
    for (const q of MOCK_SERVER_CHALLENGES) {
      const chamber = MOCK_CHAMBER_TITLES[q.obstacleNumber] ?? {
        code: `CHAMBER 0${q.obstacleNumber}`,
        name: q.obstacleTitle,
        image: 'sector_lab_environment_1795774813947.jpg',
      };
      const headerImgPath = resolvePdfImage('images', chamber.image);
      renderWholePageQuestion(doc, q, {
        includeAnswers,
        accentHex: '#F59E0B',
        badgePrefix: 'MOCK',
        setLabel: 'MOCK ARENA',
        locationLine: `${chamber.code} (${chamber.name})  |  Station #${q.orderIndex} of ${MOCK_SERVER_CHALLENGES.length}`,
        isMock: true,
        headerImagePath: headerImgPath,
      });
    }

    /* ========================================================================
     * ALL 3 MOCK GATE-BREAKER MINI-GAMES (1 WHOLE ILLUSTRATED PAGE EACH)
     * ====================================================================== */
    MOCK_GATE_MINIGAMES.forEach((gate, idx) => {
      renderWholePageMockMinigame(doc, gate, idx, includeAnswers);
    });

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
            ? 'CHRONOSPHERE: ZERO HOUR - Mock 20Q + 3 Mini-Games Illustrated Master Key (Admin Confidential)'
            : 'CHRONOSPHERE: ZERO HOUR - Mock 20Q + 3 Mini-Games Illustrated Booklet',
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
