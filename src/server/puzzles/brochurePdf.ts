/**
 * SERVER-ONLY 10-PAGE OFFICIAL BROCHURE PDF GENERATOR
 * Chronosphere: Zero Hour — Macro Vision Academy, Burhanpur (25 Years Silver Jubilee)
 * Restricted strictly to Super Admin `aviralsultaniya`.
 * Contains ZERO website names, domains, or URLs anywhere in the document.
 */
import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';

const PAGE_W = 841.89; // A4 Landscape width in pt
const PAGE_H = 595.28; // A4 Landscape height in pt
const TOTAL_PAGES = 10;

const ASSETS_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');

const C = {
  bgDark: '#050914',
  bgDarkPanel: '#0C1428',
  bgDarkCard: '#111C36',
  bgLight: '#F4F7FC',
  white: '#FFFFFF',
  inkDark: '#0F172A',
  inkMid: '#334155',
  inkMuted: '#64748B',
  inkLight: '#F1F5F9',
  inkSoft: '#B8C7DC',
  cyan: '#00C8F0',
  cyanSoft: '#7BE8FF',
  blue: '#1D4ED8',
  indigo: '#312E81',
  violet: '#7C3AED',
  violetSoft: '#C4B5FD',
  emerald: '#10B981',
  emeraldSoft: '#6EE7B7',
  gold: '#D97706',
  goldLight: '#FBBF24',
  borderLight: '#D6E0EE',
  borderDark: '#1E2D4D',
};

function resolveLocalAsset(filename: string): string | null {
  const safeName = path.basename(filename);
  const fullPath = path.resolve(ASSETS_DIR, safeName);
  if (!fullPath.startsWith(ASSETS_DIR + path.sep)) return null;
  return fs.existsSync(fullPath) ? fullPath : null;
}

function drawSafeImage(
  doc: PDFKit.PDFDocument,
  filename: string,
  x: number,
  y: number,
  w: number,
  h: number,
  mode: 'cover' | 'fit' = 'cover',
  radius = 0
): boolean {
  const imgPath = resolveLocalAsset(filename);
  if (!imgPath) return false;
  try {
    doc.save();
    if (radius > 0) {
      doc.roundedRect(x, y, w, h, radius).clip();
    } else {
      doc.rect(x, y, w, h).clip();
    }
    if (mode === 'cover') {
      doc.image(imgPath, x, y, { cover: [w, h], align: 'center', valign: 'center' });
    } else {
      doc.image(imgPath, x, y, { fit: [w, h], align: 'center', valign: 'center' });
    }
    doc.restore();
    return true;
  } catch {
    doc.restore();
    return false;
  }
}

function drawInfinityEmblem(
  doc: PDFKit.PDFDocument,
  cx: number,
  cy: number,
  scale = 1,
  color = C.cyan
) {
  doc.save();
  doc.translate(cx, cy).scale(scale);
  doc.lineWidth(2.4).strokeColor(color);
  // Left loop
  doc
    .moveTo(0, 0)
    .bezierCurveTo(-9, -11, -24, -11, -24, 0)
    .bezierCurveTo(-24, 11, -9, 11, 0, 0)
    .stroke();
  // Right loop
  doc
    .moveTo(0, 0)
    .bezierCurveTo(9, -11, 24, -11, 24, 0)
    .bezierCurveTo(24, 11, 9, 11, 0, 0)
    .stroke();
  // Center temporal core dot
  doc.circle(0, 0, 2.3).fill(C.white);
  doc.restore();
}

function drawCircuitWatermark(doc: PDFKit.PDFDocument, dark: boolean) {
  doc.save();
  const strokeCol = dark ? '#1A345C' : '#CBD8EC';
  const nodeCol = dark ? '#00C8F0' : '#94A3B8';
  doc.strokeColor(strokeCol).lineWidth(0.9).strokeOpacity(dark ? 0.35 : 0.45);
  doc.fillColor(nodeCol).fillOpacity(dark ? 0.3 : 0.35);

  // Top-left PCB traces
  const traces: Array<Array<[number, number]>> = [
    [[0, 62], [58, 62], [78, 42], [156, 42]],
    [[0, 82], [44, 82], [68, 106], [122, 106]],
    [[PAGE_W, 74], [PAGE_W - 64, 74], [PAGE_W - 88, 50], [PAGE_W - 170, 50]],
    [[PAGE_W, 104], [PAGE_W - 48, 104], [PAGE_W - 72, 128], [PAGE_W - 130, 128]],
    [[0, PAGE_H - 86], [56, PAGE_H - 86], [82, PAGE_H - 60], [164, PAGE_H - 60]],
    [[PAGE_W, PAGE_H - 96], [PAGE_W - 72, PAGE_H - 96], [PAGE_W - 96, PAGE_H - 72], [PAGE_W - 186, PAGE_H - 72]],
  ];

  for (const pts of traces) {
    doc.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      doc.lineTo(pts[i][0], pts[i][1]);
    }
    doc.stroke();
    const last = pts[pts.length - 1];
    doc.circle(last[0], last[1], 2.8).fill();
  }
  doc.restore();
}

function drawPageChrome(doc: PDFKit.PDFDocument, pageNum: number, dark: boolean) {
  const marginX = 42;
  const footerY = PAGE_H - 30;
  doc.save();

  // Top subtle accent bar
  doc.rect(0, 0, PAGE_W, 3.5).fill(dark ? C.cyan : C.blue);

  // Footer divider
  doc
    .moveTo(marginX, footerY - 8)
    .lineTo(PAGE_W - marginX, footerY - 8)
    .lineWidth(0.6)
    .strokeColor(dark ? '#1E2D4D' : '#CBD5E1')
    .stroke();

  // Left footer brand (strictly zero website names or URLs)
  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor(dark ? '#8FA6C4' : '#475569')
    .text('CHRONOSPHERE: ZERO HOUR   |   MACRO VISION ACADEMY, BURHANPUR', marginX, footerY, {
      lineBreak: false,
    });

  // Right footer page number
  const pageLabel = `PAGE ${String(pageNum).padStart(2, '0')} / ${TOTAL_PAGES}`;
  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor(dark ? C.cyan : C.blue)
    .text(pageLabel, PAGE_W - marginX - 90, footerY, {
      width: 90,
      align: 'right',
      lineBreak: false,
    });

  doc.restore();
}

function drawSectionHeader(
  doc: PDFKit.PDFDocument,
  indexLabel: string,
  title: string,
  subtitle: string,
  dark: boolean
) {
  const x = 42;
  const y = 28;
  doc.save();

  // Index pill
  doc.roundedRect(x, y, 164, 18, 4).fill(dark ? '#0F2544' : '#DBEAFE');
  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(dark ? C.cyan : C.blue)
    .text(indexLabel.toUpperCase(), x + 8, y + 5, { width: 148, lineBreak: false });

  // Title
  doc
    .font('Helvetica-Bold')
    .fontSize(24)
    .fillColor(dark ? C.white : C.inkDark)
    .text(title, x, y + 24, { width: 560, lineBreak: false });

  // Subtitle
  doc
    .font('Helvetica')
    .fontSize(10.5)
    .fillColor(dark ? C.inkSoft : C.inkMuted)
    .text(subtitle, x, y + 53, { width: 600, lineBreak: false });

  // Top-right mini emblem
  drawInfinityEmblem(doc, PAGE_W - 72, y + 20, 0.72, dark ? C.cyan : C.blue);
  doc
    .font('Helvetica-Bold')
    .fontSize(6.8)
    .fillColor(dark ? '#8FA6C4' : '#64748B')
    .text('AHEAD OF TIME', PAGE_W - 112, y + 34, { width: 80, align: 'center', lineBreak: false });

  // Subtle horizontal rule
  doc
    .moveTo(x, y + 73)
    .lineTo(PAGE_W - x, y + 73)
    .lineWidth(0.8)
    .strokeColor(dark ? C.borderDark : C.borderLight)
    .stroke();

  doc.restore();
}

