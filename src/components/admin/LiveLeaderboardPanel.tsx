import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  FlaskConical,
  Maximize2,
  Medal,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Timer,
  Trophy,
  Users,
} from 'lucide-react';
import {
  MOCK_TOTAL_CHALLENGES,
  TOTAL_CHALLENGES,
  type LeaderboardEntry,
  type LeaderboardSnapshot,
  type SystemModeSnapshot,
} from '../../shared/types.ts';
import { formatDurationMs } from '../student/TitleAndAuthScreens.tsx';
import { ChronosphereLogo } from '../shared/ChronosphereLogo.tsx';

interface LiveLeaderboardPanelProps {
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  systemMode: SystemModeSnapshot;
  liveSignal: number;
}

type EditionChoice = 'AUTO' | 'REAL' | 'MOCK';
type SortKey = 'RANK' | 'NAME' | 'BATCH' | 'SECTOR' | 'SCORE' | 'ACCURACY' | 'WRONG' | 'TIME';
type SortDir = 'ASC' | 'DESC';

const SECTOR_LABELS: Record<string, string> = {
  SECTOR_1_ENGINEERING: 'Engineering Wing',
  SECTOR_2_COMMS: 'Comms Lab',
  SECTOR_3_ARCHIVES: 'Research Archives',
  SECTOR_4_TEMPORAL: 'Temporal Sector',
  SECTOR_5_CHRONOSPHERE: 'Chronosphere Core',
  MOCK_TRAINING_SECTOR: 'Mock Training Bay',
};

function formatSectorLabel(sector: string, chapter: number, timerStatus: LeaderboardEntry['timerStatus']): string {
  if (timerStatus === 'FINAL') return 'Mission Complete';
  const base = SECTOR_LABELS[sector] || sector.replace(/^SECTOR_\d+_/, '').replace(/_/g, ' ');
  if (sector === 'MOCK_TRAINING_SECTOR') return base;
  return `Ch.${chapter} · ${base}`;
}

