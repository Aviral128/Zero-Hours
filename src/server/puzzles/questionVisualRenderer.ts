/**
 * SERVER-ONLY HIGH-FIDELITY STATION VISUAL SCREEN RENDERER FOR PDFKIT
 * Draws a crisp, whole-width Chronosphere station console snapshot directly on
 * each question's dedicated A4 page, covering all 23 puzzle engine modes.
 *
 * When `includeAnswers` is true, renders the exact visual solution overlay right
 * inside the diagram (traced maze path, glowing pipe flow, connected colored wires,
 * balanced scale pans, flipped breaker switches, highlighted option/module/locker,
 * populated keypad/ring/IDE/math/physics gauges, lit rhythm beats & memory steps).
 *
 * Never import this module from client-side bundles.
 */
import type PDFKit from 'pdfkit';
import type { ServerChallengeDef } from './catalogShared.ts';
import type { ValidationRule } from './validators.ts';
import { formatValidationAnswer as formatBaseAnswer } from './questionSets.ts';
import { isSingleAttemptChoiceChallenge } from '../../shared/challengeRules.ts';

export interface VisualRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface VisualRenderOptions {
  includeAnswers: boolean;
  accentHex: string;
  setLabel: string;
}

export function sanitizePdfText(input: unknown): string {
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

/* ============================================================================
 * DETERMINISTIC PUZZLE SOLVERS (FOR VISUAL & TEXT ANSWERS)
 * ========================================================================== */

export function solveMazeGrid(grid: string[]): Array<[number, number]> {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  let start: [number, number] = [0, 0];
  let goal: [number, number] = [rows - 1, cols - 1];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === 'S') start = [r, c];
      if (grid[r][c] === 'G') goal = [r, c];
    }
  }

  const queue: Array<Array<[number, number]>> = [[start]];
  const visited = new Set<string>([`${start[0]},${start[1]}`]);
  const dirs: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (queue.length > 0) {
    const path = queue.shift()!;
    const [r, c] = path[path.length - 1];
    if (r === goal[0] && c === goal[1]) return path;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (grid[nr][nc] === '#') continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push([...path, [nr, nc]]);
    }
  }
  return [start, goal];
}

const PIPE_OPENINGS: Record<string, number[]> = {
  STRAIGHT: [0, 2],
  CORNER: [0, 1],
  TEE: [0, 1, 2],
  CROSS: [0, 1, 2, 3],
  START: [1, 2],
  GOAL: [0, 3],
  BLOCK: [],
};

export function solvePipeGrid(rule: Extract<ValidationRule, { type: 'ROTATING_PIPE_GRID' }>): {
  rotations: number[][];
  flowPath: Array<[number, number]>;
} {
  const { rows, cols, baseTiles, start, goal } = rule;
  const dr = [-1, 0, 1, 0];
  const dc = [0, 1, 0, -1];
  const opp = [2, 3, 0, 1];

  type Node = {
    r: number;
    c: number;
    enterDir: number | null;
    trail: Array<{ r: number; c: number; rot: number }>;
  };

  const queue: Node[] = [{ r: start[0], c: start[1], enterDir: null, trail: [{ r: start[0], c: start[1], rot: 0 }] }];
  const visited = new Set<string>([`${start[0]},${start[1]},start`]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const tileType = baseTiles[cur.r][cur.c];
    const baseOpen = PIPE_OPENINGS[tileType] || [];
    const fixed = tileType === 'START' || tileType === 'GOAL' || tileType === 'BLOCK';
    const rotOptions = fixed ? [0] : [0, 1, 2, 3];

    for (const rot of rotOptions) {
      const openDirs = baseOpen.map((d) => (d + rot) % 4);
      if (cur.enterDir !== null && !openDirs.includes(cur.enterDir)) continue;

      if (cur.r === goal[0] && cur.c === goal[1]) {
        const rotations = Array.from({ length: rows }, () => Array(cols).fill(0));
        const flowPath: Array<[number, number]> = [];
        for (const step of cur.trail) {
          rotations[step.r][step.c] = step.rot;
          flowPath.push([step.r, step.c]);
        }
        rotations[cur.r][cur.c] = rot;
        return { rotations, flowPath };
      }

      for (const outDir of openDirs) {
        if (outDir === cur.enterDir) continue;
        const nr = cur.r + dr[outDir];
        const nc = cur.c + dc[outDir];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (baseTiles[nr][nc] === 'BLOCK') continue;
        const nextEnter = opp[outDir];
        const stateKey = `${nr},${nc},${nextEnter}`;
        if (visited.has(stateKey)) continue;
        visited.add(stateKey);
        const nextTrail = [...cur.trail.slice(0, -1), { r: cur.r, c: cur.c, rot }, { r: nr, c: nc, rot: 0 }];
        queue.push({ r: nr, c: nc, enterDir: nextEnter, trail: nextTrail });
      }
    }
  }

  return {
    rotations: Array.from({ length: rows }, () => Array(cols).fill(0)),
    flowPath: [start, goal],
  };
}

export function solveBalanceScale(weights: number[]): { left: number[]; right: number[]; target: number } {
  const total = weights.reduce((a, b) => a + b, 0);
  const half = total / 2;
  const n = weights.length;
  for (let mask = 1; mask < (1 << n) - 1; mask++) {
    const left: number[] = [];
    const right: number[] = [];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        left.push(weights[i]);
        sum += weights[i];
      } else {
        right.push(weights[i]);
      }
    }
    if (sum === half) return { left, right, target: half };
  }
  return { left: weights.slice(0, Math.ceil(n / 2)), right: weights.slice(Math.ceil(n / 2)), target: half };
}

/**
 * Produces a rich, explicit written answer string for the Text Answer Box
 * (including human labels, solved paths, pan partitions, and exact keys).
 */
export function buildRichTextAnswer(q: ServerChallengeDef): string {
  const rule = q.validationRule;
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;

  if (rule.type === 'BALANCE_SCALE') {
    const sol = solveBalanceScale(rule.weights);
    return `Left Pan: [${sol.left.join(' + ')}] = ${sol.target}   |   Right Pan: [${sol.right.join(' + ')}] = ${sol.target}`;
  }

  if (rule.type === 'MAZE_GRID') {
    const path = solveMazeGrid(rule.grid);
    const steps = path.map(([r, c]) => `(${r},${c})`).join(' -> ');
    return `Shortest Valid Path (${path.length - 1} moves): ${steps}`;
  }

  if (rule.type === 'ROTATING_PIPE_GRID') {
    const { rotations, flowPath } = solvePipeGrid(rule);
    const pathStr = flowPath.map(([r, c]) => `(${r},${c})[${rotations[r][c] * 90} deg]`).join(' -> ');
    return `Solved Flow Path & Rotations: ${pathStr}`;
  }

  if (rule.type === 'EXACT_STRING') {
    const exp = rule.expected;
    // Try to enrich with human-readable label from options/modules/tokens/containers
    if (Array.isArray(cfg.options)) {
      const found = (cfg.options as Array<Record<string, unknown>>).find(
        (o) => String(o.id ?? o.value ?? '').toUpperCase() === exp.toUpperCase()
      );
      if (found?.label) return `[${exp}] ${String(found.label)}`;
    }
    if (Array.isArray(cfg.modules)) {
      const found = (cfg.modules as Array<Record<string, unknown>>).find(
        (m) => String(m.id ?? '').toUpperCase() === exp.toUpperCase()
      );
      if (found?.label) return `[${exp}] ${String(found.label)}`;
    }
    if (Array.isArray(cfg.tokens)) {
      const found = (cfg.tokens as Array<Record<string, unknown>>).find(
        (t) => String(t.id ?? '').toUpperCase() === exp.toUpperCase()
      );
      if (found?.label) return `[${exp}] ${String(found.label)}`;
    }
    if (Array.isArray(cfg.containers)) {
      for (const cont of cfg.containers as Array<Record<string, unknown>>) {
        const comps = (cont.compartments as Array<Record<string, unknown>>) || [];
        const match = comps.find((cp) => String(cp.collectId ?? '').toUpperCase() === exp.toUpperCase());
        if (match) {
          return `[${exp}] ${String(cont.label ?? '')} -> ${String(match.label ?? '')}: ${String(match.item ?? '')}`;
        }
      }
    }
    return exp;
  }

  if (rule.type === 'EXACT_NUMBER') {
    const unit = typeof cfg.unit === 'string' && cfg.unit.trim() ? ` ${cfg.unit.trim()}` : '';
    return `${rule.expected}${unit}${rule.tolerance ? ` (+/- ${rule.tolerance})` : ''}`;
  }

  return formatBaseAnswer(rule);
}

/* ============================================================================
 * VECTOR ICON HELPERS (SHAPES, CHECKMARKS, GLOWING FRAMES)
 * ========================================================================== */

function drawGlyphShape(
  doc: PDFKit.PDFDocument,
  shape: string,
  cx: number,
  cy: number,
  r: number,
  strokeColor: string,
  fillColor?: string
) {
  const s = shape.toLowerCase();
  doc.save();
  doc.lineWidth(1.8);
  if (s.includes('circle') || s.includes('ring') || s.includes('orb')) {
    doc.circle(cx, cy, r);
    if (fillColor) doc.fillAndStroke(fillColor, strokeColor);
    else doc.stroke(strokeColor);
  } else if (s.includes('triangle') || s.includes('tri')) {
    doc
      .moveTo(cx, cy - r)
      .lineTo(cx + r * 0.95, cy + r * 0.8)
      .lineTo(cx - r * 0.95, cy + r * 0.8)
      .closePath();
    if (fillColor) doc.fillAndStroke(fillColor, strokeColor);
    else doc.stroke(strokeColor);
  } else if (s.includes('square') || s.includes('quad') || s.includes('box')) {
    doc.rect(cx - r * 0.82, cy - r * 0.82, r * 1.64, r * 1.64);
    if (fillColor) doc.fillAndStroke(fillColor, strokeColor);
    else doc.stroke(strokeColor);
  } else if (s.includes('star') || s.includes('nova')) {
    const spikes = 5;
    const outerR = r;
    const innerR = r * 0.44;
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? outerR : innerR;
      const angle = (Math.PI / spikes) * i - Math.PI / 2;
      const px = cx + Math.cos(angle) * rad;
      const py = cy + Math.sin(angle) * rad;
      if (i === 0) doc.moveTo(px, py);
      else doc.lineTo(px, py);
    }
    doc.closePath();
    if (fillColor) doc.fillAndStroke(fillColor, strokeColor);
    else doc.stroke(strokeColor);
  } else {
    // Hexagon fallback
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) doc.moveTo(px, py);
      else doc.lineTo(px, py);
    }
    doc.closePath();
    if (fillColor) doc.fillAndStroke(fillColor, strokeColor);
    else doc.stroke(strokeColor);
  }
  doc.restore();
}

