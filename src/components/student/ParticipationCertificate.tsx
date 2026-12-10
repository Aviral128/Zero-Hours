import { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Check, Download, FileText, Maximize2, X } from 'lucide-react';
import {
  buildCertificateData,
  CERT_CANVAS_HEIGHT,
  CERT_CANVAS_WIDTH,
  downloadCertificatePdf,
  downloadCertificatePng,
  loadCertificateBrandAssets,
  renderCertificateToCanvas,
  type CertificateBrandAssets,
  type CertificateData,
  type CertificateParticipantInput,
} from '../../utils/certificateGenerator.ts';

interface ParticipationCertificateProps {
  participant: CertificateParticipantInput;
  compact?: boolean;
}

function CertificateCanvasPreview({
  data,
  className = '',
}: {
  data: CertificateData;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let active = true;
    const draw = (assets?: CertificateBrandAssets | null) => {
      if (!active || !canvasRef.current) return;
      renderCertificateToCanvas(data, canvasRef.current, assets ?? null);
      setRendered(true);
    };

    // Draw immediately, then redraw crisply once both official logos and fonts finish loading
    draw(null);

    void (async () => {
      const [assets] = await Promise.all([
        loadCertificateBrandAssets(),
        typeof document !== 'undefined' && 'fonts' in document
          ? Promise.race([
              document.fonts.ready,
              new Promise<void>((resolve) => window.setTimeout(resolve, 1800)),
            ]).catch(() => undefined)
          : Promise.resolve(),
      ]);
      draw(assets);
    })();

    return () => {
      active = false;
    };
  }, [data]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#2563EB]/45 bg-[#040B1A] shadow-[0_20px_60px_rgba(4,11,26,0.75)] ${className}`}
      style={{ aspectRatio: `${CERT_CANVAS_WIDTH} / ${CERT_CANVAS_HEIGHT}` }}
    >
      <canvas
        ref={canvasRef}
        width={CERT_CANVAS_WIDTH}
        height={CERT_CANVAS_HEIGHT}
        aria-label={`Certificate of Participation for ${data.participantName} — CHRONOSPHERE: ZERO HOURS`}
        className={`block w-full h-full object-contain transition-opacity duration-300 ${
          rendered ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {!rendered && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#040B1A] text-sm text-[#93C5FD]">
          Preparing certificate preview...
        </div>
      )}
    </div>
  );
}

export function ParticipationCertificate({
  participant,
  compact = false,
}: ParticipationCertificateProps) {
  const data = useMemo(
    () => buildCertificateData(participant),
    [
      participant.fullName,
      participant.competitionId,
      participant.className,
      participant.section,
      participant.mode,
      participant.resolvedCount,
      participant.totalChallenges,
      participant.issuedAt,
    ]
  );

  const [busyFormat, setBusyFormat] = useState<'PNG' | 'PDF' | null>(null);
  const [savedFormat, setSavedFormat] = useState<'PNG' | 'PDF' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!fullscreenOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreenOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenOpen]);

  const handleDownload = async (format: 'PNG' | 'PDF') => {
    if (busyFormat) return;
    setBusyFormat(format);
    setErrorMsg(null);
    try {
      if (format === 'PNG') {
        await downloadCertificatePng(data);
      } else {
        await downloadCertificatePdf(data);
      }
      setSavedFormat(format);
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => {
        savedTimerRef.current = null;
        setSavedFormat((prev) => (prev === format ? null : prev));
      }, 3200);
    } catch {
      setErrorMsg(`Could not export ${format}. Please try again.`);
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <section
      aria-label="Certificate of Participation"
      className={`text-left rounded-2xl border border-[#2563EB]/40 bg-[#050D22]/90 ${
        compact ? 'p-4 sm:p-5 space-y-4' : 'p-5 sm:p-7 space-y-5'
      }`}
    >
      {/* Header Row — clean unboxed metadata with typographic separators */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#93C5FD]">
            <Award className="w-4 h-4 text-[#3B82F6] shrink-0" />
            <span>Certificate of Participation</span>
            <span aria-hidden="true" className="text-[#3B5998]">·</span>
            <span className="font-mono tabular-nums text-[#CBD5E1]">{data.certificateId}</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
            Your Official ZERO HOURS Certificate
          </h2>
          <p className="text-sm text-[#B8C7DF]">
            Issued to <strong className="text-white">{data.participantName}</strong>{' '}
            <span aria-hidden="true" className="text-[#4B648E]">·</span>{' '}
            <span>{data.classLabel}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFullscreenOpen(true)}
          className="self-start sm:self-auto min-h-[44px] px-4 py-2 rounded-xl border border-[#2563EB]/50 bg-[#0B1C47]/80 hover:bg-[#142D6B] text-[#E2EEFF] text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Maximize2 className="w-4 h-4 text-[#60A5FA]" />
          <span>Full Preview</span>
        </button>
      </div>

      {/* Pixel-Identical High-Res Certificate Preview */}
      <button
        type="button"
        onClick={() => setFullscreenOpen(true)}
        className="group block w-full text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] cursor-pointer"
        aria-label="Open fullscreen certificate preview"
      >
        <div className="transition-transform duration-200 group-hover:scale-[1.005]">
          <CertificateCanvasPreview data={data} />
        </div>
      </button>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FF2A5F]/60 bg-[#FF2A5F]/12 px-4 py-2.5 text-sm text-[#FFD5E0]"
        >
          {errorMsg}
        </div>
      )}

      {/* Primary Download Actions */}
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3 pt-1">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => void handleDownload('PNG')}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1D5BFF] hover:bg-[#2563EB] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(29,91,255,0.38)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savedFormat === 'PNG' ? (
              <>
                <Check className="w-4 h-4 text-[#86EFAC]" />
                <span>Saved PNG</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>{busyFormat === 'PNG' ? 'Preparing PNG...' : 'Download PNG (HD)'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => void handleDownload('PDF')}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#3B82F6]/60 bg-[#0A1A42] hover:bg-[#122B68] active:scale-[0.99] disabled:opacity-60 text-[#EFF6FF] text-sm font-bold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savedFormat === 'PDF' ? (
              <>
                <Check className="w-4 h-4 text-[#86EFAC]" />
                <span>Saved PDF</span>
              </>
            ) : (
              <>
                <FileText className="w-4 h-4 text-[#60A5FA]" />
                <span>{busyFormat === 'PDF' ? 'Preparing PDF...' : 'Download PDF (A4 Print)'}</span>
              </>
            )}
          </button>
        </div>

        <div className="text-xs text-[#94A8C9] font-mono tabular-nums">
          High-resolution 2400 × 1697 · A4 Landscape
        </div>
      </div>

      {/* Fullscreen Lightbox Preview Modal */}
      {fullscreenOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Certificate Fullscreen Preview"
          onClick={() => setFullscreenOpen(false)}
          className="fixed inset-0 z-[100] bg-[#020612]/94 backdrop-blur-xl flex flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl space-y-4 my-auto"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold text-white">
                {data.participantName}{' '}
                <span className="text-[#60A5FA] font-mono ml-2">{data.certificateId}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busyFormat !== null}
                  onClick={() => void handleDownload('PNG')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1D5BFF] hover:bg-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>{busyFormat === 'PNG' ? 'Saving...' : 'Download PNG'}</span>
                </button>
                <button
                  type="button"
                  disabled={busyFormat !== null}
                  onClick={() => void handleDownload('PDF')}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#3B82F6]/65 bg-[#0A1A42] hover:bg-[#122B68] text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <FileText className="w-4 h-4 text-[#60A5FA]" />
                  <span>{busyFormat === 'PDF' ? 'Saving...' : 'Download PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenOpen(false)}
                  aria-label="Close certificate preview"
                  className="min-h-[42px] min-w-[42px] p-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/12 text-white inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <CertificateCanvasPreview data={data} />
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Reusable modal wrapper allowing Administrators to preview and download
 * any participant's Certificate of Participation on demand.
 */
export function ParticipantCertificateModal({
  participant,
  onClose,
}: {
  participant: CertificateParticipantInput | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!participant) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [participant, onClose]);

  if (!participant) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Participant Certificate"
      onClick={onClose}
      className="fixed inset-0 z-[95] bg-[#020612]/90 backdrop-blur-lg flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl my-auto space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-[#E2EEFF]">
            Participant Certificate Preview
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close certificate modal"
            className="min-h-[40px] min-w-[40px] p-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/12 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <ParticipationCertificate participant={participant} compact />
      </div>
    </div>
  );
}
