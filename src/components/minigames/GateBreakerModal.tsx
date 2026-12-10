import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Compass,
  CreditCard,
  Crosshair,
  Grid3X3,
  Radio,
  RotateCcw,
  Shield,
  Sparkles,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type { GateMinigameDef } from '../../shared/gateMinigames.ts';
import { GATE_REWARD_CONFIG } from '../../shared/gateMinigames.ts';
import { soundEngine } from '../../audio/soundEngine.ts';
import { useGameStore } from '../../store/gameStore.ts';

type ModalPhase = 'BRIEFING' | 'PLAYING' | 'FAILED' | 'CLEARED';

interface EngineProps {
  gate: GateMinigameDef;
  onSuccess: () => void;
  onFail: (reason: string) => void;
}

/* ============================================================================
 * MINIGAME 1: REACTOR STABILIZER BAR (AMONG US–STYLE PRECISION TIMING)
 * ========================================================================== */
function ReactorStabilizerEngine({ gate, onSuccess, onFail }: EngineProps) {
  const totalRounds = Math.max(2, gate.rounds || 3);
  const [round, setRound] = useState(1);
  const [pos, setPos] = useState(0.15);
  const [zone, setZone] = useState<{ start: number; width: number }>({ start: 0.38, width: 0.24 });
  const [flash, setFlash] = useState<'HIT' | 'MISS' | null>(null);

  const posRef = useRef(0.15);
  const dirRef = useRef(1);
  const zoneRef = useRef(zone);
  const roundRef = useRef(1);
  const lockedRef = useRef(false);
  const onSuccessRef = useRef(onSuccess);
  const onFailRef = useRef(onFail);
  onSuccessRef.current = onSuccess;
  onFailRef.current = onFail;

  const setupRound = useCallback((nextRound: number) => {
    const width = Math.max(0.13, 0.25 - (nextRound - 1) * 0.032);
    const start = 0.16 + Math.random() * (0.68 - width);
    const nextZone = { start, width };
    zoneRef.current = nextZone;
    roundRef.current = nextRound;
    setZone(nextZone);
    setRound(nextRound);
  }, []);

  useEffect(() => {
    setupRound(1);
    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (!lockedRef.current) {
        const speed = (0.78 + (roundRef.current - 1) * 0.22) * (gate.speedMultiplier || 1);
        let next = posRef.current + dirRef.current * speed * dt;
        if (next >= 0.98) {
          next = 0.98;
          dirRef.current = -1;
        } else if (next <= 0.02) {
          next = 0.02;
          dirRef.current = 1;
        }
        posRef.current = next;
        setPos(next);
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [gate.speedMultiplier, setupRound]);

  const timersRef = useRef<number[]>([]);
  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const handleLock = useCallback(() => {
    if (lockedRef.current) return;
    const p = posRef.current;
    const z = zoneRef.current;
    const hit = p >= z.start - 0.015 && p <= z.start + z.width + 0.015;

    if (hit) {
      soundEngine.playComboHit(roundRef.current + 1);
      setFlash('HIT');
      if (roundRef.current >= totalRounds) {
        lockedRef.current = true;
        scheduleTimer(() => onSuccessRef.current(), 260);
      } else {
        const nextRound = roundRef.current + 1;
        setupRound(nextRound);
        scheduleTimer(() => setFlash(null), 220);
      }
    } else {
      lockedRef.current = true;
      soundEngine.playReject();
      setFlash('MISS');
      scheduleTimer(() => {
        onFailRef.current('Missed the green containment lock window.');
      }, 280);
    }
  }, [scheduleTimer, setupRound, totalRounds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleLock();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleLock]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between text-xs font-mono text-[#9FB0C8] tabular-nums">
        <span>
          Phase Lock <strong className="text-white">{round}/{totalRounds}</strong>
        </span>
        <span className="flex items-center gap-2">
          {Array.from({ length: totalRounds }, (_, i) => {
            const done = i < round - 1 || (flash === 'HIT' && round === totalRounds && i === totalRounds - 1);
            const active = i === round - 1 && !done;
            return (
              <span
                key={i}
                className={`h-2.5 w-8 rounded-sm transition-colors ${
                  done
                    ? 'bg-[#00FF9D] shadow-[0_0_10px_rgba(0,255,157,0.6)]'
                    : active
                      ? 'bg-[#00F0FF]'
                      : 'bg-white/10'
                }`}
              />
            );
          })}
        </span>
      </div>

      {/* Containment Rail */}
      <div
        className={`relative h-20 rounded-xl bg-[#050912] border transition-colors overflow-hidden select-none ${
          flash === 'HIT'
            ? 'border-[#00FF9D] shadow-[0_0_28px_rgba(0,255,157,0.3)]'
            : flash === 'MISS'
              ? 'border-[#FF2A5F] shadow-[0_0_28px_rgba(255,42,95,0.35)]'
              : 'border-white/15'
        }`}
      >
        {/* Subtle calibration ticks */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 1px, transparent 1px, transparent 28px)',
          }}
        />

        {/* Green Target Sweet-Spot */}
        <div
          className="absolute inset-y-2 rounded-lg bg-[#00FF9D]/22 border-2 border-[#00FF9D] shadow-[0_0_22px_rgba(0,255,157,0.35)] flex items-center justify-center"
          style={{
            left: `${zone.start * 100}%`,
            width: `${zone.width * 100}%`,
          }}
        >
          <span className="font-mono text-[10px] font-bold tracking-widest text-[#A7F3D0] uppercase">
            LOCK
          </span>
        </div>

        {/* Sweeping Plasma Needle */}
        <div
          className="absolute top-1 bottom-1 w-2.5 -ml-1.25 rounded-full bg-white shadow-[0_0_18px_#00F0FF,0_0_6px_#FFFFFF]"
          style={{
            left: `${pos * 100}%`,
            willChange: 'left',
          }}
        />
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-sm text-[#B8C6D8]">
          Hit <kbd className="chrono-kbd text-xs mx-1">Space</kbd> or click when the white needle crosses the green zone.
        </p>
        <button
          type="button"
          onClick={handleLock}
          className="w-full sm:w-auto px-7 py-3 rounded-xl bg-[#00F0FF] hover:bg-[#38F5FF] text-[#050810] font-display font-extrabold text-sm tracking-wide transition-transform active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Lock Phase
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * MINIGAME 2: KEYCARD SWIPE + FAST FREQUENCY CALIBRATION
 * ========================================================================== */
const FREQ_LOCK_HOLD_SEC = 0.6;
const FREQ_ALIGN_THRESHOLD = 90;

function KeycardFrequencyEngine({ onSuccess, onFail }: EngineProps) {
  const [stage, setStage] = useState<'SWIPE' | 'FREQ'>('SWIPE');
  const [cardProgress, setCardProgress] = useState(0);
  const [swipeStatus, setSwipeStatus] = useState<string>('Drag the keycard smoothly from left to right');
  const [swipeTone, setSwipeTone] = useState<'IDLE' | 'WARN' | 'OK'>('IDLE');
  const [swipeErrors, setSwipeErrors] = useState(0);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const swipeStartMsRef = useRef(0);
  const maxProgressRef = useRef(0);
  const swipeErrorsRef = useRef(0);
  const swipeTransitionRef = useRef(false);

  // Stable callback refs so 500ms parent HUD ticks never restart canvas animation or reset lockAccum
  const onSuccessRef = useRef(onSuccess);
  const onFailRef = useRef(onFail);
  onSuccessRef.current = onSuccess;
  onFailRef.current = onFail;
  const swipeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (swipeTimerRef.current !== null) {
        window.clearTimeout(swipeTimerRef.current);
        swipeTimerRef.current = null;
      }
    };
  }, []);

  // Stage 2: Frequency Calibration
  const targetFreqRef = useRef(2 + Math.floor(Math.random() * 5) * 0.5); // 2.0 .. 4.0
  const targetAmpRef = useRef(0.45 + Math.floor(Math.random() * 5) * 0.1); // 0.45 .. 0.85
  const [userFreq, setUserFreq] = useState(1.5);
  const [userAmp, setUserAmp] = useState(0.35);
  const [syncPct, setSyncPct] = useState(0);
  const [holdSec, setHoldSec] = useState(0);

  const userFreqRef = useRef(userFreq);
  const userAmpRef = useRef(userAmp);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const doneRef = useRef(false);
  const lockAccumRef = useRef(0);
  const lastSyncRef = useRef(-1);
  const lastHoldStepRef = useRef(-1);

  useEffect(() => {
    userFreqRef.current = userFreq;
  }, [userFreq]);

  useEffect(() => {
    userAmpRef.current = userAmp;
  }, [userAmp]);

  const triggerFreqSuccess = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    soundEngine.playOverdriveIgnite();
    onSuccessRef.current();
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (stage !== 'SWIPE' || swipeTransitionRef.current) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture is unsupported
    }
    draggingRef.current = true;
    swipeStartMsRef.current = performance.now();
    maxProgressRef.current = 0;
    setCardProgress(0);
    setSwipeTone('IDLE');
    setSwipeStatus('Swiping... keep a steady pace across the reader');
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current || stage !== 'SWIPE' || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const usable = Math.max(80, rect.width - 112);
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left - 56) / usable));
    maxProgressRef.current = Math.max(maxProgressRef.current, pct);
    setCardProgress(pct);
  };

  const finishSwipe = () => {
    if (!draggingRef.current || stage !== 'SWIPE' || swipeTransitionRef.current) return;
    draggingRef.current = false;
    const elapsed = performance.now() - swipeStartMsRef.current;

    if (maxProgressRef.current < 0.85) {
      soundEngine.playReject();
      setCardProgress(0);
      setSwipeTone('WARN');
      setSwipeStatus('Incomplete read — drag all the way to the right end.');
      return;
    }

    if (elapsed < 180) {
      soundEngine.playReject();
      setCardProgress(0);
      setSwipeTone('WARN');
      setSwipeStatus('Too fast! Swipe at a smooth, steady speed.');
      const nextErr = swipeErrorsRef.current + 1;
      swipeErrorsRef.current = nextErr;
      setSwipeErrors(nextErr);
      if (nextErr >= 4) {
        onFailRef.current('Magnetic card reader rejected repeated rapid swipes.');
      }
      return;
    }

    if (elapsed > 1750) {
      soundEngine.playReject();
      setCardProgress(0);
      setSwipeTone('WARN');
      setSwipeStatus('Too slow! Swipe briskly in one motion.');
      const nextErr = swipeErrorsRef.current + 1;
      swipeErrorsRef.current = nextErr;
      setSwipeErrors(nextErr);
      if (nextErr >= 4) {
        onFailRef.current('Magnetic card reader timed out during swipe.');
      }
      return;
    }

    swipeTransitionRef.current = true;
    soundEngine.playSuccess();
    setCardProgress(1);
    setSwipeTone('OK');
    setSwipeStatus('Keycard accepted! Initializing frequency alignment...');
    if (swipeTimerRef.current !== null) window.clearTimeout(swipeTimerRef.current);
    swipeTimerRef.current = window.setTimeout(() => {
      swipeTimerRef.current = null;
      setStage('FREQ');
    }, 400);
  };

  useEffect(() => {
    if (stage !== 'FREQ') return;
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      if (doneRef.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      phase += dt * 4.2;

      const w = canvas.width;
      const h = canvas.height;
      const midY = h / 2;
      ctx.clearRect(0, 0, w, h);

      // Grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      for (let gx = 40; gx < w; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.stroke();

      const freqDiff = Math.abs(userFreqRef.current - targetFreqRef.current) / 3.0;
      const ampDiff = Math.abs(userAmpRef.current - targetAmpRef.current) / 0.65;
      const match = Math.max(0, Math.min(100, Math.round((1 - (freqDiff * 0.58 + ampDiff * 0.42)) * 100)));

      if (match !== lastSyncRef.current) {
        lastSyncRef.current = match;
        setSyncPct(match);
      }

      // Target sine wave (dashed cyan)
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.82)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const t = (x / w) * Math.PI * 2 * targetFreqRef.current + phase;
        const y = midY - Math.sin(t) * (h * 0.38 * targetAmpRef.current);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Player sine wave
      const isAligned = match >= FREQ_ALIGN_THRESHOLD;
      ctx.strokeStyle = isAligned ? '#00FF9D' : '#FFB800';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const t = (x / w) * Math.PI * 2 * userFreqRef.current + phase;
        const y = midY - Math.sin(t) * (h * 0.38 * userAmpRef.current);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      if (isAligned) {
        lockAccumRef.current = Math.min(FREQ_LOCK_HOLD_SEC, lockAccumRef.current + dt);
        const holdStep = Math.round(lockAccumRef.current * 20);
        if (holdStep !== lastHoldStepRef.current) {
          lastHoldStepRef.current = holdStep;
          setHoldSec(lockAccumRef.current);
        }
        if (lockAccumRef.current >= FREQ_LOCK_HOLD_SEC) {
          triggerFreqSuccess();
          return;
        }
      } else {
        lockAccumRef.current = Math.max(0, lockAccumRef.current - dt * 1.4);
        const holdStep = Math.round(lockAccumRef.current * 20);
        if (holdStep !== lastHoldStepRef.current) {
          lastHoldStepRef.current = holdStep;
          setHoldSec(lockAccumRef.current);
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [stage, triggerFreqSuccess]);

  if (stage === 'SWIPE') {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between text-xs font-mono text-[#9FB0C8]">
          <span>Step 1 of 2 · Security Keycard Reader</span>
          <span className={swipeTone === 'OK' ? 'text-[#00FF9D]' : swipeTone === 'WARN' ? 'text-[#FFB800]' : 'text-[#00F0FF]'}>
            {swipeErrors > 0 ? `Attempts: ${swipeErrors}/4` : 'Reader Ready'}
          </span>
        </div>

        {/* Magnetic Slot */}
        <div
          ref={trackRef}
          onPointerMove={handlePointerMove}
          onPointerUp={finishSwipe}
          onPointerCancel={finishSwipe}
          className="relative h-28 rounded-xl bg-[#050912] border border-white/15 px-3 flex items-center select-none touch-none overflow-hidden"
        >
          {/* Reader Rail Groove */}
          <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 h-3 rounded-full bg-white/[0.06] border border-white/10" />

          {/* Right-side Scanner Light */}
          <div className="absolute right-4 top-3 flex items-center gap-2 font-mono text-[10px] tracking-wider">
            <span className="text-[#9FB0C8]">SCANNER</span>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                swipeTone === 'OK'
                  ? 'bg-[#00FF9D] shadow-[0_0_10px_#00FF9D]'
                  : swipeTone === 'WARN'
                    ? 'bg-[#FF2A5F] shadow-[0_0_10px_#FF2A5F]'
                    : 'bg-[#FFB800]'
              }`}
            />
          </div>

          {/* Draggable Metallic Keycard */}
          <div
            onPointerDown={handlePointerDown}
            role="slider"
            aria-label="Drag keycard across reader"
            aria-valuenow={Math.round(cardProgress * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            tabIndex={0}
            onKeyDown={(e) => {
              if (swipeTransitionRef.current) return;
              if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                swipeTransitionRef.current = true;
                soundEngine.playSuccess();
                setCardProgress(1);
                setSwipeTone('OK');
                setSwipeStatus('Keycard accepted! Initializing frequency alignment...');
                if (swipeTimerRef.current !== null) window.clearTimeout(swipeTimerRef.current);
                swipeTimerRef.current = window.setTimeout(() => {
                  swipeTimerRef.current = null;
                  setStage('FREQ');
                }, 400);
              }
            }}
            className="relative z-10 w-28 h-16 rounded-lg bg-gradient-to-br from-[#1B2B44] via-[#101C30] to-[#0A1322] border border-[#00F0FF]/65 shadow-[0_6px_22px_rgba(0,0,0,0.65)] flex flex-col justify-between p-2.5 cursor-grab active:cursor-grabbing"
            style={{
              transform: `translateX(${cardProgress * Math.max(0, (trackRef.current?.clientWidth ?? 480) - 136)}px)`,
              willChange: 'transform',
            }}
          >
            <div className="flex items-center justify-between">
              <CreditCard className="w-4 h-4 text-[#00F0FF]" />
              <span className="font-mono text-[9px] font-bold text-[#9FB0C8]">MVA-01</span>
            </div>
            <div className="h-2.5 w-full rounded-sm bg-[#FFB800]/75" />
          </div>
        </div>

        <p
          className={`text-sm font-medium ${
            swipeTone === 'OK' ? 'text-[#00FF9D]' : swipeTone === 'WARN' ? 'text-[#FFB800]' : 'text-[#C8D6E8]'
          }`}
        >
          {swipeStatus}
        </p>
      </div>
    );
  }

  const aligned = syncPct >= FREQ_ALIGN_THRESHOLD;
  const lockPct = Math.min(100, Math.round((holdSec / FREQ_LOCK_HOLD_SEC) * 100));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-xs font-mono text-[#9FB0C8] tabular-nums">
        <span>Step 2 of 2 · Match the Cyan Signal Wave</span>
        <span className={aligned ? 'text-[#00FF9D] font-bold' : 'text-[#FFB800]'}>
          Signal Lock: {syncPct}% {aligned ? `· Locking ${lockPct}%` : ''}
        </span>
      </div>

      <div className="rounded-xl overflow-hidden bg-[#050912] border border-white/15 relative">
        <canvas ref={waveCanvasRef} width={560} height={150} className="w-full h-[150px] block" />
        {/* Smooth lock progress bar along the bottom of the oscilloscope */}
        <div className="h-1.5 w-full bg-white/[0.06]">
          <div
            className="h-full bg-[#00FF9D] transition-[width] duration-75"
            style={{ width: `${lockPct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block space-y-2">
          <div className="flex justify-between text-xs font-mono text-[#C8D6E8] tabular-nums">
            <span>Frequency</span>
            <span className="text-[#00F0FF]">{userFreq.toFixed(1)} Hz</span>
          </div>
          <input
            type="range"
            min={1.0}
            max={5.0}
            step={0.1}
            value={userFreq}
            onChange={(e) => setUserFreq(Number(e.target.value))}
            className="w-full accent-[#00F0FF] cursor-pointer"
          />
        </label>

        <label className="block space-y-2">
          <div className="flex justify-between text-xs font-mono text-[#C8D6E8] tabular-nums">
            <span>Amplitude</span>
            <span className="text-[#00F0FF]">{Math.round(userAmp * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.25}
            max={0.95}
            step={0.01}
            value={userAmp}
            onChange={(e) => setUserAmp(Number(e.target.value))}
            className="w-full accent-[#00F0FF] cursor-pointer"
          />
        </label>
      </div>

      <div className="flex items-center justify-between gap-3 text-xs text-[#9FB0C8]">
        <span>
          Match both sliders until the wave turns <strong className="text-[#00FF9D]">green (90%+)</strong> and hold briefly.
        </span>
        {aligned && (
          <button
            type="button"
            onClick={triggerFreqSuccess}
            className="px-4 py-1.5 rounded-lg bg-[#00FF9D] text-[#04100B] font-mono text-xs font-bold hover:bg-[#34FFB2] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Confirm Lock
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * MINIGAME 3: LASER & ASTEROID SHIELD DODGE REFLEX ARENA
 * ========================================================================== */
function LaserShieldDodgeEngine({ gate, onSuccess, onFail }: EngineProps) {
  const surviveTarget = gate.surviveSeconds ?? 14;
  const [timeLeft, setTimeLeft] = useState(surviveTarget);
  const [hp, setHp] = useState(3);
  const [deflected, setDeflected] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const pointerTargetRef = useRef<{ x: number; y: number } | null>(null);
  const onSuccessRef = useRef(onSuccess);
  const onFailRef = useRef(onFail);
  onSuccessRef.current = onSuccess;
  onFailRef.current = onFail;

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
        e.preventDefault();
        keysRef.current.add(e.code);
        pointerTargetRef.current = null;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let lastTimeTenth = -1;
    let currentHp = 3;
    let invuln = 0;
    let orbSpawnTimer = 0.5;
    let laserSpawnTimer = 2.0;
    let deflectCount = 0;
    let finished = false;

    const player = { x: W / 2, y: H / 2, r: 16 };
    const orbs: Array<{ x: number; y: number; vx: number; vy: number; r: number }> = [];
    const lasers: Array<{ y: number; warn: number; active: number; h: number }> = [];
    const sparks: Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }> = [];

    const speedMult = gate.speedMultiplier || 1;

    const spawnOrb = () => {
      const side = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) {
        x = Math.random() * W;
        y = -12;
      } else if (side === 1) {
        x = W + 12;
        y = Math.random() * H;
      } else if (side === 2) {
        x = Math.random() * W;
        y = H + 12;
      } else {
        x = -12;
        y = Math.random() * H;
      }
      const angle = Math.atan2(player.y - y, player.x - x) + (Math.random() - 0.5) * 0.45;
      const spd = (125 + Math.random() * 75) * speedMult;
      orbs.push({ x, y, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, r: 9 });
    };

    const spawnLaser = () => {
      const y = 36 + Math.random() * (H - 72);
      lasers.push({ y, warn: 0.9, active: 0.48, h: 16 });
    };

    const loop = (now: number) => {
      if (finished) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;
      invuln = Math.max(0, invuln - dt);

      const remaining = Math.max(0, surviveTarget - elapsed);
      const remTenth = Math.ceil(remaining * 10);
      if (remTenth !== lastTimeTenth) {
        lastTimeTenth = remTenth;
        setTimeLeft(remaining);
      }
      if (remaining <= 0) {
        finished = true;
        soundEngine.playSuccess();
        onSuccessRef.current();
        return;
      }

      // Move player
      const moveSpeed = 260;
      const k = keysRef.current;
      let dx = 0;
      let dy = 0;
      if (k.has('ArrowLeft') || k.has('KeyA')) dx -= 1;
      if (k.has('ArrowRight') || k.has('KeyD')) dx += 1;
      if (k.has('ArrowUp') || k.has('KeyW')) dy -= 1;
      if (k.has('ArrowDown') || k.has('KeyS')) dy += 1;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        player.x += (dx / len) * moveSpeed * dt;
        player.y += (dy / len) * moveSpeed * dt;
      } else if (pointerTargetRef.current) {
        const px = pointerTargetRef.current.x - player.x;
        const py = pointerTargetRef.current.y - player.y;
        const dist = Math.hypot(px, py);
        if (dist > 3) {
          const step = Math.min(dist, moveSpeed * 1.35 * dt);
          player.x += (px / dist) * step;
          player.y += (py / dist) * step;
        }
      }
      player.x = Math.max(22, Math.min(W - 22, player.x));
      player.y = Math.max(22, Math.min(H - 22, player.y));

      // Spawn hazards
      orbSpawnTimer -= dt;
      if (orbSpawnTimer <= 0) {
        spawnOrb();
        orbSpawnTimer = Math.max(0.42, 0.88 - elapsed * 0.025) / speedMult;
      }

      laserSpawnTimer -= dt;
      if (laserSpawnTimer <= 0) {
        spawnLaser();
        laserSpawnTimer = Math.max(1.5, 2.5 - elapsed * 0.04) / speedMult;
      }

      const takeHit = (reason: string) => {
        if (invuln > 0) return;
        currentHp -= 1;
        invuln = 0.9;
        setHp(currentHp);
        soundEngine.playReject();
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * 2 * i) / 12;
          sparks.push({ x: player.x, y: player.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: 0.4, color: '#FF2A5F' });
        }
        if (currentHp <= 0) {
          finished = true;
          onFailRef.current(reason);
        }
      };

      // Update orbs
      for (let i = orbs.length - 1; i >= 0; i--) {
        const o = orbs[i];
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        if (o.x < -30 || o.x > W + 30 || o.y < -30 || o.y > H + 30) {
          orbs.splice(i, 1);
          continue;
        }
        const d = Math.hypot(o.x - player.x, o.y - player.y);
        // Outer shield ring deflects slower orbs when grazed, inner core damages
        if (d < player.r + o.r - 2) {
          orbs.splice(i, 1);
          takeHit('Shield core breached by ECHO plasma shard.');
        } else if (d < player.r + o.r + 12) {
          // Grazing shield ring deflects cleanly!
          deflectCount += 1;
          setDeflected(deflectCount);
          soundEngine.playInteract();
          for (let s = 0; s < 6; s++) {
            const a = Math.random() * Math.PI * 2;
            sparks.push({ x: o.x, y: o.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, life: 0.3, color: '#00F0FF' });
          }
          orbs.splice(i, 1);
        }
      }

      // Update lasers
      for (let i = lasers.length - 1; i >= 0; i--) {
        const l = lasers[i];
        if (l.warn > 0) {
          l.warn -= dt;
        } else {
          l.active -= dt;
          if (Math.abs(player.y - l.y) < l.h / 2 + player.r - 4) {
            takeHit('Hit by crimson sweep laser beam.');
          }
          if (l.active <= 0) {
            lasers.splice(i, 1);
          }
        }
      }

      // Update sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt;
        if (sp.life <= 0) sparks.splice(i, 1);
      }

      // Render Arena
      ctx.fillStyle = '#050912';
      ctx.fillRect(0, 0, W, H);

      // Subtle arena grid
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.07)';
      ctx.lineWidth = 1;
      for (let gx = 40; gx < W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 40; gy < H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Lasers
      for (const l of lasers) {
        if (l.warn > 0) {
          ctx.save();
          ctx.setLineDash([8, 6]);
          ctx.strokeStyle = 'rgba(255, 184, 0, 0.72)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, l.y);
          ctx.lineTo(W, l.y);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(255, 42, 95, 0.28)';
          ctx.fillRect(0, l.y - l.h / 2, W, l.h);
          ctx.fillStyle = '#FF2A5F';
          ctx.fillRect(0, l.y - 3, W, 6);
        }
      }

      // Plasma Orbs
      for (const o of orbs) {
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r + 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 42, 95, 0.22)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fillStyle = '#FF4D79';
        ctx.fill();
      }

      // Player TEMI Drone + Outer Deflector Ring
      const blink = invuln > 0 && Math.floor(now / 70) % 2 === 0;
      if (!blink) {
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.r + 11, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
        ctx.fillStyle = '#00F0FF';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(player.x, player.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#050912';
        ctx.fill();
      }

      // Sparks
      for (const sp of sparks) {
        ctx.globalAlpha = Math.max(0, sp.life * 2.5);
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [gate.speedMultiplier, surviveTarget]);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    pointerTargetRef.current = {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
        <div className="flex items-center gap-3 text-[#C8D6E8]">
          <span>
            Shield: <strong className={hp <= 1 ? 'text-[#FF2A5F]' : 'text-[#00FF9D]'}>{hp}/3</strong>
          </span>
          <span className="text-white/25">·</span>
          <span>
            Deflected: <strong className="text-[#00F0FF]">{deflected}</strong>
          </span>
        </div>
        <span className="text-[#00F0FF] font-bold">
          Survive: {timeLeft.toFixed(1)}s
        </span>
      </div>

      <div className="rounded-xl overflow-hidden border border-white/15 bg-[#050912]">
        <canvas
          ref={canvasRef}
          width={560}
          height={280}
          onPointerMove={handlePointer}
          onPointerDown={handlePointer}
          className="w-full h-[260px] sm:h-[280px] block cursor-crosshair touch-none"
        />
      </div>

      <p className="text-xs text-[#9FB0C8]">
        Move with <strong className="text-white">Mouse</strong> or <strong className="text-white">WASD / Arrows</strong>. Dodge amber-to-red laser beams; graze red orbs with your outer cyan ring to deflect them.
      </p>
    </div>
  );
}

/* ============================================================================
 * MOCK MINIGAME 4: NEURAL GRID MEMORY (3×3 PLASMA CIPHER MATRIX)
 * ========================================================================== */
function NeuralGridMemoryEngine({ gate, onSuccess, onFail }: EngineProps) {
  const totalRounds = Math.max(2, gate.rounds || 3);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<'SHOWING' | 'INPUT' | 'LOCKED'>('SHOWING');
  const [sequence, setSequence] = useState<number[]>([]);
  const [activeTile, setActiveTile] = useState<number | null>(null);
  const [inputStep, setInputStep] = useState(0);
  const [flashTile, setFlashTile] = useState<{ idx: number; ok: boolean } | null>(null);

  const timersRef = useRef<number[]>([]);
  const finishedRef = useRef(false);
  const onSuccessRef = useRef(onSuccess);
  const onFailRef = useRef(onFail);
  onSuccessRef.current = onSuccess;
  onFailRef.current = onFail;

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    clearTimers();
    if (finishedRef.current) return;

    const seqLen = 2 + round; // Round 1: 3 tiles, Round 2: 4 tiles, Round 3: 5 tiles
    const seq: number[] = [];
    for (let i = 0; i < seqLen; i++) {
      let next = Math.floor(Math.random() * 9);
      if (i > 0 && next === seq[i - 1]) {
        next = (next + 1 + Math.floor(Math.random() * 7)) % 9;
      }
      seq.push(next);
    }

    setSequence(seq);
    setInputStep(0);
    setPhase('SHOWING');
    setActiveTile(null);

    const stepMs = Math.max(440, Math.round(560 / (gate.speedMultiplier || 1)));
    const litMs = Math.round(stepMs * 0.62);

    seq.forEach((tileIdx, i) => {
      schedule(() => {
        setActiveTile(tileIdx);
        soundEngine.playUiClick();
      }, 380 + i * stepMs);

      schedule(() => {
        setActiveTile(null);
      }, 380 + i * stepMs + litMs);
    });

    schedule(() => {
      setActiveTile(null);
      setPhase('INPUT');
    }, 380 + seq.length * stepMs + 120);

    return clearTimers;
  }, [round, gate.speedMultiplier, clearTimers, schedule]);

  const handleTilePick = useCallback(
    (tileIdx: number) => {
      if (finishedRef.current || phase !== 'INPUT') return;
      const expected = sequence[inputStep];
      if (tileIdx === expected) {
        soundEngine.playInteract();
        setFlashTile({ idx: tileIdx, ok: true });
        schedule(() => setFlashTile(null), 220);

        const nextStep = inputStep + 1;
        setInputStep(nextStep);
        if (nextStep >= sequence.length) {
          if (round >= totalRounds) {
            finishedRef.current = true;
            setPhase('LOCKED');
            soundEngine.playSuccess();
            schedule(() => onSuccessRef.current(), 280);
          } else {
            setPhase('LOCKED');
            soundEngine.playSuccess();
            schedule(() => setRound((r) => r + 1), 420);
          }
        }
      } else {
        finishedRef.current = true;
        setFlashTile({ idx: tileIdx, ok: false });
        soundEngine.playReject();
        schedule(() => onFailRef.current('Neural grid mismatch — cipher pulse broke!'), 240);
      }
    },
    [inputStep, phase, round, schedule, sequence, totalRounds],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase !== 'INPUT') return;
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        handleTilePick(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleTilePick, phase]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-mono">
        <span className="text-[#9FB0C8]">
          ROUND <strong className="text-[#FCD34D]">{round} / {totalRounds}</strong>
        </span>
        <span
          className={`font-bold ${
            phase === 'SHOWING' ? 'text-[#FFB800]' : phase === 'INPUT' ? 'text-[#00FF9D]' : 'text-[#00F0FF]'
          }`}
        >
          {phase === 'SHOWING'
            ? 'OBSERVE PULSE SEQUENCE...'
            : phase === 'INPUT'
              ? `REPEAT SEQUENCE (${inputStep}/${sequence.length})`
              : 'PHASE LOCKED'}
        </span>
      </div>

      <div className="max-w-[300px] mx-auto grid grid-cols-3 gap-3 p-4 rounded-2xl bg-[#050914] border border-white/12">
        {Array.from({ length: 9 }).map((_, idx) => {
          const isLit = activeTile === idx;
          const isFlashOk = flashTile?.idx === idx && flashTile.ok;
          const isFlashBad = flashTile?.idx === idx && !flashTile.ok;
          return (
            <button
              key={idx}
              type="button"
              disabled={phase !== 'INPUT'}
              onClick={() => handleTilePick(idx)}
              className={`aspect-square rounded-xl border-2 font-mono text-lg font-extrabold transition-all duration-150 flex flex-col items-center justify-center ${
                isFlashBad
                  ? 'bg-[#FF2A5F]/35 border-[#FF2A5F] text-white shadow-[0_0_24px_rgba(255,42,95,0.65)] scale-95'
                  : isLit || isFlashOk
                    ? 'bg-[#00F0FF]/35 border-[#00F0FF] text-white shadow-[0_0_24px_rgba(0,240,255,0.65)] scale-105'
                    : phase === 'INPUT'
                      ? 'bg-[#0C1628] border-white/15 text-[#9FB0C8] hover:border-[#00F0FF]/65 hover:bg-[#10203A] hover:text-white cursor-pointer active:scale-95'
                      : 'bg-[#08101E] border-white/10 text-[#607089] cursor-default'
              }`}
              aria-label={`Neural tile ${idx + 1}`}
            >
              <span>{idx + 1}</span>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-[#9FB0C8] text-center">
        Watch the glowing cyan tiles, then click or press keys <strong className="text-white">1–9</strong> in the exact same order.
      </p>
    </div>
  );
}

/* ============================================================================
 * MOCK MINIGAME 5: QUANTUM RING ALIGN (3-RING CONCENTRIC DIAL LOCK)
 * ========================================================================== */
function QuantumRingAlignEngine({ gate, onSuccess, onFail }: EngineProps) {
  const totalRings = Math.max(3, gate.rounds || 3);
  const [lockedAngles, setLockedAngles] = useState<Array<number | null>>([null, null, null]);
  const [activeRing, setActiveRing] = useState(0);
  const [displayAngles, setDisplayAngles] = useState<number[]>([180, 90, 270]);

  const anglesRef = useRef<number[]>([180, 90, 270]);
  const activeRingRef = useRef(0);
  const finishedRef = useRef(false);
  const onSuccessRef = useRef(onSuccess);
  const onFailRef = useRef(onFail);
  onSuccessRef.current = onSuccess;
  onFailRef.current = onFail;

  // Target notch is at 0 deg (12 o'clock), tolerance narrows slightly per ring
  const TOLERANCES = [28, 24, 21];
  const SPEEDS = [122, -152, 184]; // deg/sec (alternating directions)

  useEffect(() => {
    activeRingRef.current = activeRing;
  }, [activeRing]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const mult = gate.speedMultiplier || 1;

    const tick = (now: number) => {
      if (finishedRef.current) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const idx = activeRingRef.current;
      if (idx < totalRings) {
        const next = [...anglesRef.current];
        next[idx] = ((next[idx] + SPEEDS[idx % SPEEDS.length] * mult * dt) % 360 + 360) % 360;
        anglesRef.current = next;
        setDisplayAngles(next);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [gate.speedMultiplier, totalRings]);

  const lockActiveRing = useCallback(() => {
    if (finishedRef.current) return;
    const idx = activeRingRef.current;
    if (idx >= totalRings) return;
    const angle = anglesRef.current[idx];
    const distFromTop = Math.min(angle, 360 - angle);
    const tol = TOLERANCES[idx] ?? 22;

    if (distFromTop <= tol) {
      soundEngine.playSuccess();
      setLockedAngles((prev) => {
        const updated = [...prev];
        updated[idx] = angle;
        return updated;
      });
      if (idx + 1 >= totalRings) {
        finishedRef.current = true;
        window.setTimeout(() => onSuccessRef.current(), 280);
      } else {
        setActiveRing(idx + 1);
      }
    } else {
      finishedRef.current = true;
      soundEngine.playReject();
      onFailRef.current(`Ring ${idx + 1} missed the green alignment notch (${Math.round(distFromTop)}° off).`);
    }
  }, [totalRings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        lockActiveRing();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lockActiveRing]);

  const ringRadii = [98, 68, 40];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-mono">
        <span className="text-[#9FB0C8]">
          ACTIVE RING <strong className="text-[#FCD34D]">{Math.min(activeRing + 1, totalRings)} / {totalRings}</strong>
        </span>
        <span className="text-[#00FF9D] font-bold">TARGET: 12 O&apos;CLOCK GREEN NOTCH</span>
      </div>

      <div className="flex justify-center py-2">
        <svg
          viewBox="0 0 240 240"
          className="w-[230px] h-[230px] rounded-full bg-[#050A14] border border-white/12 shadow-[inset_0_0_32px_rgba(0,240,255,0.12)]"
        >
          {/* Top green target wedge */}
          <path
            d="M 120 120 L 92 14 A 110 110 0 0 1 148 14 Z"
            fill="rgba(0,255,157,0.14)"
            stroke="rgba(0,255,157,0.55)"
            strokeWidth="1.5"
          />
          <line x1="120" y1="8" x2="120" y2="28" stroke="#00FF9D" strokeWidth="3" strokeLinecap="round" />

          {ringRadii.map((r, i) => {
            const isLocked = lockedAngles[i] !== null;
            const isActive = activeRing === i && !isLocked;
            const deg = lockedAngles[i] ?? displayAngles[i] ?? 0;
            const rad = ((deg - 90) * Math.PI) / 180;
            const px = 120 + Math.cos(rad) * r;
            const py = 120 + Math.sin(rad) * r;

            return (
              <g key={r}>
                <circle
                  cx="120"
                  cy="120"
                  r={r}
                  fill="none"
                  stroke={isLocked ? '#00FF9D' : isActive ? '#00F0FF' : 'rgba(148,163,184,0.28)'}
                  strokeWidth={isActive ? 5 : 3.5}
                  strokeDasharray={isLocked ? undefined : '10 6'}
                />
                <circle
                  cx={px}
                  cy={py}
                  r={isActive ? 9 : 7}
                  fill={isLocked ? '#00FF9D' : isActive ? '#FCD34D' : '#64748B'}
                  stroke="#040812"
                  strokeWidth="2"
                />
              </g>
            );
          })}

          <circle cx="120" cy="120" r="14" fill="#0B1628" stroke="#00F0FF" strokeWidth="2" />
        </svg>
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={lockActiveRing}
          className="px-7 py-2.5 rounded-xl bg-[#00F0FF] hover:bg-[#38F5FF] text-[#040914] font-display font-extrabold text-sm tracking-wide cursor-pointer shadow-[0_0_24px_rgba(0,240,255,0.3)]"
        >
          Lock Ring {Math.min(activeRing + 1, totalRings)} (Space)
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * MOCK MINIGAME 6: EMP CORE INTERCEPTOR (CLICK/TAP RADAR DEFENSE)
 * ========================================================================== */
function EmpCoreInterceptorEngine({ gate, onSuccess, onFail }: EngineProps) {
  const surviveSeconds = gate.surviveSeconds ?? 12;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [timeLeft, setTimeLeft] = useState(surviveSeconds);
  const [shieldHp, setShieldHp] = useState(3);
  const [zappedCount, setZappedCount] = useState(0);

  const onSuccessRef = useRef(onSuccess);
  const onFailRef = useRef(onFail);
  onSuccessRef.current = onSuccess;
  onFailRef.current = onFail;

  interface ThreatDrone {
    id: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
  }

  interface ZapBeam {
    x: number;
    y: number;
    ttl: number;
  }

  const stateRef = useRef<{
    drones: ThreatDrone[];
    beams: ZapBeam[];
    hp: number;
    zapped: number;
    nextId: number;
    spawnCooldown: number;
    elapsed: number;
    done: boolean;
  }>({
    drones: [],
    beams: [],
    hp: 3,
    zapped: 0,
    nextId: 1,
    spawnCooldown: 0.4,
    elapsed: 0,
    done: false,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const coreR = 26;
    const speedMult = gate.speedMultiplier || 1;

    let rafId = 0;
    let lastTs = performance.now();

    const spawnDrone = () => {
      const s = stateRef.current;
      const edge = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      if (edge === 0) {
        x = Math.random() * W;
        y = -14;
      } else if (edge === 1) {
        x = W + 14;
        y = Math.random() * H;
      } else if (edge === 2) {
        x = Math.random() * W;
        y = H + 14;
      } else {
        x = -14;
        y = Math.random() * H;
      }
      const dx = cx - x;
      const dy = cy - y;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = (62 + Math.random() * 28) * speedMult;
      s.drones.push({
        id: s.nextId++,
        x,
        y,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        r: 16,
      });
    };

    const tick = (now: number) => {
      const s = stateRef.current;
      if (s.done) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      s.elapsed += dt;
      const remaining = Math.max(0, surviveSeconds - s.elapsed);
      setTimeLeft(Math.ceil(remaining));

      if (remaining <= 0) {
        s.done = true;
        soundEngine.playSuccess();
        onSuccessRef.current();
        return;
      }

      s.spawnCooldown -= dt;
      if (s.spawnCooldown <= 0) {
        spawnDrone();
        s.spawnCooldown = Math.max(0.68, 1.08 - s.elapsed * 0.025);
      }

      const alive: ThreatDrone[] = [];
      for (const d of s.drones) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        const distToCore = Math.hypot(d.x - cx, d.y - cy);
        if (distToCore <= coreR + d.r - 4) {
          s.hp -= 1;
          setShieldHp(Math.max(0, s.hp));
          soundEngine.playReject();
          if (s.hp <= 0) {
            s.done = true;
            onFailRef.current('EMP drones breached the Mock Core shield!');
            return;
          }
        } else {
          alive.push(d);
        }
      }
      s.drones = alive;

      s.beams = s.beams
        .map((b) => ({ ...b, ttl: b.ttl - dt }))
        .filter((b) => b.ttl > 0);

      // Draw radar arena
      ctx.fillStyle = '#050A14';
      ctx.fillRect(0, 0, W, H);

      // Concentric radar rings
      ctx.strokeStyle = 'rgba(0,240,255,0.12)';
      ctx.lineWidth = 1;
      for (const r of [55, 105, 160]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Crosshairs
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, H);
      ctx.moveTo(0, cy);
      ctx.lineTo(W, cy);
      ctx.stroke();

      // Interceptor beams
      for (const b of s.beams) {
        const alpha = Math.max(0, Math.min(1, b.ttl / 0.2));
        ctx.strokeStyle = `rgba(0,240,255,${alpha})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.fillStyle = `rgba(0,255,157,${alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, Math.max(2, 18 * (1 - alpha) + 4), 0, Math.PI * 2);
        ctx.fill();
      }

      // Central core
      ctx.fillStyle = s.hp >= 2 ? 'rgba(0,240,255,0.22)' : 'rgba(255,184,0,0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = s.hp >= 2 ? '#00F0FF' : '#FFB800';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CORE', cx, cy);

      // EMP threat drones
      for (const d of s.drones) {
        ctx.fillStyle = 'rgba(255,42,95,0.28)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r + 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FF2A5F';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#FFD1DC';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 9px monospace';
        ctx.fillText('EMP', d.x, d.y);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [gate.speedMultiplier, surviveSeconds]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.done) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;

    let hitIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < s.drones.length; i++) {
      const d = s.drones[i];
      const dist = Math.hypot(d.x - px, d.y - py);
      if (dist <= d.r + 16 && dist < bestDist) {
        bestDist = dist;
        hitIdx = i;
      }
    }

    if (hitIdx >= 0) {
      const [target] = s.drones.splice(hitIdx, 1);
      s.beams.push({ x: target.x, y: target.y, ttl: 0.22 });
      s.zapped += 1;
      setZappedCount(s.zapped);
      soundEngine.playInteract();
    } else {
      s.beams.push({ x: px, y: py, ttl: 0.14 });
      soundEngine.playUiClick();
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs font-mono">
        <span className="text-[#9FB0C8]">
          SHIELD INTEGRITY <strong className={shieldHp > 1 ? 'text-[#00FF9D]' : 'text-[#FF5C85]'}>{shieldHp} / 3</strong>
        </span>
        <span className="text-[#00F0FF] font-bold">NEUTRALIZED: {zappedCount}</span>
        <span className="text-[#FCD34D] font-bold">TIME LEFT: {timeLeft}s</span>
      </div>

      <div className="rounded-xl overflow-hidden border border-white/15 bg-[#050A14]">
        <canvas
          ref={canvasRef}
          width={560}
          height={270}
          onPointerDown={handleCanvasPointerDown}
          className="w-full h-[250px] sm:h-[270px] block cursor-crosshair touch-none"
        />
      </div>

      <p className="text-xs text-[#9FB0C8]">
        Click or tap incoming <strong className="text-[#FF6B8E]">red EMP drones</strong> to zap them before they strike the central Core.
      </p>
    </div>
  );
}

/* ============================================================================
 * MAIN GATE-BREAKER MODAL HOST
 * ========================================================================== */
export function GateBreakerModal() {
  const gate = useGameStore((s) => s.activeGateMinigame);
  const closeGateMinigame = useGameStore((s) => s.closeGateMinigame);
  const completeGateMinigame = useGameStore((s) => s.completeGateMinigame);
  const advanceChapter = useGameStore((s) => s.advanceChapter);

  const [phase, setPhase] = useState<ModalPhase>('BRIEFING');
  const [attempts, setAttempts] = useState(1);
  const [failReason, setFailReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmMarkIncorrect, setConfirmMarkIncorrect] = useState(false);
  const [markedIncorrect, setMarkedIncorrect] = useState(false);
  const [reward, setReward] = useState<{ bonusPoints: number; batteryBoostPct: number } | null>(null);
  const [runNonce, setRunNonce] = useState(0);

  const gateIdRef = useRef<string | null>(gate?.id ?? null);
  const attemptsRef = useRef(attempts);
  const submittingRef = useRef(false);
  gateIdRef.current = gate?.id ?? null;
  attemptsRef.current = attempts;

  useEffect(() => {
    setPhase('BRIEFING');
    setAttempts(1);
    setFailReason('');
    setSubmitting(false);
    setConfirmMarkIncorrect(false);
    setMarkedIncorrect(false);
    submittingRef.current = false;
    setReward(null);
    setRunNonce((n) => n + 1);
  }, [gate?.id]);

  const handleEngineSuccess = useCallback(async () => {
    const activeGateId = gateIdRef.current;
    if (!activeGateId || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await completeGateMinigame(activeGateId, attemptsRef.current, false);
      if (res) {
        setMarkedIncorrect(false);
        setConfirmMarkIncorrect(false);
        setReward({ bonusPoints: res.bonusPoints, batteryBoostPct: res.batteryBoostPct });
        setPhase('CLEARED');
      } else {
        setFailReason('Could not sync gate breach with server. Please try again.');
        setPhase('FAILED');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [completeGateMinigame]);

  const handleMarkIncorrect = useCallback(async () => {
    const activeGateId = gateIdRef.current;
    if (!activeGateId || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await completeGateMinigame(activeGateId, attemptsRef.current, true);
      if (res) {
        setMarkedIncorrect(true);
        setConfirmMarkIncorrect(false);
        setReward({ bonusPoints: res.bonusPoints, batteryBoostPct: res.batteryBoostPct });
        setPhase('CLEARED');
      } else {
        setFailReason('Could not record gate bypass with server. Please retry.');
        setPhase('FAILED');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [completeGateMinigame]);

  const handleEngineFail = useCallback((reason: string) => {
    setFailReason(reason);
    setConfirmMarkIncorrect(false);
    setPhase('FAILED');
  }, []);

  const handleRetry = useCallback(() => {
    setAttempts((a) => a + 1);
    setFailReason('');
    setConfirmMarkIncorrect(false);
    setRunNonce((n) => n + 1);
    setPhase('PLAYING');
  }, []);

  if (!gate) return null;

  const isMock = gate.mode === 'MOCK';

  const handleProceedAfterClear = async () => {
    const targetChapter = gate.targetChapter;
    closeGateMinigame();
    if (gate.mode === 'REAL' && targetChapter) {
      await advanceChapter(targetChapter);
    }
  };

  const MinigameIcon =
    gate.minigameType === 'REACTOR_STABILIZER'
      ? Zap
      : gate.minigameType === 'KEYCARD_FREQUENCY'
        ? Radio
        : gate.minigameType === 'NEURAL_GRID_MEMORY'
          ? Grid3X3
          : gate.minigameType === 'QUANTUM_RING_ALIGN'
            ? Compass
            : gate.minigameType === 'EMP_CORE_INTERCEPTOR'
              ? Crosshair
              : Shield;

  const renderMarkIncorrectControl = () => (
    <div className="flex flex-wrap items-center gap-2">
      {!confirmMarkIncorrect ? (
        <button
          type="button"
          disabled={submitting}
          onClick={() => setConfirmMarkIncorrect(true)}
          className="px-3.5 py-2 rounded-xl bg-[#FFB800]/[0.08] border border-[#FFB800]/45 text-[#FDE68A] hover:bg-[#FFB800]/[0.16] hover:border-[#FFB800]/80 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50"
        >
          Mark Incorrect &amp; Unlock Gate (0 Bonus Pts)
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={handleMarkIncorrect}
            className="px-3.5 py-2 rounded-xl bg-[#FFB800] hover:bg-[#FFC933] text-[#05080F] text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Logging...' : 'Confirm Incorrect & Unlock'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => setConfirmMarkIncorrect(false)}
            className="px-3 py-2 rounded-xl border border-white/15 text-[#C8D6E8] hover:text-white hover:bg-white/[0.06] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#02050B]/88 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={gate.title}
    >
      <div className="relative w-full max-w-2xl chrono-glass rounded-2xl border border-white/[0.14] shadow-[0_32px_90px_rgba(0,0,0,0.92)] overflow-hidden">
        {/* Top Accent Line */}
        <div
          className={`h-1 w-full ${
            phase === 'CLEARED'
              ? markedIncorrect
                ? 'bg-[#FFB800]'
                : 'bg-[#00FF9D]'
              : phase === 'FAILED'
                ? 'bg-[#FF2A5F]'
                : isMock
                  ? 'bg-[#FFB800]'
                  : 'bg-[#00F0FF]'
          }`}
        />

        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.08] bg-[#04070E]/90 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                isMock
                  ? 'bg-[#FFB800]/12 border-[#FFB800]/45 text-[#FCD34D]'
                  : 'bg-[#00F0FF]/12 border-[#00F0FF]/45 text-[#00F0FF]'
              }`}
            >
              <MinigameIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-mono text-[#9FB0C8]">
                <span className={isMock ? 'text-[#FCD34D] font-bold' : 'text-[#00F0FF] font-bold'}>
                  Gate-Breaker
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{gate.subtitle}</span>
              </div>
              <h2 className="font-display text-xl font-bold text-white truncate mt-0.5">
                {gate.title}
              </h2>
            </div>
          </div>

          {phase !== 'CLEARED' && (
            <button
              type="button"
              onClick={closeGateMinigame}
              className="p-2 rounded-xl text-[#9FB0C8] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer"
              aria-label="Close gate minigame"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {phase === 'BRIEFING' && (
            <div className="space-y-5">
              <p className="text-base text-[#E6EEF8] leading-relaxed font-medium">
                {gate.briefing}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-[#070D19] border border-white/10 p-4 space-y-1">
                  <div className="flex items-center gap-2 text-[#00FF9D] font-mono text-xs font-bold">
                    <Sparkles className="w-4 h-4" />
                    <span>Clean Clear Reward</span>
                  </div>
                  <p className="text-[#DCE7F7] font-mono tabular-nums">
                    +{GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_POINTS} Bonus Pts · +{GATE_REWARD_CONFIG.CLEAN_FIRST_TRY_BATTERY_PCT}% Battery
                  </p>
                </div>
                <div className="rounded-xl bg-[#070D19] border border-white/10 p-4 space-y-1">
                  <div className="flex items-center gap-2 text-[#00F0FF] font-mono text-xs font-bold">
                    <BatteryCharging className="w-4 h-4" />
                    <span>Controls</span>
                  </div>
                  <p className="text-[#C8D6E8] text-xs leading-relaxed">
                    {gate.controlsHint}
                  </p>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playInteract();
                    setPhase('PLAYING');
                  }}
                  className="px-7 py-3 rounded-xl bg-[#00F0FF] hover:bg-[#38F5FF] text-[#050810] font-display font-extrabold text-sm tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start Breach
                </button>
              </div>
            </div>
          )}

          {phase === 'PLAYING' && (
            <div className="space-y-5">
              <div key={runNonce}>
                {gate.minigameType === 'REACTOR_STABILIZER' && (
                  <ReactorStabilizerEngine
                    gate={gate}
                    onSuccess={handleEngineSuccess}
                    onFail={handleEngineFail}
                  />
                )}
                {gate.minigameType === 'KEYCARD_FREQUENCY' && (
                  <KeycardFrequencyEngine
                    gate={gate}
                    onSuccess={handleEngineSuccess}
                    onFail={handleEngineFail}
                  />
                )}
                {gate.minigameType === 'LASER_SHIELD_DODGE' && (
                  <LaserShieldDodgeEngine
                    gate={gate}
                    onSuccess={handleEngineSuccess}
                    onFail={handleEngineFail}
                  />
                )}
                {gate.minigameType === 'NEURAL_GRID_MEMORY' && (
                  <NeuralGridMemoryEngine
                    gate={gate}
                    onSuccess={handleEngineSuccess}
                    onFail={handleEngineFail}
                  />
                )}
                {gate.minigameType === 'QUANTUM_RING_ALIGN' && (
                  <QuantumRingAlignEngine
                    gate={gate}
                    onSuccess={handleEngineSuccess}
                    onFail={handleEngineFail}
                  />
                )}
                {gate.minigameType === 'EMP_CORE_INTERCEPTOR' && (
                  <EmpCoreInterceptorEngine
                    gate={gate}
                    onSuccess={handleEngineSuccess}
                    onFail={handleEngineFail}
                  />
                )}
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#8E9EB5]">
                  Unable to finish? Log as Incorrect to unlock the gate with 0 bonus points.
                </span>
                {renderMarkIncorrectControl()}
              </div>
            </div>
          )}

          {phase === 'FAILED' && (
            <div className="space-y-5">
              <div className="rounded-xl bg-[#FF2A5F]/12 border border-[#FF2A5F]/50 p-4 flex items-start gap-3">
                <XCircle className="w-5 h-5 text-[#FF5C85] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">Gate Breach Interrupted</p>
                  <p className="text-sm text-[#FFD5E0]">{failReason}</p>
                </div>
              </div>

              <p className="text-xs font-mono text-[#9FB0C8]">
                Retry clear awards +{GATE_REWARD_CONFIG.RETRY_CLEAR_POINTS} Bonus Pts &amp; +{GATE_REWARD_CONFIG.RETRY_CLEAR_BATTERY_PCT}% Battery, or log as Incorrect to open the gate with 0 Bonus Pts (+{GATE_REWARD_CONFIG.OVERRIDE_BATTERY_PCT}% Battery).
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3">
                {renderMarkIncorrectControl()}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRetry}
                  className="px-6 py-2.5 rounded-xl bg-[#00F0FF] hover:bg-[#38F5FF] text-[#050810] font-display font-extrabold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          )}

          {phase === 'CLEARED' && (
            <div className="space-y-5">
              <div
                className={`rounded-xl p-5 flex items-start gap-3.5 border ${
                  markedIncorrect
                    ? 'bg-[#FFB800]/12 border-[#FFB800]/55'
                    : 'bg-[#00FF9D]/12 border-[#00FF9D]/55'
                }`}
              >
                <CheckCircle2
                  className={`w-6 h-6 shrink-0 mt-0.5 ${
                    markedIncorrect ? 'text-[#FCD34D]' : 'text-[#00FF9D]'
                  }`}
                />
                <div className="space-y-1.5">
                  <p className="font-display text-lg font-bold text-white">
                    {markedIncorrect ? 'Gate Marked Incorrect & Unlocked' : 'Bulkhead Gate Breached!'}
                  </p>
                  <p
                    className={`text-sm font-mono tabular-nums ${
                      markedIncorrect ? 'text-[#FEF3C7]' : 'text-[#D8FFF0]'
                    }`}
                  >
                    {reward && reward.bonusPoints > 0
                      ? `+${reward.bonusPoints} Bonus Points · +${reward.batteryBoostPct}% System Battery Recharged`
                      : `0 Bonus Points · +${reward?.batteryBoostPct ?? GATE_REWARD_CONFIG.OVERRIDE_BATTERY_PCT}% System Battery Recharged`}
                  </p>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleProceedAfterClear}
                  className="px-7 py-3 rounded-xl bg-[#00FF9D] hover:bg-[#34FFB2] text-[#04100B] font-display font-extrabold text-sm tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
