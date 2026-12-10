import { MOCK_TOTAL_CHALLENGES, TOTAL_CHALLENGES, type GameMode } from '../shared/types.ts';

export interface CertificateParticipantInput {
  fullName: string;
  competitionId: string;
  className?: string;
  section?: string;
  mode?: GameMode;
  resolvedCount?: number;
  totalChallenges?: number;
  issuedAt?: string | Date | null;
}

export interface CertificateData {
  participantName: string;
  competitionId: string;
  classLabel: string;
  mode: GameMode;
  eventTitle: string;
  eventSubline: string;
  formatLabel: string;
  resolvedLabel: string;
  issuedDateLabel: string;
  certificateId: string;
  citationLine1: string;
  citationLine2: string;
  fileTag: string;
  signatories: ReadonlyArray<{
    role: string;
    organization: string;
  }>;
}

export interface CertificateBrandAssets {
  backdrop: HTMLImageElement | null;
  chronosphereLogo: HTMLImageElement | null;
  mvaLogo: HTMLImageElement | null;
}

export const CERT_CANVAS_WIDTH = 2400;
export const CERT_CANVAS_HEIGHT = 1697; // Exact A4 Landscape aspect ratio (1.4142:1)

export const CERTIFICATE_BACKDROP_URL = '/assets/certificate-backdrop.jpg';
export const CHRONOSPHERE_CERT_LOGO_URL = '/assets/aistudio/chronosphere-logo_d1f2b608.webp';
export const MVA_CERT_LOGO_URL = '/assets/mva-25-fullcolor-logo.png';

export const CERTIFICATE_SIGNATORIES = [
  { role: 'EXECUTIVE HEAD', organization: 'Chronosphere · Zero Hours' },
  { role: 'TECHNICAL HEAD', organization: 'Chronosphere · Zero Hours' },
  { role: 'HOSPITALITY HEAD', organization: 'Chronosphere · Zero Hours' },
] as const;

/**
 * Cleans trailing roster footnote asterisks (e.g. "HIMASHRA MAHESHWARI*")
 * and normalizes whitespace while keeping legitimate participant name characters.
 */
export function sanitizeParticipantName(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\*+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'PARTICIPANT';
}

/**
 * Formats a participant's full name into dignified Title Case for ceremonial serif display
 * (e.g. "AARAV SHARMA" -> "Aarav Sharma") while preserving single-letter initials cleanly.
 */
