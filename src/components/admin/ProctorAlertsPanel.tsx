import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  FlaskConical,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Square,
  Unlock,
} from 'lucide-react';
import { PROCTOR_MAX_WARNINGS } from '../../shared/types.ts';

export interface ProctorReportItem {
  key: string;
  mode: 'REAL' | 'MOCK';
  studentId: number;
  operatorId: string;
  fullName: string;
  className: string;
  section: string;
  batchCode: string | null;
  warningsCount: number;
  proctorLocked: boolean;
  proctorLockedAt: string | null;
  proctorLastViolation: string | null;
  updatedAt: string;
}

export interface ProctorHistoryItem {
  id: number;
  action: string;
  actorType: string;
  actorId: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface ProctorReportsPayload {
  locked: ProctorReportItem[];
  warnings: ProctorReportItem[];
  history: ProctorHistoryItem[];
  counts: {
    lockedTotal: number;
    warningsTotal: number;
    officialLocked: number;
    mockLocked: number;
    officialWarnings: number;
    mockWarnings: number;
  };
}

export interface BulkProctorClearPayload {
  mode: 'ALL' | 'REAL' | 'MOCK';
  scope: 'ALL' | 'LOCKED' | 'WARNINGS' | 'SELECTED';
  officialStudentIds?: number[];
  mockStudentIds?: number[];
  batchId?: number | null;
}

interface ProctorAlertsPanelProps {
  data: ProctorReportsPayload;
  onUnlockOfficial: (studentId: number) => Promise<void>;
  onUnlockMock: (studentId: number) => Promise<void>;
  onBulkClear: (payload: BulkProctorClearPayload) => Promise<boolean>;
  busyKey: string | null;
  bulkBusy: boolean;
}

export function ProctorAlertsPanel({
  data,
  onUnlockOfficial,
  onUnlockMock,
  onBulkClear,
  busyKey,
  bulkBusy,
}: ProctorAlertsPanelProps) {
  const [modeFilter, setModeFilter] = useState<'ALL' | 'REAL' | 'MOCK'>('ALL');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  const lockedRows = useMemo(
    () => data.locked.filter((r) => modeFilter === 'ALL' || r.mode === modeFilter),
    [data.locked, modeFilter]
  );
  const warningRows = useMemo(
    () => data.warnings.filter((r) => modeFilter === 'ALL' || r.mode === modeFilter),
    [data.warnings, modeFilter]
  );
  const historyRows = useMemo(
    () =>
      data.history.filter((h) => {
        if (modeFilter === 'ALL') return true;
        const isMock = h.action.startsWith('MOCK_') || h.targetType === 'MOCK_STUDENT';
        return modeFilter === 'MOCK' ? isMock : !isMock;
      }),
    [data.history, modeFilter]
  );

  const visibleRowMap = useMemo(() => {
    const map = new Map<string, ProctorReportItem>();
    for (const r of lockedRows) map.set(r.key, r);
    for (const r of warningRows) map.set(r.key, r);
    return map;
  }, [lockedRows, warningRows]);

  const activeSelectedKeys = useMemo(
    () => selectedKeys.filter((k) => visibleRowMap.has(k)),
    [selectedKeys, visibleRowMap]
  );
  const activeSelectedSet = useMemo(() => new Set(activeSelectedKeys), [activeSelectedKeys]);

  const allLockedSelected =
    lockedRows.length > 0 && lockedRows.every((r) => activeSelectedSet.has(r.key));
  const allWarningsSelected =
    warningRows.length > 0 && warningRows.every((r) => activeSelectedSet.has(r.key));
  const totalVisibleIssues = lockedRows.length + warningRows.length;

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleSelectGroup = (rows: ProctorReportItem[], currentlyAllSelected: boolean) => {
    const groupKeys = rows.map((r) => r.key);
    const groupSet = new Set(groupKeys);
    setSelectedKeys((prev) => {
      if (currentlyAllSelected) {
        return prev.filter((k) => !groupSet.has(k));
      }
      const next = new Set(prev);
      for (const k of groupKeys) next.add(k);
      return Array.from(next);
    });
  };

  const handleAction = (row: ProctorReportItem) => {
    if (row.mode === 'MOCK') {
      void onUnlockMock(row.studentId);
    } else {
      void onUnlockOfficial(row.studentId);
    }
  };

  const handleBulkSelected = async () => {
    if (bulkBusy || activeSelectedKeys.length === 0) return;
    const officialStudentIds: number[] = [];
    const mockStudentIds: number[] = [];
    for (const key of activeSelectedKeys) {
      const item = visibleRowMap.get(key);
      if (!item) continue;
      if (item.mode === 'MOCK') mockStudentIds.push(item.studentId);
      else officialStudentIds.push(item.studentId);
    }
    const ok = await onBulkClear({
      mode: modeFilter,
      scope: 'SELECTED',
      officialStudentIds,
      mockStudentIds,
    });
    if (ok) {
      setSelectedKeys([]);
    }
  };

  const handleBulkScope = async (scope: 'ALL' | 'LOCKED' | 'WARNINGS') => {
    if (bulkBusy) return;
    const ok = await onBulkClear({ mode: modeFilter, scope });
    if (ok) {
      setSelectedKeys([]);
    }
  };

  const scopeLabel =
    modeFilter === 'ALL' ? 'All' : modeFilter === 'REAL' ? 'Official' : 'Mock';

  return (
    <div className="space-y-6">
      {/* Header + Scope Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[#FF2A5F]" />
            <span>Proctoring Warnings &amp; Locked Workstations</span>
          </h2>
          <p className="text-xs text-[#B8C4D4] mt-0.5">
            Dedicated proctoring monitor with bulk strike clearance &amp; instant workstation unlock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {totalVisibleIssues > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkScope('ALL')}
              className="px-3.5 py-2 rounded-lg bg-[#00FF9D] hover:brightness-110 text-[#020408] font-mono text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer shadow-[0_0_22px_rgba(0,240,255,0.22)]"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {bulkBusy
                  ? 'Clearing...'
                  : `Unlock All & Clear ${scopeLabel} Strikes (${totalVisibleIssues})`}
              </span>
            </button>
          )}

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#020408] border border-[#212B3B]">
            {(['ALL', 'REAL', 'MOCK'] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => setModeFilter(scope)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors whitespace-nowrap ${
                  modeFilter === scope
                    ? 'bg-[#FF2A5F] text-white'
                    : 'text-[#B8C4D4] hover:text-white'
                }`}
              >
                {scope === 'ALL'
                  ? `All (${data.counts.lockedTotal + data.counts.warningsTotal})`
                  : scope === 'REAL'
                    ? `Official (${data.counts.officialLocked + data.counts.officialWarnings})`
                    : `Mock (${data.counts.mockLocked + data.counts.mockWarnings})`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bulk Selection Action Bar */}
      {activeSelectedKeys.length > 0 && (
        <div className="rounded-xl bg-[#020408] border border-[#00F0FF]/55 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-mono text-[#F5F8FC]">
            <CheckSquare className="w-4 h-4 text-[#35D9FF]" />
            <span>
              <strong className="text-white">{activeSelectedKeys.length}</strong> participant
              {activeSelectedKeys.length === 1 ? '' : 's'} selected for bulk strike clearance &amp; unlock
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkSelected()}
              className="px-3.5 py-1.5 rounded-lg bg-[#00FF9D] hover:brightness-110 text-[#020408] font-mono text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>
                {bulkBusy
                  ? 'Processing...'
                  : `Unlock & Clear Selected (${activeSelectedKeys.length})`}
              </span>
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setSelectedKeys([])}
              className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#212B3B] text-[#B8C4D4] hover:text-white font-mono text-xs whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#020408] border border-[#FF2A5F]/45 rounded-xl p-4">
          <div className="text-xs font-mono text-[#FF2A5F]">Locked Workstations</div>
          <div className="font-mono text-2xl font-bold text-[#FF2A5F] tabular-nums mt-1.5">
            {data.counts.lockedTotal}
          </div>
          <div className="text-[11px] font-mono text-[#B8C4D4] mt-1">
            Official: {data.counts.officialLocked} · Mock: {data.counts.mockLocked}
          </div>
        </div>
        <div className="bg-[#020408] border border-[#FFB800]/40 rounded-xl p-4">
          <div className="text-xs font-mono text-[#FFB800]">Active Warnings (1–{PROCTOR_MAX_WARNINGS})</div>
          <div className="font-mono text-2xl font-bold text-[#FFB800] tabular-nums mt-1.5">
            {data.counts.warningsTotal}
          </div>
          <div className="text-[11px] font-mono text-[#B8C4D4] mt-1">
            Official: {data.counts.officialWarnings} · Mock: {data.counts.mockWarnings}
          </div>
        </div>
        <div className="bg-[#020408] border border-[#212B3B] rounded-xl p-4">
          <div className="text-xs font-mono text-[#B8C4D4]">Lock Threshold</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums mt-1.5">
            {PROCTOR_MAX_WARNINGS + 1} Strikes
          </div>
          <div className="text-[11px] text-[#B8C4D4] mt-1">Auto-locks after {PROCTOR_MAX_WARNINGS} warnings</div>
        </div>
        <div className="bg-[#020408] border border-[#212B3B] rounded-xl p-4">
          <div className="text-xs font-mono text-[#B8C4D4]">Logged Proctoring Events</div>
          <div className="font-mono text-2xl font-bold text-[#35D9FF] tabular-nums mt-1.5">
            {data.history.length}
          </div>
          <div className="text-[11px] text-[#B8C4D4] mt-1">Recent warnings, lockouts &amp; unlocks</div>
        </div>
      </div>

      {/* Section 1: Currently Locked Workstations */}
      <section className="bg-[#020408] border border-[#FF2A5F]/45 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#020408] border-b border-[#FF2A5F]/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {lockedRows.length > 0 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => toggleSelectGroup(lockedRows, allLockedSelected)}
                title={allLockedSelected ? 'Deselect all locked workstations' : 'Select all locked workstations'}
                className="text-[#FF2A5F] hover:text-white disabled:opacity-50 cursor-pointer"
              >
                {allLockedSelected ? (
                  <CheckSquare className="w-4 h-4 text-[#00FF9D]" />
                ) : (
                  <Square className="w-4 h-4" />
                )}
              </button>
            )}
            <Lock className="w-4 h-4 text-[#FF2A5F]" />
            <h3 className="font-display text-sm font-bold text-white uppercase tracking-wider">
              Locked Workstations ({lockedRows.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[11px] text-[#FF2A5F] hidden sm:inline">
              Admin unlock required before participant can resume
            </span>
            {lockedRows.length > 0 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkScope('LOCKED')}
                className="px-3 py-1.5 rounded-lg bg-[#00FF9D] hover:brightness-110 text-[#020408] font-mono text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>{bulkBusy ? 'Unlocking...' : `Unlock All Locked (${lockedRows.length})`}</span>
              </button>
            )}
          </div>
        </div>

        {lockedRows.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-[#B8C4D4] flex flex-col items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-[#00FF9D]" />
            <span>No workstations are currently locked.</span>
          </div>
        ) : (
          <div className="divide-y divide-[#070A11]">
            {lockedRows.map((row) => {
              const isBusy = bulkBusy || busyKey === row.key;
              const isSelected = activeSelectedSet.has(row.key);
              return (
                <div
                  key={row.key}
                  className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                    isSelected ? 'bg-[#020408]' : 'hover:bg-[#020408]'
                  }`}
                >
                  <div className="min-w-0 flex items-start gap-3">
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => toggleKey(row.key)}
                      aria-label={`Select ${row.fullName}`}
                      className="mt-0.5 text-[#B8C4D4] hover:text-white disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#00FF9D]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                            row.mode === 'MOCK'
                              ? 'bg-[#FFB800]/18 border border-[#FFB800]/45 text-[#FFB800]'
                              : 'bg-[#00F0FF]/14 border border-[#00F0FF]/40 text-[#35D9FF]'
                          }`}
                        >
                          {row.mode === 'MOCK' ? 'MOCK' : 'OFFICIAL'}
                        </span>
                        <span className="font-semibold text-white">{row.fullName}</span>
                        <span className="font-mono text-xs text-[#35D9FF]">{row.operatorId}</span>
                        {row.batchCode && (
                          <span className="font-mono text-[11px] text-[#B8C4D4]">· {row.batchCode}</span>
                        )}
                        <span className="font-mono text-[11px] font-bold text-[#FF2A5F]">
                          · {row.warningsCount} strikes (LOCKED)
                        </span>
                      </div>
                      <div className="text-xs text-[#F5F8FC]">
                        Reason: {row.proctorLastViolation || 'Exceeded fullscreen / tab-switch warnings'}
                        {row.proctorLockedAt && (
                          <span className="font-mono text-[11px] text-[#B8C4D4] ml-2">
                            @ {new Date(row.proctorLockedAt).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleAction(row)}
                    className="px-3.5 py-2 rounded-lg bg-[#00FF9D] hover:brightness-110 text-[#020408] font-mono text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>{busyKey === row.key ? 'Unlocking...' : 'Unlock Screen'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Active Proctoring Warnings */}
      <section className="bg-[#020408] border border-[#FFB800]/35 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#020408] border-b border-[#FFB800]/25 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {warningRows.length > 0 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => toggleSelectGroup(warningRows, allWarningsSelected)}
                title={allWarningsSelected ? 'Deselect all warned participants' : 'Select all warned participants'}
                className="text-[#FFB800] hover:text-white disabled:opacity-50 cursor-pointer"
              >
                {allWarningsSelected ? (
                  <CheckSquare className="w-4 h-4 text-[#00FF9D]" />
                ) : (
                  <Square className="w-4 h-4" />
                )}
              </button>
            )}
            <AlertTriangle className="w-4 h-4 text-[#FFB800]" />
            <h3 className="font-display text-sm font-bold text-white uppercase tracking-wider">
              Active Warnings ({warningRows.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[11px] text-[#FFB800] hidden sm:inline">
              1–{PROCTOR_MAX_WARNINGS} strikes issued (not yet locked)
            </span>
            {warningRows.length > 0 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkScope('WARNINGS')}
                className="px-3 py-1.5 rounded-lg bg-[#FFB800]/18 border border-[#FFB800]/65 text-[#FFB800] hover:bg-[#FFB800] hover:text-[#020408] font-mono text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{bulkBusy ? 'Clearing...' : `Clear All Strikes (${warningRows.length})`}</span>
              </button>
            )}
          </div>
        </div>

        {warningRows.length === 0 ? (
          <div className="px-5 py-7 text-center text-sm text-[#B8C4D4]">
            No active proctoring warnings right now.
          </div>
        ) : (
          <div className="divide-y divide-[#070A11]">
            {warningRows.map((row) => {
              const isBusy = bulkBusy || busyKey === row.key;
              const isSelected = activeSelectedSet.has(row.key);
              return (
                <div
                  key={row.key}
                  className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                    isSelected ? 'bg-[#020408]' : 'hover:bg-[#020408]'
                  }`}
                >
                  <div className="min-w-0 flex items-start gap-3">
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => toggleKey(row.key)}
                      aria-label={`Select ${row.fullName}`}
                      className="mt-0.5 text-[#B8C4D4] hover:text-white disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#00FF9D]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                            row.mode === 'MOCK'
                              ? 'bg-[#FFB800]/18 border border-[#FFB800]/45 text-[#FFB800]'
                              : 'bg-[#00F0FF]/14 border border-[#00F0FF]/40 text-[#35D9FF]'
                          }`}
                        >
                          {row.mode === 'MOCK' ? 'MOCK' : 'OFFICIAL'}
                        </span>
                        <span className="font-semibold text-white">{row.fullName}</span>
                        <span className="font-mono text-xs text-[#35D9FF]">{row.operatorId}</span>
                        {row.batchCode && (
                          <span className="font-mono text-[11px] text-[#B8C4D4]">· {row.batchCode}</span>
                        )}
                        <span className="font-mono text-[11px] font-bold text-[#FFB800]">
                          · Warning {row.warningsCount}/{PROCTOR_MAX_WARNINGS}
                        </span>
                      </div>
                      <div className="text-xs text-[#FFB800]">
                        Last alert: {row.proctorLastViolation || 'Focus / Fullscreen alert'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleAction(row)}
                    className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#FFB800]/50 text-[#FFB800] hover:bg-[#FFB800]/15 font-mono text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>{busyKey === row.key ? 'Clearing...' : 'Clear Strikes'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Proctoring Violation Timeline */}
      <section className="bg-[#020408] border border-[#212B3B] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#020408] border-b border-[#212B3B] flex items-center justify-between gap-3">
          <h3 className="font-display text-sm font-bold text-white uppercase tracking-wider">
            Proctoring Event History ({historyRows.length})
          </h3>
          <span className="font-mono text-[11px] text-[#B8C4D4]">
            Chronological log of warnings, lockouts &amp; admin unlocks
          </span>
        </div>

        <div className="divide-y divide-[#070A11] max-h-96 overflow-y-auto text-xs">
          {historyRows.length === 0 ? (
            <div className="px-5 py-7 text-center text-[#B8C4D4]">No proctoring events recorded yet.</div>
          ) : (
            historyRows.map((entry) => {
              const isLock = entry.action.includes('LOCKED') && !entry.action.includes('UNLOCKED');
              const isUnlock = entry.action.includes('UNLOCKED') || entry.action.includes('CLEARED');
              const isMock = entry.action.startsWith('MOCK_') || entry.targetType === 'MOCK_STUDENT';
              const summary =
                entry.details && typeof entry.details.summary === 'string'
                  ? entry.details.summary
                  : entry.details && typeof entry.details.reasonLabel === 'string'
                    ? entry.details.reasonLabel
                    : null;
              return (
                <div key={entry.id} className="px-5 py-2.5 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex flex-wrap items-center gap-2">
                    {isMock && <FlaskConical className="w-3.5 h-3.5 text-[#FFB800] shrink-0" />}
                    <span
                      className={`font-mono font-bold ${
                        isLock
                          ? 'text-[#FF2A5F]'
                          : isUnlock
                            ? 'text-[#00FF9D]'
                            : 'text-[#FFB800]'
                      }`}
                    >
                      {entry.action}
                    </span>
                    <span className="font-mono text-[#F5F8FC]">{entry.actorId}</span>
                    {summary && <span className="text-[#B8C4D4] truncate max-w-[360px]">— {summary}</span>}
                  </div>
                  <span className="font-mono text-[11px] text-[#B8C4D4] shrink-0 tabular-nums">
                    {new Date(entry.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
