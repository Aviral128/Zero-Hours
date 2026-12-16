import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type { ChallengeCategory, DifficultyLevel, EvidenceAsset } from '../../shared/types.ts';

export type AutoTopicKey =
  | 'MATHEMATICS'
  | 'PHYSICS'
  | 'PYTHON_DEBUG'
  | 'TECHNICAL_DIAGNOSIS'
  | 'DETECTIVE'
  | 'LOCK_AND_KEY'
  | 'LOGIC';

export interface StagedQuestionDraft {
  tempId: string;
  slotId: string;
  title: string;
  category: ChallengeCategory;
  difficulty: DifficultyLevel;
  estimatedSeconds: number;
  instructions: string;
  options?: string[];
  correctAnswer: string;
  evidenceText?: string;
  codeSnippet?: string;
  formulaDisplay?: string;
  unit?: string;
  customInteractiveConfig?: Record<string, unknown>;
  customValidationRule?: Record<string, unknown>;
  customEvidenceAssets?: EvidenceAsset[];
  source: 'PDF' | 'CSV' | 'AUTO' | 'MANUAL';
  warnings: string[];
  ready: boolean;
}

interface BankQuestionRow {
  id: string;
  chapterNumber: number;
  obstacleNumber: number;
  obstacleTitle: string;
  orderIndex: number;
  category: ChallengeCategory;
  title: string;
  difficulty: DifficultyLevel;
  estimatedSeconds: number;
  instructions: string;
  answerSummary: string;
  isCustom: boolean;
  evidenceCount: number;
}

type StudioSubTab = 'IMPORT' | 'AUTOMATE' | 'BANK';

const ALL_SLOTS: string[] = Array.from({ length: 100 }, (_, i) =>
  i === 99 ? 'Q100' : `Q${String(i + 1).padStart(2, '0')}`,
);

const CHAPTER_PRESETS = [
  { label: 'Ch 1 · Q01', slot: 'Q01', chapter: 1 },
  { label: 'Ch 2 · Q21', slot: 'Q21', chapter: 2 },
  { label: 'Ch 3 · Q41', slot: 'Q41', chapter: 3 },
  { label: 'Ch 4 · Q61', slot: 'Q61', chapter: 4 },
  { label: 'Ch 5 · Q81', slot: 'Q81', chapter: 5 },
];

const TOPIC_OPTIONS: Array<{
  key: AutoTopicKey;
  label: string;
  shortDesc: string;
}> = [
  { key: 'MATHEMATICS', label: 'Mathematics', shortDesc: 'Number progressions & algebraic reasoning' },
  { key: 'PHYSICS', label: 'Physics', shortDesc: 'Circuits, kinematics & energy calculations' },
  { key: 'PYTHON_DEBUG', label: 'Python Trace', shortDesc: 'Live script execution & output deduction' },
  { key: 'TECHNICAL_DIAGNOSIS', label: 'Tech Diagnosis', shortDesc: 'Telemetry anomaly & fault isolation' },
  { key: 'DETECTIVE', label: 'Detective Logs', shortDesc: 'Contradiction analysis & witness audits' },
  { key: 'LOCK_AND_KEY', label: 'Keypad Cipher', shortDesc: 'Multi-step numeric checksum codes' },
  { key: 'LOGIC', label: 'Logic Switches', shortDesc: 'Boolean relay constraints & truth tables' },
];

const EDITABLE_CATEGORIES: Array<{ value: ChallengeCategory; label: string }> = [
  { value: 'DETECTIVE', label: 'Detective / MCQ' },
  { value: 'MATHEMATICS', label: 'Mathematics' },
  { value: 'PHYSICS', label: 'Physics' },
  { value: 'PYTHON_DEBUG', label: 'Python Debug' },
  { value: 'TECHNICAL_DIAGNOSIS', label: 'Technical Diagnosis' },
  { value: 'LOCK_AND_KEY', label: 'Keypad / Cipher' },
  { value: 'LOGIC', label: 'Logic / Switches' },
];

