import { DEFAULT_BATCH_DURATION_MINUTES, type StudentSessionBootstrap } from '../../shared/types.ts';
import { formatDurationMs } from './TitleAndAuthScreens.tsx';

export type BatteryLevel = 'NOMINAL' | 'CAUTION' | 'LOW' | 'CRITICAL';

export interface PersonalTimerTelemetry {
  elapsedMs: number;
  remainingMs: number;
  windowMs: number;
  batteryBonusMs: number;
  batteryPct: number;
  level: BatteryLevel;
  isLowWarning: boolean;
}

/**
 * Computes an operator's individual stopwatch and System Battery charge.
 * - Stopwatch strictly accumulates active logged-in play time while batch is RUNNING.
 * - System Battery guarantees every student a full personal 3-hour (180-min) reserve
 *   from their own active play start, plus any Battery Recharge earned from Gate-Breaker minigames.
 */
export function computePersonalTimerTelemetry(
  bootstrap: StudentSessionBootstrap | null,
  serverTimeOffsetMs: number,
  clientNowMs: number = Date.now()
): PersonalTimerTelemetry {
  const defaultWindowMs = DEFAULT_BATCH_DURATION_MINUTES * 60_000;
  if (!bootstrap) {
    return {
      elapsedMs: 0,
      remainingMs: defaultWindowMs,
      windowMs: defaultWindowMs,
      batteryBonusMs: 0,
      batteryPct: 100,
      level: 'NOMINAL',
      isLowWarning: false,
    };
  }

  const approxServerNow = clientNowMs + serverTimeOffsetMs;
  const configuredMinutes =
    bootstrap.batch.durationMinutes && bootstrap.batch.durationMinutes > 0
      ? bootstrap.batch.durationMinutes
      : DEFAULT_BATCH_DURATION_MINUTES;
  // Guarantee at least a full 3-hour (180 min) personal battery window unless explicitly configured higher
  const durationMinutes = Math.max(DEFAULT_BATCH_DURATION_MINUTES, configuredMinutes);
  const batteryBonusMs = Math.max(0, Number(bootstrap.progress.batteryBonusMs ?? 0));

  const hasSegmentedTimer =
    bootstrap.progress.accumulatedElapsedMs !== undefined ||
    bootstrap.progress.activeTimerStartedAt !== undefined;

  let elapsedMs = 0;
  const windowMs = Math.max(60_000, durationMinutes * 60_000);
  let remainingMs = windowMs;

  if (hasSegmentedTimer) {
    const baseMs = Math.max(0, bootstrap.progress.accumulatedElapsedMs ?? 0);
    const isCompleted = Boolean(bootstrap.progress.completedGameAt);
    const isRunningSession =
      !isCompleted &&
      bootstrap.batch.status === 'RUNNING' &&
      bootstrap.sessionStatus !== 'EXPIRED' &&
      bootstrap.sessionStatus !== 'REVOKED' &&
      Boolean(bootstrap.progress.activeTimerStartedAt);

    if (isRunningSession && bootstrap.progress.activeTimerStartedAt) {
      const activeStartMs = Date.parse(bootstrap.progress.activeTimerStartedAt);
      const liveDelta = Number.isFinite(activeStartMs) ? Math.max(0, approxServerNow - activeStartMs) : 0;
      elapsedMs = baseMs + liveDelta;
    } else {
      elapsedMs = baseMs;
    }

    // Personal 3-hour reserve + Gate-Breaker recharge boost (capped at full window)
    remainingMs = Math.max(0, Math.min(windowMs, windowMs - elapsedMs + batteryBonusMs));
  } else {
    const personalStartIso = bootstrap.progress.startedPlayingAt || bootstrap.batch.startedAt;
    const parsedStart = personalStartIso ? Date.parse(personalStartIso) : NaN;
    const startMs = Number.isFinite(parsedStart) ? parsedStart : approxServerNow;

    const parsedCompleted = bootstrap.progress.completedGameAt
      ? Date.parse(bootstrap.progress.completedGameAt)
      : NaN;
    const currentEndMs = Number.isFinite(parsedCompleted) ? parsedCompleted : approxServerNow;

    elapsedMs = Math.max(0, currentEndMs - startMs);
    remainingMs = Math.max(0, Math.min(windowMs, windowMs - elapsedMs + batteryBonusMs));
  }

  if (bootstrap.sessionStatus === 'EXPIRED' || bootstrap.batch.status === 'CLOSED') {
    return {
      elapsedMs,
      remainingMs: 0,
      windowMs,
      batteryBonusMs,
      batteryPct: 0,
      level: 'CRITICAL',
      isLowWarning: true,
    };
  }

  const rawPct = Math.round((remainingMs / windowMs) * 100);
  const batteryPct =
    remainingMs <= 0 ? 0 : Math.max(1, Math.min(100, rawPct));

  let level: BatteryLevel = 'NOMINAL';
  if (batteryPct <= 10 || (windowMs >= 10 * 60_000 && remainingMs <= 5 * 60_000)) {
    level = 'CRITICAL';
  } else if (batteryPct <= 20 || (windowMs >= 20 * 60_000 && remainingMs <= 10 * 60_000)) {
    level = 'LOW';
  } else if (batteryPct <= 40) {
    level = 'CAUTION';
  }

  return {
    elapsedMs,
    remainingMs,
    windowMs,
    batteryBonusMs,
    batteryPct,
    level,
    isLowWarning: level === 'LOW' || level === 'CRITICAL',
  };
}

