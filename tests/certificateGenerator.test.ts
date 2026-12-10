import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildCertificateData,
  buildCertificateFilename,
  buildPdfFromJpegBytes,
  CERT_CANVAS_HEIGHT,
  CERT_CANVAS_WIDTH,
  CERTIFICATE_BACKDROP_URL,
  CERTIFICATE_SIGNATORIES,
  CHRONOSPHERE_CERT_LOGO_URL,
  formatClassLabel,
  formatDisplayName,
  generateCertificateId,
  MVA_CERT_LOGO_URL,
  sanitizeParticipantName,
} from '../src/utils/certificateGenerator.ts';

describe('ZERO HOURS Certificate of Participation generator', () => {
  it('ships luxury backdrop and both real Chronosphere and 25 Years of MVA logos in public/', () => {
    expect(existsSync(join(process.cwd(), 'public', CERTIFICATE_BACKDROP_URL))).toBe(true);
    expect(existsSync(join(process.cwd(), 'public', CHRONOSPHERE_CERT_LOGO_URL))).toBe(true);
    expect(existsSync(join(process.cwd(), 'public', MVA_CERT_LOGO_URL))).toBe(true);
  });

  it('includes exactly the 3 required executive signatories', () => {
    expect(CERTIFICATE_SIGNATORIES.map((s) => s.role)).toEqual([
      'EXECUTIVE HEAD',
      'TECHNICAL HEAD',
      'HOSPITALITY HEAD',
    ]);
  });

  it('sanitizes roster asterisks and formats grand display names cleanly', () => {
    expect(sanitizeParticipantName('  HIMASHRA   MAHESHWARI**  ')).toBe('HIMASHRA MAHESHWARI');
    expect(sanitizeParticipantName('SHAIKH MOHAMMAD FURQAN AIJAZUDDIN')).toBe(
      'SHAIKH MOHAMMAD FURQAN AIJAZUDDIN'
    );
    expect(sanitizeParticipantName('   ')).toBe('PARTICIPANT');
    expect(formatDisplayName('YATHARTH KAMALAKAR CHOUDHARY*')).toBe(
      'Yatharth Kamalakar Choudhary'
    );
  });

  it('formats Classes 9, 10, 11 into poster-consistent Roman numerals', () => {
    expect(formatClassLabel('9', 'a')).toBe('CLASS IX · SECTION A');
    expect(formatClassLabel('10', 'B')).toBe('CLASS X · SECTION B');
    expect(formatClassLabel('11', 'C')).toBe('CLASS XI · SECTION C');
    expect(formatClassLabel('X', '')).toBe('CLASS X');
    expect(formatClassLabel('', '')).toBe('MACRO VISION ACADEMY');
  });

  it('produces deterministic verification IDs separated by Official vs Mock mode', () => {
    const idReal1 = generateCertificateId('MVA-CS-1001', 'Aarav Sharma', 'REAL', 2026);
    const idReal2 = generateCertificateId('mva-cs-1001', 'AARAV SHARMA', 'REAL', 2026);
    const idMock = generateCertificateId('MVA-CS-1001', 'Aarav Sharma', 'MOCK', 2026);
    const idOther = generateCertificateId('MVA-CS-1002', 'Aarav Sharma', 'REAL', 2026);

    expect(idReal1).toMatch(/^ZH-2026-[0-9A-F]{6}$/);
    expect(idReal1).toBe(idReal2);
    expect(idMock).toMatch(/^ZHM-2026-[0-9A-F]{6}$/);
    expect(idMock).not.toBe(idReal1);
    expect(idOther).not.toBe(idReal1);
  });

  it('builds complete certificate data without any forbidden rulebook wording', () => {
    const realData = buildCertificateData({
      fullName: 'YATHARTH KAMALAKAR CHOUDHARY*',
      competitionId: 'MVA-2026-042',
      className: '11',
      section: 'A',
      mode: 'REAL',
      resolvedCount: 87,
      totalChallenges: 100,
      issuedAt: '2026-12-09T10:00:00.000Z',
    });

    expect(realData.participantName).toBe('YATHARTH KAMALAKAR CHOUDHARY');
    expect(realData.classLabel).toBe('CLASS XI · SECTION A');
    expect(realData.resolvedLabel).toBe('87 / 100');
    expect(realData.fileTag).toBe('FILE ZH-CERT');

    const mockData = buildCertificateData({
      fullName: 'Ananya Verma',
      competitionId: 'MOCK-105',
      className: '9',
      section: 'B',
      mode: 'MOCK',
      resolvedCount: 25, // clamped to 20
      totalChallenges: 20,
      issuedAt: '2026-12-09T10:00:00.000Z',
    });

    expect(mockData.resolvedLabel).toBe('20 / 20');
    expect(mockData.fileTag).toBe('FILE ZH-MOCK');

    const combinedText = JSON.stringify([realData, mockData]).toLowerCase();
    const forbiddenPatterns = [
      'phase 2',
      'level 2',
      'qualif',
      'batch',
      'girls',
      'boys',
      'reward',
      'prize',
    ];
    for (const term of forbiddenPatterns) {
      expect(combinedText).not.toContain(term);
    }
  });

  it('builds clean cross-platform PNG and PDF download filenames', () => {
    expect(buildCertificateFilename('HIMASHRA MAHESHWARI*', 'png')).toBe(
      'ZERO_HOURS_Certificate_HIMASHRA_MAHESHWARI.png'
    );
    expect(buildCertificateFilename('Aarav / Sharma (10-A)', 'pdf')).toBe(
      'ZERO_HOURS_Certificate_Aarav_Sharma_10_A.pdf'
    );
  });

  it('builds a valid A4 Landscape PDF 1.4 container with exact xref byte offsets', () => {
    const sampleJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
    const pdfBytes = buildPdfFromJpegBytes(sampleJpeg, CERT_CANVAS_WIDTH, CERT_CANVAS_HEIGHT);
    const pdfAscii = new TextDecoder('latin1').decode(pdfBytes);

    expect(pdfAscii.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdfAscii).toContain('/MediaBox [0 0 841.89 595.28]');
    expect(pdfAscii).toContain(`/Width ${CERT_CANVAS_WIDTH} /Height ${CERT_CANVAS_HEIGHT}`);
    expect(pdfAscii).toContain('/Filter /DCTDecode');
    expect(pdfAscii).toContain(`/Length ${sampleJpeg.length}`);
    expect(pdfAscii.endsWith('%%EOF\n')).toBe(true);

    // Verify every xref offset points directly to its corresponding "<n> 0 obj"
    const xrefMatch = pdfAscii.match(/xref\n0 6\n([\s\S]*?)trailer/);
    expect(xrefMatch).not.toBeNull();
    const lines = xrefMatch![1].trim().split('\n');
    expect(lines).toHaveLength(6);
    for (let objNum = 1; objNum <= 5; objNum++) {
      const offset = Number(lines[objNum].slice(0, 10));
      const sliceAtOffset = pdfAscii.slice(offset, offset + 10);
      expect(sliceAtOffset.startsWith(`${objNum} 0 obj`)).toBe(true);
    }
  });
});