export function formatDisplayName(raw: string): string {
  const clean = sanitizeParticipantName(raw);
  return clean
    .split(' ')
    .map((word) => {
      if (!word) return '';
      if (word.length <= 2 && /^[A-Za-z.]+$/.test(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Formats class & section cleanly (e.g. "9" + "A" -> "CLASS IX · SECTION A").
 */
export function formatClassLabel(className?: string, section?: string): string {
  const clsRaw = String(className || '').trim().toUpperCase();
  const secRaw = String(section || '').trim().toUpperCase();

  const romanMap: Record<string, string> = {
    '9': 'IX',
    '09': 'IX',
    '9TH': 'IX',
    IX: 'IX',
    '10': 'X',
    '10TH': 'X',
    X: 'X',
    '11': 'XI',
    '11TH': 'XI',
    XI: 'XI',
    '12': 'XII',
    '12TH': 'XII',
    XII: 'XII',
  };

  const clsFormatted = romanMap[clsRaw] || clsRaw;

  if (clsFormatted && secRaw) {
    return `CLASS ${clsFormatted} · SECTION ${secRaw}`;
  }
  if (clsFormatted) {
    return `CLASS ${clsFormatted}`;
  }
  if (secRaw) {
    return `SECTION ${secRaw}`;
  }
  return 'MACRO VISION ACADEMY';
}

/**
 * Deterministic verification code derived from participant ID, name, and mode.
 * Example: "ZH-2026-7A4F2C" (Official) or "ZHM-2026-7A4F2C" (Mock).
 */
export function generateCertificateId(
  competitionId: string,
  participantName: string,
  mode: GameMode = 'REAL',
  year = 2026
): string {
  const seed = `${mode}|${competitionId.trim().toUpperCase()}|${participantName.trim().toUpperCase()}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const hex = hash.toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
  const prefix = mode === 'MOCK' ? 'ZHM' : 'ZH';
  return `${prefix}-${year}-${hex}`;
}

export function formatCertificateDate(issuedAt?: string | Date | null): string {
  let d: Date;
  if (issuedAt instanceof Date && Number.isFinite(issuedAt.getTime())) {
    d = issuedAt;
  } else if (typeof issuedAt === 'string' && issuedAt.trim()) {
    const parsed = new Date(issuedAt);
    d = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  } else {
    d = new Date();
  }
  return d
    .toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    .toUpperCase();
}

export function buildCertificateFilename(participantName: string, ext: 'png' | 'pdf'): string {
  const slug = sanitizeParticipantName(participantName)
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `ZERO_HOURS_Certificate_${slug || 'Participant'}.${ext}`;
}

export function buildCertificateData(input: CertificateParticipantInput): CertificateData {
  const mode: GameMode = input.mode === 'MOCK' ? 'MOCK' : 'REAL';
  const participantName = sanitizeParticipantName(input.fullName);
  const competitionId = String(input.competitionId || '').trim().toUpperCase() || 'ZH-PARTICIPANT';
  const total = Math.max(
    1,
    input.totalChallenges ?? (mode === 'MOCK' ? MOCK_TOTAL_CHALLENGES : TOTAL_CHALLENGES)
  );
  const resolved = Math.max(0, Math.min(total, Math.round(input.resolvedCount ?? 0)));
  const issuedDateObj =
    input.issuedAt instanceof Date
      ? input.issuedAt
      : input.issuedAt
        ? new Date(input.issuedAt)
        : new Date();
  const safeYear = Number.isFinite(issuedDateObj.getTime()) ? issuedDateObj.getFullYear() : 2026;

  return {
    participantName,
    competitionId,
    classLabel: formatClassLabel(input.className, input.section),
    mode,
    eventTitle: mode === 'MOCK' ? 'ZERO HOURS · MOCK' : 'ZERO HOURS',
    eventSubline:
      mode === 'MOCK'
        ? 'CHRONOSPHERE  :  ZERO HOURS  ·  MOCK PRACTICE EDITION'
        : 'CHRONOSPHERE  :  ZERO HOURS  ·  2026',
    formatLabel:
      mode === 'MOCK'
        ? `4 Chambers · ${total} Practice Stations`
        : `5 Sectors · ${total} Challenges`,
    resolvedLabel: `${resolved} / ${total}`,
    issuedDateLabel: formatCertificateDate(input.issuedAt),
    certificateId: generateCertificateId(competitionId, participantName, mode, safeYear),
    citationLine1:
      mode === 'MOCK'
        ? 'has actively participated in CHRONOSPHERE: ZERO HOURS — Mock Practice Arena,'
        : 'has actively participated in CHRONOSPHERE: ZERO HOURS, the technical reasoning and',
    citationLine2:
      mode === 'MOCK'
        ? 'organised by Chronosphere in association with Macro Vision Academy, Burhanpur.'
        : 'problem-solving event organised by Chronosphere at Macro Vision Academy, Burhanpur.',
    fileTag: mode === 'MOCK' ? 'FILE ZH-MOCK' : 'FILE ZH-CERT',
    signatories: CERTIFICATE_SIGNATORIES,
  };
}

/* ============================================================================
 * PURE-TYPESCRIPT A4 LANDSCAPE PDF 1.4 BUILDER (Embeds High-Res JPEG @ 300 DPI)
 * ========================================================================== */
function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function asciiBytes(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

/**
 * Wraps raw JPEG bytes in a valid single-page A4 Landscape PDF 1.4 document
 * (841.89 x 595.28 pt) with accurate xref byte offsets. Works 100% offline.
 */
export function buildPdfFromJpegBytes(
  jpegBytes: Uint8Array,
  imageWidth: number,
  imageHeight: number
): Uint8Array {
  const pageW = 841.89;
  const pageH = 595.28;

  const imgAspect = imageWidth / Math.max(1, imageHeight);
  const pageAspect = pageW / pageH;
  let drawW = pageW;
  let drawH = pageH;
  let drawX = 0;
  let drawY = 0;
  if (Math.abs(imgAspect - pageAspect) > 0.002) {
    if (imgAspect > pageAspect) {
      drawH = pageW / imgAspect;
      drawY = (pageH - drawH) / 2;
    } else {
      drawW = pageH * imgAspect;
      drawX = (pageW - drawW) / 2;
    }
  }

  const contentStreamStr = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  const contentStreamBytes = asciiBytes(contentStreamStr);

  const chunks: Uint8Array[] = [];
  let cursor = 0;
  const push = (chunk: Uint8Array) => {
    chunks.push(chunk);
    cursor += chunk.length;
  };
  const pushStr = (s: string) => push(asciiBytes(s));

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const offsets: number[] = [0];

  offsets.push(cursor);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(cursor);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets.push(cursor);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  offsets.push(cursor);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  push(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  offsets.push(cursor);
  pushStr(`5 0 obj\n<< /Length ${contentStreamBytes.length} >>\nstream\n`);
  push(contentStreamBytes);
  pushStr('endstream\nendobj\n');

  const xrefStart = cursor;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );

  return concatUint8Arrays(chunks);
}

/* ============================================================================
 * OFFICIAL ASSET LOADER (Luxury Backdrop + Real Chronosphere + Real MVA Logo)
 * ========================================================================== */

let cachedBrandAssetsPromise: Promise<CertificateBrandAssets> | null = null;

function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function loadCertificateBrandAssets(): Promise<CertificateBrandAssets> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ backdrop: null, chronosphereLogo: null, mvaLogo: null });
  }
  if (!cachedBrandAssetsPromise) {
    cachedBrandAssetsPromise = Promise.all([
      loadImageSafe(CERTIFICATE_BACKDROP_URL),
      loadImageSafe(CHRONOSPHERE_CERT_LOGO_URL),
      loadImageSafe(MVA_CERT_LOGO_URL),
    ]).then(([backdrop, chronosphereLogo, mvaLogo]) => {
      if (!backdrop || !chronosphereLogo || !mvaLogo) {
        cachedBrandAssetsPromise = null;
      }
      return {
        backdrop,
        chronosphereLogo,
        mvaLogo,
      };
    });
  }
  return cachedBrandAssetsPromise;
}

/* ============================================================================
 * CANVAS 2D EXECUTIVE DIPLOMA RENDERING HELPERS
 * ========================================================================== */

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
}

function drawCurvedRingText(
  ctx: CanvasRenderingContext2D,
  text: string,
  radius: number,
  startAngle: number,
  stepAngle: number
) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < text.length; i++) {
    const angle = startAngle + i * stepAngle;
    ctx.save();
    ctx.rotate(angle);
    ctx.translate(0, -radius);
    ctx.fillText(text[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Draws a refined, executive Embossed Gold-Foil & Midnight-Navy Official Institutional Seal
 * (zero cartoon clip art — crisp university/olympiad metallic seal).
 */
function drawExecutiveGoldSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  isMock: boolean
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Subtle paper emboss drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(7, 20, 48, 0.24)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;

  // Fine scalloped satin gold outer foil rim
  const foilGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
  foilGrad.addColorStop(0, '#E9C97B');
  foilGrad.addColorStop(0.28, '#B8892D');
  foilGrad.addColorStop(0.54, '#F4DC9A');
  foilGrad.addColorStop(0.82, '#9A6E1C');
  foilGrad.addColorStop(1, '#DFBA63');
  ctx.fillStyle = foilGrad;

  const scallops = 44;
  ctx.beginPath();
  for (let i = 0; i < scallops * 2; i++) {
    const a = (i * Math.PI) / scallops;
    const r = i % 2 === 0 ? radius : radius - 4.2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Deep Midnight-Navy inner enamel disc
  const innerR = radius - 9;
  const discGrad = ctx.createRadialGradient(-10, -12, 6, 0, 0, innerR);
  discGrad.addColorStop(0, '#132C63');
  discGrad.addColorStop(0.7, '#08183A');
  discGrad.addColorStop(1, '#040C20');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp metallic gold concentric rings
  ctx.strokeStyle = '#E6C574';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, innerR - 2.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(230, 197, 116, 0.58)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, innerR - 21, 0, Math.PI * 2);
  ctx.stroke();

  // Curved inscription in fine gold foil
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F3DA97';
  const sealText = isMock
    ? 'ZERO HOURS  •  MOCK ARENA  •  2026  •  '
    : 'CHRONOSPHERE  •  ZERO HOURS  •  2026  •  ';
  const stepAngle = (Math.PI * 2) / sealText.length;
  drawCurvedRingText(ctx, sealText, innerR - 11.5, -Math.PI * 0.85, stepAngle);

  // Center crisp geometric Chronosphere infinity monogram in brushed gold
  ctx.strokeStyle = '#F3DA97';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  const iy = -5;
  ctx.beginPath();
  ctx.moveTo(0, iy);
  ctx.bezierCurveTo(7, iy - 9, 19, iy - 8, 19, iy);
  ctx.bezierCurveTo(19, iy + 8, 7, iy + 9, 0, iy);
  ctx.bezierCurveTo(-7, iy - 9, -19, iy - 8, -19, iy);
  ctx.bezierCurveTo(-19, iy + 8, -7, iy + 9, 0, iy);
  ctx.stroke();

  ctx.font = '700 11px "Cinzel", Georgia, serif';
  ctx.fillStyle = '#F3DA97';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isMock ? 'PRACTICE' : 'OFFICIAL', 0, 15);

  ctx.restore();
}

/**
 * Fallback clean luxury archival paper border if backdrop image has not yet loaded.
 */
function drawFallbackArchivalBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.fillStyle = '#FAFBFD';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#071534';
  ctx.lineWidth = 28;
  ctx.strokeRect(42, 42, W - 84, H - 84);

  ctx.strokeStyle = '#C8A24A';
  ctx.lineWidth = 4;
  ctx.strokeRect(64, 64, W - 128, H - 128);

  ctx.strokeStyle = '#1D4ED8';
  ctx.lineWidth = 2;
  ctx.strokeRect(76, 76, W - 152, H - 152);
}

/**
 * Draws a refined brushed-gold tapered flourish divider with subtle geometric centerpiece.
 */
function drawExecutiveFlourishRule(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  halfSpan: number
) {
  ctx.save();
  const gap = 24;

  const leftGrad = ctx.createLinearGradient(cx - halfSpan, y, cx - gap, y);
  leftGrad.addColorStop(0, 'rgba(200, 162, 74, 0)');
  leftGrad.addColorStop(0.35, 'rgba(30, 64, 175, 0.55)');
  leftGrad.addColorStop(1, '#B8892D');
  ctx.strokeStyle = leftGrad;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - halfSpan, y);
  ctx.lineTo(cx - gap, y);
  ctx.stroke();

  const rightGrad = ctx.createLinearGradient(cx + gap, y, cx + halfSpan, y);
  rightGrad.addColorStop(0, '#B8892D');
  rightGrad.addColorStop(0.65, 'rgba(30, 64, 175, 0.55)');
  rightGrad.addColorStop(1, 'rgba(200, 162, 74, 0)');
  ctx.strokeStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(cx + gap, y);
  ctx.lineTo(cx + halfSpan, y);
  ctx.stroke();

  // Center brushed-gold diamond + twin pinpoints
  ctx.fillStyle = '#B8892D';
  drawDiamond(ctx, cx, y, 7, 7);
  ctx.fill();
  ctx.fillStyle = '#1E40AF';
  ctx.beginPath();
  ctx.arc(cx - 15, y, 2.4, 0, Math.PI * 2);
  ctx.arc(cx + 15, y, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Renders the executive 2400×1697 A4-Landscape ZERO HOURS Certificate of Participation
 * on archival pearl-ivory paper with midnight-navy & gold ribbon framing, real official
 * Chronosphere & 25 Years of Macro Vision Academy logos, embossed official gold seal,
 * and 3 balanced executive signature blocks (Executive Head, Technical Head, Hospitality Head).
 */
export function renderCertificateToCanvas(
  data: CertificateData,
  targetCanvas?: HTMLCanvasElement,
  assets?: CertificateBrandAssets | null
): HTMLCanvasElement {
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = CERT_CANVAS_WIDTH;
  canvas.height = CERT_CANVAS_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const W = CERT_CANVAS_WIDTH;
  const H = CERT_CANVAS_HEIGHT;
  const isMock = data.mode === 'MOCK';

  // 1. Luxury Archival Guilloché & Midnight-Navy/Gold Ribbon Backdrop
  if (assets?.backdrop && assets.backdrop.naturalWidth > 0) {
    ctx.drawImage(assets.backdrop, 0, 0, W, H);
  } else {
    drawFallbackArchivalBackdrop(ctx, W, H);
  }

  // Soft translucent white veil in exact inner reading area to guarantee effortless readability
  const centerVeil = ctx.createRadialGradient(W * 0.5, H * 0.52, 80, W * 0.5, H * 0.52, 920);
  centerVeil.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
  centerVeil.addColorStop(0.65, 'rgba(255, 255, 255, 0.28)');
  centerVeil.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = centerVeil;
  ctx.fillRect(200, 180, W - 400, H - 360);

  // Safe interior horizontal rails (clear of the diagonal corner navy-gold ribbons)
  const safeLeft = 385;
  const safeRight = W - 385;

  // 2. TOP CO-BRANDING HEADER — REAL CHRONOSPHERE LOGO (LEFT) & REAL 25 YEARS MVA LOGO (RIGHT)
  const logoCenterY = 266;

  if (assets?.chronosphereLogo && assets.chronosphereLogo.naturalWidth > 0) {
    const img = assets.chronosphereLogo;
    const targetH = 82;
    const targetW = (img.naturalWidth / img.naturalHeight) * targetH;
    ctx.drawImage(img, safeLeft, logoCenterY - targetH / 2 + 6, targetW, targetH);
  } else {
    ctx.save();
    ctx.font = '700 40px "Sora", sans-serif';
    ctx.fillStyle = '#071430';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHRONOSPHERE', safeLeft, logoCenterY);
    ctx.restore();
  }

  // Refined vertical metallic gold separator at top center
  ctx.save();
  const vSep = ctx.createLinearGradient(0, logoCenterY - 38, 0, logoCenterY + 38);
  vSep.addColorStop(0, 'rgba(184, 137, 45, 0)');
  vSep.addColorStop(0.5, 'rgba(184, 137, 45, 0.72)');
  vSep.addColorStop(1, 'rgba(184, 137, 45, 0)');
  ctx.strokeStyle = vSep;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(W / 2, logoCenterY - 38);
  ctx.lineTo(W / 2, logoCenterY + 38);
  ctx.stroke();
  ctx.restore();

  if (assets?.mvaLogo && assets.mvaLogo.naturalWidth > 0) {
    const img = assets.mvaLogo;
    const targetH = 122;
    const targetW = (img.naturalWidth / img.naturalHeight) * targetH;
    ctx.drawImage(img, safeRight - targetW, logoCenterY - targetH / 2 - 4, targetW, targetH);
  } else {
    ctx.save();
    ctx.font = '700 34px "Sora", sans-serif';
    ctx.fillStyle = '#0B4C93';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('MACRO VISION ACADEMY', safeRight, logoCenterY);
    ctx.restore();
  }

  // Crisp Gold-and-Navy Executive Header Divider
  const headerRuleY = 348;
  ctx.save();
  const hrGrad = ctx.createLinearGradient(safeLeft, headerRuleY, safeRight, headerRuleY);
  hrGrad.addColorStop(0, 'rgba(7, 20, 48, 0.08)');
  hrGrad.addColorStop(0.2, 'rgba(29, 78, 216, 0.45)');
  hrGrad.addColorStop(0.5, '#B8892D');
  hrGrad.addColorStop(0.8, 'rgba(29, 78, 216, 0.45)');
  hrGrad.addColorStop(1, 'rgba(7, 20, 48, 0.08)');
  ctx.strokeStyle = hrGrad;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(safeLeft, headerRuleY);
  ctx.lineTo(safeRight, headerRuleY);
  ctx.stroke();
  ctx.restore();

  // 3. GRAND INSTITUTIONAL DIPLOMA HEADING
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Event Eyebrow Kicker
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillStyle = isMock ? '#B45309' : '#1D4ED8';
  ctx.fillText(data.eventSubline, W / 2, 420);

  // Sculpted Engraved "CERTIFICATE"
  ctx.font = '700 106px "Cinzel", "Playfair Display", Georgia, serif';
  ctx.fillStyle = '#071430';
  ctx.fillText('CERTIFICATE', W / 2, 526);

  // Brushed Gold "OF PARTICIPATION" flanked by fine gold hairline rules
  const subY = 582;
  ctx.save();
  const goldGrad = ctx.createLinearGradient(W / 2 - 220, subY - 26, W / 2 + 220, subY + 4);
  goldGrad.addColorStop(0, '#8E6618');
  goldGrad.addColorStop(0.5, '#C79938');
  goldGrad.addColorStop(1, '#8E6618');
  ctx.font = '700 34px "Cinzel", Georgia, serif';
  ctx.fillStyle = goldGrad;
  const subLabel = 'O F   P A R T I C I P A T I O N';
  ctx.fillText(subLabel, W / 2, subY);

  const subW = ctx.measureText(subLabel).width;
  const wingGap = 28;
  const wingLen = 170;
  ctx.strokeStyle = 'rgba(184, 137, 45, 0.72)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(W / 2 - subW / 2 - wingGap - wingLen, subY - 11);
  ctx.lineTo(W / 2 - subW / 2 - wingGap, subY - 11);
  ctx.moveTo(W / 2 + subW / 2 + wingGap, subY - 11);
  ctx.lineTo(W / 2 + subW / 2 + wingGap + wingLen, subY - 11);
  ctx.stroke();

  ctx.fillStyle = '#B8892D';
  drawDiamond(ctx, W / 2 - subW / 2 - wingGap, subY - 11, 5, 5);
  ctx.fill();
  drawDiamond(ctx, W / 2 + subW / 2 + wingGap, subY - 11, 5, 5);
  ctx.fill();
  ctx.restore();

  // Subtle ZERO HOURS editorial italic subtitle
  ctx.font = 'italic 500 25px "Playfair Display", Georgia, serif';
  ctx.fillStyle = '#475569';
  ctx.fillText(
    isMock
      ? '“Sharpening analytical thinking and calm composure ahead of the clock.”'
      : '“Recognising sharp thinking, originality, and calm composure under the clock.”',
    W / 2,
    638
  );

  // 4. RECIPIENT PRESENTATION (Centered Hero Stage)
  ctx.font = '600 19px "Sora", sans-serif';
  ctx.fillStyle = '#1E3A8A';
  ctx.fillText('T H I S   I S   T O   P R O U D L Y   C E R T I F Y   T H A T', W / 2, 708);

  // Auto-fit Ceremonial Serif Full Name (handles 35–48 char names cleanly!)
  const displayName = formatDisplayName(data.participantName);
  const maxNameW = W - 560;
  let nameFontSize = 96;
  while (nameFontSize > 48) {
    ctx.font = `700 ${nameFontSize}px "Playfair Display", Georgia, serif`;
    if (ctx.measureText(displayName).width <= maxNameW) break;
    nameFontSize -= 4;
  }

  const nameY = 816;
  ctx.fillStyle = '#050E26';
  ctx.fillText(displayName, W / 2, nameY);

  // Refined Gold-and-Cobalt Flourish Underline
  const measuredW = Math.min(maxNameW, ctx.measureText(displayName).width);
  const flourishHalf = Math.max(250, Math.min(520, measuredW * 0.56));
  drawExecutiveFlourishRule(ctx, W / 2, nameY + 30, flourishHalf);

  // Clean Unboxed Class & Participant ID Line
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillStyle = '#1E40AF';
  ctx.fillText(
    `${data.classLabel}    ·    ID: ${data.competitionId}`,
    W / 2,
    nameY + 76
  );

  // Formal Two-Line Institutional Citation
  ctx.font = '400 27px "Sora", sans-serif';
  ctx.fillStyle = '#1E293B';
  ctx.fillText(data.citationLine1, W / 2, nameY + 138);
  ctx.fillText(data.citationLine2, W / 2, nameY + 178);

  // Quiet Unboxed Event Metadata Strip
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillStyle = '#475569';
  ctx.fillText(
    `${data.formatLabel.toUpperCase()}    ·    STATIONS RESOLVED: ${data.resolvedLabel}    ·    DATE: ${data.issuedDateLabel}`,
    W / 2,
    nameY + 230
  );

  // 5. EMBOSSED GOLD-FOIL OFFICIAL SEAL (Centered cleanly above the 3 signature blocks!)
  drawExecutiveGoldSeal(ctx, W / 2, 1144, 62, isMock);

  // 6. THREE EXECUTIVE SIGNATURE BLOCKS (Executive Head · Technical Head · Hospitality Head)
  const sigLineY = 1326;
  const sigPositions = [580, W / 2, W - 580];
  const sigHalfW = 195;

  data.signatories.forEach((sig, idx) => {
    const sx = sigPositions[idx] ?? W / 2;

    // Crisp deep-navy signature rule with brushed-gold diamond finials
    ctx.save();
    ctx.strokeStyle = '#0B1D45';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - sigHalfW, sigLineY);
    ctx.lineTo(sx + sigHalfW, sigLineY);
    ctx.stroke();

    ctx.fillStyle = '#B8892D';
    drawDiamond(ctx, sx - sigHalfW, sigLineY, 3.5, 3.5);
    ctx.fill();
    drawDiamond(ctx, sx + sigHalfW, sigLineY, 3.5, 3.5);
    ctx.fill();
    ctx.restore();

    // Executive Role Title
    ctx.font = '700 22px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#071430';
    ctx.textAlign = 'center';
    ctx.fillText(sig.role, sx, sigLineY + 38);

    // Subtle Sub-Label
    ctx.font = '500 16px "Sora", sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText(sig.organization, sx, sigLineY + 66);
  });

  // 7. QUIET ARCHIVAL VERIFICATION FOOTER
  const footerY = 1458;
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'left';
  ctx.fillText(`CREDENTIAL ID: ${data.certificateId}`, safeLeft, footerY);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('0x5A 45 52 4F 20 48 4F 55 52 53', W / 2, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748B';
  ctx.fillText('CHRONOSPHERE × MACRO VISION ACADEMY, BURHANPUR', safeRight, footerY);

  return canvas;
}

/* ============================================================================
 * RELIABLE CROSS-BROWSER DOWNLOAD HELPERS (Chrome, Firefox, Safari, Mobile)
 * ========================================================================== */

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

async function ensureCertificateFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 2000)),
    ]);
  } catch {
    // proceed with available fallback fonts
  }
}

export function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const [header, base64] = dataUrl.split(',');
  if (!base64) {
    throw new Error('Invalid canvas data URL.');
  }
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function canvasToBlobWithFallback(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob> {
  const blobFromToBlob = await new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    try {
      canvas.toBlob((b) => resolve(b), mime, quality);
    } catch {
      resolve(null);
    }
  });
  if (blobFromToBlob) return blobFromToBlob;
  const dataUrl = canvas.toDataURL(mime, quality);
  return dataUrlToBlob(dataUrl, mime);
}

export async function downloadCertificatePng(data: CertificateData): Promise<void> {
  await ensureCertificateFontsLoaded();
  const assets = await loadCertificateBrandAssets();
  const canvas = renderCertificateToCanvas(data, undefined, assets);
  const blob = await canvasToBlobWithFallback(canvas, 'image/png', 1.0);
  triggerBlobDownload(blob, buildCertificateFilename(data.participantName, 'png'));
}

export async function downloadCertificatePdf(data: CertificateData): Promise<void> {
  await ensureCertificateFontsLoaded();
  const assets = await loadCertificateBrandAssets();
  const canvas = renderCertificateToCanvas(data, undefined, assets);
  const jpegBlob = await canvasToBlobWithFallback(canvas, 'image/jpeg', 0.95);
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBytes = buildPdfFromJpegBytes(jpegBytes, canvas.width, canvas.height);
  const pdfBuffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength
  ) as ArrayBuffer;
  const pdfBlob = new Blob([pdfBuffer], { type: 'application/pdf' });
  triggerBlobDownload(pdfBlob, buildCertificateFilename(data.participantName, 'pdf'));
}