interface Props {
  telemetry: PersonalTimerTelemetry;
  compact?: boolean;
  rechargeNotice?: string | null;
}

export function SystemBatteryIndicator({ telemetry, compact = false, rechargeNotice = null }: Props) {
  const { batteryPct, remainingMs, level, isLowWarning } = telemetry;

  const filledCells =
    batteryPct <= 0 ? 0 : Math.max(1, Math.min(5, Math.ceil(batteryPct / 20)));

  const palette =
    level === 'CRITICAL'
      ? {
          text: 'text-[#FF2A5F]',
          label: batteryPct === 0 ? 'EMPTY' : 'CRIT',
          border: 'border-[#FF2A5F]',
          cellFill: 'bg-[#FF2A5F]',
          glow: 'shadow-[0_0_18px_rgba(255,42,95,0.6)]',
          pulseClass: 'hud-battery-critical-pulse',
        }
      : level === 'LOW'
        ? {
            text: 'text-[#FF6B3D]',
            label: 'LOW',
            border: 'border-[#FF6B3D]',
            cellFill: 'bg-[#FF6B3D]',
            glow: 'shadow-[0_0_15px_rgba(255,107,61,0.48)]',
            pulseClass: 'hud-battery-low-pulse',
          }
        : level === 'CAUTION'
          ? {
              text: 'text-[#FFB800]',
              label: 'MED',
              border: 'border-[#FFB800]/75',
              cellFill: 'bg-[#FFB800]',
              glow: 'shadow-[0_0_10px_rgba(255,184,0,0.22)]',
              pulseClass: '',
            }
          : {
              text: 'text-[#00FF9D]',
              label: 'OK',
              border: 'border-[#00FF9D]/70',
              cellFill: 'bg-[#00FF9D]',
              glow: 'shadow-[0_0_10px_rgba(0,255,157,0.2)]',
              pulseClass: '',
            };

  const isRecharging = Boolean(rechargeNotice);
  const tooltip = `System Battery ${batteryPct}% (${level}) · Personal 3-hour reserve remaining: ${formatDurationMs(remainingMs)}`;

  if (compact) {
    return (
      <div
        title={tooltip}
        aria-label={tooltip}
        data-battery-level={level}
        data-battery-warning={isLowWarning ? 'true' : 'false'}
        className={`inline-flex items-center gap-2 font-mono text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
          isRecharging ? 'text-[#00FF9D]' : palette.text
        } ${palette.pulseClass}`}
      >
        <span>SYS BAT</span>
        <span className="inline-flex items-center">
          <span
            className={`inline-flex items-center gap-[2px] px-[3px] py-[2px] rounded-[4px] border ${
              isRecharging ? 'border-[#00FF9D]' : palette.border
            } bg-[#05070B]`}
          >
            {[0, 1, 2, 3, 4].map((idx) => {
              const showCriticalFlashCell = batteryPct === 0 && idx === 0;
              return (
                <span
                  key={idx}
                  className={`w-[5px] h-[9px] rounded-[1px] transition-colors ${
                    idx < filledCells
                      ? isRecharging
                        ? 'bg-[#00FF9D]'
                        : palette.cellFill
                      : showCriticalFlashCell
                        ? 'bg-[#FF2A5F]/65'
                        : 'bg-[#1D2430]'
                  }`}
                />
              );
            })}
          </span>
          <span className={`w-[2.5px] h-[6px] rounded-r-[1.5px] ml-[1px] ${isRecharging ? 'bg-[#00FF9D]' : palette.cellFill} opacity-85`} />
        </span>
        <span className="text-[#FFFFFF]">{batteryPct}%</span>
        {isRecharging && <span className="text-[#00FF9D] tracking-wide">{rechargeNotice}</span>}
        {!isRecharging && isLowWarning && <span className="tracking-wider">{palette.label}</span>}
      </div>
    );
  }

  return (
    <div
      title={tooltip}
      aria-label={tooltip}
      role="status"
      data-battery-level={level}
      data-battery-warning={isLowWarning ? 'true' : 'false'}
      className={`relative flex flex-col items-center justify-center px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
        isRecharging
          ? 'bg-[#041D14]/90 border border-[#00FF9D]/80 shadow-[0_0_20px_rgba(0,255,157,0.38)]'
          : isLowWarning
            ? `bg-[#240610]/95 border ${palette.border} ${palette.glow}`
            : ''
      } ${palette.pulseClass}`}
    >
      <div
        className={`font-mono text-[10px] font-bold tracking-[0.15em] flex items-center gap-1.5 leading-none ${
          isRecharging ? 'text-[#00FF9D]' : palette.text
        }`}
      >
        <span>SYS BATTERY</span>
        <span className="text-[#4B5568]" aria-hidden="true">·</span>
        <span>{isRecharging ? rechargeNotice : palette.label}</span>
      </div>

      <div className="mt-1.5 flex items-center gap-2">
        {/* Precision 5-cell sci-fi battery casing */}
        <div className="flex items-center" aria-hidden="true">
          <div
            className={`flex items-center gap-[2.5px] px-[3.5px] py-[3px] rounded-[5px] border ${
              isRecharging ? 'border-[#00FF9D]' : palette.border
            } bg-[#05070C]`}
          >
            {[0, 1, 2, 3, 4].map((idx) => {
              const active = idx < filledCells;
              const showCriticalFlashCell = batteryPct === 0 && idx === 0;
              return (
                <span
                  key={idx}
                  className={`w-[6px] h-[11px] rounded-[1.5px] transition-colors ${
                    active
                      ? isRecharging
                        ? 'bg-[#00FF9D]'
                        : palette.cellFill
                      : showCriticalFlashCell
                        ? 'bg-[#FF2A5F]/65'
                        : 'bg-[#1A212D]'
                  }`}
                />
              );
            })}
          </div>
          <span className={`w-[3px] h-[7px] rounded-r-[2px] ml-[1.5px] ${isRecharging ? 'bg-[#00FF9D]' : palette.cellFill} opacity-85`} />
        </div>

        <span
          className={`font-mono text-sm font-extrabold tabular-nums leading-none ${
            isRecharging ? 'text-[#00FF9D]' : isLowWarning ? palette.text : 'text-[#FFFFFF]'
          }`}
        >
          {batteryPct}%
        </span>
      </div>
    </div>
  );
}
