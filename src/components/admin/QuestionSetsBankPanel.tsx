import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Download,
  FileText,
  Layers,
  RefreshCw,
  Search,
} from 'lucide-react';

interface BankEvidenceAsset {
  id: string;
  title: string;
  type: string;
  content: string;
}

interface BankQuestionItem {
  id: string;
  chapterNumber: number;
  obstacleNumber: number;
  obstacleTitle: string;
  orderIndex: number;
  category: string;
  difficulty: string;
  title: string;
  instructions: string;
  evidenceAssets: BankEvidenceAsset[];
  interactiveConfig: Record<string, unknown>;
  validationType: string;
  answerDisplay: string;
}

interface BankQuestionSet {
  setNumber: number;
  code: string;
  label: string;
  count: number;
  protocolFragments: {
    part1: string;
    part2: string;
    part3: string;
    combined: string;
  };
  questions: BankQuestionItem[];
}

interface BankPayload {
  totalSets: number;
  totalQuestionsAcrossAllSets: number;
  sets: BankQuestionSet[];
}

const CHAPTER_LABELS: Record<number, string> = {
  1: 'CH 1 · Entrance Hall',
  2: 'CH 2 · Security Corridor',
  3: 'CH 3 · Research Wing',
  4: 'CH 4 · Server Vault',
  5: 'CH 5 · Chronosphere Core',
};

