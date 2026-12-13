import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Crosshair,
  Download,
  Eraser,
  FileText,
  Film,
  Flame,
  Layers,
  Lock,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
  Unlock,
  UserX,
  Wifi,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { PROCTOR_MAX_WARNINGS, TOTAL_CHALLENGES } from '../../shared/types.ts';
import { formatDurationMs } from '../student/TitleAndAuthScreens.tsx';

export interface GodBatchRef {
  id: number;
  batchCode: string;
  name: string;
  status: string;
}

export interface GodStudentRef {
  id: number;
  competitionId: string;
  fullName: string;
  className: string;
  section: string;
  batchId: number | null;
  batchCode?: string | null;
}

export interface GodProctorAlertRef {
  studentId: number;
  competitionId: string;
  fullName: string;
  className: string;
  section: string;
  batchCode?: string | null;
  proctorWarningsCount: number;
  proctorLocked: boolean;
  proctorLockedAt: string | null;
  proctorLastViolation: string | null;
}

interface TelemetryPayload {
  server: {
    uptimeSec: number;
    dbLatencyMs: number;
    heapUsedMb: number;
    heapTotalMb: number;
    rssMb: number;
    nodeVersion: string;
    pid: number;
    serverNow: string;
  };
  sockets: {
    studentsConnected: number;
    uniqueStudentsConnected?: number;
    adminsConnected: number;
    total: number;
  };
  facility: {
    activeSessions: number;
    runningBatches: number;
    totalAttemptsSampled: number;
    facilityAccuracyPct: number;
  };
  sectorHeat: Array<{
    chapter: number;
    sectorId: string;
    name: string;
    operators: number;
    avgSolved: number;
  }>;
  velocityBuckets: Array<{
    label: string;
    pass: number;
    fail: number;
    total: number;
  }>;
  hardestStations: Array<{
    challengeId: string;
    title: string;
    chapter: number;
    category: string;
    pass: number;
    fail: number;
    total: number;
    failRatePct: number;
  }>;
  recentWiretap: WiretapItem[];
}

interface WiretapItem {
  id: string;
  ts: string;
  event: string;
  payload: Record<string, unknown> | unknown;
}

interface CliLine {
  id: string;
  tone: 'cmd' | 'info' | 'ok' | 'warn' | 'err' | 'accent';
  text: string;
}

