import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  Eraser,
  Film,
  Lock,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Unlock,
  UserX,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { MOCK_TOTAL_CHALLENGES, PROCTOR_MAX_WARNINGS } from '../../shared/types.ts';
import { formatDurationMs } from '../student/TitleAndAuthScreens.tsx';

interface MockStationCell {
  id: string;
  sourceId: string;
  chamber: number;
  obstacleTitle: string;
  title: string;
  category: string;
  difficulty: string;
  status: 'CORRECT' | 'INCORRECT' | 'PENDING';
  attemptsCount: number;
}

interface MockOperatorDossier {
  student: {
    id: number;
    mockId: string;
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
    currentChamber: number;
    currentSector: string;
    posX: number;
    posY: number;
    completedChallenges: number;
    correctChallenges: number;
    incorrectChallenges: number;
    incorrectSubmissions: number;
    liveElapsedMs: number;
    isTimerRunning?: boolean;
    startedPlayingAt: string | null;
    completedGameAt: string | null;
    proctorWarningsCount: number;
    proctorLocked: boolean;
    proctorLockedAt: string | null;
    proctorLastViolation: string | null;
  } | null;
  stationMatrix: MockStationCell[];
  recentAttempts: Array<{
    id: number;
    challengeId: string;
    title: string;
    isCorrect: boolean;
    createdAt: string;
  }>;
}

const CHAMBER_LABELS: Array<{ num: number; short: string; range: string }> = [
  { num: 1, short: 'Orientation', range: '01–05' },
  { num: 2, short: 'Diagnostics', range: '06–10' },
  { num: 3, short: 'Relay Vault', range: '11–15' },
  { num: 4, short: 'Sim Core', range: '16–20' },
];