export function QuestionSetsBankPanel({
  adminFetch,
  notify,
}: {
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  notify: (kind: 'INFO' | 'SUCCESS' | 'ERROR', text: string) => void;
}) {
  const [payload, setPayload] = useState<BankPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSet, setActiveSet] = useState<number>(1);
  const [chapterFilter, setChapterFilter] = useState<number | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [expandAll, setExpandAll] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState<string | null>(null);

  const loadBank = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/question-sets');
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Could not load 500-question set bank.');
        return;
      }
      setPayload(data as BankPayload);
    } catch {
      notify('ERROR', 'Network error while loading 500-question bank.');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify]);

  useEffect(() => {
    void loadBank();
  }, [loadBank]);

  const currentSet = useMemo(() => {
    if (!payload?.sets?.length) return null;
    return payload.sets.find((s) => s.setNumber === activeSet) ?? payload.sets[0];
  }, [payload, activeSet]);

  const categories = useMemo(() => {
    if (!currentSet) return [];
    return Array.from(new Set(currentSet.questions.map((q) => q.category))).sort();
  }, [currentSet]);

  const filteredQuestions = useMemo(() => {
    if (!currentSet) return [];
    const term = search.trim().toLowerCase();
    return currentSet.questions.filter((q) => {
      if (chapterFilter !== 'ALL' && q.chapterNumber !== chapterFilter) return false;
      if (categoryFilter !== 'ALL' && q.category !== categoryFilter) return false;
      if (!term) return true;
      return (
        q.id.toLowerCase().includes(term) ||
        q.title.toLowerCase().includes(term) ||
        q.instructions.toLowerCase().includes(term) ||
        q.answerDisplay.toLowerCase().includes(term) ||
        q.category.toLowerCase().includes(term) ||
        q.obstacleTitle.toLowerCase().includes(term)
      );
    });
  }, [currentSet, chapterFilter, categoryFilter, search]);

  const toggleExpand = (key: string) => {
    setExpandedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleExpandAll = () => {
    const next = !expandAll;
    setExpandAll(next);
    if (!next) {
      setExpandedIds({});
    } else if (currentSet) {
      const nextMap: Record<string, boolean> = {};
      for (const q of filteredQuestions) {
        nextMap[`${currentSet.setNumber}:${q.id}`] = true;
      }
      setExpandedIds(nextMap);
    }
  };

  const handleCopyAnswer = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1400);
    } catch {
      notify('INFO', text);
    }
  };

  const handleDownloadPdf = async (setParam: number | 'ALL', includeAnswers: boolean) => {
    const busyTag = `${setParam}_${includeAnswers ? 'KEY' : 'BOOKLET'}`;
    setPdfBusy(busyTag);
    try {
      const qs = `set=${setParam === 'ALL' ? 'all' : setParam}&answers=${includeAnswers ? 'true' : 'false'}`;
      const res = await adminFetch(`/api/admin/questions/pdf?${qs}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('ERROR', err.error || 'Could not generate PDF.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        setParam === 'ALL'
          ? includeAnswers
            ? 'CHRONOSPHERE_ALL_5_SETS_500_QUESTIONS_MASTER_KEY.pdf'
            : 'CHRONOSPHERE_ALL_5_SETS_500_QUESTIONS_BOOKLET.pdf'
          : includeAnswers
            ? `CHRONOSPHERE_SET_${setParam}_100_QUESTIONS_MASTER_KEY.pdf`
            : `CHRONOSPHERE_SET_${setParam}_100_QUESTIONS_BOOKLET.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(
        'SUCCESS',
        setParam === 'ALL'
          ? includeAnswers
            ? 'Downloaded All 5 Sets (500 Questions) Master Answer Key PDF.'
            : 'Downloaded All 5 Sets (500 Questions) Booklet PDF.'
          : includeAnswers
            ? `Downloaded Set ${setParam} (100 Questions) Master Answer Key PDF.`
            : `Downloaded Set ${setParam} (100 Questions) Booklet PDF.`
      );
    } catch {
      notify('ERROR', 'Network error while generating question bank PDF.');
    } finally {
      setPdfBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Master PDF Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#35D9FF] flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            <span>OFFICIAL 5-SET QUESTION BANK // 500 VERIFIED QUESTIONS &amp; ANSWERS</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[#F5F8FC] mt-1">
            Set-Wise Official Questions &amp; Master Answer Keys
          </h2>
          <p className="text-xs text-[#B8C4D4] mt-0.5">
            5 distinct 100-question variants (Set 1–Set 5) with rotated names, values, clues, and final codes. Every PDF exports 1 whole A4 page per question with a full Station Console Image, written text, and both visual &amp; text answers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadBank()}
            className="px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#00F0FF] text-xs font-medium text-[#F5F8FC] inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={() => void handleDownloadPdf(activeSet, false)}
            className="px-3 py-2 rounded-lg bg-[#00F0FF]/12 border border-[#00F0FF]/50 hover:bg-[#35D9FF]/24 text-xs font-mono font-bold text-[#35D9FF] inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{pdfBusy === `${activeSet}_BOOKLET` ? 'Generating...' : `Set ${activeSet} Booklet PDF`}</span>
          </button>
          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={() => void handleDownloadPdf(activeSet, true)}
            className="px-3 py-2 rounded-lg bg-[#00FF9D]/14 border border-[#00FF9D]/55 hover:brightness-110/25 text-xs font-mono font-bold text-[#00FF9D] inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{pdfBusy === `${activeSet}_KEY` ? 'Generating...' : `Set ${activeSet} + Answers PDF`}</span>
          </button>
          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={() => void handleDownloadPdf('ALL', false)}
            className="px-3 py-2 rounded-lg bg-[#00F0FF]/12 border border-[#00F0FF]/50 hover:bg-[#35D9FF]/24 text-xs font-mono font-bold text-[#35D9FF] inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{pdfBusy === 'ALL_BOOKLET' ? 'Generating 500 Q...' : 'All 500 Booklet PDF'}</span>
          </button>
          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={() => void handleDownloadPdf('ALL', true)}
            className="px-3 py-2 rounded-lg bg-[#FFB800]/14 border border-[#FFB800]/55 hover:bg-[#FFB800]/26 text-xs font-mono font-bold text-[#FFB800] inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{pdfBusy === 'ALL_KEY' ? 'Generating 500 Q...' : 'All 500 (Image + Text + Answers) PDF'}</span>
          </button>
        </div>
      </div>

      {/* 5-Set Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {(payload?.sets || [1, 2, 3, 4, 5].map((n) => ({
          setNumber: n,
          code: `SET-${n}`,
          label: `Set ${n}`,
          count: 100,
          protocolFragments: { part1: '—', part2: '—', part3: '—', combined: '—' },
          questions: [],
        }))).map((setItem) => {
          const isSelected = activeSet === setItem.setNumber;
          return (
            <button
              key={setItem.setNumber}
              type="button"
              onClick={() => {
                setActiveSet(setItem.setNumber);
                setExpandAll(false);
                setExpandedIds({});
              }}
              className={`text-left rounded-xl p-3.5 border transition-all ${
                isSelected
                  ? 'bg-[#070A11] border-[#00F0FF] shadow-[0_0_22px_rgba(0,240,255,0.22)]'
                  : 'bg-[#020408] border-[#212B3B] hover:border-[#00F0FF]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-mono text-[11px] font-bold uppercase tracking-[0.16em] ${
                    isSelected ? 'text-[#35D9FF]' : 'text-[#B8C4D4]'
                  }`}
                >
                  {setItem.code}
                </span>
                <span className="font-mono text-[11px] font-bold text-[#00FF9D] tabular-nums">
                  {setItem.count} Q
                </span>
              </div>
              <div className="font-display text-sm font-bold text-white mt-1 truncate">
                {setItem.label}
              </div>
              <div className="font-mono text-[11px] text-[#B8C4D4] mt-1.5 flex items-center justify-between">
                <span>Q100 Code:</span>
                <span className="text-[#FFB800] font-bold">{setItem.protocolFragments.combined}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Set Summary + Filter Toolbar */}
      <div className="bg-[#020408] border border-[#212B3B] rounded-xl p-4 space-y-3">
        {currentSet && (
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
              <span className="inline-flex items-center gap-1.5 text-[#35D9FF] font-bold">
                <Layers className="w-3.5 h-3.5" />
                {currentSet.label}
              </span>
              <span className="text-white/25">·</span>
              <span className="text-[#35D9FF]">
                Q20=<strong className="text-[#FFB800]">{currentSet.protocolFragments.part1}</strong>
              </span>
              <span className="text-[#35D9FF]">
                Q80=<strong className="text-[#FFB800]">{currentSet.protocolFragments.part2}</strong>
              </span>
              <span className="text-[#35D9FF]">
                Q98=<strong className="text-[#FFB800]">{currentSet.protocolFragments.part3}</strong>
              </span>
              <span className="text-[#35D9FF]">
                Final Q100=<strong className="text-[#00FF9D]">{currentSet.protocolFragments.combined}</strong>
              </span>
            </div>
            <div className="font-mono text-xs text-[#B8C4D4] tabular-nums">
              Showing <strong className="text-white">{filteredQuestions.length}</strong> of{' '}
              <strong className="text-white">{currentSet.count}</strong> in Set {currentSet.setNumber} (Total Bank:{' '}
              <strong className="text-[#00FF9D]">{payload?.totalQuestionsAcrossAllSets ?? 500}</strong>)
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#35D9FF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Q01–Q100 by ID, title, prompt, or answer..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] text-xs text-white placeholder:text-[#B8C4D4] focus:outline-none focus:border-[#00F0FF]"
            />
          </div>

          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
            aria-label="Filter by chapter"
            className="px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] text-xs font-mono text-white focus:outline-none focus:border-[#00F0FF]"
          >
            <option value="ALL">All 5 Chapters</option>
            {[1, 2, 3, 4, 5].map((ch) => (
              <option key={ch} value={ch}>
                {CHAPTER_LABELS[ch]}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by puzzle engine"
            className="px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] text-xs font-mono text-white focus:outline-none focus:border-[#00F0FF]"
          >
            <option value="ALL">All 12 Puzzle Types</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleToggleExpandAll}
            className="px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#00F0FF] text-xs font-mono text-[#F5F8FC] transition-colors whitespace-nowrap"
          >
            {expandAll ? 'Collapse Details' : 'Expand Evidence'}
          </button>
        </div>
      </div>

      {/* Questions + Verified Answers List */}
      {loading && !payload ? (
        <div className="bg-[#020408] border border-[#212B3B] rounded-xl p-10 text-center font-mono text-xs text-[#B8C4D4]">
          Loading all 500 official questions and verified answer keys...
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="bg-[#020408] border border-[#212B3B] rounded-xl p-10 text-center text-xs text-[#B8C4D4]">
          No questions match the current search or filters.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredQuestions.map((q) => {
            const key = `${activeSet}:${q.id}`;
            const isExpanded = Boolean(expandedIds[key]);
            return (
              <div
                key={key}
                className="bg-[#020408] border border-[#212B3B] hover:border-[#212B3B] rounded-xl overflow-hidden transition-colors"
              >
                <div className="p-4 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-[#00F0FF]/12 border border-[#00F0FF]/40 text-[#35D9FF] font-bold">
                          SET {activeSet} · {q.id}
                        </span>
                        <span className="text-[#B8C4D4]">CH 0{q.chapterNumber}</span>
                        <span className="text-white/20">·</span>
                        <span className="text-[#35D9FF]">{q.category}</span>
                        <span className="text-white/20">·</span>
                        <span className="text-[#FFB800]">{q.difficulty}</span>
                        <span className="text-white/20">·</span>
                        <span className="text-[#B8C4D4] truncate">{q.obstacleTitle}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-white leading-snug">
                        {q.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#35D9FF] leading-relaxed">
                        {q.instructions}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyAnswer(key, `${q.id} (Set ${activeSet}): ${q.answerDisplay}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#00FF9D] text-[11px] font-mono text-[#35D9FF] hover:text-[#00FF9D] inline-flex items-center gap-1 transition-colors"
                        title="Copy answer"
                      >
                        {copiedKey === key ? <Check className="w-3 h-3 text-[#00FF9D]" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === key ? 'Copied' : 'Copy'}</span>
                      </button>
                      {(q.evidenceAssets.length > 0 || Object.keys(q.interactiveConfig || {}).length > 0) && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(key)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#00F0FF] text-[11px] font-mono text-[#35D9FF] hover:text-[#35D9FF] inline-flex items-center gap-1 transition-colors"
                        >
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          <span>{isExpanded ? 'Hide' : 'Evidence'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Verified Official Answer Bar */}
                  <div className="rounded-lg bg-[#020408] border border-[#00FF9D]/35 px-3.5 py-2.5 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#00FF9D] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#00FF9D]">
                        Verified Answer ({q.validationType})
                      </div>
                      <div className="font-mono text-xs sm:text-sm font-semibold text-[#F5F8FC] break-words mt-0.5">
                        {q.answerDisplay}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Expandable Evidence Assets */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 space-y-2.5 border-t border-white/[0.06] bg-[#020408]">
                    {q.evidenceAssets.map((asset) => (
                      <div key={asset.id} className="rounded-lg bg-[#020408] border border-white/[0.08] overflow-hidden">
                        <div className="px-3 py-1.5 border-b border-white/[0.06] font-mono text-[10px] uppercase tracking-[0.15em] text-[#35D9FF] font-bold">
                          {asset.title}
                        </div>
                        <pre className="p-3 text-xs font-mono text-[#F5F8FC] whitespace-pre-wrap leading-relaxed">
                          {asset.content}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