/* ============================================================================
 * PAGE 1 — FULL-BLEED COVER PAGE
 * ========================================================================== */
function renderPage1Cover(doc: PDFKit.PDFDocument) {
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgDark);

  // Subtle full-bleed background lab environment
  doc.save();
  doc.opacity(0.28);
  drawSafeImage(doc, 'sector_lab_environment_1795774813947.jpg', 0, 0, PAGE_W, PAGE_H, 'cover');
  doc.restore();

  // Deep radial vignette panels
  doc.save();
  doc.fillColor('#040814').fillOpacity(0.62).rect(0, 0, PAGE_W, PAGE_H).fill();
  doc.restore();

  drawCircuitWatermark(doc, true);

  // Top-left Chronosphere Brand Lockup
  drawInfinityEmblem(doc, 76, 46, 0.95, C.cyan);
  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor(C.white)
    .text('CHRONOSPHERE', 110, 35, { lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor(C.cyanSoft)
    .text('A H E A D   O F   T I M E', 110, 50, { lineBreak: false });

  // Top-right Silver Jubilee Badge
  doc.save();
  doc.roundedRect(PAGE_W - 246, 26, 204, 42, 8).fill('#0D1830').strokeColor(C.goldLight).lineWidth(1.1).stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(C.goldLight)
    .text('25 YEARS SILVER JUBILEE', PAGE_W - 236, 34, { width: 184, align: 'center', lineBreak: false });
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor(C.white)
    .text('MACRO VISION ACADEMY', PAGE_W - 236, 47, { width: 184, align: 'center', lineBreak: false });
  doc.restore();

  // Concentric Temporal Rings in Center
  const cx = PAGE_W / 2;
  const cy = 286;
  doc.save();
  doc.circle(cx, cy, 178).lineWidth(1.2).strokeColor(C.cyan).strokeOpacity(0.25).dash(12, { space: 8 }).stroke();
  doc.undash();
  doc.circle(cx, cy, 148).lineWidth(1.5).strokeColor(C.emerald).strokeOpacity(0.32).dash(32, { space: 12 }).stroke();
  doc.undash();
  doc.circle(cx, cy, 118).lineWidth(1).strokeColor(C.violetSoft).strokeOpacity(0.35).stroke();
  doc.restore();

  // Framed Sci-Fi Companion Artwork on Left & Right (echoing sample cover, ultra-clean)
  const cardW = 154;
  const cardH = 224;
  const cardY = 234;

  // Left Card — TEMI
  doc.save();
  doc.roundedRect(44, cardY, cardW, cardH, 12).fill('#081022').strokeColor(C.cyan).lineWidth(1.2).stroke();
  drawSafeImage(doc, 'temi_realistic_calm_1795832586930.jpg', 49, cardY + 5, cardW - 10, cardH - 46, 'cover', 8);
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(C.cyan)
    .text('TEMI', 54, cardY + cardH - 34, { width: cardW - 20, lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor(C.inkSoft)
    .text('Facility Guidance Android', 54, cardY + cardH - 21, { width: cardW - 20, lineBreak: false });
  doc.restore();

  // Right Card — ECHO
  const rx = PAGE_W - 44 - cardW;
  doc.save();
  doc.roundedRect(rx, cardY, cardW, cardH, 12).fill('#081022').strokeColor(C.violet).lineWidth(1.2).stroke();
  drawSafeImage(doc, 'echo_realistic_portrait_1795832591344.jpg', rx + 5, cardY + 5, cardW - 10, cardH - 46, 'cover', 8);
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(C.violetSoft)
    .text('ECHO', rx + 10, cardY + cardH - 34, { width: cardW - 20, lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor(C.inkSoft)
    .text('Residual Facility Intelligence', rx + 10, cardY + cardH - 21, { width: cardW - 20, lineBreak: false });
  doc.restore();

  // Center Hero Typography
  doc.save();
  doc.roundedRect(cx - 135, 166, 270, 22, 11).fill('#0B1D3A').strokeColor(C.cyan).lineWidth(0.8).stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor(C.cyanSoft)
    .text('OFFICIAL EVENT BROCHURE   |   EDITION 2026', cx - 135, 173, {
      width: 270,
      align: 'center',
      lineBreak: false,
    });

  doc
    .font('Helvetica-Bold')
    .fontSize(44)
    .fillColor(C.white)
    .text('CHRONOSPHERE', cx - 220, 206, { width: 440, align: 'center', lineBreak: false });

  doc
    .font('Helvetica-Bold')
    .fontSize(29)
    .fillColor(C.cyan)
    .text('ZERO HOUR', cx - 180, 260, { width: 360, align: 'center', lineBreak: false });

  // Crisp divider bar
  doc.rect(cx - 80, 300, 160, 2.2).fill(C.emerald);

  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor(C.inkLight)
    .text('5 SECTORS   |   20 CHAMBERS   |   100 INTERACTIVE TRIALS', cx - 210, 314, {
      width: 420,
      align: 'center',
      lineBreak: false,
    });

  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(C.inkSoft)
    .text(
      'Enter the Subterranean Facility. Decode Lost Signals. Master Logic, Physics & Python.',
      cx - 200,
      336,
      { width: 400, align: 'center', lineGap: 3 }
    );

  // Center Highlight Strip
  const pillY = 386;
  const stats = [
    { val: '3 HOURS', lbl: 'MISSION WINDOW' },
    { val: '400 iMacs', lbl: 'MVA TECH LAB' },
    { val: '500 Q BANK', lbl: '5 SETS x 100 Q' },
  ];
  const pillW = 116;
  const startPx = cx - (pillW * 3 + 20) / 2;
  stats.forEach((st, idx) => {
    const px = startPx + idx * (pillW + 10);
    doc.roundedRect(px, pillY, pillW, 46, 8).fill('#0A142B').strokeColor('#1F355C').lineWidth(0.9).stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(idx === 1 ? C.goldLight : C.cyan)
      .text(st.val, px + 6, pillY + 10, { width: pillW - 12, align: 'center', lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor(C.inkSoft)
      .text(st.lbl, px + 6, pillY + 27, { width: pillW - 12, align: 'center', lineBreak: false });
  });
  doc.restore();

  // Bottom Championship Banner
  doc.save();
  doc.roundedRect(44, PAGE_H - 88, PAGE_W - 88, 36, 8).fill('#0A1429').strokeColor('#1D3254').lineWidth(0.8).stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(C.white)
    .text(
      'MACRO VISION ACADEMY, BURHANPUR   |   FLAGSHIP INTERACTIVE STEM, LOGIC & PYTHON CHAMPIONSHIP',
      54,
      PAGE_H - 74,
      { width: PAGE_W - 108, align: 'center', lineBreak: false }
    );
  doc.restore();

  drawPageChrome(doc, 1, true);
}

/* ============================================================================
 * PAGE 2 — ABOUT MACRO VISION ACADEMY (25 YEARS SILVER JUBILEE)
 * ========================================================================== */
function renderPage2AboutMva(doc: PDFKit.PDFDocument) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgLight);
  drawCircuitWatermark(doc, false);
  drawSectionHeader(
    doc,
    '01 / HOST INSTITUTION',
    'About Macro Vision Academy',
    'Celebrating 25 Years of Academic Distinction, Disciplined Learning & Value-Based Education',
    false
  );

  // Left Editorial Narrative Card
  const lx = 42;
  const ly = 118;
  const lw = 486;
  const lh = 422;
  doc.save();
  doc.roundedRect(lx, ly, lw, lh, 12).fill(C.white).strokeColor(C.borderLight).lineWidth(1).stroke();
  doc.rect(lx, ly, lw, 5).fill(C.blue);

  // Silver Jubilee ribbon inside card
  doc.roundedRect(lx + 22, ly + 20, 210, 22, 6).fill('#FEF3C7').strokeColor('#F59E0B').lineWidth(0.7).stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#B45309')
    .text('SILVER JUBILEE   |   25 YEARS OF EXCELLENCE', lx + 30, ly + 27, { lineBreak: false });

  const paragraphs = [
    'For 25 remarkable years, Macro Vision Academy has stood as a symbol of academic distinction, disciplined learning, and value-based education. Celebrating its Silver Jubilee, MVA continues to inspire generations of learners across India.',
    'At MVA, education extends far beyond classrooms and examinations. The Academy is committed to nurturing individuals who understand the value of time, discipline, responsibility, and moral character. Rooted in strong core principles, students are encouraged to develop integrity, leadership, resilience, and a deep sense of accountability -- qualities essential for success in every sphere of life.',
    'Holistic development remains the foundation of the MVA philosophy. Through structured exposure to academics, sports, public speaking, innovation, arts, media, and leadership activities, students are empowered to discover their true potential. The institution fosters an environment where creativity is celebrated, independent thinking is encouraged, and excellence becomes a habit rather than an achievement.',
    'With world-class infrastructure, a progressive academic ecosystem, and a culture driven by innovation and values, Macro Vision Academy continues to prepare future-ready leaders. As it marks 25 years of excellence, MVA proudly carries forward its mission of building intellectually capable, emotionally balanced, and socially responsible individuals for a rapidly evolving world.',
  ];

  let curY = ly + 56;
  for (const para of paragraphs) {
    doc
      .font('Helvetica')
      .fontSize(10.3)
      .fillColor(C.inkMid)
      .text(para, lx + 22, curY, { width: lw - 44, align: 'left', lineGap: 4 });
    curY = doc.y + 13;
  }
  doc.restore();

  // Right Column — 4 Core Pillars
  const rx = lx + lw + 22;
  const rw = PAGE_W - 42 - rx;
  const pillars = [
    {
      accent: C.gold,
      tag: 'LEGACY',
      title: '25 Years of Distinction',
      desc: 'A Silver Jubilee milestone defined by disciplined scholarship, board & competitive excellence, and strong ethics.',
    },
    {
      accent: C.blue,
      tag: 'CHARACTER',
      title: 'Value-Based Education',
      desc: 'Nurturing integrity, respect for time, personal responsibility, resilience, and leadership in every student.',
    },
    {
      accent: C.violet,
      tag: 'EXPOSURE',
      title: 'Holistic Development',
      desc: 'Balanced growth across academics, technology, sports, public speaking, arts, media, and student governance.',
    },
    {
      accent: C.emerald,
      tag: 'VISION',
      title: 'Future-Ready Leaders',
      desc: 'Progressive campus infrastructure and an innovation-driven culture preparing students for tomorrow.',
    },
  ];

  pillars.forEach((p, idx) => {
    const py = ly + idx * 108;
    const ph = 98;
    doc.save();
    doc.roundedRect(rx, py, rw, ph, 10).fill(C.white).strokeColor(C.borderLight).lineWidth(0.9).stroke();
    doc.roundedRect(rx, py, 6, ph, 3).fill(p.accent);
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(p.accent)
      .text(p.tag, rx + 18, py + 12, { lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .fillColor(C.inkDark)
      .text(p.title, rx + 18, py + 24, { width: rw - 28, lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(9.2)
      .fillColor(C.inkMuted)
      .text(p.desc, rx + 18, py + 44, { width: rw - 28, lineGap: 3 });
    doc.restore();
  });

  drawPageChrome(doc, 2, false);
}

/* ============================================================================
 * PAGE 3 — ABOUT CHRONOSPHERE (18,000 SQ.FT. TECH LAB & 400 iMacs)
 * ========================================================================== */
function renderPage3AboutChronosphere(doc: PDFKit.PDFDocument) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgDark);
  drawCircuitWatermark(doc, true);
  drawSectionHeader(
    doc,
    '02 / TECHNOLOGY ECOSYSTEM',
    'About Chronosphere',
    'Ahead of Time -- Where Next-Generation Computing Meets Hands-On Student Innovation',
    true
  );

  // Left Feature Panel
  const lx = 42;
  const ly = 120;
  const lw = 426;
  const lh = 282;

  doc.save();
  doc.roundedRect(lx, ly, lw, lh, 12).fill(C.bgDarkPanel).strokeColor(C.cyan).lineWidth(1).stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(C.cyan)
    .text("INDIA'S PIONEERING SCHOOL TECH LAB", lx + 24, ly + 22, { lineBreak: false });

  doc
    .font('Helvetica-Bold')
    .fontSize(17.5)
    .fillColor(C.white)
    .text(
      "Macro Vision Academy, Burhanpur -- India's first school to launch a state-of-the-art 18,000 sq. ft. Tech Lab with 12 specialized labs and 400 Apple iMacs.",
      lx + 24,
      ly + 44,
      { width: lw - 48, lineGap: 4 }
    );

  doc.rect(lx + 24, ly + 150, 90, 2.5).fill(C.emerald);

  doc
    .font('Helvetica')
    .fontSize(10.8)
    .fillColor(C.inkSoft)
    .text(
      'Through industry-standard curricula and globally recognized certificate programs, Chronosphere prepares students to become future-ready innovators, analytical thinkers, and builders.',
      lx + 24,
      ly + 166,
      { width: lw - 48, lineGap: 4.5 }
    );

  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#9FB5D1')
    .text(
      'Guided by its signature ethos -- "Ahead of Time" -- Chronosphere transforms theoretical STEM education into real-world engineering, algorithmic coding, diagnostics, and collaborative technical leadership.',
      lx + 24,
      ly + 226,
      { width: lw - 48, lineGap: 3.5 }
    );
  doc.restore();

  // Right Showcase Artwork Card
  const rx = lx + lw + 22;
  const rw = PAGE_W - 42 - rx;
  doc.save();
  doc.roundedRect(rx, ly, rw, lh, 12).fill(C.bgDarkPanel).strokeColor(C.borderDark).lineWidth(1).stroke();
  drawSafeImage(doc, 'title_lab_backdrop_1795605244313.jpg', rx + 10, ly + 10, rw - 20, lh - 56, 'cover', 8);
  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor(C.white)
    .text('CHRONOSPHERE INNOVATION COMPLEX', rx + 16, ly + lh - 36, { lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor(C.cyanSoft)
    .text('12 Specialized Laboratories  |  Industry-Standard Curriculum', rx + 16, ly + lh - 22, { lineBreak: false });
  doc.restore();

  // Bottom 4-Stat Metric Strip
  const statY = 422;
  const statH = 114;
  const gap = 16;
  const statW = (PAGE_W - 84 - gap * 3) / 4;
  const metrics = [
    { val: '18,000', unit: 'SQ. FT.', label: 'State-of-the-Art Tech Lab Campus', accent: C.cyan },
    { val: '12', unit: 'LABS', label: 'Dedicated Specialized Innovation Zones', accent: C.emerald },
    { val: '400', unit: 'iMacs', label: 'High-Performance Apple Workstations', accent: C.goldLight },
    { val: 'GLOBAL', unit: 'CERTS', label: 'Industry-Standard Certificate Programs', accent: C.violetSoft },
  ];

  metrics.forEach((m, i) => {
    const mx = 42 + i * (statW + gap);
    doc.save();
    doc.roundedRect(mx, statY, statW, statH, 10).fill(C.bgDarkCard).strokeColor('#1F335A').lineWidth(1).stroke();
    doc.rect(mx, statY, statW, 4).fill(m.accent);
    doc
      .font('Helvetica-Bold')
      .fontSize(26)
      .fillColor(m.accent)
      .text(m.val, mx + 16, statY + 18, { lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(C.white)
      .text(m.unit, mx + 16, statY + 52, { lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(C.inkSoft)
      .text(m.label, mx + 16, statY + 70, { width: statW - 32, lineGap: 2.5 });
    doc.restore();
  });

  drawPageChrome(doc, 3, true);
}

/* ============================================================================
 * PAGE 4 — INSIDE THE CHRONOSPHERE ARENA (REAL MVA TECH LAB PHOTO SPREAD)
 * ========================================================================== */
function renderPage4ArenaGallery(doc: PDFKit.PDFDocument) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgLight);
  drawCircuitWatermark(doc, false);
  drawSectionHeader(
    doc,
    '03 / INSIDE THE ARENA',
    'The Chronosphere Tech Lab in Action',
    "Live Competition Inside Macro Vision Academy's 400-iMac Technology Complex",
    false
  );

  // Main Framed Photo Spread (Actual MVA Tech Lab Collage from Sample Brochure)
  const fx = 42;
  const fy = 116;
  const fw = PAGE_W - 84;
  const fh = 330;

  doc.save();
  doc.roundedRect(fx, fy, fw, fh, 12).fill(C.white).strokeColor(C.borderLight).lineWidth(1.2).stroke();
  const ok = drawSafeImage(doc, 'mva_tech_lab_collage.jpg', fx + 8, fy + 8, fw - 16, fh - 16, 'cover', 8);
  if (!ok) {
    drawSafeImage(doc, 'sector_lab_environment_1795774813947.jpg', fx + 8, fy + 8, fw - 16, fh - 16, 'cover', 8);
  }
  doc.restore();

  // Three Crisp Feature Captions Beneath Gallery
  const capY = 460;
  const capH = 82;
  const gap = 16;
  const capW = (fw - gap * 2) / 3;
  const captions = [
    {
      num: '01',
      title: 'Dedicated Apple iMac Stations',
      desc: 'Every operator competes on an individual high-resolution iMac inside a quiet, proctored lab environment.',
      accent: C.blue,
    },
    {
      num: '02',
      title: 'Synchronized Batch Launches',
      desc: 'Administrators launch all seated competitors simultaneously with real-time server monitoring and telemetry.',
      accent: C.violet,
    },
    {
      num: '03',
      title: 'High-Focus Analytical Arena',
      desc: 'Engineered for zero distractions, seamless interactive puzzle execution, and fair server-side evaluation.',
      accent: C.emerald,
    },
  ];

  captions.forEach((cap, idx) => {
    const cx = fx + idx * (capW + gap);
    doc.save();
    doc.roundedRect(cx, capY, capW, capH, 10).fill(C.white).strokeColor(C.borderLight).lineWidth(0.9).stroke();
    doc.roundedRect(cx + 12, capY + 12, 26, 20, 5).fill(cap.accent);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(C.white)
      .text(cap.num, cx + 12, capY + 17, { width: 26, align: 'center', lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor(C.inkDark)
      .text(cap.title, cx + 46, capY + 16, { width: capW - 58, lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(8.8)
      .fillColor(C.inkMuted)
      .text(cap.desc, cx + 12, capY + 40, { width: capW - 24, lineGap: 2.5 });
    doc.restore();
  });

  drawPageChrome(doc, 4, false);
}

/* ============================================================================
 * PAGE 5 — THE ZERO HOUR MISSION & FIVE SUBTERRANEAN SECTORS
 * ========================================================================== */
function renderPage5MissionSectors(doc: PDFKit.PDFDocument) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgDark);
  drawCircuitWatermark(doc, true);
  drawSectionHeader(
    doc,
    '04 / THE MISSION',
    'Zero Hour: Storyline & Five Sectors',
    'Navigate an Interactive 2.5D Subterranean Complex -- 5 Chapters, 20 Chambers, 100 Stations',
    true
  );

  // Top Storyline + Character Dossier Strip
  const topY = 118;
  const storyW = 456;
  const topH = 148;

  doc.save();
  doc.roundedRect(42, topY, storyW, topH, 12).fill(C.bgDarkPanel).strokeColor(C.borderDark).lineWidth(1).stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(C.cyan)
    .text('MISSION BRIEFING // PROJECT ZERO', 60, topY + 16, { lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(C.inkSoft)
    .text(
      'Deep beneath an abandoned research facility lies the Chronosphere -- a temporal containment complex frozen at Zero Hour. Participants enter as Operators tasked with exploring five sealed 2.5D sectors, unlocking blast doors room by room, restoring power, decoding lost transmissions, uncovering the missing scientist, resolving paradoxes, and stabilizing the Central Temporal Ring across 100 escalating challenges.',
      60,
      topY + 36,
      { width: storyW - 36, lineGap: 4 }
    );
  doc.restore();

  // Right Character Mini-Cards (TEMI & ECHO)
  const charX = 42 + storyW + 16;
  const charW = (PAGE_W - 42 - charX - 12) / 2;

  const chars = [
    {
      name: 'TEMI',
      role: 'Mission Companion AI',
      desc: 'Guides operators through facility sectors, unlocks protocols, and delivers chamber briefings.',
      img: 'temi_realistic_happy_1795832587616.jpg',
      accent: C.cyan,
    },
    {
      name: 'ECHO',
      role: 'Residual Network Entity',
      desc: 'Leaves encrypted anomalies, signal echoes, and forensic puzzles across all five sectors.',
      img: 'echo_realistic_portrait_1795832591344.jpg',
      accent: C.violetSoft,
    },
  ];

  chars.forEach((ch, idx) => {
    const cx = charX + idx * (charW + 12);
    doc.save();
    doc.roundedRect(cx, topY, charW, topH, 12).fill(C.bgDarkCard).strokeColor(ch.accent).lineWidth(0.9).stroke();
    drawSafeImage(doc, ch.img, cx + 10, topY + 10, 52, 62, 'cover', 6);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(ch.accent)
      .text(ch.name, cx + 70, topY + 16, { width: charW - 80, lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(C.white)
      .text(ch.role, cx + 70, topY + 32, { width: charW - 80, lineGap: 2 });
    doc
      .font('Helvetica')
      .fontSize(8.3)
      .fillColor(C.inkSoft)
      .text(ch.desc, cx + 12, topY + 82, { width: charW - 24, lineGap: 2.5 });
    doc.restore();
  });

  // 5-Sector Horizontal Roadmap Grid
  const secY = 286;
  const secH = 252;
  const sGap = 12;
  const secW = (PAGE_W - 84 - sGap * 4) / 5;

  const sectors = [
    {
      code: 'SECTOR 01',
      name: 'Engineering Wing',
      sub: 'Ch. 1 -- The Awakening',
      range: 'Q01 - Q20',
      accent: C.cyan,
      rooms: ['Sealed Entrance', 'Power Station', 'Security Corridor', 'Elevator Bay'],
      focus: 'Conduits, power grids, thermal faults & Python boot scripts.',
    },
    {
      code: 'SECTOR 02',
      name: 'Comms Laboratory',
      sub: 'Ch. 2 -- The Lost Signal',
      range: 'Q21 - Q40',
      accent: '#38BDF8',
      rooms: ['Comms Office', 'Receiver Chamber', 'Resonance Engine', 'Transmission Vault'],
      focus: 'Carrier waves, checksums, XOR firewalls & pulse recall.',
    },
    {
      code: 'SECTOR 03',
      name: 'Research Archives',
      sub: 'Ch. 3 -- Missing Scientist',
      range: 'Q41 - Q60',
      accent: C.violetSoft,
      rooms: ['Abandoned Office', 'Research Archive', 'Diagnostic Lab', "TEMI's Memory Core"],
      focus: 'Badge audits, testimony logic, timelines & memory defrag.',
    },
    {
      code: 'SECTOR 04',
      name: 'Temporal Sector',
      sub: 'Ch. 4 -- The Paradox',
      range: 'Q61 - Q80',
      accent: '#A78BFA',
      rooms: ['Temporal Storage', 'Logic Chamber', 'Resonance Bridge', 'Distorted Passage'],
      focus: 'Optical mirrors, drift math, harmonics & balance paradoxes.',
    },
    {
      code: 'SECTOR 05',
      name: 'Central Chamber',
      sub: 'Ch. 5 -- Zero Hour',
      range: 'Q81 - Q100',
      accent: C.emerald,
      rooms: ['Final Laboratory', 'Project Zero Deck', 'Temporal Reactor', 'Central Ring'],
      focus: 'Master synthesis, plasma mazes, dossiers & core restoration.',
    },
  ];

  sectors.forEach((sec, idx) => {
    const sx = 42 + idx * (secW + sGap);
    doc.save();
    doc.roundedRect(sx, secY, secW, secH, 10).fill(C.bgDarkPanel).strokeColor('#1F335A').lineWidth(0.9).stroke();
    doc.rect(sx, secY, secW, 4).fill(sec.accent);

    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(sec.accent)
      .text(sec.code, sx + 12, secY + 14, { lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(C.inkSoft)
      .text(sec.range, sx + secW - 58, secY + 14, { width: 46, align: 'right', lineBreak: false });

    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor(C.white)
      .text(sec.name, sx + 12, secY + 30, { width: secW - 24, lineGap: 2 });
    doc
      .font('Helvetica')
      .fontSize(8.2)
      .fillColor(sec.accent)
      .text(sec.sub, sx + 12, secY + 50, { width: secW - 24, lineBreak: false });

    doc
      .moveTo(sx + 12, secY + 67)
      .lineTo(sx + secW - 12, secY + 67)
      .lineWidth(0.6)
      .strokeColor(C.borderDark)
      .stroke();

    doc
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .fillColor('#8CA2C0')
      .text('4 SEALED CHAMBERS', sx + 12, secY + 75, { lineBreak: false });

    sec.rooms.forEach((room, rIdx) => {
      const ry = secY + 90 + rIdx * 20;
      doc.circle(sx + 16, ry + 4.5, 2.2).fill(sec.accent);
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(C.inkLight)
        .text(room, sx + 24, ry, { width: secW - 34, lineBreak: false });
    });

    doc
      .roundedRect(sx + 10, secY + 180, secW - 20, 60, 6)
      .fill('#091124')
      .strokeColor('#18294A')
      .lineWidth(0.6)
      .stroke();
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(C.inkSoft)
      .text(sec.focus, sx + 16, secY + 189, { width: secW - 32, lineGap: 2.5 });
    doc.restore();
  });

  drawPageChrome(doc, 5, true);
}

/* ============================================================================
 * PAGE 6 — CHALLENGE DOMAINS & COMPETITION SYLLABUS
 * ========================================================================== */
function renderPage6ChallengeDomains(doc: PDFKit.PDFDocument) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgLight);
  drawCircuitWatermark(doc, false);
  drawSectionHeader(
    doc,
    '05 / COMPETITION SYLLABUS',
    'Challenge Domains & Question Categories',
    '100 Hands-On Trials Spanning Coding, Interactive Engineering Puzzles, Case Studies & Mathematics',
    false
  );

  const startY = 120;
  const colGap = 18;
  const colW = (PAGE_W - 84 - colGap * 2) / 3;
  const colH = 352;

  const domains = [
    {
      badge: 'PILLAR 01',
      title: 'Puzzles & Interactive Trials',
      accent: C.blue,
      bgTint: '#EFF6FF',
      items: [
        { name: 'Basic Python Problem', desc: 'Trace outputs, debug loops, filter sequences, and write concise logic scripts.' },
        { name: 'Wiring Problem', desc: 'Connect power buses, relay terminals, and conduit routes under strict constraints.' },
        { name: 'Circuit Problem', desc: 'Configure logic gates, XOR switches, interlocks, and balanced load paths.' },
        { name: 'Transfer the Things Problem', desc: 'Optimize stepwise container, energy, or resource transfers without overflow.' },
        { name: 'Assemble Problem', desc: 'Reconstruct fragmented modules, code blocks, and structural sequences.' },
        { name: 'Music Tapping Problem', desc: 'Decode rhythmic pulses, harmonic sequences, and temporal tap patterns.' },
      ],
    },
    {
      badge: 'PILLAR 02',
      title: 'Case Studies',
      accent: C.violet,
      bgTint: '#F5F3FF',
      items: [
        {
          name: 'Technical Case Study',
          desc: 'Analyze multi-sensor facility telemetry, thermal & voltage logs, network packet drops, and hardware fault cascades to isolate the exact root cause.',
        },
        {
          name: 'Detective Case Study',
          desc: 'Cross-examine access-badge timestamps, shift breach ledgers, eyewitness testimonies, and archive discrepancies to uncover what happened inside Project Zero.',
        },
      ],
      noteTitle: 'Analytical Rigor',
      noteBody:
        'Case studies never give away answers via surface labels -- operators must correlate readings, eliminate red herrings, and verify every constraint logically.',
    },
    {
      badge: 'PILLAR 03',
      title: 'Mathematics Questions',
      accent: C.emerald,
      bgTint: '#ECFDF5',
      items: [
        {
          name: 'Progression Related',
          desc: 'Arithmetic, geometric, recursive, and differential drift progressions modeled inside facility clocks, counters, and turbine harmonics.',
        },
        {
          name: 'Coordinate Geometry',
          desc: '2D spatial grids, mirror reflection locks, shortest routing coordinates, symmetry axes, and distance calculations.',
        },
        {
          name: 'Graphs',
          desc: 'Interpret live telemetry curves, network node paths, resonance plots, and rate-of-change graphs to deduce exact values.',
        },
      ],
      noteTitle: 'Applied STEM',
      noteBody:
        'Every mathematical challenge is embedded directly inside an interactive engineering instrument rather than static textbook drills.',
    },
  ];

  domains.forEach((dom, idx) => {
    const dx = 42 + idx * (colW + colGap);
    doc.save();
    doc.roundedRect(dx, startY, colW, colH, 12).fill(C.white).strokeColor(C.borderLight).lineWidth(1).stroke();
    doc.rect(dx, startY, colW, 5).fill(dom.accent);

    doc.roundedRect(dx + 16, startY + 18, 72, 17, 4).fill(dom.bgTint);
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(dom.accent)
      .text(dom.badge, dx + 16, startY + 23, { width: 72, align: 'center', lineBreak: false });

    doc
      .font('Helvetica-Bold')
      .fontSize(14)
      .fillColor(C.inkDark)
      .text(dom.title, dx + 16, startY + 42, { width: colW - 32, lineBreak: false });

    let iy = startY + 68;
    for (const item of dom.items) {
      doc.circle(dx + 22, iy + 5, 3).fill(dom.accent);
      doc
        .font('Helvetica-Bold')
        .fontSize(9.8)
        .fillColor(C.inkDark)
        .text(item.name, dx + 32, iy, { width: colW - 46, lineBreak: false });
      doc
        .font('Helvetica')
        .fontSize(8.4)
        .fillColor(C.inkMuted)
        .text(item.desc, dx + 32, iy + 13, { width: colW - 46, lineGap: 2.2 });
      iy = doc.y + (dom.items.length > 4 ? 7 : 14);
    }

    if (dom.noteTitle && dom.noteBody) {
      const ny = startY + colH - 86;
      doc.roundedRect(dx + 14, ny, colW - 28, 72, 8).fill(dom.bgTint).strokeColor(dom.accent).lineWidth(0.6).stroke();
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(dom.accent)
        .text(dom.noteTitle.toUpperCase(), dx + 24, ny + 10, { lineBreak: false });
      doc
        .font('Helvetica')
        .fontSize(8.3)
        .fillColor(C.inkMid)
        .text(dom.noteBody, dx + 24, ny + 24, { width: colW - 48, lineGap: 2.5 });
    }

    doc.restore();
  });

  // Bottom Summary Strip
  doc.save();
  doc.roundedRect(42, 490, PAGE_W - 84, 52, 10).fill('#0F172A');
  doc
    .font('Helvetica-Bold')
    .fontSize(10.2)
    .fillColor(C.cyan)
    .text('5 ROTATING SETS (500 Q)   |   12 PUZZLE ENGINES + 4 GATE MINIGAMES   |   ZERO HINTS', 58, 504, {
      width: PAGE_W - 116,
      align: 'center',
      lineBreak: false,
    });
  doc
    .font('Helvetica')
    .fontSize(8.7)
    .fillColor(C.inkSoft)
    .text(
      'Batches run on 5 distinct 100-question sets with rotated names, values & codes, uniquely shuffled per student and locked upon first sign-in.',
      58,
      522,
      { width: PAGE_W - 116, align: 'center', lineBreak: false }
    );
  doc.restore();

  drawPageChrome(doc, 6, false);
}

/* ============================================================================
 * PAGE 7 — EVENT SCHEDULE & BATCH TIMINGS
 * ========================================================================== */
function renderPage7Schedule(doc: PDFKit.PDFDocument) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgLight);
  drawCircuitWatermark(doc, false);
  drawSectionHeader(
    doc,
    '06 / SESSION FORMAT',
    'Competition Format & Lab Protocol',
    'Individual 3-Hour Mission Window · Rotating 5-Set Question Bank · Live Server Recording',
    false
  );

  // 2 General Competition Format Cards (No Boys/Girls split, no batch numbers, no Phase 2/qualification)
  const cardY = 122;
  const gap = 24;
  const cardW = (PAGE_W - 84 - gap) / 2;
  const cardH = 222;

  const batchCards = [
    {
      day: 'SESSION FORMAT',
      accent: C.blue,
      bgBadge: '#DBEAFE',
      batchTitle: 'Individual 3-Hour Competition Window',
      time: '180 Minutes Personal Timer',
      duration: 'Personal System Battery · Live Auto-Save',
      notes:
        'Held at the Chronosphere Tech Lab Complex on campus\nReporting & Check-In: 15 mins prior to your scheduled session\nPersonal stopwatch runs strictly while signed into the session',
    },
    {
      day: 'FAIRNESS ENGINE',
      accent: C.violet,
      bgBadge: '#EDE9FE',
      batchTitle: '5 Rotating Sets & Server Verification',
      time: '100 Stations per Operator',
      duration: '500-Question Master Bank · Unique Shuffle',
      notes:
        '5 distinct 100-question variants with rotated names, clues & codes\nUnique per-student station shuffle locked upon first login\nAll answers & completion times verified directly on the server',
    },
  ];

  batchCards.forEach((d, idx) => {
    const x = 42 + idx * (cardW + gap);
    doc.save();
    doc.roundedRect(x, cardY, cardW, cardH, 12).fill(C.white).strokeColor(C.borderLight).lineWidth(1).stroke();
    doc.rect(x, cardY, cardW, 6).fill(d.accent);

    doc.roundedRect(x + 18, cardY + 20, 136, 24, 6).fill(d.bgBadge);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(d.accent)
      .text(d.day, x + 18, cardY + 27, { width: 136, align: 'center', lineBreak: false });

    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(C.inkDark)
      .text(d.batchTitle, x + 18, cardY + 56, { width: cardW - 36, lineBreak: false });

    // Time highlight box
    doc.roundedRect(x + 18, cardY + 80, cardW - 36, 52, 8).fill('#0B1326');
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(C.cyanSoft)
      .text('COMPETITION STANDARD', x + 28, cardY + 90, { lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(15.5)
      .fillColor(C.white)
      .text(d.time, x + 28, cardY + 104, { lineBreak: false });

    doc
      .font('Helvetica-Bold')
      .fontSize(8.8)
      .fillColor(d.accent)
      .text(d.duration, x + 18, cardY + 144, { lineBreak: false });

    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(C.inkMuted)
      .text(d.notes, x + 18, cardY + 162, { width: cardW - 36, lineGap: 4 });
    doc.restore();
  });

  // Bottom 4-Step Participant Journey Strip
  const flowY = 372;
  doc.save();
  doc
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor(C.inkDark)
    .text('HOW YOUR COMPETITION DAY WORKS', 42, flowY, { lineBreak: false });

  const steps = [
    { num: '01', title: 'Lab Reporting', desc: 'Arrive 15 minutes prior to your assigned batch and take your designated iMac seat.' },
    { num: '02', title: 'Operator Sign-In', desc: 'Log in using your official Competition ID and unique Access Code issued at check-in.' },
    { num: '03', title: 'Standby Launch', desc: 'Remain in the Standby Chamber until the Batch Administrator starts your session live.' },
    { num: '04', title: 'Official Recording', desc: 'Your accuracy and personal stopwatch time are automatically saved to the central server.' },
  ];

  const stepGap = 14;
  const stepW = (PAGE_W - 84 - stepGap * 3) / 4;
  steps.forEach((st, idx) => {
    const sx = 42 + idx * (stepW + stepGap);
    const sy = flowY + 22;
    doc.roundedRect(sx, sy, stepW, 138, 10).fill(C.white).strokeColor(C.borderLight).lineWidth(0.9).stroke();
    doc.circle(sx + 26, sy + 28, 15).fill(C.bgDark);
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor(C.cyan)
      .text(st.num, sx + 11, sy + 23, { width: 30, align: 'center', lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(C.inkDark)
      .text(st.title, sx + 16, sy + 54, { width: stepW - 32, lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(C.inkMuted)
      .text(st.desc, sx + 16, sy + 74, { width: stepW - 32, lineGap: 3 });
  });
  doc.restore();

  drawPageChrome(doc, 7, false);
}

/* ============================================================================
 * PAGE 8 — OFFICIAL RULES, TIMING & EVALUATION
 * ========================================================================== */
function renderPage8RulesEvaluation(doc: PDFKit.PDFDocument) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgDark);
  drawCircuitWatermark(doc, true);
  drawSectionHeader(
    doc,
    '07 / COMPETITION PROTOCOL',
    'Official Rules, Timing & Evaluation',
    'Strict Fair-Play Standards, Individual Stopwatch Tracking & Official Ranking Criteria',
    true
  );

  const panelY = 120;
  const panelH = 342;
  const panelGap = 20;
  const panelW = (PAGE_W - 84 - panelGap) / 2;

  // Left Panel — Fair Play & Conduct
  const lx = 42;
  doc.save();
  doc.roundedRect(lx, panelY, panelW, panelH, 12).fill(C.bgDarkPanel).strokeColor(C.cyan).lineWidth(1).stroke();
  doc.rect(lx, panelY, panelW, 5).fill(C.cyan);
  doc
    .font('Helvetica-Bold')
    .fontSize(12.5)
    .fillColor(C.white)
    .text('FAIR PLAY & CONDUCT RULES', lx + 22, panelY + 20, { lineBreak: false });

  const leftRules = [
    ['Solo ID & Zero Dual Logins', 'Compete solo with your assigned Competition ID and Access Code. Only one active workstation session is allowed.'],
    ['5 Rotating Sets + Shuffle', 'Batches draw from 5 distinct 100-question sets (500 Q bank) with unique per-student station shuffling locked at login.'],
    ['Single-Attempt Option Lock', '4-option choice, fault diagnosis, single-token & hidden-object stations allow strictly 1 try; constructive puzzles allow retries before bypass.'],
    ['3-Strike Fullscreen Proctoring', 'Exiting fullscreen, shrinking the window, switching tabs, or opening DevTools logs Warnings 1 & 2 and auto-locks on Strike 3.'],
    ['Zero Hints or External Aids', 'Phones, smartwatches, internet searches, AI tools, or notes are prohibited. No hint buttons or pause exploits exist.'],
    ['10 Unskippable Cutscenes', 'Full mission story plays across 10 narrated briefings (CS01-CS06 + mid-sector logs CS01B-CS04B) before advancing.'],
  ];

  let ry = panelY + 50;
  for (const [heading, detail] of leftRules) {
    doc.circle(lx + 26, ry + 5, 3).fill(C.cyan);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.4)
      .fillColor(C.cyanSoft)
      .text(heading, lx + 36, ry, { width: panelW - 56, lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(8.4)
      .fillColor(C.inkSoft)
      .text(detail, lx + 36, ry + 12.5, { width: panelW - 56, lineGap: 1.8 });
    ry = doc.y + 8.5;
  }
  doc.restore();

  // Right Panel — Stopwatch, Battery & Ranking Criteria
  const rx = lx + panelW + panelGap;
  doc.save();
  doc.roundedRect(rx, panelY, panelW, panelH, 12).fill(C.bgDarkPanel).strokeColor(C.emerald).lineWidth(1).stroke();
  doc.rect(rx, panelY, panelW, 5).fill(C.emerald);
  doc
    .font('Helvetica-Bold')
    .fontSize(12.5)
    .fillColor(C.white)
    .text('BATTERY, STOPWATCH & RANKING', rx + 22, panelY + 20, { lineBreak: false });

  const rightRules = [
    ['Personal 3-Hour Reserve', 'Every student gets a full 180-minute personal stopwatch & System Battery that runs strictly while signed into an active session.'],
    ['4 Chapter Gate Minigames', 'Complete Reactor Stabilizer, Keycard/Frequency Sync & Laser Shield Dodge at sector elevators to advance and recharge System Battery.'],
    ['Priority 1 -- Highest Score', 'Server-verified station accuracy (/100) is always ranked first. Constructive Mark Incorrect bypasses award 0 pts while unlocking doors.'],
    ['Priority 2 -- Fastest Stopwatch', 'When scores are tied, the shorter official active-play stopwatch time ranks higher.'],
    ['Priority 3 -- Fewest Wrong Tries', 'Identical score and time ties are broken cleanly by fewer wrong submissions across stations.'],
    ['Server Auto-Save & Authority', 'Every station is persisted live to prevent data loss. Official standings are finalized by the Organizing Committee.'],
  ];

  ry = panelY + 50;
  for (const [heading, detail] of rightRules) {
    doc.circle(rx + 26, ry + 5, 3).fill(C.emerald);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.4)
      .fillColor(C.emeraldSoft)
      .text(heading, rx + 36, ry, { width: panelW - 56, lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(8.4)
      .fillColor(C.inkSoft)
      .text(detail, rx + 36, ry + 12.5, { width: panelW - 56, lineGap: 1.8 });
    ry = doc.y + 8.5;
  }
  doc.restore();

  // Bottom Controls Bar
  doc.save();
  doc.roundedRect(42, 480, PAGE_W - 84, 58, 10).fill(C.bgDarkCard).strokeColor('#223761').lineWidth(0.9).stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(C.goldLight)
    .text('FACILITY NAVIGATION & PUZZLE QUICK CONTROLS', 60, 492, { lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(8.8)
    .fillColor(C.inkLight)
    .text(
      'Move: WASD / Arrows / Click   |   Sprint: Shift   |   Open / Gate Lock: E / Space   |   Submit Answer: Enter   |   Map: M   |   Journal: J   |   Rhythm: D F J K',
      60,
      510,
      { width: PAGE_W - 120, lineBreak: false }
    );
  doc.restore();

  drawPageChrome(doc, 8, true);
}

/* ============================================================================
 * PAGE 9 — ORGANIZING COMMITTEE (SECRETARIAT & HEADS)
 * ========================================================================== */
function drawTeamCard(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  name: string,
  role: string,
  accent: string,
  badgeBg: string
) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  doc.save();
  doc.roundedRect(x, y, w, h, 10).fill(C.white).strokeColor(C.borderLight).lineWidth(0.95).stroke();
  doc.rect(x, y, w, 4).fill(accent);

  // Monogram emblem
  const cx = x + w / 2;
  const cy = y + 32;
  doc.circle(cx, cy, 18).fill(badgeBg).strokeColor(accent).lineWidth(1.2).stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor(accent)
    .text(initials, cx - 18, cy - 5, { width: 36, align: 'center', lineBreak: false });

  // Name
  doc
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor(C.inkDark)
    .text(name, x + 8, y + 58, { width: w - 16, align: 'center', lineBreak: false });

  // Role ribbon
  doc.roundedRect(x + 12, y + h - 26, w - 24, 18, 5).fill(badgeBg);
  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor(accent)
    .text(role.toUpperCase(), x + 12, y + h - 21, { width: w - 24, align: 'center', lineBreak: false });
  doc.restore();
}

function renderPage9Team(doc: PDFKit.PDFDocument) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgLight);
  drawCircuitWatermark(doc, false);
  drawSectionHeader(
    doc,
    '08 / LEADERSHIP',
    'Organizing Committee',
    'The Student Secretariat, Technical Heads & Hospitality Heads Driving Chronosphere: Zero Hour',
    false
  );

  // Tier 1 — Secretary Generals (Centered, 2 larger cards)
  const sgW = 228;
  const sgH = 108;
  const sgGap = 28;
  const sgStartX = (PAGE_W - (sgW * 2 + sgGap)) / 2;
  const sgY = 122;

  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(C.gold)
    .text('SECRETARIAT', 42, sgY - 12, { width: PAGE_W - 84, align: 'center', lineBreak: false });

  drawTeamCard(doc, sgStartX, sgY, sgW, sgH, 'Tanay Giriya', 'Secretary General', C.gold, '#FEF3C7');
  drawTeamCard(doc, sgStartX + sgW + sgGap, sgY, sgW, sgH, 'Nimisha Mehra', 'Secretary General', C.gold, '#FEF3C7');

  // Tier 2 — Technical Heads (4 centered cards)
  const techMembers = ['Aviral Sultaniya', 'Manan Sulya', 'Akhand Sahu', 'Ananya Sharma'];
  const tGap = 16;
  const tW = (PAGE_W - 84 - tGap * 3) / 4;
  const tH = 106;
  const tY = 266;

  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(C.blue)
    .text('TECHNICAL OPERATIONS', 42, tY - 14, { width: PAGE_W - 84, align: 'center', lineBreak: false });

  techMembers.forEach((name, idx) => {
    drawTeamCard(doc, 42 + idx * (tW + tGap), tY, tW, tH, name, 'Technical Head', C.blue, '#DBEAFE');
  });

  // Tier 3 — Hospitality Heads (5 evenly distributed cards)
  const hospMembers = ['Samrat Suman', 'Aditya Mandloi', 'Anvi Paliwal', 'Mehar Kaur Batra', 'Anvi Rawat'];
  const hGap = 12;
  const hW = (PAGE_W - 84 - hGap * 4) / 5;
  const hH = 106;
  const hY = 412;

  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(C.violet)
    .text('HOSPITALITY & PARTICIPANT EXPERIENCE', 42, hY - 14, {
      width: PAGE_W - 84,
      align: 'center',
      lineBreak: false,
    });

  hospMembers.forEach((name, idx) => {
    drawTeamCard(doc, 42 + idx * (hW + hGap), hY, hW, hH, name, 'Hospitality Head', C.violet, '#EDE9FE');
  });

  drawPageChrome(doc, 9, false);
}

/* ============================================================================
 * PAGE 10 — CONTACT US, VENUE & BACK COVER (ZERO WEBSITE NAMES / URLS)
 * ========================================================================== */
function renderPage10ContactBack(doc: PDFKit.PDFDocument) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.bgDark);

  // Ambient chamber background
  doc.save();
  doc.opacity(0.24);
  drawSafeImage(doc, 'central_chronosphere_chamber_1795605247717.jpg', 0, 0, PAGE_W, PAGE_H, 'cover');
  doc.restore();
  doc.save();
  doc.fillColor('#040814').fillOpacity(0.7).rect(0, 0, PAGE_W, PAGE_H).fill();
  doc.restore();

  drawCircuitWatermark(doc, true);
  drawSectionHeader(
    doc,
    '09 / CONTACT & VENUE',
    'Contact Us',
    'Macro Vision Academy, Burhanpur -- Chronosphere Organizing Secretariat',
    true
  );

  const cardY = 128;
  const cardH = 248;
  const gap = 22;
  const cardW = (PAGE_W - 84 - gap) / 2;

  // Left Card — Host Venue
  doc.save();
  doc.roundedRect(42, cardY, cardW, cardH, 12).fill(C.bgDarkPanel).strokeColor(C.goldLight).lineWidth(1).stroke();
  doc.rect(42, cardY, cardW, 5).fill(C.goldLight);
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(C.goldLight)
    .text('HOST INSTITUTION & VENUE', 64, cardY + 22, { lineBreak: false });
  doc
    .font('Helvetica-Bold')
    .fontSize(17)
    .fillColor(C.white)
    .text('Macro Vision Academy', 64, cardY + 42, { lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(10.5)
    .fillColor(C.inkSoft)
    .text('Burhanpur, Madhya Pradesh, India', 64, cardY + 66, { lineBreak: false });

  doc.moveTo(64, cardY + 92).lineTo(42 + cardW - 22, cardY + 92).lineWidth(0.7).strokeColor(C.borderDark).stroke();

  const venueDetails = [
    ['COMPETITION ARENA', 'Chronosphere 18,000 sq. ft. Tech Lab Complex (12 Specialized Labs, 400 Apple iMacs)'],
    ['SESSION FORMAT', 'Individual 3-Hour Competition Window (180 Minutes)  |  Scheduled On-Campus Sessions'],
    ['MILESTONE', 'Celebrating 25 Years of Academic Distinction & Holistic Excellence'],
  ];

  let vy = cardY + 106;
  for (const [lbl, val] of venueDetails) {
    doc
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .fillColor(C.cyan)
      .text(lbl, 64, vy, { lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor(C.inkLight)
      .text(val, 64, vy + 12, { width: cardW - 44, lineGap: 2.5 });
    vy = doc.y + 12;
  }
  doc.restore();

  // Right Card — Event Desk Coordination (Zero website names or URLs)
  const rx = 42 + cardW + gap;
  doc.save();
  doc.roundedRect(rx, cardY, cardW, cardH, 12).fill(C.bgDarkPanel).strokeColor(C.cyan).lineWidth(1).stroke();
  doc.rect(rx, cardY, cardW, 5).fill(C.cyan);
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(C.cyan)
    .text('EVENT COORDINATION DESK', rx + 22, cardY + 22, { lineBreak: false });
  doc
    .font('Helvetica-Bold')
    .fontSize(15.5)
    .fillColor(C.white)
    .text('Reach the Chronosphere Team', rx + 22, cardY + 42, { lineBreak: false });

  const desks = [
    { title: 'Secretary Generals', detail: 'Tanay Giriya  |  Nimisha Mehra' },
    { title: 'Technical Operations Desk', detail: 'Aviral Sultaniya, Manan Sulya, Akhand Sahu, Ananya Sharma' },
    { title: 'Hospitality & Batch Check-In', detail: 'Samrat Suman, Aditya Mandloi, Anvi Paliwal, Mehar Kaur Batra, Anvi Rawat' },
    { title: 'On-Campus Reporting Point', detail: 'Chronosphere Tech Lab Reception, Macro Vision Academy, Burhanpur' },
  ];

  let dy = cardY + 76;
  for (const desk of desks) {
    doc.circle(rx + 28, dy + 5, 2.8).fill(C.emerald);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.2)
      .fillColor(C.white)
      .text(desk.title, rx + 38, dy, { width: cardW - 58, lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(8.7)
      .fillColor(C.inkSoft)
      .text(desk.detail, rx + 38, dy + 13, { width: cardW - 58, lineGap: 2 });
    dy = doc.y + 10;
  }
  doc.restore();

  // Bottom Signature Closing Lockup
  const sigY = 406;
  doc.save();
  doc.roundedRect(42, sigY, PAGE_W - 84, 130, 14).fill('#091326').strokeColor('#1F355E').lineWidth(1).stroke();
  drawInfinityEmblem(doc, PAGE_W / 2, sigY + 34, 1.35, C.cyan);
  doc
    .font('Helvetica-Bold')
    .fontSize(22)
    .fillColor(C.white)
    .text('CHRONOSPHERE: ZERO HOUR', 42, sigY + 58, { width: PAGE_W - 84, align: 'center', lineBreak: false });
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(C.cyanSoft)
    .text('A H E A D   O F   T I M E', 42, sigY + 86, { width: PAGE_W - 84, align: 'center', lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(8.8)
    .fillColor(C.goldLight)
    .text('25 Years of Macro Vision Academy, Burhanpur  |  Official Competition Brochure', 42, sigY + 105, {
      width: PAGE_W - 84,
      align: 'center',
      lineBreak: false,
    });
  doc.restore();

  drawPageChrome(doc, 10, true);
}

/**
 * Generates the complete 10-page Landscape A4 Chronosphere: Zero Hour Official Brochure PDF.
 * Contains strictly zero website names, domains, or URLs.
 */
export async function generateOfficialBrochurePdfBuffer(): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [PAGE_W, PAGE_H],
      margin: 0,
      bufferPages: true,
      info: {
        Title: 'CHRONOSPHERE: ZERO HOUR — Official Event Brochure',
        Author: 'Macro Vision Academy, Burhanpur — Chronosphere Organizing Committee',
        Subject: '10-Page Official Competition Brochure',
        Keywords: 'Chronosphere, Zero Hour, Macro Vision Academy, STEM, Python, Competition',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    renderPage1Cover(doc);
    renderPage2AboutMva(doc);
    renderPage3AboutChronosphere(doc);
    renderPage4ArenaGallery(doc);
    renderPage5MissionSectors(doc);
    renderPage6ChallengeDomains(doc);
    renderPage7Schedule(doc);
    renderPage8RulesEvaluation(doc);
    renderPage9Team(doc);
    renderPage10ContactBack(doc);

    doc.end();
  });
}