function isDraftReady(d: StagedQuestionDraft): boolean {
  if (!d.slotId || !/^Q(\d{2}|100)$/.test(d.slotId)) return false;
  if (!d.title.trim() || !d.instructions.trim()) return false;
  if (d.customValidationRule) return true;
  return Boolean(d.correctAnswer.trim());
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read PDF binary content.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function QuestionStudioPanel({
  adminFetch,
  notify,
  onMutated,
}: {
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  notify: (kind: 'INFO' | 'SUCCESS' | 'ERROR', text: string) => void;
  onMutated?: () => void;
}) {
  const [subTab, setSubTab] = useState<StudioSubTab>('IMPORT');

  // Live Bank State
  const [bank, setBank] = useState<BankQuestionRow[]>([]);
  const [customCount, setCustomCount] = useState(0);
  const [bankLoading, setBankLoading] = useState(true);
  const [bankSearch, setBankSearch] = useState('');
  const [bankChapter, setBankChapter] = useState<number>(0);
  const [bankCustomOnly, setBankCustomOnly] = useState(false);
  const [restoringSlot, setRestoringSlot] = useState<string | null>(null);
  const [confirmRestoreAll, setConfirmRestoreAll] = useState(false);
  const [restoringAll, setRestoringAll] = useState(false);

  // Import State
  const [importStartSlot, setImportStartSlot] = useState('Q01');
  const [importMode, setImportMode] = useState<'SEQUENTIAL' | 'FROM_FILE'>('SEQUENTIAL');
  const [importBusy, setImportBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showPasteCsv, setShowPasteCsv] = useState(false);
  const [pastedCsv, setPastedCsv] = useState('');
  const [lastImportReport, setLastImportReport] = useState<{
    fileName: string;
    kind: 'PDF' | 'CSV';
    count: number;
    pages?: number;
    warnings: string[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Automation State
  const [autoStartSlot, setAutoStartSlot] = useState('Q01');
  const [autoCount, setAutoCount] = useState(5);
  const [autoDifficulty, setAutoDifficulty] = useState<'MIXED' | DifficultyLevel>('MIXED');
  const [autoTopics, setAutoTopics] = useState<AutoTopicKey[]>([
    'MATHEMATICS',
    'PHYSICS',
    'PYTHON_DEBUG',
    'TECHNICAL_DIAGNOSIS',
    'DETECTIVE',
    'LOCK_AND_KEY',
    'LOGIC',
  ]);
  const [autoBusy, setAutoBusy] = useState(false);

  // Shared Staging Queue
  const [stagedDrafts, setStagedDrafts] = useState<StagedQuestionDraft[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [expandedDraftIds, setExpandedDraftIds] = useState<Record<string, boolean>>({});
  const stagingRef = useRef<HTMLDivElement | null>(null);

  const loadBank = useCallback(async () => {
    setBankLoading(true);
    try {
      const res = await adminFetch('/api/admin/questions/bank');
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to load live question bank.');
        return;
      }
      setBank(Array.isArray(data.questions) ? data.questions : []);
      setCustomCount(Number(data.customCount) || 0);
    } catch {
      notify('ERROR', 'Network error while loading question bank.');
    } finally {
      setBankLoading(false);
    }
  }, [adminFetch, notify]);

  useEffect(() => {
    void loadBank();
  }, [loadBank]);

  const downloadCsvEndpoint = async (endpoint: string, fallbackName: string) => {
    try {
      const res = await adminFetch(endpoint);
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Download failed.' }));
        notify('ERROR', err.error || 'CSV download failed.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fallbackName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('SUCCESS', `Downloaded ${fallbackName}`);
    } catch {
      notify('ERROR', 'Could not download CSV file.');
    }
  };

  const mergeStagedDrafts = (incoming: StagedQuestionDraft[], replace = false) => {
    setStagedDrafts((prev) => {
      const base = replace ? [] : [...prev];
      const normalized = incoming.map((d) => ({
        ...d,
        ready: isDraftReady(d),
      }));
      return [...base, ...normalized];
    });
    setTimeout(() => {
      stagingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const processUploadedFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
    const isCsv = lower.endsWith('.csv') || file.type === 'text/csv' || file.type === 'text/plain';

    if (!isPdf && !isCsv) {
      notify('ERROR', 'Please upload a .pdf or .csv question file.');
      return;
    }

    setImportBusy(true);
    setLastImportReport(null);
    try {
      if (isPdf) {
        if (file.size > 10 * 1024 * 1024) {
          notify('ERROR', 'PDF file exceeds the 10 MB limit.');
          return;
        }
        const pdfBase64 = await readFileAsBase64(file);
        const res = await adminFetch('/api/admin/questions/parse-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pdfBase64,
            startSlot: importStartSlot,
            assignmentMode: importMode,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify('ERROR', data.error || 'Failed to parse PDF file.');
          return;
        }
        const drafts: StagedQuestionDraft[] = Array.isArray(data.drafts) ? data.drafts : [];
        setLastImportReport({
          fileName: file.name,
          kind: 'PDF',
          count: drafts.length,
          pages: data.totalPages,
          warnings: Array.isArray(data.warnings) ? data.warnings : [],
        });
        if (drafts.length > 0) {
          mergeStagedDrafts(drafts, false);
          notify('SUCCESS', `Extracted ${drafts.length} question(s) from ${file.name}. Review and publish below.`);
        } else {
          notify('INFO', 'No questions were detected in the PDF. Check warnings for formatting guidance.');
        }
      } else {
        if (file.size > 2 * 1024 * 1024) {
          notify('ERROR', 'CSV file exceeds the 2 MB limit.');
          return;
        }
        const csvText = await file.text();
        const res = await adminFetch('/api/admin/questions/parse-csv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            csvText,
            startSlot: importStartSlot,
            assignmentMode: importMode,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify('ERROR', data.error || 'Failed to parse CSV file.');
          return;
        }
        const drafts: StagedQuestionDraft[] = Array.isArray(data.drafts) ? data.drafts : [];
        setLastImportReport({
          fileName: file.name,
          kind: 'CSV',
          count: drafts.length,
          warnings: Array.isArray(data.warnings) ? data.warnings : [],
        });
        if (drafts.length > 0) {
          mergeStagedDrafts(drafts, false);
          notify('SUCCESS', `Parsed ${drafts.length} question(s) from ${file.name}. Review and publish below.`);
        } else {
          notify('INFO', 'CSV parsed with 0 valid rows.');
        }
      }
    } catch {
      notify('ERROR', 'Upload failed due to a network or file-read error.');
    } finally {
      setImportBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleParsePastedCsv = async () => {
    if (!pastedCsv.trim()) {
      notify('ERROR', 'Paste CSV rows first.');
      return;
    }
    setImportBusy(true);
    setLastImportReport(null);
    try {
      const res = await adminFetch('/api/admin/questions/parse-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csvText: pastedCsv,
          startSlot: importStartSlot,
          assignmentMode: importMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to parse pasted CSV.');
        return;
      }
      const drafts: StagedQuestionDraft[] = Array.isArray(data.drafts) ? data.drafts : [];
      setLastImportReport({
        fileName: 'Pasted CSV',
        kind: 'CSV',
        count: drafts.length,
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
      });
      if (drafts.length > 0) {
        mergeStagedDrafts(drafts, false);
        setShowPasteCsv(false);
        setPastedCsv('');
        notify('SUCCESS', `Staged ${drafts.length} question(s) from pasted CSV.`);
      }
    } catch {
      notify('ERROR', 'Network error while parsing pasted CSV.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processUploadedFile(file);
  };

  const toggleTopic = (key: AutoTopicKey) => {
    setAutoTopics((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleAutoGenerate = async (publishImmediately: boolean) => {
    if (autoTopics.length === 0) {
      notify('ERROR', 'Select at least one topic engine to generate questions.');
      return;
    }
    setAutoBusy(true);
    try {
      const res = await adminFetch('/api/admin/questions/auto-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startSlot: autoStartSlot,
          count: autoCount,
          difficulty: autoDifficulty,
          topics: autoTopics,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Automated question generation failed.');
        return;
      }
      const drafts: StagedQuestionDraft[] = Array.isArray(data.drafts) ? data.drafts : [];
      if (drafts.length === 0) {
        notify('INFO', 'No questions were generated.');
        return;
      }

      if (publishImmediately) {
        const pubRes = await adminFetch('/api/admin/questions/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ drafts }),
        });
        const pubData = await pubRes.json();
        if (!pubRes.ok) {
          mergeStagedDrafts(drafts, false);
          notify('ERROR', pubData.error || 'Generated drafts, but publish failed. Review in staging.');
          return;
        }
        notify(
          'SUCCESS',
          `Auto-created & published ${pubData.publishedCount} verified station(s) (${(pubData.slots as string[]).join(', ')}).`,
        );
        await loadBank();
        onMutated?.();
      } else {
        mergeStagedDrafts(drafts, false);
        notify('SUCCESS', `Generated ${drafts.length} verified question(s) into the staging queue.`);
      }
    } catch {
      notify('ERROR', 'Network error during automated question creation.');
    } finally {
      setAutoBusy(false);
    }
  };

  const updateDraft = (
    tempId: string,
    patch: Partial<StagedQuestionDraft>,
    invalidateCompiled = true,
  ) => {
    setStagedDrafts((prev) =>
      prev.map((d) => {
        if (d.tempId !== tempId) return d;
        const next: StagedQuestionDraft = {
          ...d,
          ...patch,
        };
        if (invalidateCompiled) {
          delete next.customInteractiveConfig;
          delete next.customValidationRule;
          delete next.customEvidenceAssets;
        }
        next.ready = isDraftReady(next);
        next.warnings = next.ready ? [] : ['Fill in slot, title, instructions, and correct answer before publishing.'];
        return next;
      }),
    );
  };

  const removeDraft = (tempId: string) => {
    setStagedDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
  };

  const addBlankManualDraft = () => {
    const used = new Set(stagedDrafts.map((d) => d.slotId));
    const nextSlot = ALL_SLOTS.find((s) => s !== 'Q100' && !used.has(s)) || 'Q01';
    const fresh: StagedQuestionDraft = {
      tempId: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slotId: nextSlot,
      title: '',
      category: 'DETECTIVE',
      difficulty: 'MEDIUM',
      estimatedSeconds: 75,
      instructions: '',
      options: ['', '', '', ''],
      correctAnswer: '',
      source: 'MANUAL',
      warnings: ['Fill in title, instructions, and correct answer.'],
      ready: false,
    };
    setStagedDrafts((prev) => [fresh, ...prev]);
    setTimeout(() => {
      stagingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const loadBankRowIntoStaging = (row: BankQuestionRow) => {
    const cleanAnswer =
      row.answerSummary.startsWith('Exact:')
        ? row.answerSummary.replace(/^Exact:\s*/, '')
        : row.answerSummary.startsWith('Numeric:')
          ? row.answerSummary.replace(/^Numeric:\s*/, '').replace(/\s*\(.*\)$/, '')
          : row.answerSummary.startsWith('Code:')
            ? row.answerSummary.replace(/^Code:\s*/, '')
            : '';

    const draft: StagedQuestionDraft = {
      tempId: `edit-${row.id}-${Date.now()}`,
      slotId: row.id,
      title: row.title,
      category: EDITABLE_CATEGORIES.some((c) => c.value === row.category) ? row.category : 'DETECTIVE',
      difficulty: row.difficulty,
      estimatedSeconds: row.estimatedSeconds,
      instructions: row.instructions,
      options: undefined,
      correctAnswer: cleanAnswer,
      source: 'MANUAL',
      warnings: cleanAnswer
        ? []
        : [`Original answer rule (${row.answerSummary}) — enter the updated answer or options before publishing.`],
      ready: Boolean(cleanAnswer),
    };
    setStagedDrafts((prev) => [draft, ...prev.filter((d) => d.slotId !== row.id)]);
    setSubTab('IMPORT');
    setTimeout(() => {
      stagingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handlePublishStaged = async () => {
    const readyDrafts = stagedDrafts.filter((d) => isDraftReady(d));
    if (readyDrafts.length === 0) {
      notify('ERROR', 'No ready questions to publish. Fill in any missing answers first.');
      return;
    }

    setPublishing(true);
    try {
      const res = await adminFetch('/api/admin/questions/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drafts: readyDrafts }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to publish staged questions.');
        return;
      }

      const publishedIds = new Set(readyDrafts.map((d) => d.tempId));
      setStagedDrafts((prev) => prev.filter((d) => !publishedIds.has(d.tempId)));
      notify(
        'SUCCESS',
        `Published ${data.publishedCount} question(s) live (${(data.slots as string[]).join(', ')}). Game & Admin PDF are updated.`,
      );
      await loadBank();
      onMutated?.();
    } catch {
      notify('ERROR', 'Network error while publishing questions.');
    } finally {
      setPublishing(false);
    }
  };

  const handleRestoreSlot = async (slotId: string) => {
    setRestoringSlot(slotId);
    try {
      const res = await adminFetch(`/api/admin/questions/${encodeURIComponent(slotId)}/restore`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || `Failed to restore ${slotId}.`);
        return;
      }
      notify('SUCCESS', `${slotId} restored to built-in default.`);
      await loadBank();
      onMutated?.();
    } catch {
      notify('ERROR', `Network error restoring ${slotId}.`);
    } finally {
      setRestoringSlot(null);
    }
  };

  const handleRestoreAll = async () => {
    setRestoringAll(true);
    try {
      const res = await adminFetch('/api/admin/questions/restore-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bankChapter > 0 ? { chapterNumber: bankChapter } : {}),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to restore defaults.');
        return;
      }
      setConfirmRestoreAll(false);
      notify(
        'SUCCESS',
        data.restoredCount > 0
          ? `Restored ${data.restoredCount} custom station(s) back to defaults.`
          : 'All stations in this scope are already using defaults.',
      );
      await loadBank();
      onMutated?.();
    } catch {
      notify('ERROR', 'Network error while restoring defaults.');
    } finally {
      setRestoringAll(false);
    }
  };

  const readyCount = useMemo(() => stagedDrafts.filter((d) => isDraftReady(d)).length, [stagedDrafts]);
  const needsAttentionCount = stagedDrafts.length - readyCount;

  const filteredBank = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return bank.filter((row) => {
      if (bankChapter > 0 && row.chapterNumber !== bankChapter) return false;
      if (bankCustomOnly && !row.isCustom) return false;
      if (!q) return true;
      return (
        row.id.toLowerCase().includes(q) ||
        row.title.toLowerCase().includes(q) ||
        row.instructions.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.answerSummary.toLowerCase().includes(q)
      );
    });
  }, [bank, bankChapter, bankCustomOnly, bankSearch]);

  return (
    <div className="space-y-6">
      {/* Header & Global Studio Controls */}
      <div className="bg-[#020408] border border-[#212B3B] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#35D9FF]" />
            <h2 className="font-display text-lg font-bold text-[#F5F8FC]">
              Question Studio &amp; Automation Engine
            </h2>
          </div>
          <p className="text-xs text-[#B8C4D4] mt-1">
            Import question sets from PDF or CSV, auto-generate verified STEM &amp; logic stations, and publish directly to the live 100-question facility and Admin Answer Key PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              void downloadCsvEndpoint(
                '/api/admin/questions/template.csv',
                'chronosphere-question-import-template.csv',
              )
            }
            className="px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#00F0FF] text-xs font-medium text-[#F5F8FC] flex items-center gap-1.5 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#35D9FF]" />
            CSV Template
          </button>
          <button
            type="button"
            onClick={() =>
              void downloadCsvEndpoint(
                '/api/admin/questions/export.csv',
                'chronosphere-live-100-questions.csv',
              )
            }
            className="px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#00FF9D] text-xs font-medium text-[#F5F8FC] flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#00FF9D]" />
            Export Live CSV
          </button>
          <button
            type="button"
            onClick={() => void loadBank()}
            className="px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#B8C4D4] text-xs font-medium text-[#F5F8FC] flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${bankLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip + Sub-Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#020408] border border-[#212B3B] rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('IMPORT')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
              subTab === 'IMPORT'
                ? 'bg-[#00F0FF] text-[#020408]'
                : 'text-[#B8C4D4] hover:text-[#F5F8FC]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Import PDF &amp; CSV
          </button>
          <button
            type="button"
            onClick={() => setSubTab('AUTOMATE')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
              subTab === 'AUTOMATE'
                ? 'bg-[#00F0FF] text-[#020408]'
                : 'text-[#B8C4D4] hover:text-[#F5F8FC]'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            Auto-Create Engine
          </button>
          <button
            type="button"
            onClick={() => setSubTab('BANK')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
              subTab === 'BANK'
                ? 'bg-[#00F0FF] text-[#020408]'
                : 'text-[#B8C4D4] hover:text-[#F5F8FC]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Live 100-Station Bank
            {customCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                  subTab === 'BANK'
                    ? 'bg-[#020408]/20 text-[#020408]'
                    : 'bg-[#00F0FF]/15 text-[#35D9FF]'
                }`}
              >
                {customCount} Custom
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono">
          <div className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#212B3B] text-[#F5F8FC]">
            LIVE BANK: <span className="text-[#F5F8FC] font-semibold">{bank.length || 100}</span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#212B3B] text-[#F5F8FC]">
            CUSTOM: <span className="text-[#35D9FF] font-semibold">{customCount}</span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#212B3B] text-[#F5F8FC]">
            STAGED: <span className="text-[#00FF9D] font-semibold">{stagedDrafts.length}</span>
          </div>
        </div>
      </div>

      {/* =================================================================
       * SUB-TAB 1: PDF & CSV IMPORT
       * ================================================================= */}
      {subTab === 'IMPORT' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-[#020408] border border-[#212B3B] rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F5F8FC]">
                  Upload PDF or CSV Question Sheet
                </h3>
                <p className="text-xs text-[#B8C4D4] mt-0.5">
                  Automatically extracts numbered questions, A–D choices, inline answers, and trailing Answer Keys into an editable staging preview.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPasteCsv((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#00F0FF] text-xs font-medium text-[#F5F8FC] transition-colors"
              >
                {showPasteCsv ? 'Hide Raw CSV Paste' : 'Paste Raw CSV'}
              </button>
            </div>

            {/* Slot Target Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg bg-[#020408] border border-[#212B3B]">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#B8C4D4] mb-2">
                  Start Target Slot
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {CHAPTER_PRESETS.map((p) => (
                    <button
                      key={p.slot}
                      type="button"
                      onClick={() => setImportStartSlot(p.slot)}
                      className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
                        importStartSlot === p.slot
                          ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#35D9FF]'
                          : 'bg-[#020408] border-[#212B3B] text-[#B8C4D4] hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <select
                  value={importStartSlot}
                  onChange={(e) => setImportStartSlot(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#020408] border border-[#212B3B] text-sm font-mono text-[#F5F8FC]"
                >
                  {ALL_SLOTS.slice(0, 99).map((s) => (
                    <option key={s} value={s}>
                      Start at {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#B8C4D4] mb-2">
                  Slot Assignment Mode
                </label>
                <div className="space-y-2">
                  <label className="flex items-start gap-2.5 p-2 rounded-md bg-[#020408] border border-[#212B3B] cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'SEQUENTIAL'}
                      onChange={() => setImportMode('SEQUENTIAL')}
                      className="mt-0.5 accent-[#00F0FF]"
                    />
                    <div>
                      <div className="text-xs font-semibold text-white">Sequential from {importStartSlot}</div>
                      <div className="text-[11px] text-[#B8C4D4]">
                        Best for PDFs or new packs — fills {importStartSlot}, next slot, etc. (keeps Q100 Final Protocol safe).
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start gap-2.5 p-2 rounded-md bg-[#020408] border border-[#212B3B] cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'FROM_FILE'}
                      onChange={() => setImportMode('FROM_FILE')}
                      className="mt-0.5 accent-[#00F0FF]"
                    />
                    <div>
                      <div className="text-xs font-semibold text-white">Use Slot IDs from File</div>
                      <div className="text-[11px] text-[#B8C4D4]">
                        Uses the <code className="text-[#35D9FF]">slot</code> column in CSV or <code className="text-[#35D9FF]">Q01</code> headers in PDF.
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => !importBusy && fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                dragOver
                  ? 'border-[#00F0FF] bg-[#00F0FF]/10'
                  : 'border-[#212B3B] bg-[#020408]/70 hover:border-[#00F0FF]/60 hover:bg-[#020408]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.csv,application/pdf,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void processUploadedFile(f);
                }}
              />
              <div className="flex items-center justify-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-lg bg-[#00F0FF]/10 border border-[#00F0FF]/30 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-[#35D9FF]" />
                </div>
                <div className="w-11 h-11 rounded-lg bg-[#00FF9D]/10 border border-[#00FF9D]/30 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5 text-[#00FF9D]" />
                </div>
              </div>
              <div className="font-display text-sm font-semibold text-[#F5F8FC]">
                {importBusy
                  ? 'Extracting & parsing questions on server...'
                  : 'Drop a .PDF or .CSV file here, or click to browse'}
              </div>
              <p className="text-xs text-[#B8C4D4] mt-1">
                Supports multi-page text PDFs (up to 10 MB) and RFC-4180 CSV sheets (up to 2 MB). Nothing goes live until you click Publish.
              </p>
            </div>

            {/* Optional Paste Raw CSV */}
            {showPasteCsv && (
              <div className="space-y-2.5 p-4 rounded-lg bg-[#020408] border border-[#00F0FF]/30">
                <label className="block text-xs font-semibold text-white">
                  Paste CSV Content (with header row)
                </label>
                <textarea
                  rows={5}
                  value={pastedCsv}
                  onChange={(e) => setPastedCsv(e.target.value)}
                  placeholder="slot,title,category,difficulty,instructions,options,correct_answer&#10;Q01,Bus Voltage Audit,PHYSICS,MEDIUM,Calculate power in watts for 12V and 4A.,,48"
                  className="w-full px-3 py-2 rounded-md bg-[#020408] border border-[#212B3B] font-mono text-xs text-[#F5F8FC] focus:outline-none focus:border-[#00F0FF]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPasteCsv(false)}
                    className="px-3 py-1.5 rounded-md bg-[#020408] border border-[#212B3B] text-xs text-[#F5F8FC]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={importBusy}
                    onClick={() => void handleParsePastedCsv()}
                    className="px-4 py-1.5 rounded-md bg-[#00F0FF] text-[#020408] text-xs font-semibold hover:bg-[#35D9FF] disabled:opacity-50"
                  >
                    {importBusy ? 'Parsing...' : 'Parse Pasted CSV'}
                  </button>
                </div>
              </div>
            )}

            {/* Import Diagnostics Banner */}
            {lastImportReport && (
              <div className="p-4 rounded-lg bg-[#020408] border border-[#212B3B] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <CheckCircle2 className="w-4 h-4 text-[#00FF9D]" />
                    Parsed {lastImportReport.fileName} ({lastImportReport.kind}) —{' '}
                    <span className="text-[#35D9FF] font-mono">{lastImportReport.count} question(s)</span>
                    {lastImportReport.pages ? ` across ${lastImportReport.pages} page(s)` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastImportReport(null)}
                    className="text-[#B8C4D4] hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {lastImportReport.warnings.length > 0 && (
                  <ul className="space-y-1 text-[11px] text-amber-300 list-disc pl-5">
                    {lastImportReport.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Formatting Guide Side Card */}
          <div className="bg-[#020408] border border-[#212B3B] rounded-xl p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#F5F8FC] uppercase tracking-wider">
              Supported Formats
            </h3>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#35D9FF] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> PDF Question Papers
              </div>
              <pre className="p-3 rounded-lg bg-[#020408] border border-[#212B3B] text-[11px] font-mono text-[#F5F8FC] whitespace-pre-wrap leading-relaxed">
{`1. Which gate outputs 1 only when both inputs match?
A) XOR
B) XNOR
C) NAND
D) NOR
Answer: B`}
              </pre>
              <p className="text-[11px] text-[#B8C4D4]">
                Also recognizes <code className="text-[#F5F8FC]">Q01.</code> / <code className="text-[#F5F8FC]">Question 1:</code> numbering and a separate <code className="text-[#F5F8FC]">Answer Key: 1. B  2. 42</code> section at the bottom of the PDF.
              </p>
            </div>

            <div className="border-t border-[#212B3B] pt-4 space-y-2">
              <div className="text-xs font-semibold text-[#00FF9D] flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5" /> CSV Columns
              </div>
              <p className="text-[11px] text-[#B8C4D4] leading-relaxed">
                Columns: <code className="text-[#F5F8FC]">slot</code>, <code className="text-[#F5F8FC]">title</code>, <code className="text-[#F5F8FC]">category</code>, <code className="text-[#F5F8FC]">difficulty</code>, <code className="text-[#F5F8FC]">instructions</code>, <code className="text-[#F5F8FC]">options</code> (separate with <code className="text-[#35D9FF]">|</code> or use <code className="text-[#F5F8FC]">option_a..d</code>), <code className="text-[#F5F8FC]">correct_answer</code>, <code className="text-[#F5F8FC]">evidence</code>, <code className="text-[#F5F8FC]">code_snippet</code>.
              </p>
            </div>

            <div className="border-t border-[#212B3B] pt-4">
              <button
                type="button"
                onClick={addBlankManualDraft}
                className="w-full py-2.5 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#00F0FF] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#35D9FF]" />
                Add Single Manual Question
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
       * SUB-TAB 2: AUTOMATED QUESTION CREATION ENGINE
       * ================================================================= */}
      {subTab === 'AUTOMATE' && (
        <div className="bg-[#020408] border border-[#212B3B] rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-[#35D9FF]" />
                <h3 className="font-display text-base font-bold text-[#F5F8FC]">
                  Automated Question Generator
                </h3>
              </div>
              <p className="text-xs text-[#B8C4D4] mt-1">
                Procedurally synthesizes fresh, mathematically verified Chronosphere stations with randomized parameters, calibrated distractors, and server-side answer validators.
              </p>
            </div>
          </div>

          {/* Row 1: Slot, Count, Difficulty */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-[#020408] border border-[#212B3B] space-y-2.5">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#B8C4D4]">
                Start Target Slot
              </label>
              <div className="flex flex-wrap gap-1">
                {CHAPTER_PRESETS.map((p) => (
                  <button
                    key={p.slot}
                    type="button"
                    onClick={() => setAutoStartSlot(p.slot)}
                    className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
                      autoStartSlot === p.slot
                        ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#35D9FF]'
                        : 'bg-[#020408] border-[#212B3B] text-[#B8C4D4] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <select
                value={autoStartSlot}
                onChange={(e) => setAutoStartSlot(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#020408] border border-[#212B3B] text-sm font-mono text-white"
              >
                {ALL_SLOTS.slice(0, 99).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-4 rounded-lg bg-[#020408] border border-[#212B3B] space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-mono uppercase tracking-wider text-[#B8C4D4]">
                  Number of Questions
                </label>
                <span className="font-mono text-sm font-bold text-[#35D9FF]">{autoCount}</span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                value={autoCount}
                onChange={(e) => setAutoCount(Number(e.target.value))}
                className="w-full accent-[#00F0FF]"
              />
              <div className="flex items-center gap-1.5">
                {[1, 5, 10, 15, 20].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAutoCount(n)}
                    className={`flex-1 py-1 rounded text-xs font-mono border transition-colors ${
                      autoCount === n
                        ? 'bg-[#00F0FF] text-[#020408] border-[#00F0FF] font-bold'
                        : 'bg-[#020408] border-[#212B3B] text-[#F5F8FC] hover:border-[#B8C4D4]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#020408] border border-[#212B3B] space-y-2.5">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#B8C4D4]">
                Difficulty Profile
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['MIXED', 'EASY', 'MEDIUM', 'HARD'] as const).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setAutoDifficulty(diff)}
                    className={`py-2 rounded-md text-xs font-mono font-semibold border transition-colors ${
                      autoDifficulty === diff
                        ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#35D9FF]'
                        : 'bg-[#020408] border-[#212B3B] text-[#B8C4D4] hover:text-white'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 2: Topic Engines */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#B8C4D4]">
                Active Challenge Engines ({autoTopics.length} / {TOPIC_OPTIONS.length})
              </label>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setAutoTopics(TOPIC_OPTIONS.map((t) => t.key))}
                  className="text-[#35D9FF] hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setAutoTopics([])}
                  className="text-[#B8C4D4] hover:text-white"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {TOPIC_OPTIONS.map((topic) => {
                const selected = autoTopics.includes(topic.key);
                return (
                  <button
                    key={topic.key}
                    type="button"
                    onClick={() => toggleTopic(topic.key)}
                    className={`text-left p-3 rounded-lg border transition-all ${
                      selected
                        ? 'bg-[#00F0FF]/10 border-[#00F0FF] text-white'
                        : 'bg-[#020408] border-[#212B3B] text-[#B8C4D4] hover:border-[#B8C4D4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{topic.label}</span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          selected ? 'bg-[#00FF9D]' : 'bg-[#0E131E]'
                        }`}
                      />
                    </div>
                    <p className="text-[11px] text-[#B8C4D4] mt-1 leading-snug">{topic.shortDesc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#212B3B]">
            <div className="text-xs text-[#B8C4D4]">
              Will assign sequential slots starting at{' '}
              <span className="font-mono text-[#35D9FF]">{autoStartSlot}</span> (reserving Q100 Final Protocol).
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={autoBusy || autoTopics.length === 0}
                onClick={() => void handleAutoGenerate(false)}
                className="px-4 py-2.5 rounded-lg bg-[#020408] border border-[#00F0FF] text-[#35D9FF] hover:bg-[#00F0FF]/10 text-xs font-semibold flex items-center gap-2 disabled:opacity-50 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                {autoBusy ? 'Generating...' : `Generate ${autoCount} to Staging`}
              </button>
              <button
                type="button"
                disabled={autoBusy || autoTopics.length === 0}
                onClick={() => void handleAutoGenerate(true)}
                className="px-4 py-2.5 rounded-lg bg-[#00FF9D] text-[#020408] hover:brightness-110 text-xs font-bold flex items-center gap-2 disabled:opacity-50 transition-colors"
              >
                <Zap className="w-4 h-4" />
                {autoBusy ? 'Creating & Publishing...' : `Auto-Create & Publish ${autoCount} Live`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
       * SHARED STAGING & REVIEW QUEUE
       * ================================================================= */}
      {stagedDrafts.length > 0 && subTab !== 'BANK' && (
        <section
          ref={stagingRef}
          className="bg-[#020408] border border-[#00F0FF]/40 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-4 bg-[#020408] border-b border-[#212B3B] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#F5F8FC] flex items-center gap-2">
                Staging &amp; Review Queue
                <span className="px-2 py-0.5 rounded bg-[#00F0FF]/15 text-[#35D9FF] font-mono text-xs">
                  {stagedDrafts.length} Staged
                </span>
              </h3>
              <p className="text-xs text-[#B8C4D4] mt-0.5">
                <span className="text-[#00FF9D] font-mono">{readyCount} ready</span>
                {needsAttentionCount > 0 && (
                  <>
                    {' · '}
                    <span className="text-amber-300 font-mono">
                      {needsAttentionCount} need answer/details
                    </span>
                  </>
                )}
                {' — '}Edit any question inline before publishing to the live facility.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addBlankManualDraft}
                className="px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#B8C4D4] text-xs font-medium text-[#F5F8FC] flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
              <button
                type="button"
                onClick={() => setStagedDrafts([])}
                className="px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#FF2A5F]/60 text-xs font-medium text-[#F5F8FC] hover:text-[#FF2A5F]"
              >
                Clear Queue
              </button>
              <button
                type="button"
                disabled={publishing || readyCount === 0}
                onClick={() => void handlePublishStaged()}
                className="px-4 py-2 rounded-lg bg-[#00FF9D] text-[#020408] hover:brightness-110 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                {publishing ? 'Publishing...' : `Publish ${readyCount} Ready Question${readyCount === 1 ? '' : 's'} Live`}
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#212B3B] max-h-[680px] overflow-y-auto">
            {stagedDrafts.map((draft, idx) => {
              const ready = isDraftReady(draft);
              const isExpanded = Boolean(expandedDraftIds[draft.tempId]);
              return (
                <div key={draft.tempId} className="p-4 bg-[#020408] hover:bg-[#020408] transition-colors space-y-3">
                  {/* Top Row: Slot, Title, Category, Difficulty, Status, Remove */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                    <div className="md:col-span-2 flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[#B8C4D4] w-5">#{idx + 1}</span>
                      <select
                        value={draft.slotId}
                        onChange={(e) => updateDraft(draft.tempId, { slotId: e.target.value }, false)}
                        className="w-full px-2 py-1.5 rounded bg-[#020408] border border-[#212B3B] font-mono text-xs text-[#35D9FF] font-semibold"
                      >
                        {ALL_SLOTS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-4">
                      <input
                        value={draft.title}
                        onChange={(e) => updateDraft(draft.tempId, { title: e.target.value }, false)}
                        placeholder="Station Title (e.g. Circuit Load Diagnostic)"
                        className="w-full px-2.5 py-1.5 rounded bg-[#020408] border border-[#212B3B] text-xs text-white focus:outline-none focus:border-[#00F0FF]"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <select
                        value={draft.category}
                        onChange={(e) =>
                          updateDraft(draft.tempId, { category: e.target.value as ChallengeCategory }, true)
                        }
                        className="w-full px-2 py-1.5 rounded bg-[#020408] border border-[#212B3B] text-xs text-[#F5F8FC]"
                      >
                        {EDITABLE_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <select
                        value={draft.difficulty}
                        onChange={(e) =>
                          updateDraft(draft.tempId, { difficulty: e.target.value as DifficultyLevel }, false)
                        }
                        className="w-full px-2 py-1.5 rounded bg-[#020408] border border-[#212B3B] text-xs font-mono text-[#F5F8FC]"
                      >
                        <option value="EASY">EASY</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="HARD">HARD</option>
                      </select>
                    </div>

                    <div className="md:col-span-2 flex items-center justify-end gap-2">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                          ready
                            ? 'bg-[#00FF9D]/10 border-[#00FF9D]/40 text-[#00FF9D]'
                            : 'bg-amber-500/10 border-amber-500/40 text-amber-300'
                        }`}
                      >
                        {draft.source} · {ready ? 'READY' : 'NEEDS ANSWER'}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeDraft(draft.tempId)}
                        title="Remove from staging"
                        className="p-1.5 rounded bg-[#020408] border border-[#212B3B] text-[#B8C4D4] hover:text-[#FF2A5F] hover:border-[#FF2A5F]/50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Prompt + Answer Row */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                    <div className="md:col-span-8">
                      <textarea
                        rows={2}
                        value={draft.instructions}
                        onChange={(e) => updateDraft(draft.tempId, { instructions: e.target.value }, true)}
                        placeholder="Question instructions / prompt shown to the student..."
                        className="w-full px-2.5 py-1.5 rounded bg-[#020408] border border-[#212B3B] text-xs text-[#F5F8FC] focus:outline-none focus:border-[#00F0FF]"
                      />
                    </div>
                    <div className="md:col-span-4 space-y-1.5">
                      <input
                        value={draft.correctAnswer}
                        onChange={(e) => updateDraft(draft.tempId, { correctAnswer: e.target.value }, true)}
                        placeholder="Correct Answer (e.g. B, 42, or exact text)"
                        className={`w-full px-2.5 py-1.5 rounded bg-[#020408] border text-xs font-mono focus:outline-none ${
                          draft.correctAnswer.trim() || draft.customValidationRule
                            ? 'border-[#00FF9D]/40 text-[#00FF9D]'
                            : 'border-amber-400 text-amber-200'
                        }`}
                      />
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDraftIds((prev) => ({
                              ...prev,
                              [draft.tempId]: !prev[draft.tempId],
                            }))
                          }
                          className="text-[11px] text-[#35D9FF] hover:underline"
                        >
                          {isExpanded ? 'Hide Options & Evidence' : 'Edit Options / Evidence / Code'}
                        </button>
                        {draft.options && draft.options.length > 0 && (
                          <span className="text-[10px] font-mono text-[#B8C4D4]">
                            {draft.options.length} choices
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expanded Options / Evidence / Code Editor */}
                  {isExpanded && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#212B3B]/70">
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#B8C4D4] mb-1">
                          Multiple-Choice Options (separate with | )
                        </label>
                        <input
                          value={(draft.options || []).join(' | ')}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const opts = raw
                              .split('|')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            updateDraft(
                              draft.tempId,
                              { options: opts.length > 0 ? opts : undefined },
                              true,
                            );
                          }}
                          placeholder="Option A | Option B | Option C | Option D"
                          className="w-full px-2.5 py-1.5 rounded bg-[#020408] border border-[#212B3B] text-xs text-[#F5F8FC]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#B8C4D4] mb-1">
                          Evidence / Telemetry Notes (optional)
                        </label>
                        <input
                          value={draft.evidenceText || ''}
                          onChange={(e) =>
                            updateDraft(
                              draft.tempId,
                              { evidenceText: e.target.value || undefined },
                              true,
                            )
                          }
                          placeholder="Context log, telemetry reading, or witness statement..."
                          className="w-full px-2.5 py-1.5 rounded bg-[#020408] border border-[#212B3B] text-xs text-[#F5F8FC]"
                        />
                      </div>
                      {(draft.category === 'PYTHON_DEBUG' || draft.codeSnippet) && (
                        <div className="md:col-span-2">
                          <label className="block text-[10px] font-mono uppercase text-[#B8C4D4] mb-1">
                            Python Code Snippet
                          </label>
                          <textarea
                            rows={3}
                            value={draft.codeSnippet || ''}
                            onChange={(e) =>
                              updateDraft(
                                draft.tempId,
                                { codeSnippet: e.target.value || undefined },
                                true,
                              )
                            }
                            placeholder="x = 4&#10;print(x * 3 + 2)"
                            className="w-full px-2.5 py-1.5 rounded bg-[#020408] border border-[#212B3B] font-mono text-xs text-[#00FF9D]"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {draft.warnings.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{draft.warnings.join(' · ')}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================================
       * SUB-TAB 3: LIVE 100-QUESTION BANK MANAGER
       * ================================================================= */}
      {subTab === 'BANK' && (
        <section className="bg-[#020408] border border-[#212B3B] rounded-xl overflow-hidden">
          <div className="p-4 bg-[#020408] border-b border-[#212B3B] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[#B8C4D4] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Search Q01–Q100, title, answer..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#020408] border border-[#212B3B] text-xs text-white focus:outline-none focus:border-[#00F0FF]"
                />
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-[#020408] border border-[#212B3B] rounded-lg">
                {[0, 1, 2, 3, 4, 5].map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setBankChapter(ch)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono transition-colors ${
                      bankChapter === ch
                        ? 'bg-[#00F0FF] text-[#020408] font-bold'
                        : 'text-[#B8C4D4] hover:text-white'
                    }`}
                  >
                    {ch === 0 ? 'All' : `Ch ${ch}`}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setBankCustomOnly((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  bankCustomOnly
                    ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#35D9FF]'
                    : 'bg-[#020408] border-[#212B3B] text-[#F5F8FC] hover:text-white'
                }`}
              >
                Custom Only ({customCount})
              </button>
            </div>

            {customCount > 0 && (
              <div className="flex items-center gap-2">
                {!confirmRestoreAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmRestoreAll(true)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/40 text-amber-300 hover:bg-amber-500/20 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore {bankChapter > 0 ? `Ch ${bankChapter}` : 'All'} Defaults
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#020408]/50 border border-[#FF2A5F]/50 text-xs">
                    <span className="text-[#F5F8FC]">Restore defaults?</span>
                    <button
                      type="button"
                      disabled={restoringAll}
                      onClick={() => void handleRestoreAll()}
                      className="px-2 py-0.5 rounded bg-[#FF2A5F] text-white font-semibold hover:bg-[#FF2A5F] disabled:opacity-50"
                    >
                      {restoringAll ? '...' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestoreAll(false)}
                      className="px-2 py-0.5 rounded bg-[#020408] text-[#F5F8FC] hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#020408] border-b border-[#212B3B] text-[11px] font-mono uppercase text-[#B8C4D4]">
                <tr>
                  <th className="py-2.5 px-4">Slot</th>
                  <th className="py-2.5 px-4">Station &amp; Prompt</th>
                  <th className="py-2.5 px-4">Engine</th>
                  <th className="py-2.5 px-4">Verified Answer Key</th>
                  <th className="py-2.5 px-4">Origin</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#212B3B]/70 text-xs">
                {filteredBank.map((row) => (
                  <tr key={row.id} className="hover:bg-[#020408]/80 transition-colors">
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <div className="font-bold text-[#35D9FF]">{row.id}</div>
                      <div className="text-[10px] text-[#B8C4D4]">
                        Ch {row.chapterNumber} · Ob {row.obstacleNumber}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-semibold text-white">{row.title}</div>
                      <div className="text-[11px] text-[#B8C4D4] line-clamp-2 mt-0.5">
                        {row.instructions}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-[11px] text-[#F5F8FC]">{row.category}</div>
                      <div className="text-[10px] font-mono text-[#B8C4D4]">{row.difficulty}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#00FF9D] max-w-xs break-words">
                      {row.answerSummary}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {row.isCustom ? (
                        <span className="px-2 py-0.5 rounded bg-[#00F0FF]/15 border border-[#00F0FF]/40 text-[#35D9FF] font-mono text-[10px] font-semibold">
                          CUSTOM
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-[#070A11] border border-[#212B3B] text-[#B8C4D4] font-mono text-[10px]">
                          DEFAULT
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadBankRowIntoStaging(row)}
                          className="px-2.5 py-1 rounded bg-[#020408] border border-[#212B3B] hover:border-[#00F0FF] text-[#F5F8FC] text-[11px] font-medium inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                        {row.isCustom && (
                          <button
                            type="button"
                            disabled={restoringSlot === row.id}
                            onClick={() => void handleRestoreSlot(row.id)}
                            className="px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/40 hover:bg-amber-500/20 text-amber-300 text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {restoringSlot === row.id ? '...' : 'Restore'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!bankLoading && filteredBank.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#B8C4D4]">
                      No stations match your current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
