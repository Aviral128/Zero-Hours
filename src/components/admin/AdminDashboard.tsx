import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FlaskConical,
  Info,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../lib/firebase.ts';
import { formatDurationMs } from '../student/TitleAndAuthScreens.tsx';
import {
  DEFAULT_BATCH_DURATION_MINUTES,
  MAX_COMPETITION_BATCHES,
  MAX_TOTAL_STUDENTS,
  MOCK_TOTAL_CHALLENGES,
  PROCTOR_MAX_WARNINGS,
  QUALIFIERS_PER_BATCH,
  TOTAL_CHALLENGES,
  type SystemModeSnapshot,
} from '../../shared/types.ts';
import { GodModeCommandDeck, OperatorXRayModal } from './GodModeCommandDeck.tsx';
import { AdminTeamPanel } from './AdminTeamPanel.tsx';
import { QuestionStudioPanel } from './QuestionStudioPanel.tsx';
import { QuestionSetsBankPanel } from './QuestionSetsBankPanel.tsx';
import { MockArenaPanel } from './MockArenaPanel.tsx';
import { LiveLeaderboardPanel } from './LiveLeaderboardPanel.tsx';
import {
  ProctorAlertsPanel,
  type BulkProctorClearPayload,
  type ProctorReportsPayload,
} from './ProctorAlertsPanel.tsx';
import { ChronosphereLogo } from '../shared/ChronosphereLogo.tsx';
import { DeveloperFooter } from '../shared/DeveloperFooter.tsx';
import { soundEngine } from '../../audio/soundEngine.ts';
import { IMAGE_ASSETS } from '../../shared/imageAssets.ts';
import { useGameStore } from '../../store/gameStore.ts';

type AdminTab = 'OVERVIEW' | 'LEADERBOARD' | 'ROOT_OPS' | 'MOCK_ARENA' | 'QUESTION_BANK' | 'QUESTION_STUDIO' | 'BATCHES' | 'STUDENTS' | 'MONITOR' | 'RESULTS' | 'PROCTOR_ALERTS' | 'INCIDENTS' | 'ADMIN_TEAM';

interface AdminProfile {
  id?: number;
  username?: string | null;
  email: string;
  displayName: string;
  role: string;
  specialOps?: boolean;
}

interface BatchRow {
  id: number;
  batchCode: string;
  name: string;
  status: string;
  questionSet?: number;
  durationMinutes: number;
  studentCount: number;
  startedAt: string | null;
  deadlineAt: string | null;
  closedAt: string | null;
}

interface StudentRow {
  id: number;
  competitionId: string;
  fullName: string;
  className: string;
  section: string;
  batchId: number | null;
  isActive: boolean;
  batchCode?: string | null;
  batchName?: string | null;
  accessCode?: string | null;
  sessionStatus?: string;
  online?: boolean;
  completedChallenges?: number;
  correctChallenges?: number;
  incorrectChallenges?: number;
  elapsedMs?: number;
  isTimerRunning?: boolean;
  startedPlayingAt?: string | null;
  completedGameAt?: string | null;
}

interface MonitorRow {
  studentId: number;
  competitionId: string;
  fullName: string;
  className: string;
  section: string;
  batchId: number | null;
  batchCode?: string | null;
  accessCode?: string | null;
  sessionStatus: string;
  connectionState: string;
  lastHeartbeatAt: string | null;
  currentChapter: number;
  currentSector: string;
  completedChallenges: number;
  correctChallenges: number;
  incorrectChallenges: number;
  totalChallenges: number;
  elapsedMs?: number;
  isTimerRunning?: boolean;
  startedPlayingAt?: string | null;
  completedGameAt?: string | null;
  proctorWarningsCount: number;
  proctorLocked: boolean;
  proctorLockedAt: string | null;
  proctorLastViolation: string | null;
}

interface ResultRow {
  studentId: number;
  competitionId: string;
  fullName: string;
  className: string;
  section: string;
  batchId: number;
  batchCode?: string | null;
  completedChallenges: number;
  correctChallenges: number;
  incorrectChallenges: number;
  officialElapsedMs: number;
  incorrectSubmissions: number;
  rankPosition: number | null;
  batchRank?: number | null;
  qualified: boolean;
  isValidCompletion: boolean;
}

interface BatchPerformanceRow {
  batchId: number;
  batchCode: string;
  batchName: string;
  batchStatus: string;
  isPreviousBatch: boolean;
  startedAt: string | null;
  closedAt: string | null;
  className: string;
  section: string;
  groupLabel: string;
  totalStudents: number;
  participatedCount: number;
  completedCount: number;
  avgScore: number | null;
  avgResolved: number | null;
  avgAccuracyPct: number | null;
  avgTimeMs: number | null;
  fastestTimeMs: number | null;
}

const SAMPLE_ROSTER_CSV = `competition_id,full_name,class,section
MVA-CS-2001,Siddharth Verma,9,A
MVA-CS-2002,Nandini Tiwari,10,B
MVA-CS-2003,Pranav Dubey,11,A
MVA-CS-2004,Kavya Rathore,10,A
MVA-CS-2005,Arjun Malhotra,9,C`;

function formatHeartbeatAge(iso: string | null, nowMs: number): string {
  if (!iso) return 'No signal';
  const sec = Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 1000));
  if (sec < 60) return `${sec}s ago`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