interface OperatorDossier {
  student: {
    id: number;
    competitionId: string;
    fullName: string;
    className: string;
    section: string;
    batchId: number | null;
    batchCode: string | null;
    batchName: string | null;
    questionSet?: number;
    isActive: boolean;
    accessCode: string | null;
  };
  session: {
    status: string;
    connected: boolean;
    lastHeartbeatAt: string;
    createdAt: string;
  } | null;
  progress: {
    currentChapter: number;
    currentObstacle: number;
    currentSector: string;
    posX: number;
    posY: number;
    completedChallenges: number;
    correctChallenges: number;
    incorrectChallenges: number;
    incorrectSubmissions: number;
    liveElapsedMs?: number;
    isTimerRunning?: boolean;
    startedPlayingAt: string | null;
    completedGameAt: string | null;
    proctorWarningsCount?: number;
    proctorLocked?: boolean;
    proctorLockedAt?: string | null;
    proctorLastViolation?: string | null;
  } | null;
  stationMatrix: Array<{
    id: string;
    chapter: number;
    obstacle: number;
    title: string;
    category: string;
    status: 'CORRECT' | 'INCORRECT' | 'PENDING';
    attemptsCount: number;
  }>;
  recentAttempts: Array<{
    id: number;
    challengeId: string;
    title: string;
    isCorrect: boolean;
    createdAt: string;
  }>;
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function summarizeWiretap(item: WiretapItem): { tag: string; color: string; summary: string } {
  const p = (item.payload && typeof item.payload === 'object' ? item.payload : {}) as Record<string, unknown>;
  switch (item.event) {
    case 'student:connected':
      return {
        tag: 'UPLINK',
        color: 'text-[#00F0FF]',
        summary: `${String(p.competitionId || p.studentId || 'Operator')} connected to facility`,
      };
    case 'student:progress':
      return {
        tag: 'SOLVE',
        color: 'text-[#00FF9D]',
        summary: `${String(p.competitionId || `#${p.studentId ?? ''}`)} · ${String(p.challengeId || '')} (${String(p.completedChallenges ?? '?')}/${TOTAL_CHALLENGES})`,
      };
    case 'student:completed':
      return {
        tag: 'FINISH',
        color: 'text-[#C4B5FD]',
        summary: `${String(p.competitionId || `#${p.studentId ?? ''}`)} completed all 100 stations!`,
      };
    case 'student:recovered':
      return {
        tag: 'RECOVER',
        color: 'text-[#FFB800]',
        summary: `Session unlocked for ${String(p.competitionId || p.studentId || '')}`,
      };
    case 'student:dual_login_blocked':
      return {
        tag: 'LOCKED',
        color: 'text-[#FF5C85]',
        summary: `Dual login blocked for ${String(p.competitionId || p.studentId || '')}`,
      };
    case 'student:proctor_alert':
      return {
        tag: p.locked ? 'LOCKED' : 'PROCTOR',
        color: p.locked ? 'text-[#FF5C85]' : 'text-[#FFB800]',
        summary: `${String(p.competitionId || p.fullName || 'Operator')} · ${
          p.locked ? 'WORKSTATION LOCKED' : `Warning ${String(p.warningsCount ?? 1)}/${PROCTOR_MAX_WARNINGS}`
        } (${String(p.summary || p.reasonLabel || p.reason || 'Focus violation')})`,
      };
    case 'student:proctor_unlocked':
      return {
        tag: 'UNLOCK',
        color: 'text-[#00FF9D]',
        summary: `Admin unlocked workstation for ${String(p.competitionId || p.studentId || '')}`,
      };
    case 'admin:broadcast':
      return {
        tag: 'BCAST',
        color: String(p.severity) === 'ECHO_GLITCH' ? 'text-[#FF5C85]' : 'text-[#00F0FF]',
        summary: `[${String(p.severity || 'INFO')}] "${String(p.message || '').slice(0, 72)}" (${String(p.deliveredSockets ?? 0)} live)`,
      };
    case 'god:action':
      return {
        tag: 'ROOT',
        color: 'text-[#FF5C85]',
        summary: `${String(p.action || 'OVERRIDE')} -> ${String(p.competitionId || '')} ${p.challengeId ? `(${String(p.challengeId)})` : p.chapter ? `(CH0${String(p.chapter)})` : ''}`,
      };
    case 'batch:changed':
      return {
        tag: 'BATCH',
        color: 'text-[#FFD166]',
        summary: `Batch #${String(p.batchId ?? '')} -> ${String(p.status || '')}`,
      };
    default:
      return {
        tag: item.event.toUpperCase().slice(0, 8),
        color: 'text-[#9FB0C8]',
        summary: JSON.stringify(p).slice(0, 90),
      };
  }
}

/* ============================================================================
 * OPERATOR X-RAY & GOD INTERVENTION MODAL
 * ========================================================================== */
export function OperatorXRayModal({
  studentId,
  adminFetch,
  specialOps = false,
  onClose,
  onMutated,
  notify,
}: {
  studentId: number;
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  specialOps?: boolean;
  onClose: () => void;
  onMutated: () => void;
  notify: (kind: 'INFO' | 'SUCCESS' | 'ERROR', text: string) => void;
}) {
  const [dossier, setDossier] = useState<OperatorDossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [whisperText, setWhisperText] = useState('');
  const [whisperSeverity, setWhisperSeverity] = useState<'INFO' | 'ALERT' | 'OVERRIDE' | 'ECHO_GLITCH'>('INFO');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lastClickedIdx, setLastClickedIdx] = useState<number | null>(null);
  const [rangeSpec, setRangeSpec] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [fetchedAtMs, setFetchedAtMs] = useState(() => Date.now());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadDossier = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch(`/api/admin/students/${studentId}/dossier`);
      if (res.ok) {
        const data = (await res.json()) as OperatorDossier;
        setDossier(data);
        setFetchedAtMs(Date.now());
      } else {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not load operator X-Ray dossier.');
      }
    } catch {
      notify('ERROR', 'Network error while inspecting operator.');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify, studentId]);

  useEffect(() => {
    void loadDossier();
  }, [loadDossier]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const runGodAction = async (action: string, extra?: Record<string, unknown>) => {
    setBusyAction(action);
    try {
      const res = await adminFetch(`/api/admin/students/${studentId}/god-action`, {
        method: 'POST',
        body: JSON.stringify({ action, ...(extra || {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('ERROR', data.error || 'Root intervention failed.');
        return;
      }
      notify('SUCCESS', data.message || 'Root intervention executed.');
      setConfirmReset(false);
      setConfirmFinish(false);
      await loadDossier();
      onMutated();
    } catch {
      notify('ERROR', 'Network error while executing root intervention.');
    } finally {
      setBusyAction(null);
    }
  };

  const runBlessAction = async (mode: 'BOOST' | 'CHAPTER' | 'NEXT_5' | 'VICTORY') => {
    setBusyAction(`BLESS_${mode}`);
    try {
      const res = await adminFetch(`/api/admin/students/${studentId}/bless`, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('ERROR', data.error || 'Operation failed.');
        return;
      }
      notify('SUCCESS', data.message || 'Bless applied.');
      await loadDossier();
      onMutated();
    } catch {
      notify('ERROR', 'Network error while applying operator boost.');
    } finally {
      setBusyAction(null);
    }
  };

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const singleSelectedStation = useMemo(() => {
    if (!dossier || selectedIds.length !== 1) return null;
    return dossier.stationMatrix.find((c) => c.id === selectedIds[0]) || null;
  }, [dossier, selectedIds]);

  const handleCellClick = (idx: number, id: string, shiftKey: boolean) => {
    if (!dossier) return;
    if (shiftKey && lastClickedIdx !== null) {
      const start = Math.min(lastClickedIdx, idx);
      const end = Math.max(lastClickedIdx, idx);
      const rangeIds = dossier.stationMatrix.slice(start, end + 1).map((c) => c.id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
    } else {
      setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    }
    setLastClickedIdx(idx);
  };

  const toggleSectorSelection = (chapter: number) => {
    if (!dossier) return;
    const chapIds = dossier.stationMatrix.filter((c) => c.chapter === chapter).map((c) => c.id);
    const allSelected = chapIds.every((id) => selectedSet.has(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !chapIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...chapIds])));
    }
  };

  const selectByFilter = (mode: 'ALL' | 'PENDING' | 'CORRECT' | 'INCORRECT' | 'INVERT' | 'CLEAR') => {
    if (!dossier) return;
    if (mode === 'CLEAR') {
      setSelectedIds([]);
      return;
    }
    if (mode === 'ALL') {
      setSelectedIds(dossier.stationMatrix.map((c) => c.id));
      return;
    }
    if (mode === 'INVERT') {
      setSelectedIds(dossier.stationMatrix.filter((c) => !selectedSet.has(c.id)).map((c) => c.id));
      return;
    }
    setSelectedIds(dossier.stationMatrix.filter((c) => c.status === mode).map((c) => c.id));
  };

  const applyRangeSpec = () => {
    if (!dossier || !rangeSpec.trim()) return;
    const next = new Set(selectedIds);
    const parts = rangeSpec.toUpperCase().split(/[,\s]+/).filter(Boolean);
    for (const part of parts) {
      const r = part.match(/^Q?(\d{1,3})-Q?(\d{1,3})$/);
      if (r) {
        const a = Math.max(1, Math.min(TOTAL_CHALLENGES, Number(r[1])));
        const b = Math.max(1, Math.min(TOTAL_CHALLENGES, Number(r[2])));
        for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
          next.add(`Q${String(i).padStart(2, '0')}`);
        }
        continue;
      }
      const s = part.match(/^Q?(\d{1,3})$/);
      if (s) {
        const n = Number(s[1]);
        if (n >= 1 && n <= TOTAL_CHALLENGES) next.add(`Q${String(n).padStart(2, '0')}`);
      }
    }
    setSelectedIds(dossier.stationMatrix.filter((c) => next.has(c.id)).map((c) => c.id));
    setRangeSpec('');
  };

  const runBulkStations = async (status: 'CORRECT' | 'INCORRECT' | 'PENDING') => {
    if (!selectedIds.length) return;
    await runGodAction('BULK_SET_STATIONS', { challengeIds: selectedIds, status });
  };

  const handleWhisper = async (e: FormEvent) => {
    e.preventDefault();
    if (!whisperText.trim()) return;
    setBusyAction('WHISPER');
    try {
      const res = await adminFetch('/api/admin/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          studentId,
          severity: whisperSeverity,
          message: whisperText.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('ERROR', data.error || 'Whisper failed.');
        return;
      }
      setWhisperText('');
      notify('SUCCESS', `Direct transmission sent (${data.deliveredSockets ?? 0} live socket).`);
    } catch {
      notify('ERROR', 'Network error while sending direct transmission.');
    } finally {
      setBusyAction(null);
    }
  };

  const copyAccessCode = async () => {
    if (!dossier?.student.accessCode) return;
    try {
      await navigator.clipboard.writeText(`${dossier.student.competitionId} / ${dossier.student.accessCode}`);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      notify('INFO', `${dossier.student.competitionId} / ${dossier.student.accessCode}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#020408]/88 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Operator X-Ray Inspector"
    >
      <div className="relative w-full max-w-5xl max-h-[92vh] chrono-glass rounded-2xl border border-[#00F0FF]/35 modal-pop-in flex flex-col overflow-hidden shadow-[0_32px_96px_rgba(0,0,0,0.95)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#00F0FF]/85 to-transparent"
        />

        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.08] bg-[#03050A]/92 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#00F0FF]/12 border border-[#00F0FF]/40 flex items-center justify-center shrink-0">
              <Crosshair className="w-5 h-5 text-[#00F0FF]" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#00F0FF]">
                OPERATOR X-RAY // LIVE ROOT OVERRIDE
              </div>
              <h2 className="font-display text-xl font-bold text-[#FFFFFF] truncate">
                {dossier ? `${dossier.student.fullName} · ${dossier.student.competitionId}` : 'Scanning operator...'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadDossier}
              className="chrono-btn-ghost px-3 py-2 rounded-xl text-xs font-mono flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Rescan</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-[#9FB0C8] hover:text-white hover:bg-white/[0.06]"
              aria-label="Close X-Ray"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {loading && !dossier ? (
            <div className="py-16 text-center font-mono text-sm text-[#8B97AB]">
              Pulling operator telemetry from PostgreSQL...
            </div>
          ) : dossier ? (
            <>
              {/* Top Telemetry Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">Uplink</div>
                  <div
                    className={`font-mono text-sm font-bold mt-1 ${
                      dossier.session?.connected ? 'text-[#00FF9D]' : 'text-[#FFB800]'
                    }`}
                  >
                    {dossier.session?.connected ? 'ONLINE LIVE' : dossier.session?.status || 'NOT STARTED'}
                  </div>
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">Location &amp; Set</div>
                  <div className="font-mono text-sm font-bold text-[#00F0FF] mt-1 tabular-nums">
                    CH 0{dossier.progress?.currentChapter ?? 1} · SET {dossier.student.questionSet ?? 1}
                  </div>
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">Resolved</div>
                  <div className="font-mono text-sm font-bold text-[#FFFFFF] mt-1 tabular-nums">
                    {dossier.progress?.completedChallenges ?? 0}/{TOTAL_CHALLENGES}
                  </div>
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">Timing</div>
                  {(() => {
                    const baseMs = dossier.progress?.liveElapsedMs ?? 0;
                    const running = Boolean(dossier.progress?.isTimerRunning);
                    const liveMs = running ? baseMs + Math.max(0, nowMs - fetchedAtMs) : baseMs;
                    const startedStr = dossier.progress?.startedPlayingAt
                      ? new Date(dossier.progress.startedPlayingAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : null;
                    const doneStr = dossier.progress?.completedGameAt
                      ? new Date(dossier.progress.completedGameAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : null;
                    return (
                      <div className="mt-1">
                        <div
                          className={`font-mono text-sm font-bold tabular-nums flex items-center gap-1.5 ${
                            dossier.progress?.completedGameAt
                              ? 'text-[#00FF9D]'
                              : running
                                ? 'text-[#00F0FF]'
                                : 'text-amber-300'
                          }`}
                        >
                          <span>{formatDurationMs(liveMs)}</span>
                          {running && <span className="w-1.5 h-1.5 rounded-full bg-[#00FF9D] animate-pulse" />}
                        </div>
                        <div className="font-mono text-[10px] text-[#8B97AB] mt-0.5 truncate">
                          {doneStr
                            ? `${startedStr ? `${startedStr}→` : ''}${doneStr}`
                            : startedStr
                              ? `${running ? 'LIVE' : 'PAUSED'} · ${startedStr}`
                              : 'Not started'}
                        </div>
                      </div>
                    );
                  })()}
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">Accuracy</div>
                  <div className="font-mono text-sm font-bold text-[#00FF9D] mt-1 tabular-nums">
                    {dossier.progress?.correctChallenges ?? 0} OK ·{' '}
                    <span className="text-[#FF5C85]">{dossier.progress?.incorrectSubmissions ?? 0} fails</span>
                  </div>
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">Access Code</div>
                  <button
                    type="button"
                    onClick={copyAccessCode}
                    className="mt-1 font-mono text-sm font-bold text-[#00FF9D] hover:text-white inline-flex items-center gap-1.5"
                  >
                    <span>{dossier.student.accessCode || '—'}</span>
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 opacity-60" />}
                  </button>
                </div>
              </div>

              {/* Proctoring Security Status Banner (Locked / Warnings) */}
              {(dossier.progress?.proctorLocked || (dossier.progress?.proctorWarningsCount ?? 0) > 0) && (
                <div
                  className={`rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
                    dossier.progress?.proctorLocked
                      ? 'bg-[#FF2A5F]/14 border-[#FF2A5F]/75'
                      : 'bg-[#FFB800]/12 border-[#FFB800]/55'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${
                        dossier.progress?.proctorLocked
                          ? 'bg-[#FF2A5F]/20 border-[#FF2A5F]/60 text-[#FF5C85]'
                          : 'bg-[#FFB800]/18 border-[#FFB800]/50 text-[#FFD166]'
                      }`}
                    >
                      {dossier.progress?.proctorLocked ? (
                        <Lock className="w-4 h-4" />
                      ) : (
                        <AlertTriangle className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`font-mono text-xs font-bold uppercase tracking-wider ${
                          dossier.progress?.proctorLocked ? 'text-[#FF85A1]' : 'text-[#FFD166]'
                        }`}
                      >
                        {dossier.progress?.proctorLocked
                          ? `WORKSTATION LOCKED (${dossier.progress?.proctorWarningsCount ?? 3} VIOLATIONS)`
                          : `PROCTORING WARNINGS: ${dossier.progress?.proctorWarningsCount ?? 0}/${PROCTOR_MAX_WARNINGS}`}
                      </div>
                      <div className="text-xs text-[#E4ECF7] mt-0.5">
                        Last violation: {dossier.progress?.proctorLastViolation || 'Fullscreen exit / tab switch'}
                        {dossier.progress?.proctorLockedAt && (
                          <span className="font-mono text-[11px] text-[#9FB0C8] ml-2">
                            · Locked at {new Date(dossier.progress.proctorLockedAt).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => runGodAction('UNLOCK_PROCTOR')}
                    className="px-4 py-2 rounded-lg bg-[#00FF9D] text-[#020509] font-mono text-xs font-bold hover:bg-[#52FFC0] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 shadow-[0_0_20px_rgba(0,255,157,0.28)]"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>
                      {busyAction === 'UNLOCK_PROCTOR'
                        ? 'Unlocking...'
                        : dossier.progress?.proctorLocked
                          ? 'Unlock Workstation & Reset Strikes'
                          : 'Clear Proctoring Warnings'}
                    </span>
                  </button>
                </div>
              )}

              {/* Silent Extra Bless Strip (visible only when authorized) */}
              {specialOps && (
                <div className="rounded-xl p-4 border border-[#FFD166]/40 bg-[#FFD166]/[0.06] flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFD166] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>BLESS PROTOCOL</span>
                    </div>
                    <div className="text-xs text-[#C6D3E3]">
                      Instant recharge, unlock, bonus points, or chapter/run progression boost.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void runBlessAction('BOOST')}
                      className="px-3 py-1.5 rounded-lg bg-[#FFD166]/18 border border-[#FFD166]/60 text-[#FFE599] hover:bg-[#FFD166]/30 font-mono text-xs font-bold disabled:opacity-45 transition-colors"
                    >
                      {busyAction === 'BLESS_BOOST' ? 'Blessing...' : 'Bless Boost (+60m · +50)'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void runBlessAction('NEXT_5')}
                      className="px-3 py-1.5 rounded-lg bg-[#00FF9D]/14 border border-[#00FF9D]/55 text-[#8EFFD1] hover:bg-[#00FF9D]/26 font-mono text-xs font-bold disabled:opacity-45 transition-colors"
                    >
                      {busyAction === 'BLESS_NEXT_5' ? 'Blessing...' : 'Bless Next 5'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void runBlessAction('CHAPTER')}
                      className="px-3 py-1.5 rounded-lg bg-[#00F0FF]/14 border border-[#00F0FF]/55 text-[#8BF7FF] hover:bg-[#00F0FF]/26 font-mono text-xs font-bold disabled:opacity-45 transition-colors"
                    >
                      {busyAction === 'BLESS_CHAPTER' ? 'Blessing...' : 'Bless Chapter'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void runBlessAction('VICTORY')}
                      className="px-3 py-1.5 rounded-lg bg-[#C4B5FD]/18 border border-[#C4B5FD]/60 text-[#E4DCFF] hover:bg-[#C4B5FD]/30 font-mono text-xs font-bold disabled:opacity-45 transition-colors"
                    >
                      {busyAction === 'BLESS_VICTORY' ? 'Blessing...' : 'Bless Victory'}
                    </button>
                  </div>
                </div>
              )}

              {/* God-Mode Intervention Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Chapter Warp */}
                <div className="lg:col-span-6 chrono-glass-well rounded-xl p-4 space-y-2.5">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#00F0FF] flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Live Sector Teleport (Instant SSE Sync)</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[1, 2, 3, 4, 5].map((ch) => {
                      const isCurrent = (dossier.progress?.currentChapter ?? 1) === ch;
                      return (
                        <button
                          key={ch}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => runGodAction('TELEPORT_CHAPTER', { chapter: ch })}
                          className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold transition-all whitespace-nowrap disabled:opacity-50 ${
                            isCurrent
                              ? 'bg-[#00F0FF] text-[#000000]'
                              : 'bg-white/[0.04] border border-white/[0.12] text-[#D6E2F0] hover:border-[#00F0FF] hover:text-[#00F0FF]'
                          }`}
                        >
                          CH 0{ch}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Session, Account & God-Mode Tactical Macros */}
                <div className="lg:col-span-6 chrono-glass-well rounded-xl p-4 space-y-2.5">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FF5C85] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Session, Account &amp; Run Overrides</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runGodAction('FORCE_SYNC')}
                      className="px-3 py-1.5 rounded-lg bg-[#00F0FF]/12 border border-[#00F0FF]/45 text-[#8BF7FF] hover:bg-[#00F0FF]/24 text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>SSE Sync</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runGodAction('FORCE_KICK')}
                      className="px-3 py-1.5 rounded-lg bg-[#FFB800]/12 border border-[#FFB800]/55 text-[#FFD166] hover:bg-[#FFB800]/24 text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>{busyAction === 'FORCE_KICK' ? 'Kicking...' : 'Force Kick'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runGodAction('TOGGLE_ACTIVE', { isActive: !dossier.student.isActive })}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 ${
                        dossier.student.isActive
                          ? 'bg-[#FF2A5F]/12 border-[#FF2A5F]/55 text-[#FF85A1] hover:bg-[#FF2A5F]/24'
                          : 'bg-[#00FF9D]/14 border-[#00FF9D]/55 text-[#00FF9D] hover:bg-[#00FF9D]/24'
                      }`}
                    >
                      {dossier.student.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      <span>{dossier.student.isActive ? 'Freeze Account' : 'Unfreeze Account'}</span>
                    </button>

                    {!confirmReset ? (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => {
                          setConfirmReset(true);
                          setConfirmFinish(false);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FF2A5F]/12 border border-[#FF2A5F]/55 text-[#FF85A1] hover:bg-[#FF2A5F]/24 text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Wipe to Q01</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => runGodAction('RESET_PROGRESS')}
                          className="px-3 py-1.5 rounded-lg bg-[#FF2A5F] text-white text-xs font-mono font-bold whitespace-nowrap disabled:opacity-50"
                        >
                          {busyAction === 'RESET_PROGRESS' ? 'Wiping...' : 'Confirm Wipe'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] text-xs font-mono text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Sexy God-Tier Tactical Macros Strip */}
              <div className="chrono-glass-well rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 border border-[#C4B5FD]/25">
                <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#C4B5FD] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Tactical Root Macros</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => runGodAction('CLEAR_WRONG_ATTEMPTS')}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.14] hover:border-[#00FF9D] hover:text-[#00FF9D] text-xs font-mono font-bold text-[#DCE6F4] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                  >
                    <Eraser className="w-3.5 h-3.5 text-[#00FF9D]" />
                    <span>Clear Wrong Tries ({dossier.progress?.incorrectSubmissions ?? 0})</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => runGodAction('UNLOCK_CUTSCENES')}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.14] hover:border-[#00F0FF] hover:text-[#00F0FF] text-xs font-mono font-bold text-[#DCE6F4] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                  >
                    <Film className="w-3.5 h-3.5 text-[#00F0FF]" />
                    <span>Unlock CS01–CS05</span>
                  </button>

                  {!confirmFinish ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => {
                        setConfirmFinish(true);
                        setConfirmReset(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#C4B5FD]/14 border border-[#C4B5FD]/55 hover:bg-[#C4B5FD]/26 text-xs font-mono font-bold text-[#E6DCFF] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                    >
                      <Award className="w-3.5 h-3.5 text-[#C4B5FD]" />
                      <span>Instant Valid Finish</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runGodAction('INSTANT_FINISH')}
                        className="px-3 py-1.5 rounded-lg bg-[#00FF9D] text-[#020509] text-xs font-mono font-bold whitespace-nowrap disabled:opacity-50"
                      >
                        {busyAction === 'INSTANT_FINISH' ? 'Finalizing...' : 'Confirm 100/100 Finish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmFinish(false)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] text-xs font-mono text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Direct Whisper to This Student */}
              <form onSubmit={handleWhisper} className="chrono-glass-well rounded-xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Radio className="w-4 h-4 text-[#00F0FF] shrink-0" />
                  <select
                    value={whisperSeverity}
                    onChange={(e) => setWhisperSeverity(e.target.value as 'INFO' | 'ALERT' | 'OVERRIDE' | 'ECHO_GLITCH')}
                    className="px-2.5 py-2 rounded-lg bg-[#03050A] border border-white/[0.12] text-xs font-mono text-white"
                  >
                    <option value="INFO">INFO · BRIEFING</option>
                    <option value="ALERT">ALERT · PRIORITY</option>
                    <option value="OVERRIDE">OVERRIDE · SYSTEM</option>
                    <option value="ECHO_GLITCH">ECHO GLITCH</option>
                  </select>
                  <input
                    value={whisperText}
                    onChange={(e) => setWhisperText(e.target.value)}
                    maxLength={280}
                    placeholder={`Direct tactical transmission to ${dossier.student.competitionId}...`}
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-[#03050A] border border-white/[0.12] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null || !whisperText.trim()}
                    className="chrono-btn-primary px-4 py-2 rounded-lg text-xs font-mono uppercase tracking-wider inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Transmit</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#6F829C] mr-1">Quick Presets:</span>
                  {[
                    { sev: 'INFO' as const, label: 'Invigilator Coming', text: 'Stay seated — an invigilator is walking over to assist your workstation.' },
                    { sev: 'ALERT' as const, label: 'Final 5 Min', text: 'Priority Notice: Focus on completing your remaining stations — final stretch!' },
                    { sev: 'OVERRIDE' as const, label: 'Stations Synced', text: 'Competition Command updated your station records. Continue your mission.' },
                    { sev: 'ECHO_GLITCH' as const, label: 'ECHO Taunt', text: 'ECHO INTERCEPT: Your temporal signature is unstable. You cannot outrun Zero Hour.' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setWhisperSeverity(preset.sev);
                        setWhisperText(preset.text);
                      }}
                      className="px-2 py-1 rounded bg-white/[0.04] border border-white/[0.09] hover:border-[#00F0FF]/60 hover:text-[#00F0FF] font-mono text-[10px] text-[#A8B8CE] transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </form>

              {/* 100-Station Interactive Bulk Matrix */}
              <div className="chrono-glass-well rounded-xl p-4 space-y-3.5 border border-[#00F0FF]/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFFFFF]">
                      100-Station Neural Matrix · Bulk Root Selector
                    </div>
                    <div className="text-[11px] text-[#8FA4BE] mt-0.5">
                      Click to toggle cells · Hold <kbd className="chrono-kbd">Shift</kbd> + Click to select a range · Mark selected Correct, Incorrect, or Pending in 1 shot.
                    </div>
                  </div>
                  <div className="flex items-center gap-3.5 text-[11px] font-mono text-[#9FB0C8]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#00FF9D]" /> Correct ({dossier.progress?.correctChallenges ?? 0})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#FF2A5F]" /> Incorrect ({dossier.progress?.incorrectChallenges ?? 0})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-white/[0.15]" /> Pending ({TOTAL_CHALLENGES - (dossier.progress?.completedChallenges ?? 0)})
                    </span>
                  </div>
                </div>

                {/* One-Click Bulk Selector Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((ch) => {
                      const chapIds = dossier.stationMatrix.filter((c) => c.chapter === ch).map((c) => c.id);
                      const allIn = chapIds.length > 0 && chapIds.every((id) => selectedSet.has(id));
                      return (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => toggleSectorSelection(ch)}
                          className={`px-2.5 py-1 rounded-md border font-mono text-[10px] font-bold transition-all ${
                            allIn
                              ? 'bg-[#00F0FF] text-[#020509] border-[#00F0FF]'
                              : 'bg-white/[0.04] border-white/[0.1] text-[#C8D6E8] hover:border-[#00F0FF]/70 hover:text-[#00F0FF]'
                          }`}
                        >
                          S{ch} ({String((ch - 1) * 20 + 1).padStart(2, '0')}–{String(ch * 20).padStart(2, '0')})
                        </button>
                      );
                    })}
                    <span className="h-4 w-px bg-white/[0.1] mx-0.5 hidden sm:inline-block" />
                    {(
                      [
                        ['ALL', 'All 100'],
                        ['PENDING', 'Pending'],
                        ['CORRECT', 'Correct'],
                        ['INCORRECT', 'Incorrect'],
                        ['INVERT', 'Invert'],
                        ['CLEAR', 'Clear'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => selectByFilter(mode)}
                        className="px-2 py-1 rounded-md bg-white/[0.03] border border-white/[0.09] hover:border-[#00F0FF]/60 hover:text-white font-mono text-[10px] text-[#9FB0C8] transition-colors"
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Quick Range Selector */}
                  <div className="flex items-center gap-1.5">
                    <input
                      value={rangeSpec}
                      onChange={(e) => setRangeSpec(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyRangeSpec();
                        }
                      }}
                      placeholder="Range: 1-20, 45"
                      className="w-32 px-2.5 py-1 rounded-md bg-[#03050A] border border-white/[0.12] font-mono text-[11px] text-white placeholder:text-[#556377] focus:outline-none focus:border-[#00F0FF]"
                    />
                    <button
                      type="button"
                      onClick={applyRangeSpec}
                      disabled={!rangeSpec.trim()}
                      className="px-2.5 py-1 rounded-md bg-[#00F0FF]/16 border border-[#00F0FF]/50 text-[#00F0FF] hover:bg-[#00F0FF] hover:text-[#020509] font-mono text-[10px] font-bold disabled:opacity-40 transition-colors"
                    >
                      Select
                    </button>
                  </div>
                </div>

                {/* 100-Cell Matrix Grid */}
                <div className="grid grid-cols-10 sm:grid-cols-20 gap-1.5 select-none">
                  {dossier.stationMatrix.map((cell, idx) => {
                    const isSelected = selectedSet.has(cell.id);
                    const colorCls =
                      cell.status === 'CORRECT'
                        ? 'bg-[#00FF9D]/20 border-[#00FF9D]/65 text-[#00FF9D]'
                        : cell.status === 'INCORRECT'
                          ? 'bg-[#FF2A5F]/22 border-[#FF2A5F]/75 text-[#FF7A9C]'
                          : 'bg-white/[0.03] border-white/[0.1] text-[#6F7D92] hover:border-[#00F0FF]/70 hover:text-[#00F0FF]';
                    return (
                      <button
                        key={cell.id}
                        type="button"
                        onClick={(e) => handleCellClick(idx, cell.id, e.shiftKey)}
                        title={`${cell.id}: ${cell.title} (${cell.status}) — Click to toggle, Shift+Click for range`}
                        className={`relative h-7 rounded border font-mono text-[10px] font-bold transition-all ${colorCls} ${
                          isSelected
                            ? 'ring-2 ring-[#00F0FF] ring-offset-1 ring-offset-[#04070E] scale-105 z-10 brightness-125'
                            : ''
                        }`}
                      >
                        {cell.id.slice(1)}
                        {isSelected && (
                          <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#00F0FF] shadow-[0_0_6px_#00F0FF]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Bulk / Single Action Bar */}
                {selectedIds.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[#00F0FF]/25 bg-[#040A14]/90 -mx-4 -mb-4 px-4 py-3.5 rounded-b-xl flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      {singleSelectedStation ? (
                        <>
                          <div className="font-mono text-xs text-[#00F0FF] font-bold">
                            {singleSelectedStation.id} · CH0{singleSelectedStation.chapter} · {singleSelectedStation.category} ·{' '}
                            <span className="text-white">{singleSelectedStation.status}</span>
                          </div>
                          <div className="text-sm font-semibold text-white truncate">{singleSelectedStation.title}</div>
                        </>
                      ) : (
                        <>
                          <div className="font-mono text-xs text-[#00F0FF] font-bold uppercase tracking-wider">
                            {selectedIds.length} STATIONS SELECTED FOR BULK OVERRIDE
                          </div>
                          <div className="font-mono text-[11px] text-[#9FB0C8] truncate max-w-md">
                            {selectedIds.slice(0, 12).join(', ')}
                            {selectedIds.length > 12 ? ` … (+${selectedIds.length - 12} more)` : ''}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runBulkStations('CORRECT')}
                        className="px-3.5 py-2 rounded-lg bg-[#00FF9D] text-[#020509] font-mono text-xs font-bold hover:bg-[#52FFC0] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors shadow-[0_0_18px_rgba(0,255,157,0.28)]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {busyAction === 'BULK_SET_STATIONS'
                            ? 'Applying...'
                            : `Mark Correct (${selectedIds.length})`}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runBulkStations('INCORRECT')}
                        className="px-3.5 py-2 rounded-lg bg-[#FF2A5F] text-[#FFFFFF] font-mono text-xs font-bold hover:bg-[#FF517D] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors shadow-[0_0_18px_rgba(255,42,95,0.3)]"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Mark Incorrect ({selectedIds.length})</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runBulkStations('PENDING')}
                        className="px-3 py-2 rounded-lg bg-white/[0.06] border border-white/[0.16] hover:border-[#00F0FF] text-[#DCE6F4] hover:text-[#00F0FF] font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Pending</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="p-2 rounded-lg text-[#8FA4BE] hover:text-white hover:bg-white/[0.08]"
                        title="Clear selection"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Recent Attempt Stream */}
              <div className="chrono-glass-well rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-white/[0.08] font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#9FB0C8]">
                  Recent Attempt Telemetry ({dossier.recentAttempts.length})
                </div>
                {dossier.recentAttempts.length === 0 ? (
                  <div className="p-4 text-xs font-mono text-slate-500">No submissions recorded yet.</div>
                ) : (
                  <div className="divide-y divide-white/[0.05] max-h-48 overflow-y-auto">
                    {dossier.recentAttempts.map((a) => (
                      <div key={a.id} className="px-4 py-2 flex items-center justify-between gap-3 text-xs font-mono">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={a.isCorrect ? 'text-[#00FF9D] font-bold' : 'text-[#FF5C85] font-bold'}>
                            {a.isCorrect ? 'PASS' : 'FAIL'}
                          </span>
                          <span className="text-[#00F0FF]">{a.challengeId}</span>
                          <span className="text-[#D0DCEB] truncate">{a.title}</span>
                        </div>
                        <span className="text-[#6F7D92] shrink-0 tabular-nums">
                          {new Date(a.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * MAIN HACKER GOD-LEVEL COMMAND DECK TAB
 * ========================================================================== */
export function GodModeCommandDeck({
  adminFetch,
  getBearerToken,
  batches,
  students,
  proctorAlerts = [],
  onUnlockProctor,
  unlockingProctorId = null,
  isSuperAdmin,
  specialOps = false,
  onMutated,
  onInspectStudent,
  notify,
}: {
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  getBearerToken: () => Promise<string | null>;
  batches: GodBatchRef[];
  students: GodStudentRef[];
  proctorAlerts?: GodProctorAlertRef[];
  onUnlockProctor?: (studentId: number) => Promise<void> | void;
  unlockingProctorId?: number | null;
  isSuperAdmin: boolean;
  specialOps?: boolean;
  onMutated: () => void;
  onInspectStudent: (studentId: number) => void;
  notify: (kind: 'INFO' | 'SUCCESS' | 'ERROR', text: string) => void;
}) {
  const hasSpecialOps = Boolean(isSuperAdmin && specialOps);
  const [bulkProctorBusy, setBulkProctorBusy] = useState(false);

  const handleBulkClearAllProctor = async () => {
    if (bulkProctorBusy) return;
    setBulkProctorBusy(true);
    try {
      const res = await adminFetch('/api/admin/proctor-reports/bulk-clear', {
        method: 'POST',
        body: JSON.stringify({ mode: 'REAL', scope: 'ALL' }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to bulk clear strikes and unlock workstations.');
        return;
      }
      notify('SUCCESS', data.message || 'Unlocked and cleared strikes for all flagged participants.');
      onMutated();
    } catch {
      notify('ERROR', 'Network error while executing bulk proctor unlock.');
    } finally {
      setBulkProctorBusy(false);
    }
  };
  const [telemetry, setTelemetry] = useState<TelemetryPayload | null>(null);
  const [wiretap, setWiretap] = useState<WiretapItem[]>([]);
  const [wiretapPaused, setWiretapPaused] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);

  // Root CLI state
  const [cliInput, setCliInput] = useState('');
  const [cliBusy, setCliBusy] = useState(false);
  const [cliHistory, setCliHistory] = useState<string[]>([]);
  const [cliHistIdx, setCliHistIdx] = useState(-1);
  const [cliLines, setCliLines] = useState<CliLine[]>([
    {
      id: 'boot-1',
      tone: 'accent',
      text: 'CHRONOSPHERE ROOT://CLI v2.4 — PRIVILEGED ADMIN SHELL READY',
    },
    {
      id: 'boot-2',
      tone: 'info',
      text: 'Type "help" or click a quick macro below. All commands execute server-side with audit logging.',
    },
  ]);
  const cliScrollRef = useRef<HTMLDivElement | null>(null);

  // Broadcast state
  const [bcastSeverity, setBcastSeverity] = useState<'INFO' | 'ALERT' | 'OVERRIDE' | 'ECHO_GLITCH'>('INFO');
  const [bcastScope, setBcastScope] = useState<'ALL' | 'BATCH' | 'STUDENT'>('ALL');
  const [bcastBatchId, setBcastBatchId] = useState('');
  const [bcastStudentId, setBcastStudentId] = useState('');
  const [bcastMessage, setBcastMessage] = useState('');
  const [bcastBusy, setBcastBusy] = useState(false);

  // Quick X-Ray lookup
  const [xraySearch, setXraySearch] = useState('');

  // Mass-Ops Batch Tactical Control state
  const [massBatchId, setMassBatchId] = useState(() => (batches[0] ? String(batches[0].id) : ''));
  const [massBusy, setMassBusy] = useState<string | null>(null);
  const [confirmMassKick, setConfirmMassKick] = useState(false);
  const [pdfSetChoice, setPdfSetChoice] = useState<'1' | '2' | '3' | '4' | '5' | 'all'>('1');
  const [pdfBusy, setPdfBusy] = useState<'KEY' | 'BOOKLET' | 'MOCK_KEY' | 'MOCK_BOOKLET' | null>(null);

  const handleDownloadMockQuestionsPdf = async (includeAnswers: boolean) => {
    setPdfBusy(includeAnswers ? 'MOCK_KEY' : 'MOCK_BOOKLET');
    try {
      const res = await adminFetch(`/api/admin/mock/questions/pdf?answers=${includeAnswers ? 'true' : 'false'}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not generate Mock 20-question PDF.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = includeAnswers
        ? 'CHRONOSPHERE_MOCK_20Q_AND_MINIGAMES_MASTER_KEY.pdf'
        : 'CHRONOSPHERE_MOCK_20Q_AND_MINIGAMES_BOOKLET.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(
        'SUCCESS',
        includeAnswers
          ? 'Downloaded Illustrated Mock 20Q + 3 Mini-Games Master Answer Key PDF (With Images).'
          : 'Downloaded Illustrated Mock 20Q + 3 Mini-Games Booklet PDF (With Images).'
      );
    } catch {
      notify('ERROR', 'Network error while generating Mock PDF.');
    } finally {
      setPdfBusy(null);
    }
  };

  const handleDownloadQuestionsPdf = async (includeAnswers: boolean) => {
    setPdfBusy(includeAnswers ? 'KEY' : 'BOOKLET');
    try {
      const res = await adminFetch(
        `/api/admin/questions/pdf?set=${pdfSetChoice}&answers=${includeAnswers ? 'true' : 'false'}`
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not generate question bank PDF.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        pdfSetChoice === 'all'
          ? includeAnswers
            ? 'CHRONOSPHERE_ALL_5_SETS_500_QUESTIONS_MASTER_KEY.pdf'
            : 'CHRONOSPHERE_ALL_5_SETS_500_QUESTIONS_BOOKLET.pdf'
          : includeAnswers
            ? `CHRONOSPHERE_SET_${pdfSetChoice}_100_QUESTIONS_MASTER_KEY.pdf`
            : `CHRONOSPHERE_SET_${pdfSetChoice}_100_QUESTIONS_BOOKLET.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(
        'SUCCESS',
        pdfSetChoice === 'all'
          ? includeAnswers
            ? 'Downloaded All 5 Sets (500 Questions) Master Answer Key PDF.'
            : 'Downloaded All 5 Sets (500 Questions) Competition Booklet PDF.'
          : includeAnswers
            ? `Downloaded Set ${pdfSetChoice} (100 Questions) Master Answer Key PDF.`
            : `Downloaded Set ${pdfSetChoice} (100 Questions) Booklet PDF.`
      );
    } catch {
      notify('ERROR', 'Network error while generating PDF.');
    } finally {
      setPdfBusy(null);
    }
  };

  useEffect(() => {
    if (!massBatchId && batches[0]) {
      setMassBatchId(String(batches[0].id));
    }
  }, [batches, massBatchId]);

  const runBatchMassOp = async (action: 'RECOVER_ALL' | 'SYNC_ALL' | 'KICK_ALL' | 'TELEPORT_ALL', chapter?: number) => {
    if (!massBatchId) {
      notify('ERROR', 'Select a target batch first.');
      return;
    }
    setMassBusy(action);
    try {
      const res = await adminFetch(`/api/admin/batches/${massBatchId}/god-bulk`, {
        method: 'POST',
        body: JSON.stringify({ action, chapter }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Mass operation failed.');
        return;
      }
      notify('SUCCESS', data.message || 'Batch mass-op executed.');
      setConfirmMassKick(false);
      onMutated();
      void loadTelemetry();
    } catch {
      notify('ERROR', 'Network error executing batch mass operation.');
    } finally {
      setMassBusy(null);
    }
  };

  const runBatchBless = async () => {
    if (!hasSpecialOps || !massBatchId) return;
    setMassBusy('BLESS_BATCH');
    try {
      const res = await adminFetch(`/api/admin/batches/${massBatchId}/bless`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Batch bless failed.');
        return;
      }
      notify('SUCCESS', data.message || 'Batch blessed.');
      onMutated();
      void loadTelemetry();
    } catch {
      notify('ERROR', 'Network error executing batch bless.');
    } finally {
      setMassBusy(null);
    }
  };

  const loadTelemetry = useCallback(async () => {
    try {
      const res = await adminFetch('/api/admin/telemetry/live');
      if (res.ok) {
        const data = (await res.json()) as TelemetryPayload;
        setTelemetry(data);
        setWiretap((prev) => {
          if (prev.length === 0 && data.recentWiretap.length > 0) {
            return data.recentWiretap;
          }
          return prev;
        });
      }
    } catch {
      // silent retry on next poll
    }
  }, [adminFetch]);

  useEffect(() => {
    void loadTelemetry();
    const t = window.setInterval(loadTelemetry, 5000);
    return () => window.clearInterval(t);
  }, [loadTelemetry]);

  const wiretapPausedRef = useRef(wiretapPaused);
  wiretapPausedRef.current = wiretapPaused;

  // Real-time SSE wiretap stream from /api/admin/events
  useEffect(() => {
    let cancelled = false;
    let controller: AbortController | null = null;
    let retryTimer: number | null = null;

    const connectWiretap = async () => {
      if (cancelled) return;
      const bearer = await getBearerToken();
      if (!bearer || cancelled) return;
      controller = new AbortController();

      try {
        const res = await fetch('/api/admin/events', {
          method: 'GET',
          headers: {
            Accept: 'text/event-stream',
            Authorization: `Bearer ${bearer}`,
          },
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          setSseConnected(false);
          if (!cancelled) retryTimer = window.setTimeout(connectWiretap, 5000);
          return;
        }
        setSseConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done || cancelled) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            if (!frame.trim()) continue;
            let eventName = 'message';
            const dataLines: string[] = [];
            for (const line of frame.split(/\r?\n/)) {
              if (!line || line.startsWith(':')) continue;
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
            }
            if (eventName === 'wiretap:event' && dataLines.length > 0) {
              try {
                const evt = JSON.parse(dataLines.join('\n')) as WiretapItem;
                setWiretap((prev) => {
                  if (wiretapPausedRef.current) return prev;
                  if (prev.some((x) => x.id === evt.id)) return prev;
                  return [evt, ...prev].slice(0, 80);
                });
              } catch {
                // ignore
              }
            }
          }
        }
        setSseConnected(false);
        if (!cancelled) retryTimer = window.setTimeout(connectWiretap, 4000);
      } catch {
        setSseConnected(false);
        if (!cancelled) retryTimer = window.setTimeout(connectWiretap, 5000);
      }
    };

    void connectWiretap();
    return () => {
      cancelled = true;
      if (retryTimer !== null) clearTimeout(retryTimer);
      controller?.abort();
    };
  }, [getBearerToken]);

  useEffect(() => {
    if (cliScrollRef.current) {
      cliScrollRef.current.scrollTop = cliScrollRef.current.scrollHeight;
    }
  }, [cliLines]);

  const executeCli = async (commandStr: string) => {
    const trimmed = commandStr.trim();
    if (!trimmed) return;

    setCliHistory((prev) => [trimmed, ...prev.filter((c) => c !== trimmed)].slice(0, 40));
    setCliHistIdx(-1);
    setCliInput('');

    if (trimmed.toLowerCase() === 'clear') {
      setCliLines([{ id: `clr-${Date.now()}`, tone: 'accent', text: 'Buffer cleared.' }]);
      return;
    }

    const cmdLine: CliLine = {
      id: `cmd-${Date.now()}-${Math.random()}`,
      tone: 'cmd',
      text: `root@chronosphere:~# ${trimmed}`,
    };
    setCliLines((prev) => [...prev, cmdLine].slice(-140));
    setCliBusy(true);

    try {
      const res = await adminFetch('/api/admin/terminal/exec', {
        method: 'POST',
        body: JSON.stringify({ command: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCliLines((prev) =>
          [...prev, { id: `err-${Date.now()}`, tone: 'err' as const, text: data.error || 'Command failed.' }].slice(-140)
        );
        return;
      }
      const nextLines: CliLine[] = (data.lines || []).map((l: { tone: CliLine['tone']; text: string }, i: number) => ({
        id: `out-${Date.now()}-${i}`,
        tone: l.tone || 'info',
        text: l.text,
      }));
      setCliLines((prev) => [...prev, ...nextLines].slice(-140));

      const verb = trimmed.split(/\s+/)[0].toLowerCase();
      if (
        [
          'kick',
          'teleport',
          'solve',
          'incorrect',
          'pending',
          'clear-fails',
          'cutscenes',
          'finish',
          'freeze',
          'unfreeze',
          'unlock',
          'reset-progress',
          'start-batch',
          'close-batch',
          'broadcast',
          'alert',
        ].includes(verb)
      ) {
        onMutated();
        void loadTelemetry();
      }
    } catch {
      setCliLines((prev) =>
        [...prev, { id: `net-${Date.now()}`, tone: 'err' as const, text: 'Network error reaching root daemon.' }].slice(-140)
      );
    } finally {
      setCliBusy(false);
    }
  };

  const handleCliKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!cliHistory.length) return;
      const nextIdx = Math.min(cliHistory.length - 1, cliHistIdx + 1);
      setCliHistIdx(nextIdx);
      setCliInput(cliHistory[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (cliHistIdx <= 0) {
        setCliHistIdx(-1);
        setCliInput('');
      } else {
        const nextIdx = cliHistIdx - 1;
        setCliHistIdx(nextIdx);
        setCliInput(cliHistory[nextIdx]);
      }
    }
  };

  const handleTransmitBroadcast = async (e: FormEvent) => {
    e.preventDefault();
    if (!bcastMessage.trim()) return;
    setBcastBusy(true);
    try {
      const payload: Record<string, unknown> = {
        severity: bcastSeverity,
        message: bcastMessage.trim(),
      };
      if (bcastScope === 'BATCH' && bcastBatchId) payload.batchId = Number(bcastBatchId);
      if (bcastScope === 'STUDENT' && bcastStudentId) payload.studentId = Number(bcastStudentId);

      const res = await adminFetch('/api/admin/broadcast', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Broadcast failed.');
        return;
      }
      setBcastMessage('');
      notify('SUCCESS', `Broadcast transmitted to ${data.deliveredSockets} live student socket(s).`);
      void loadTelemetry();
    } catch {
      notify('ERROR', 'Network error transmitting broadcast.');
    } finally {
      setBcastBusy(false);
    }
  };

  const xrayMatches = useMemo(() => {
    const q = xraySearch.trim().toLowerCase();
    if (!q) return students.slice(0, 6);
    return students
      .filter((s) => `${s.fullName} ${s.competitionId} ${s.batchCode || ''}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [students, xraySearch]);

  const maxVelocity = useMemo(() => {
    if (!telemetry?.velocityBuckets.length) return 1;
    return Math.max(1, ...telemetry.velocityBuckets.map((b) => b.total));
  }, [telemetry]);

  const maxSectorOps = useMemo(() => {
    if (!telemetry?.sectorHeat.length) return 1;
    return Math.max(1, ...telemetry.sectorHeat.map((s) => s.operators));
  }, [telemetry]);

  const heapPct = telemetry
    ? Math.min(100, Math.round((telemetry.server.heapUsedMb / Math.max(1, telemetry.server.heapTotalMb)) * 100))
    : 0;

  return (
    <div className="space-y-6">
      {/* Top Cluster Telemetry Ribbon */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="chrono-glass rounded-xl p-4 relative overflow-hidden">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB] flex items-center justify-between">
            <span>DB PING</span>
            <Activity className="w-3.5 h-3.5 text-[#00FF9D]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#00FF9D] tabular-nums mt-1.5">
            {telemetry ? `${telemetry.server.dbLatencyMs}ms` : '—'}
          </div>
          <div className="font-mono text-[10px] text-[#6F7D92] mt-1">PostgreSQL Pool</div>
        </div>

        <div className="chrono-glass rounded-xl p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB] flex items-center justify-between">
            <span>NODE HEAP</span>
            <Cpu className="w-3.5 h-3.5 text-[#00F0FF]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#FFFFFF] tabular-nums mt-1.5">
            {telemetry ? `${telemetry.server.heapUsedMb}` : '—'}
            <span className="text-xs text-[#6F7D92] ml-1">MB</span>
          </div>
          <div className="w-full h-1 bg-white/[0.08] rounded-full overflow-hidden mt-2">
            <div className="h-full bg-[#00F0FF]" style={{ width: `${heapPct}%` }} />
          </div>
        </div>

        <div className="chrono-glass rounded-xl p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB] flex items-center justify-between">
            <span>LIVE SSE</span>
            <Wifi className={`w-3.5 h-3.5 ${sseConnected ? 'text-[#00FF9D]' : 'text-[#FFB800]'}`} />
          </div>
          <div className="font-mono text-2xl font-bold text-[#00F0FF] tabular-nums mt-1.5">
            {telemetry?.sockets.total ?? 0}
          </div>
          <div className="font-mono text-[10px] text-[#6F7D92] mt-1 tabular-nums">
            {telemetry?.sockets.studentsConnected ?? 0} ops · {telemetry?.sockets.adminsConnected ?? 0} root
          </div>
        </div>

        <div className="chrono-glass rounded-xl p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB] flex items-center justify-between">
            <span>ACCURACY</span>
            <Sparkles className="w-3.5 h-3.5 text-[#C4B5FD]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#C4B5FD] tabular-nums mt-1.5">
            {telemetry ? `${telemetry.facility.facilityAccuracyPct}%` : '—'}
          </div>
          <div className="font-mono text-[10px] text-[#6F7D92] mt-1 tabular-nums">
            {telemetry?.facility.totalAttemptsSampled ?? 0} recent tries
          </div>
        </div>

        <div className="chrono-glass rounded-xl p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">UPTIME</div>
          <div className="font-mono text-2xl font-bold text-[#FFFFFF] tabular-nums mt-1.5">
            {telemetry ? formatUptime(telemetry.server.uptimeSec) : '00:00:00'}
          </div>
          <div className="font-mono text-[10px] text-[#6F7D92] mt-1">
            PID {telemetry?.server.pid ?? '—'} · {telemetry?.server.nodeVersion ?? ''}
          </div>
        </div>

        <div className="chrono-glass rounded-xl p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">ACTIVE OPS</div>
          <div className="font-mono text-2xl font-bold text-[#FFD166] tabular-nums mt-1.5">
            {telemetry?.facility.activeSessions ?? 0}
          </div>
          <div className="font-mono text-[10px] text-[#6F7D92] mt-1 tabular-nums">
            {telemetry?.facility.runningBatches ?? 0} live batch(es)
          </div>
        </div>
      </div>

      {/* Super Admin Proctoring Lockout & Strike Control Panel */}
      {proctorAlerts.length > 0 && (
        <section className="rounded-2xl bg-[#120409] border border-[#FF2A5F]/65 p-5 space-y-3.5 shadow-[0_18px_50px_rgba(255,42,95,0.2)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FF2A5F]/20 border border-[#FF2A5F]/60 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4 text-[#FF5C85]" />
              </div>
              <div>
                <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#FF85A1]">
                  ADMIN PROCTORING LOCKOUT CONTROL
                </div>
                <p className="text-xs text-[#E4ECF7] mt-0.5">
                  Students who minimize, exit fullscreen, or switch/add tabs receive {PROCTOR_MAX_WARNINGS} warnings and lock on the 3rd violation. An Admin can unlock them below.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="px-2.5 py-1 rounded-md bg-[#FF2A5F]/20 border border-[#FF2A5F]/60 text-[#FF85A1] font-bold">
                {proctorAlerts.filter((a) => a.proctorLocked).length} LOCKED
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[#FFB800]/16 border border-[#FFB800]/50 text-[#FFD166] font-bold">
                {proctorAlerts.filter((a) => !a.proctorLocked).length} WARNED
              </span>
              <button
                type="button"
                disabled={bulkProctorBusy}
                onClick={() => void handleBulkClearAllProctor()}
                className="px-3 py-1 rounded-md bg-[#00FF9D] hover:bg-[#52FFC0] text-[#020509] font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>
                  {bulkProctorBusy
                    ? 'Clearing All...'
                    : `Unlock All & Clear Strikes (${proctorAlerts.length})`}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {proctorAlerts.map((item) => (
              <div
                key={item.studentId}
                className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                  item.proctorLocked
                    ? 'bg-[#1D060D] border-[#FF2A5F]/60'
                    : 'bg-[#141005] border-[#FFB800]/45'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-white truncate">{item.fullName}</span>
                    <span className="font-mono text-xs text-[#00F0FF]">{item.competitionId}</span>
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                        item.proctorLocked
                          ? 'bg-[#FF2A5F]/25 border-[#FF2A5F]/75 text-[#FFD5E0]'
                          : 'bg-[#FFB800]/20 border-[#FFB800]/60 text-[#FFE599]'
                      }`}
                    >
                      {item.proctorLocked
                        ? `LOCKED (${item.proctorWarningsCount})`
                        : `WARN ${item.proctorWarningsCount}/${PROCTOR_MAX_WARNINGS}`}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#C8D4E3] truncate mt-1">
                    {item.proctorLastViolation || 'Fullscreen / focus violation'}
                    {item.batchCode ? ` · ${item.batchCode}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={unlockingProctorId === item.studentId}
                    onClick={() => onUnlockProctor && void onUnlockProctor(item.studentId)}
                    className="px-3 py-1.5 rounded-lg bg-[#00FF9D] text-[#020509] font-mono text-xs font-bold hover:bg-[#52FFC0] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>
                      {unlockingProctorId === item.studentId
                        ? 'Unlocking...'
                        : item.proctorLocked
                          ? 'Unlock'
                          : 'Reset'}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Row 2: ROOT://TERMINAL CLI + LIVE FACILITY WIRETAP */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Interactive Root CLI Terminal */}
        <section className="xl:col-span-7 chrono-glass rounded-2xl border border-[#00F0FF]/30 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-white/[0.08] bg-[#020408]/95 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#00F0FF] tracking-[0.14em]">
              <Terminal className="w-4 h-4" />
              <span>ROOT://CHRONOSPHERE_CLI</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {['status', 'scan online', 'scan stuck', 'hardest', 'audit', 'help'].map((macro) => (
                <button
                  key={macro}
                  type="button"
                  disabled={cliBusy}
                  onClick={() => executeCli(macro)}
                  className="px-2 py-1 rounded border font-mono text-[10px] transition-colors whitespace-nowrap bg-white/[0.04] border-white/[0.1] hover:border-[#00F0FF]/70 hover:text-[#00F0FF] text-[#B8C6D8]"
                >
                  {macro}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={cliScrollRef}
            className="p-4 bg-[#010306]/95 font-mono text-xs leading-relaxed h-80 overflow-y-auto space-y-1 select-text"
          >
            {cliLines.map((line) => {
              const toneCls =
                line.tone === 'cmd'
                  ? 'text-[#00F0FF] font-bold pt-1.5'
                  : line.tone === 'accent'
                    ? 'text-[#C4B5FD] font-bold'
                    : line.tone === 'ok'
                      ? 'text-[#00FF9D]'
                      : line.tone === 'warn'
                        ? 'text-[#FFD166]'
                        : line.tone === 'err'
                          ? 'text-[#FF5C85]'
                          : 'text-[#C8D6E8]';
              return (
                <div key={line.id} className={`whitespace-pre-wrap break-words ${toneCls}`}>
                  {line.text}
                </div>
              );
            })}
            {cliBusy && <div className="text-[#00F0FF] animate-pulse">Executing on root daemon...</div>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeCli(cliInput);
            }}
            className="px-4 py-3 border-t border-white/[0.08] bg-[#020408] flex items-center gap-2.5"
          >
            <span className="font-mono text-xs font-bold text-[#00FF9D] shrink-0">
              {isSuperAdmin ? 'root@mva:~#' : 'admin@mva:~$'}
            </span>
            <input
              value={cliInput}
              onChange={(e) => setCliInput(e.target.value)}
              onKeyDown={handleCliKeyDown}
              placeholder={
                isSuperAdmin
                  ? 'Try "whois 0001", "solve 0001 Q01-Q20", "incorrect 0001 CH2", "finish 0001", "alert ..."'
                  : 'Try "status", "scan online", "scan stuck", "hardest", "broadcast ...", "audit"'
              }
              className="flex-1 bg-transparent font-mono text-xs text-[#FFFFFF] placeholder:text-[#556377] focus:outline-none"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="submit"
              disabled={cliBusy || !cliInput.trim()}
              className="px-3 py-1.5 rounded-lg bg-[#00F0FF] text-[#000000] font-mono text-xs font-bold hover:bg-[#5CF6FF] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              EXEC
            </button>
          </form>
        </section>

        {/* Live SSE Facility Wiretap */}
        <section className="xl:col-span-5 chrono-glass rounded-2xl border border-white/[0.1] overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-white/[0.08] bg-[#020408]/95 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#FFFFFF] tracking-[0.14em]">
              <Radio className={`w-4 h-4 ${sseConnected && !wiretapPaused ? 'text-[#00FF9D]' : 'text-[#FFB800]'}`} />
              <span>LIVE WIRETAP STREAM</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWiretapPaused((v) => !v)}
                className="px-2.5 py-1 rounded bg-white/[0.05] border border-white/[0.1] hover:border-[#00F0FF] font-mono text-[10px] text-[#D0DCEB] inline-flex items-center gap-1"
              >
                {wiretapPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                {wiretapPaused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={() => setWiretap([])}
                className="p-1.5 rounded bg-white/[0.05] border border-white/[0.1] hover:border-[#FF5C85] text-[#9FB0C8] hover:text-[#FF5C85]"
                title="Clear feed"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="p-3 bg-[#010306]/90 h-[372px] overflow-y-auto space-y-1.5 font-mono text-[11px]">
            {wiretap.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-[#5B697D] px-6 space-y-2">
                <Radio className="w-6 h-6 opacity-40" />
                <div>Listening on facility SSE bus. Student logins, puzzle solves, broadcasts &amp; root overrides appear here live.</div>
              </div>
            ) : (
              wiretap.map((evt) => {
                const info = summarizeWiretap(evt);
                return (
                  <div
                    key={evt.id}
                    className="px-2.5 py-2 rounded-lg bg-white/[0.025] border border-white/[0.05] flex items-start gap-2.5"
                  >
                    <span className="text-[#5B697D] shrink-0 tabular-nums">
                      {new Date(evt.ts).toLocaleTimeString([], { hour12: false })}
                    </span>
                    <span className={`font-bold shrink-0 w-16 ${info.color}`}>[{info.tag}]</span>
                    <span className="text-[#D8E4F2] break-words min-w-0 flex-1">{info.summary}</span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Row 3: GLOBAL BROADCAST UPLINK + OPERATOR X-RAY QUICK LAUNCHER (SUPER ADMIN ONLY) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Global Broadcast Uplink */}
        <section className={`${isSuperAdmin ? 'xl:col-span-7' : 'xl:col-span-12'} chrono-glass rounded-2xl border border-white/[0.1] p-5 space-y-4`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#00F0FF] flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5" />
                <span>GLOBAL BROADCAST UPLINK</span>
              </div>
              <p className="text-xs text-[#8B97AB] mt-0.5">
                Push an instant live command banner + alert chime directly onto connected students&apos; screens.
              </p>
            </div>
          </div>

          <form onSubmit={handleTransmitBroadcast} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Channel Severity */}
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8B97AB]">Channel Mode</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['INFO', 'COMMAND', 'border-[#00F0FF] bg-[#00F0FF]/15 text-[#00F0FF]'],
                      ['ALERT', 'ALERT', 'border-[#FFB800] bg-[#FFB800]/15 text-[#FFD166]'],
                      ['OVERRIDE', 'OVERRIDE', 'border-[#00FF9D] bg-[#00FF9D]/15 text-[#00FF9D]'],
                      ['ECHO_GLITCH', 'ECHO GLITCH', 'border-[#FF2A5F] bg-[#FF2A5F]/18 text-[#FF5C85]'],
                    ] as const
                  ).map(([val, label, activeCls]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBcastSeverity(val)}
                      className={`px-2.5 py-2 rounded-lg border font-mono text-[11px] font-bold transition-all ${
                        bcastSeverity === val
                          ? activeCls
                          : 'border-white/[0.08] bg-white/[0.02] text-[#8B97AB] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Scope */}
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8B97AB]">Target Scope</div>
                <div className="flex gap-1.5">
                  {(['ALL', 'BATCH', 'STUDENT'] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setBcastScope(sc)}
                      className={`flex-1 py-2 rounded-lg border font-mono text-[11px] font-bold transition-all ${
                        bcastScope === sc
                          ? 'border-[#00F0FF] bg-[#00F0FF]/15 text-[#00F0FF]'
                          : 'border-white/[0.08] bg-white/[0.02] text-[#8B97AB] hover:text-white'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
                {bcastScope === 'BATCH' && (
                  <select
                    value={bcastBatchId}
                    onChange={(e) => setBcastBatchId(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg bg-[#03050A] border border-white/[0.12] text-xs font-mono text-white"
                  >
                    <option value="">Select Batch...</option>
                    {batches.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.batchCode} — {b.name}
                      </option>
                    ))}
                  </select>
                )}
                {bcastScope === 'STUDENT' && (
                  <select
                    value={bcastStudentId}
                    onChange={(e) => setBcastStudentId(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg bg-[#03050A] border border-white/[0.12] text-xs font-mono text-white"
                  >
                    <option value="">Select Student...</option>
                    {students.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.competitionId} — {s.fullName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                value={bcastMessage}
                onChange={(e) => setBcastMessage(e.target.value)}
                maxLength={280}
                placeholder="Type live announcement (e.g. '10 minutes remaining — stabilize Sector 05!')"
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#03050A] border border-white/[0.12] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
              />
              <button
                type="submit"
                disabled={bcastBusy || !bcastMessage.trim()}
                className="chrono-btn-primary px-5 py-2.5 rounded-xl text-xs font-mono uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{bcastBusy ? 'Transmitting...' : 'Transmit Live'}</span>
              </button>
            </div>

            {/* 1-Click Broadcast Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#6F829C] mr-1">Quick Templates:</span>
              {[
                { sev: 'INFO' as const, label: 'Auto-Save Notice', msg: 'Reminder: All solved consoles auto-save in real time. Do not refresh your browser.' },
                { sev: 'ALERT' as const, label: '10 Min Warning', msg: 'PRIORITY ALERT: 10 minutes remaining in this session. Finalize your current sector!' },
                { sev: 'OVERRIDE' as const, label: 'Sector 05 Push', msg: 'SYSTEM OVERRIDE: Central Chronosphere Core unlocked for eligible operators. Proceed to Q100.' },
                { sev: 'ECHO_GLITCH' as const, label: 'ECHO Intrusion', msg: 'ECHO SIGNAL DETECTED: Facility firewalls destabilizing. Maintain focus on your console!' },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setBcastSeverity(p.sev);
                    setBcastMessage(p.msg);
                  }}
                  className="px-2.5 py-1 rounded-md bg-white/[0.04] border border-white/[0.09] hover:border-[#00F0FF]/65 hover:text-[#00F0FF] font-mono text-[10px] text-[#B4C4D8] transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Live Student Screen Preview */}
            {(() => {
              const previewTheme =
                bcastSeverity === 'ECHO_GLITCH'
                  ? { label: 'ECHO SIGNAL INTRUSION', color: '#FF5C85', border: 'border-[#FF2A5F]/65', headBg: 'bg-[#FF2A5F]/14 hazard-stripe-crimson', Icon: ShieldAlert }
                  : bcastSeverity === 'ALERT'
                    ? { label: 'PRIORITY FACILITY ALERT', color: '#FFD166', border: 'border-[#FFB800]/65', headBg: 'bg-[#FFB800]/14 hazard-stripe-amber', Icon: AlertTriangle }
                    : bcastSeverity === 'OVERRIDE'
                      ? { label: 'COMMAND SYSTEM OVERRIDE', color: '#00FF9D', border: 'border-[#00FF9D]/60', headBg: 'bg-[#00FF9D]/10', Icon: Terminal }
                      : { label: 'COMMAND BRIEFING', color: '#00F0FF', border: 'border-[#00F0FF]/60', headBg: 'bg-[#00F0FF]/10', Icon: Radio };
              const PIcon = previewTheme.Icon;
              return (
                <div className={`rounded-xl overflow-hidden border bg-[#03060D]/90 ${previewTheme.border}`}>
                  <div className={`px-3.5 py-1.5 flex items-center justify-between text-[10px] font-mono font-bold tracking-[0.18em] ${previewTheme.headBg}`} style={{ color: previewTheme.color }}>
                    <span className="flex items-center gap-1.5">
                      <PIcon className="w-3 h-3" />
                      PREVIEW // {previewTheme.label}
                    </span>
                    <span className="text-[#8FA4BE]">SCOPE: {bcastScope}</span>
                  </div>
                  <div className="px-3.5 py-2.5 text-xs text-[#E8F1FC] truncate">
                    {bcastMessage.trim() || 'Type a message above to preview the live student HUD broadcast banner...'}
                  </div>
                </div>
              );
            })()}
          </form>
        </section>

        {/* Operator X-Ray Quick Target Launcher (SUPER_ADMIN only) */}
        {isSuperAdmin && (
          <section className="xl:col-span-5 chrono-glass rounded-2xl border border-white/[0.1] p-5 space-y-3.5">
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C4B5FD] flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5" />
                <span>OPERATOR X-RAY TARGETING</span>
              </div>
              <p className="text-xs text-[#8B97AB] mt-0.5">
                Inspect any student&apos;s 100-station matrix, teleport sectors, force-solve, or disconnect live.
              </p>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#00F0FF] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={xraySearch}
                onChange={(e) => setXraySearch(e.target.value)}
                placeholder="Search student name or Competition ID..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#03050A] border border-white/[0.12] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
              />
            </div>

            <div className="divide-y divide-white/[0.06] max-h-48 overflow-y-auto">
              {xrayMatches.length === 0 ? (
                <div className="py-6 text-center text-xs font-mono text-slate-500">No matching operators.</div>
              ) : (
                xrayMatches.map((st) => (
                  <div key={st.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{st.fullName}</div>
                      <div className="font-mono text-[11px] text-[#8B97AB]">
                        <span className="text-[#00F0FF]">{st.competitionId}</span> · {st.className}-{st.section}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectStudent(st.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#C4B5FD]/14 border border-[#C4B5FD]/45 text-[#E0D4FF] hover:bg-[#C4B5FD]/25 font-mono text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Crosshair className="w-3 h-3" />
                      <span>X-Ray</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </div>

      {/* Row 3B: MASS-OPS BATCH TACTICAL DECK (SUPER_ADMIN) + 100-QUESTION PDF GENERATOR */}
      <section className="chrono-glass rounded-2xl border border-[#C4B5FD]/28 p-5">
        {isSuperAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C4B5FD] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>MASS-OPS BATCH TACTICAL COMMAND</span>
            </div>
            <p className="text-xs text-[#8B97AB]">
              Execute instant facility-wide recovery, live SSE sync pulses, emergency kicks, or sector warps across an entire batch.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={massBatchId}
              onChange={(e) => {
                setMassBatchId(e.target.value);
                setConfirmMassKick(false);
              }}
              aria-label="Select target batch for mass operations"
              className="px-3 py-2 rounded-xl bg-[#03050A] border border-white/[0.14] text-xs font-mono text-white"
            >
              {batches.length === 0 && <option value="">No batches</option>}
              {batches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.batchCode} ({b.status})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={massBusy !== null || !massBatchId}
              onClick={() => runBatchMassOp('RECOVER_ALL')}
              className="px-3.5 py-2 rounded-xl bg-[#00F0FF]/14 border border-[#00F0FF]/55 text-[#8BF7FF] hover:bg-[#00F0FF]/25 font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>{massBusy === 'RECOVER_ALL' ? 'Unlocking...' : 'Recover All Locks'}</span>
            </button>

            <button
              type="button"
              disabled={massBusy !== null || !massBatchId}
              onClick={() => runBatchMassOp('SYNC_ALL')}
              className="px-3.5 py-2 rounded-xl bg-[#00FF9D]/12 border border-[#00FF9D]/50 text-[#00FF9D] hover:bg-[#00FF9D]/22 font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${massBusy === 'SYNC_ALL' ? 'animate-spin' : ''}`} />
              <span>Force Sync All</span>
            </button>

            <div className="flex items-center gap-1 bg-[#03050A] border border-white/[0.1] rounded-xl px-2 py-1">
              <span className="font-mono text-[10px] text-[#8B97AB] px-1">WARP ALL:</span>
              {[1, 2, 3, 4, 5].map((ch) => (
                <button
                  key={ch}
                  type="button"
                  disabled={massBusy !== null || !massBatchId}
                  onClick={() => runBatchMassOp('TELEPORT_ALL', ch)}
                  className="px-2 py-1 rounded-md bg-white/[0.04] hover:bg-[#C4B5FD] hover:text-[#020509] font-mono text-[10px] font-bold text-[#DCE6F4] disabled:opacity-40 transition-colors"
                >
                  S{ch}
                </button>
              ))}
            </div>

            {hasSpecialOps && (
              <button
                type="button"
                disabled={massBusy !== null || !massBatchId}
                onClick={() => void runBatchBless()}
                className="px-3.5 py-2 rounded-xl bg-[#FFD166]/16 border border-[#FFD166]/60 text-[#FFE599] hover:bg-[#FFD166]/28 font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{massBusy === 'BLESS_BATCH' ? 'Blessing...' : 'Bless Batch'}</span>
              </button>
            )}

            {!confirmMassKick ? (
              <button
                type="button"
                disabled={massBusy !== null || !massBatchId}
                onClick={() => setConfirmMassKick(true)}
                className="px-3.5 py-2 rounded-xl bg-[#FF2A5F]/14 border border-[#FF2A5F]/55 text-[#FF85A1] hover:bg-[#FF2A5F]/26 font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Kick All Live</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={massBusy !== null}
                  onClick={() => runBatchMassOp('KICK_ALL')}
                  className="px-3.5 py-2 rounded-xl bg-[#FF2A5F] text-white font-mono text-xs font-bold"
                >
                  {massBusy === 'KICK_ALL' ? 'Kicking...' : 'Confirm Kick All'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmMassKick(false)}
                  className="px-2.5 py-2 rounded-xl bg-white/[0.08] font-mono text-xs text-slate-300"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
        )}

        {/* 5-Set 500-Question Master Bank PDF Export Bar */}
        <div className={`${isSuperAdmin ? 'mt-4 pt-4 border-t border-white/[0.08]' : ''} flex flex-wrap items-center justify-between gap-3`}>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#00F0FF]/12 border border-[#00F0FF]/40 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#00F0FF]" />
            </div>
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFFFFF]">
                5-SET WHOLE-PAGE ILLUSTRATED PDF GENERATOR (500 QUESTIONS)
              </div>
              <div className="text-xs text-[#8B97AB]">
                1 whole A4 page per question with full Station Console Image, written text, and visual + text Master Answer Key (Set 1–5 or All 500 Questions).
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pdfSetChoice}
              onChange={(e) => setPdfSetChoice(e.target.value as '1' | '2' | '3' | '4' | '5' | 'all')}
              aria-label="Select question set for PDF export"
              className="px-3 py-2 rounded-xl bg-[#03050A] border border-white/[0.16] text-xs font-mono text-white"
            >
              <option value="1">Set 1 (100 Q)</option>
              <option value="2">Set 2 (100 Q)</option>
              <option value="3">Set 3 (100 Q)</option>
              <option value="4">Set 4 (100 Q)</option>
              <option value="5">Set 5 (100 Q)</option>
              <option value="all">All 5 Sets (500 Q)</option>
            </select>

            <button
              type="button"
              disabled={pdfBusy !== null}
              onClick={() => handleDownloadQuestionsPdf(false)}
              className="px-3.5 py-2 rounded-xl bg-[#00F0FF]/14 border border-[#00F0FF]/55 text-[#8BF7FF] hover:bg-[#00F0FF]/25 font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pdfBusy === 'BOOKLET' ? 'Generating PDF...' : 'Questions Only PDF'}</span>
            </button>

            <button
              type="button"
              disabled={pdfBusy !== null}
              onClick={() => handleDownloadQuestionsPdf(true)}
              className="px-3.5 py-2 rounded-xl bg-[#00FF9D]/14 border border-[#00FF9D]/55 text-[#00FF9D] hover:bg-[#00FF9D]/25 font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {pdfBusy === 'KEY'
                  ? 'Generating PDF...'
                  : pdfSetChoice === 'all'
                    ? 'All 500 + Answer Key PDF'
                    : `Set ${pdfSetChoice} + Answer Key PDF`}
              </span>
            </button>
          </div>
        </div>

        {/* 20-Question Mock Round 2 PDF Generator (All Authenticated Admins) */}
        <div className="mt-4 pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/14 border border-[#F59E0B]/50 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#FCD34D]" />
            </div>
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FCD34D]">
                MOCK ARENA — 20Q + 3 MINI-GAMES ILLUSTRATED PDF (WITH IMAGES)
              </div>
              <div className="text-xs text-[#8B97AB]">
                Export all 20 Mock Arena questions (M01–M20) plus all 3 Gate-Breaker mini-games with chamber images, visual game screens, and full answer keys.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pdfBusy !== null}
              onClick={() => handleDownloadMockQuestionsPdf(false)}
              className="px-3.5 py-2 rounded-xl bg-[#00F0FF]/14 border border-[#00F0FF]/55 text-[#8BF7FF] hover:bg-[#00F0FF]/25 font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pdfBusy === 'MOCK_BOOKLET' ? 'Generating Mock PDF...' : 'Mock 20Q + Mini-Games Booklet PDF'}</span>
            </button>

            <button
              type="button"
              disabled={pdfBusy !== null}
              onClick={() => handleDownloadMockQuestionsPdf(true)}
              className="px-3.5 py-2 rounded-xl bg-[#F59E0B]/16 border border-[#F59E0B]/60 text-[#FCD34D] hover:bg-[#F59E0B]/28 font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pdfBusy === 'MOCK_KEY' ? 'Generating Mock Key...' : 'Mock 20Q + Mini-Games Master Key PDF'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Row 4: VELOCITY PULSE + 5-SECTOR HEAT MAP + HARDEST BOTTLENECK RADAR */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Attempt Velocity Sparkline */}
        <section className="chrono-glass rounded-2xl border border-white/[0.1] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#00F0FF]">
              SUBMISSION VELOCITY (60M)
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] text-[#8B97AB]">
              <span className="text-[#00FF9D]">PASS</span>
              <span className="text-[#FF5C85]">FAIL</span>
            </div>
          </div>

          <div className="h-36 flex items-end gap-1.5 pt-2">
            {(telemetry?.velocityBuckets || []).map((b) => {
              const passH = Math.round((b.pass / maxVelocity) * 100);
              const failH = Math.round((b.fail / maxVelocity) * 100);
              return (
                <div key={b.label} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div
                    className="w-full flex flex-col justify-end gap-0.5 h-28"
                    title={`${b.label}: ${b.pass} pass, ${b.fail} fail`}
                  >
                    {failH > 0 && (
                      <div
                        className="w-full rounded-t-xs bg-[#FF2A5F]/80 transition-all duration-300"
                        style={{ height: `${Math.max(4, failH)}%` }}
                      />
                    )}
                    {passH > 0 && (
                      <div
                        className="w-full rounded-t-xs bg-[#00FF9D]/85 transition-all duration-300"
                        style={{ height: `${Math.max(4, passH)}%` }}
                      />
                    )}
                    {b.total === 0 && <div className="w-full h-0.5 bg-white/[0.08]" />}
                  </div>
                  <span className="font-mono text-[9px] text-[#6F7D92]">{b.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5-Sector Live Heat Map */}
        <section className="chrono-glass rounded-2xl border border-white/[0.1] p-5 space-y-3.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#00FF9D]">
            5-SECTOR OPERATOR HEAT MAP
          </div>
          <div className="space-y-3">
            {(telemetry?.sectorHeat || []).map((sec) => {
              const pct = Math.round((sec.operators / maxSectorOps) * 100);
              return (
                <div key={sec.chapter} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#E6EEF8] truncate">
                      <strong className="text-[#00F0FF]">S0{sec.chapter}</strong> · {sec.name}
                    </span>
                    <span className="text-[#9FB0C8] shrink-0 tabular-nums">
                      {sec.operators} ops · avg {sec.avgSolved}/100
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#00F0FF] to-[#00FF9D] transition-all duration-500"
                      style={{ width: `${sec.operators > 0 ? Math.max(6, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Hardest Bottleneck Stations Radar */}
        <section className="chrono-glass rounded-2xl border border-white/[0.1] p-5 space-y-3.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FF5C85] flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5" />
            <span>BOTTLENECK STATIONS RADAR</span>
          </div>

          {!telemetry?.hardestStations.length ? (
            <div className="py-10 text-center text-xs font-mono text-[#6F7D92]">
              No station friction data yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {telemetry.hardestStations.map((st) => (
                <div
                  key={st.challengeId}
                  className="px-3 py-2 rounded-lg bg-white/[0.025] border border-white/[0.06] flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-white truncate">
                      <span className="text-[#00F0FF] mr-1.5">{st.challengeId}</span>
                      {st.title}
                    </div>
                    <div className="font-mono text-[10px] text-[#8B97AB] tabular-nums">
                      CH0{st.chapter} · {st.fail} fails / {st.pass} pass
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                      st.failRatePct >= 60 ? 'text-[#FF5C85]' : st.failRatePct >= 35 ? 'text-[#FFD166]' : 'text-[#00FF9D]'
                    }`}
                  >
                    {st.failRatePct}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