function drawCheckBadge(doc: PDFKit.PDFDocument, x: number, y: number, label = 'CORRECT') {
  doc.save();
  const w = Math.max(54, label.length * 5.4 + 14);
  doc.roundedRect(x, y, w, 14, 3).fill('#059669');
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(7)
    .text(sanitizePdfText(label), x + 2, y + 3.5, { width: w - 4, align: 'center', lineBreak: false });
  doc.restore();
}

/* ============================================================================
 * INDIVIDUAL PUZZLE VISUAL RENDERERS (ALL 23 STATION MODES)
 * ========================================================================== */

function renderWiringVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const sources = (Array.isArray(cfg.sources) ? cfg.sources : []) as Array<Record<string, unknown>>;
  const targets = (Array.isArray(cfg.targets) ? cfg.targets : []) as Array<Record<string, unknown>>;
  const expectedMap = q.validationRule.type === 'MAP_EXACT' ? q.validationRule.expected : {};

  const count = Math.max(sources.length, targets.length, 1);
  const colW = Math.min(168, inner.w * 0.34);
  const leftColX = inner.x + 12;
  const rightColX = inner.x + inner.w - colW - 12;
  const rowGap = 10;
  const availH = inner.h - 26;
  const boxH = Math.min(44, Math.max(28, (availH - rowGap * (count - 1)) / count));
  const totalBlockH = count * boxH + (count - 1) * rowGap;
  const startY = inner.y + 18 + Math.max(0, (availH - totalBlockH) / 2);

  // Column labels
  doc.save();
  doc.fillColor('#94A3B8').font('Helvetica-Bold').fontSize(7.5);
  doc.text('SOURCE FEEDER TERMINALS', leftColX, inner.y + 4, { width: colW, lineBreak: false });
  doc.text('TARGET BUS SOCKETS', rightColX, inner.y + 4, { width: colW, align: 'right', lineBreak: false });
  doc.restore();

  const wirePalette = ['#00E5FF', '#00FF9D', '#F59E0B', '#FF5C85', '#A78BFA', '#38BDF8'];
  const srcPorts: Record<string, { x: number; y: number; color: string; idx: number }> = {};
  const tgtPorts: Record<string, { x: number; y: number }> = {};

  sources.forEach((src, i) => {
    const id = String(src.id ?? `S${i + 1}`);
    const label = sanitizePdfText(src.label ?? id);
    const y = startY + i * (boxH + rowGap);
    const color = wirePalette[i % wirePalette.length];

    doc.save();
    doc.roundedRect(leftColX, y, colW, boxH, 5).fill('#10192D').stroke(includeAnswers ? color : '#2B3B59');
    doc.rect(leftColX, y + 4, 3, boxH - 8).fill(color);

    if (typeof src.symbol === 'string') {
      drawGlyphShape(doc, src.symbol, leftColX + 16, y + boxH / 2, 6, color);
    }

    const textStartX = typeof src.symbol === 'string' ? leftColX + 28 : leftColX + 10;
    doc
      .fillColor(color)
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(`[${id}]`, textStartX, y + 6, { width: colW - 36, lineBreak: false });
    doc
      .fillColor('#E2E8F0')
      .font('Helvetica')
      .fontSize(8)
      .text(label, textStartX, y + 17, { width: colW - (textStartX - leftColX) - 16, height: boxH - 18, ellipsis: true });

    // Port node
    const portX = leftColX + colW;
    const portY = y + boxH / 2;
    doc.circle(portX, portY, 5).fillAndStroke(color, '#070D19');
    srcPorts[id] = { x: portX, y: portY, color, idx: i + 1 };
    doc.restore();
  });

  targets.forEach((tgt, i) => {
    const id = String(tgt.id ?? `T${i + 1}`);
    const label = sanitizePdfText(tgt.label ?? id);
    const y = startY + i * (boxH + rowGap);

    doc.save();
    doc.roundedRect(rightColX, y, colW, boxH, 5).fill('#10192D').stroke(includeAnswers ? '#10B981' : '#2B3B59');
    const portX = rightColX;
    const portY = y + boxH / 2;
    doc.circle(portX, portY, 5).fillAndStroke('#1E293B', '#64748B');
    tgtPorts[id] = { x: portX, y: portY };

    doc
      .fillColor('#94A3B8')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(`[${id}]`, rightColX + 12, y + 6, { width: colW - 20, lineBreak: false });
    doc
      .fillColor('#E2E8F0')
      .font('Helvetica')
      .fontSize(8)
      .text(label, rightColX + 12, y + 17, { width: colW - 20, height: boxH - 18, ellipsis: true });
    doc.restore();
  });

  // Middle patch bay guide or solved wires
  if (includeAnswers) {
    Object.entries(expectedMap).forEach(([srcId, tgtId], idx) => {
      const s = srcPorts[srcId];
      const t = tgtPorts[String(tgtId)];
      if (!s || !t) return;
      const midX = (s.x + t.x) / 2;
      const cpOffset = (idx - 1.5) * 14;

      doc.save();
      // Subtle glow underlay
      doc
        .moveTo(s.x + 5, s.y)
        .bezierCurveTo(midX + cpOffset, s.y, midX - cpOffset, t.y, t.x - 5, t.y)
        .lineWidth(5)
        .strokeOpacity(0.24)
        .stroke(s.color);
      // Crisp wire core
      doc
        .moveTo(s.x + 5, s.y)
        .bezierCurveTo(midX + cpOffset, s.y, midX - cpOffset, t.y, t.x - 5, t.y)
        .lineWidth(2.2)
        .strokeOpacity(1)
        .stroke(s.color);
      // Colored target dot
      doc.circle(t.x, t.y, 4.5).fill(s.color);

      // Wire tag pill near source side
      const tagX = s.x + 14 + (idx % 2) * 32;
      const tagY = s.y + (t.y - s.y) * 0.22 - 7;
      doc.roundedRect(tagX, tagY, 44, 13, 3).fill('#070D19').stroke(s.color);
      doc
        .fillColor(s.color)
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .text(`${srcId}->${String(tgtId)}`, tagX + 2, tagY + 3, { width: 40, align: 'center', lineBreak: false });
      doc.restore();
    });
  } else {
    // Unpatched center guide box
    const midX = leftColX + colW + 18;
    const midW = rightColX - midX - 18;
    if (midW > 50) {
      doc.save();
      doc
        .roundedRect(midX, startY + totalBlockH / 2 - 22, midW, 44, 5)
        .dash(4, { space: 3 })
        .stroke('#334155');
      doc
        .undash()
        .fillColor(accentHex)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('PATCH BAY OPEN', midX + 4, startY + totalBlockH / 2 - 11, { width: midW - 8, align: 'center' });
      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(7.2)
        .text('Connect each feeder\nto matching socket', midX + 4, startY + totalBlockH / 2 + 1, {
          width: midW - 8,
          align: 'center',
        });
      doc.restore();
    }
  }
}

function renderMazeGridVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const grid = (Array.isArray(cfg.grid)
    ? cfg.grid
    : q.validationRule.type === 'MAZE_GRID'
      ? q.validationRule.grid
      : []) as string[];
  const rows = grid.length || 1;
  const cols = grid[0]?.length || 1;

  const cellSize = Math.min(44, Math.floor((inner.h - 28) / rows), Math.floor((inner.w - 150) / cols));
  const gridW = cellSize * cols;
  const gridH = cellSize * rows;
  const startX = inner.x + Math.max(14, (inner.w - 120 - gridW) / 2);
  const startY = inner.y + Math.max(14, (inner.h - gridH) / 2);

  const solvedPath = includeAnswers ? solveMazeGrid(grid) : [];
  const pathSet = new Set(solvedPath.map(([r, c]) => `${r},${c}`));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = grid[r][c];
      const cx = startX + c * cellSize;
      const cy = startY + r * cellSize;
      const onPath = pathSet.has(`${r},${c}`);

      doc.save();
      if (ch === '#') {
        doc.roundedRect(cx + 1.5, cy + 1.5, cellSize - 3, cellSize - 3, 3).fill('#1E293B').stroke('#334155');
        // Diagonal hatch inside wall
        doc
          .moveTo(cx + 5, cy + cellSize - 5)
          .lineTo(cx + cellSize - 5, cy + 5)
          .lineWidth(0.7)
          .stroke('#475569');
      } else if (ch === 'S') {
        doc.roundedRect(cx + 1.5, cy + 1.5, cellSize - 3, cellSize - 3, 4).fill('#0369A1').stroke('#38BDF8');
        doc
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(Math.min(14, cellSize * 0.42))
          .text('S', cx, cy + cellSize * 0.28, { width: cellSize, align: 'center', lineBreak: false });
      } else if (ch === 'G') {
        doc.roundedRect(cx + 1.5, cy + 1.5, cellSize - 3, cellSize - 3, 4).fill('#059669').stroke('#34D399');
        doc
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(Math.min(14, cellSize * 0.42))
          .text('G', cx, cy + cellSize * 0.28, { width: cellSize, align: 'center', lineBreak: false });
      } else {
        doc
          .roundedRect(cx + 1.5, cy + 1.5, cellSize - 3, cellSize - 3, 3)
          .fill(onPath ? '#064E3B' : '#0B1324')
          .stroke(onPath ? '#10B981' : '#1E2D47');
      }
      doc.restore();
    }
  }

  // Draw glowing traced path overlay when includeAnswers is true
  if (includeAnswers && solvedPath.length >= 2) {
    doc.save();
    for (let i = 0; i < solvedPath.length - 1; i++) {
      const [r1, c1] = solvedPath[i];
      const [r2, c2] = solvedPath[i + 1];
      const x1 = startX + c1 * cellSize + cellSize / 2;
      const y1 = startY + r1 * cellSize + cellSize / 2;
      const x2 = startX + c2 * cellSize + cellSize / 2;
      const y2 = startY + r2 * cellSize + cellSize / 2;

      doc.moveTo(x1, y1).lineTo(x2, y2).lineWidth(5).strokeOpacity(0.28).stroke('#00FF9D');
      doc.moveTo(x1, y1).lineTo(x2, y2).lineWidth(2.4).strokeOpacity(1).stroke('#00FF9D');
    }
    solvedPath.forEach(([r, c], idx) => {
      if (idx === 0 || idx === solvedPath.length - 1) return;
      const px = startX + c * cellSize + cellSize / 2;
      const py = startY + r * cellSize + cellSize / 2;
      doc.circle(px, py, Math.max(4, cellSize * 0.16)).fill('#00FF9D');
      doc
        .fillColor('#04110B')
        .font('Helvetica-Bold')
        .fontSize(6.5)
        .text(String(idx), px - 6, py - 3, { width: 12, align: 'center', lineBreak: false });
    });
    doc.restore();
  }

  // Right Legend Panel
  const legX = startX + gridW + 18;
  const legW = Math.max(95, inner.x + inner.w - legX - 10);
  doc.save();
  doc.roundedRect(legX, startY, legW, Math.min(gridH, 160), 5).fill('#0E1729').stroke('#223252');
  doc
    .fillColor(accentHex)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text('GRID LEGEND', legX + 10, startY + 10, { width: legW - 20 });

  const items: Array<{ color: string; label: string }> = [
    { color: '#0369A1', label: 'S = Start Node' },
    { color: '#059669', label: 'G = Goal Node' },
    { color: '#1E293B', label: '# = Blocked Wall' },
    { color: '#0B1324', label: '. = Open Tile' },
  ];
  if (includeAnswers) items.push({ color: '#00FF9D', label: `Solved: ${solvedPath.length - 1} steps` });

  items.forEach((it, idx) => {
    const iy = startY + 28 + idx * 20;
    doc.roundedRect(legX + 10, iy, 11, 11, 2).fill(it.color).stroke('#475569');
    doc
      .fillColor('#CBD5E1')
      .font('Helvetica')
      .fontSize(7.8)
      .text(it.label, legX + 26, iy + 1.5, { width: legW - 34, lineBreak: false });
  });
  doc.restore();
}

function renderRotatingPipesVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  if (q.validationRule.type !== 'ROTATING_PIPE_GRID') return;
  const rule = q.validationRule;
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const initRot = (Array.isArray(cfg.initialRotations)
    ? cfg.initialRotations
    : Array.from({ length: rule.rows }, () => Array(rule.cols).fill(0))) as number[][];

  const solved = includeAnswers ? solvePipeGrid(rule) : null;
  const activeRot = solved ? solved.rotations : initRot;
  const flowSet = new Set((solved?.flowPath ?? []).map(([r, c]) => `${r},${c}`));

  const cellSize = Math.min(50, Math.floor((inner.h - 26) / rule.rows), Math.floor((inner.w - 150) / rule.cols));
  const gridW = cellSize * rule.cols;
  const gridH = cellSize * rule.rows;
  const startX = inner.x + Math.max(14, (inner.w - 125 - gridW) / 2);
  const startY = inner.y + Math.max(12, (inner.h - gridH) / 2);

  for (let r = 0; r < rule.rows; r++) {
    for (let c = 0; c < rule.cols; c++) {
      const tileType = rule.baseTiles[r][c];
      const rot = (activeRot[r]?.[c] ?? 0) % 4;
      const cx = startX + c * cellSize;
      const cy = startY + r * cellSize;
      const midX = cx + cellSize / 2;
      const midY = cy + cellSize / 2;
      const isFlow = flowSet.has(`${r},${c}`);

      doc.save();
      doc
        .roundedRect(cx + 1.5, cy + 1.5, cellSize - 3, cellSize - 3, 4)
        .fill(tileType === 'BLOCK' ? '#1E293B' : isFlow ? '#063729' : '#0B1324')
        .stroke(isFlow ? '#10B981' : '#24344D');

      if (tileType === 'BLOCK') {
        doc
          .moveTo(cx + 8, cy + 8)
          .lineTo(cx + cellSize - 8, cy + cellSize - 8)
          .moveTo(cx + cellSize - 8, cy + 8)
          .lineTo(cx + 8, cy + cellSize - 8)
          .lineWidth(1.5)
          .stroke('#475569');
      } else {
        const baseOpen = PIPE_OPENINGS[tileType] || [];
        const openDirs = baseOpen.map((d) => (d + rot) % 4);
        const pipeColor = isFlow ? '#00FF9D' : tileType === 'START' ? '#38BDF8' : tileType === 'GOAL' ? '#34D399' : '#64748B';
        const arm = cellSize / 2 - 2;
        const dirVec: Array<[number, number]> = [
          [0, -arm],
          [arm, 0],
          [0, arm],
          [-arm, 0],
        ];

        // Outer metallic casing
        for (const d of openDirs) {
          const [dx, dy] = dirVec[d];
          doc.moveTo(midX, midY).lineTo(midX + dx, midY + dy).lineWidth(9).lineCap('round').stroke('#1E293B');
          doc.moveTo(midX, midY).lineTo(midX + dx, midY + dy).lineWidth(4.5).lineCap('round').stroke(pipeColor);
        }
        doc.circle(midX, midY, 5.5).fill(pipeColor);

        if (tileType === 'START' || tileType === 'GOAL') {
          doc
            .fillColor('#04110B')
            .font('Helvetica-Bold')
            .fontSize(6.5)
            .text(tileType === 'START' ? 'S' : 'G', midX - 4, midY - 3, { width: 8, align: 'center', lineBreak: false });
        } else if (includeAnswers && isFlow) {
          doc
            .fillColor('#A7F3D0')
            .font('Helvetica-Bold')
            .fontSize(6)
            .text(`${rot * 90}d`, cx + 3, cy + cellSize - 11, { width: cellSize - 6, align: 'right', lineBreak: false });
        }
      }
      doc.restore();
    }
  }

  // Right status card
  const infoX = startX + gridW + 18;
  const infoW = Math.max(100, inner.x + inner.w - infoX - 10);
  doc.save();
  doc.roundedRect(infoX, startY, infoW, Math.min(gridH, 160), 5).fill('#0E1729').stroke('#223252');
  doc
    .fillColor(includeAnswers ? '#00FF9D' : accentHex)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(includeAnswers ? 'SOLVED FLOW' : 'PIPE CONDUIT', infoX + 10, startY + 10, { width: infoW - 20 });
  doc
    .fillColor('#CBD5E1')
    .font('Helvetica')
    .fontSize(7.6)
    .text(
      includeAnswers
        ? `Continuous pressurized flow locked from Start (${rule.start.join(',')}) to Goal (${rule.goal.join(',')}).\n\nRotation angles shown on each active tile (0d / 90d / 180d / 270d).`
        : `Rotate unlocked pipe segments clockwise until continuous flow connects Start (${rule.start.join(',')}) to Goal (${rule.goal.join(',')}).`,
      infoX + 10,
      startY + 26,
      { width: infoW - 20, lineGap: 2 }
    );
  doc.restore();
}

function renderBalanceScaleVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const weights =
    q.validationRule.type === 'BALANCE_SCALE'
      ? q.validationRule.weights
      : Array.isArray(q.interactiveConfig?.weights)
        ? (q.interactiveConfig.weights as number[])
        : [];
  const sol = solveBalanceScale(weights);

  const cx = inner.x + inner.w / 2;
  const beamY = inner.y + 62;
  const beamHalf = Math.min(155, inner.w * 0.34);
  const panY = inner.y + 136;
  const panW = 132;

  doc.save();
  // Central vertical pillar & fulcrum triangle
  doc.rect(cx - 5, beamY, 10, 108).fill('#334155');
  doc.roundedRect(cx - 48, beamY + 106, 96, 14, 4).fill('#1E293B').stroke('#475569');
  doc
    .moveTo(cx, beamY - 12)
    .lineTo(cx + 12, beamY + 6)
    .lineTo(cx - 12, beamY + 6)
    .closePath()
    .fill(includeAnswers ? '#00FF9D' : accentHex);

  // Balance beam
  doc.roundedRect(cx - beamHalf, beamY - 4, beamHalf * 2, 8, 4).fill(includeAnswers ? '#10B981' : '#64748B');

  // Left & right pan hanger cables + pans
  const leftPanX = cx - beamHalf + 10;
  const rightPanX = cx + beamHalf - 10;

  [
    { px: leftPanX, label: 'LEFT PAN', vals: includeAnswers ? sol.left : [], total: includeAnswers ? sol.target : '?' },
    { px: rightPanX, label: 'RIGHT PAN', vals: includeAnswers ? sol.right : [], total: includeAnswers ? sol.target : '?' },
  ].forEach((pan) => {
    doc
      .moveTo(pan.px, beamY + 4)
      .lineTo(pan.px - panW * 0.42, panY)
      .moveTo(pan.px, beamY + 4)
      .lineTo(pan.px + panW * 0.42, panY)
      .lineWidth(1.3)
      .stroke('#64748B');

    // Pan tray
    doc
      .roundedRect(pan.px - panW / 2, panY, panW, 12, 4)
      .fill(includeAnswers ? '#065F46' : '#1E293B')
      .stroke(includeAnswers ? '#00FF9D' : '#475569');

    // Pan label & sum
    doc
      .fillColor(includeAnswers ? '#00FF9D' : '#94A3B8')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(`${pan.label} = ${pan.total}`, pan.px - panW / 2, panY + 17, { width: panW, align: 'center', lineBreak: false });

    // Draw weights resting on the pan in Answer Key mode
    if (includeAnswers && pan.vals.length > 0) {
      const chipW = Math.min(34, (panW - 10) / pan.vals.length - 4);
      const totalChipsW = pan.vals.length * chipW + (pan.vals.length - 1) * 4;
      let wx = pan.px - totalChipsW / 2;
      for (const wVal of pan.vals) {
        doc.roundedRect(wx, panY - 26, chipW, 24, 4).fill('#10B981').stroke('#A7F3D0');
        doc
          .fillColor('#04110B')
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text(String(wVal), wx, panY - 18, { width: chipW, align: 'center', lineBreak: false });
        wx += chipW + 4;
      }
    }
  });

  // Top status indicator
  doc.roundedRect(cx - 88, inner.y + 12, 176, 22, 4).fill('#10192D').stroke(includeAnswers ? '#10B981' : '#334155');
  doc
    .fillColor(includeAnswers ? '#00FF9D' : accentHex)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text(
      includeAnswers ? `EQUILIBRIUM: ${sol.target} = ${sol.target}` : `TARGET EACH PAN: ${sol.target} UNITS`,
      cx - 84,
      inner.y + 19,
      { width: 168, align: 'center', lineBreak: false }
    );

  // Bottom Weight Tray (always displays full inventory of weights)
  const trayY = inner.y + inner.h - 46;
  doc.roundedRect(inner.x + 20, trayY, inner.w - 40, 36, 5).fill('#0E1729').stroke('#223252');
  doc
    .fillColor('#94A3B8')
    .font('Helvetica-Bold')
    .fontSize(7.2)
    .text('AVAILABLE CALIBRATION WEIGHTS:', inner.x + 30, trayY + 6, { lineBreak: false });

  const chipW = 36;
  const gap = 8;
  const rowW = weights.length * chipW + Math.max(0, weights.length - 1) * gap;
  let bx = inner.x + Math.max(30, (inner.w - rowW) / 2);
  for (const wVal of weights) {
    doc.roundedRect(bx, trayY + 16, chipW, 16, 3).fill('#1E293B').stroke(accentHex);
    doc
      .fillColor('#F8FAFC')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(String(wVal), bx, trayY + 20, { width: chipW, align: 'center', lineBreak: false });
    bx += chipW + gap;
  }
  doc.restore();
}

function renderToggleSwitchesVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const switches = (Array.isArray(cfg.switches) ? cfg.switches : []) as Array<Record<string, unknown>>;
  const winningMap =
    q.validationRule.type === 'ANY_OF_MAPS' && q.validationRule.expectedList.length > 0
      ? q.validationRule.expectedList[0]
      : {};

  const ruleDesc = typeof cfg.ruleDescription === 'string' ? sanitizePdfText(cfg.ruleDescription) : '';
  if (ruleDesc) {
    doc.save();
    doc.roundedRect(inner.x + 14, inner.y + 8, inner.w - 28, 28, 4).fill('#0F1A2E').stroke('#233554');
    doc
      .fillColor('#CBD5E1')
      .font('Helvetica')
      .fontSize(8)
      .text(ruleDesc, inner.x + 22, inner.y + 16, { width: inner.w - 44, height: 16, ellipsis: true });
    doc.restore();
  }

  const count = Math.max(1, switches.length);
  const gap = 12;
  const cardW = Math.min(104, (inner.w - 28 - gap * (count - 1)) / count);
  const totalW = count * cardW + (count - 1) * gap;
  const startX = inner.x + (inner.w - totalW) / 2;
  const cardY = inner.y + 48;
  const cardH = inner.h - 62;

  switches.forEach((sw, idx) => {
    const id = String(sw.id ?? idx + 1);
    const label = sanitizePdfText(sw.label ?? `Switch ${id}`);
    const isOn = Boolean(winningMap[id]);
    const x = startX + idx * (cardW + gap);

    doc.save();
    doc
      .roundedRect(x, cardY, cardW, cardH, 6)
      .fill('#10192D')
      .stroke(includeAnswers ? (isOn ? '#10B981' : '#EF4444') : '#2B3B59');

    // Status LED
    const ledColor = includeAnswers ? (isOn ? '#00FF9D' : '#F43F5E') : '#475569';
    doc.circle(x + cardW / 2, cardY + 16, 5).fill(ledColor);

    // Physical toggle switch track
    const trackW = 28;
    const trackH = 54;
    const tx = x + (cardW - trackW) / 2;
    const ty = cardY + 30;
    doc.roundedRect(tx, ty, trackW, trackH, 14).fill('#070D19').stroke('#334155');

    // Lever knob position
    const knobY = includeAnswers ? (isOn ? ty + 4 : ty + trackH - 24) : ty + (trackH - 20) / 2;
    doc
      .roundedRect(tx + 4, knobY, trackW - 8, 20, 8)
      .fill(includeAnswers ? (isOn ? '#10B981' : '#64748B') : accentHex);

    // State label
    const stateText = includeAnswers ? (isOn ? 'ON (TRUE)' : 'OFF (FALSE)') : 'SET STATE';
    doc
      .fillColor(includeAnswers ? (isOn ? '#00FF9D' : '#FDA4AF') : '#94A3B8')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text(stateText, x + 4, ty + trackH + 8, { width: cardW - 8, align: 'center', lineBreak: false });

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(`[${id}]`, x + 4, ty + trackH + 22, { width: cardW - 8, align: 'center', lineBreak: false });
    doc
      .fillColor('#CBD5E1')
      .font('Helvetica')
      .fontSize(7.2)
      .text(label, x + 6, ty + trackH + 34, { width: cardW - 12, align: 'center', height: 22, ellipsis: true });
    doc.restore();
  });
}

function renderSequenceOrderVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const rawItems = (Array.isArray(cfg.items) ? cfg.items : []) as Array<Record<string, unknown>>;
  const expected = q.validationRule.type === 'ORDERED_LIST' ? q.validationRule.expected : [];
  const itemById = new Map(rawItems.map((it) => [String(it.id ?? ''), sanitizePdfText(it.label ?? it.id ?? '')]));

  const displayList = includeAnswers
    ? expected.map((id, idx) => ({ step: idx + 1, id, label: itemById.get(id) ?? id }))
    : rawItems.map((it, idx) => ({
        step: idx + 1,
        id: String(it.id ?? idx + 1),
        label: sanitizePdfText(it.label ?? it.id ?? ''),
      }));

  doc.save();
  doc
    .fillColor(includeAnswers ? '#00FF9D' : accentHex)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(
      includeAnswers ? 'VERIFIED EXECUTION SEQUENCE (TOP TO BOTTOM)' : 'UNORDERED ITEMS — ARRANGE IN EXACT SEQUENCE',
      inner.x + 14,
      inner.y + 8,
      { width: inner.w - 28, lineBreak: false }
    );
  doc.restore();

  const count = Math.max(1, displayList.length);
  const availH = inner.h - 32;
  const gap = 7;
  const rowH = Math.min(34, Math.max(22, (availH - gap * (count - 1)) / count));
  const startY = inner.y + 24 + Math.max(0, (availH - (count * rowH + (count - 1) * gap)) / 2);

  displayList.forEach((row, idx) => {
    const y = startY + idx * (rowH + gap);
    doc.save();
    doc
      .roundedRect(inner.x + 14, y, inner.w - 28, rowH, 5)
      .fill(includeAnswers ? '#063B2B' : '#10192D')
      .stroke(includeAnswers ? '#10B981' : '#2B3B59');

    // Step badge
    doc
      .roundedRect(inner.x + 20, y + 4, 48, rowH - 8, 3)
      .fill(includeAnswers ? '#059669' : '#1E293B');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text(includeAnswers ? `STEP ${row.step}` : `ITEM ${row.step}`, inner.x + 20, y + rowH / 2 - 4, {
        width: 48,
        align: 'center',
        lineBreak: false,
      });

    doc
      .fillColor(includeAnswers ? '#A7F3D0' : accentHex)
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .text(`[${row.id}]`, inner.x + 76, y + rowH / 2 - 4.5, { width: 70, lineBreak: false });

    doc
      .fillColor('#F8FAFC')
      .font('Helvetica')
      .fontSize(8.3)
      .text(row.label, inner.x + 148, y + rowH / 2 - 4.5, {
        width: inner.w - 170,
        height: rowH - 6,
        ellipsis: true,
      });
    doc.restore();
  });
}

function renderHiddenObjectVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const containers = (Array.isArray(cfg.containers) ? cfg.containers : []) as Array<Record<string, unknown>>;
  const expectedId = q.validationRule.type === 'EXACT_STRING' ? q.validationRule.expected.toUpperCase() : '';

  const count = Math.max(1, containers.length);
  const gap = 10;
  const cardW = (inner.w - 24 - gap * (count - 1)) / count;
  const cardH = inner.h - 24;
  const cardY = inner.y + 12;

  containers.forEach((cont, idx) => {
    const x = inner.x + 12 + idx * (cardW + gap);
    const comps = (Array.isArray(cont.compartments) ? cont.compartments : []) as Array<Record<string, unknown>>;
    const hasWinning = comps.some((cp) => String(cp.collectId ?? '').toUpperCase() === expectedId);

    doc.save();
    doc
      .roundedRect(x, cardY, cardW, cardH, 6)
      .fill(includeAnswers && hasWinning ? '#063327' : '#0E172A')
      .stroke(includeAnswers && hasWinning ? '#00FF9D' : '#2A3B59');

    // Cabinet top bar
    doc.roundedRect(x + 1, cardY + 1, cardW - 2, 30, 5).fill(includeAnswers && hasWinning ? '#065F46' : '#162238');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(8.8)
      .text(sanitizePdfText(cont.label ?? `Bay ${idx + 1}`), x + 8, cardY + 5, { width: cardW - 16, lineBreak: false });
    doc
      .fillColor(includeAnswers && hasWinning ? '#A7F3D0' : accentHex)
      .font('Helvetica')
      .fontSize(7.2)
      .text(sanitizePdfText(cont.subtitle ?? 'Storage Unit'), x + 8, cardY + 17, { width: cardW - 16, lineBreak: false });

    // Compartments inside cabinet
    const compGap = 8;
    const compAvailH = cardH - 42;
    const compH = Math.min(72, (compAvailH - compGap * Math.max(0, comps.length - 1)) / Math.max(1, comps.length));

    comps.forEach((cp, cIdx) => {
      const cy = cardY + 38 + cIdx * (compH + compGap);
      const collectId = String(cp.collectId ?? '');
      const isWinner = includeAnswers && collectId.toUpperCase() === expectedId;

      doc
        .roundedRect(x + 7, cy, cardW - 14, compH, 4)
        .fill(isWinner ? '#064E3B' : '#080E1C')
        .stroke(isWinner ? '#00FF9D' : collectId ? '#334155' : '#1E293B');

      doc
        .fillColor(isWinner ? '#00FF9D' : '#94A3B8')
        .font('Helvetica-Bold')
        .fontSize(7)
        .text(sanitizePdfText(cp.label ?? 'Drawer'), x + 12, cy + 5, { width: cardW - 24, lineBreak: false });

      doc
        .fillColor('#F1F5F9')
        .font('Helvetica')
        .fontSize(7.4)
        .text(sanitizePdfText(cp.item ?? ''), x + 12, cy + 16, {
          width: cardW - 24,
          height: compH - 30,
          ellipsis: true,
        });

      if (collectId) {
        doc
          .fillColor(isWinner ? '#00FF9D' : '#64748B')
          .font('Helvetica-Bold')
          .fontSize(6.6)
          .text(
            isWinner ? `COLLECTED: ${collectId}` : `ID: ${collectId}`,
            x + 12,
            cy + compH - 13,
            { width: cardW - 24, lineBreak: false }
          );
      }
    });
    doc.restore();
  });
}

function renderDetectiveChoiceVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const questionText = sanitizePdfText(cfg.question ?? cfg.prompt ?? q.instructions);
  const options = (Array.isArray(cfg.options) ? cfg.options : []) as Array<Record<string, unknown> | string>;
  const expected = q.validationRule.type === 'EXACT_STRING' ? q.validationRule.expected.toUpperCase() : '';

  doc.save();
  // Question bar inside terminal
  doc.roundedRect(inner.x + 12, inner.y + 8, inner.w - 24, 38, 5).fill('#101B30').stroke('#24385A');
  doc
    .fillColor(accentHex)
    .font('Helvetica-Bold')
    .fontSize(7)
    .text('EVIDENCE QUERY (SINGLE ATTEMPT ONLY):', inner.x + 20, inner.y + 13, { lineBreak: false });
  doc
    .fillColor('#F8FAFC')
    .font('Helvetica-Bold')
    .fontSize(8.4)
    .text(questionText, inner.x + 20, inner.y + 23, { width: inner.w - 40, height: 22, ellipsis: true });
  doc.restore();

  // 2x2 Option Grid
  const cols = 2;
  const rows = Math.max(1, Math.ceil(options.length / cols));
  const gapX = 12;
  const gapY = 12;
  const gridTop = inner.y + 56;
  const gridH = inner.h - 68;
  const cardW = (inner.w - 24 - gapX) / cols;
  const cardH = Math.min(72, (gridH - gapY * (rows - 1)) / rows);
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  options.forEach((opt, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = inner.x + 12 + c * (cardW + gapX);
    const y = gridTop + r * (cardH + gapY);

    const optId = typeof opt === 'string' ? opt : String(opt.id ?? opt.value ?? letters[idx]);
    const optLabel = typeof opt === 'string' ? opt : sanitizePdfText(opt.label ?? opt.text ?? optId);
    const isCorrect = includeAnswers && optId.toUpperCase() === expected;

    doc.save();
    doc
      .roundedRect(x, y, cardW, cardH, 6)
      .fill(isCorrect ? '#064E3B' : '#0D1526')
      .stroke(isCorrect ? '#00FF9D' : '#263654');

    // Option Letter Circle
    doc.circle(x + 19, y + cardH / 2, 11).fill(isCorrect ? '#00FF9D' : '#1E293B');
    doc
      .fillColor(isCorrect ? '#04110B' : '#CBD5E1')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(letters[idx] ?? String(idx + 1), x + 11, y + cardH / 2 - 4.5, { width: 16, align: 'center', lineBreak: false });

    doc
      .fillColor(isCorrect ? '#A7F3D0' : '#94A3B8')
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .text(`[${optId}]`, x + 37, y + 10, { width: cardW - 96, lineBreak: false });

    doc
      .fillColor('#FFFFFF')
      .font(isCorrect ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(8.4)
      .text(optLabel, x + 37, y + 22, { width: cardW - 46, height: cardH - 26, ellipsis: true });

    if (isCorrect) {
      drawCheckBadge(doc, x + cardW - 60, y + 6, 'CORRECT');
    }
    doc.restore();
  });
}

function renderTechnicalDiagnosisVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const telemetry = (Array.isArray(cfg.telemetry) ? cfg.telemetry : []) as Array<Record<string, unknown>>;
  const modules = (Array.isArray(cfg.modules) ? cfg.modules : []) as Array<Record<string, unknown>>;
  const expected = q.validationRule.type === 'EXACT_STRING' ? q.validationRule.expected.toUpperCase() : '';

  // Top Half: Live Telemetry Gauges
  const telCount = Math.max(1, telemetry.length);
  const telGap = 8;
  const telW = (inner.w - 24 - telGap * (telCount - 1)) / telCount;
  const telY = inner.y + 18;
  const telH = 62;

  doc.save();
  doc.fillColor(accentHex).font('Helvetica-Bold').fontSize(7.4).text('LIVE SENSOR TELEMETRY READOUTS', inner.x + 12, inner.y + 6);
  doc.restore();

  telemetry.forEach((t, idx) => {
    const x = inner.x + 12 + idx * (telW + telGap);
    doc.save();
    doc.roundedRect(x, telY, telW, telH, 5).fill('#0D1629').stroke('#223352');
    doc
      .fillColor('#94A3B8')
      .font('Helvetica')
      .fontSize(7)
      .text(sanitizePdfText(t.label ?? ''), x + 7, telY + 7, { width: telW - 14, height: 22, ellipsis: true });
    doc
      .fillColor('#38BDF8')
      .font('Courier-Bold')
      .fontSize(10.5)
      .text(sanitizePdfText(t.value ?? ''), x + 7, telY + 34, { width: telW - 14, lineBreak: false });
    doc.restore();
  });

  // Bottom Half: 2x2 Fault Isolation Modules
  const modLabelY = telY + telH + 10;
  doc.save();
  doc
    .fillColor('#F59E0B')
    .font('Helvetica-Bold')
    .fontSize(7.4)
    .text('SELECT FAULTY HARDWARE MODULE (SINGLE ATTEMPT):', inner.x + 12, modLabelY);
  doc.restore();

  const cols = 2;
  const rows = Math.max(1, Math.ceil(modules.length / cols));
  const gap = 10;
  const gridY = modLabelY + 13;
  const gridH = inner.y + inner.h - gridY - 10;
  const cardW = (inner.w - 24 - gap) / cols;
  const cardH = Math.min(54, (gridH - gap * (rows - 1)) / rows);

  modules.forEach((m, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = inner.x + 12 + c * (cardW + gap);
    const y = gridY + r * (cardH + gap);
    const id = String(m.id ?? '');
    const isFaulty = includeAnswers && id.toUpperCase() === expected;

    doc.save();
    doc
      .roundedRect(x, y, cardW, cardH, 5)
      .fill(isFaulty ? '#064E3B' : '#10182B')
      .stroke(isFaulty ? '#00FF9D' : '#263654');
    doc
      .fillColor(isFaulty ? '#00FF9D' : '#64748B')
      .font('Courier-Bold')
      .fontSize(7.5)
      .text(`[${id}]`, x + 10, y + 8, { width: cardW - 86, lineBreak: false });
    doc
      .fillColor('#FFFFFF')
      .font(isFaulty ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(8.5)
      .text(sanitizePdfText(m.label ?? id), x + 10, y + 21, { width: cardW - 20, height: cardH - 24, ellipsis: true });
    if (isFaulty) {
      drawCheckBadge(doc, x + cardW - 76, y + 6, 'FAULT FOUND');
    }
    doc.restore();
  });
}

function renderTokenPickerVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const tokens = (Array.isArray(cfg.tokens) ? cfg.tokens : []) as Array<Record<string, unknown>>;
  const expectedSet = new Set<string>(
    q.validationRule.type === 'EXACT_STRING'
      ? [q.validationRule.expected.toUpperCase()]
      : q.validationRule.type === 'UNORDERED_SET'
        ? q.validationRule.expected.map((s) => s.toUpperCase())
        : []
  );

  const count = Math.max(1, tokens.length);
  const gap = 12;
  const cardW = (inner.w - 24 - gap * (count - 1)) / count;
  const cardH = Math.min(165, inner.h - 40);
  const cardY = inner.y + 28 + Math.max(0, (inner.h - 40 - cardH) / 2);

  doc.save();
  doc
    .fillColor(accentHex)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(
      sanitizePdfText(cfg.prompt ?? 'SELECT & INSERT AUTHORIZED ACCESS TOKEN(S)'),
      inner.x + 12,
      inner.y + 10,
      { width: inner.w - 24, align: 'center', lineBreak: false }
    );
  doc.restore();

  tokens.forEach((tok, idx) => {
    const id = String(tok.id ?? idx + 1);
    const label = sanitizePdfText(tok.label ?? id);
    const shape = String(tok.shape ?? id);
    const isSelected = includeAnswers && expectedSet.has(id.toUpperCase());
    const x = inner.x + 12 + idx * (cardW + gap);

    doc.save();
    doc
      .roundedRect(x, cardY, cardW, cardH, 7)
      .fill(isSelected ? '#064E3B' : '#0E1729')
      .stroke(isSelected ? '#00FF9D' : '#2A3A57');

    // Medallion circle + vector shape
    const medY = cardY + 52;
    doc.circle(x + cardW / 2, medY, 26).fill('#070D19').stroke(isSelected ? '#00FF9D' : accentHex);
    drawGlyphShape(doc, shape, x + cardW / 2, medY, 15, isSelected ? '#00FF9D' : accentHex, isSelected ? '#065F46' : undefined);

    doc
      .fillColor(isSelected ? '#00FF9D' : '#94A3B8')
      .font('Courier-Bold')
      .fontSize(7.6)
      .text(`[${id}]`, x + 6, medY + 34, { width: cardW - 12, align: 'center', lineBreak: false });
    doc
      .fillColor('#FFFFFF')
      .font(isSelected ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(8)
      .text(label, x + 6, medY + 48, { width: cardW - 12, align: 'center', height: 34, ellipsis: true });

    if (isSelected) {
      drawCheckBadge(doc, x + (cardW - 58) / 2, cardY + 6, 'INSERTED');
    }
    doc.restore();
  });
}

function renderKeypadVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const expected = q.validationRule.type === 'EXACT_STRING' ? q.validationRule.expected : '';
  const digits = Number(cfg.digits ?? expected.length ?? 4);
  const pressedSet = new Set(includeAnswers ? expected.split('') : []);

  const padW = 190;
  const padH = Math.min(205, inner.h - 20);
  const padX = inner.x + (inner.w - padW) / 2;
  const padY = inner.y + (inner.h - padH) / 2;

  doc.save();
  doc.roundedRect(padX, padY, padW, padH, 8).fill('#0F182B').stroke('#334155');

  // LCD display
  doc.roundedRect(padX + 14, padY + 12, padW - 28, 36, 4).fill('#040812').stroke(includeAnswers ? '#00FF9D' : accentHex);
  const lcdVal = includeAnswers ? expected.split('').join('  ') : Array(digits).fill('_').join('  ');
  doc
    .fillColor(includeAnswers ? '#00FF9D' : '#38BDF8')
    .font('Courier-Bold')
    .fontSize(17)
    .text(lcdVal, padX + 16, padY + 21, { width: padW - 32, align: 'center', lineBreak: false });

  // 3x4 Key Matrix
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'ENT'];
  const keyW = (padW - 28 - 14) / 3;
  const keyH = (padH - 64 - 18) / 4;
  keys.forEach((k, idx) => {
    const r = Math.floor(idx / 3);
    const c = idx % 3;
    const kx = padX + 14 + c * (keyW + 7);
    const ky = padY + 56 + r * (keyH + 6);
    const lit = pressedSet.has(k) || (includeAnswers && k === 'ENT');

    doc
      .roundedRect(kx, ky, keyW, keyH, 4)
      .fill(lit ? '#065F46' : '#1A263D')
      .stroke(lit ? '#00FF9D' : '#334155');
    doc
      .fillColor(lit ? '#FFFFFF' : '#CBD5E1')
      .font('Helvetica-Bold')
      .fontSize(k.length > 1 ? 8 : 11)
      .text(k, kx, ky + keyH / 2 - 5, { width: keyW, align: 'center', lineBreak: false });
  });
  doc.restore();
}

function renderKeyAssignmentVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const keys = (Array.isArray(cfg.keys) ? cfg.keys : []) as string[];
  const chambers = (Array.isArray(cfg.chambers) ? cfg.chambers : []) as Array<Record<string, unknown>>;
  const expectedMap = q.validationRule.type === 'MAP_EXACT' ? q.validationRule.expected : {};

  const kCount = Math.max(1, keys.length);
  const kGap = 14;
  const kW = Math.min(115, (inner.w - 30 - kGap * (kCount - 1)) / kCount);
  const kStartX = inner.x + (inner.w - (kCount * kW + (kCount - 1) * kGap)) / 2;
  const keyY = inner.y + 18;
  const keyPos: Record<string, { x: number; y: number; color: string }> = {};
  const palette = ['#00E5FF', '#F59E0B', '#00FF9D', '#FF5C85'];

  keys.forEach((k, idx) => {
    const x = kStartX + idx * (kW + kGap);
    const col = palette[idx % palette.length];
    doc.save();
    doc.roundedRect(x, keyY, kW, 38, 6).fill('#10192D').stroke(col);
    doc
      .fillColor(col)
      .font('Helvetica-Bold')
      .fontSize(7)
      .text('SECURITY KEY', x + 4, keyY + 6, { width: kW - 8, align: 'center', lineBreak: false });
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(sanitizePdfText(k), x + 4, keyY + 19, { width: kW - 8, align: 'center', lineBreak: false });
    doc.circle(x + kW / 2, keyY + 38, 4).fill(col);
    keyPos[k] = { x: x + kW / 2, y: keyY + 38, color: col };
    doc.restore();
  });

  const cCount = Math.max(1, chambers.length);
  const cGap = 14;
  const cW = Math.min(135, (inner.w - 30 - cGap * (cCount - 1)) / cCount);
  const cStartX = inner.x + (inner.w - (cCount * cW + (cCount - 1) * cGap)) / 2;
  const chY = inner.y + inner.h - 72;

  chambers.forEach((ch, idx) => {
    const id = String(ch.id ?? idx + 1);
    const x = cStartX + idx * (cW + cGap);
    const assignedKey = String(expectedMap[id] ?? '');
    const kp = keyPos[assignedKey];

    doc.save();
    doc
      .roundedRect(x, chY, cW, 56, 6)
      .fill(includeAnswers && assignedKey ? '#063B2B' : '#0E172A')
      .stroke(includeAnswers && kp ? kp.color : '#2B3B59');
    doc
      .fillColor(accentHex)
      .font('Courier-Bold')
      .fontSize(7.5)
      .text(`[${id}]`, x + 6, chY + 7, { width: cW - 12, align: 'center', lineBreak: false });
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .text(sanitizePdfText(ch.label ?? id), x + 6, chY + 19, { width: cW - 12, align: 'center', lineBreak: false });
    doc
      .fillColor(includeAnswers ? '#00FF9D' : '#64748B')
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .text(includeAnswers ? `KEY: ${assignedKey}` : 'LOCKED SLOT', x + 6, chY + 37, {
        width: cW - 12,
        align: 'center',
        lineBreak: false,
      });

    if (includeAnswers && kp) {
      const tx = x + cW / 2;
      const ty = chY;
      doc
        .moveTo(kp.x, kp.y + 3)
        .bezierCurveTo(kp.x, (kp.y + ty) / 2, tx, (kp.y + ty) / 2, tx, ty - 2)
        .lineWidth(2.2)
        .stroke(kp.color);
      doc.circle(tx, ty, 4).fill(kp.color);
    }
    doc.restore();
  });
}

function renderFinalProtocolRingVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const rule = q.validationRule.type === 'FINAL_PROTOCOL_3_PART' ? q.validationRule : null;
  const cx = inner.x + inner.w * 0.34;
  const cy = inner.y + inner.h / 2;
  const outerR = Math.min(84, inner.h * 0.42);

  doc.save();
  // Concentric holographic rings
  doc.circle(cx, cy, outerR).lineWidth(2).stroke('#1E3A5F');
  doc.circle(cx, cy, outerR * 0.76).lineWidth(6).stroke(includeAnswers ? '#065F46' : '#172554');
  doc.circle(cx, cy, outerR * 0.52).lineWidth(2).stroke(includeAnswers ? '#00FF9D' : accentHex);
  doc.circle(cx, cy, outerR * 0.42).fill('#070D19').stroke(includeAnswers ? '#00FF9D' : accentHex);

  // Core Code Text
  doc
    .fillColor('#94A3B8')
    .font('Helvetica-Bold')
    .fontSize(6.5)
    .text('CORE OVERRIDE', cx - 34, cy - 15, { width: 68, align: 'center', lineBreak: false });
  doc
    .fillColor(includeAnswers ? '#00FF9D' : accentHex)
    .font('Courier-Bold')
    .fontSize(15)
    .text(includeAnswers && rule ? rule.combined : '????', cx - 36, cy - 3, { width: 72, align: 'center', lineBreak: false });

  // Right side 3 Section input slots
  const cardX = inner.x + inner.w * 0.56;
  const cardW = inner.x + inner.w - cardX - 14;
  const parts = [
    { label: 'SECTION 01 · ENGINEERING', val: includeAnswers && rule ? rule.part1 : '?', sub: 'Chapter 1 Fragment' },
    { label: 'SECTION 02 · TEMPORAL', val: includeAnswers && rule ? rule.part2 : '??', sub: 'Chapter 4 Fragment' },
    { label: 'SECTION 03 · ZERO HOUR', val: includeAnswers && rule ? rule.part3 : '?', sub: 'Chapter 5 Fragment' },
  ];
  const slotH = 48;
  const slotGap = 10;
  const startY = cy - (3 * slotH + 2 * slotGap) / 2;

  parts.forEach((p, idx) => {
    const sy = startY + idx * (slotH + slotGap);
    doc.roundedRect(cardX, sy, cardW, slotH, 5).fill('#10192D').stroke(includeAnswers ? '#10B981' : '#2B3B59');
    doc
      .fillColor(accentHex)
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .text(p.label, cardX + 10, sy + 8, { width: cardW - 64, lineBreak: false });
    doc
      .fillColor('#94A3B8')
      .font('Helvetica')
      .fontSize(7)
      .text(p.sub, cardX + 10, sy + 22, { width: cardW - 64, lineBreak: false });
    doc.roundedRect(cardX + cardW - 50, sy + 9, 40, 30, 4).fill('#070D19').stroke(includeAnswers ? '#00FF9D' : '#334155');
    doc
      .fillColor(includeAnswers ? '#00FF9D' : '#CBD5E1')
      .font('Courier-Bold')
      .fontSize(13)
      .text(p.val, cardX + cardW - 50, sy + 17, { width: 40, align: 'center', lineBreak: false });
  });
  doc.restore();
}

function renderMemoryPadsVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const palette = (Array.isArray(cfg.palette) ? cfg.palette : []) as Array<Record<string, unknown>>;
  const expected = q.validationRule.type === 'ORDERED_LIST' ? q.validationRule.expected : [];
  const seqLen = expected.length || Number(cfg.sequenceLength ?? 6);
  const shapeColors: Record<string, string> = {
    CIRCLE: '#00E5FF',
    TRIANGLE: '#F59E0B',
    SQUARE: '#A78BFA',
    STAR: '#00FF9D',
  };

  // Top Strip: Sequence Slots 1..N
  doc.save();
  doc
    .fillColor(includeAnswers ? '#00FF9D' : accentHex)
    .font('Helvetica-Bold')
    .fontSize(7.6)
    .text(
      includeAnswers ? `SOLVED MEMORY SEQUENCE (${seqLen} STEPS)` : `REPLAY MEMORY SEQUENCE (${seqLen} SLOTS)`,
      inner.x + 12,
      inner.y + 8,
      { lineBreak: false }
    );
  doc.restore();

  const slotGap = 7;
  const slotW = Math.min(54, (inner.w - 24 - slotGap * (seqLen - 1)) / Math.max(1, seqLen));
  const seqStartX = inner.x + (inner.w - (seqLen * slotW + (seqLen - 1) * slotGap)) / 2;
  const slotY = inner.y + 24;
  const slotH = 56;

  for (let i = 0; i < seqLen; i++) {
    const sx = seqStartX + i * (slotW + slotGap);
    const id = String(expected[i] ?? '').toUpperCase();
    const col = shapeColors[id] ?? accentHex;

    doc.save();
    doc
      .roundedRect(sx, slotY, slotW, slotH, 5)
      .fill(includeAnswers ? '#0B2A23' : '#0E172A')
      .stroke(includeAnswers ? col : '#2B3B59');
    doc
      .fillColor('#94A3B8')
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .text(`#${i + 1}`, sx + 2, slotY + 4, { width: slotW - 4, align: 'center', lineBreak: false });

    if (includeAnswers && id) {
      drawGlyphShape(doc, id, sx + slotW / 2, slotY + 29, 10, col);
      doc
        .fillColor('#E2E8F0')
        .font('Helvetica-Bold')
        .fontSize(6)
        .text(id.slice(0, 6), sx + 2, slotY + 44, { width: slotW - 4, align: 'center', lineBreak: false });
    } else {
      doc
        .fillColor('#475569')
        .font('Helvetica-Bold')
        .fontSize(14)
        .text('?', sx, slotY + 24, { width: slotW, align: 'center', lineBreak: false });
    }
    doc.restore();
  }

  // Bottom Row: 4 Symbol Pads
  const pCount = Math.max(1, palette.length);
  const pGap = 12;
  const pW = Math.min(106, (inner.w - 24 - pGap * (pCount - 1)) / pCount);
  const pStartX = inner.x + (inner.w - (pCount * pW + (pCount - 1) * pGap)) / 2;
  const pY = slotY + slotH + 22;
  const pH = Math.min(84, inner.y + inner.h - pY - 10);

  palette.forEach((pad, idx) => {
    const id = String(pad.id ?? '').toUpperCase();
    const col = shapeColors[id] ?? accentHex;
    const x = pStartX + idx * (pW + pGap);

    doc.save();
    doc.roundedRect(x, pY, pW, pH, 6).fill('#10192D').stroke(col);
    drawGlyphShape(doc, id, x + pW / 2, pY + pH * 0.42, 14, col);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(sanitizePdfText(pad.label ?? id), x + 4, pY + pH - 18, { width: pW - 8, align: 'center', lineBreak: false });
    doc.restore();
  });
}

function renderRhythmTrackVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const bpm = Number(cfg.bpm ?? 92);
  const beats =
    q.validationRule.type === 'RHYTHM_PATTERN'
      ? q.validationRule.expectedBeats
      : Array.isArray(cfg.pattern)
        ? (cfg.pattern as string[][])
        : [];
  const lanes = ['D', 'F', 'J', 'K'];
  const laneColors = ['#00E5FF', '#00FF9D', '#F59E0B', '#FF5C85'];

  doc.save();
  doc
    .fillColor(accentHex)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(
      `CHRONO BEAT MATRIX  |  ${bpm} BPM  |  ${beats.length} BEATS${includeAnswers ? '  |  ALL HIT PADS ILLUMINATED' : ''}`,
      inner.x + 12,
      inner.y + 8,
      { width: inner.w - 24, lineBreak: false }
    );
  doc.restore();

  const labelW = 42;
  const beatCount = Math.max(1, beats.length);
  const gridX = inner.x + 14 + labelW;
  const gridW = inner.w - 28 - labelW;
  const colW = gridW / beatCount;
  const gridY = inner.y + 34;
  const rowH = Math.min(36, (inner.h - 52) / lanes.length);

  // Beat header numbers
  for (let b = 0; b < beatCount; b++) {
    doc
      .fillColor('#94A3B8')
      .font('Courier-Bold')
      .fontSize(7.5)
      .text(`B${b + 1}`, gridX + b * colW, gridY - 12, { width: colW, align: 'center', lineBreak: false });
  }

  lanes.forEach((lane, rIdx) => {
    const ry = gridY + rIdx * rowH;
    const col = laneColors[rIdx];
    doc.save();
    doc.roundedRect(inner.x + 14, ry + 2, labelW - 6, rowH - 4, 4).fill('#10192D').stroke(col);
    doc
      .fillColor(col)
      .font('Courier-Bold')
      .fontSize(10)
      .text(lane, inner.x + 14, ry + rowH / 2 - 5, { width: labelW - 6, align: 'center', lineBreak: false });

    for (let b = 0; b < beatCount; b++) {
      const cx = gridX + b * colW;
      const hit = (beats[b] || []).map((s) => s.toUpperCase()).includes(lane);
      const showHit = includeAnswers ? hit : hit; // Pattern itself IS the visual beat chart shown in Rhythm UI
      doc
        .roundedRect(cx + 2, ry + 2, colW - 4, rowH - 4, 4)
        .fill(showHit ? col : '#0B1324')
        .fillOpacity(showHit ? (includeAnswers ? 0.92 : 0.35) : 1)
        .stroke(showHit ? col : '#1E2D47');
      if (showHit) {
        doc
          .fillOpacity(1)
          .fillColor(includeAnswers ? '#04110B' : '#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(8)
          .text(lane, cx + 2, ry + rowH / 2 - 4, { width: colW - 4, align: 'center', lineBreak: false });
      }
    }
    doc.restore();
  });
}

function renderPythonIdeVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const code = sanitizePdfText(cfg.initialCode ?? cfg.starterCode ?? cfg.code ?? '');
  const codeLines = code.split('\n');
  const mode = String(cfg.mode ?? '').toUpperCase();

  const ideX = inner.x + 12;
  const ideW = inner.w - 24;
  const ideY = inner.y + 8;
  const termH = includeAnswers ? 52 : 34;
  const editorH = inner.h - termH - 22;

  doc.save();
  // Editor container
  doc.roundedRect(ideX, ideY, ideW, editorH, 6).fill('#0A0F1D').stroke('#263654');
  // Editor title bar
  doc.roundedRect(ideX + 1, ideY + 1, ideW - 2, 18, 5).fill('#151F35');
  doc.circle(ideX + 12, ideY + 10, 3).fill('#EF4444');
  doc.circle(ideX + 22, ideY + 10, 3).fill('#F59E0B');
  doc.circle(ideX + 32, ideY + 10, 3).fill('#10B981');
  doc
    .fillColor('#94A3B8')
    .font('Courier-Bold')
    .fontSize(7.5)
    .text(`station_${q.id.toLowerCase()}.py  //  PYTHON 3.12 ${mode === 'PATCH' ? 'DEBUG PATCH' : 'OUTPUT TRACE'}`, ideX + 44, ideY + 6, {
      width: ideW - 54,
      lineBreak: false,
    });

  // Gutter + Code lines
  doc.rect(ideX + 1, ideY + 19, 26, editorH - 20).fill('#0D1426');
  const fontSize = codeLines.length > 9 ? 7.4 : codeLines.length > 6 ? 8.2 : 9.2;
  const lineStep = fontSize + 3.8;

  codeLines.slice(0, Math.floor((editorH - 26) / lineStep)).forEach((line, idx) => {
    const ly = ideY + 25 + idx * lineStep;
    doc
      .fillColor('#475569')
      .font('Courier')
      .fontSize(fontSize)
      .text(String(idx + 1).padStart(2, '0'), ideX + 4, ly, { width: 20, align: 'right', lineBreak: false });

    const isKeyword = /^\s*(def|if|elif|else|for|while|return|print|import|class)\b/.test(line);
    doc
      .fillColor(isKeyword ? '#7DD3FC' : '#E2E8F0')
      .font('Courier')
      .fontSize(fontSize)
      .text(line, ideX + 34, ly, { width: ideW - 42, lineBreak: false, ellipsis: true });
  });

  // Bottom Terminal Output / Patched Fix Pane
  const termY = ideY + editorH + 6;
  doc
    .roundedRect(ideX, termY, ideW, termH, 5)
    .fill(includeAnswers ? '#052E22' : '#0D1424')
    .stroke(includeAnswers ? '#00FF9D' : '#263654');

  doc
    .fillColor(includeAnswers ? '#00FF9D' : accentHex)
    .font('Courier-Bold')
    .fontSize(7.4)
    .text(
      includeAnswers
        ? mode === 'PATCH'
          ? '>>> VERIFIED PYTHON PATCH REQUIREMENT:'
          : '>>> VERIFIED STDOUT RESULT:'
        : mode === 'PATCH'
          ? '>>> EDIT BUGGY PYTHON CODE & RUN UNIT TEST'
          : '>>> PREDICT EXACT PRINTED OUTPUT:',
      ideX + 10,
      termY + 6,
      { width: ideW - 20, lineBreak: false }
    );

  if (includeAnswers) {
    const ansLine =
      q.validationRule.type === 'EXACT_NUMBER'
        ? `Output: ${q.validationRule.expected}`
        : buildRichTextAnswer(q);
    doc
      .fillColor('#FFFFFF')
      .font('Courier-Bold')
      .fontSize(8.4)
      .text(sanitizePdfText(ansLine), ideX + 10, termY + 19, {
        width: ideW - 20,
        height: termH - 22,
        ellipsis: true,
      });
  } else {
    doc
      .fillColor('#64748B')
      .font('Courier')
      .fontSize(8)
      .text('$ python3 station_script.py  ->  [ AWAITING OPERATOR SUBMISSION ]', ideX + 10, termY + 18, {
        width: ideW - 20,
        lineBreak: false,
      });
  }
  doc.restore();
}

function renderPhysicsConsoleVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const formula = sanitizePdfText(cfg.formulaDisplay ?? 'PHYSICAL CALCULATION');
  const readings = (Array.isArray(cfg.readings) ? cfg.readings : []) as Array<Record<string, unknown>>;
  const unit = sanitizePdfText(cfg.unit ?? '');
  const inputLabel = sanitizePdfText(cfg.inputLabel ?? 'Calculated Result');
  const expected = q.validationRule.type === 'EXACT_NUMBER' ? String(q.validationRule.expected) : buildRichTextAnswer(q);

  doc.save();
  // Formula banner
  doc.roundedRect(inner.x + 14, inner.y + 10, inner.w - 28, 38, 6).fill('#0F1B33').stroke(accentHex);
  doc
    .fillColor('#94A3B8')
    .font('Helvetica-Bold')
    .fontSize(7)
    .text('GOVERNING FORMULA', inner.x + 24, inner.y + 15, { lineBreak: false });
  doc
    .fillColor('#FFFFFF')
    .font('Courier-Bold')
    .fontSize(13)
    .text(formula, inner.x + 24, inner.y + 26, { width: inner.w - 48, align: 'center', lineBreak: false });

  // Sensor Readings Grid
  const rCount = Math.max(1, readings.length);
  const gap = 10;
  const rW = (inner.w - 28 - gap * (rCount - 1)) / rCount;
  const rY = inner.y + 58;
  const rH = 62;

  readings.forEach((rd, idx) => {
    const x = inner.x + 14 + idx * (rW + gap);
    doc.roundedRect(x, rY, rW, rH, 5).fill('#0D1628').stroke('#263755');
    doc
      .fillColor('#94A3B8')
      .font('Helvetica')
      .fontSize(7.5)
      .text(sanitizePdfText(rd.label ?? ''), x + 8, rY + 8, { width: rW - 16, height: 22, ellipsis: true });
    doc
      .fillColor('#38BDF8')
      .font('Courier-Bold')
      .fontSize(12)
      .text(sanitizePdfText(rd.value ?? ''), x + 8, rY + 33, { width: rW - 16, lineBreak: false });
  });

  // Output Digital Gauge
  const outY = rY + rH + 14;
  const outH = Math.min(60, inner.y + inner.h - outY - 10);
  doc
    .roundedRect(inner.x + 14, outY, inner.w - 28, outH, 6)
    .fill(includeAnswers ? '#064E3B' : '#0A101E')
    .stroke(includeAnswers ? '#00FF9D' : '#334155');
  doc
    .fillColor(includeAnswers ? '#A7F3D0' : '#94A3B8')
    .font('Helvetica-Bold')
    .fontSize(7.8)
    .text(inputLabel.toUpperCase(), inner.x + 24, outY + 10, { width: inner.w - 48, lineBreak: false });
  doc
    .fillColor(includeAnswers ? '#00FF9D' : '#64748B')
    .font('Courier-Bold')
    .fontSize(17)
    .text(includeAnswers ? `${expected} ${unit}`.trim() : `[  ?  ] ${unit}`.trim(), inner.x + 24, outY + 26, {
      width: inner.w - 48,
      lineBreak: false,
    });
  doc.restore();
}

function renderMathSequenceVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const seq = (Array.isArray(cfg.sequence) ? cfg.sequence : []) as string[];
  const unit = sanitizePdfText(cfg.unit ?? '');
  const expectedNums: number[] =
    q.validationRule.type === 'EXACT_NUMBER'
      ? [q.validationRule.expected]
      : q.validationRule.type === 'NUMBER_LIST'
        ? q.validationRule.expected
        : [];

  let blankIdx = 0;
  const resolved = seq.map((tok) => {
    const isBlank = String(tok).trim() === '?';
    const val = isBlank ? (includeAnswers && blankIdx < expectedNums.length ? String(expectedNums[blankIdx]) : '?') : String(tok);
    if (isBlank) blankIdx++;
    return { val: sanitizePdfText(val), isBlank };
  });

  doc.save();
  doc
    .fillColor(accentHex)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(
      `NUMERICAL SEQUENCE MATRIX${unit ? `  (${unit})` : ''}${includeAnswers ? '  //  MISSING TERMS SOLVED' : ''}`,
      inner.x + 14,
      inner.y + 14,
      { width: inner.w - 28, align: 'center', lineBreak: false }
    );

  const count = Math.max(1, resolved.length);
  const arrowW = 14;
  const tileW = Math.min(68, (inner.w - 28 - arrowW * Math.max(0, count - 1)) / count);
  const totalW = count * tileW + Math.max(0, count - 1) * arrowW;
  const startX = inner.x + (inner.w - totalW) / 2;
  const tileH = 62;
  const tileY = inner.y + (inner.h - tileH) / 2 - 4;

  resolved.forEach((item, idx) => {
    const x = startX + idx * (tileW + arrowW);
    const solvedBlank = item.isBlank && includeAnswers;

    doc
      .roundedRect(x, tileY, tileW, tileH, 6)
      .fill(solvedBlank ? '#064E3B' : item.isBlank ? '#172554' : '#10192D')
      .stroke(solvedBlank ? '#00FF9D' : item.isBlank ? accentHex : '#2B3B59');

    doc
      .fillColor(solvedBlank ? '#A7F3D0' : '#64748B')
      .font('Helvetica-Bold')
      .fontSize(6.8)
      .text(item.isBlank ? 'SOLVE' : `T${idx + 1}`, x + 2, tileY + 7, { width: tileW - 4, align: 'center', lineBreak: false });

    doc
      .fillColor(solvedBlank ? '#00FF9D' : item.isBlank ? accentHex : '#FFFFFF')
      .font('Courier-Bold')
      .fontSize(item.val.length > 5 ? 11 : 14)
      .text(item.val, x + 2, tileY + 26, { width: tileW - 4, align: 'center', lineBreak: false });

    if (idx < resolved.length - 1) {
      doc
        .fillColor('#475569')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text('->', x + tileW, tileY + tileH / 2 - 5, { width: arrowW, align: 'center', lineBreak: false });
    }
  });

  if (includeAnswers && expectedNums.length > 0) {
    doc
      .roundedRect(inner.x + inner.w / 2 - 125, tileY + tileH + 18, 250, 26, 4)
      .fill('#052E22')
      .stroke('#10B981');
    doc
      .fillColor('#00FF9D')
      .font('Courier-Bold')
      .fontSize(9.5)
      .text(`SOLVED VALUE(S): ${expectedNums.join(', ')}${unit ? ` ${unit}` : ''}`, inner.x + inner.w / 2 - 120, tileY + tileH + 26, {
        width: 240,
        align: 'center',
        lineBreak: false,
      });
  }
  doc.restore();
}

function renderTextInputTerminalVisual(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  inner: VisualRect,
  includeAnswers: boolean,
  accentHex: string
) {
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const label = sanitizePdfText(cfg.inputLabel ?? cfg.prompt ?? 'Operator Input Terminal');
  const placeholder = sanitizePdfText(cfg.placeholder ?? 'Enter verified value...');
  const answer = buildRichTextAnswer(q);

  const boxW = Math.min(390, inner.w - 40);
  const boxH = 122;
  const bx = inner.x + (inner.w - boxW) / 2;
  const by = inner.y + (inner.h - boxH) / 2;

  doc.save();
  doc.roundedRect(bx, by, boxW, boxH, 7).fill('#0F182B').stroke('#2B3B59');
  doc
    .fillColor(accentHex)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(label.toUpperCase(), bx + 16, by + 16, { width: boxW - 32, lineBreak: false });

  doc
    .roundedRect(bx + 16, by + 38, boxW - 32, 42, 5)
    .fill(includeAnswers ? '#052E22' : '#060A13')
    .stroke(includeAnswers ? '#00FF9D' : accentHex);

  doc
    .fillColor(includeAnswers ? '#00FF9D' : '#64748B')
    .font('Courier-Bold')
    .fontSize(includeAnswers ? 14 : 10)
    .text(includeAnswers ? sanitizePdfText(answer) : placeholder, bx + 26, by + 51, {
      width: boxW - 52,
      lineBreak: false,
      ellipsis: true,
    });

  doc
    .fillColor('#94A3B8')
    .font('Helvetica')
    .fontSize(7.5)
    .text(
      includeAnswers ? 'STATUS: VERIFIED OFFICIAL SOLUTION POPULATED' : 'STATUS: AWAITING ANALYZED INPUT VALUE',
      bx + 16,
      by + 92,
      { width: boxW - 32, lineBreak: false }
    );
  doc.restore();
}

/* ============================================================================
 * PUBLIC MASTER VISUAL SCREEN ENTRYPOINT
 * ========================================================================== */

export function drawStationVisualScreen(
  doc: PDFKit.PDFDocument,
  q: ServerChallengeDef,
  rect: VisualRect,
  options: VisualRenderOptions
) {
  const { x, y, w, h } = rect;
  const { includeAnswers, accentHex, setLabel } = options;
  const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
  const mode = String(cfg.mode ?? '').toUpperCase();
  const isSingleAttempt = isSingleAttemptChoiceChallenge(q);

  doc.save();
  // Outer dark Chronosphere console frame
  doc.roundedRect(x, y, w, h, 8).fill('#070D19').stroke(includeAnswers ? '#10B981' : accentHex);

  // Subtle blueprint engineering grid inside canvas
  doc.save();
  doc.clip();
  doc.strokeColor('#111D33').lineWidth(0.5);
  for (let gx = x + 24; gx < x + w; gx += 24) {
    doc.moveTo(gx, y + 24).lineTo(gx, y + h).stroke();
  }
  for (let gy = y + 24; gy < y + h; gy += 24) {
    doc.moveTo(x, gy).lineTo(x + w, gy).stroke();
  }
  doc.restore();

  // Terminal Top Chrome Bar
  doc.roundedRect(x + 1, y + 1, w - 2, 23, 7).fill('#0E1729');
  doc.rect(x + 1, y + 18, w - 2, 6).fill('#0E1729');
  doc.moveTo(x + 1, y + 24).lineTo(x + w - 1, y + 24).lineWidth(0.8).stroke('#1E2E4D');

  // 3 HUD status LEDs
  doc.circle(x + 13, y + 12.5, 3).fill('#FF5C85');
  doc.circle(x + 23, y + 12.5, 3).fill('#F59E0B');
  doc.circle(x + 33, y + 12.5, 3).fill('#00FF9D');

  doc
    .fillColor('#CBD5E1')
    .font('Courier-Bold')
    .fontSize(7.5)
    .text(
      sanitizePdfText(`${setLabel} // ${q.id} STATION CONSOLE IMAGE  |  ${q.category.replace(/_/g, ' ')}${mode ? ` (${mode})` : ''}`),
      x + 44,
      y + 8.5,
      { width: w - 210, lineBreak: false, ellipsis: true }
    );

  // Right status pill(s) inside console header
  const badgeLabel = includeAnswers
    ? 'VISUAL ANSWER OVERLAY'
    : isSingleAttempt
      ? 'SINGLE ATTEMPT STATION'
      : 'INTERACTIVE CONSOLE';
  const badgeW = 124;
  doc
    .roundedRect(x + w - badgeW - 8, y + 5.5, badgeW, 13.5, 3)
    .fill(includeAnswers ? '#065F46' : isSingleAttempt ? '#78350F' : '#16243D');
  doc
    .fillColor(includeAnswers ? '#00FF9D' : isSingleAttempt ? '#FCD34D' : accentHex)
    .font('Helvetica-Bold')
    .fontSize(6.6)
    .text(badgeLabel, x + w - badgeW - 6, y + 9, { width: badgeW - 4, align: 'center', lineBreak: false });
  doc.restore();

  // Inner drawable viewport below chrome bar
  const inner: VisualRect = {
    x: x + 6,
    y: y + 28,
    w: w - 12,
    h: h - 34,
  };

  // Dispatch to exact engine visual renderer
  if (q.category === 'WIRING') {
    renderWiringVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'MAZE' && mode === 'ROTATING_PIPES') {
    renderRotatingPipesVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'MAZE') {
    renderMazeGridVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'LOGIC' && mode === 'BALANCE_SCALE') {
    renderBalanceScaleVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'LOGIC' && mode === 'TOGGLE_SWITCHES') {
    renderToggleSwitchesVisual(doc, q, inner, includeAnswers, accentHex);
  } else if ((q.category === 'LOGIC' && mode === 'SEQUENCE_ORDER') || (q.category === 'DETECTIVE' && mode === 'ORDER_ITEMS')) {
    renderSequenceOrderVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'HIDDEN_OBJECT') {
    renderHiddenObjectVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'DETECTIVE' && (mode === 'CHOICE' || (!mode && Array.isArray(cfg.options)))) {
    renderDetectiveChoiceVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'TECHNICAL_DIAGNOSIS') {
    renderTechnicalDiagnosisVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'LOCK_AND_KEY' && (mode === 'SINGLE_TOKEN' || mode === 'MULTI_TOKEN')) {
    renderTokenPickerVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'LOCK_AND_KEY' && mode === 'KEYPAD') {
    renderKeypadVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'LOCK_AND_KEY' && mode === 'KEY_ASSIGNMENT') {
    renderKeyAssignmentVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'LOCK_AND_KEY' && mode === 'FINAL_PROTOCOL_RING') {
    renderFinalProtocolRingVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'MEMORY') {
    renderMemoryPadsVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'RHYTHM') {
    renderRhythmTrackVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'PYTHON_DEBUG') {
    renderPythonIdeVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'PHYSICS') {
    renderPhysicsConsoleVisual(doc, q, inner, includeAnswers, accentHex);
  } else if (q.category === 'MATHEMATICS') {
    renderMathSequenceVisual(doc, q, inner, includeAnswers, accentHex);
  } else {
    renderTextInputTerminalVisual(doc, q, inner, includeAnswers, accentHex);
  }
}