export function AdminDashboard({ onReturnHome }: { onReturnHome?: () => void }) {
  const [user, setUser] = useState<User | null>(null);
  const [localToken, setLocalToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);

  // Username/password login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  const [tab, setTab] = useState<AdminTab>('OVERVIEW');
  const [toasts, setToasts] = useState<
    Array<{ id: string; kind: 'INFO' | 'SUCCESS' | 'ERROR'; text: string; ts: string }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [liveLeaderboardSignal, setLiveLeaderboardSignal] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Data slices
  const [systemMode, setSystemMode] = useState<SystemModeSnapshot>({
    mode: 'REAL',
    updatedAt: null,
    realChallengeCount: TOTAL_CHALLENGES,
    mockChallengeCount: MOCK_TOTAL_CHALLENGES,
  });

  const latestModeTsRef = useRef<number>(0);

  const applySystemMode = useCallback((next: SystemModeSnapshot, force = false) => {
    const nextMs = next.updatedAt ? Date.parse(next.updatedAt) : NaN;
    if (!force && Number.isFinite(nextMs) && latestModeTsRef.current > 0 && nextMs < latestModeTsRef.current) {
      return;
    }
    if (Number.isFinite(nextMs)) {
      latestModeTsRef.current = Math.max(latestModeTsRef.current, nextMs);
    }
    setSystemMode(next);
    if (next.mode === 'MOCK' || next.mode === 'REAL') {
      useGameStore.getState().setActiveMode(next.mode, false);
    }
  }, []);
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [batchesList, setBatchesList] = useState<BatchRow[]>([]);
  const [studentsList, setStudentsList] = useState<StudentRow[]>([]);
  const [monitorList, setMonitorList] = useState<MonitorRow[]>([]);
  const [timingSyncedAtMs, setTimingSyncedAtMs] = useState(() => Date.now());
  const [resultsData, setResultsData] = useState<{
    results: ResultRow[];
    qualifierTarget: number;
    qualifiersPerBatch?: number;
    qualifiedCount?: number;
    totalValidCompletions: number;
    shortageCount: number;
  } | null>(null);
  const [incidents, setIncidents] = useState<Array<Record<string, unknown>>>([]);
  const [incidentFilter, setIncidentFilter] = useState<'ALL' | 'OPEN' | 'AUTO' | 'MANUAL'>('ALL');
  const [proctorReports, setProctorReports] = useState<ProctorReportsPayload>({
    locked: [],
    warnings: [],
    history: [],
    counts: {
      lockedTotal: 0,
      warningsTotal: 0,
      officialLocked: 0,
      mockLocked: 0,
      officialWarnings: 0,
      mockWarnings: 0,
    },
  });
  const [proctorBusyKey, setProctorBusyKey] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [batchPerformance, setBatchPerformance] = useState<BatchPerformanceRow[]>([]);
  const [perfScope, setPerfScope] = useState<'PREVIOUS' | 'ALL'>('ALL');
  const [perfBatchFilter, setPerfBatchFilter] = useState('');
  const [perfClassFilter, setPerfClassFilter] = useState('');
  const [perfSort, setPerfSort] = useState<'BATCH' | 'SCORE' | 'TIME'>('BATCH');

  // Access code visibility & copy state
  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});
  const [revealAllCodes, setRevealAllCodes] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Batch controls & confirmation state
  const [showCreateBatch, setShowCreateBatch] = useState(false);
  const [newBatchCode, setNewBatchCode] = useState('BATCH-ALPHA');
  const [newBatchName, setNewBatchName] = useState('Competition Batch — 3 Hours (Classes 9–11)');
  const [newBatchDuration, setNewBatchDuration] = useState(DEFAULT_BATCH_DURATION_MINUTES);
  const [newBatchQuestionSet, setNewBatchQuestionSet] = useState(1);
  const [confirmCloseBatchId, setConfirmCloseBatchId] = useState<number | null>(null);
  const [busyBatchId, setBusyBatchId] = useState<number | null>(null);

  // Recovery quick-banner state
  const [recoveredCard, setRecoveredCard] = useState<{
    competitionId: string;
    fullName: string;
    accessCode: string | null;
    message: string;
  } | null>(null);
  const [recoveringId, setRecoveringId] = useState<number | null>(null);
  const [unlockingProctorId, setUnlockingProctorId] = useState<number | null>(null);
  const [quickRecoverySearch, setQuickRecoverySearch] = useState('');

  // Filters
  const [studentSearch, setStudentSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [monitorFilter, setMonitorFilter] = useState<'ALL' | 'ONLINE' | 'LOCKED' | 'NEEDS_RECOVERY' | 'COMPLETED'>('ALL');
  const [monitorSearch, setMonitorSearch] = useState('');

  // CSV Import & CSV Remove collapsibles
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [importBatchId, setImportBatchId] = useState<string>('');
  const [csvText, setCsvText] = useState('');
  const [showCsvRemove, setShowCsvRemove] = useState(false);
  const [removeCsvText, setRemoveCsvText] = useState('');
  const [removeCsvFileName, setRemoveCsvFileName] = useState<string | null>(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState<{
    mode: 'SELECTED' | 'CSV';
    studentIds: number[];
    competitionIds: string[];
    previewLabels: string[];
    notFoundCount?: number;
  } | null>(null);
  const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);

  // Add / Edit Student modal state
  const [studentModalMode, setStudentModalMode] = useState<'ADD' | 'EDIT' | null>(null);
  const [editingStudentId, setEditingStudentId] = useState<number | null>(null);
  const [formCompetitionId, setFormCompetitionId] = useState('');
  const [formFullName, setFormFullName] = useState('');
  const [formClassName, setFormClassName] = useState('10');
  const [formSection, setFormSection] = useState('A');
  const [formBatchId, setFormBatchId] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [formAccessCode, setFormAccessCode] = useState('');
  const [studentFormError, setStudentFormError] = useState<string | null>(null);
  const [studentFormBusy, setStudentFormBusy] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<StudentRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Incident form
  const [incidentCategory, setIncidentCategory] = useState('WORKSTATION');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [incidentBusy, setIncidentBusy] = useState(false);

  // Secondary Admin Password form
  const [pwTargetUsername, setPwTargetUsername] = useState('');
  const [pwNewValue, setPwNewValue] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  // Operator X-Ray modal target
  const [xrayStudentId, setXrayStudentId] = useState<number | null>(null);

  // Super Admin inline access code editing
  const [inlineCodeEditId, setInlineCodeEditId] = useState<number | null>(null);
  const [inlineCodeDraft, setInlineCodeDraft] = useState('');
  const [inlineCodeBusy, setInlineCodeBusy] = useState(false);

  // Super Admin bulk roster power controls
  const [bulkActionBusy, setBulkActionBusy] = useState(false);
  const [proctorBulkBusy, setProctorBulkBusy] = useState(false);
  const [exportingCsv, setExportingCsv] = useState<'RESULTS' | 'MONITOR' | null>(null);
  const [bulkBatchTargetId, setBulkBatchTargetId] = useState('');
  const [showBulkCodePanel, setShowBulkCodePanel] = useState(false);
  const [bulkCodeMode, setBulkCodeMode] = useState<'PATTERN' | 'EXACT'>('PATTERN');
  const [bulkCodePrefix, setBulkCodePrefix] = useState('MVA25');
  const [bulkCodeStart, setBulkCodeStart] = useState(101);
  const [bulkCodeExact, setBulkCodeExact] = useState('');

  // S Admin edit batch modal
  const [editingBatch, setEditingBatch] = useState<BatchRow | null>(null);
  const [editBatchCode, setEditBatchCode] = useState('');
  const [editBatchName, setEditBatchName] = useState('');
  const [editBatchDuration, setEditBatchDuration] = useState(DEFAULT_BATCH_DURATION_MINUTES);
  const [editBatchQuestionSet, setEditBatchQuestionSet] = useState(1);
  const [editBatchBusy, setEditBatchBusy] = useState(false);
  const [editBatchError, setEditBatchError] = useState<string | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((kind: 'INFO' | 'SUCCESS' | 'ERROR', text: string) => {
    const id = `adm_toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setToasts((prev) => [...prev.slice(-3), { id, kind, text, ts }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  // 1-second live tick for batch countdowns & heartbeat age
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const isAuthenticated = Boolean(localToken || user);
  const pollAbortRef = useRef<AbortController | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const idleWarnedRef = useRef<boolean>(false);
  const localTokenRef = useRef<string | null>(null);
  localTokenRef.current = localToken;

  const ADMIN_IDLE_TIMEOUT_MS = 5 * 60 * 1000;
  const ADMIN_IDLE_WARN_MS = 4 * 60 * 1000;

  const getBearerToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    if (localToken && localToken.trim()) return localToken.trim();
    if (user) {
      const idTok = await user.getIdToken(forceRefresh);
      return idTok.trim();
    }
    return null;
  }, [localToken, user]);

  const adminFetch = useCallback(
    async (url: string, options?: RequestInit, forceRefreshToken = false): Promise<Response> => {
      const bearer = await getBearerToken(forceRefreshToken);
      if (!bearer) throw new Error('Not signed in');
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
          ...(options?.headers || {}),
        },
      });
      if (res.status === 401 && !localToken && user && !forceRefreshToken) {
        const refreshed = (await user.getIdToken(true)).trim();
        if (refreshed && refreshed !== bearer) {
          return fetch(url, {
            ...options,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${refreshed}`,
              ...(options?.headers || {}),
            },
          });
        }
      }
      if (res.status === 401 && localToken) {
        let message = 'Session ended or automatically logged out due to inactivity. Please sign in again.';
        try {
          const errClone = await res.clone().json();
          if (errClone && typeof errClone.error === 'string' && errClone.error.trim()) {
            message = errClone.error;
          }
        } catch {
          // ignore non-JSON 401 body
        }
        pollAbortRef.current?.abort();
        setLocalToken(null);
        setAdminProfile(null);
        setOverview(null);
        setAuthError(message);
      }
      return res;
    },
    [getBearerToken, localToken, user]
  );

  const loadAll = useCallback(
    async (isBackgroundPoll = false) => {
      if (!isAuthenticated) return;
      pollAbortRef.current?.abort();
      const controller = new AbortController();
      pollAbortRef.current = controller;
      const { signal } = controller;
      const pollHeaders: Record<string, string> = isBackgroundPoll
        ? { 'X-Admin-Background-Poll': '1' }
        : {};

      setLoading(true);
      setAuthError(null);
      try {
        const meRes = await adminFetch('/api/admin/me', { signal, headers: pollHeaders });
        if (signal.aborted) return;
        const meData = await meRes.json();
        if (!meRes.ok) {
          if (meRes.status === 401 || meRes.status === 403) {
            if (localToken) {
              setLocalToken(null);
              setAdminProfile(null);
            }
            setAuthError(meData.error || 'Administrator access denied.');
          } else if (!isBackgroundPoll) {
            setAuthError(meData.error || 'Temporary server error checking session. Please refresh.');
          }
          setLoading(false);
          return;
        }
        setAdminProfile(meData.admin);

        const [ovRes, bRes, sRes, mRes, rRes, incRes, procRes, audRes, perfRes, modeRes] = await Promise.all([
          adminFetch('/api/admin/overview', { signal, headers: pollHeaders }),
          adminFetch('/api/admin/batches', { signal, headers: pollHeaders }),
          adminFetch(
            `/api/admin/students?className=${encodeURIComponent(classFilter)}&batchId=${encodeURIComponent(batchFilter)}`,
            { signal, headers: pollHeaders }
          ),
          adminFetch(`/api/admin/monitor?batchId=${encodeURIComponent(batchFilter)}`, {
            signal,
            headers: pollHeaders,
          }),
          adminFetch(
            `/api/admin/results?className=${encodeURIComponent(classFilter)}&batchId=${encodeURIComponent(batchFilter)}`,
            { signal, headers: pollHeaders }
          ),
          adminFetch('/api/admin/incidents', { signal, headers: pollHeaders }),
          adminFetch('/api/admin/proctor-reports', { signal, headers: pollHeaders }),
          adminFetch('/api/admin/audit-logs', { signal, headers: pollHeaders }),
          adminFetch('/api/admin/batch-performance', { signal, headers: pollHeaders }),
          adminFetch('/api/admin/system/mode', { signal, headers: pollHeaders }),
        ]);
        if (signal.aborted) return;

        if (ovRes.ok) setOverview(await ovRes.json());
        if (bRes.ok) {
          const bd = await bRes.json();
          const rows: BatchRow[] = bd.batches || [];
          setBatchesList(rows);
          if (!importBatchId && rows.length) {
            setImportBatchId(String(rows[0].id));
          }
        }
        if (sRes.ok) {
          const nextStudents: StudentRow[] = (await sRes.json()).students || [];
          setStudentsList(nextStudents);
          setTimingSyncedAtMs(Date.now());
          const validIds = new Set(nextStudents.map((st) => st.id));
          setSelectedStudentIds((prev) => prev.filter((id) => validIds.has(id)));
        }
        if (mRes.ok) {
          setMonitorList((await mRes.json()).participants || []);
          setTimingSyncedAtMs(Date.now());
        }
        if (rRes.ok) setResultsData(await rRes.json());
        if (incRes.ok) setIncidents((await incRes.json()).incidents || []);
        if (procRes.ok) setProctorReports(await procRes.json());
        if (audRes.ok) setAuditLogs((await audRes.json()).logs || []);
        if (perfRes.ok) setBatchPerformance((await perfRes.json()).groups || []);
        if (modeRes.ok) applySystemMode(await modeRes.json());
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setAuthError('Failed to synchronize administrator console.');
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [adminFetch, applySystemMode, batchFilter, classFilter, importBatchId, isAuthenticated, localToken]
  );

  useEffect(() => {
    if (isAuthenticated) {
      loadAll(false);
      const poll = window.setInterval(() => {
        void loadAll(true);
      }, 10_000);
      return () => {
        window.clearInterval(poll);
        pollAbortRef.current?.abort();
      };
    }
    return () => {
      pollAbortRef.current?.abort();
    };
  }, [isAuthenticated, loadAll]);

  // Global real-time SSE listener for instant Proctoring Alerts (fullscreen exit / minimize / tab switch)
  useEffect(() => {
    if (!isAuthenticated || !adminProfile) return;
    let cancelled = false;
    let controller: AbortController | null = null;
    let retryTimer: number | null = null;
    let leaderboardDebounceTimer: number | null = null;

    const triggerLeaderboardSync = () => {
      if (leaderboardDebounceTimer !== null) {
        window.clearTimeout(leaderboardDebounceTimer);
      }
      leaderboardDebounceTimer = window.setTimeout(() => {
        leaderboardDebounceTimer = null;
        if (!cancelled) {
          setLiveLeaderboardSignal((n) => n + 1);
        }
      }, 250);
    };

    const connectAdminAlerts = async () => {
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
          if (!cancelled) retryTimer = window.setTimeout(connectAdminAlerts, 5000);
          return;
        }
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
            if (eventName === 'student:proctor_alert' && dataLines.length > 0) {
              try {
                const p = JSON.parse(dataLines.join('\n')) as {
                  fullName?: string;
                  competitionId?: string;
                  warningsCount?: number;
                  locked?: boolean;
                  summary?: string;
                  reasonLabel?: string;
                  reason?: string;
                };
                soundEngine.playReject();
                const who = `${p.fullName || 'Student'} (${p.competitionId || ''})`;
                const why = p.summary || p.reasonLabel || p.reason || 'Focus / Fullscreen violation';
                if (p.locked) {
                  notify(
                    'ERROR',
                    `WORKSTATION LOCKED: ${who} — ${why}. Admin unlock required!`
                  );
                } else {
                  notify(
                    'ERROR',
                    `PROCTORING WARNING ${p.warningsCount ?? 1}/${PROCTOR_MAX_WARNINGS}: ${who} — ${why}`
                  );
                }
                void loadAll(true);
                triggerLeaderboardSync();
              } catch {
                // ignore malformed alert
              }
            } else if (eventName === 'student:proctor_unlocked' && dataLines.length > 0) {
              try {
                const p = JSON.parse(dataLines.join('\n')) as {
                  fullName?: string;
                  competitionId?: string;
                  unlockedBy?: string;
                };
                notify(
                  'INFO',
                  `Workstation unlocked for ${p.fullName || p.competitionId || 'operator'} by ${p.unlockedBy || 'Admin'}.`
                );
                void loadAll(true);
                triggerLeaderboardSync();
              } catch {
                // ignore
              }
            } else if (eventName === 'mock:proctor_alert' && dataLines.length > 0) {
              try {
                const p = JSON.parse(dataLines.join('\n')) as {
                  fullName?: string;
                  mockId?: string;
                  competitionId?: string;
                  warningsCount?: number;
                  locked?: boolean;
                  summary?: string;
                };
                soundEngine.playReject();
                const idTag = p.mockId || p.competitionId || '';
                const who = `${p.fullName || 'Mock Operator'}${idTag ? ` (${idTag})` : ''}`;
                notify(
                  'ERROR',
                  p.locked
                    ? `MOCK LOCKED: ${who} — ${p.summary || 'Exceeded proctoring warnings'}. Unlock in Warnings & Locked.`
                    : `MOCK WARNING ${p.warningsCount ?? 1}/${PROCTOR_MAX_WARNINGS}: ${who} — ${p.summary || 'Focus / Fullscreen violation'}`
                );
                void loadAll(true);
                triggerLeaderboardSync();
              } catch {
                // ignore
              }
            } else if (eventName === 'admin:incident_logged' && dataLines.length > 0) {
              try {
                const p = JSON.parse(dataLines.join('\n')) as {
                  category?: string;
                  description?: string;
                  autoReported?: boolean;
                };
                notify(
                  'INFO',
                  `${p.autoReported ? 'Auto-reported' : 'Logged'} tech incident [${p.category || 'TECH'}]: ${String(p.description || '').slice(0, 95)}`
                );
                void loadAll(true);
              } catch {
                // ignore
              }
            } else if (eventName === 'system:mode_changed' && dataLines.length > 0) {
              try {
                const snap = JSON.parse(dataLines.join('\n')) as SystemModeSnapshot;
                if (snap?.mode === 'MOCK' || snap?.mode === 'REAL') {
                  applySystemMode(snap, true);
                  notify(
                    'INFO',
                    snap.mode === 'MOCK'
                      ? `Global Edition switched to MOCK PRACTICE (${MOCK_TOTAL_CHALLENGES} Q).`
                      : 'Global Edition switched to OFFICIAL REAL (100 Q).'
                  );
                  triggerLeaderboardSync();
                }
              } catch {
                // ignore
              }
            } else if (eventName === 'proctor:bulk_cleared') {
              void loadAll(true);
              triggerLeaderboardSync();
            } else if (
              eventName === 'student:progress' ||
              eventName === 'student:completed' ||
              eventName === 'student:connected' ||
              eventName === 'student:recovered' ||
              eventName === 'batch:changed' ||
              eventName === 'batch:update' ||
              eventName === 'mock:student_progress' ||
              eventName === 'mock:student_completed' ||
              eventName === 'mock:student_connected' ||
              eventName === 'mock:batch_update' ||
              eventName === 'god:action'
            ) {
              triggerLeaderboardSync();
            }
          }
        }
        if (!cancelled) retryTimer = window.setTimeout(connectAdminAlerts, 4000);
      } catch {
        if (!cancelled) retryTimer = window.setTimeout(connectAdminAlerts, 5000);
      }
    };

    void connectAdminAlerts();
    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (leaderboardDebounceTimer !== null) window.clearTimeout(leaderboardDebounceTimer);
      controller?.abort();
    };
  }, [adminProfile, applySystemMode, getBearerToken, isAuthenticated, loadAll, notify]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      notify('INFO', `Access Code: ${text}`);
    }
  };

  const toggleReveal = (id: number) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCredentialLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoginSubmitting(true);
    try {
      const nav = navigator as Navigator & { deviceMemory?: number };
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      const deviceMeta = {
        platform: navigator.platform || null,
        screen:
          typeof window !== 'undefined' && window.screen
            ? `${window.screen.width} × ${window.screen.height}${dpr > 1 ? ` (@${dpr}x)` : ''}`
            : null,
        viewport:
          typeof window !== 'undefined'
            ? `${window.innerWidth} × ${window.innerHeight}`
            : null,
        timezone: (() => {
          try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
          } catch {
            return null;
          }
        })(),
        language: navigator.language || null,
        cores: typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null,
        memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
        touchSupport:
          typeof window !== 'undefined'
            ? 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0
            : null,
      };
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
          deviceMeta,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid administrator credentials.');
        setLoginSubmitting(false);
        return;
      }
      setLocalToken(data.token);
      setAdminProfile(data.admin);
      setLoginPassword('');
      setLoginSubmitting(false);
    } catch {
      setAuthError('Unable to reach the competition server.');
      setLoginSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled.');
    }
  };

  const handleSignOut = useCallback(
    async (reasonMessage?: string) => {
      pollAbortRef.current?.abort();
      const tokenToRevoke = localTokenRef.current;
      localTokenRef.current = null;
      setLocalToken(null);
      setAdminProfile(null);
      setOverview(null);
      setToasts([]);
      if (typeof reasonMessage === 'string' && reasonMessage.trim()) {
        setAuthError(reasonMessage);
      } else {
        setAuthError(null);
      }
      if (tokenToRevoke) {
        try {
          await fetch('/api/admin/logout', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${tokenToRevoke}`,
            },
            body: JSON.stringify({ token: tokenToRevoke }),
          });
        } catch {
          // ignore network error during logout
        }
      }
      if (user) await signOut(auth);
    },
    [user]
  );

  // If the admin navigates away from the console (component unmount) while still signed in, revoke session immediately
  useEffect(() => {
    return () => {
      const tok = localTokenRef.current;
      if (!tok) return;
      localTokenRef.current = null;
      const payload = JSON.stringify({ token: tok });
      fetch('/api/admin/logout', {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tok}`,
        },
        body: payload,
      }).catch(() => {});
    };
  }, []);

  // Track real admin activity, auto-logout on 5 min of inactivity, and log out when tab closes
  useEffect(() => {
    if (!isAuthenticated) return;

    lastActivityAtRef.current = Date.now();
    idleWarnedRef.current = false;
    let exitSent = false;

    const markActive = () => {
      lastActivityAtRef.current = Date.now();
      idleWarnedRef.current = false;
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const idleMs = Date.now() - lastActivityAtRef.current;
        if (idleMs >= ADMIN_IDLE_TIMEOUT_MS) {
          void handleSignOut('Session automatically logged out due to inactivity. Please sign in again.');
        } else {
          markActive();
        }
      }
    };

    const handlePageExit = () => {
      if (exitSent) return;
      const tok = localTokenRef.current;
      if (!tok) return;
      exitSent = true;
      const payload = JSON.stringify({ token: tok });
      try {
        if (typeof navigator.sendBeacon === 'function') {
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon('/api/admin/logout', blob);
          return;
        }
      } catch {
        // fallback to keepalive fetch
      }
      fetch('/api/admin/logout', {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tok}`,
        },
        body: payload,
      }).catch(() => {});
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'mousemove',
      'scroll',
      'touchstart',
      'click',
      'focus',
    ];
    for (const evt of activityEvents) {
      window.addEventListener(evt, markActive, { passive: true });
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);

    // Send activity heartbeat every 30s ONLY while tab is visible and user was recently active
    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const idleMs = Date.now() - lastActivityAtRef.current;
      if (idleMs < 60_000 && localTokenRef.current) {
        void adminFetch('/api/admin/heartbeat', { method: 'POST' }).catch(() => {});
      }
    }, 30_000);

    // Watchdog every 5s: warn at 4m idle, auto-logout at 5m idle
    const idleTimer = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityAtRef.current;
      if (idleMs >= ADMIN_IDLE_TIMEOUT_MS) {
        void handleSignOut('Session automatically logged out due to inactivity. Please sign in again.');
      } else if (idleMs >= ADMIN_IDLE_WARN_MS && !idleWarnedRef.current) {
        idleWarnedRef.current = true;
        notify('INFO', 'Inactivity alert: you will be automatically logged out in 1 minute unless activity is detected.');
      }
    }, 5_000);

    return () => {
      for (const evt of activityEvents) {
        window.removeEventListener(evt, markActive);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
      window.clearInterval(heartbeatTimer);
      window.clearInterval(idleTimer);
    };
  }, [ADMIN_IDLE_TIMEOUT_MS, ADMIN_IDLE_WARN_MS, adminFetch, handleSignOut, isAuthenticated, notify]);

  const handleCreateBatch = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminFetch('/api/admin/batches', {
        method: 'POST',
        body: JSON.stringify({
          batchCode: newBatchCode.trim().toUpperCase(),
          name: newBatchName.trim(),
          durationMinutes: newBatchDuration,
          questionSet: newBatchQuestionSet,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Could not create batch.');
        return;
      }
      setShowCreateBatch(false);
      notify('SUCCESS', `Batch ${data.batch.batchCode} created (Question Set ${data.batch.questionSet ?? newBatchQuestionSet}).`);
      loadAll();
    } catch {
      notify('ERROR', 'Network error while creating batch.');
    }
  };

  const handleChangeBatchQuestionSet = async (batchId: number, questionSet: number) => {
    setBusyBatchId(batchId);
    try {
      const res = await adminFetch(`/api/admin/batches/${batchId}/question-set`, {
        method: 'PATCH',
        body: JSON.stringify({ questionSet }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Could not update batch question set.');
        return;
      }
      notify('SUCCESS', data.message || `Batch switched to Question Set ${questionSet}.`);
      await loadAll();
    } catch {
      notify('ERROR', 'Network error while updating batch question set.');
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleBatchTransition = async (batchId: number, action: string) => {
    setBusyBatchId(batchId);
    setConfirmCloseBatchId(null);
    try {
      const res = await adminFetch(`/api/admin/batches/${batchId}/transition`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Batch transition failed.');
        return;
      }
      const labelMap: Record<string, string> = {
        OPEN_LOGIN: 'Login Opened — students can now sign in',
        LOCK_REGISTRATION: 'Login Locked',
        START_BATCH: 'Batch Started — live countdown running',
        CLOSE_BATCH: 'Batch Closed — all sessions concluded',
      };
      notify('SUCCESS', `${data.batch.batchCode}: ${labelMap[action] || data.batch.status}`);
      await loadAll();
    } catch {
      notify('ERROR', 'Network error while updating batch state.');
    } finally {
      setBusyBatchId(null);
    }
  };

  const openAddStudentModal = () => {
    setStudentModalMode('ADD');
    setEditingStudentId(null);
    setFormCompetitionId('');
    setFormFullName('');
    setFormClassName('10');
    setFormSection('A');
    setFormBatchId(importBatchId || (batchesList[0] ? String(batchesList[0].id) : ''));
    setFormIsActive(true);
    setFormAccessCode('');
    setStudentFormError(null);
  };

  const openEditStudentModal = (st: StudentRow) => {
    setStudentModalMode('EDIT');
    setEditingStudentId(st.id);
    setFormCompetitionId(st.competitionId);
    setFormFullName(st.fullName);
    setFormClassName(st.className);
    setFormSection(st.section);
    setFormBatchId(st.batchId ? String(st.batchId) : '');
    setFormIsActive(st.isActive);
    setFormAccessCode(st.accessCode || '');
    setStudentFormError(null);
  };

  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    setStudentFormError(null);
    setStudentFormBusy(true);
    try {
      if (studentModalMode === 'ADD') {
        const res = await adminFetch('/api/admin/students', {
          method: 'POST',
          body: JSON.stringify({
            competitionId: formCompetitionId.trim().toUpperCase(),
            fullName: formFullName.trim(),
            className: formClassName,
            section: formSection.trim().toUpperCase() || 'A',
            batchId: formBatchId ? Number(formBatchId) : null,
            accessCode: formAccessCode.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStudentFormError(data.error || 'Could not add student.');
          setStudentFormBusy(false);
          return;
        }
        notify('SUCCESS', `Added ${data.student.fullName} (${data.student.competitionId}) · Access Code: ${data.issuedAccessCode}`);
      } else if (studentModalMode === 'EDIT' && editingStudentId !== null) {
        const res = await adminFetch(`/api/admin/students/${editingStudentId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            competitionId: formCompetitionId.trim().toUpperCase(),
            fullName: formFullName.trim(),
            className: formClassName,
            section: formSection.trim().toUpperCase() || 'A',
            batchId: formBatchId ? Number(formBatchId) : null,
            isActive: formIsActive,
            accessCode: formAccessCode.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStudentFormError(data.error || 'Could not update student.');
          setStudentFormBusy(false);
          return;
        }
        notify('SUCCESS', `Saved changes for ${data.student.fullName} (${data.student.competitionId}).`);
      }
      setStudentModalMode(null);
      setStudentFormBusy(false);
      loadAll();
    } catch {
      setStudentFormError('Failed to save student record.');
      setStudentFormBusy(false);
    }
  };

  const handleConfirmDeleteStudent = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      const res = await adminFetch(`/api/admin/students/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to remove student.');
      } else {
        notify('SUCCESS', `Removed ${deleteTarget.fullName} (${deleteTarget.competitionId}).`);
      }
      setDeleteTarget(null);
      setDeleteBusy(false);
      loadAll();
    } catch {
      notify('ERROR', 'Failed to remove student.');
      setDeleteBusy(false);
    }
  };

  const handleImportCsv = async () => {
    if (!importBatchId) {
      notify('ERROR', 'Select a target batch before importing CSV.');
      return;
    }
    try {
      const res = await adminFetch('/api/admin/students/import', {
        method: 'POST',
        body: JSON.stringify({ batchId: Number(importBatchId), csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Roster import failed.');
        return;
      }
      setCsvText('');
      setShowCsvImport(false);
      notify('SUCCESS', `Imported ${data.importedCount} students. Their access codes are visible in the Student Roster.`);
      loadAll();
    } catch {
      notify('ERROR', 'Network error while importing roster CSV.');
    }
  };

  const handleReadCsvFile = (
    file: File | undefined,
    onLoadText: (text: string, name: string) => void
  ) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notify('ERROR', 'CSV file is too large (max 2 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      onLoadText(content, file.name);
    };
    reader.onerror = () => notify('ERROR', 'Could not read CSV file.');
    reader.readAsText(file);
  };

  const handleConfirmBulkDelete = async () => {
    if (!bulkDeleteConfirm) return;
    setBulkDeleteBusy(true);
    try {
      const payload =
        bulkDeleteConfirm.mode === 'SELECTED'
          ? { studentIds: bulkDeleteConfirm.studentIds }
          : { competitionIds: bulkDeleteConfirm.competitionIds };
      const res = await adminFetch('/api/admin/students/bulk-delete', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Bulk removal failed.');
      } else {
        const missingNote =
          Array.isArray(data.notFoundCompetitionIds) && data.notFoundCompetitionIds.length > 0
            ? ` (${data.notFoundCompetitionIds.length} IDs not found in roster)`
            : '';
        notify('SUCCESS', `Removed ${data.deletedCount} students${missingNote}.`);
        setSelectedStudentIds([]);
        if (bulkDeleteConfirm.mode === 'CSV') {
          setRemoveCsvText('');
          setRemoveCsvFileName(null);
          setShowCsvRemove(false);
        }
      }
      setBulkDeleteConfirm(null);
      await loadAll();
    } catch {
      notify('ERROR', 'Network error while removing students.');
    } finally {
      setBulkDeleteBusy(false);
    }
  };

  const handleResetCode = async (studentId: number) => {
    try {
      const res = await adminFetch(`/api/admin/students/${studentId}/reset-code`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setRevealedIds((prev) => ({ ...prev, [studentId]: true }));
        notify('SUCCESS', `New code for ${data.competitionId}: ${data.accessCode}`);
        loadAll();
      } else {
        notify('ERROR', data.error || 'Could not reset access code.');
      }
    } catch {
      notify('ERROR', 'Network error while resetting access code.');
    }
  };

  const generateClientPreviewCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const part = (len: number) =>
      Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return `${part(4)}-${part(4)}`;
  };

  const startInlineCodeEdit = (st: StudentRow) => {
    setInlineCodeEditId(st.id);
    setInlineCodeDraft(st.accessCode || '');
    setRevealedIds((prev) => ({ ...prev, [st.id]: true }));
  };

  const handleSaveInlineCode = async (studentId: number, generateRandom = false) => {
    setInlineCodeBusy(true);
    try {
      const res = await adminFetch(`/api/admin/students/${studentId}/set-code`, {
        method: 'POST',
        body: JSON.stringify(
          generateRandom ? { generateRandom: true } : { accessCode: inlineCodeDraft.trim().toUpperCase() }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Could not update access code.');
        return;
      }
      setRevealedIds((prev) => ({ ...prev, [studentId]: true }));
      setInlineCodeEditId(null);
      setInlineCodeDraft('');
      notify('SUCCESS', `Access code for ${data.competitionId} set to ${data.accessCode}.`);
      await loadAll();
    } catch {
      notify('ERROR', 'Network error updating access code.');
    } finally {
      setInlineCodeBusy(false);
    }
  };

  const handleBulkStudentAction = async (payload: Record<string, unknown>) => {
    if (selectedStudentIds.length === 0) return;
    setBulkActionBusy(true);
    try {
      const res = await adminFetch('/api/admin/students/bulk-action', {
        method: 'POST',
        body: JSON.stringify({
          studentIds: selectedStudentIds,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Bulk action failed.');
        return;
      }
      notify('SUCCESS', data.message || `Updated ${data.affectedCount ?? selectedStudentIds.length} students.`);
      if (payload.action === 'ROTATE_CODES' || payload.action === 'SET_CUSTOM_CODE') {
        setRevealAllCodes(true);
        setShowBulkCodePanel(false);
      }
      await loadAll();
    } catch {
      notify('ERROR', 'Network error running bulk action.');
    } finally {
      setBulkActionBusy(false);
    }
  };

  const handleExportOfficialCodesCsv = async () => {
    try {
      const res = await adminFetch(
        `/api/admin/students/export.csv?className=${encodeURIComponent(classFilter)}&batchId=${encodeURIComponent(batchFilter)}`
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not export access codes CSV.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'chronosphere-official-credentials.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('SUCCESS', 'Downloaded official student access codes CSV.');
    } catch {
      notify('ERROR', 'Network error exporting student credentials.');
    }
  };

  const openEditBatchModal = (b: BatchRow) => {
    setEditingBatch(b);
    setEditBatchCode(b.batchCode);
    setEditBatchName(b.name);
    setEditBatchDuration(b.durationMinutes);
    setEditBatchQuestionSet(b.questionSet ?? 1);
    setEditBatchError(null);
  };

  const handleSaveBatchEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingBatch) return;
    setEditBatchBusy(true);
    setEditBatchError(null);
    try {
      const res = await adminFetch(`/api/admin/batches/${editingBatch.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          batchCode: editBatchCode.trim().toUpperCase(),
          name: editBatchName.trim(),
          durationMinutes: Number(editBatchDuration) || DEFAULT_BATCH_DURATION_MINUTES,
          questionSet: editBatchQuestionSet,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditBatchError(data.error || 'Could not update batch.');
        return;
      }
      notify(
        'SUCCESS',
        `Updated batch ${data.batch.batchCode} (${data.batch.durationMinutes} min · Set ${data.batch.questionSet ?? editBatchQuestionSet}).`
      );
      setEditingBatch(null);
      await loadAll();
    } catch {
      setEditBatchError('Network error while saving batch settings.');
    } finally {
      setEditBatchBusy(false);
    }
  };

  const handleRecoverSession = async (studentId: number) => {
    setRecoveringId(studentId);
    try {
      const res = await adminFetch(`/api/admin/students/${studentId}/recover-session`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Session recovery failed.');
        return;
      }
      setRecoveredCard({
        competitionId: data.competitionId,
        fullName: data.fullName,
        accessCode: data.accessCode || null,
        message: data.message,
      });
      notify('SUCCESS', `Session unlocked for ${data.fullName} (${data.competitionId}).`);
      await loadAll();
    } catch {
      notify('ERROR', 'Network error while recovering student session.');
    } finally {
      setRecoveringId(null);
    }
  };

  const handleUnlockProctor = async (studentId: number) => {
    setUnlockingProctorId(studentId);
    setProctorBusyKey(`REAL-${studentId}`);
    try {
      const res = await adminFetch(`/api/admin/students/${studentId}/unlock-proctor`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to unlock locked workstation.');
        return;
      }
      notify('SUCCESS', data.message || 'Workstation unlocked and warnings reset.');
      await loadAll();
    } catch {
      notify('ERROR', 'Network error while unlocking workstation.');
    } finally {
      setUnlockingProctorId(null);
      setProctorBusyKey(null);
    }
  };

  const handleUnlockMockProctor = async (studentId: number) => {
    setProctorBusyKey(`MOCK-${studentId}`);
    try {
      const res = await adminFetch(`/api/admin/mock/students/${studentId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action: 'UNLOCK_PROCTOR' }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to unlock mock workstation.');
        return;
      }
      notify('SUCCESS', data.message || 'Mock workstation unlocked and warnings cleared.');
      await loadAll();
    } catch {
      notify('ERROR', 'Network error while unlocking mock workstation.');
    } finally {
      setProctorBusyKey(null);
    }
  };

  const handleBulkProctorClear = async (payload: BulkProctorClearPayload): Promise<boolean> => {
    setProctorBulkBusy(true);
    try {
      const res = await adminFetch('/api/admin/proctor-reports/bulk-clear', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to execute bulk strike clearance and unlock.');
        return false;
      }
      notify('SUCCESS', data.message || 'Bulk strike clearance and unlock completed.');
      await loadAll();
      return true;
    } catch {
      notify('ERROR', 'Network error while executing bulk strike clearance and unlock.');
      return false;
    } finally {
      setProctorBulkBusy(false);
    }
  };

  const handleApproveQualifiers = async () => {
    try {
      const res = await adminFetch('/api/admin/results/approve', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Could not approve official rankings.');
        return;
      }
      notify('SUCCESS', `Approved ${data.approvedCount ?? 0} official competition standings.`);
      loadAll();
    } catch {
      notify('ERROR', 'Network error while approving official standings.');
    }
  };

  const handleExportCsv = async () => {
    if (exportingCsv) return;
    setExportingCsv('RESULTS');
    try {
      const res = await adminFetch(
        `/api/admin/results/export.csv?className=${encodeURIComponent(classFilter)}&batchId=${encodeURIComponent(batchFilter)}`
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not export results CSV.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'chronosphere-results-timing.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('SUCCESS', 'Downloaded official scores & timing logs CSV.');
    } catch {
      notify('ERROR', 'Network error while exporting results CSV.');
    } finally {
      setExportingCsv(null);
    }
  };

  const handleExportMonitorCsv = async () => {
    if (exportingCsv) return;
    setExportingCsv('MONITOR');
    try {
      const query = batchFilter ? `?batchId=${encodeURIComponent(batchFilter)}` : '';
      const res = await adminFetch(`/api/admin/monitor/export.csv${query}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not export live leaderboard CSV.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'chronosphere-live-leaderboard-timing.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('SUCCESS', 'Downloaded participant leaderboard & timing logs CSV.');
    } catch {
      notify('ERROR', 'Network error while exporting leaderboard CSV.');
    } finally {
      setExportingCsv(null);
    }
  };

  const handleLogIncident = async () => {
    if (incidentBusy || !incidentDesc.trim()) return;
    setIncidentBusy(true);
    try {
      const res = await adminFetch('/api/admin/incidents', {
        method: 'POST',
        body: JSON.stringify({ category: incidentCategory, description: incidentDesc }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not log technical incident.');
        return;
      }
      setIncidentDesc('');
      notify('SUCCESS', 'Technical incident logged.');
      loadAll();
    } catch {
      notify('ERROR', 'Network error while logging technical incident.');
    } finally {
      setIncidentBusy(false);
    }
  };

  const handleResolveIncident = async (id: number) => {
    try {
      const res = await adminFetch(`/api/admin/incidents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ resolution: 'Resolved by administrator' }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not resolve incident.');
        return;
      }
      notify('SUCCESS', 'Incident marked resolved.');
      loadAll();
    } catch {
      notify('ERROR', 'Network error while resolving incident.');
    }
  };

  const handleResolveAllIncidents = async () => {
    try {
      const res = await adminFetch('/api/admin/incidents/resolve-all', {
        method: 'POST',
        body: JSON.stringify({ resolution: 'Resolved in bulk by administrator' }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not resolve open incidents.');
        return;
      }
      const data = await res.json();
      notify('SUCCESS', `Resolved ${data.resolvedCount ?? 0} open technical incident(s).`);
      loadAll();
    } catch {
      notify('ERROR', 'Network error while resolving open incidents.');
    }
  };

  const filteredMonitor = useMemo(() => {
    const q = monitorSearch.trim().toLowerCase();
    return monitorList.filter((m) => {
      if (q && !m.fullName.toLowerCase().includes(q) && !m.competitionId.toLowerCase().includes(q)) {
        return false;
      }
      if (monitorFilter === 'ONLINE') return m.connectionState === 'ONLINE';
      if (monitorFilter === 'LOCKED') return m.proctorLocked || m.proctorWarningsCount > 0;
      if (monitorFilter === 'COMPLETED') return m.sessionStatus === 'COMPLETED';
      if (monitorFilter === 'NEEDS_RECOVERY') {
        return m.sessionStatus !== 'COMPLETED' && m.connectionState !== 'ONLINE';
      }
      return true;
    });
  }, [monitorFilter, monitorList, monitorSearch]);

  const proctorAlertRows = useMemo(
    () =>
      monitorList
        .filter((m) => m.proctorLocked || (m.proctorWarningsCount ?? 0) > 0)
        .sort((a, b) => {
          if (a.proctorLocked !== b.proctorLocked) return a.proctorLocked ? -1 : 1;
          return (b.proctorWarningsCount ?? 0) - (a.proctorWarningsCount ?? 0);
        }),
    [monitorList]
  );

  const lockedMonitorRows = useMemo(
    () => proctorAlertRows.filter((m) => m.proctorLocked),
    [proctorAlertRows]
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return studentsList.filter((st) => {
      if (classFilter && st.className !== classFilter) return false;
      if (batchFilter && String(st.batchId ?? '') !== batchFilter) return false;
      if (!q) return true;
      const haystack = `${st.fullName} ${st.competitionId} ${st.className}-${st.section} ${st.batchCode || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [batchFilter, classFilter, studentSearch, studentsList]);

  const parsedRemoveCsv = useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    const isHeader = (cell: string) => {
      const lower = cell.toLowerCase().replace(/[\s_-]+/g, '');
      return lower === 'competitionid' || lower === 'studentid' || lower === 'id' || lower === 'rollno';
    };
    const lines = removeCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i]
        .split(/[,;\t]/)
        .map((c) => c.trim().replace(/^"|"$/g, ''));
      const first = cols[0] ?? '';
      if (!first) continue;
      if (i === 0 && isHeader(first)) continue;
      const upper = first.toUpperCase();
      if (!seen.has(upper)) {
        seen.add(upper);
        ids.push(upper);
      }
    }
    const byCompId = new Map(studentsList.map((st) => [st.competitionId.toUpperCase(), st]));
    const matched = ids.map((id) => byCompId.get(id)).filter((s): s is StudentRow => Boolean(s));
    const unmatched = ids.filter((id) => !byCompId.has(id));
    return { allIds: ids, matched, unmatched };
  }, [removeCsvText, studentsList]);

  const selectedIdSet = useMemo(() => new Set(selectedStudentIds), [selectedStudentIds]);
  const allVisibleSelected =
    filteredStudents.length > 0 && filteredStudents.every((st) => selectedIdSet.has(st.id));
  const someVisibleSelected =
    filteredStudents.some((st) => selectedIdSet.has(st.id)) && !allVisibleSelected;

  const toggleSelectStudent = (id: number) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredStudents.map((st) => st.id));
      setSelectedStudentIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set(selectedStudentIds);
      for (const st of filteredStudents) merged.add(st.id);
      setSelectedStudentIds(Array.from(merged));
    }
  };

  const quickRecoveryMatches = useMemo(() => {
    const q = quickRecoverySearch.trim().toLowerCase();
    if (!q) return studentsList.slice(0, 5);
    return studentsList
      .filter((s) => s.fullName.toLowerCase().includes(q) || s.competitionId.toLowerCase().includes(q))
      .slice(0, 6);
  }, [quickRecoverySearch, studentsList]);

  const previousBatchCount = useMemo(
    () => batchPerformance.filter((g) => g.isPreviousBatch).length,
    [batchPerformance]
  );

  const filteredBatchPerformance = useMemo(() => {
    const rows = batchPerformance.filter((row) => {
      if (perfScope === 'PREVIOUS' && !row.isPreviousBatch) return false;
      if (perfBatchFilter && String(row.batchId) !== perfBatchFilter) return false;
      if (perfClassFilter && row.className !== perfClassFilter) return false;
      return true;
    });

    return [...rows].sort((a, b) => {
      if (perfSort === 'SCORE') {
        const sa = a.avgScore ?? -1;
        const sb = b.avgScore ?? -1;
        if (sb !== sa) return sb - sa;
      } else if (perfSort === 'TIME') {
        const ta = a.avgTimeMs ?? Number.MAX_SAFE_INTEGER;
        const tb = b.avgTimeMs ?? Number.MAX_SAFE_INTEGER;
        if (ta !== tb) return ta - tb;
      }
      if (a.isPreviousBatch !== b.isPreviousBatch) return a.isPreviousBatch ? -1 : 1;
      if (a.batchCode !== b.batchCode) return b.batchCode.localeCompare(a.batchCode);
      if (a.className !== b.className) return Number(a.className) - Number(b.className);
      return a.section.localeCompare(b.section);
    });
  }, [batchPerformance, perfBatchFilter, perfClassFilter, perfScope, perfSort]);

  if (!authReady && !localToken) {
    return (
      <div className="min-h-screen bg-[#000000] flex items-center justify-center text-sm font-mono text-[#8B97AB]">
        Loading administrator console...
      </div>
    );
  }

  /* ============================================================================
   * ADMIN SIGN-IN SCREEN (Split-Panel · High-Contrast · Large Readable Text)
   * ========================================================================== */
  if (!adminProfile) {
    return (
      <div className="min-h-screen bg-[#000000] obsidian-grid flex flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0">
          <img
            src={IMAGE_ASSETS.temporalSectorChamber}
            alt="Chronosphere Command Chamber"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-18"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#000000]/95 via-[#050608]/90 to-[#000000]/98" />
        </div>

        <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-xl overflow-hidden border border-[#242C3B] bg-[#06070A] shadow-[0_30px_90px_rgba(0,0,0,0.95)]">
          {/* Left Command Overview */}
          <div className="lg:col-span-5 relative p-7 sm:p-9 bg-[#000000] border-b lg:border-b-0 lg:border-r border-[#1E2430] flex flex-col justify-between overflow-hidden">
            <img
              src={IMAGE_ASSETS.sectorLabEnvironment}
              alt="Control Room"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-20"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#000000]/92 via-[#000000]/82 to-[#000000]/98" />

            <div className="relative z-10 space-y-4">
              <ChronosphereLogo className="w-full max-w-[270px]" glowIntensity="standard" />
              <div className="font-mono text-xs font-bold tracking-[0.24em] text-[#00FF9D]">
                MVA CHRONOSPHERE · CONTROL DESK
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF] leading-tight">
                Competition Command Center
              </h2>
              <p className="text-sm sm:text-base text-[#B8C4D4] leading-relaxed">
                Authorized faculty and competition coordinators manage live batches, student access codes, historical group performance, and official rankings here.
              </p>
            </div>

            <div className="relative z-10 mt-8 pt-6 border-t border-[#1E2430] space-y-3.5 text-sm text-[#D0DCEB]">
              <div className="flex items-center gap-3">
                <Layers className="w-4 h-4 text-[#00F0FF] shrink-0" />
                <span>Start, Restart &amp; Close live stopwatch competition batches</span>
              </div>
              <div className="flex items-center gap-3">
                <KeyRound className="w-4 h-4 text-[#00F0FF] shrink-0" />
                <span>Add, edit, remove students &amp; inspect access codes</span>
              </div>
              <div className="flex items-center gap-3">
                <Unlock className="w-4 h-4 text-[#00FF9D] shrink-0" />
                <span>1-click session recovery &amp; batch group analytics</span>
              </div>
            </div>
          </div>

          {/* Right High-Contrast Admin Login Form */}
          <div className="lg:col-span-7 p-7 sm:p-11 flex flex-col justify-between bg-[#06070A]">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => onReturnHome && onReturnHome()}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#B8C4D4] hover:text-[#FFFFFF] transition-colors"
                >
                  <ArrowLeft className="w-4 h-4 text-[#00F0FF]" />
                  <span>Return to Main Menu</span>
                </button>
                <span className="font-mono text-xs font-bold tracking-[0.2em] text-[#00FF9D]">
                  ADMIN ACCESS
                </span>
              </div>

              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF]">
                  Administrator Sign In
                </h1>
                <p className="text-base text-[#B8C4D4] mt-1.5">
                  Sign in with your assigned coordinator username and password.
                </p>
              </div>

              <form onSubmit={handleCredentialLogin} className="space-y-5">
                <div>
                  <label htmlFor="admin-username" className="block text-sm font-semibold text-[#F5F8FC] mb-2">
                    Username
                  </label>
                  <input
                    id="admin-username"
                    type="text"
                    required
                    autoFocus
                    autoComplete="username"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="Enter admin username"
                    className="w-full px-4 py-3.5 rounded-xl bg-[#000000] border border-[#262F3F] text-base text-[#FFFFFF] placeholder:text-[#5B677A] focus:outline-none focus:border-[#00F0FF] transition-colors"
                  />
                </div>

                <div>
                  <label htmlFor="admin-password" className="block text-sm font-semibold text-[#F5F8FC] mb-2">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="admin-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full pl-4 pr-14 py-3.5 rounded-xl bg-[#000000] border border-[#262F3F] text-base text-[#FFFFFF] placeholder:text-[#5B677A] focus:outline-none focus:border-[#00F0FF] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((v) => !v)}
                      aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-lg text-[#9BA8BC] hover:text-[#FFFFFF] hover:bg-[#121620] transition-colors"
                    >
                      {showLoginPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FF2A5F]/18 border border-[#FF2A5F] px-4 py-3.5 text-sm font-medium text-[#FFF0F4]"
                  >
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loginSubmitting}
                  className="w-full py-4 rounded-xl bg-[#00F0FF] text-[#000000] font-display font-bold text-base uppercase tracking-wider hover:bg-[#5CF6FF] disabled:opacity-50 shadow-[0_0_26px_rgba(0,240,255,0.28)] transition-all flex items-center justify-center gap-2.5"
                >
                  <Shield className="w-5 h-5" />
                  <span>{loginSubmitting ? 'Signing In...' : 'Sign In as Administrator'}</span>
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#1E2430]" />
                <span className="shrink mx-4 text-xs font-mono font-semibold text-[#6F7D92]">OR</span>
                <div className="flex-grow border-t border-[#1E2430]" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="w-full py-3.5 rounded-xl bg-[#000000] border border-[#262F3F] hover:border-[#00F0FF] text-[#F5F8FC] font-semibold text-sm transition-colors"
              >
                Sign In with Authorized Google Account
              </button>
            </div>
          </div>
        </div>
        </div>

        <DeveloperFooter subtitle="MVA Chronosphere · Competition Command Center" />
      </div>
    );
  }

  /* ============================================================================
   * AUTHENTICATED CONTROL CENTER
   * ========================================================================== */
  const isSuperAdmin = adminProfile.role === 'SUPER_ADMIN';

  const openTechIncidentsCount = incidents.filter((inc) => inc.status !== 'RESOLVED').length;
  const totalProctorFlags = proctorReports.counts.lockedTotal + proctorReports.counts.warningsTotal;

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof Activity;
    count?: number;
    badgeTone?: 'DANGER' | 'WARN' | 'CYAN';
  }> = [
    { id: 'OVERVIEW', label: 'Overview', icon: Activity },
    { id: 'LEADERBOARD', label: 'Live Leaderboard', icon: Trophy },
    { id: 'ROOT_OPS', label: isSuperAdmin ? 'Root Command' : 'Command Deck', icon: Terminal },
    { id: 'MOCK_ARENA', label: `Mock Arena (${MOCK_TOTAL_CHALLENGES} Q)`, icon: FlaskConical },
    { id: 'QUESTION_BANK', label: '500 Questions', icon: BookOpen, count: 500 },
    { id: 'QUESTION_STUDIO', label: 'Question Studio', icon: Sparkles },
    { id: 'BATCHES', label: 'Batches', icon: Layers, count: batchesList.length },
    { id: 'STUDENTS', label: 'Students & Codes', icon: Users, count: studentsList.length },
    { id: 'MONITOR', label: 'Live Monitor', icon: Unlock, count: monitorList.filter((m) => m.connectionState === 'ONLINE').length },
    { id: 'RESULTS', label: 'Results & Rank', icon: Award, count: resultsData?.totalValidCompletions },
    {
      id: 'PROCTOR_ALERTS',
      label: 'Warnings & Locked',
      icon: ShieldAlert,
      count: totalProctorFlags > 0 ? totalProctorFlags : undefined,
      badgeTone: proctorReports.counts.lockedTotal > 0 ? 'DANGER' : totalProctorFlags > 0 ? 'WARN' : undefined,
    },
    {
      id: 'INCIDENTS',
      label: 'Incidents & Log',
      icon: AlertTriangle,
      count: openTechIncidentsCount > 0 ? openTechIncidentsCount : undefined,
      badgeTone: openTechIncidentsCount > 0 ? 'CYAN' : undefined,
    },
    ...(isSuperAdmin ? [{ id: 'ADMIN_TEAM' as AdminTab, label: 'Admin Team', icon: Shield }] : []),
  ];

  const renderBatchStatus = (b: BatchRow) => {
    const startedMs = b.startedAt ? Date.parse(b.startedAt) : null;
    if (b.status === 'RUNNING' && startedMs !== null) {
      const elapsed = Math.max(0, nowMs - startedMs);
      return (
        <span className="font-mono text-xs text-emerald-400 tabular-nums">
          Running · {formatDurationMs(elapsed)} elapsed
        </span>
      );
    }
    if (b.status === 'RUNNING') return <span className="font-mono text-xs text-emerald-400">Running</span>;
    if (b.status === 'LOGIN_OPEN') return <span className="font-mono text-xs text-[#00F0FF]">Login Open</span>;
    if (b.status === 'LOCKED') return <span className="font-mono text-xs text-amber-300">Login Locked</span>;
    if (b.status === 'CLOSED') return <span className="font-mono text-xs text-slate-400">Closed</span>;
    return <span className="font-mono text-xs text-slate-400">{b.status}</span>;
  };

  const renderBatchPerformanceTable = () => (
    <section className="bg-[#06070A] border border-[#1E2430] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#1E2430] bg-[#000000] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#FFFFFF]">
            Previous Batch Performance by Student Group
          </h2>
          <p className="text-xs text-[#8B97AB] mt-0.5">
            Average score (/100) and average time taken per class &amp; section across competition batches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#0B0D12] border border-[#1E2430] rounded-lg">
            <button
              type="button"
              onClick={() => setPerfScope('PREVIOUS')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                perfScope === 'PREVIOUS'
                  ? 'bg-[#00F0FF] text-[#000000] font-semibold'
                  : 'text-[#9BA8BC] hover:text-[#FFFFFF]'
              }`}
            >
              Previous Closed ({previousBatchCount})
            </button>
            <button
              type="button"
              onClick={() => setPerfScope('ALL')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                perfScope === 'ALL'
                  ? 'bg-[#00F0FF] text-[#000000] font-semibold'
                  : 'text-[#9BA8BC] hover:text-[#FFFFFF]'
              }`}
            >
              All Batches ({batchPerformance.length})
            </button>
          </div>

          <select
            value={perfBatchFilter}
            onChange={(e) => setPerfBatchFilter(e.target.value)}
            aria-label="Filter performance by batch"
            className="px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#232A38] text-xs text-[#E5ECF6]"
          >
            <option value="">All Batches</option>
            {batchesList.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.batchCode} ({b.status})
              </option>
            ))}
          </select>

          <select
            value={perfClassFilter}
            onChange={(e) => setPerfClassFilter(e.target.value)}
            aria-label="Filter performance by class"
            className="px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#232A38] text-xs text-[#E5ECF6]"
          >
            <option value="">All Classes</option>
            <option value="9">Class 9</option>
            <option value="10">Class 10</option>
            <option value="11">Class 11</option>
          </select>

          <select
            value={perfSort}
            onChange={(e) => setPerfSort(e.target.value as 'BATCH' | 'SCORE' | 'TIME')}
            aria-label="Sort batch performance"
            className="px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#232A38] text-xs text-[#E5ECF6]"
          >
            <option value="BATCH">Sort: Batch</option>
            <option value="SCORE">Sort: Highest Avg Score</option>
            <option value="TIME">Sort: Fastest Avg Time</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#090B10] border-b border-[#1E2430] text-xs text-[#8B97AB]">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Batch</th>
              <th className="text-left px-4 py-3 font-medium">Student Group</th>
              <th className="text-right px-4 py-3 font-medium">Active / Total</th>
              <th className="text-right px-4 py-3 font-medium">Completed</th>
              <th className="text-right px-4 py-3 font-medium">Average Score</th>
              <th className="text-right px-4 py-3 font-medium">Avg Accuracy</th>
              <th className="text-right px-4 py-3 font-medium">Avg Time Taken</th>
              <th className="text-right px-4 py-3 font-medium">Best Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#161B24]">
            {filteredBatchPerformance.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-[#778499] text-sm">
                  {perfScope === 'PREVIOUS' && batchPerformance.length > 0
                    ? 'No closed batches recorded yet. Switch to "All Batches" above to inspect active or draft batches.'
                    : 'No batch performance records match the current filters yet.'}
                </td>
              </tr>
            ) : (
              filteredBatchPerformance.map((row) => {
                const scorePct = row.avgScore !== null ? Math.min(100, Math.round((row.avgScore / TOTAL_CHALLENGES) * 100)) : 0;
                return (
                  <tr key={`${row.batchId}-${row.className}-${row.section}`} className="hover:bg-[#0D1017] transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#00F0FF]">{row.batchCode}</span>
                        <span className="text-[#4B5568]">·</span>
                        <span
                          className={`font-mono text-[11px] ${
                            row.batchStatus === 'CLOSED'
                              ? 'text-[#9BA8BC]'
                              : row.batchStatus === 'RUNNING'
                                ? 'text-[#00FF9D]'
                                : 'text-[#FFB800]'
                          }`}
                        >
                          {row.batchStatus}
                        </span>
                      </div>
                      <div className="text-xs text-[#7F8C9F] truncate max-w-[240px]">{row.batchName}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#F5F8FC] whitespace-nowrap">
                      {row.groupLabel}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#C8D4E3] tabular-nums">
                      {row.participatedCount} / {row.totalStudents}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#00F0FF] tabular-nums">
                      {row.completedCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.avgScore !== null ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className="font-mono font-bold text-[#00FF9D] tabular-nums">
                            {row.avgScore.toFixed(1)} <span className="text-[#6F7D92] font-normal">/ {TOTAL_CHALLENGES}</span>
                          </span>
                          <div className="w-24 h-1 bg-[#141923] rounded-full overflow-hidden">
                            <div className="h-full bg-[#00FF9D]" style={{ width: `${scorePct}%` }} />
                          </div>
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-[#5E6B80]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#D4DEE9] tabular-nums">
                      {row.avgAccuracyPct !== null ? `${row.avgAccuracyPct}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#FFFFFF] tabular-nums">
                      {row.avgTimeMs !== null ? formatDurationMs(row.avgTimeMs) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#00F0FF] tabular-nums">
                      {row.fastestTimeMs !== null ? formatDurationMs(row.fastestTimeMs) : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className="min-h-screen bg-[#000000] text-[#F5F8FC] flex">
      {/* Pitch-Black Stealth Sidebar */}
      <aside className="w-60 shrink-0 bg-[#050608] border-r border-[#1A1F2A] flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-[#1A1F2A]">
            <ChronosphereLogo className="w-full max-w-[190px]" glowIntensity="compact" />
            <div className="font-mono text-[11px] text-[#00F0FF] mt-2">MVA Control Console</div>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center justify-between gap-2 transition-colors ${
                    active
                      ? 'bg-[#00F0FF]/12 text-[#00F0FF] border border-[#00F0FF]/35'
                      : 'text-[#A6B3C6] border border-transparent hover:bg-[#0D1017] hover:text-[#FFFFFF]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        item.badgeTone === 'DANGER'
                          ? 'px-1.5 py-0.5 rounded bg-[#FF2A5F] text-white font-bold'
                          : item.badgeTone === 'WARN'
                            ? 'px-1.5 py-0.5 rounded bg-[#FFB800]/20 text-[#FCD34D] font-bold'
                            : item.badgeTone === 'CYAN'
                              ? 'px-1.5 py-0.5 rounded bg-[#00F0FF]/18 text-[#00F0FF] font-bold'
                              : 'text-[#6F7D92]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#1A1F2A] space-y-2.5">
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <span
                className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                  isSuperAdmin
                    ? 'bg-[#FFD166]/14 border-[#FFD166]/45 text-[#FFD166]'
                    : 'bg-[#00F0FF]/12 border-[#00F0FF]/35 text-[#00F0FF]'
                }`}
              >
                {isSuperAdmin ? 'S ADMIN' : 'ADMIN'}
              </span>
            </div>
            <div className="text-xs font-semibold text-[#F5F8FC] truncate">{adminProfile.displayName}</div>
            <div className="text-[11px] text-[#7F8C9F] truncate font-mono">
              {adminProfile.username ? `@${adminProfile.username}` : adminProfile.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full py-2 px-3 rounded-lg bg-[#000000] border border-[#232A38] hover:border-[#FF2A5F] text-xs text-[#C8D4E3] hover:text-[#FFFFFF] flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#000000] obsidian-grid">
        <header className="px-8 py-4 border-b border-[#1A1F2A] bg-[#050608]/95 backdrop-blur-md flex items-center justify-between gap-6">
          <div className="text-sm text-[#8B97AB]">
            Admin Console <span className="mx-2 text-[#3B4558]">/</span>
            <span className="font-display text-[#FFFFFF] font-semibold tracking-wide">
              {navItems.find((n) => n.id === tab)?.label}
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setTab('MOCK_ARENA')}
              title="Open Mock Practice Arena"
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer hover:brightness-110 ${
                systemMode.mode === 'MOCK'
                  ? 'bg-[#F59E0B] text-[#050810] shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                  : 'bg-[#00FF9D]/12 border border-[#00FF9D]/40 text-[#00FF9D]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>{systemMode.mode === 'MOCK' ? `MODE: MOCK (${MOCK_TOTAL_CHALLENGES} Q)` : 'MODE: REAL (100 Q)'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('LEADERBOARD')}
              title="Open Live Stage Leaderboard"
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                tab === 'LEADERBOARD'
                  ? 'bg-[#FFB800] text-[#050810]'
                  : 'bg-[#FFB800]/12 border border-[#FFB800]/45 text-[#FFD866] hover:bg-[#FFB800]/22'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Leaderboard</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('ROOT_OPS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                tab === 'ROOT_OPS'
                  ? 'bg-[#00F0FF] text-[#000000]'
                  : 'bg-[#00F0FF]/10 border border-[#00F0FF]/40 text-[#00F0FF] hover:bg-[#00F0FF]/20'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Root CLI</span>
            </button>
            <button
              type="button"
              onClick={() => onReturnHome && onReturnHome()}
              className="px-3 py-1.5 rounded-lg text-xs text-[#B8C4D4] hover:text-[#00F0FF] transition-colors whitespace-nowrap"
            >
              Student Portal
            </button>
            <button
              type="button"
              onClick={() => void loadAll(false)}
              className="px-3.5 py-1.5 rounded-lg bg-[#0A0C10] border border-[#252D3D] hover:border-[#00F0FF] text-xs font-medium text-[#FFFFFF] flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </header>

        <main className="flex-1 p-8 overflow-y-auto space-y-6">
          {/* Floating Top-Right Tactical Admin Alert & Info Stack (Always visible above modals) */}
          {toasts.length > 0 && (
            <div
              className="fixed top-5 right-5 z-[70] flex flex-col gap-2.5 w-[min(92vw,26rem)] pointer-events-none"
              aria-live="polite"
            >
              {toasts.map((item) => {
                const style =
                  item.kind === 'ERROR'
                    ? {
                        label: 'CRITICAL ALERT',
                        accent: '#FF2A5F',
                        border: 'border-[#FF2A5F]/75 shadow-[0_18px_48px_rgba(255,42,95,0.32)]',
                        labelCls: 'text-[#FF5C85]',
                        iconWrap: 'bg-[#FF2A5F]/18 border-[#FF2A5F]/55 text-[#FF5C85]',
                        barCls: 'bg-gradient-to-r from-[#FF2A5F] to-[#FF85A1]',
                        Icon: AlertTriangle,
                      }
                    : item.kind === 'SUCCESS'
                      ? {
                          label: 'COMMAND EXECUTED',
                          accent: '#00FF9D',
                          border: 'border-[#00FF9D]/70 shadow-[0_18px_48px_rgba(0,255,157,0.25)]',
                          labelCls: 'text-[#00FF9D]',
                          iconWrap: 'bg-[#00FF9D]/16 border-[#00FF9D]/55 text-[#00FF9D]',
                          barCls: 'bg-gradient-to-r from-[#00FF9D] to-[#7CFFCB]',
                          Icon: CheckCircle2,
                        }
                      : {
                          label: 'SYSTEM INFO',
                          accent: '#00F0FF',
                          border: 'border-[#00F0FF]/70 shadow-[0_18px_48px_rgba(0,240,255,0.26)]',
                          labelCls: 'text-[#00F0FF]',
                          iconWrap: 'bg-[#00F0FF]/16 border-[#00F0FF]/55 text-[#00F0FF]',
                          barCls: 'bg-gradient-to-r from-[#00F0FF] to-[#00FF9D]',
                          Icon: Info,
                        };
                const Icon = style.Icon;
                return (
                  <div
                    key={item.id}
                    role={item.kind === 'ERROR' ? 'alert' : 'status'}
                    className={`pointer-events-auto relative chrono-glass rounded-xl border overflow-hidden admin-toast-in ${style.border}`}
                  >
                    <div className="px-4 py-3 flex items-start gap-3 bg-[#04070E]/94">
                      <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${style.iconWrap}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-mono text-[10px] font-bold uppercase tracking-[0.2em] ${style.labelCls}`}>
                            {style.label}
                          </span>
                          <span className="font-mono text-[10px] text-[#6F829C] tabular-nums">{item.ts}</span>
                        </div>
                        <p className="text-xs sm:text-[13px] font-medium text-[#F4F9FF] leading-snug break-words">
                          {item.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => dismissToast(item.id)}
                        aria-label="Dismiss notification"
                        className="p-1 rounded-md text-[#7B8FA8] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="h-[2px] w-full bg-white/[0.08] overflow-hidden">
                      <div className={`h-full w-full admin-toast-drain-bar ${style.barCls}`} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Persistent Proctoring Lockout Alert Banner (Visible across all Admin tabs, covers both Official & Mock) */}
          {proctorReports.locked.length > 0 && (
            <div className="rounded-xl bg-[#18040B] border border-[#FF2A5F]/80 p-4 space-y-3 shadow-[0_14px_45px_rgba(255,42,95,0.28)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#FF2A5F]/20 border border-[#FF2A5F]/65 flex items-center justify-center shrink-0 animate-pulse">
                    <ShieldAlert className="w-4 h-4 text-[#FF5C85]" />
                  </div>
                  <div>
                    <div className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#FF85A1]">
                      PROCTORING SECURITY LOCKOUT · {proctorReports.locked.length} WORKSTATION{proctorReports.locked.length > 1 ? 'S' : ''} LOCKED
                    </div>
                    <p className="text-xs text-[#F0D6DE]">
                      Exceeded {PROCTOR_MAX_WARNINGS} fullscreen / minimize / tab-switch warnings. Reported separately under Warnings &amp; Locked.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={proctorBulkBusy}
                    onClick={() =>
                      void handleBulkProctorClear({ mode: 'ALL', scope: 'LOCKED' })
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#00FF9D] hover:bg-[#52FFC0] text-[#020509] font-mono text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>
                      {proctorBulkBusy
                        ? 'Unlocking All...'
                        : `Unlock All (${proctorReports.locked.length})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('PROCTOR_ALERTS')}
                    className="px-3 py-1.5 rounded-lg bg-[#FF2A5F]/20 border border-[#FF2A5F]/60 text-[#FFD5E0] hover:bg-[#FF2A5F]/35 font-mono text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    Open Warnings &amp; Locked
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {proctorReports.locked.map((row) => (
                  <div
                    key={row.key}
                    className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#0B0205] border border-[#FF2A5F]/50 text-xs"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#FF5C85] shrink-0" />
                    <span className="font-mono text-[10px] font-bold text-[#FCD34D]">
                      {row.mode === 'MOCK' ? 'MOCK' : 'REAL'}
                    </span>
                    <span className="font-semibold text-white">{row.fullName}</span>
                    <span className="font-mono text-[#00F0FF]">{row.operatorId}</span>
                    <span className="text-[#C8B0B8] hidden sm:inline max-w-[200px] truncate">
                      ({row.proctorLastViolation || 'Tab / Fullscreen exit'})
                    </span>
                    <button
                      type="button"
                      disabled={proctorBusyKey === row.key}
                      onClick={() =>
                        row.mode === 'MOCK'
                          ? void handleUnlockMockProctor(row.studentId)
                          : void handleUnlockProctor(row.studentId)
                      }
                      className="ml-1 px-2.5 py-1 rounded bg-[#00FF9D] text-[#020509] font-mono text-[11px] font-bold hover:bg-[#52FFC0] inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>{proctorBusyKey === row.key ? 'Unlocking...' : 'Unlock'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recovered Session Ready Card (Shows exact ID & Access Code for instant re-login) */}
          {recoveredCard && (
            <div className="rounded-xl bg-[#06070A] border border-[#00F0FF]/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-[#00F0FF]">
                  <Unlock className="w-4 h-4" />
                  SESSION UNLOCKED &amp; READY FOR RE-LOGIN
                </div>
                <div className="text-sm font-semibold text-[#E5F1FF]">
                  {recoveredCard.fullName} · <span className="font-mono text-[#00F0FF]">{recoveredCard.competitionId}</span>
                </div>
                <div className="text-xs text-slate-300">
                  {recoveredCard.accessCode ? (
                    <span>
                      Access Code:{' '}
                      <strong className="font-mono text-emerald-300 text-sm tracking-wider">
                        {recoveredCard.accessCode}
                      </strong>{' '}
                      — student can sign in immediately on any workstation without losing progress.
                    </span>
                  ) : (
                    recoveredCard.message
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {recoveredCard.accessCode && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy('recovered-card', `${recoveredCard.competitionId} / ${recoveredCard.accessCode}`)
                    }
                    className="px-3.5 py-2 rounded-md bg-[#00F0FF] text-[#000000] text-xs font-semibold hover:bg-[#5ce2ff] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {copiedKey === 'recovered-card' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'recovered-card' ? 'Copied' : 'Copy Login'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRecoveredCard(null)}
                  className="p-2 text-slate-400 hover:text-white"
                  aria-label="Close recovery notice"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* =================================================================
           * OVERVIEW TAB
           * ================================================================= */}
          {tab === 'OVERVIEW' && (
            <div className="space-y-6">
              {/* Primary KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  ['Registered Students', overview?.registeredStudents ?? studentsList.length, 'text-[#FFFFFF]'],
                  ['Running Batches', batchesList.filter((b) => b.status === 'RUNNING').length, 'text-[#00FF9D]'],
                  ['Online Right Now', monitorList.filter((m) => m.connectionState === 'ONLINE').length, 'text-[#00F0FF]'],
                  ['Completed Runs', overview?.completedGames ?? 0, 'text-[#C4B5FD]'],
                ].map(([label, val, cls]) => (
                  <div key={String(label)} className="bg-[#06070A] border border-[#1E2430] rounded-xl p-5">
                    <div className="text-xs font-mono text-[#8B97AB]">{String(label)}</div>
                    <div className={`font-mono text-2xl font-bold tabular-nums mt-2 ${String(cls)}`}>
                      {String(val)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Batch Controls + Instant Session Recovery side by side */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Quick Batch Control */}
                <div className="bg-[#06070A] border border-[#1E2430] rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold">Quick Batch Controls</h2>
                    <button
                      type="button"
                      onClick={() => setTab('BATCHES')}
                      className="text-xs text-[#00F0FF] hover:underline"
                    >
                      Manage All Batches
                    </button>
                  </div>

                  <div className="divide-y divide-[#161B24]">
                    {batchesList.slice(0, 4).map((b) => {
                      return (
                        <div key={b.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-[#00F0FF]">{b.batchCode}</span>
                              <span className="text-xs text-slate-500">·</span>
                              {renderBatchStatus(b)}
                            </div>
                            <div className="text-xs text-slate-400 truncate mt-0.5">
                              {b.name} ({b.studentCount} students)
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {b.status !== 'RUNNING' && (
                              <button
                                type="button"
                                disabled={busyBatchId === b.id}
                                onClick={() => handleBatchTransition(b.id, 'START_BATCH')}
                                className="px-2.5 py-1.5 rounded bg-[#00F0FF] text-[#000000] text-xs font-semibold hover:bg-[#5ce2ff] whitespace-nowrap disabled:opacity-50 flex items-center gap-1"
                              >
                                <Play className="w-3 h-3" /> Start
                              </button>
                            )}
                            {b.status !== 'CLOSED' && (
                              <button
                                type="button"
                                disabled={busyBatchId === b.id}
                                onClick={() => handleBatchTransition(b.id, 'CLOSE_BATCH')}
                                className="px-2.5 py-1.5 rounded bg-[#000000] border border-[#FF4267]/50 text-[#FF859E] hover:bg-[#FF4267]/15 text-xs font-medium whitespace-nowrap disabled:opacity-50"
                              >
                                Close
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Instant 1-Click Session Recovery & Code Lookup */}
                <div className="bg-[#06070A] border border-[#1E2430] rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold">1-Click Session Recovery &amp; Code Lookup</h2>
                    <button
                      type="button"
                      onClick={() => setTab('MONITOR')}
                      className="text-xs text-[#00F0FF] hover:underline"
                    >
                      Open Live Monitor
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-[#6F7D92] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={quickRecoverySearch}
                      onChange={(e) => setQuickRecoverySearch(e.target.value)}
                      placeholder="Type student name or Competition ID..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#000000] border border-[#232A38] text-sm text-[#FFFFFF] focus:outline-none focus:border-[#00F0FF]"
                    />
                  </div>

                  <div className="divide-y divide-[#161B24]">
                    {quickRecoveryMatches.map((st) => (
                      <div key={st.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#F5F8FC] truncate">
                            {st.fullName}{' '}
                            <span className="font-mono text-xs text-[#00F0FF] ml-1">{st.competitionId}</span>
                          </div>
                          <div className="text-xs font-mono text-[#8B97AB] mt-0.5">
                            Code: <span className="text-[#00FF9D]">{st.accessCode || 'Reset needed'}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={recoveringId === st.id}
                          onClick={() => handleRecoverSession(st.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#FFB800]/14 border border-[#FFB800]/55 text-[#FFD866] hover:bg-[#FFB800]/24 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          {recoveringId === st.id ? 'Unlocking...' : 'Recover Session'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Previous Batch Performance Table by Student Group */}
              {renderBatchPerformanceTable()}
            </div>
          )}

          {/* =================================================================
           * LIVE LEADERBOARD & BIG PANEL STAGE SHOWCASE TAB
           * ================================================================= */}
          {tab === 'LEADERBOARD' && (
            <LiveLeaderboardPanel
              adminFetch={adminFetch}
              systemMode={systemMode}
              liveSignal={liveLeaderboardSignal}
            />
          )}

          {/* =================================================================
           * ROOT COMMAND (HACKER GOD-LEVEL OPS DECK)
           * ================================================================= */}
          {tab === 'ROOT_OPS' && (
            <GodModeCommandDeck
              adminFetch={adminFetch}
              getBearerToken={getBearerToken}
              batches={batchesList}
              students={studentsList}
              isSuperAdmin={isSuperAdmin}
              specialOps={Boolean(adminProfile.specialOps)}
              proctorAlerts={proctorAlertRows}
              onUnlockProctor={handleUnlockProctor}
              unlockingProctorId={unlockingProctorId}
              onMutated={loadAll}
              onInspectStudent={(id) => {
                if (isSuperAdmin) setXrayStudentId(id);
              }}
              notify={notify}
            />
          )}

          {tab === 'QUESTION_BANK' && (
            <QuestionSetsBankPanel
              adminFetch={adminFetch}
              notify={notify}
            />
          )}

          {tab === 'QUESTION_STUDIO' && (
            <QuestionStudioPanel
              adminFetch={adminFetch}
              notify={notify}
              onMutated={loadAll}
            />
          )}

          {tab === 'ADMIN_TEAM' && isSuperAdmin && (
            <AdminTeamPanel
              adminFetch={adminFetch}
              currentAdminId={adminProfile.id}
              notify={notify}
            />
          )}

          {/* =================================================================
           * BATCHES TAB
           * ================================================================= */}
          {tab === 'BATCHES' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-semibold">Batch Lifecycle Control</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Manage competition batches across Sets 1–5 (<strong className="text-[#00F0FF]">{DEFAULT_BATCH_DURATION_MINUTES / 60} hours / {DEFAULT_BATCH_DURATION_MINUTES} min</strong> personal reserve ·{' '}
                    <strong className="text-[#E5F1FF]">up to {MAX_TOTAL_STUDENTS} students</strong>).
                  </p>
                </div>
                {batchesList.length < MAX_COMPETITION_BATCHES ? (
                  <button
                    type="button"
                    onClick={() => setShowCreateBatch((v) => !v)}
                    className="px-4 py-2 rounded-md bg-[#00F0FF] text-[#000000] text-sm font-semibold hover:bg-[#5ce2ff] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" /> New Batch
                  </button>
                ) : (
                  <span className="px-3 py-1.5 rounded-md bg-[#00FF9D]/12 border border-[#00FF9D]/40 font-mono text-xs font-semibold text-[#00FF9D] whitespace-nowrap shrink-0">
                    {batchesList.length} / {MAX_COMPETITION_BATCHES} Batches Configured
                  </span>
                )}
              </div>

              {showCreateBatch && batchesList.length < MAX_COMPETITION_BATCHES && (
                <form
                  onSubmit={handleCreateBatch}
                  className="bg-[#06070A] border border-[#00F0FF]/40 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Batch Code</label>
                    <input
                      required
                      value={newBatchCode}
                      onChange={(e) => setNewBatchCode(e.target.value)}
                      placeholder="BATCH-ALPHA"
                      className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm uppercase"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1">Batch Name</label>
                    <input
                      required
                      value={newBatchName}
                      onChange={(e) => setNewBatchName(e.target.value)}
                      placeholder="Competition Batch — 3 Hours (Classes 9–11)"
                      className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Question Set</label>
                    <select
                      value={newBatchQuestionSet}
                      onChange={(e) => setNewBatchQuestionSet(Number(e.target.value) || 1)}
                      className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm text-[#00F0FF]"
                    >
                      <option value={1}>Set 1 · Alpha</option>
                      <option value={2}>Set 2 · Beta</option>
                      <option value={3}>Set 3 · Gamma</option>
                      <option value={4}>Set 4 · Delta</option>
                      <option value={5}>Set 5 · Epsilon</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Duration (mins)</label>
                    <input
                      type="number"
                      min={15}
                      max={360}
                      required
                      value={newBatchDuration}
                      onChange={(e) => setNewBatchDuration(Number(e.target.value) || DEFAULT_BATCH_DURATION_MINUTES)}
                      className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="w-full py-2 px-4 rounded-md bg-[#00F0FF] text-[#000000] text-sm font-semibold hover:bg-[#5ce2ff] whitespace-nowrap"
                    >
                      Create Batch
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-[#06070A] border border-[#1E2430] rounded-lg overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#000000] border-b border-[#1E2430] text-xs text-slate-400">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Batch</th>
                      <th className="text-right px-4 py-3 font-medium">Students</th>
                      <th className="text-left px-4 py-3 font-medium">Question Set (1–5)</th>
                      <th className="text-left px-4 py-3 font-medium">Window &amp; Mode</th>
                      <th className="text-left px-4 py-3 font-medium">Live Stopwatch</th>
                      <th className="text-right px-4 py-3 font-medium">Admin Commands</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#161B24]">
                    {batchesList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                          No batches yet. Click &ldquo;New Batch&rdquo; above to create one.
                        </td>
                      </tr>
                    ) : (
                      batchesList.map((b) => {
                        const isConfirmingClose = confirmCloseBatchId === b.id;
                        const hrs = (b.durationMinutes / 60).toFixed(b.durationMinutes % 60 === 0 ? 0 : 1);

                        return (
                          <tr key={b.id} className="hover:bg-[#0D1017]">
                            <td className="px-4 py-3.5">
                              <div className="font-mono font-semibold text-[#00F0FF]">{b.batchCode}</div>
                              <div className="text-xs text-slate-400">{b.name}</div>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono tabular-nums">{b.studentCount ?? 0}</td>
                            <td className="px-4 py-3.5">
                              <select
                                value={b.questionSet ?? 1}
                                disabled={busyBatchId === b.id}
                                onChange={(e) => void handleChangeBatchQuestionSet(b.id, Number(e.target.value))}
                                aria-label={`Question set for ${b.batchCode}`}
                                className="px-2.5 py-1.5 rounded-md bg-[#000000] border border-[#00F0FF]/40 hover:border-[#00F0FF] font-mono text-xs font-semibold text-[#00F0FF] focus:outline-none disabled:opacity-50"
                              >
                                <option value={1}>Set 1 · Alpha</option>
                                <option value={2}>Set 2 · Beta</option>
                                <option value={3}>Set 3 · Gamma</option>
                                <option value={4}>Set 4 · Delta</option>
                                <option value={5}>Set 5 · Epsilon</option>
                              </select>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-slate-300">
                              <span className="text-[#00FF9D] font-semibold">{hrs}h ({b.durationMinutes} min)</span>
                            </td>
                            <td className="px-4 py-3.5">{renderBatchStatus(b)}</td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              {isConfirmingClose ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="text-xs text-amber-300 mr-1">Close {b.batchCode}?</span>
                                  <button
                                    type="button"
                                    disabled={busyBatchId === b.id}
                                    onClick={() => handleBatchTransition(b.id, 'CLOSE_BATCH')}
                                    className="px-3 py-1.5 rounded bg-[#FF4267] text-white text-xs font-semibold hover:bg-[#ff5c7c]"
                                  >
                                    Confirm Close
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCloseBatchId(null)}
                                    className="px-2.5 py-1.5 rounded bg-[#000000] border border-[#232A38] text-xs text-slate-300"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  {isSuperAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => openEditBatchModal(b)}
                                      className="px-2.5 py-1.5 rounded bg-[#000000] border border-[#232A38] hover:border-[#00F0FF] text-xs text-slate-200 inline-flex items-center gap-1 transition-colors"
                                      title="Edit batch code, name, or duration"
                                    >
                                      <Pencil className="w-3 h-3" /> Edit
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={busyBatchId === b.id}
                                    onClick={() => handleBatchTransition(b.id, 'OPEN_LOGIN')}
                                    className="px-2.5 py-1.5 rounded bg-[#000000] border border-[#232A38] hover:border-[#00F0FF] text-xs text-slate-200 transition-colors"
                                  >
                                    Open Login
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyBatchId === b.id}
                                    onClick={() => handleBatchTransition(b.id, 'START_BATCH')}
                                    className="px-3 py-1.5 rounded bg-[#00F0FF] text-[#000000] hover:bg-[#5ce2ff] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Play className="w-3 h-3" />
                                    {b.status === 'RUNNING' ? 'Restart Stopwatch' : 'Start Batch'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyBatchId === b.id}
                                    onClick={() => handleBatchTransition(b.id, 'LOCK_REGISTRATION')}
                                    className="px-2.5 py-1.5 rounded bg-[#000000] border border-[#232A38] hover:border-amber-400 text-xs text-slate-300 inline-flex items-center gap-1"
                                    title="Lock new logins"
                                  >
                                    <Lock className="w-3 h-3" /> Lock
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyBatchId === b.id || b.status === 'CLOSED'}
                                    onClick={() => setConfirmCloseBatchId(b.id)}
                                    className="px-2.5 py-1.5 rounded bg-[#FF4267]/15 border border-[#FF4267]/50 text-[#FFE4EA] hover:bg-[#FF4267]/30 text-xs inline-flex items-center gap-1 disabled:opacity-40"
                                  >
                                    <Square className="w-3 h-3" /> Close Batch
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =================================================================
           * STUDENTS & ACCESS CODES TAB
           * ================================================================= */}
          {tab === 'STUDENTS' && (
            <div className="space-y-5">
              {/* Filter & Action Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-[#00F0FF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search by Name, Competition ID, Class, or Batch..."
                      aria-label="Search students"
                      className="w-full pl-9 pr-9 py-2 rounded-md bg-[#06070A] border border-[#1E2430] text-sm text-[#F5F8FC] placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                    />
                    {studentSearch && (
                      <button
                        type="button"
                        onClick={() => setStudentSearch('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    aria-label="Filter by class"
                    className="px-3 py-2 rounded-md bg-[#06070A] border border-[#1E2430] text-sm"
                  >
                    <option value="">All Classes</option>
                    <option value="9">Class 9</option>
                    <option value="10">Class 10</option>
                    <option value="11">Class 11</option>
                  </select>
                  <select
                    value={batchFilter}
                    onChange={(e) => setBatchFilter(e.target.value)}
                    aria-label="Filter by batch"
                    className="px-3 py-2 rounded-md bg-[#06070A] border border-[#1E2430] text-sm"
                  >
                    <option value="">All Batches</option>
                    {batchesList.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.batchCode}
                      </option>
                    ))}
                  </select>
                  <span className="px-2.5 py-2 rounded-md bg-[#06070A] border border-[#1E2430] font-mono text-xs text-[#9FB0C8] tabular-nums whitespace-nowrap">
                    Roster: <strong className="text-[#00F0FF]">{studentsList.length}</strong> / {MAX_TOTAL_STUDENTS}
                  </span>
                  <span className="text-xs font-mono text-slate-400 whitespace-nowrap">
                    {filteredStudents.length} / {studentsList.length} shown
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRevealAllCodes((v) => !v)}
                    className="px-3 py-2 rounded-md bg-[#06070A] border border-[#232A38] hover:border-[#00F0FF] text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {revealAllCodes ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {revealAllCodes ? 'Hide All Codes' : 'Show All Codes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCsvImport((v) => !v);
                      setShowCsvRemove(false);
                    }}
                    className={`px-3 py-2 rounded-md border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                      showCsvImport
                        ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#FFFFFF]'
                        : 'bg-[#06070A] border-[#232A38] hover:border-[#00F0FF] text-slate-200'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" /> CSV Import
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCsvRemove((v) => !v);
                      setShowCsvImport(false);
                    }}
                    className={`px-3 py-2 rounded-md border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                      showCsvRemove
                        ? 'bg-[#FF4267]/20 border-[#FF4267] text-[#FFE4EA]'
                        : 'bg-[#06070A] border-[#FF4267]/45 hover:border-[#FF4267] text-[#FFB8C6]'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> CSV Remove
                  </button>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleExportOfficialCodesCsv()}
                      className="px-3 py-2 rounded-md bg-[#00FF9D]/12 border border-[#00FF9D]/45 hover:bg-[#00FF9D]/20 text-xs font-semibold text-[#00FF9D] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" /> Export Codes CSV
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openAddStudentModal}
                    className="px-4 py-2 rounded-md bg-[#00F0FF] text-[#000000] text-sm font-semibold hover:bg-[#5ce2ff] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4" /> Add Student
                  </button>
                </div>
              </div>

              {/* Bulk Selection Action Bar */}
              {selectedStudentIds.length > 0 && (
                <div className="bg-[#08101A] border border-[#00F0FF]/45 rounded-lg px-4 py-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-xs sm:text-sm">
                      <span className="font-mono font-bold text-[#00F0FF]">
                        {selectedStudentIds.length} student{selectedStudentIds.length === 1 ? '' : 's'} selected
                      </span>
                      {!allVisibleSelected && filteredStudents.length > 0 && (
                        <button
                          type="button"
                          onClick={toggleSelectAllVisible}
                          className="text-xs text-[#9AEFFF] hover:underline"
                        >
                          Select all {filteredStudents.length} shown
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStudentIds([]);
                          setShowBulkCodePanel(false);
                        }}
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Clear selection
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isSuperAdmin && (
                        <>
                          <div className="inline-flex items-center gap-1 bg-[#000000] border border-[#232A38] rounded-md p-0.5">
                            <select
                              value={bulkBatchTargetId}
                              onChange={(e) => setBulkBatchTargetId(e.target.value)}
                              aria-label="Target batch for selected students"
                              className="px-2 py-1 bg-transparent text-xs text-slate-200 focus:outline-none"
                            >
                              <option value="">Move to Batch...</option>
                              {batchesList.map((b) => (
                                <option key={b.id} value={String(b.id)}>
                                  {b.batchCode}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={bulkActionBusy || !bulkBatchTargetId}
                              onClick={() =>
                                void handleBulkStudentAction({
                                  action: 'ASSIGN_BATCH',
                                  targetBatchId: Number(bulkBatchTargetId),
                                })
                              }
                              className="px-2.5 py-1 rounded bg-[#00F0FF]/15 text-[#00F0FF] hover:bg-[#00F0FF]/25 text-xs font-semibold disabled:opacity-40"
                            >
                              Assign
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={bulkActionBusy}
                            onClick={() => void handleBulkStudentAction({ action: 'ROTATE_CODES' })}
                            className="px-3 py-1.5 rounded-md bg-[#00FF9D]/12 border border-[#00FF9D]/45 hover:bg-[#00FF9D]/22 text-[#00FF9D] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                            title="Generate fresh random access codes for every selected student"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Rotate Codes
                          </button>

                          <button
                            type="button"
                            disabled={bulkActionBusy}
                            onClick={() => setShowBulkCodePanel((v) => !v)}
                            className={`px-3 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1.5 ${
                              showBulkCodePanel
                                ? 'bg-[#00F0FF] text-[#000000] border-[#00F0FF]'
                                : 'bg-[#06070A] border-[#00F0FF]/50 text-[#9AEFFF] hover:bg-[#00F0FF]/15'
                            }`}
                          >
                            <KeyRound className="w-3.5 h-3.5" /> Set Custom / Pattern Codes
                          </button>

                          <button
                            type="button"
                            disabled={bulkActionBusy}
                            onClick={() => void handleBulkStudentAction({ action: 'SET_ACTIVE', isActive: true })}
                            className="px-2.5 py-1.5 rounded-md bg-[#06070A] border border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/15 text-xs font-medium disabled:opacity-50"
                          >
                            Enable
                          </button>
                          <button
                            type="button"
                            disabled={bulkActionBusy}
                            onClick={() => void handleBulkStudentAction({ action: 'SET_ACTIVE', isActive: false })}
                            className="px-2.5 py-1.5 rounded-md bg-[#06070A] border border-rose-500/45 text-rose-300 hover:bg-rose-500/15 text-xs font-medium disabled:opacity-50"
                          >
                            Disable
                          </button>
                          <button
                            type="button"
                            disabled={bulkActionBusy}
                            onClick={() => void handleBulkStudentAction({ action: 'RECOVER_SESSIONS' })}
                            className="px-2.5 py-1.5 rounded-md bg-amber-400/15 border border-amber-400/50 text-amber-200 hover:bg-amber-400/25 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Unlock className="w-3.5 h-3.5" /> Unlock Sessions
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        disabled={proctorBulkBusy || bulkActionBusy}
                        onClick={() =>
                          void handleBulkProctorClear({
                            mode: 'REAL',
                            scope: 'SELECTED',
                            officialStudentIds: selectedStudentIds,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-md bg-[#00FF9D]/15 border border-[#00FF9D]/55 text-[#9FFFD9] hover:bg-[#00FF9D]/25 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      >
                        <Shield className="w-3.5 h-3.5" />{' '}
                        {proctorBulkBusy ? 'Clearing...' : 'Clear Strikes & Unlock'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const chosen = studentsList.filter((st) => selectedIdSet.has(st.id));
                          setBulkDeleteConfirm({
                            mode: 'SELECTED',
                            studentIds: chosen.map((st) => st.id),
                            competitionIds: [],
                            previewLabels: chosen.slice(0, 6).map((st) => `${st.fullName} (${st.competitionId})`),
                          });
                        }}
                        className="px-3.5 py-1.5 rounded-md bg-[#FF4267] hover:bg-[#ff5a7a] text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove Selected ({selectedStudentIds.length})
                      </button>
                    </div>
                  </div>

                  {/* Super Admin Bulk Custom / Sequential Pattern Code Editor */}
                  {isSuperAdmin && showBulkCodePanel && (
                    <div className="pt-3 border-t border-[#1E2A3A] flex flex-wrap items-end gap-3">
                      <div className="inline-flex rounded-md bg-[#000000] border border-[#232A38] p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setBulkCodeMode('PATTERN')}
                          className={`px-2.5 py-1 rounded font-semibold ${
                            bulkCodeMode === 'PATTERN' ? 'bg-[#00F0FF] text-[#000000]' : 'text-slate-300'
                          }`}
                        >
                          Sequential Pattern
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkCodeMode('EXACT')}
                          className={`px-2.5 py-1 rounded font-semibold ${
                            bulkCodeMode === 'EXACT' ? 'bg-[#00F0FF] text-[#000000]' : 'text-slate-300'
                          }`}
                        >
                          Exact Custom Code
                        </button>
                      </div>

                      {bulkCodeMode === 'PATTERN' ? (
                        <>
                          <div>
                            <label className="block text-[11px] font-mono text-slate-400 mb-1">Prefix</label>
                            <input
                              value={bulkCodePrefix}
                              onChange={(e) => setBulkCodePrefix(e.target.value.toUpperCase())}
                              placeholder="MVA25"
                              maxLength={16}
                              className="w-28 px-2.5 py-1.5 rounded bg-[#000000] border border-[#232A38] font-mono text-xs uppercase text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-mono text-slate-400 mb-1">Start #</label>
                            <input
                              type="number"
                              min={0}
                              max={999999}
                              value={bulkCodeStart}
                              onChange={(e) => setBulkCodeStart(Number(e.target.value) || 0)}
                              className="w-24 px-2.5 py-1.5 rounded bg-[#000000] border border-[#232A38] font-mono text-xs text-white"
                            />
                          </div>
                          <div className="text-xs font-mono text-[#00FF9D] pb-1.5">
                            Preview: {(bulkCodePrefix.replace(/[^A-Z0-9]/g, '') || 'MVA')}-
                            {String(bulkCodeStart).padStart(3, '0')} →{' '}
                            {(bulkCodePrefix.replace(/[^A-Z0-9]/g, '') || 'MVA')}-
                            {String(bulkCodeStart + Math.max(0, selectedStudentIds.length - 1)).padStart(3, '0')}
                          </div>
                        </>
                      ) : (
                        <div className="flex items-end gap-2">
                          <div>
                            <label className="block text-[11px] font-mono text-slate-400 mb-1">
                              Custom Access Code (4–32 chars)
                            </label>
                            <input
                              value={bulkCodeExact}
                              onChange={(e) => setBulkCodeExact(e.target.value.toUpperCase())}
                              placeholder="e.g. MVA-BATCH-2026"
                              maxLength={32}
                              className="w-52 px-2.5 py-1.5 rounded bg-[#000000] border border-[#232A38] font-mono text-xs uppercase text-white"
                            />
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={
                          bulkActionBusy ||
                          (bulkCodeMode === 'EXACT' && bulkCodeExact.trim().length < 4)
                        }
                        onClick={() =>
                          void handleBulkStudentAction({
                            action: 'SET_CUSTOM_CODE',
                            codeMode: bulkCodeMode,
                            prefix: bulkCodePrefix,
                            startNumber: bulkCodeStart,
                            customCode: bulkCodeExact,
                          })
                        }
                        className="px-3.5 py-1.5 rounded-md bg-[#00F0FF] text-[#000000] text-xs font-bold hover:bg-[#5ce2ff] disabled:opacity-40"
                      >
                        {bulkActionBusy ? 'Applying...' : `Apply to ${selectedStudentIds.length} Selected`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible CSV Import */}
              {showCsvImport && (
                <div className="bg-[#06070A] border border-[#00F0FF]/40 rounded-lg p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold">Bulk CSV Roster Import</h3>
                    <div className="flex items-center gap-3">
                      <label className="text-xs text-[#00FF9D] hover:underline cursor-pointer flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" /> Upload .CSV File
                        <input
                          type="file"
                          accept=".csv,.txt,text/csv"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            handleReadCsvFile(f, (text, name) => {
                              setCsvText(text);
                              notify('INFO', `Loaded ${name} into CSV Import.`);
                            });
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setCsvText(SAMPLE_ROSTER_CSV)}
                        className="text-xs text-[#00F0FF] hover:underline"
                      >
                        Load Sample CSV
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <select
                      value={importBatchId}
                      onChange={(e) => setImportBatchId(e.target.value)}
                      className="px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm"
                    >
                      <option value="">Select Target Batch...</option>
                      {batchesList.map((b) => (
                        <option key={b.id} value={String(b.id)}>
                          {b.batchCode} — {b.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!csvText.trim() || !importBatchId}
                      onClick={handleImportCsv}
                      className="px-4 py-2 rounded-md bg-[#00F0FF] text-[#000000] text-xs font-semibold hover:bg-[#5ce2ff] disabled:opacity-40"
                    >
                      Import Students
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="competition_id,full_name,class,section"
                    className="w-full p-3 rounded-md bg-[#000000] border border-[#232A38] font-mono text-xs text-slate-200 focus:outline-none focus:border-[#00F0FF]"
                  />
                </div>
              )}

              {/* Collapsible CSV Remove Students Panel */}
              {showCsvRemove && (
                <div className="bg-[#0A0507] border border-[#FF4267]/50 rounded-lg p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-[#FFE4EA]">
                        Bulk Remove Students via CSV File
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Upload a .csv file or paste Competition IDs (first column of any roster CSV or one ID per line).
                      </p>
                    </div>
                    <label className="px-3 py-1.5 rounded-md bg-[#160A0E] border border-[#FF4267]/60 text-xs font-semibold text-[#FFE4EA] hover:bg-[#241016] cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-[#FF4267]" />
                      {removeCsvFileName ? `Change File (${removeCsvFileName})` : 'Choose .CSV File'}
                      <input
                        type="file"
                        accept=".csv,.txt,text/csv"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          handleReadCsvFile(f, (text, name) => {
                            setRemoveCsvText(text);
                            setRemoveCsvFileName(name);
                          });
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  <textarea
                    rows={4}
                    value={removeCsvText}
                    onChange={(e) => {
                      setRemoveCsvText(e.target.value);
                      if (!e.target.value.trim()) setRemoveCsvFileName(null);
                    }}
                    placeholder={`competition_id\nMVA-CS-1001\nMVA-CS-1002`}
                    className="w-full p-3 rounded-md bg-[#000000] border border-[#3B1B25] font-mono text-xs text-slate-200 focus:outline-none focus:border-[#FF4267]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-mono text-slate-300">
                      {parsedRemoveCsv.allIds.length === 0 ? (
                        <span className="text-slate-500">No Competition IDs loaded yet.</span>
                      ) : (
                        <>
                          <span className="text-[#00FF9D]">{parsedRemoveCsv.matched.length} matched</span> in roster
                          {parsedRemoveCsv.unmatched.length > 0 && (
                            <span className="text-amber-300 ml-2">
                              · {parsedRemoveCsv.unmatched.length} not found
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={parsedRemoveCsv.matched.length === 0}
                        onClick={() => {
                          setSelectedStudentIds(parsedRemoveCsv.matched.map((st) => st.id));
                          notify(
                            'INFO',
                            `Selected ${parsedRemoveCsv.matched.length} matched students in the roster table.`
                          );
                        }}
                        className="px-3 py-1.5 rounded-md bg-[#06070A] border border-[#00F0FF]/50 text-[#00F0FF] text-xs font-semibold hover:bg-[#00F0FF]/10 disabled:opacity-40"
                      >
                        Select Matched in Table ({parsedRemoveCsv.matched.length})
                      </button>
                      <button
                        type="button"
                        disabled={parsedRemoveCsv.allIds.length === 0}
                        onClick={() => {
                          setBulkDeleteConfirm({
                            mode: 'CSV',
                            studentIds: [],
                            competitionIds: parsedRemoveCsv.allIds,
                            previewLabels:
                              parsedRemoveCsv.matched.length > 0
                                ? parsedRemoveCsv.matched
                                    .slice(0, 6)
                                    .map((st) => `${st.fullName} (${st.competitionId})`)
                                : parsedRemoveCsv.allIds.slice(0, 6),
                            notFoundCount: parsedRemoveCsv.unmatched.length,
                          });
                        }}
                        className="px-4 py-1.5 rounded-md bg-[#FF4267] text-white text-xs font-semibold hover:bg-[#ff5a7a] disabled:opacity-40 flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove from CSV (
                        {parsedRemoveCsv.matched.length || parsedRemoveCsv.allIds.length})
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Student Roster Table with Multi-Select Checkboxes, Access Code Visibility & 1-Click Copy */}
              <div className="bg-[#06070A] border border-[#1E2430] rounded-lg overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#000000] border-b border-[#1E2430] text-xs text-slate-400">
                    <tr>
                      <th className="w-10 px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          ref={(el) => {
                            if (el) el.indeterminate = someVisibleSelected;
                          }}
                          onChange={toggleSelectAllVisible}
                          aria-label="Select all visible students"
                          className="w-4 h-4 accent-[#00F0FF] cursor-pointer"
                        />
                      </th>
                      <th className="text-left px-4 py-3 font-medium">Student</th>
                      <th className="text-left px-4 py-3 font-medium">Class</th>
                      <th className="text-left px-4 py-3 font-medium">Batch</th>
                      <th className="text-left px-4 py-3 font-medium">Access Code</th>
                      <th className="text-left px-4 py-3 font-medium">Timing</th>
                      <th className="text-left px-4 py-3 font-medium">Status</th>
                      <th className="text-right px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#161B24]">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                          No students match the current search or filter.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((st) => {
                        const visible = revealAllCodes || Boolean(revealedIds[st.id]);
                        const selected = selectedIdSet.has(st.id);
                        const copyId = `student-code-${st.id}`;
                        return (
                          <tr
                            key={st.id}
                            className={selected ? 'bg-[#00F0FF]/[0.07] hover:bg-[#00F0FF]/[0.11]' : 'hover:bg-[#0D1017]'}
                          >
                            <td className="w-10 px-4 py-3 text-center">
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleSelectStudent(st.id)}
                                aria-label={`Select ${st.fullName}`}
                                className="w-4 h-4 accent-[#00F0FF] cursor-pointer"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-medium text-[#E5F1FF]">{st.fullName}</div>
                              <div className="font-mono text-xs text-[#00F0FF]">{st.competitionId}</div>
                            </td>
                            <td className="px-4 py-3 text-slate-300">
                              {st.className}-{st.section}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-300">
                              {st.batchCode || 'UNASSIGNED'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {isSuperAdmin && inlineCodeEditId === st.id ? (
                                <div className="inline-flex items-center gap-1 bg-[#000000] border border-[#00F0FF] rounded px-1.5 py-1">
                                  <input
                                    value={inlineCodeDraft}
                                    onChange={(e) => setInlineCodeDraft(e.target.value.toUpperCase())}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        void handleSaveInlineCode(st.id, false);
                                      } else if (e.key === 'Escape') {
                                        setInlineCodeEditId(null);
                                      }
                                    }}
                                    placeholder="CODE-1234"
                                    maxLength={32}
                                    autoFocus
                                    className="w-28 bg-transparent font-mono text-xs uppercase text-[#00FF9D] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={inlineCodeBusy}
                                    onClick={() => setInlineCodeDraft(generateClientPreviewCode())}
                                    className="p-0.5 text-slate-400 hover:text-[#FCD34D]"
                                    title="Generate random code"
                                  >
                                    <Sparkles className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={inlineCodeBusy}
                                    onClick={() => void handleSaveInlineCode(st.id, false)}
                                    className="p-0.5 text-emerald-400 hover:text-emerald-300"
                                    title="Save custom access code"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={inlineCodeBusy}
                                    onClick={() => setInlineCodeEditId(null)}
                                    className="p-0.5 text-slate-400 hover:text-rose-400"
                                    title="Cancel"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : st.accessCode ? (
                                <div className="inline-flex items-center gap-1.5 bg-[#000000] border border-[#1E2430] rounded px-2.5 py-1">
                                  <span className="font-mono text-xs tracking-wider text-emerald-300">
                                    {visible ? st.accessCode : '•••••••••'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleReveal(st.id)}
                                    className="text-slate-400 hover:text-[#E5F1FF] p-0.5"
                                    title={visible ? 'Hide access code' : 'Show access code'}
                                  >
                                    {visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(copyId, st.accessCode!)}
                                    className="text-slate-400 hover:text-[#00F0FF] p-0.5"
                                    title="Copy access code"
                                  >
                                    {copiedKey === copyId ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  {isSuperAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => startInlineCodeEdit(st)}
                                      className="text-slate-400 hover:text-[#FCD34D] p-0.5"
                                      title="Edit custom access code inline"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleResetCode(st.id)}
                                    className="text-xs text-[#00F0FF] hover:underline font-mono"
                                  >
                                    Generate Code
                                  </button>
                                  {isSuperAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => startInlineCodeEdit(st)}
                                      className="text-xs text-[#FCD34D] hover:underline font-mono"
                                    >
                                      Set Custom
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {(() => {
                                const baseElapsed = st.elapsedMs ?? 0;
                                const liveElapsed = st.isTimerRunning
                                  ? baseElapsed + Math.max(0, nowMs - timingSyncedAtMs)
                                  : baseElapsed;
                                const startedLabel = st.startedPlayingAt
                                  ? new Date(st.startedPlayingAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                  : null;
                                const finishedLabel = st.completedGameAt
                                  ? new Date(st.completedGameAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                  : null;
                                const hasStarted = liveElapsed > 0 || Boolean(st.startedPlayingAt) || Boolean(st.completedGameAt);
                                return (
                                  <div className="font-mono text-xs tabular-nums">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={
                                          st.completedGameAt
                                            ? 'text-[#00FF9D] font-bold'
                                            : st.isTimerRunning
                                              ? 'text-[#00F0FF] font-bold'
                                              : hasStarted
                                                ? 'text-amber-300 font-semibold'
                                                : 'text-slate-500'
                                        }
                                      >
                                        {hasStarted ? formatDurationMs(liveElapsed) : '—'}
                                      </span>
                                      {st.isTimerRunning && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#00F0FF]/15 text-[#00F0FF] text-[9px] font-bold">
                                          <span className="w-1.5 h-1.5 rounded-full bg-[#00FF9D] animate-pulse" />
                                          LIVE
                                        </span>
                                      )}
                                      {!st.isTimerRunning && st.completedGameAt && (
                                        <span className="px-1.5 py-0.5 rounded bg-[#00FF9D]/15 text-[#00FF9D] text-[9px] font-bold">
                                          DONE
                                        </span>
                                      )}
                                      {!st.isTimerRunning && !st.completedGameAt && hasStarted && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 text-[9px] font-bold">
                                          PAUSED
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-500 mt-0.5">
                                      {finishedLabel
                                        ? `${startedLabel ? `${startedLabel} → ` : ''}${finishedLabel}`
                                        : startedLabel
                                          ? `Started ${startedLabel}`
                                          : 'Not started'}
                                    </div>
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <span className={st.isActive ? 'text-emerald-400' : 'text-rose-400'}>
                                {st.isActive ? 'Active' : 'Disabled'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setXrayStudentId(st.id)}
                                  className="px-2.5 py-1.5 text-xs rounded bg-[#C4B5FD]/14 border border-[#C4B5FD]/45 text-[#E0D4FF] hover:bg-[#C4B5FD]/25 inline-flex items-center gap-1"
                                  title="Inspect 100-station matrix & root interventions"
                                >
                                  <Crosshair className="w-3 h-3" /> X-Ray
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditStudentModal(st)}
                                className="px-2.5 py-1.5 text-xs rounded bg-[#000000] border border-[#232A38] hover:border-[#00F0FF] inline-flex items-center gap-1"
                              >
                                <Pencil className="w-3 h-3" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetCode(st.id)}
                                className="px-2.5 py-1.5 text-xs rounded bg-[#000000] border border-[#232A38] hover:border-[#00F0FF] inline-flex items-center gap-1"
                                title="Generate a fresh access code"
                              >
                                <RotateCcw className="w-3 h-3" /> Reset Code
                              </button>
                              <button
                                type="button"
                                disabled={recoveringId === st.id}
                                onClick={() => handleRecoverSession(st.id)}
                                className="px-2.5 py-1.5 text-xs rounded bg-amber-400/15 border border-amber-400/50 text-amber-200 hover:bg-amber-400/25 inline-flex items-center gap-1"
                              >
                                <Unlock className="w-3 h-3" /> Unlock
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(st)}
                                className="px-2.5 py-1.5 text-xs rounded bg-[#FF4267]/15 border border-[#FF4267]/50 text-[#FFE4EA] hover:bg-[#FF4267]/30 inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" /> Remove
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =================================================================
           * LIVE MONITOR & 1-CLICK SESSION RECOVERY TAB
           * ================================================================= */}
          {tab === 'MONITOR' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ['ALL', 'All'],
                      ['ONLINE', 'Online'],
                      ['LOCKED', `Proctor Alerts (${proctorAlertRows.length})`],
                      ['NEEDS_RECOVERY', 'Needs Recovery / Offline'],
                      ['COMPLETED', 'Completed'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setMonitorFilter(val)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                        monitorFilter === val
                          ? val === 'LOCKED'
                            ? 'bg-[#FF2A5F]/20 border-[#FF2A5F] text-[#FF85A1] font-semibold'
                            : 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#00F0FF]'
                          : val === 'LOCKED' && lockedMonitorRows.length > 0
                            ? 'bg-[#FF2A5F]/10 border-[#FF2A5F]/60 text-[#FF85A1] hover:bg-[#FF2A5F]/20'
                            : 'bg-[#06070A] border-[#1E2430] text-slate-400 hover:text-[#E5F1FF]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={monitorSearch}
                      onChange={(e) => setMonitorSearch(e.target.value)}
                      placeholder="Filter participant..."
                      className="pl-8 pr-3 py-1.5 rounded-md bg-[#06070A] border border-[#1E2430] text-xs focus:outline-none focus:border-[#00F0FF]"
                    />
                  </div>
                  <select
                    value={batchFilter}
                    onChange={(e) => setBatchFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-md bg-[#06070A] border border-[#1E2430] text-xs"
                  >
                    <option value="">All Batches</option>
                    {batchesList.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.batchCode}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={exportingCsv !== null}
                    onClick={() => void handleExportMonitorCsv()}
                    className="px-3 py-1.5 rounded-md bg-[#00F0FF]/12 border border-[#00F0FF]/45 hover:bg-[#00F0FF]/22 text-[#8BF7FF] font-mono text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{exportingCsv === 'MONITOR' ? 'Exporting CSV...' : 'Export Scores & Timing CSV'}</span>
                  </button>
                  {(() => {
                    const flaggedMonitorIds = filteredMonitor
                      .filter((m) => m.proctorLocked || (m.proctorWarningsCount ?? 0) > 0)
                      .map((m) => m.studentId);
                    if (flaggedMonitorIds.length === 0) return null;
                    return (
                      <button
                        type="button"
                        disabled={proctorBulkBusy}
                        onClick={() =>
                          void handleBulkProctorClear({
                            mode: 'REAL',
                            scope: 'SELECTED',
                            officialStudentIds: flaggedMonitorIds,
                          })
                        }
                        className="px-3 py-1.5 rounded-md bg-[#00FF9D] hover:bg-[#52FFC0] text-[#020509] font-mono text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>
                          {proctorBulkBusy
                            ? 'Clearing...'
                            : `Clear Strikes & Unlock All (${flaggedMonitorIds.length})`}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </div>

              <div className="bg-[#06070A] border border-[#1E2430] rounded-lg overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#000000] border-b border-[#1E2430] text-xs text-slate-400">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Participant</th>
                      <th className="text-left px-4 py-3 font-medium">Access Code</th>
                      <th className="text-left px-4 py-3 font-medium">Sector</th>
                      <th className="text-left px-4 py-3 font-medium">Score (Correct / Incorrect)</th>
                      <th className="text-left px-4 py-3 font-medium">Timing (Stopwatch)</th>
                      <th className="text-left px-4 py-3 font-medium">Connection</th>
                      <th className="text-right px-4 py-3 font-medium">Session Recovery</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#161B24]">
                    {filteredMonitor.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                          No participants match this view.
                        </td>
                      </tr>
                    ) : (
                      filteredMonitor.map((m) => {
                        const pct = Math.min(100, Math.round((m.completedChallenges / (m.totalChallenges || TOTAL_CHALLENGES)) * 100));
                        const copyId = `mon-code-${m.studentId}`;
                        return (
                          <tr key={m.studentId} className="hover:bg-[#0D1017]">
                            <td className="px-4 py-3">
                              <div className="font-medium text-[#E5F1FF]">{m.fullName}</div>
                              <div className="font-mono text-xs text-slate-400">
                                <span className="text-[#00F0FF]">{m.competitionId}</span> · {m.batchCode || '—'} · {m.className}-{m.section}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {m.accessCode ? (
                                <button
                                  type="button"
                                  onClick={() => handleCopy(copyId, m.accessCode!)}
                                  className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-300 bg-[#000000] border border-[#1E2430] hover:border-[#00F0FF] px-2.5 py-1 rounded"
                                  title="Click to copy access code"
                                >
                                  <span>{m.accessCode}</span>
                                  {copiedKey === copyId ? (
                                    <Check className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3 text-slate-500" />
                                  )}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-500">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-300">CH 0{m.currentChapter}</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                                <span className="text-emerald-300 font-semibold">{m.correctChallenges} ok</span>
                                <span className="text-amber-300">{m.incorrectChallenges} wrong</span>
                                <span className="text-slate-400">
                                  ({m.completedChallenges}/{m.totalChallenges || TOTAL_CHALLENGES})
                                </span>
                              </div>
                              <div className="w-36 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1.5">
                                <div className="h-full bg-[#00F0FF]" style={{ width: `${pct}%` }} />
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {(() => {
                                const baseElapsed = m.elapsedMs ?? 0;
                                const liveElapsed = m.isTimerRunning
                                  ? baseElapsed + Math.max(0, nowMs - timingSyncedAtMs)
                                  : baseElapsed;
                                const startedLabel = m.startedPlayingAt
                                  ? new Date(m.startedPlayingAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                  : null;
                                const finishedLabel = m.completedGameAt
                                  ? new Date(m.completedGameAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                  : null;
                                const hasStarted = liveElapsed > 0 || Boolean(m.startedPlayingAt) || Boolean(m.completedGameAt);
                                return (
                                  <div className="font-mono text-xs tabular-nums">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={
                                          m.completedGameAt
                                            ? 'text-[#00FF9D] font-bold text-sm'
                                            : m.isTimerRunning
                                              ? 'text-[#00F0FF] font-bold text-sm'
                                              : hasStarted
                                                ? 'text-amber-300 font-semibold text-sm'
                                                : 'text-slate-500'
                                        }
                                      >
                                        {hasStarted ? formatDurationMs(liveElapsed) : '00:00:00'}
                                      </span>
                                      {m.isTimerRunning && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#00F0FF]/15 border border-[#00F0FF]/35 text-[#00F0FF] text-[9px] font-bold">
                                          <span className="w-1.5 h-1.5 rounded-full bg-[#00FF9D] animate-pulse" />
                                          LIVE
                                        </span>
                                      )}
                                      {!m.isTimerRunning && m.completedGameAt && (
                                        <span className="px-1.5 py-0.5 rounded bg-[#00FF9D]/15 border border-[#00FF9D]/35 text-[#00FF9D] text-[9px] font-bold">
                                          FINAL
                                        </span>
                                      )}
                                      {!m.isTimerRunning && !m.completedGameAt && hasStarted && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[9px] font-bold">
                                          PAUSED
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                      {finishedLabel
                                        ? `${startedLabel ? `${startedLabel} → ` : ''}${finishedLabel}`
                                        : startedLabel
                                          ? `Started ${startedLabel}`
                                          : 'Timer idle'}
                                    </div>
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={
                                    m.sessionStatus === 'COMPLETED'
                                      ? 'text-[#00F0FF] font-semibold'
                                      : m.connectionState === 'ONLINE'
                                        ? 'text-emerald-400 font-semibold'
                                        : 'text-amber-300'
                                  }
                                >
                                  {m.sessionStatus === 'COMPLETED' ? 'Completed' : m.connectionState}
                                </span>
                                {m.proctorLocked ? (
                                  <span
                                    title={m.proctorLastViolation || 'Locked due to proctoring violations'}
                                    className="px-1.5 py-0.5 rounded bg-[#FF2A5F]/25 border border-[#FF2A5F]/75 font-mono text-[10px] font-bold text-[#FFD5E0]"
                                  >
                                    LOCKED ({m.proctorWarningsCount})
                                  </span>
                                ) : (m.proctorWarningsCount ?? 0) > 0 ? (
                                  <span
                                    title={m.proctorLastViolation || 'Proctoring warning issued'}
                                    className="px-1.5 py-0.5 rounded bg-[#FFB800]/20 border border-[#FFB800]/60 font-mono text-[10px] font-bold text-[#FFE599]"
                                  >
                                    WARN {m.proctorWarningsCount}/{PROCTOR_MAX_WARNINGS}
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {formatHeartbeatAge(m.lastHeartbeatAt, nowMs)}
                                {m.proctorLastViolation ? ` · ${m.proctorLastViolation.slice(0, 32)}` : ''}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                              {(m.proctorLocked || (m.proctorWarningsCount ?? 0) > 0) && (
                                <button
                                  type="button"
                                  disabled={unlockingProctorId === m.studentId}
                                  onClick={() => void handleUnlockProctor(m.studentId)}
                                  className="px-2.5 py-1.5 rounded-md bg-[#00FF9D]/18 border border-[#00FF9D]/65 text-[#00FF9D] hover:bg-[#00FF9D] hover:text-[#020509] text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                                  title="Admin: Unlock student workstation and clear proctoring warnings"
                                >
                                  <Unlock className="w-3.5 h-3.5" />
                                  {unlockingProctorId === m.studentId
                                    ? 'Unlocking...'
                                    : m.proctorLocked
                                      ? 'Unlock Screen'
                                      : 'Clear Strikes'}
                                </button>
                              )}
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setXrayStudentId(m.studentId)}
                                  className="px-2.5 py-1.5 rounded-md bg-[#C4B5FD]/14 border border-[#C4B5FD]/50 text-[#E0D4FF] hover:bg-[#C4B5FD]/25 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                                  title="Open Operator X-Ray & God Interventions"
                                >
                                  <Crosshair className="w-3.5 h-3.5" />
                                  X-Ray
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={recoveringId === m.studentId}
                                onClick={() => handleRecoverSession(m.studentId)}
                                className="px-3 py-1.5 rounded-md bg-amber-400/15 border border-amber-400/60 text-amber-200 hover:bg-amber-400/25 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                {recoveringId === m.studentId ? 'Recovering...' : 'Recover Session'}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =================================================================
           * RESULTS & QUALIFIERS TAB
           * ================================================================= */}
          {tab === 'RESULTS' && (
            <div className="space-y-6">
              {renderBatchPerformanceTable()}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="text-sm text-[#B8C4D4]">
                  Official Final Standings ranked by <strong className="text-[#00FF9D]">Correct Stations (highest first)</strong>, then{' '}
                  <strong className="text-[#00F0FF]">Official Time (fastest first)</strong>, then fewest wrong attempts.
                  {resultsData && (
                    <span className="ml-3 font-mono text-xs text-[#8B97AB] tabular-nums">
                      Valid Completions: {resultsData.totalValidCompletions}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleApproveQualifiers}
                    className="px-4 py-2 rounded-lg bg-[#00F0FF] text-[#000000] text-xs font-bold hover:bg-[#5CF6FF] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Approve Official Standings
                  </button>
                  <button
                    type="button"
                    disabled={exportingCsv !== null}
                    onClick={() => void handleExportCsv()}
                    className="px-3.5 py-2 rounded-lg bg-[#00FF9D]/12 border border-[#00FF9D]/45 hover:bg-[#00FF9D]/22 text-[#00FF9D] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>{exportingCsv === 'RESULTS' ? 'Exporting CSV...' : 'Export Scores & Timing CSV'}</span>
                  </button>
                </div>
              </div>

              <div className="bg-[#06070A] border border-[#1E2430] rounded-xl overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#000000] border-b border-[#1E2430] text-xs text-[#8B97AB]">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Rank</th>
                      <th className="text-left px-4 py-3 font-medium">Batch Rank</th>
                      <th className="text-left px-4 py-3 font-medium">Student</th>
                      <th className="text-left px-4 py-3 font-medium">Class</th>
                      <th className="text-right px-4 py-3 font-medium">Correct</th>
                      <th className="text-right px-4 py-3 font-medium">Incorrect</th>
                      <th className="text-right px-4 py-3 font-medium">Official Time</th>
                      <th className="text-left px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#161B24]">
                    {!resultsData || resultsData.results.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                          No completed competition runs recorded yet.
                        </td>
                      </tr>
                    ) : (
                      resultsData.results.map((r) => (
                        <tr key={r.studentId} className="hover:bg-[#0D1017]">
                          <td className="px-4 py-3 font-mono font-bold text-[#00F0FF] tabular-nums">
                            {r.rankPosition ? `#${r.rankPosition}` : '—'}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap">
                            <span className="text-slate-300">{r.batchCode || `B${r.batchId}`}</span>
                            {r.batchRank ? (
                              <span
                                className={`ml-1.5 px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                                  r.batchRank <= QUALIFIERS_PER_BATCH
                                    ? 'bg-[#00FF9D]/14 border-[#00FF9D]/45 text-[#00FF9D]'
                                    : 'bg-white/[0.04] border-white/[0.1] text-slate-400'
                                }`}
                              >
                                #{r.batchRank}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-[#E5F1FF]">{r.fullName}</div>
                            <div className="font-mono text-xs text-slate-400">{r.competitionId}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-300">
                            {r.className}-{r.section}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-300 tabular-nums">
                            {r.correctChallenges} / {TOTAL_CHALLENGES}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-amber-300 tabular-nums">
                            {r.incorrectChallenges}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[#E5F1FF] tabular-nums">
                            {formatDurationMs(r.officialElapsedMs)}
                          </td>
                          <td className="px-4 py-3 text-xs font-mono">
                            {r.qualified ? (
                              <span className="text-emerald-400 font-semibold">APPROVED</span>
                            ) : (
                              <span className="text-slate-400">COMPLETED</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =================================================================
           * PROCTORING WARNINGS & LOCKED WORKSTATIONS TAB (SEPARATE FROM TECH INCIDENTS)
           * ================================================================= */}
          {tab === 'PROCTOR_ALERTS' && (
            <ProctorAlertsPanel
              data={proctorReports}
              onUnlockOfficial={handleUnlockProctor}
              onUnlockMock={handleUnlockMockProctor}
              onBulkClear={handleBulkProctorClear}
              busyKey={proctorBusyKey}
              bulkBusy={proctorBulkBusy}
            />
          )}

          {/* =================================================================
           * TECHNICAL INCIDENTS & SYSTEM AUDIT LOG TAB
           * ================================================================= */}
          {tab === 'INCIDENTS' && (() => {
            const visibleIncidents = incidents.filter((inc) => {
              const isAuto = Boolean(inc.autoReported ?? inc.reportedByAdminId === null);
              if (incidentFilter === 'OPEN') return inc.status !== 'RESOLVED';
              if (incidentFilter === 'AUTO') return isAuto;
              if (incidentFilter === 'MANUAL') return !isAuto;
              return true;
            });
            return (
            <div className="space-y-5">
              {/* Separation banner pointing to Warnings & Locked */}
              <div className="rounded-xl bg-[#070B12] border border-[#1E2430] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#9FB0C8]">
                  <strong className="text-[#00F0FF]">Auto-Reporting Active:</strong> Client crashes, unhandled exceptions, minigame sync errors, and server 5xx failures are automatically recorded below. Proctoring warnings &amp; locked screens are tracked separately.
                </div>
                <button
                  type="button"
                  onClick={() => setTab('PROCTOR_ALERTS')}
                  className="px-3 py-1.5 rounded-lg bg-[#FF2A5F]/14 border border-[#FF2A5F]/45 text-[#FF85A1] hover:bg-[#FF2A5F]/25 font-mono text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  View Warnings &amp; Locked ({totalProctorFlags})
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#06070A] border border-[#1E2430] rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold">Technical Errors &amp; Incidents</h2>
                    <p className="text-[11px] text-[#7F8C9F] mt-0.5">
                      {openTechIncidentsCount} open · {incidents.length} total recorded
                    </p>
                  </div>
                  {openTechIncidentsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleResolveAllIncidents()}
                      className="px-2.5 py-1 rounded-md bg-[#00FF9D]/12 border border-[#00FF9D]/40 text-[#00FF9D] hover:bg-[#00FF9D]/20 font-mono text-[11px] font-semibold cursor-pointer"
                    >
                      Resolve All Open
                    </button>
                  )}
                </div>

                {/* Filter strip */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['ALL', 'OPEN', 'AUTO', 'MANUAL'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setIncidentFilter(f)}
                      className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                        incidentFilter === f
                          ? 'bg-[#00F0FF] text-[#000000]'
                          : 'bg-[#000000] border border-[#232A38] text-[#9BA8BC] hover:text-white'
                      }`}
                    >
                      {f === 'ALL' ? 'All' : f === 'OPEN' ? 'Open' : f === 'AUTO' ? 'Auto-Reported' : 'Manual'}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <select
                    value={incidentCategory}
                    onChange={(e) => setIncidentCategory(e.target.value)}
                    className="px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-xs"
                  >
                    <option value="WORKSTATION">Workstation</option>
                    <option value="NETWORK">Network</option>
                    <option value="SESSION">Session</option>
                    <option value="MINIGAME">Minigame</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <input
                    value={incidentDesc}
                    onChange={(e) => setIncidentDesc(e.target.value)}
                    placeholder="Manually log a lab incident..."
                    className="flex-1 px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm"
                  />
                  <button
                    type="button"
                    disabled={incidentBusy || !incidentDesc.trim()}
                    onClick={handleLogIncident}
                    className="px-4 py-2 rounded-md bg-[#00F0FF] text-[#000000] text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {incidentBusy ? 'Logging...' : 'Log'}
                  </button>
                </div>

                <div className="divide-y divide-[#161B24] max-h-[26rem] overflow-y-auto">
                  {visibleIncidents.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      No technical incidents match this filter.
                    </div>
                  ) : (
                    visibleIncidents.map((inc) => {
                      const isAuto = Boolean(inc.autoReported ?? inc.reportedByAdminId === null);
                      const isResolved = inc.status === 'RESOLVED';
                      return (
                        <div key={String(inc.id)} className="py-3 flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  isAuto
                                    ? 'bg-[#FFB800]/16 border border-[#FFB800]/45 text-[#FCD34D]'
                                    : 'bg-[#00F0FF]/14 border border-[#00F0FF]/35 text-[#00F0FF]'
                                }`}
                              >
                                {isAuto ? 'AUTO' : 'MANUAL'}
                              </span>
                              <span className="text-[#00F0FF] font-semibold">{String(inc.category)}</span>
                              <span className="text-[#4B5568]">·</span>
                              <span className={isResolved ? 'text-emerald-400' : 'text-[#FF85A1]'}>
                                {String(inc.status)}
                              </span>
                              {inc.createdAt ? (
                                <span className="text-[#6F7D92] tabular-nums ml-1">
                                  {new Date(String(inc.createdAt)).toLocaleTimeString()}
                                </span>
                              ) : null}
                            </div>
                            <div className="text-sm text-slate-200 break-words">{String(inc.description)}</div>
                          </div>
                          {!isResolved && (
                            <button
                              type="button"
                              onClick={() => handleResolveIncident(Number(inc.id))}
                              className="px-2.5 py-1 rounded bg-[#000000] border border-[#232A38] hover:border-emerald-400 text-xs text-emerald-300 shrink-0 cursor-pointer"
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="bg-[#06070A] border border-[#1E2430] rounded-lg p-5 space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold">System &amp; Admin Audit Log</h2>
                  <p className="text-[11px] text-[#7F8C9F] mt-0.5">
                    Administrative actions &amp; session events (proctoring alerts are listed under Warnings &amp; Locked).
                  </p>
                </div>
                <div className="divide-y divide-[#161B24] max-h-[28rem] overflow-y-auto text-xs">
                  {auditLogs.length === 0 ? (
                    <div className="py-6 text-center text-slate-500">No audit entries yet.</div>
                  ) : (
                    auditLogs.map((log) => (
                      <div key={String(log.id)} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono text-[#00F0FF]">{String(log.action)}</span>
                          <span className="text-slate-400 ml-2">by {String(log.actorId || log.actor || 'SYSTEM')}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                          {log.createdAt ? new Date(String(log.createdAt)).toLocaleTimeString() : ''}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {adminProfile?.role === 'SUPER_ADMIN' && (
                <div className="lg:col-span-2 bg-[#06070A] border border-[#1E2430] rounded-lg p-5 space-y-4">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#F5F8FC]">
                      Add Additional Administrator Password
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Append an extra salted password to an administrator account without replacing existing passwords.
                    </p>
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!pwTargetUsername.trim() || pwNewValue.length < 8) {
                        notify('ERROR', 'Enter an admin username and a password of at least 8 characters.');
                        return;
                      }
                      setPwBusy(true);
                      try {
                        const res = await adminFetch('/api/admin/passwords', {
                          method: 'POST',
                          body: JSON.stringify({
                            username: pwTargetUsername.trim(),
                            password: pwNewValue,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) {
                          notify('ERROR', data.error || 'Could not add administrator password.');
                        } else {
                          setPwNewValue('');
                          notify(
                            'SUCCESS',
                            `Added password for "${data.username}" (${data.passwordCount} active passwords).`
                          );
                          await loadAll();
                        }
                      } catch {
                        notify('ERROR', 'Network error while updating administrator password.');
                      } finally {
                        setPwBusy(false);
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                  >
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Admin Username</label>
                      <input
                        type="text"
                        required
                        value={pwTargetUsername}
                        onChange={(e) => setPwTargetUsername(e.target.value)}
                        placeholder="Enter admin username"
                        className="w-full px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm text-white focus:outline-none focus:border-[#00F0FF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Additional Password</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={pwNewValue}
                        onChange={(e) => setPwNewValue(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm text-white focus:outline-none focus:border-[#00F0FF]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={pwBusy}
                      className="px-4 py-2 rounded-md bg-[#00F0FF] text-[#000000] font-semibold text-sm hover:bg-[#5CF6FF] disabled:opacity-50 transition-colors"
                    >
                      {pwBusy ? 'Saving...' : 'Add Password'}
                    </button>
                  </form>
                </div>
              )}
              </div>
            </div>
            );
          })()}

          {/* =================================================================
           * ISOLATED MOCK ARENA (20 Q) & GLOBAL MODE SWITCH
           * ================================================================= */}
          {tab === 'MOCK_ARENA' && (
            <MockArenaPanel
              adminFetch={adminFetch}
              getBearerToken={getBearerToken}
              systemMode={systemMode}
              onModeChanged={applySystemMode}
              isSuperAdmin={isSuperAdmin}
              notify={notify}
            />
          )}
        </main>
        <DeveloperFooter subtitle="MVA Chronosphere · Competition Command Center" />
      </div>

      {/* =====================================================================
       * ADD / EDIT STUDENT MODAL
       * ===================================================================== */}
      {studentModalMode && (
        <div
          className="fixed inset-0 z-50 bg-[#000000]/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveStudent}
            className="w-full max-w-md bg-[#06070A] border border-[#232A38] rounded-xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#E5F1FF]">
                {studentModalMode === 'ADD' ? 'Add New Student' : 'Edit Student Info'}
              </h2>
              <button
                type="button"
                onClick={() => setStudentModalMode(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Competition ID</label>
                <input
                  required
                  value={formCompetitionId}
                  onChange={(e) => setFormCompetitionId(e.target.value)}
                  placeholder="MVA-CS-1099"
                  className="w-full px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm uppercase focus:outline-none focus:border-[#00F0FF]"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Full Name</label>
                <input
                  required
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  placeholder="Student Full Name"
                  className="w-full px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm focus:outline-none focus:border-[#00F0FF]"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Class</label>
                <select
                  value={formClassName}
                  onChange={(e) => setFormClassName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm"
                >
                  <option value="9">Class 9</option>
                  <option value="10">Class 10</option>
                  <option value="11">Class 11</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Section</label>
                <input
                  value={formSection}
                  onChange={(e) => setFormSection(e.target.value)}
                  placeholder="A"
                  className="w-full px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm uppercase"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Assigned Batch</label>
                <select
                  value={formBatchId}
                  onChange={(e) => setFormBatchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm"
                >
                  <option value="">Unassigned</option>
                  {batchesList.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.batchCode} — {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#00F0FF]" />
                  Access Code {studentModalMode === 'ADD' ? '(leave blank to auto-generate)' : '(leave unchanged or set new)'}
                </label>
                <div className="flex gap-2">
                  <input
                    value={formAccessCode}
                    onChange={(e) => setFormAccessCode(e.target.value.toUpperCase())}
                    placeholder="e.g. MVA1-1099"
                    maxLength={32}
                    className="flex-1 px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm uppercase focus:outline-none focus:border-[#00F0FF]"
                  />
                  <button
                    type="button"
                    onClick={() => setFormAccessCode(generateClientPreviewCode())}
                    className="px-3 py-2 rounded-md bg-[#0B111C] border border-[#232A38] hover:border-[#00F0FF] text-xs font-mono text-[#9AEFFF] inline-flex items-center gap-1 shrink-0"
                    title="Generate random access code"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Random
                  </button>
                </div>
              </div>

              {studentModalMode === 'EDIT' && (
                <label className="col-span-2 flex items-center justify-between text-xs text-slate-300 pt-1 cursor-pointer">
                  <span>Account Active (Allowed to Sign In)</span>
                  <input
                    type="checkbox"
                    checked={formIsActive}
                    onChange={(e) => setFormIsActive(e.target.checked)}
                    className="w-4 h-4 accent-[#35D9FF]"
                  />
                </label>
              )}
            </div>

            {studentFormError && (
              <div className="rounded-md bg-[#FF4267]/12 border border-[#FF4267]/50 px-3 py-2 text-xs text-[#FFE4EA]">
                {studentFormError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudentModalMode(null)}
                className="px-4 py-2 rounded-md bg-[#000000] border border-[#232A38] text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={studentFormBusy}
                className="px-5 py-2 rounded-md bg-[#00F0FF] text-[#000000] text-xs font-semibold hover:bg-[#5ce2ff] disabled:opacity-50"
              >
                {studentFormBusy ? 'Saving...' : studentModalMode === 'ADD' ? 'Create Student' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
       * SUPER ADMIN EDIT BATCH MODAL
       * ===================================================================== */}
      {isSuperAdmin && editingBatch && (
        <div
          className="fixed inset-0 z-50 bg-[#000000]/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveBatchEdit}
            className="w-full max-w-md bg-[#06070A] border border-[#00F0FF]/45 rounded-xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#E5F1FF]">
                Edit Batch Settings
              </h2>
              <button
                type="button"
                onClick={() => setEditingBatch(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Batch Code</label>
                <input
                  required
                  value={editBatchCode}
                  onChange={(e) => setEditBatchCode(e.target.value.toUpperCase())}
                  placeholder="BATCH-ALPHA"
                  maxLength={32}
                  className="w-full px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm uppercase focus:outline-none focus:border-[#00F0FF]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Batch Name</label>
                <input
                  required
                  value={editBatchName}
                  onChange={(e) => setEditBatchName(e.target.value)}
                  maxLength={120}
                  className="w-full px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm focus:outline-none focus:border-[#00F0FF]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Question Set (1–5)</label>
                <select
                  value={editBatchQuestionSet}
                  onChange={(e) => setEditBatchQuestionSet(Number(e.target.value) || 1)}
                  className="w-full px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm text-[#00F0FF] focus:outline-none focus:border-[#00F0FF]"
                >
                  <option value={1}>Set 1 · Alpha Meridian (100 Q)</option>
                  <option value={2}>Set 2 · Beta Solstice (100 Q)</option>
                  <option value={3}>Set 3 · Gamma Horizon (100 Q)</option>
                  <option value={4}>Set 4 · Delta Zenith (100 Q)</option>
                  <option value={5}>Set 5 · Epsilon Apex (100 Q)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Duration (minutes · 15–360)</label>
                <input
                  type="number"
                  required
                  min={15}
                  max={360}
                  value={editBatchDuration}
                  onChange={(e) => setEditBatchDuration(Number(e.target.value) || DEFAULT_BATCH_DURATION_MINUTES)}
                  className="w-full px-3.5 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm focus:outline-none focus:border-[#00F0FF]"
                />
              </div>
            </div>

            {editBatchError && (
              <div className="rounded-md bg-[#FF4267]/12 border border-[#FF4267]/50 px-3 py-2 text-xs text-[#FFE4EA]">
                {editBatchError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingBatch(null)}
                className="px-4 py-2 rounded-md bg-[#000000] border border-[#232A38] text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editBatchBusy}
                className="px-5 py-2 rounded-md bg-[#00F0FF] text-[#000000] text-xs font-semibold hover:bg-[#5ce2ff] disabled:opacity-50"
              >
                {editBatchBusy ? 'Saving...' : 'Save Batch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
       * DELETE CONFIRMATION MODAL
       * ===================================================================== */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#000000]/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-[#06070A] border border-[#FF4267]/50 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#E5F1FF]">Remove Student?</h2>
            <p className="text-sm text-slate-300">
              Permanently remove <strong>{deleteTarget.fullName}</strong> (
              <span className="font-mono text-[#00F0FF]">{deleteTarget.competitionId}</span>) and their session progress?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-md bg-[#000000] border border-[#232A38] text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleConfirmDeleteStudent}
                className="px-4 py-2 rounded-md bg-[#FF4267] text-white text-xs font-semibold hover:bg-[#ff5a7a] disabled:opacity-50"
              >
                {deleteBusy ? 'Removing...' : 'Remove Student'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * BULK DELETE CONFIRMATION MODAL (Selected Rows or CSV File)
       * ===================================================================== */}
      {bulkDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 bg-[#000000]/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[#06070A] border border-[#FF4267]/60 rounded-xl p-6 space-y-4 shadow-2xl">
            <h2 className="font-display text-lg font-semibold text-[#FFE4EA]">
              {bulkDeleteConfirm.mode === 'CSV' ? 'Remove Students from CSV?' : 'Remove Selected Students?'}
            </h2>
            <p className="text-sm text-slate-300">
              Permanently remove{' '}
              <strong>
                {bulkDeleteConfirm.mode === 'CSV'
                  ? bulkDeleteConfirm.competitionIds.length
                  : bulkDeleteConfirm.studentIds.length}
              </strong>{' '}
              student record
              {(bulkDeleteConfirm.mode === 'CSV'
                ? bulkDeleteConfirm.competitionIds.length
                : bulkDeleteConfirm.studentIds.length) === 1
                ? ''
                : 's'}{' '}
              along with their sessions and progress?
            </p>
            {bulkDeleteConfirm.previewLabels.length > 0 && (
              <div className="rounded-md bg-[#000000] border border-[#232A38] p-3 text-xs font-mono text-slate-300 space-y-1 max-h-36 overflow-y-auto">
                {bulkDeleteConfirm.previewLabels.map((lbl) => (
                  <div key={lbl} className="truncate">
                    • {lbl}
                  </div>
                ))}
                {(bulkDeleteConfirm.mode === 'CSV'
                  ? bulkDeleteConfirm.competitionIds.length
                  : bulkDeleteConfirm.studentIds.length) > bulkDeleteConfirm.previewLabels.length && (
                  <div className="text-slate-500">
                    + more entries...
                  </div>
                )}
              </div>
            )}
            {Boolean(bulkDeleteConfirm.notFoundCount) && (
              <div className="text-xs text-amber-300">
                Note: {bulkDeleteConfirm.notFoundCount} CSV IDs are not currently in the roster and will be skipped.
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBulkDeleteConfirm(null)}
                className="px-4 py-2 rounded-md bg-[#000000] border border-[#232A38] text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkDeleteBusy}
                onClick={handleConfirmBulkDelete}
                className="px-4 py-2 rounded-md bg-[#FF4267] text-white text-xs font-semibold hover:bg-[#ff5a7a] disabled:opacity-50"
              >
                {bulkDeleteBusy ? 'Removing...' : 'Confirm Bulk Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* =====================================================================
       * OPERATOR X-RAY & GOD INTERVENTION MODAL (S ADMIN ONLY)
       * ===================================================================== */}
      {isSuperAdmin && xrayStudentId !== null && (
        <OperatorXRayModal
          studentId={xrayStudentId}
          adminFetch={adminFetch}
          specialOps={Boolean(adminProfile.specialOps)}
          onClose={() => setXrayStudentId(null)}
          onMutated={loadAll}
          notify={notify}
        />
      )}
    </div>
  );
}
