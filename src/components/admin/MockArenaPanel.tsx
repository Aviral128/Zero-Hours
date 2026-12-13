import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Check,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  KeyRound,
  Layers,
  Lock,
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
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  MOCK_DEFAULT_DURATION_MINUTES,
  MOCK_TOTAL_CHALLENGES,
  PROCTOR_MAX_WARNINGS,
  type GameMode,
  type SystemModeSnapshot,
} from '../../shared/types.ts';
import { formatDurationMs } from '../student/TitleAndAuthScreens.tsx';
import { MockOperatorXRayModal } from './MockOperatorXRayModal.tsx';

interface MockBatchItem {
  id: number;
  batchCode: string;
  name: string;
  status: string;
  durationMinutes: number;
  startedAt: string | null;
  deadlineAt: string | null;
  closedAt: string | null;
  studentCount: number;
  onlineCount: number;
  completedCount: number;
  lockedCount: number;
}

interface MockStudentItem {
  id: number;
  mockId: string;
  fullName: string;
  className: string;
  section: string;
  batchId: number;
  batchCode: string;
  batchName: string;
  isActive: boolean;
  accessCode: string | null;
  isOnline: boolean;
  sessionStatus: string;
  completedChallenges: number;
  correctChallenges: number;
  incorrectChallenges: number;
  incorrectSubmissionsCount: number;
  liveElapsedMs: number;
  isTimerRunning?: boolean;
  startedPlayingAt?: string | null;
  completedGameAt: string | null;
  proctorWarningsCount: number;
  proctorLocked: boolean;
  proctorLastViolation: string | null;
  rank?: number;
}

interface MockQuestionRef {
  id: string;
  orderIndex: number;
  obstacleNumber: number;
  obstacleTitle: string;
  category: string;
  title: string;
  difficulty: string;
  answerPreview: string;
  rewardItem: string | null;
}

interface MockOverviewPayload {
  mode: SystemModeSnapshot;
  summary: {
    totalBatches: number;
    totalStudents: number;
    onlineStudents: number;
    completedStudents: number;
    proctorLockedStudents: number;
    totalQuestions: number;
  };
  batches: MockBatchItem[];
  students: MockStudentItem[];
  leaderboard: MockStudentItem[];
  questions: MockQuestionRef[];
}

interface MockArenaPanelProps {
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  getBearerToken: () => Promise<string | null>;
  systemMode: SystemModeSnapshot;
  onModeChanged: (next: SystemModeSnapshot) => void;
  isSuperAdmin: boolean;
  notify: (kind: 'INFO' | 'SUCCESS' | 'ERROR', text: string) => void;
}

type MockSubTab = 'STUDENTS' | 'BATCHES' | 'LEADERBOARD' | 'QUESTIONS';

const SAMPLE_MOCK_CSV = `mock_id,full_name,class,section,batch_code
MOCK-201,Aarav Sharma,9,MOCK,MOCK-01
MOCK-202,Diya Patel,10,MOCK,MOCK-01
MOCK-203,Rohan Verma,11,MOCK,MOCK-01`;