export function MockOperatorXRayModal({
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
  const [dossier, setDossier] = useState<MockOperatorDossier | null>(null);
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
      const res = await adminFetch(`/api/admin/mock/students/${studentId}/dossier`);
      if (res.ok) {
        const data = (await res.json()) as MockOperatorDossier;
        setDossier(data);
        setFetchedAtMs(Date.now());
      } else {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not load Mock Operator X-Ray dossier.');
      }
    } catch {
      notify('ERROR', 'Network error while scanning mock operator.');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify, studentId]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    void loadDossier();
  }, [loadDossier]);

  const runMockGodAction = async (action: string, extra?: Record<string, unknown>) => {
    setBusyAction(action);
    try {
      const res = await adminFetch(`/api/admin/mock/students/${studentId}/god-action`, {
        method: 'POST',
        body: JSON.stringify({ action, ...(extra || {}) }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Mock X-Ray override failed.');
        return;
      }
      notify('SUCCESS', data.message || 'Mock X-Ray override executed.');
      setConfirmReset(false);
      setConfirmFinish(false);
      await loadDossier();
      onMutated();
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

  const toggleChamberSelection = (chamber: number) => {
    if (!dossier) return;
    const chIds = dossier.stationMatrix.filter((c) => c.chamber === chamber).map((c) => c.id);
    const allSelected = chIds.every((id) => selectedSet.has(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !chIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...chIds])));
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
      const r = part.match(/^M?(\d{1,2})-M?(\d{1,2})$/);
      if (r) {
        const a = Math.max(1, Math.min(MOCK_TOTAL_CHALLENGES, Number(r[1])));
        const b = Math.max(1, Math.min(MOCK_TOTAL_CHALLENGES, Number(r[2])));
        for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
          next.add(`M${String(i).padStart(2, '0')}`);
        }
        continue;
      }
      const s = part.match(/^M?(\d{1,2})$/);
      if (s) {
        const n = Number(s[1]);
        if (n >= 1 && n <= MOCK_TOTAL_CHALLENGES) next.add(`M${String(n).padStart(2, '0')}`);
      }
    }
    setSelectedIds(dossier.stationMatrix.filter((c) => next.has(c.id)).map((c) => c.id));
    setRangeSpec('');
  };

  const runBulkStations = async (status: 'CORRECT' | 'INCORRECT' | 'PENDING') => {
    if (!selectedIds.length) return;
    await runMockGodAction('BULK_SET_STATIONS', { challengeIds: selectedIds, status });
  };

  const handleWhisper = async (e: FormEvent) => {
    e.preventDefault();
    if (!whisperText.trim()) return;
    setBusyAction('WHISPER');
    try {
      const res = await adminFetch(`/api/admin/mock/students/${studentId}/whisper`, {
        method: 'POST',
        body: JSON.stringify({
          severity: whisperSeverity,
          message: whisperText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Mock transmission failed.');
        return;
      }
      setWhisperText('');
      notify('SUCCESS', `Direct Mock transmission sent (${data.deliveredSockets} live socket).`);
    } finally {
      setBusyAction(null);
    }
  };

  const copyAccessCode = async () => {
    if (!dossier?.student.accessCode) return;
    try {
      await navigator.clipboard.writeText(`${dossier.student.mockId} / ${dossier.student.accessCode}`);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      notify('INFO', `${dossier.student.mockId} / ${dossier.student.accessCode}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#020408]/88 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Mock Operator X-Ray Inspector"
    >
      <div className="relative w-full max-w-5xl max-h-[92vh] chrono-glass rounded-2xl border border-[#FFB800]/45 modal-pop-in flex flex-col overflow-hidden shadow-[0_0_22px_rgba(0,240,255,0.22)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#FFB800]/90 to-transparent"
        />

        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.08] bg-[#020408]/95 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#FFB800]/15 border border-[#FFB800]/45 flex items-center justify-center shrink-0">
              <Crosshair className="w-5 h-5 text-[#FFB800]" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#FFB800]">
                MOCK OPERATOR X-RAY // ISOLATED PRACTICE OVERRIDE
              </div>
              <h2 className="font-display text-xl font-bold text-[#F5F8FC] truncate">
                {dossier ? `${dossier.student.fullName} · ${dossier.student.mockId}` : 'Scanning mock operator...'}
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
              className="p-2 rounded-xl text-[#B8C4D4] hover:text-white hover:bg-white/[0.06]"
              aria-label="Close Mock X-Ray"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {loading && !dossier ? (
            <div className="py-16 text-center font-mono text-sm text-[#B8C4D4]">
              Pulling Mock Arena telemetry from isolated PostgreSQL tables...
            </div>
          ) : dossier ? (
            <>
              {/* Top Telemetry Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B8C4D4]">Mock Uplink</div>
                  <div
                    className={`font-mono text-sm font-bold mt-1 ${
                      dossier.session?.connected ? 'text-[#00FF9D]' : 'text-[#FFB800]'
                    }`}
                  >
                    {dossier.session?.connected ? 'ONLINE LIVE' : dossier.session?.status || 'NOT STARTED'}
                  </div>
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B8C4D4]">Chamber &amp; Pos</div>
                  <div className="font-mono text-sm font-bold text-[#FFB800] mt-1 tabular-nums">
                    C0{dossier.progress?.currentChamber ?? 1} · ({dossier.progress?.posX ?? 0}, {dossier.progress?.posY ?? 0})
                  </div>
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B8C4D4]">Resolved</div>
                  <div className="font-mono text-sm font-bold text-[#F5F8FC] mt-1 tabular-nums">
                    {dossier.progress?.completedChallenges ?? 0}/{MOCK_TOTAL_CHALLENGES}
                  </div>
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B8C4D4]">Timing</div>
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
                                ? 'text-[#35D9FF]'
                                : 'text-[#FFB800]'
                          }`}
                        >
                          <span>{formatDurationMs(liveMs)}</span>
                          {running && <span className="w-1.5 h-1.5 rounded-full bg-[#00FF9D] animate-pulse" />}
                        </div>
                        <div className="font-mono text-[10px] text-[#B8C4D4] mt-0.5 truncate">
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
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B8C4D4]">Accuracy</div>
                  <div className="font-mono text-sm font-bold text-[#00FF9D] mt-1 tabular-nums">
                    {dossier.progress?.correctChallenges ?? 0} OK ·{' '}
                    <span className="text-[#FF2A5F]">{dossier.progress?.incorrectSubmissions ?? 0} fails</span>
                  </div>
                </div>
                <div className="chrono-glass-well rounded-xl p-3.5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B8C4D4]">Mock Code</div>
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

              {/* Proctoring Security Status Banner */}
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
                          ? 'bg-[#FF2A5F]/20 border-[#FF2A5F]/60 text-[#FF2A5F]'
                          : 'bg-[#FFB800]/18 border-[#FFB800]/50 text-[#FFB800]'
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
                          dossier.progress?.proctorLocked ? 'text-[#FF2A5F]' : 'text-[#FFB800]'
                        }`}
                      >
                        {dossier.progress?.proctorLocked
                          ? `MOCK WORKSTATION LOCKED (${dossier.progress?.proctorWarningsCount ?? PROCTOR_MAX_WARNINGS} VIOLATIONS)`
                          : `MOCK PROCTORING WARNINGS: ${dossier.progress?.proctorWarningsCount ?? 0}/${PROCTOR_MAX_WARNINGS}`}
                      </div>
                      <div className="text-xs text-[#F5F8FC] mt-0.5">
                        Last violation: {dossier.progress?.proctorLastViolation || 'Fullscreen exit / tab switch'}
                        {dossier.progress?.proctorLockedAt && (
                          <span className="font-mono text-[11px] text-[#B8C4D4] ml-2">
                            · Locked at {new Date(dossier.progress.proctorLockedAt).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => runMockGodAction('UNLOCK_PROCTOR')}
                    className="px-4 py-2 rounded-lg bg-[#00FF9D] text-[#020408] font-mono text-xs font-bold hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 shadow-[0_0_22px_rgba(0,240,255,0.22)]"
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

              {/* Intervention Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Chamber Warp */}
                <div className="lg:col-span-6 chrono-glass-well rounded-xl p-4 space-y-2.5">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFB800] flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Live Chamber Teleport (Instant SSE Sync)</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {CHAMBER_LABELS.map((ch) => {
                      const isCurrent = (dossier.progress?.currentChamber ?? 1) === ch.num;
                      return (
                        <button
                          key={ch.num}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => runMockGodAction('TELEPORT_CHAMBER', { chamber: ch.num })}
                          className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold transition-all whitespace-nowrap disabled:opacity-50 ${
                            isCurrent
                              ? 'bg-[#FFB800] text-[#020408]'
                              : 'bg-white/[0.04] border border-white/[0.12] text-[#F5F8FC] hover:border-[#FFB800] hover:text-[#FFB800]'
                          }`}
                        >
                          C0{ch.num} · {ch.short}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Session & Account Overrides */}
                <div className="lg:col-span-6 chrono-glass-well rounded-xl p-4 space-y-2.5">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FF2A5F] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Mock Session &amp; Run Overrides</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runMockGodAction('FORCE_SYNC')}
                      className="px-3 py-1.5 rounded-lg bg-[#00F0FF]/12 border border-[#00F0FF]/45 text-[#35D9FF] hover:bg-[#35D9FF]/24 text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>SSE Sync</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runMockGodAction('FORCE_KICK')}
                      className="px-3 py-1.5 rounded-lg bg-[#FFB800]/12 border border-[#FFB800]/55 text-[#FFB800] hover:bg-[#FFB800]/24 text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>{busyAction === 'FORCE_KICK' ? 'Kicking...' : 'Force Kick'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runMockGodAction('TOGGLE_ACTIVE', { isActive: !dossier.student.isActive })}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 ${
                        dossier.student.isActive
                          ? 'bg-[#FF2A5F]/12 border-[#FF2A5F]/55 text-[#FF2A5F] hover:bg-[#FF2A5F]/24'
                          : 'bg-[#00FF9D]/14 border-[#00FF9D]/55 text-[#00FF9D] hover:brightness-110/24'
                      }`}
                    >
                      {dossier.student.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      <span>{dossier.student.isActive ? 'Freeze' : 'Unfreeze'}</span>
                    </button>

                    {!confirmReset ? (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => {
                          setConfirmReset(true);
                          setConfirmFinish(false);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FF2A5F]/12 border border-[#FF2A5F]/55 text-[#FF2A5F] hover:bg-[#FF2A5F]/24 text-xs font-mono font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Wipe to M01</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => runMockGodAction('RESET_PROGRESS')}
                          className="px-3 py-1.5 rounded-lg bg-[#FF2A5F] text-white text-xs font-mono font-bold whitespace-nowrap disabled:opacity-50"
                        >
                          {busyAction === 'RESET_PROGRESS' ? 'Wiping...' : 'Confirm Wipe'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] text-xs font-mono text-[#F5F8FC]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Tactical Mock Macros Strip */}
              <div className="chrono-glass-well rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 border border-[#FFB800]/25">
                <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFB800] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Mock Tactical Macros</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => runMockGodAction('CLEAR_WRONG_ATTEMPTS')}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.14] hover:border-[#00FF9D] hover:text-[#00FF9D] text-xs font-mono font-bold text-[#F5F8FC] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                  >
                    <Eraser className="w-3.5 h-3.5 text-[#00FF9D]" />
                    <span>Clear Wrong Tries ({dossier.progress?.incorrectSubmissions ?? 0})</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => runMockGodAction('UNLOCK_CUTSCENES')}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.14] hover:border-[#FFB800] hover:text-[#FFB800] text-xs font-mono font-bold text-[#F5F8FC] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                  >
                    <Film className="w-3.5 h-3.5 text-[#FFB800]" />
                    <span>Unlock Intro (MCS01)</span>
                  </button>

                  {!confirmFinish ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => {
                        setConfirmFinish(true);
                        setConfirmReset(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#00F0FF]/14 border border-[#00F0FF]/55 hover:bg-[#35D9FF]/26 text-xs font-mono font-bold text-[#F5F8FC] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                    >
                      <Award className="w-3.5 h-3.5 text-[#35D9FF]" />
                      <span>Instant {MOCK_TOTAL_CHALLENGES}/{MOCK_TOTAL_CHALLENGES} Finish</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runMockGodAction('INSTANT_FINISH')}
                        className="px-3 py-1.5 rounded-lg bg-[#00FF9D] text-[#020408] text-xs font-mono font-bold whitespace-nowrap disabled:opacity-50"
                      >
                        {busyAction === 'INSTANT_FINISH' ? 'Finalizing...' : `Confirm ${MOCK_TOTAL_CHALLENGES}/${MOCK_TOTAL_CHALLENGES} Finish`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmFinish(false)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] text-xs font-mono text-[#F5F8FC]"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Direct Whisper to This Mock Student */}
              <form onSubmit={handleWhisper} className="chrono-glass-well rounded-xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Radio className="w-4 h-4 text-[#FFB800] shrink-0" />
                  <select
                    value={whisperSeverity}
                    onChange={(e) => setWhisperSeverity(e.target.value as 'INFO' | 'ALERT' | 'OVERRIDE' | 'ECHO_GLITCH')}
                    className="px-2.5 py-2 rounded-lg bg-[#020408] border border-white/[0.12] text-xs font-mono text-white"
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
                    placeholder={`Direct live transmission to ${dossier.student.mockId}...`}
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-[#020408] border border-white/[0.12] text-xs text-white placeholder:text-[#B8C4D4] focus:outline-none focus:border-[#FFB800]"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null || !whisperText.trim()}
                    className="px-4 py-2 rounded-lg bg-[#FFB800] hover:bg-[#FFB800] text-[#020408] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Transmit</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#B8C4D4] mr-1">Quick Presets:</span>
                  {[
                    { sev: 'INFO' as const, label: 'Invigilator Coming', text: 'Stay seated — an invigilator is coming over to assist your mock workstation.' },
                    { sev: 'ALERT' as const, label: 'Final 5 Min', text: 'Mock Arena Notice: Final stretch! Complete your remaining stations up to M20.' },
                    { sev: 'OVERRIDE' as const, label: 'Stations Synced', text: 'Admin synced your Mock Arena station records. Continue your practice run.' },
                    { sev: 'ECHO_GLITCH' as const, label: 'ECHO Taunt', text: 'ECHO SIMULATION OVERRIDE: Mock Arena difficulty spike active. Prove your readiness.' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setWhisperSeverity(preset.sev);
                        setWhisperText(preset.text);
                      }}
                      className="px-2 py-1 rounded bg-white/[0.04] border border-white/[0.09] hover:border-[#FFB800]/60 hover:text-[#FFB800] font-mono text-[10px] text-[#B8C4D4] transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </form>

              {/* 20-Station Interactive Bulk Matrix */}
              <div className="chrono-glass-well rounded-xl p-4 space-y-3.5 border border-[#FFB800]/25">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#F5F8FC]">
                      {MOCK_TOTAL_CHALLENGES}-Station Mock Neural Matrix · Bulk Override
                    </div>
                    <div className="text-[11px] text-[#B8C4D4] mt-0.5">
                      Click to toggle cells · Hold <kbd className="chrono-kbd">Shift</kbd> + Click for range · Mark selected Correct, Incorrect, or Pending in 1 shot.
                    </div>
                  </div>
                  <div className="flex items-center gap-3.5 text-[11px] font-mono text-[#B8C4D4]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#00FF9D]" /> Correct ({dossier.progress?.correctChallenges ?? 0})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#FF2A5F]" /> Incorrect ({dossier.progress?.incorrectChallenges ?? 0})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-white/[0.15]" /> Pending ({MOCK_TOTAL_CHALLENGES - (dossier.progress?.completedChallenges ?? 0)})
                    </span>
                  </div>
                </div>

                {/* One-Click Bulk Selector Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CHAMBER_LABELS.map((ch) => {
                      const chIds = dossier.stationMatrix.filter((c) => c.chamber === ch.num).map((c) => c.id);
                      const allIn = chIds.length > 0 && chIds.every((id) => selectedSet.has(id));
                      return (
                        <button
                          key={ch.num}
                          type="button"
                          onClick={() => toggleChamberSelection(ch.num)}
                          className={`px-2.5 py-1 rounded-md border font-mono text-[10px] font-bold transition-all ${
                            allIn
                              ? 'bg-[#FFB800] text-[#020408] border-[#FFB800]'
                              : 'bg-white/[0.04] border-white/[0.1] text-[#35D9FF] hover:border-[#FFB800]/70 hover:text-[#FFB800]'
                          }`}
                        >
                          C{ch.num} ({ch.range})
                        </button>
                      );
                    })}
                    <span className="h-4 w-px bg-white/[0.1] mx-0.5 hidden sm:inline-block" />
                    {(
                      [
                        ['ALL', `All ${MOCK_TOTAL_CHALLENGES}`],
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
                        className="px-2 py-1 rounded-md bg-white/[0.03] border border-white/[0.09] hover:border-[#FFB800]/60 hover:text-white font-mono text-[10px] text-[#B8C4D4] transition-colors"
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
                      placeholder="Range: 1-5, 14"
                      className="w-32 px-2.5 py-1 rounded-md bg-[#020408] border border-white/[0.12] font-mono text-[11px] text-white placeholder:text-[#B8C4D4] focus:outline-none focus:border-[#FFB800]"
                    />
                    <button
                      type="button"
                      onClick={applyRangeSpec}
                      disabled={!rangeSpec.trim()}
                      className="px-2.5 py-1 rounded-md bg-[#FFB800]/18 border border-[#FFB800]/50 text-[#FFB800] hover:bg-[#FFB800] hover:text-[#020408] font-mono text-[10px] font-bold disabled:opacity-40 transition-colors"
                    >
                      Select
                    </button>
                  </div>
                </div>

                {/* 20-Cell Matrix Grid (4 rows x 5 cols by chamber or 10 cols on desktop) */}
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 select-none">
                  {dossier.stationMatrix.map((cell, idx) => {
                    const isSelected = selectedSet.has(cell.id);
                    const colorCls =
                      cell.status === 'CORRECT'
                        ? 'bg-[#00FF9D]/20 border-[#00FF9D]/65 text-[#00FF9D]'
                        : cell.status === 'INCORRECT'
                          ? 'bg-[#FF2A5F]/22 border-[#FF2A5F]/75 text-[#FF2A5F]'
                          : 'bg-white/[0.03] border-white/[0.1] text-[#B8C4D4] hover:border-[#FFB800]/70 hover:text-[#FFB800]';
                    return (
                      <button
                        key={cell.id}
                        type="button"
                        onClick={(e) => handleCellClick(idx, cell.id, e.shiftKey)}
                        title={`${cell.id} (Src: ${cell.sourceId}): ${cell.title} [Chamber ${cell.chamber} · ${cell.status}]`}
                        className={`relative h-10 rounded-lg border font-mono text-xs font-bold transition-all flex flex-col items-center justify-center ${colorCls} ${
                          isSelected
                            ? 'ring-2 ring-[#FFB800] ring-offset-1 ring-offset-[#020408] scale-105 z-10 brightness-125'
                            : ''
                        }`}
                      >
                        <span>{cell.id}</span>
                        <span className="text-[9px] opacity-70 font-normal">C0{cell.chamber}</span>
                        {isSelected && (
                          <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#FFB800] " />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Bulk / Single Action Bar */}
                {selectedIds.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[#FFB800]/25 bg-[#020408]/90 -mx-4 -mb-4 px-4 py-3.5 rounded-b-xl flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      {singleSelectedStation ? (
                        <>
                          <div className="font-mono text-xs text-[#FFB800] font-bold">
                            {singleSelectedStation.id} (Src {singleSelectedStation.sourceId}) · Chamber 0
                            {singleSelectedStation.chamber} · {singleSelectedStation.category} ·{' '}
                            <span className="text-white">{singleSelectedStation.status}</span>
                          </div>
                          <div className="text-sm font-semibold text-white truncate">{singleSelectedStation.title}</div>
                        </>
                      ) : (
                        <>
                          <div className="font-mono text-xs text-[#FFB800] font-bold uppercase tracking-wider">
                            {selectedIds.length} MOCK STATIONS SELECTED FOR BULK OVERRIDE
                          </div>
                          <div className="font-mono text-[11px] text-[#B8C4D4] truncate max-w-md">
                            {selectedIds.join(', ')}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runBulkStations('CORRECT')}
                        className="px-3.5 py-2 rounded-lg bg-[#00FF9D] text-[#020408] font-mono text-xs font-bold hover:brightness-110 inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors shadow-[0_0_22px_rgba(0,240,255,0.22)]"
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
                        className="px-3.5 py-2 rounded-lg bg-[#FF2A5F] text-[#F5F8FC] font-mono text-xs font-bold hover:bg-[#FF2A5F] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors shadow-[0_0_24px_rgba(255,42,95,0.3)]"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Mark Incorrect ({selectedIds.length})</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runBulkStations('PENDING')}
                        className="px-3 py-2 rounded-lg bg-white/[0.06] border border-white/[0.16] hover:border-[#FFB800] text-[#F5F8FC] hover:text-[#FFB800] font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Pending</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="p-2 rounded-lg text-[#B8C4D4] hover:text-white hover:bg-white/[0.08]"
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
                <div className="px-4 py-2.5 border-b border-white/[0.08] font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#B8C4D4]">
                  Recent Mock Attempt Telemetry ({dossier.recentAttempts.length})
                </div>
                {dossier.recentAttempts.length === 0 ? (
                  <div className="p-4 text-xs font-mono text-[#B8C4D4]">No mock submissions recorded yet.</div>
                ) : (
                  <div className="divide-y divide-white/[0.05] max-h-48 overflow-y-auto">
                    {dossier.recentAttempts.map((a) => (
                      <div key={a.id} className="px-4 py-2 flex items-center justify-between gap-3 text-xs font-mono">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={a.isCorrect ? 'text-[#00FF9D] font-bold' : 'text-[#FF2A5F] font-bold'}>
                            {a.isCorrect ? 'PASS' : 'FAIL'}
                          </span>
                          <span className="text-[#FFB800]">{a.challengeId}</span>
                          <span className="text-[#35D9FF] truncate">{a.title}</span>
                        </div>
                        <span className="text-[#B8C4D4] shrink-0 tabular-nums">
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
