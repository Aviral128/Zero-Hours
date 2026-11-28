import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Activity,
  Check,
  Copy,
  Cpu,
  Crosshair,
  Flame,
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
  UserX,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { TOTAL_CHALLENGES } from '../../shared/types.ts';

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
    startedPlayingAt: string | null;
    completedGameAt: string | null;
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
  onClose,
  onMutated,
  notify,
}: {
  studentId: number;
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onMutated: () => void;
  notify: (kind: 'INFO' | 'SUCCESS' | 'ERROR', text: string) => void;
}) {
  const [dossier, setDossier] = useState<OperatorDossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [whisperText, setWhisperText] = useState('');
  const [whisperSeverity, setWhisperSeverity] = useState<'INFO' | 'ALERT' | 'ECHO_GLITCH'>('INFO');
  const [selectedStation, setSelectedStation] = useState<OperatorDossier['stationMatrix'][number] | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadDossier = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch(`/api/admin/students/${studentId}/dossier`);
      if (res.ok) {
        const data = (await res.json()) as OperatorDossier;
        setDossier(data);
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

  const runGodAction = async (action: string, extra?: Record<string, unknown>) => {
    setBusyAction(action);
    try {
      const res = await adminFetch(`/api/admin/students/${studentId}/god-action`, {
        method: 'POST',
        body: JSON.stringify({ action, ...(extra || {}) }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Root intervention failed.');
        return;
      }
      notify('SUCCESS', data.message || 'Root intervention executed.');
      setConfirmReset(false);
      await loadDossier();
      onMutated();
    } finally {
      setBusyAction(null);
    }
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
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Whisper failed.');
        return;
      }
      setWhisperText('');
      notify('SUCCESS', `Direct transmission sent (${data.deliveredSockets} live socket).`);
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
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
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
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">Location</div>
                  <div className="font-mono text-sm font-bold text-[#00F0FF] mt-1 tabular-nums">
                    CH 0{dossier.progress?.currentChapter ?? 1} · ({dossier.progress?.posX ?? 0}, {dossier.progress?.posY ?? 0})
                  </div>
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B97AB]">Resolved</div>
                  <div className="font-mono text-sm font-bold text-[#FFFFFF] mt-1 tabular-nums">
                    {dossier.progress?.completedChallenges ?? 0}/{TOTAL_CHALLENGES}
                  </div>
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

                {/* Kick & Reset */}
                <div className="lg:col-span-6 chrono-glass-well rounded-xl p-4 space-y-2.5">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FF5C85] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Session &amp; Run Override</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runGodAction('FORCE_KICK')}
                      className="px-3.5 py-1.5 rounded-lg bg-[#FFB800]/12 border border-[#FFB800]/55 text-[#FFD166] hover:bg-[#FFB800]/24 text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>{busyAction === 'FORCE_KICK' ? 'Disconnecting...' : 'Force Kick'}</span>
                    </button>

                    {!confirmReset ? (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => setConfirmReset(true)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#FF2A5F]/12 border border-[#FF2A5F]/55 text-[#FF85A1] hover:bg-[#FF2A5F]/24 text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Wipe Run to Q01</span>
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

              {/* Direct Whisper to This Student */}
              <form onSubmit={handleWhisper} className="chrono-glass-well rounded-xl p-4 flex flex-wrap items-center gap-2.5">
                <Radio className="w-4 h-4 text-[#00F0FF] shrink-0" />
                <select
                  value={whisperSeverity}
                  onChange={(e) => setWhisperSeverity(e.target.value as 'INFO' | 'ALERT' | 'ECHO_GLITCH')}
                  className="px-2.5 py-2 rounded-lg bg-[#03050A] border border-white/[0.12] text-xs font-mono text-white"
                >
                  <option value="INFO">INFO</option>
                  <option value="ALERT">ALERT</option>
                  <option value="ECHO_GLITCH">ECHO GLITCH</option>
                </select>
                <input
                  value={whisperText}
                  onChange={(e) => setWhisperText(e.target.value)}
                  maxLength={280}
                  placeholder={`Direct whisper banner to ${dossier.student.competitionId}...`}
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
              </form>

              {/* 100-Station Interactive Matrix */}
              <div className="chrono-glass-well rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFFFFF]">
                      100-Station Neural Matrix (Click any cell to inspect / God-Override)
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] font-mono text-[#9FB0C8]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#00FF9D]" /> Correct
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#FFB800]" /> Bypassed
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-white/[0.12]" /> Pending
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-10 sm:grid-cols-20 gap-1.5">
                  {dossier.stationMatrix.map((cell) => {
                    const isSelected = selectedStation?.id === cell.id;
                    const colorCls =
                      cell.status === 'CORRECT'
                        ? 'bg-[#00FF9D]/22 border-[#00FF9D]/65 text-[#00FF9D]'
                        : cell.status === 'INCORRECT'
                          ? 'bg-[#FFB800]/20 border-[#FFB800]/65 text-[#FFD166]'
                          : 'bg-white/[0.03] border-white/[0.1] text-[#6F7D92] hover:border-[#00F0FF]/70 hover:text-[#00F0FF]';
                    return (
                      <button
                        key={cell.id}
                        type="button"
                        onClick={() => setSelectedStation(cell)}
                        title={`${cell.id}: ${cell.title} (${cell.status})`}
                        className={`h-7 rounded border font-mono text-[10px] font-bold transition-all ${colorCls} ${
                          isSelected ? 'ring-2 ring-[#00F0FF] scale-105' : ''
                        }`}
                      >
                        {cell.id.slice(1)}
                      </button>
                    );
                  })}
                </div>

                {selectedStation && (
                  <div className="mt-3 pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono text-xs text-[#00F0FF] font-bold">
                        {selectedStation.id} · CH0{selectedStation.chapter} · {selectedStation.category}
                      </div>
                      <div className="text-sm font-semibold text-white truncate">{selectedStation.title}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs text-[#9FB0C8]">
                        Status: <strong className="text-white">{selectedStation.status}</strong>
                      </span>
                      {selectedStation.status !== 'CORRECT' && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => runGodAction('FORCE_SOLVE', { challengeId: selectedStation.id })}
                          className="px-3.5 py-1.5 rounded-lg bg-[#00FF9D] text-[#020509] font-mono text-xs font-bold hover:bg-[#4DFFBC] inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{busyAction === 'FORCE_SOLVE' ? 'Overriding...' : `Mark ${selectedStation.id} Correct`}</span>
                        </button>
                      )}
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
  onMutated,
  onInspectStudent,
  notify,
}: {
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  getBearerToken: () => Promise<string | null>;
  batches: GodBatchRef[];
  students: GodStudentRef[];
  onMutated: () => void;
  onInspectStudent: (studentId: number) => void;
  notify: (kind: 'INFO' | 'SUCCESS' | 'ERROR', text: string) => void;
}) {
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
                  if (wiretapPaused) return prev;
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
  }, [getBearerToken, wiretapPaused]);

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
      if (['kick', 'teleport', 'solve', 'reset-progress', 'start-batch', 'close-batch', 'broadcast', 'alert'].includes(verb)) {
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
                  className="px-2 py-1 rounded bg-white/[0.04] border border-white/[0.1] hover:border-[#00F0FF]/70 hover:text-[#00F0FF] font-mono text-[10px] text-[#B8C6D8] transition-colors whitespace-nowrap"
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
            <span className="font-mono text-xs font-bold text-[#00FF9D] shrink-0">root@mva:~#</span>
            <input
              value={cliInput}
              onChange={(e) => setCliInput(e.target.value)}
              onKeyDown={handleCliKeyDown}
              placeholder='Try "whois MVA-CS-1001", "broadcast 10 min left!", "teleport <ID> 3"...'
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

      {/* Row 3: GLOBAL BROADCAST UPLINK + OPERATOR X-RAY QUICK LAUNCHER */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Global Broadcast Uplink */}
        <section className="xl:col-span-7 chrono-glass rounded-2xl border border-white/[0.1] p-5 space-y-4">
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
                    {students.slice(0, 200).map((s) => (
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
          </form>
        </section>

        {/* Operator X-Ray Quick Target Launcher */}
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
      </div>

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