export function MockArenaPanel({
  adminFetch,
  getBearerToken,
  systemMode,
  onModeChanged,
  isSuperAdmin,
  notify,
}: MockArenaPanelProps) {
  const [subTab, setSubTab] = useState<MockSubTab>('STUDENTS');
  const [data, setData] = useState<MockOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [confirmModeTarget, setConfirmModeTarget] = useState<GameMode | null>(null);

  // Batch creation
  const [showCreateBatch, setShowCreateBatch] = useState(false);
  const [batchCode, setBatchCode] = useState('MOCK-01');
  const [batchName, setBatchName] = useState(`Mock Practice Arena (${MOCK_TOTAL_CHALLENGES} Stations)`);
  const [batchDuration, setBatchDuration] = useState(MOCK_DEFAULT_DURATION_MINUTES);
  const [createBatchBusy, setCreateBatchBusy] = useState(false);
  const [busyBatchId, setBusyBatchId] = useState<number | null>(null);

  // Single student creation
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [newMockId, setNewMockId] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newClassName, setNewClassName] = useState('10');
  const [newSection, setNewSection] = useState('MOCK');
  const [newBatchId, setNewBatchId] = useState<number>(0);
  const [newCustomCode, setNewCustomCode] = useState('');
  const [addStudentBusy, setAddStudentBusy] = useState(false);

  // Bulk generator
  const [genBatchId, setGenBatchId] = useState<number>(0);
  const [genCount, setGenCount] = useState(10);
  const [genPrefix, setGenPrefix] = useState('MOCK');
  const [genBusy, setGenBusy] = useState(false);

  // CSV import
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvImportBusy, setCsvImportBusy] = useState(false);

  // Roster UI state
  const [search, setSearch] = useState('');
  const [revealAll, setRevealAll] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busyStudentId, setBusyStudentId] = useState<number | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [resettingAll, setResettingAll] = useState(false);

  // Inline code editor
  const [inlineCodeEditId, setInlineCodeEditId] = useState<number | null>(null);
  const [inlineCodeDraft, setInlineCodeDraft] = useState('');
  const [inlineCodeBusy, setInlineCodeBusy] = useState(false);

  // Bulk selection & actions
  const [selectedMockIds, setSelectedMockIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkTargetBatchId, setBulkTargetBatchId] = useState<number>(0);
  const [showBulkCodePanel, setShowBulkCodePanel] = useState(false);
  const [bulkCodeMode, setBulkCodeMode] = useState<'PATTERN' | 'EXACT'>('PATTERN');
  const [bulkCodePrefix, setBulkCodePrefix] = useState('MOCK25');
  const [bulkCodeStart, setBulkCodeStart] = useState(101);
  const [bulkCodeExact, setBulkCodeExact] = useState('');
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Edit Mock Student Modal
  const [editingStudent, setEditingStudent] = useState<MockStudentItem | null>(null);
  const [editMockId, setEditMockId] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editClassName, setEditClassName] = useState('10');
  const [editSection, setEditSection] = useState('MOCK');
  const [editBatchId, setEditBatchId] = useState<number>(0);
  const [editAccessCode, setEditAccessCode] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editStudentBusy, setEditStudentBusy] = useState(false);
  const [editStudentError, setEditStudentError] = useState<string | null>(null);

  // Edit Mock Batch Modal
  const [editingBatch, setEditingBatch] = useState<MockBatchItem | null>(null);
  const [editBatchCode, setEditBatchCode] = useState('');
  const [editBatchName, setEditBatchName] = useState('');
  const [editBatchDuration, setEditBatchDuration] = useState(MOCK_DEFAULT_DURATION_MINUTES);
  const [editBatchBusy, setEditBatchBusy] = useState(false);
  const [editBatchError, setEditBatchError] = useState<string | null>(null);

  // Mock Operator X-Ray modal & Mock Questions PDF download state
  const [xrayMockStudentId, setXrayMockStudentId] = useState<number | null>(null);
  const [pdfBusy, setPdfBusy] = useState<'KEY' | 'BOOKLET' | null>(null);
  const [timingSyncedAtMs, setTimingSyncedAtMs] = useState(() => Date.now());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadMockOverview = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await adminFetch('/api/admin/mock/overview');
        if (res.ok) {
          const json = (await res.json()) as MockOverviewPayload;
          setData(json);
          setTimingSyncedAtMs(Date.now());
          const liveIds = new Set(json.students.map((st) => st.id));
          setSelectedMockIds((prev) => {
            const next = prev.filter((id) => liveIds.has(id));
            return next.length === prev.length ? prev : next;
          });
          if (json.mode) onModeChanged(json.mode);
          if (json.batches.length > 0) {
            setNewBatchId((cur) => (cur > 0 ? cur : json.batches[0].id));
            setGenBatchId((cur) => (cur > 0 ? cur : json.batches[0].id));
          }
        }
      } catch {
        if (!silent) notify('ERROR', 'Failed to load Mock Arena data.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [adminFetch, notify, onModeChanged]
  );

  useEffect(() => {
    void loadMockOverview(false);
    const id = window.setInterval(() => {
      void loadMockOverview(true);
    }, 6000);
    const tickId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(id);
      window.clearInterval(tickId);
    };
  }, [loadMockOverview]);

  const handleToggleMode = async (target: GameMode) => {
    setSwitchingMode(true);
    try {
      const res = await adminFetch('/api/admin/system/mode', {
        method: 'POST',
        body: JSON.stringify({ mode: target }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify('ERROR', json.error || 'Failed to switch mode.');
      } else {
        onModeChanged(json.modeSnapshot);
        notify('SUCCESS', json.message || `Switched to ${target} mode.`);
        setConfirmModeTarget(null);
        await loadMockOverview(true);
      }
    } catch {
      notify('ERROR', 'Network error switching global mode.');
    } finally {
      setSwitchingMode(false);
    }
  };

  const handleCreateBatch = async (e: FormEvent) => {
    e.preventDefault();
    if (createBatchBusy) return;
    setCreateBatchBusy(true);
    try {
      const res = await adminFetch('/api/admin/mock/batches', {
        method: 'POST',
        body: JSON.stringify({
          batchCode: batchCode.trim().toUpperCase(),
          name: batchName.trim(),
          durationMinutes: Number(batchDuration) || MOCK_DEFAULT_DURATION_MINUTES,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('ERROR', json.error || 'Could not create mock batch.');
        return;
      }
      notify('SUCCESS', `Created Mock Batch ${json.batch.batchCode}.`);
      setShowCreateBatch(false);
      setBatchCode('');
      setBatchName('');
      await loadMockOverview(true);
    } catch {
      notify('ERROR', 'Failed to create mock batch.');
    } finally {
      setCreateBatchBusy(false);
    }
  };

  const handleBatchAction = async (id: number, action: string) => {
    setBusyBatchId(id);
    try {
      const res = await adminFetch(`/api/admin/mock/batches/${id}/${action}`, { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('ERROR', json.error || 'Mock batch update failed.');
      } else {
        notify('SUCCESS', `Mock batch ${json.batch.batchCode} → ${json.batch.status}.`);
        await loadMockOverview(true);
      }
    } catch {
      notify('ERROR', 'Failed to update mock batch.');
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleDeleteBatch = async (id: number, code: string) => {
    setBusyBatchId(id);
    try {
      const res = await adminFetch(`/api/admin/mock/batches/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        notify('ERROR', json.error || 'Delete failed.');
      } else {
        notify('INFO', `Removed Mock Batch ${code}.`);
        await loadMockOverview(true);
      }
    } catch {
      notify('ERROR', 'Network error while removing mock batch.');
    } finally {
      setBusyBatchId(null);
    }
  };

  const generateRandomCodeDraft = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const part = (len: number) =>
      Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return `${part(4)}-${part(4)}`;
  };

  const handleAddStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (addStudentBusy) return;
    setAddStudentBusy(true);
    try {
      const res = await adminFetch('/api/admin/mock/students', {
        method: 'POST',
        body: JSON.stringify({
          mockId: newMockId.trim().toUpperCase(),
          fullName: newFullName.trim(),
          className: newClassName.trim() || '10',
          section: newSection.trim().toUpperCase() || 'MOCK',
          batchId: newBatchId,
          accessCode: newCustomCode.trim() ? newCustomCode.trim().toUpperCase() : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('ERROR', json.error || 'Failed to add mock student.');
        return;
      }
      notify(
        'SUCCESS',
        `Added ${json.student.mockId} (${json.student.fullName}) · Code: ${json.student.accessCode}`
      );
      setNewMockId('');
      setNewFullName('');
      setNewCustomCode('');
      setShowAddStudent(false);
      await loadMockOverview(true);
    } catch {
      notify('ERROR', 'Failed to add mock student.');
    } finally {
      setAddStudentBusy(false);
    }
  };

  const startInlineCodeEdit = (s: MockStudentItem) => {
    setInlineCodeEditId(s.id);
    setInlineCodeDraft(s.accessCode || '');
    setRevealedIds((p) => ({ ...p, [s.id]: true }));
  };

  const handleSaveInlineCode = async (studentId: number) => {
    setInlineCodeBusy(true);
    try {
      const res = await adminFetch(`/api/admin/mock/students/${studentId}/set-code`, {
        method: 'POST',
        body: JSON.stringify({ accessCode: inlineCodeDraft.trim().toUpperCase() }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify('ERROR', json.error || 'Could not update mock access code.');
        return;
      }
      setInlineCodeEditId(null);
      setInlineCodeDraft('');
      notify('SUCCESS', `Access code for ${json.mockId} set to ${json.accessCode}.`);
      await loadMockOverview(true);
    } catch {
      notify('ERROR', 'Network error updating mock access code.');
    } finally {
      setInlineCodeBusy(false);
    }
  };

  const openEditStudentModal = (s: MockStudentItem) => {
    setEditingStudent(s);
    setEditMockId(s.mockId);
    setEditFullName(s.fullName);
    setEditClassName(s.className);
    setEditSection(s.section);
    setEditBatchId(s.batchId);
    setEditAccessCode(s.accessCode || '');
    setEditIsActive(s.isActive);
    setEditStudentError(null);
  };

  const handleSaveEditStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setEditStudentBusy(true);
    setEditStudentError(null);
    try {
      const res = await adminFetch(`/api/admin/mock/students/${editingStudent.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          mockId: editMockId.trim().toUpperCase(),
          fullName: editFullName.trim(),
          className: editClassName.trim() || '10',
          section: editSection.trim().toUpperCase() || 'MOCK',
          batchId: editBatchId,
          accessCode: editAccessCode.trim() ? editAccessCode.trim().toUpperCase() : undefined,
          isActive: editIsActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditStudentError(json.error || 'Failed to save mock operator.');
        return;
      }
      notify('SUCCESS', `Saved changes for ${json.student.mockId}.`);
      setEditingStudent(null);
      await loadMockOverview(true);
    } catch {
      setEditStudentError('Network error saving mock operator.');
    } finally {
      setEditStudentBusy(false);
    }
  };

  const openEditBatchModal = (b: MockBatchItem) => {
    setEditingBatch(b);
    setEditBatchCode(b.batchCode);
    setEditBatchName(b.name);
    setEditBatchDuration(b.durationMinutes);
    setEditBatchError(null);
  };

  const handleSaveEditBatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingBatch) return;
    setEditBatchBusy(true);
    setEditBatchError(null);
    try {
      const res = await adminFetch(`/api/admin/mock/batches/${editingBatch.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          batchCode: editBatchCode.trim().toUpperCase(),
          name: editBatchName.trim(),
          durationMinutes: Number(editBatchDuration) || MOCK_DEFAULT_DURATION_MINUTES,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditBatchError(json.error || 'Failed to update mock batch.');
        return;
      }
      notify('SUCCESS', `Updated mock batch ${json.batch.batchCode}.`);
      setEditingBatch(null);
      await loadMockOverview(true);
    } catch {
      setEditBatchError('Network error updating mock batch.');
    } finally {
      setEditBatchBusy(false);
    }
  };

  const handleBulkMockAction = async (payload: Record<string, unknown>) => {
    if (selectedMockIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await adminFetch('/api/admin/mock/students/bulk-action', {
        method: 'POST',
        body: JSON.stringify({
          studentIds: selectedMockIds,
          ...payload,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify('ERROR', json.error || 'Bulk mock action failed.');
        return;
      }
      notify('SUCCESS', json.message || 'Bulk mock action completed.');
      if (payload.action === 'DELETE') {
        setSelectedMockIds([]);
        setConfirmBulkDelete(false);
      }
      if (payload.action === 'ROTATE_CODES' || payload.action === 'SET_CUSTOM_CODE') {
        setRevealAll(true);
        setShowBulkCodePanel(false);
      }
      await loadMockOverview(true);
    } catch {
      notify('ERROR', 'Network error executing bulk mock action.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkGenerate = async () => {
    if (!genBatchId) {
      notify('ERROR', 'Create a mock batch first.');
      return;
    }
    setGenBusy(true);
    try {
      const res = await adminFetch('/api/admin/mock/students/generate', {
        method: 'POST',
        body: JSON.stringify({
          batchId: genBatchId,
          count: genCount,
          prefix: genPrefix || 'MOCK',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify('ERROR', json.error || 'Bulk generation failed.');
      } else {
        notify('SUCCESS', `Generated ${json.createdCount} new Mock Operator accounts & access codes.`);
        await loadMockOverview(true);
      }
    } catch {
      notify('ERROR', 'Bulk generation failed.');
    } finally {
      setGenBusy(false);
    }
  };

  const handleCsvImport = async () => {
    if (csvImportBusy || !csvText.trim()) return;
    setCsvImportBusy(true);
    try {
      const res = await adminFetch('/api/admin/mock/students/import', {
        method: 'POST',
        body: JSON.stringify({ csvText, batchId: genBatchId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('ERROR', json.error || 'CSV import failed.');
        return;
      }
      notify('SUCCESS', `Imported ${json.imported} mock operators (${json.skipped} skipped).`);
      setCsvText('');
      setShowCsvImport(false);
      await loadMockOverview(true);
    } catch {
      notify('ERROR', 'CSV import failed.');
    } finally {
      setCsvImportBusy(false);
    }
  };

  const handleStudentAction = async (studentId: number, action: string) => {
    setBusyStudentId(studentId);
    try {
      const res = await adminFetch(`/api/admin/mock/students/${studentId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('ERROR', json.error || 'Action failed.');
      } else {
        notify('SUCCESS', json.message || 'Mock operator updated.');
        await loadMockOverview(true);
      }
    } catch {
      notify('ERROR', 'Network error while updating mock operator.');
    } finally {
      setBusyStudentId(null);
    }
  };

  const handleDeleteStudent = async (studentId: number, mockId: string) => {
    setBusyStudentId(studentId);
    try {
      const res = await adminFetch(`/api/admin/mock/students/${studentId}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        notify('ERROR', json.error || 'Could not delete mock operator.');
      } else {
        notify('INFO', `Deleted Mock Operator ${mockId}.`);
        await loadMockOverview(true);
      }
    } catch {
      notify('ERROR', 'Network error while deleting mock operator.');
    } finally {
      setBusyStudentId(null);
    }
  };

  const handleResetAllRuns = async () => {
    setResettingAll(true);
    try {
      const res = await adminFetch('/api/admin/mock/reset-all', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('ERROR', json.error || 'Reset failed.');
      } else {
        notify('SUCCESS', json.message || 'All mock runs cleared.');
        setConfirmResetAll(false);
        await loadMockOverview(true);
      }
    } catch {
      notify('ERROR', 'Network error while resetting mock runs.');
    } finally {
      setResettingAll(false);
    }
  };

  const [csvBusy, setCsvBusy] = useState(false);

  const handleDownloadCsv = async (endpoint: string, filename: string) => {
    if (csvBusy) return;
    setCsvBusy(true);
    try {
      const bearer = await getBearerToken();
      const res = await fetch(endpoint, {
        headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
      });
      if (!res.ok) {
        notify('ERROR', 'CSV export failed.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('SUCCESS', `Downloaded ${filename}.`);
    } catch {
      notify('ERROR', 'CSV export failed.');
    } finally {
      setCsvBusy(false);
    }
  };

  const handleDownloadMockQuestionsPdf = async (includeAnswers: boolean) => {
    setPdfBusy(includeAnswers ? 'KEY' : 'BOOKLET');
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
          ? `Downloaded Illustrated Mock ${MOCK_TOTAL_CHALLENGES}Q + 3 Mini-Games Master Answer Key PDF (With Images).`
          : `Downloaded Illustrated Mock ${MOCK_TOTAL_CHALLENGES}Q + 3 Mini-Games Practice Booklet PDF (With Images).`
      );
    } catch {
      notify('ERROR', 'Network error while generating Mock PDF.');
    } finally {
      setPdfBusy(null);
    }
  };

  const handleCopy = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500);
    } catch {
      notify('INFO', val);
    }
  };

  const isMockLive = systemMode.mode === 'MOCK';
  const students = data?.students ?? [];
  const batches = data?.batches ?? [];
  const leaderboard = data?.leaderboard ?? [];
  const questions = data?.questions ?? [];

  const filteredStudents = students.filter((s) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      s.mockId.toLowerCase().includes(q) ||
      s.fullName.toLowerCase().includes(q) ||
      s.batchCode.toLowerCase().includes(q)
    );
  });

  const selectedMockSet = new Set(selectedMockIds);
  const allFilteredSelected =
    filteredStudents.length > 0 && filteredStudents.every((s) => selectedMockSet.has(s.id));
  const toggleSelectMockStudent = (id: number) => {
    setSelectedMockIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const visibleIds = new Set(filteredStudents.map((s) => s.id));
      setSelectedMockIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set([...selectedMockIds, ...filteredStudents.map((s) => s.id)]);
      setSelectedMockIds(Array.from(merged));
    }
  };

  const lockedMockStudents = students.filter((s) => s.proctorLocked);
  const warnedMockStudents = students.filter((s) => !s.proctorLocked && s.proctorWarningsCount > 0);
  const flaggedMockCount = lockedMockStudents.length + warnedMockStudents.length;

  const handleBulkMockProctorClear = async (scope: 'LOCKED' | 'WARNINGS' | 'ALL') => {
    setBulkBusy(true);
    try {
      const res = await adminFetch('/api/admin/proctor-reports/bulk-clear', {
        method: 'POST',
        body: JSON.stringify({ mode: 'MOCK', scope }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify('ERROR', json.error || 'Failed to clear mock strikes and unlock workstations.');
        return;
      }
      notify('SUCCESS', json.message || 'Mock proctoring strikes cleared and workstations unlocked.');
      await loadMockOverview(true);
    } catch {
      notify('ERROR', 'Network error while clearing mock proctoring strikes.');
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* =====================================================================
       * SUPER ADMIN GLOBAL VERSION SWITCHER (REAL 100Q <-> MOCK 15Q)
       * ===================================================================== */}
      <section
        className={`rounded-2xl border p-6 transition-all ${
          isMockLive
            ? 'bg-[#120D04] border-[#F59E0B]/70 shadow-[0_14px_48px_rgba(245,158,11,0.18)]'
            : 'bg-[#040B14] border-[#00F0FF]/55 shadow-[0_14px_48px_rgba(0,240,255,0.12)]'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                  isMockLive ? 'bg-[#F59E0B]' : 'bg-[#00FF9D]'
                }`}
              />
              <span
                className={`font-mono text-xs font-bold uppercase tracking-[0.22em] ${
                  isMockLive ? 'text-[#FCD34D]' : 'text-[#00F0FF]'
                }`}
              >
                ADMIN GLOBAL EDITION SWITCH
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {isMockLive
                ? `Active Portal: MOCK PRACTICE EDITION (${MOCK_TOTAL_CHALLENGES} Questions)`
                : 'Active Portal: OFFICIAL COMPETITION EDITION (100 Questions)'}
            </h2>
            <p className="text-xs sm:text-sm text-[#B8C7DC] max-w-2xl">
              {isMockLive
                ? 'Students see the amber-gold Mock Practice Arena and sign in with isolated Mock Operator IDs & Codes. Official competition tables and logins are completely sealed.'
                : `Students see the official 5-sector, 100-question Chronosphere competition. Switch to Mock Mode anytime to run isolated ${MOCK_TOTAL_CHALLENGES}-question practice trials.`}
            </p>
          </div>

          {isSuperAdmin && (
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={!isMockLive || switchingMode}
                onClick={() => setConfirmModeTarget('REAL')}
                className={`px-4 py-3 rounded-xl font-mono text-xs font-bold uppercase tracking-wider border transition-all flex items-center gap-2 ${
                  !isMockLive
                    ? 'bg-[#00F0FF] text-[#02050A] border-[#00F0FF] shadow-[0_0_24px_rgba(0,240,255,0.35)]'
                    : 'bg-[#08101C] text-[#9BB4CF] border-white/15 hover:border-[#00F0FF] hover:text-white'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>Official Real (100 Q)</span>
              </button>

              <button
                type="button"
                disabled={isMockLive || switchingMode}
                onClick={() => setConfirmModeTarget('MOCK')}
                className={`px-4 py-3 rounded-xl font-mono text-xs font-bold uppercase tracking-wider border transition-all flex items-center gap-2 ${
                  isMockLive
                    ? 'bg-[#F59E0B] text-[#050810] border-[#F59E0B] shadow-[0_0_24px_rgba(245,158,11,0.4)]'
                    : 'bg-[#120D04] text-[#FCD34D] border-[#F59E0B]/45 hover:bg-[#F59E0B]/20'
                }`}
              >
                <FlaskConical className="w-4 h-4" />
                <span>Mock Practice ({MOCK_TOTAL_CHALLENGES} Q)</span>
              </button>
            </div>
          )}
        </div>

        {/* Inline Switch Confirmation Bar */}
        {isSuperAdmin && confirmModeTarget && confirmModeTarget !== systemMode.mode && (
          <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#FFE6A3]">
              Confirm switching all student portals to{' '}
              <strong className="text-white">
                {confirmModeTarget === 'MOCK'
                  ? `MOCK PRACTICE EDITION (${MOCK_TOTAL_CHALLENGES} Q, Separate Mock Logins)`
                  : 'OFFICIAL REAL EDITION (100 Q, Official Roster Logins)'}
              </strong>
              ? Connected students in the other mode will be returned to the Title Screen immediately.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={switchingMode}
                onClick={() => setConfirmModeTarget(null)}
                className="px-3.5 py-2 rounded-lg bg-white/5 border border-white/15 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={switchingMode}
                onClick={() => void handleToggleMode(confirmModeTarget)}
                className={`px-4 py-2 rounded-lg font-mono text-xs font-bold uppercase tracking-wider ${
                  confirmModeTarget === 'MOCK'
                    ? 'bg-[#F59E0B] text-[#050810] hover:bg-[#FBBF24]'
                    : 'bg-[#00F0FF] text-[#02050A] hover:bg-[#5CF6FF]'
                }`}
              >
                {switchingMode ? 'Switching...' : `Confirm Switch to ${confirmModeTarget}`}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Mock Proctor Lockout & Active Strikes Strip */}
      {flaggedMockCount > 0 && (
        <div className="rounded-xl bg-[#18040B] border border-[#FF2A5F]/80 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#FF85A1] uppercase tracking-wider">
              <ShieldAlert className="w-4 h-4 text-[#FF5C85]" />
              <span>
                Mock Arena Proctor Alerts · {lockedMockStudents.length} Locked · {warnedMockStudents.length} Warned
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {lockedMockStudents.length > 0 && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkMockProctorClear('LOCKED')}
                  className="px-3 py-1.5 rounded-lg bg-[#00FF9D] hover:bg-[#52FFC0] text-[#020509] font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{bulkBusy ? 'Unlocking...' : `Unlock All Locked (${lockedMockStudents.length})`}</span>
                </button>
              )}
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkMockProctorClear('ALL')}
                className="px-3 py-1.5 rounded-lg bg-[#FFB800]/18 border border-[#FFB800]/65 text-[#FCD34D] hover:bg-[#FFB800] hover:text-[#04070D] font-mono text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{bulkBusy ? 'Clearing...' : `Clear All Mock Strikes & Unlock (${flaggedMockCount})`}</span>
              </button>
            </div>
          </div>

          {lockedMockStudents.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {lockedMockStudents.map((s) => (
                <div
                  key={s.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0B0205] border border-[#FF2A5F]/45 text-xs"
                >
                  <Lock className="w-3.5 h-3.5 text-[#FF5C85]" />
                  <span className="font-semibold text-white">{s.fullName}</span>
                  <span className="font-mono text-[#FCD34D]">{s.mockId}</span>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => setXrayMockStudentId(s.id)}
                      className="ml-1 px-2 py-1 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/50 text-[#FCD34D] hover:bg-[#F59E0B] hover:text-[#050810] font-mono text-[10px] font-bold inline-flex items-center gap-1"
                      title="Open Mock Operator X-Ray"
                    >
                      <Crosshair className="w-3 h-3" /> X-Ray
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyStudentId === s.id || bulkBusy}
                    onClick={() => void handleStudentAction(s.id, 'UNLOCK_PROCTOR')}
                    className="px-2.5 py-1 rounded bg-[#00FF9D] text-[#020509] font-mono text-[11px] font-bold hover:bg-[#52FFC0] disabled:opacity-50"
                  >
                    Unlock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        {[
          ['Mock Questions', MOCK_TOTAL_CHALLENGES, 'text-[#FCD34D]'],
          ['Mock Batches', data?.summary.totalBatches ?? batches.length, 'text-white'],
          ['Mock Operators', data?.summary.totalStudents ?? students.length, 'text-[#00F0FF]'],
          ['Online in Mock', data?.summary.onlineStudents ?? 0, 'text-[#00FF9D]'],
          ['Completed Mock Runs', data?.summary.completedStudents ?? 0, 'text-[#C4B5FD]'],
        ].map(([label, val, cls]) => (
          <div key={String(label)} className="bg-[#06070A] border border-[#1E2430] rounded-xl p-4">
            <div className="text-[11px] font-mono text-[#8B97AB]">{String(label)}</div>
            <div className={`font-mono text-2xl font-bold tabular-nums mt-1.5 ${String(cls)}`}>
              {String(val)}
            </div>
          </div>
        ))}
      </div>

      {/* Sub-navigation + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2430] pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['STUDENTS', `Mock Logins (${students.length})`, Users],
              ['BATCHES', `Mock Batches (${batches.length})`, Layers],
              ['LEADERBOARD', `Live & Results (${leaderboard.length})`, Award],
              ['QUESTIONS', `${MOCK_TOTAL_CHALLENGES} Mock Questions & Keys`, BookOpen],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
                subTab === id
                  ? 'bg-[#F59E0B] text-[#050810]'
                  : 'bg-[#0B0D12] border border-[#1E2430] text-[#B8C4D4] hover:text-white hover:border-[#F59E0B]/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={() => void handleDownloadMockQuestionsPdf(false)}
            className="px-3 py-2 rounded-lg bg-[#00F0FF]/12 border border-[#00F0FF]/45 hover:bg-[#00F0FF]/24 text-xs font-semibold text-[#8BF7FF] flex items-center gap-1.5 disabled:opacity-50"
            title="Download 20 Mock Questions Booklet PDF (Questions Only)"
          >
            <FileText className="w-3.5 h-3.5" />
            {pdfBusy === 'BOOKLET' ? 'Building PDF...' : 'Mock Questions PDF'}
          </button>
          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={() => void handleDownloadMockQuestionsPdf(true)}
            className="px-3 py-2 rounded-lg bg-[#F59E0B]/14 border border-[#F59E0B]/50 hover:bg-[#F59E0B]/28 text-xs font-semibold text-[#FCD34D] flex items-center gap-1.5 disabled:opacity-50"
            title="Download 20 Mock Questions & Official Answer Key PDF"
          >
            <Download className="w-3.5 h-3.5" />
            {pdfBusy === 'KEY' ? 'Building Key...' : 'Mock Key PDF'}
          </button>
          <button
            type="button"
            onClick={() => void loadMockOverview(false)}
            className="px-3 py-2 rounded-lg bg-[#0A0C10] border border-[#252D3D] hover:border-[#F59E0B] text-xs font-medium text-white flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setConfirmResetAll(true)}
            className="px-3 py-2 rounded-lg bg-[#FF2A5F]/12 border border-[#FF2A5F]/45 hover:bg-[#FF2A5F]/25 text-xs font-semibold text-[#FF85A1] flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Mock Runs
          </button>
        </div>
      </div>

      {/* Reset All Mock Runs Confirmation */}
      {confirmResetAll && (
        <div className="rounded-xl bg-[#16050A] border border-[#FF2A5F]/70 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-[#FFD5E0]">
            <strong className="text-white">Reset All Mock Practice Runs?</strong> This clears all mock sessions,
            progress, and mock leaderboard records while keeping your Mock Batches &amp; Mock Login accounts intact.
            <strong className="text-[#00FF9D]"> Official competition data is never touched.</strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmResetAll(false)}
              className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/15 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={resettingAll}
              onClick={() => void handleResetAllRuns()}
              className="px-3.5 py-1.5 rounded-lg bg-[#FF2A5F] text-white font-mono text-xs font-bold hover:bg-[#FF4D79] disabled:opacity-50"
            >
              {resettingAll ? 'Clearing...' : 'Confirm Wipe Mock Runs'}
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
       * SUB-TAB 1: MOCK LOGINS & ROSTER
       * ===================================================================== */}
      {subTab === 'STUDENTS' && (
        <div className="space-y-4">
          {/* Quick Generator + Action Bar */}
          <div className="bg-[#06070A] border border-[#1E2430] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-[#FCD34D] font-bold mr-1">QUICK GENERATE:</span>
              <select
                value={genBatchId}
                onChange={(e) => setGenBatchId(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#232A38] text-xs text-white"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode}
                  </option>
                ))}
              </select>
              <input
                value={genPrefix}
                onChange={(e) => setGenPrefix(e.target.value)}
                placeholder="Prefix"
                className="w-20 px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#232A38] text-xs font-mono uppercase text-white"
              />
              <select
                value={genCount}
                onChange={(e) => setGenCount(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#232A38] text-xs text-white"
              >
                {[5, 10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    +{n} Accounts
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={genBusy}
                onClick={() => void handleBulkGenerate()}
                className="px-3.5 py-1.5 rounded-lg bg-[#F59E0B] text-[#050810] font-semibold text-xs hover:bg-[#FBBF24] disabled:opacity-50 flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {genBusy ? 'Generating...' : 'Generate Mock Logins'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddStudent((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#0B0D12] border border-[#252D3D] hover:border-[#F59E0B] text-xs font-medium text-white flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#FCD34D]" />
                Add 1 Student
              </button>
              <button
                type="button"
                onClick={() => setShowCsvImport((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#0B0D12] border border-[#252D3D] hover:border-[#00F0FF] text-xs font-medium text-white flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-[#00F0FF]" />
                Import CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleDownloadCsv(
                    '/api/admin/mock/students/export.csv',
                    'chronosphere-mock-credentials.csv'
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-[#00FF9D]/12 border border-[#00FF9D]/45 hover:bg-[#00FF9D]/20 text-xs font-semibold text-[#00FF9D] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export Codes CSV
              </button>
            </div>
          </div>

          {/* Add Single Mock Student Form */}
          {showAddStudent && (
            <form
              onSubmit={handleAddStudent}
              className="bg-[#06070A] border border-[#F59E0B]/40 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-8 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Mock ID</label>
                <input
                  required
                  value={newMockId}
                  onChange={(e) => setNewMockId(e.target.value)}
                  placeholder="MOCK-110"
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#232A38] text-xs font-mono uppercase text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Full Name</label>
                <input
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Student Name"
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#232A38] text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Class</label>
                <input
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#232A38] text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Mock Batch</label>
                <select
                  value={newBatchId}
                  onChange={(e) => setNewBatchId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#232A38] text-xs text-white"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchCode}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Custom Code (optional)
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={newCustomCode}
                    onChange={(e) => setNewCustomCode(e.target.value.toUpperCase())}
                    placeholder="Auto-generate"
                    maxLength={32}
                    className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-[#000000] border border-[#232A38] text-xs font-mono uppercase text-[#00FF9D]"
                  />
                  <button
                    type="button"
                    onClick={() => setNewCustomCode(generateRandomCodeDraft())}
                    className="px-2 py-2 rounded-lg bg-[#0B0D12] border border-[#232A38] hover:border-[#F59E0B] text-[#FCD34D]"
                    title="Generate random code"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={addStudentBusy}
                className="px-4 py-2 rounded-lg bg-[#F59E0B] text-[#050810] font-bold text-xs hover:bg-[#FBBF24] disabled:opacity-50"
              >
                {addStudentBusy ? 'Creating...' : 'Create Login'}
              </button>
            </form>
          )}

          {/* CSV Import Box */}
          {showCsvImport && (
            <div className="bg-[#06070A] border border-[#00F0FF]/40 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-mono text-[#00F0FF]">
                  Paste CSV: mock_id,full_name,class,section,batch_code,access_code (optional)
                </div>
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_MOCK_CSV)}
                  className="text-xs text-[#FCD34D] hover:underline"
                >
                  Load Sample CSV
                </button>
              </div>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={SAMPLE_MOCK_CSV}
                className="w-full p-3 rounded-lg bg-[#000000] border border-[#232A38] font-mono text-xs text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCsvImport(false)}
                  className="px-3 py-1.5 rounded-lg bg-white/5 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={csvImportBusy || !csvText.trim()}
                  onClick={() => void handleCsvImport()}
                  className="px-4 py-1.5 rounded-lg bg-[#00F0FF] text-[#000000] font-semibold text-xs disabled:opacity-50"
                >
                  {csvImportBusy ? 'Importing...' : 'Import Mock Roster'}
                </button>
              </div>
            </div>
          )}

          {/* Search + Reveal Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Mock ID, student name, or batch..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#06070A] border border-[#1E2430] text-xs text-white focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
            <button
              type="button"
              onClick={() => setRevealAll((v) => !v)}
              className="px-3 py-2 rounded-lg bg-[#06070A] border border-[#1E2430] text-xs text-slate-300 hover:text-white flex items-center gap-1.5"
            >
              {revealAll ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {revealAll ? 'Hide Codes' : 'Show All Codes'}
            </button>
          </div>

          {/* Bulk Selection Action Bar for Mock Operators */}
          {selectedMockIds.length > 0 && (
            <div className="bg-[#120D04] border border-[#F59E0B]/55 rounded-xl px-4 py-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-mono font-bold text-[#FCD34D]">
                    {selectedMockIds.length} mock operator{selectedMockIds.length === 1 ? '' : 's'} selected
                  </span>
                  {!allFilteredSelected && filteredStudents.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleSelectAllFiltered}
                      className="text-[#FCD34D] hover:underline"
                    >
                      Select all {filteredStudents.length} shown
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMockIds([]);
                      setShowBulkCodePanel(false);
                      setConfirmBulkDelete(false);
                    }}
                    className="text-slate-400 hover:text-white"
                  >
                    Clear
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex items-center gap-1 bg-[#000000] border border-[#232A38] rounded-md p-0.5">
                    <select
                      value={bulkTargetBatchId || batches[0]?.id || 0}
                      onChange={(e) => setBulkTargetBatchId(Number(e.target.value))}
                      className="px-2 py-1 bg-transparent text-xs text-slate-200 focus:outline-none"
                    >
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.batchCode}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={bulkBusy || batches.length === 0}
                      onClick={() =>
                        void handleBulkMockAction({
                          action: 'ASSIGN_BATCH',
                          targetBatchId: bulkTargetBatchId || batches[0]?.id,
                        })
                      }
                      className="px-2 py-1 rounded bg-[#F59E0B]/20 text-[#FCD34D] hover:bg-[#F59E0B]/35 text-xs font-semibold"
                    >
                      Move
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkMockAction({ action: 'ROTATE_CODES' })}
                    className="px-2.5 py-1.5 rounded-md bg-[#00FF9D]/12 border border-[#00FF9D]/45 text-[#00FF9D] text-xs font-semibold flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Rotate Codes
                  </button>

                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => setShowBulkCodePanel((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1 ${
                      showBulkCodePanel
                        ? 'bg-[#F59E0B] text-[#050810] border-[#F59E0B]'
                        : 'bg-[#06070A] border-[#F59E0B]/50 text-[#FCD34D]'
                    }`}
                  >
                    <KeyRound className="w-3 h-3" /> Custom / Pattern Codes
                  </button>

                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkMockAction({ action: 'SET_ACTIVE', isActive: true })}
                    className="px-2.5 py-1.5 rounded-md bg-[#06070A] border border-emerald-500/45 text-emerald-300 text-xs"
                  >
                    Enable
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkMockAction({ action: 'SET_ACTIVE', isActive: false })}
                    className="px-2.5 py-1.5 rounded-md bg-[#06070A] border border-rose-500/45 text-rose-300 text-xs"
                  >
                    Disable
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkMockAction({ action: 'RECOVER_SESSIONS' })}
                    className="px-2.5 py-1.5 rounded-md bg-[#06070A] border border-[#00F0FF]/45 text-[#9AEFFF] text-xs inline-flex items-center gap-1"
                  >
                    <Unlock className="w-3 h-3" /> Sessions
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkMockAction({ action: 'UNLOCK_PROCTOR' })}
                    className="px-2.5 py-1.5 rounded-md bg-[#00FF9D]/15 border border-[#00FF9D]/55 text-[#9FFFD9] hover:bg-[#00FF9D]/25 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Shield className="w-3 h-3" /> Clear Strikes &amp; Unlock
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkMockAction({ action: 'RESET_PROGRESS' })}
                    className="px-2.5 py-1.5 rounded-md bg-[#F59E0B]/12 border border-[#F59E0B]/45 text-[#FCD34D] text-xs"
                  >
                    Reset Runs
                  </button>

                  {confirmBulkDelete ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => void handleBulkMockAction({ action: 'DELETE' })}
                        className="px-2.5 py-1.5 rounded-md bg-[#FF2A5F] text-white text-xs font-bold"
                      >
                        Confirm Delete ({selectedMockIds.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBulkDelete(false)}
                        className="px-2 py-1.5 rounded-md bg-white/5 text-xs text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => setConfirmBulkDelete(true)}
                      className="px-2.5 py-1.5 rounded-md bg-[#FF2A5F]/20 border border-[#FF2A5F]/60 text-[#FF85A1] hover:bg-[#FF2A5F] hover:text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Delete ({selectedMockIds.length})
                    </button>
                  )}
                </div>
              </div>

              {showBulkCodePanel && (
                <div className="pt-3 border-t border-[#F59E0B]/25 flex flex-wrap items-end gap-3">
                  <div className="inline-flex rounded-md bg-[#000000] border border-[#232A38] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setBulkCodeMode('PATTERN')}
                      className={`px-2.5 py-1 rounded font-semibold ${
                        bulkCodeMode === 'PATTERN' ? 'bg-[#F59E0B] text-[#050810]' : 'text-slate-300'
                      }`}
                    >
                      Sequential Pattern
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkCodeMode('EXACT')}
                      className={`px-2.5 py-1 rounded font-semibold ${
                        bulkCodeMode === 'EXACT' ? 'bg-[#F59E0B] text-[#050810]' : 'text-slate-300'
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
                        Preview: {(bulkCodePrefix.replace(/[^A-Z0-9]/g, '') || 'MOCK')}-
                        {String(bulkCodeStart).padStart(3, '0')} →{' '}
                        {(bulkCodePrefix.replace(/[^A-Z0-9]/g, '') || 'MOCK')}-
                        {String(bulkCodeStart + Math.max(0, selectedMockIds.length - 1)).padStart(3, '0')}
                      </div>
                    </>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">
                        Custom Code (4–32 chars)
                      </label>
                      <input
                        value={bulkCodeExact}
                        onChange={(e) => setBulkCodeExact(e.target.value.toUpperCase())}
                        placeholder="e.g. TRIAL-2026"
                        maxLength={32}
                        className="w-48 px-2.5 py-1.5 rounded bg-[#000000] border border-[#232A38] font-mono text-xs uppercase text-white"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={bulkBusy || (bulkCodeMode === 'EXACT' && bulkCodeExact.trim().length < 4)}
                    onClick={() =>
                      void handleBulkMockAction({
                        action: 'SET_CUSTOM_CODE',
                        codeMode: bulkCodeMode,
                        prefix: bulkCodePrefix,
                        startNumber: bulkCodeStart,
                        customCode: bulkCodeExact,
                      })
                    }
                    className="px-3.5 py-1.5 rounded-md bg-[#F59E0B] text-[#050810] text-xs font-bold hover:bg-[#FBBF24] disabled:opacity-40"
                  >
                    {bulkBusy ? 'Applying...' : `Apply to ${selectedMockIds.length} Selected`}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mock Students Table */}
          <div className="bg-[#06070A] border border-[#1E2430] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1E2430] bg-[#000000] font-mono text-[11px] text-[#8B97AB]">
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      aria-label="Select all mock operators"
                      className="w-4 h-4 accent-[#F59E0B] cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">Mock Operator ID</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Batch</th>
                  <th className="py-3 px-4">Mock Access Code</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4">Timing</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141923]">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-500">
                      No mock operators found. Generate accounts above to get started.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => {
                    const showCode = revealAll || Boolean(revealedIds[s.id]);
                    const isSelected = selectedMockSet.has(s.id);
                    return (
                      <tr
                        key={s.id}
                        className={isSelected ? 'bg-[#F59E0B]/[0.08] hover:bg-[#F59E0B]/[0.12]' : 'hover:bg-white/[0.02]'}
                      >
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectMockStudent(s.id)}
                            aria-label={`Select ${s.mockId}`}
                            className="w-4 h-4 accent-[#F59E0B] cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-[#FCD34D]">
                          {s.mockId}
                          {!s.isActive && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px]">
                              DISABLED
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-white">{s.fullName}</div>
                          <div className="text-[11px] text-slate-500">
                            Class {s.className} · {s.section}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-300">{s.batchCode}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {inlineCodeEditId === s.id ? (
                            <div className="inline-flex items-center gap-1 bg-[#000000] border border-[#F59E0B] rounded px-1.5 py-1">
                              <input
                                value={inlineCodeDraft}
                                onChange={(e) => setInlineCodeDraft(e.target.value.toUpperCase())}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSaveInlineCode(s.id);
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
                                onClick={() => setInlineCodeDraft(generateRandomCodeDraft())}
                                className="p-0.5 text-slate-400 hover:text-[#FCD34D]"
                                title="Random code"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={inlineCodeBusy}
                                onClick={() => void handleSaveInlineCode(s.id)}
                                className="p-0.5 text-emerald-400 hover:text-emerald-300"
                                title="Save custom code"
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
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="font-mono text-[#00FF9D] tracking-wider">
                                {showCode ? s.accessCode || '—' : '••••••••'}
                              </span>
                              {s.accessCode && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedIds((p) => ({ ...p, [s.id]: !p[s.id] }))
                                    }
                                    className="p-1 text-slate-400 hover:text-white"
                                    title="Toggle visibility"
                                  >
                                    {showCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopy(`m-${s.id}`, `${s.mockId} / ${s.accessCode}`)
                                    }
                                    className="p-1 text-slate-400 hover:text-[#00F0FF]"
                                    title="Copy Mock ID & Code"
                                  >
                                    {copiedKey === `m-${s.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-[#00FF9D]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => startInlineCodeEdit(s)}
                                className="p-1 text-slate-400 hover:text-[#FCD34D]"
                                title="Edit custom access code inline"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          <span className="text-white font-bold">
                            {s.completedChallenges}/{MOCK_TOTAL_CHALLENGES}
                          </span>{' '}
                          <span className="text-[#00FF9D]">({s.correctChallenges}✓)</span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                          {(() => {
                            const liveMs = s.isTimerRunning
                              ? s.liveElapsedMs + Math.max(0, nowMs - timingSyncedAtMs)
                              : s.liveElapsedMs;
                            const startedStr = s.startedPlayingAt
                              ? new Date(s.startedPlayingAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                              : null;
                            const doneStr = s.completedGameAt
                              ? new Date(s.completedGameAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                              : null;
                            const hasStarted = liveMs > 0 || Boolean(startedStr) || Boolean(doneStr);
                            return (
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={
                                      s.completedGameAt
                                        ? 'text-[#00FF9D] font-bold'
                                        : s.isTimerRunning
                                          ? 'text-[#00F0FF] font-bold'
                                          : hasStarted
                                            ? 'text-[#FCD34D] font-semibold'
                                            : 'text-slate-500'
                                    }
                                  >
                                    {hasStarted ? formatDurationMs(liveMs) : '—'}
                                  </span>
                                  {s.isTimerRunning && (
                                    <span className="inline-flex items-center gap-1 px-1 py-0.5 rounded bg-[#00F0FF]/15 text-[#00F0FF] text-[9px] font-bold">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#00FF9D] animate-pulse" />
                                      LIVE
                                    </span>
                                  )}
                                  {!s.isTimerRunning && s.completedGameAt && (
                                    <span className="px-1 py-0.5 rounded bg-[#00FF9D]/15 text-[#00FF9D] text-[9px] font-bold">
                                      FINAL
                                    </span>
                                  )}
                                  {!s.isTimerRunning && !s.completedGameAt && hasStarted && (
                                    <span className="px-1 py-0.5 rounded bg-[#F59E0B]/15 text-[#FCD34D] text-[9px] font-bold">
                                      PAUSED
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {doneStr
                                    ? `${startedStr ? `${startedStr} → ` : ''}${doneStr}`
                                    : startedStr
                                      ? `Start ${startedStr}`
                                      : 'Not started'}
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {s.proctorLocked ? (
                              <span className="px-2 py-0.5 rounded bg-[#FF2A5F]/20 border border-[#FF2A5F]/60 text-[#FF6B8E] font-mono text-[10px] font-bold">
                                LOCKED ({s.proctorWarningsCount}/{PROCTOR_MAX_WARNINGS})
                              </span>
                            ) : s.completedGameAt ? (
                              <span className="px-2 py-0.5 rounded bg-[#00FF9D]/15 text-[#00FF9D] font-mono text-[10px] font-bold">
                                COMPLETED
                              </span>
                            ) : s.isOnline ? (
                              <span className="px-2 py-0.5 rounded bg-[#00F0FF]/15 text-[#00F0FF] font-mono text-[10px] font-bold">
                                ONLINE
                              </span>
                            ) : (
                              <span className="text-slate-500 font-mono text-[10px]">OFFLINE</span>
                            )}
                            {!s.proctorLocked && s.proctorWarningsCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FFB800]/15 text-[#FCD34D] font-mono text-[10px]">
                                W:{s.proctorWarningsCount}/{PROCTOR_MAX_WARNINGS}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {s.proctorLocked && (
                              <button
                                type="button"
                                disabled={busyStudentId === s.id}
                                onClick={() => void handleStudentAction(s.id, 'UNLOCK_PROCTOR')}
                                className="px-2 py-1 rounded bg-[#00FF9D] text-[#020509] font-mono text-[10px] font-bold hover:bg-[#52FFC0]"
                              >
                                Unlock
                              </button>
                            )}
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => setXrayMockStudentId(s.id)}
                                title="Open Mock Operator X-Ray & Live Overrides"
                                className="px-2 py-1 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/55 hover:bg-[#F59E0B] text-[#FCD34D] hover:text-[#050810] font-mono text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                              >
                                <Crosshair className="w-3 h-3" /> X-Ray
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyStudentId === s.id}
                              onClick={() => openEditStudentModal(s)}
                              title="Edit mock operator profile & code"
                              className="p-1.5 rounded bg-[#0B0D12] border border-[#232A38] hover:border-[#FCD34D] text-slate-300 hover:text-[#FCD34D]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyStudentId === s.id}
                              onClick={() => void handleStudentAction(s.id, 'RECOVER_SESSION')}
                              title="Clear active login session"
                              className="p-1.5 rounded bg-[#0B0D12] border border-[#232A38] hover:border-[#00F0FF] text-slate-300"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyStudentId === s.id}
                              onClick={() => void handleStudentAction(s.id, 'RESET_PROGRESS')}
                              title="Reset this student's mock progress"
                              className="p-1.5 rounded bg-[#0B0D12] border border-[#232A38] hover:border-[#F59E0B] text-slate-300"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyStudentId === s.id}
                              onClick={() => void handleStudentAction(s.id, 'REGENERATE_CODE')}
                              title="Regenerate access code"
                              className="p-1.5 rounded bg-[#0B0D12] border border-[#232A38] hover:border-[#00FF9D] text-slate-300"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyStudentId === s.id}
                              onClick={() => void handleDeleteStudent(s.id, s.mockId)}
                              title="Delete mock operator"
                              className="p-1.5 rounded bg-[#0B0D12] border border-[#232A38] hover:border-[#FF2A5F] text-slate-400 hover:text-[#FF5C85]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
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

      {/* =====================================================================
       * SUB-TAB 2: MOCK BATCHES
       * ===================================================================== */}
      {subTab === 'BATCHES' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white">Isolated Mock Practice Batches</h3>
            <button
              type="button"
              onClick={() => setShowCreateBatch((v) => !v)}
              className="px-3.5 py-2 rounded-lg bg-[#F59E0B] text-[#050810] font-semibold text-xs flex items-center gap-1.5 hover:bg-[#FBBF24]"
            >
              <Plus className="w-3.5 h-3.5" />
              New Mock Batch
            </button>
          </div>

          {showCreateBatch && (
            <form
              onSubmit={handleCreateBatch}
              className="bg-[#06070A] border border-[#F59E0B]/45 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Batch Code</label>
                <input
                  required
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                  placeholder="MOCK-02"
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#232A38] font-mono text-xs uppercase text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Batch Name</label>
                <input
                  required
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder="Mock Practice Trial — Group B"
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#232A38] text-xs text-white"
                />
              </div>
              <div className="flex gap-2">
                <div className="w-24">
                  <label className="block text-[11px] font-mono text-slate-400 mb-1">Mins</label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={batchDuration}
                    onChange={(e) => setBatchDuration(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#000000] border border-[#232A38] font-mono text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={createBatchBusy}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#F59E0B] text-[#050810] font-bold text-xs hover:bg-[#FBBF24] disabled:opacity-50"
                >
                  {createBatchBusy ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {batches.map((b) => (
              <div
                key={b.id}
                className="bg-[#06070A] border border-[#1E2430] rounded-xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#FCD34D]">{b.batchCode}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                          b.status === 'RUNNING'
                            ? 'bg-[#00FF9D]/15 text-[#00FF9D]'
                            : b.status === 'LOGIN_OPEN'
                              ? 'bg-[#00F0FF]/15 text-[#00F0FF]'
                              : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {b.status}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-white mt-1">{b.name}</div>
                    <div className="text-xs text-slate-400 mt-1 font-mono">
                      {b.durationMinutes} min · {b.studentCount} operators · {b.onlineCount} online ·{' '}
                      {b.completedCount} completed
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busyBatchId === b.id}
                      onClick={() => openEditBatchModal(b)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#FCD34D] hover:bg-white/5"
                      title="Edit mock batch code, name, or duration"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busyBatchId === b.id}
                      onClick={() => void handleDeleteBatch(b.id, b.batchCode)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-[#FF5C85] hover:bg-white/5"
                      title="Delete mock batch"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.06]">
                  {b.status !== 'LOGIN_OPEN' && b.status !== 'RUNNING' && (
                    <button
                      type="button"
                      disabled={busyBatchId === b.id}
                      onClick={() => void handleBatchAction(b.id, 'open-login')}
                      className="px-3 py-1.5 rounded-lg bg-[#00F0FF]/15 border border-[#00F0FF]/45 text-[#00F0FF] text-xs font-semibold"
                    >
                      Open Login
                    </button>
                  )}
                  {b.status !== 'RUNNING' && (
                    <button
                      type="button"
                      disabled={busyBatchId === b.id}
                      onClick={() => void handleBatchAction(b.id, 'start')}
                      className="px-3 py-1.5 rounded-lg bg-[#00FF9D] text-[#020509] text-xs font-bold flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" /> Start Mock
                    </button>
                  )}
                  {b.status === 'RUNNING' && (
                    <button
                      type="button"
                      disabled={busyBatchId === b.id}
                      onClick={() => void handleBatchAction(b.id, 'lock')}
                      className="px-3 py-1.5 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/45 text-[#FCD34D] text-xs font-semibold"
                    >
                      Lock Login
                    </button>
                  )}
                  {b.status === 'CLOSED' && (
                    <button
                      type="button"
                      disabled={busyBatchId === b.id}
                      onClick={() => void handleBatchAction(b.id, 'restart')}
                      className="px-3 py-1.5 rounded-lg bg-[#00F0FF] text-[#020509] text-xs font-bold"
                    >
                      Restart Batch
                    </button>
                  )}
                  {b.status !== 'CLOSED' && (
                    <button
                      type="button"
                      disabled={busyBatchId === b.id}
                      onClick={() => void handleBatchAction(b.id, 'close')}
                      className="px-3 py-1.5 rounded-lg bg-[#FF2A5F]/15 border border-[#FF2A5F]/45 text-[#FF6B8E] text-xs font-semibold flex items-center gap-1"
                    >
                      <Square className="w-3 h-3" /> Close
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =====================================================================
       * SUB-TAB 3: LIVE MONITOR & LEADERBOARD
       * ===================================================================== */}
      {subTab === 'LEADERBOARD' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Mock Arena Live Leaderboard (Out of {MOCK_TOTAL_CHALLENGES})
              </h3>
              <p className="text-xs text-slate-400">
                Ranked by Correct answers first, then Total Completed, then fastest stopwatch time.
              </p>
            </div>
            <button
              type="button"
              disabled={csvBusy}
              onClick={() =>
                void handleDownloadCsv(
                  '/api/admin/mock/results/export.csv',
                  'chronosphere-mock-results-timing.csv'
                )
              }
              className="px-3.5 py-2 rounded-lg bg-[#00FF9D]/12 border border-[#00FF9D]/45 hover:bg-[#00FF9D]/22 text-xs font-semibold text-[#00FF9D] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{csvBusy ? 'Exporting CSV...' : 'Export Scores & Timing CSV'}</span>
            </button>
          </div>

          <div className="bg-[#06070A] border border-[#1E2430] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1E2430] bg-[#000000] font-mono text-[11px] text-[#8B97AB]">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Mock Operator</th>
                  <th className="py-3 px-4">Batch</th>
                  <th className="py-3 px-4">Correct</th>
                  <th className="py-3 px-4">Resolved</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Proctoring</th>
                  {isSuperAdmin && <th className="py-3 px-4 text-right">X-Ray</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141923]">
                {leaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 8 : 7} className="py-8 text-center text-slate-500">
                      No mock runs recorded yet. Switch to Mock Mode and sign in with any Mock Operator ID.
                    </td>
                  </tr>
                ) : (
                  leaderboard.map((row) => (
                    <tr key={row.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 font-mono font-bold text-[#FCD34D]">#{row.rank}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{row.fullName}</div>
                        <div className="font-mono text-[11px] text-slate-400">{row.mockId}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">{row.batchCode}</td>
                      <td className="py-3 px-4 font-mono font-bold text-[#00FF9D] tabular-nums">
                        {row.correctChallenges} / {MOCK_TOTAL_CHALLENGES}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300 tabular-nums">
                        {row.completedChallenges} / {MOCK_TOTAL_CHALLENGES}
                      </td>
                      <td className="py-3 px-4 font-mono text-white tabular-nums whitespace-nowrap">
                        {(() => {
                          const liveMs = row.isTimerRunning
                            ? row.liveElapsedMs + Math.max(0, nowMs - timingSyncedAtMs)
                            : row.liveElapsedMs;
                          return (
                            <span className="inline-flex items-center gap-1.5">
                              <span className={row.isTimerRunning ? 'text-[#00F0FF] font-bold' : 'text-white'}>
                                {formatDurationMs(liveMs)}
                              </span>
                              {row.isTimerRunning && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#00FF9D] animate-pulse" />
                              )}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4">
                        {row.proctorLocked ? (
                          <button
                            type="button"
                            disabled={busyStudentId === row.id}
                            onClick={() => void handleStudentAction(row.id, 'UNLOCK_PROCTOR')}
                            className="px-2.5 py-1 rounded bg-[#FF2A5F] text-white font-mono text-[10px] font-bold disabled:opacity-50"
                          >
                            {busyStudentId === row.id ? 'Unlocking...' : 'LOCKED · Click to Unlock'}
                          </button>
                        ) : (
                          <span className="font-mono text-slate-400">
                            {row.proctorWarningsCount}/{PROCTOR_MAX_WARNINGS} warnings
                          </span>
                        )}
                      </td>
                      {isSuperAdmin && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setXrayMockStudentId(row.id)}
                            title="Open Mock Operator X-Ray & Live Overrides"
                            className="px-2.5 py-1 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/55 hover:bg-[#F59E0B] text-[#FCD34D] hover:text-[#050810] font-mono text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                          >
                            <Crosshair className="w-3 h-3" /> X-Ray
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
       * SUB-TAB 4: 20 MOCK QUESTIONS & ANSWER KEYS (SUPER ADMIN ONLY)
       * ===================================================================== */}
      {subTab === 'QUESTIONS' && (
        <div className="bg-[#06070A] border border-[#1E2430] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1E2430] bg-[#000000] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Mock Practice Catalog — {MOCK_TOTAL_CHALLENGES} Questions (M01–M20) + 3 Gate Mini-Games
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Zero overlap with the 100 official competition questions. Illustrated PDF includes chamber images, visual station screens, all 3 Gate-Breaker mini-games, and complete answer keys.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={() => void handleDownloadMockQuestionsPdf(false)}
                className="px-3.5 py-2 rounded-lg bg-[#00F0FF]/14 border border-[#00F0FF]/50 hover:bg-[#00F0FF]/25 text-xs font-semibold text-[#8BF7FF] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5" />
                {pdfBusy === 'BOOKLET' ? 'Generating Illustrated PDF...' : '20Q + Mini-Games Booklet PDF (With Images)'}
              </button>
              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={() => void handleDownloadMockQuestionsPdf(true)}
                className="px-3.5 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#050810] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {pdfBusy === 'KEY' ? 'Generating Master Key...' : '20Q + Mini-Games Master Key PDF (With Images)'}
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1E2430] bg-[#04060B] font-mono text-[11px] text-[#8B97AB]">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Chamber</th>
                  <th className="py-3 px-4">Engine</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Difficulty</th>
                  <th className="py-3 px-4">Server Answer Key</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141923]">
                {questions.map((q) => (
                  <tr key={q.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4 font-mono font-bold text-[#FCD34D]">{q.id}</td>
                    <td className="py-3 px-4 text-slate-300">{q.obstacleTitle}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#00F0FF]">{q.category}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{q.title}</div>
                      {q.rewardItem && (
                        <div className="text-[10px] font-mono text-[#00FF9D] mt-0.5">
                          Drops: {q.rewardItem}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-400">{q.difficulty}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#00FF9D] max-w-xs break-words">
                      {q.answerPreview}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Mock Operator Modal */}
      {editingStudent && (
        <div
          className="fixed inset-0 z-50 bg-[#000000]/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEditStudent}
            className="w-full max-w-md bg-[#06070A] border border-[#F59E0B]/55 rounded-xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Edit Mock Operator</h3>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Mock Operator ID</label>
                <input
                  required
                  value={editMockId}
                  onChange={(e) => setEditMockId(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm uppercase text-[#FCD34D]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Full Name</label>
                <input
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Class</label>
                <input
                  value={editClassName}
                  onChange={(e) => setEditClassName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Section</label>
                <input
                  value={editSection}
                  onChange={(e) => setEditSection(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm uppercase text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Mock Batch</label>
                <select
                  value={editBatchId}
                  onChange={(e) => setEditBatchId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm text-white"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchCode} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">
                  Mock Access Code (leave blank to keep current)
                </label>
                <div className="flex gap-2">
                  <input
                    value={editAccessCode}
                    onChange={(e) => setEditAccessCode(e.target.value.toUpperCase())}
                    maxLength={32}
                    placeholder="e.g. MOCK-2026"
                    className="flex-1 px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm uppercase text-[#00FF9D]"
                  />
                  <button
                    type="button"
                    onClick={() => setEditAccessCode(generateRandomCodeDraft())}
                    className="px-3 py-2 rounded-md bg-[#0B0D12] border border-[#232A38] hover:border-[#F59E0B] text-xs font-mono text-[#FCD34D] inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Random
                  </button>
                </div>
              </div>
              <label className="col-span-2 flex items-center justify-between text-xs text-slate-300 pt-1 cursor-pointer">
                <span>Account Active (Allowed to Sign In)</span>
                <input
                  type="checkbox"
                  checked={editIsActive}
                  onChange={(e) => setEditIsActive(e.target.checked)}
                  className="w-4 h-4 accent-[#F59E0B]"
                />
              </label>
            </div>

            {editStudentError && (
              <div className="rounded-md bg-[#FF2A5F]/15 border border-[#FF2A5F]/50 px-3 py-2 text-xs text-[#FFD5E0]">
                {editStudentError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="px-4 py-2 rounded-md bg-[#000000] border border-[#232A38] text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editStudentBusy}
                className="px-5 py-2 rounded-md bg-[#F59E0B] text-[#050810] text-xs font-bold hover:bg-[#FBBF24] disabled:opacity-50"
              >
                {editStudentBusy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Mock Batch Modal */}
      {editingBatch && (
        <div
          className="fixed inset-0 z-50 bg-[#000000]/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEditBatch}
            className="w-full max-w-md bg-[#06070A] border border-[#F59E0B]/55 rounded-xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Edit Mock Batch</h3>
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
                  maxLength={32}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm uppercase text-[#FCD34D]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Batch Name</label>
                <input
                  required
                  value={editBatchName}
                  onChange={(e) => setEditBatchName(e.target.value)}
                  maxLength={120}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Duration (minutes · 5–240)</label>
                <input
                  type="number"
                  required
                  min={5}
                  max={240}
                  value={editBatchDuration}
                  onChange={(e) => setEditBatchDuration(Number(e.target.value) || MOCK_DEFAULT_DURATION_MINUTES)}
                  className="w-full px-3 py-2 rounded-md bg-[#000000] border border-[#232A38] font-mono text-sm text-white"
                />
              </div>
            </div>

            {editBatchError && (
              <div className="rounded-md bg-[#FF2A5F]/15 border border-[#FF2A5F]/50 px-3 py-2 text-xs text-[#FFD5E0]">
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
                className="px-5 py-2 rounded-md bg-[#F59E0B] text-[#050810] text-xs font-bold hover:bg-[#FBBF24] disabled:opacity-50"
              >
                {editBatchBusy ? 'Saving...' : 'Save Batch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mock Operator X-Ray & Live Override Modal */}
      {isSuperAdmin && xrayMockStudentId !== null && (
        <MockOperatorXRayModal
          studentId={xrayMockStudentId}
          adminFetch={adminFetch}
          onClose={() => setXrayMockStudentId(null)}
          onMutated={() => void loadMockOverview(true)}
          notify={notify}
        />
      )}
    </div>
  );
}