export function LiveLeaderboardPanel({
  adminFetch,
  systemMode,
  liveSignal,
}: LiveLeaderboardPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [editionChoice, setEditionChoice] = useState<EditionChoice>('AUTO');
  const [batchFilter, setBatchFilter] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('');
  const [includeIdle, setIncludeIdle] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [showPodium, setShowPodium] = useState<boolean>(false);
  const [sortKey, setSortKey] = useState<SortKey>('RANK');
  const [sortDir, setSortDir] = useState<SortDir>('ASC');

  const [stageMode, setStageMode] = useState<boolean>(false);
  const [cleanStageView, setCleanStageView] = useState<boolean>(false);
  const [autoCycleSec, setAutoCycleSec] = useState<0 | 10 | 15 | 25>(0);
  const [autoCyclePaused, setAutoCyclePaused] = useState<boolean>(false);
  const [pageSize, setPageSize] = useState<number>(0); // 0 = Show Everyone (All rows visible)
  const [pageIndex, setPageIndex] = useState<number>(0);

  const [snapshot, setSnapshot] = useState<LeaderboardSnapshot | null>(null);
  const [syncedAtMs, setSyncedAtMs] = useState<number>(() => Date.now());
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live 1-second stopwatch & stage clock tick
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Keep stageMode synchronized with native Fullscreen API + Escape shortcut
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        // Only exit stage mode if native fullscreen was exited via browser Esc
        setStageMode((prev) => (prev ? false : prev));
        setCleanStageView(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stageMode) {
        setStageMode(false);
        setCleanStageView(false);
      } else if ((e.key === 'h' || e.key === 'H') && stageMode && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) {
        setCleanStageView((prev) => !prev);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [stageMode]);

  const enterStageMode = async () => {
    setStageMode(true);
    try {
      const el = containerRef.current;
      if (el && typeof el.requestFullscreen === 'function' && !document.fullscreenElement) {
        await el.requestFullscreen();
      }
    } catch {
      // Sandboxed iframes may block requestFullscreen; fixed full-viewport CSS still fills 100% of screen.
    }
  };

  const exitStageMode = async () => {
    setStageMode(false);
    setCleanStageView(false);
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  };

  const fetchLeaderboard = useCallback(
    async (isBackground: boolean) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (!isBackground) {
        setRefreshing(true);
      }
      try {
        const params = new URLSearchParams();
        params.set('edition', editionChoice);
        if (batchFilter) params.set('batchId', batchFilter);
        if (classFilter) params.set('className', classFilter);
        params.set('includeIdle', includeIdle ? '1' : '0');

        const res = await adminFetch(`/api/admin/leaderboard?${params.toString()}`, {
          signal: controller.signal,
          headers: isBackground ? { 'X-Admin-Background-Poll': '1' } : undefined,
        });
        if (controller.signal.aborted) return;
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || 'Failed to load live leaderboard.');
          return;
        }
        setSnapshot(data as LeaderboardSnapshot);
        setSyncedAtMs(Date.now());
        setErrorMsg(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg('Temporary network error syncing live standings.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [adminFetch, batchFilter, classFilter, editionChoice, includeIdle]
  );

  // Initial + filter change + 3s automatic background refresh (plus instant SSE via liveSignal)
  useEffect(() => {
    void fetchLeaderboard(false);
    const interval = window.setInterval(() => {
      void fetchLeaderboard(true);
    }, 3000);
    return () => {
      window.clearInterval(interval);
      abortRef.current?.abort();
    };
  }, [fetchLeaderboard]);

  // Instant SSE-triggered refresh whenever students make progress/complete/connect
  useEffect(() => {
    if (liveSignal > 0) {
      void fetchLeaderboard(true);
    }
  }, [liveSignal, fetchLeaderboard]);

  // Reset batch/class filter when switching edition explicitly so incompatible batch IDs don't hide rows
  const handleEditionChange = (next: EditionChoice) => {
    setEditionChoice(next);
    setBatchFilter('');
    setPageIndex(0);
  };

  const handleSortClick = (key: SortKey) => {
    setPageIndex(0);
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
      return;
    }
    setSortKey(key);
    // Natural initial direction per column
    setSortDir(key === 'SCORE' || key === 'ACCURACY' ? 'DESC' : 'ASC');
  };

  const getLiveElapsedMs = useCallback(
    (entry: LeaderboardEntry) => {
      if (!entry.isTimerRunning) return Math.max(0, entry.elapsedMs);
      return Math.max(0, entry.elapsedMs + Math.max(0, nowTickMs - syncedAtMs));
    },
    [nowTickMs, syncedAtMs]
  );

  const filteredEntries = useMemo(() => {
    const all = snapshot?.entries ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        e.operatorId.toLowerCase().includes(q) ||
        `${e.className}-${e.section}`.toLowerCase().includes(q) ||
        e.batchCode.toLowerCase().includes(q)
    );
  }, [snapshot?.entries, search]);

  const sortedEntries = useMemo(() => {
    if (sortKey === 'RANK' && sortDir === 'ASC') {
      return filteredEntries;
    }
    const mult = sortDir === 'ASC' ? 1 : -1;
    const copy = [...filteredEntries];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'RANK':
          cmp = a.rank - b.rank;
          break;
        case 'NAME':
          cmp = a.fullName.localeCompare(b.fullName, undefined, { sensitivity: 'base' });
          break;
        case 'BATCH':
          cmp = a.batchCode.localeCompare(b.batchCode, undefined, { numeric: true });
          break;
        case 'SECTOR':
          cmp =
            a.currentChapter - b.currentChapter ||
            a.currentSector.localeCompare(b.currentSector);
          break;
        case 'SCORE':
          cmp =
            a.correctChallenges - b.correctChallenges ||
            a.completedChallenges - b.completedChallenges;
          break;
        case 'ACCURACY':
          cmp =
            a.accuracyPct - b.accuracyPct ||
            a.correctChallenges - b.correctChallenges;
          break;
        case 'WRONG':
          cmp = a.incorrectSubmissions - b.incorrectSubmissions;
          break;
        case 'TIME': {
          // Put active/completed participants ahead of zero-time idle when sorting ASC
          const aActive = a.hasActivity ? 0 : 1;
          const bActive = b.hasActivity ? 0 : 1;
          if (sortDir === 'ASC' && aActive !== bActive) {
            return aActive - bActive;
          }
          cmp = a.elapsedMs - b.elapsedMs;
          break;
        }
      }
      if (cmp !== 0) return cmp * mult;
      return a.rank - b.rank;
    });
    return copy;
  }, [filteredEntries, sortDir, sortKey]);

  const topThree = useMemo(() => {
    if (!showPodium || search.trim().length > 0) return [];
    return filteredEntries.slice(0, 3);
  }, [filteredEntries, search, showPodium]);

  // Rows displayed in the standings table (exclude top 3 only when Podium cards are enabled)
  const tableEntriesSource = useMemo(() => {
    if (showPodium && search.trim().length === 0) {
      return sortedEntries.filter((e) => e.rank > 3);
    }
    return sortedEntries;
  }, [search, showPodium, sortedEntries]);

  const totalPages = useMemo(() => {
    if (pageSize === 0 || tableEntriesSource.length === 0) return 1;
    return Math.max(1, Math.ceil(tableEntriesSource.length / pageSize));
  }, [tableEntriesSource.length, pageSize]);

  useEffect(() => {
    if (pageIndex >= totalPages) {
      setPageIndex(0);
    }
  }, [pageIndex, totalPages]);

  const pageRows = useMemo(() => {
    if (pageSize === 0) return tableEntriesSource;
    const start = pageIndex * pageSize;
    return tableEntriesSource.slice(start, start + pageSize);
  }, [pageIndex, pageSize, tableEntriesSource]);

  // Auto-Cycle stage pagination for big screens
  useEffect(() => {
    if (autoCycleSec === 0 || autoCyclePaused || totalPages <= 1 || search.trim().length > 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setPageIndex((prev) => (prev + 1) % totalPages);
    }, autoCycleSec * 1000);
    return () => window.clearInterval(timer);
  }, [autoCycleSec, autoCyclePaused, search, totalPages]);

  const activeEdition = snapshot?.edition ?? systemMode.mode;
  const totalChallenges =
    snapshot?.totalChallenges ?? (activeEdition === 'MOCK' ? MOCK_TOTAL_CHALLENGES : TOTAL_CHALLENGES);
  const selectedBatchObj = snapshot?.batches.find((b) => String(b.id) === batchFilter) ?? null;

  const podiumCardsOrder = useMemo(() => {
    // Visual order on wide screens: #2 (left), #1 (center), #3 (right)
    if (topThree.length === 3) {
      return [
        { entry: topThree[1], slot: 2 as const, orderCls: 'lg:order-1' },
        { entry: topThree[0], slot: 1 as const, orderCls: 'lg:order-2' },
        { entry: topThree[2], slot: 3 as const, orderCls: 'lg:order-3' },
      ];
    }
    return topThree.map((entry, idx) => ({
      entry,
      slot: (idx + 1) as 1 | 2 | 3,
      orderCls: '',
    }));
  }, [topThree]);

  const stageTimeFormatted = useMemo(() => {
    return new Date(nowTickMs).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }, [nowTickMs]);

  return (
    <div
      ref={containerRef}
      className={
        stageMode
          ? 'fixed inset-0 z-[180] bg-[#020408] text-[#F5F8FC] overflow-y-auto flex flex-col'
          : 'space-y-5'
      }
    >
      {/* Subtle Ambient Stage Glow in Big-Panel Mode */}
      {stageMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(0,240,255,0.12),rgba(255,184,0,0.04)_45%,transparent_75%)]"
        />
      )}

      <div className={stageMode ? 'relative z-10 w-full max-w-[1760px] mx-auto px-5 sm:px-8 py-5 flex-1 flex flex-col gap-5' : 'space-y-5'}>
        {/* Stage / Section Header */}
        <div className="bg-[#060910] border border-[#1C2536] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_14px_40px_rgba(0,0,0,0.5)]">
          <div className="flex items-center gap-4 min-w-0">
            {stageMode ? (
              <ChronosphereLogo className="w-40 sm:w-48 shrink-0" glowIntensity="compact" />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-[#FFB800]/12 border border-[#FFB800]/45 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5 text-[#FFB800]" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  className={`font-display font-bold tracking-wide text-[#FFFFFF] ${
                    stageMode ? 'text-xl sm:text-2xl' : 'text-lg'
                  }`}
                >
                  LIVE COMPETITION LEADERBOARD
                </h2>
                <span
                  className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap ${
                    activeEdition === 'MOCK'
                      ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#FCD34D]'
                      : 'bg-[#00F0FF]/12 border-[#00F0FF]/45 text-[#00F0FF]'
                  }`}
                >
                  {activeEdition === 'MOCK'
                    ? `MOCK ARENA · ${totalChallenges} STATIONS`
                    : `OFFICIAL ARENA · ${totalChallenges} STATIONS`}
                </span>
                {selectedBatchObj && (
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded border bg-[#A78BFA]/15 border-[#A78BFA]/45 text-[#DDD6FE] whitespace-nowrap">
                    {selectedBatchObj.batchCode} · {selectedBatchObj.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8D9DB5] mt-1">
                Ranked by correct stations, total resolved, fastest live stopwatch, and fewest wrong submissions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#03060B] border border-[#1C2536] font-mono text-xs tabular-nums">
              <span className="w-2 h-2 rounded-full bg-[#00FF9D] animate-pulse shrink-0" />
              <span className="text-[#00FF9D] font-bold">LIVE SSE</span>
              <span className="text-[#3A465C]">·</span>
              <span className="text-[#D4DEE9]">{stageTimeFormatted}</span>
            </div>

            {stageMode && (
              <button
                type="button"
                onClick={() => setCleanStageView((v) => !v)}
                title="Toggle filter toolbar (Hotkey: H)"
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  cleanStageView
                    ? 'bg-[#00F0FF]/15 border-[#00F0FF]/50 text-[#00F0FF]'
                    : 'bg-[#090E18] border-[#253146] text-[#C8D4E3] hover:border-[#00F0FF]'
                }`}
              >
                {cleanStageView ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{cleanStageView ? 'Show Controls' : 'Clean Stage'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void fetchLeaderboard(false)}
              className="px-3 py-1.5 rounded-lg bg-[#090E18] border border-[#253146] hover:border-[#00F0FF] text-xs font-medium text-[#FFFFFF] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>

            {stageMode ? (
              <button
                type="button"
                onClick={() => void exitStageMode()}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF2A5F]/18 border border-[#FF2A5F]/55 hover:bg-[#FF2A5F]/30 text-xs font-bold text-[#FFD5E0] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Big Panel</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void enterStageMode()}
                className="px-4 py-1.5 rounded-lg bg-[#00F0FF] hover:bg-[#5CF6FF] text-[#020509] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-[0_0_20px_rgba(0,240,255,0.28)]"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Big Panel Showcase</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter & Projection Control Toolbar (hidden in Clean Stage mode for pure projector view) */}
        {(!stageMode || !cleanStageView) && (
          <div className="bg-[#060910] border border-[#1C2536] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Edition Switcher */}
              <div className="inline-flex rounded-lg bg-[#020408] border border-[#1F293A] p-0.5">
                {(['AUTO', 'REAL', 'MOCK'] as const).map((ed) => {
                  const active = editionChoice === ed;
                  const label =
                    ed === 'AUTO'
                      ? `Live (${systemMode.mode === 'MOCK' ? 'Mock' : 'Official'})`
                      : ed === 'REAL'
                        ? 'Official (100Q)'
                        : `Mock (${MOCK_TOTAL_CHALLENGES}Q)`;
                  return (
                    <button
                      key={ed}
                      type="button"
                      onClick={() => handleEditionChange(ed)}
                      className={`px-2.5 py-1.5 rounded-md font-mono text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1.5 ${
                        active
                          ? ed === 'MOCK' || (ed === 'AUTO' && systemMode.mode === 'MOCK')
                            ? 'bg-[#F59E0B] text-[#050810]'
                            : 'bg-[#00F0FF] text-[#020509]'
                          : 'text-[#9FB0C8] hover:text-white'
                      }`}
                    >
                      {ed === 'MOCK' && <FlaskConical className="w-3 h-3" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Batch Filter */}
              <select
                value={batchFilter}
                onChange={(e) => {
                  setBatchFilter(e.target.value);
                  setPageIndex(0);
                }}
                aria-label="Filter leaderboard by batch"
                className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#232D40] text-xs text-[#E5F1FF] focus:outline-none focus:border-[#00F0FF]"
              >
                <option value="">All Batches</option>
                {(snapshot?.batches ?? []).map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.batchCode} · {b.name} ({b.onlineCount} online)
                  </option>
                ))}
              </select>

              {/* Class Filter */}
              <select
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setPageIndex(0);
                }}
                aria-label="Filter leaderboard by class"
                className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#232D40] text-xs text-[#E5F1FF] focus:outline-none focus:border-[#00F0FF]"
              >
                <option value="">All Classes</option>
                {(snapshot?.classes ?? []).map((cls) => (
                  <option key={cls} value={cls}>
                    Class {cls}
                  </option>
                ))}
              </select>

              {/* Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6F829C] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPageIndex(0);
                  }}
                  placeholder="Find student or ID..."
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-[#020408] border border-[#232D40] text-xs text-[#FFFFFF] w-44 sm:w-52 focus:outline-none focus:border-[#00F0FF]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Layout toggle */}
              <button
                type="button"
                onClick={() => {
                  setShowPodium((v) => !v);
                  setPageIndex(0);
                }}
                className={`px-2.5 py-1.5 rounded-lg border font-mono text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  showPodium
                    ? 'bg-[#FFB800]/14 border-[#FFB800]/45 text-[#FFD866]'
                    : 'bg-[#00F0FF]/14 border-[#00F0FF]/45 text-[#00F0FF]'
                }`}
              >
                {showPodium ? 'Podium + List' : 'List View (Sorted)'}
              </button>

              {/* Include Idle Toggle */}
              <button
                type="button"
                onClick={() => {
                  setIncludeIdle((v) => !v);
                  setPageIndex(0);
                }}
                className={`px-2.5 py-1.5 rounded-lg border font-mono text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  includeIdle
                    ? 'bg-[#00FF9D]/14 border-[#00FF9D]/45 text-[#00FF9D]'
                    : 'bg-[#020408] border-[#232D40] text-[#9FB0C8] hover:text-white'
                }`}
              >
                {includeIdle ? 'Everyone Visible' : 'Active Only'}
              </button>

              {/* Auto-Cycle Stage Selector */}
              <div className="flex items-center gap-1 bg-[#020408] border border-[#232D40] rounded-lg px-2 py-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C8DA6] px-1">
                  Auto-Cycle
                </span>
                {([0, 10, 15, 25] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      setAutoCycleSec(sec);
                      setAutoCyclePaused(false);
                    }}
                    className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold cursor-pointer ${
                      autoCycleSec === sec
                        ? 'bg-[#00FF9D] text-[#020509]'
                        : 'text-[#9FB0C8] hover:text-white'
                    }`}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                ))}
                {autoCycleSec > 0 && (
                  <button
                    type="button"
                    onClick={() => setAutoCyclePaused((p) => !p)}
                    aria-label={autoCyclePaused ? 'Resume page cycle' : 'Pause page cycle'}
                    className="ml-0.5 p-1 rounded text-[#00FF9D] hover:bg-white/[0.08] cursor-pointer"
                  >
                    {autoCyclePaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {errorMsg && (
          <div className="rounded-xl bg-[#18050B] border border-[#FF2A5F]/60 px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#FFD5E0]">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => void fetchLeaderboard(false)}
              className="px-3 py-1 rounded bg-[#FF2A5F] text-white font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* 4-Card Live KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-[#060910] border border-[#1C2536] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#7C8DA6]">
                Online Operators
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-[#00F0FF] tabular-nums mt-1">
                {snapshot?.summary.activeNow ?? 0}
                <span className="text-xs font-normal text-[#6F829C] ml-1.5">
                  / {snapshot?.summary.totalRoster ?? 0} roster
                </span>
              </div>
            </div>
            <Users className="w-6 h-6 text-[#00F0FF]/55 shrink-0" />
          </div>

          <div className="bg-[#060910] border border-[#1C2536] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#7C8DA6]">
                Completed Runs
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-[#00FF9D] tabular-nums mt-1">
                {snapshot?.summary.completedCount ?? 0}
                <span className="text-xs font-normal text-[#6F829C] ml-1.5">
                  finished
                </span>
              </div>
            </div>
            <Activity className="w-6 h-6 text-[#00FF9D]/55 shrink-0" />
          </div>

          <div className="bg-[#060910] border border-[#1C2536] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#7C8DA6]">
                Leading Score
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-[#FFB800] tabular-nums mt-1">
                {snapshot?.summary.topScore ?? 0}
                <span className="text-sm font-normal text-[#7C8DA6] ml-1">
                  / {totalChallenges}
                </span>
              </div>
            </div>
            <Trophy className="w-6 h-6 text-[#FFB800]/65 shrink-0" />
          </div>

          <div className="bg-[#060910] border border-[#1C2536] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#7C8DA6]">
                Fastest Finish
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-[#FFFFFF] tabular-nums mt-1">
                {snapshot?.summary.fastestFinishMs !== null &&
                snapshot?.summary.fastestFinishMs !== undefined
                  ? formatDurationMs(snapshot.summary.fastestFinishMs)
                  : '—'}
              </div>
            </div>
            <Timer className="w-6 h-6 text-[#A78BFA]/65 shrink-0" />
          </div>
        </div>

        {/* Loading State */}
        {loading && !snapshot ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="h-48 rounded-xl bg-[#060910] border border-[#1C2536] animate-pulse"
              />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="bg-[#060910] border border-[#1C2536] rounded-xl px-6 py-16 text-center space-y-2">
            <Trophy className="w-10 h-10 text-[#3B4861] mx-auto" />
            <div className="font-display text-lg font-semibold text-[#D4DEE9]">
              No participants match the current filters
            </div>
            <p className="text-xs text-[#7C8DA6] max-w-md mx-auto">
              Standings update automatically via live telemetry every time students sign in, solve stations, or complete runs. Clear batch, class, or search filters to view the full roster.
            </p>
          </div>
        ) : (
          <>
            {/* Championship Top-3 Podium on Page 1, or Compact Leader Strip on Pages 2+ */}
            {topThree.length > 0 && pageIndex === 0 && (
              <section aria-label="Championship Top Three Podium" className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
                {podiumCardsOrder.map(({ entry, slot, orderCls }) => {
                  const isFirst = slot === 1;
                  const isSecond = slot === 2;
                  const accent = isFirst
                    ? {
                        border: 'border-[#FFB800]/65 shadow-[0_18px_48px_rgba(255,184,0,0.16)]',
                        topBar: 'from-[#FFB800] via-[#FFE082] to-[#FFB800]',
                        rankText: 'text-[#FFB800]',
                        rankBg: 'bg-[#FFB800]/14 border-[#FFB800]/50',
                        scoreText: 'text-[#FFE082]',
                        barFill: 'bg-[#FFB800]',
                        Icon: Crown,
                        label: 'RANK 01 · LEADER',
                      }
                    : isSecond
                      ? {
                          border: 'border-[#94A3B8]/50 shadow-[0_14px_38px_rgba(148,163,184,0.1)]',
                          topBar: 'from-[#E2E8F0] via-[#94A3B8] to-[#CBD5E1]',
                          rankText: 'text-[#E2E8F0]',
                          rankBg: 'bg-[#E2E8F0]/12 border-[#94A3B8]/45',
                          scoreText: 'text-[#F1F5F9]',
                          barFill: 'bg-[#00F0FF]',
                          Icon: Medal,
                          label: 'RANK 02',
                        }
                      : {
                          border: 'border-[#F59E0B]/45 shadow-[0_14px_38px_rgba(245,158,11,0.09)]',
                          topBar: 'from-[#F59E0B] via-[#D97706] to-[#FBBF24]',
                          rankText: 'text-[#FBBF24]',
                          rankBg: 'bg-[#F59E0B]/12 border-[#F59E0B]/45',
                          scoreText: 'text-[#FDE68A]',
                          barFill: 'bg-[#00FF9D]',
                          Icon: Award,
                          label: 'RANK 03',
                        };
                  const Icon = accent.Icon;
                  const pct = Math.min(100, Math.round((entry.correctChallenges / Math.max(1, entry.totalChallenges)) * 100));
                  const liveMs = getLiveElapsedMs(entry);

                  return (
                    <div
                      key={entry.studentId}
                      className={`relative bg-[#070B14] border rounded-xl overflow-hidden transition-all ${accent.border} ${orderCls} ${
                        isFirst ? 'lg:-mt-3' : ''
                      }`}
                    >
                      <div className={`h-1 w-full bg-gradient-to-r ${accent.topBar}`} />
                      <div className={isFirst ? 'p-5 sm:p-6 space-y-4' : 'p-5 space-y-3.5'}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${accent.rankBg}`}>
                              <Icon className={`w-5 h-5 ${accent.rankText}`} />
                            </div>
                            <div className="min-w-0">
                              <div className={`font-mono text-[11px] font-bold tracking-[0.16em] ${accent.rankText}`}>
                                {accent.label}
                              </div>
                              <div className="font-mono text-xs text-[#8D9DB5] truncate">
                                {entry.operatorId} · {entry.batchCode}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {entry.inQualifierZone && (
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#00FF9D]/14 border border-[#00FF9D]/45 text-[#00FF9D]">
                                Q#{entry.batchRank}
                              </span>
                            )}
                            {entry.timerStatus === 'FINAL' ? (
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#00FF9D]/18 border border-[#00FF9D]/55 text-[#00FF9D]">
                                FINISHED
                              </span>
                            ) : entry.online ? (
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#00F0FF]/14 border border-[#00F0FF]/45 text-[#00F0FF]">
                                LIVE
                              </span>
                            ) : (
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-white/[0.06] border border-white/[0.12] text-[#9FB0C8]">
                                {entry.timerStatus}
                              </span>
                            )}
                          </div>
                        </div>

                        <div>
                          <h3
                            className={`font-display font-bold text-[#FFFFFF] truncate ${
                              stageMode && isFirst ? 'text-2xl sm:text-3xl' : isFirst ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl'
                            }`}
                          >
                            {entry.fullName}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8D9DB5] mt-1">
                            <span>
                              Class <strong className="text-[#E5F1FF]">{entry.className}-{entry.section}</strong>
                            </span>
                            <span className="text-[#3A465C]">·</span>
                            <span>
                              {formatSectorLabel(entry.currentSector, entry.currentChapter, entry.timerStatus)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2 pt-1 border-t border-[#151D2B]">
                          <div className="flex items-baseline justify-between gap-2">
                            <div>
                              <span className={`font-mono font-bold tabular-nums ${isFirst ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl'} ${accent.scoreText}`}>
                                {entry.correctChallenges}
                              </span>
                              <span className="font-mono text-sm text-[#6F829C] ml-1.5">
                                / {entry.totalChallenges}
                              </span>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-lg sm:text-xl font-bold text-[#FFFFFF] tabular-nums">
                                {formatDurationMs(liveMs)}
                              </div>
                              <div className="font-mono text-[11px] text-[#8D9DB5] tabular-nums">
                                {entry.accuracyPct}% acc · {entry.incorrectSubmissions} wrong
                              </div>
                            </div>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#111827] overflow-hidden">
                            <div
                              className={`h-full transition-all duration-500 ${accent.barFill}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Compact Leaders Pin Strip when viewing Page 2+ so audience still sees Top 3 */}
            {topThree.length > 0 && pageIndex > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {topThree.map((leader, idx) => (
                  <div
                    key={leader.studentId}
                    className="bg-[#060910] border border-[#1E2A3D] rounded-lg px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`font-mono text-xs font-bold px-2 py-0.5 rounded border shrink-0 ${
                          idx === 0
                            ? 'bg-[#FFB800]/16 border-[#FFB800]/50 text-[#FFB800]'
                            : idx === 1
                              ? 'bg-[#E2E8F0]/14 border-[#94A3B8]/45 text-[#E2E8F0]'
                              : 'bg-[#F59E0B]/14 border-[#F59E0B]/45 text-[#FBBF24]'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-white truncate">
                          {leader.fullName}
                        </div>
                        <div className="font-mono text-[11px] text-[#7C8DA6]">
                          {leader.className}-{leader.section} · {leader.batchCode}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className="text-sm font-bold text-[#00FF9D]">
                        {leader.correctChallenges}/{leader.totalChallenges}
                      </div>
                      <div className="text-[11px] text-[#C8D4E3]">
                        {formatDurationMs(getLiveElapsedMs(leader))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Ranked Standings Table */}
            {tableEntriesSource.length > 0 && (
              <section className="bg-[#060910] border border-[#1C2536] rounded-xl overflow-hidden shadow-[0_14px_40px_rgba(0,0,0,0.45)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[#030509] border-b border-[#1C2536] font-mono text-[11px] uppercase tracking-wider text-[#7C8DA6]">
                      <tr>
                        {(
                          [
                            { key: 'RANK' as SortKey, label: 'Rank', align: 'left', cls: 'w-24' },
                            { key: 'NAME' as SortKey, label: 'Operator', align: 'left', cls: '' },
                            { key: 'BATCH' as SortKey, label: 'Batch', align: 'left', cls: '' },
                            { key: 'SECTOR' as SortKey, label: 'Sector & State', align: 'left', cls: '' },
                            { key: 'SCORE' as SortKey, label: 'Score & Progress', align: 'right', cls: '' },
                            { key: 'ACCURACY' as SortKey, label: 'Accuracy', align: 'right', cls: '' },
                            { key: 'WRONG' as SortKey, label: 'Wrong', align: 'right', cls: '' },
                            { key: 'TIME' as SortKey, label: 'Time Elapsed', align: 'right', cls: '' },
                          ] as const
                        ).map((col) => {
                          const isActive = sortKey === col.key;
                          const SortIcon = !isActive
                            ? ArrowUpDown
                            : sortDir === 'ASC'
                              ? ArrowUp
                              : ArrowDown;
                          return (
                            <th
                              key={col.key}
                              className={`px-4 py-3 font-semibold ${col.cls} ${
                                col.align === 'right' ? 'text-right' : 'text-left'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSortClick(col.key)}
                                className={`inline-flex items-center gap-1.5 cursor-pointer hover:text-[#FFFFFF] transition-colors ${
                                  isActive ? 'text-[#00F0FF]' : ''
                                }`}
                              >
                                <span>{col.label}</span>
                                <SortIcon className="w-3 h-3 shrink-0" />
                              </button>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#131B28]">
                      {pageRows.map((row) => {
                        const pct = Math.min(
                          100,
                          Math.round((row.correctChallenges / Math.max(1, row.totalChallenges)) * 100)
                        );
                        const liveMs = getLiveElapsedMs(row);
                        const isTopTenGlobal = row.rank <= 10;

                        return (
                          <tr
                            key={row.studentId}
                            className={`transition-colors ${
                              row.rank === 1
                                ? 'bg-[#FFB800]/[0.05] hover:bg-[#FFB800]/[0.09]'
                                : row.rank <= 3
                                  ? 'bg-[#00F0FF]/[0.03] hover:bg-[#0D1422]'
                                  : 'hover:bg-[#0B111D]'
                            }`}
                          >
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`font-mono font-bold tabular-nums ${
                                    stageMode ? 'text-lg' : 'text-sm'
                                  } ${
                                    row.rank === 1
                                      ? 'text-[#FFB800]'
                                      : row.rank === 2
                                        ? 'text-[#E2E8F0]'
                                        : row.rank === 3
                                          ? 'text-[#FBBF24]'
                                          : isTopTenGlobal
                                            ? 'text-[#00F0FF]'
                                            : 'text-[#B8C4D4]'
                                  }`}
                                >
                                  #{String(row.rank).padStart(2, '0')}
                                </span>
                                {row.inQualifierZone && (
                                  <span
                                    title={`Batch Qualifier #${row.batchRank} (Top ${snapshot?.qualifiersPerBatch ?? 10} in ${row.batchCode})`}
                                    className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#00FF9D]/14 border border-[#00FF9D]/45 text-[#00FF9D]"
                                  >
                                    Q{row.batchRank}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  title={row.online ? 'Connected live' : 'Offline'}
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    row.proctorLocked
                                      ? 'bg-[#FF2A5F]'
                                      : row.online
                                        ? 'bg-[#00FF9D]'
                                        : 'bg-[#475569]'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <div
                                    className={`font-display font-bold text-[#F8FAFC] truncate ${
                                      stageMode ? 'text-base sm:text-lg' : 'text-sm'
                                    }`}
                                  >
                                    {row.fullName}
                                  </div>
                                  <div className="font-mono text-[11px] text-[#7C8DA6]">
                                    {row.operatorId} · Class {row.className}-{row.section}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="font-mono text-xs font-semibold text-[#C8D4E3]">
                                {row.batchCode}
                              </span>
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-[#B8C4D4]">
                                  {formatSectorLabel(row.currentSector, row.currentChapter, row.timerStatus)}
                                </span>
                                {row.proctorLocked ? (
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FF2A5F]/18 border border-[#FF2A5F]/50 text-[#FF85A1]">
                                    <ShieldAlert className="w-3 h-3" /> LOCKED
                                  </span>
                                ) : row.timerStatus === 'FINAL' ? (
                                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#00FF9D]/14 border border-[#00FF9D]/45 text-[#00FF9D]">
                                    FINISHED
                                  </span>
                                ) : row.timerStatus === 'LIVE' ? (
                                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#00F0FF]/12 border border-[#00F0FF]/40 text-[#00F0FF]">
                                    LIVE
                                  </span>
                                ) : row.timerStatus === 'PAUSED' ? (
                                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FFB800]/12 border border-[#FFB800]/40 text-[#FCD34D]">
                                    PAUSED
                                  </span>
                                ) : (
                                  <span className="font-mono text-[10px] text-[#6F829C]">IDLE</span>
                                )}
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex flex-col items-end gap-1">
                                <div className="font-mono tabular-nums">
                                  <span
                                    className={`font-bold ${
                                      stageMode ? 'text-base sm:text-lg' : 'text-sm'
                                    } ${row.correctChallenges > 0 ? 'text-[#00FF9D]' : 'text-[#9FB0C8]'}`}
                                  >
                                    {row.correctChallenges}
                                  </span>
                                  <span className="text-xs text-[#6F829C]"> / {row.totalChallenges}</span>
                                </div>
                                <div className="w-28 h-1.5 rounded-full bg-[#111827] overflow-hidden">
                                  <div
                                    className={`h-full transition-all duration-500 ${
                                      row.timerStatus === 'FINAL' ? 'bg-[#00FF9D]' : 'bg-[#00F0FF]'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right font-mono text-xs text-[#D4DEE9] tabular-nums whitespace-nowrap">
                              {row.completedChallenges > 0 ? `${row.accuracyPct}%` : '—'}
                            </td>

                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                              <span className={row.incorrectSubmissions > 0 ? 'text-[#FCD34D]' : 'text-[#6F829C]'}>
                                {row.incorrectSubmissions}
                              </span>
                              {row.minigameBonusPoints > 0 && (
                                <span className="ml-1.5 text-[10px] text-[#C4B5FD]">
                                  +{row.minigameBonusPoints}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  stageMode ? 'text-base sm:text-lg' : 'text-sm'
                                } ${
                                  row.timerStatus === 'FINAL'
                                    ? 'text-[#00FF9D]'
                                    : row.isTimerRunning
                                      ? 'text-[#FFFFFF]'
                                      : 'text-[#8D9DB5]'
                                }`}
                              >
                                {row.hasActivity ? formatDurationMs(liveMs) : '—'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination & Stage Footer */}
                <div className="px-4 py-3 border-t border-[#151D2B] bg-[#030509] flex flex-wrap items-center justify-between gap-3 text-xs text-[#8D9DB5]">
                  <div className="font-mono tabular-nums">
                    {pageSize === 0 ? (
                      <>
                        Showing all <strong className="text-[#E5F1FF]">{tableEntriesSource.length}</strong>{' '}
                        {filteredEntries.length !== tableEntriesSource.length ? `of ${filteredEntries.length} ` : ''}
                        participants
                      </>
                    ) : (
                      <>
                        Showing{' '}
                        <strong className="text-[#E5F1FF]">
                          {pageIndex * pageSize + 1}
                        </strong>
                        –
                        <strong className="text-[#E5F1FF]">
                          {Math.min(tableEntriesSource.length, (pageIndex + 1) * pageSize)}
                        </strong>{' '}
                        of <strong className="text-[#E5F1FF]">{tableEntriesSource.length}</strong> participants
                      </>
                    )}
                    {snapshot?.summary.avgScore !== null && snapshot?.summary.avgScore !== undefined && (
                      <span className="ml-3 text-[#6F829C]">
                        · Avg Score {snapshot.summary.avgScore} / {totalChallenges}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPageIndex(0);
                      }}
                      aria-label="Rows per page"
                      className="px-2 py-1 rounded bg-[#070B14] border border-[#232D40] font-mono text-[11px] text-[#C8D4E3]"
                    >
                      <option value={0}>All Visible</option>
                      <option value={15}>15 rows</option>
                      <option value={25}>25 rows</option>
                      <option value={50}>50 rows</option>
                      <option value={100}>100 rows</option>
                    </select>

                    {pageSize > 0 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={totalPages <= 1}
                          onClick={() => setPageIndex((p) => (p - 1 + totalPages) % totalPages)}
                          aria-label="Previous leaderboard page"
                          className="p-1.5 rounded bg-[#070B14] border border-[#232D40] hover:border-[#00F0FF] text-[#E5F1FF] disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 font-mono text-[11px] text-[#E5F1FF] tabular-nums">
                          Page {pageIndex + 1} / {totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={totalPages <= 1}
                          onClick={() => setPageIndex((p) => (p + 1) % totalPages)}
                          aria-label="Next leaderboard page"
                          className="p-1.5 rounded bg-[#070B14] border border-[#232D40] hover:border-[#00F0FF] text-[#E5F1FF] disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
