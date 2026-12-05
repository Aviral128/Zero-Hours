import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  CreditCard,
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

  const setupRound = useCallback(
    (nextRound: number) => {
      const width = Math.max(0.13, 0.25 - (nextRound - 1) * 0.032);
      const start = 0.16 + Math.random() * (0.68 - width);
      const nextZone = { start, width };
      zoneRef.current = nextZone;
      roundRef.current = nextRound;
      setZone(nextZone);
      setRound(nextRound);
    },
    [],
  );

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
        window.setTimeout(() => onSuccess(), 260);
      } else {
        const nextRound = roundRef.current + 1;
        setupRound(nextRound);
        window.setTimeout(() => setFlash(null), 220);
      }
    } else {
      lockedRef.current = true;
      soundEngine.playReject();
      setFlash('MISS');
      window.setTimeout(() => {
        onFail('Missed the green containment lock window.');
      }, 280);
    }
  }, [onFail, onSuccess, setupRound, totalRounds]);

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

  useEffect(() => {
    userFreqRef.current = userFreq;
  }, [userFreq]);

  useEffect(() => {
    userAmpRef.current = userAmp;
  }, [userAmp]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (stage !== 'SWIPE') return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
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
    if (!draggingRef.current || stage !== 'SWIPE') return;
    draggingRef.current = false;
    const elapsed = performance.now() - swipeStartMsRef.current;

    if (maxProgressRef.current < 0.88) {
      soundEngine.playReject();
      setCardProgress(0);
      setSwipeTone('WARN');
      setSwipeStatus('Incomplete read — drag all the way to the right end.');
      return;
    }

    if (elapsed < 220) {
      soundEngine.playReject();
      setCardProgress(0);
      setSwipeTone('WARN');
      setSwipeStatus('Too fast! Swipe at a smooth, steady speed.');
      setSwipeErrors((n) => {
        if (n + 1 >= 4) onFail('Magnetic card reader rejected repeated rapid swipes.');
        return n + 1;
      });
      return;
    }

    if (elapsed > 1450) {
      soundEngine.playReject();
      setCardProgress(0);
      setSwipeTone('WARN');
      setSwipeStatus('Too slow! Swipe briskly in one motion.');
      setSwipeErrors((n) => {
        if (n + 1 >= 4) onFail('Magnetic card reader timed out during swipe.');
        return n + 1;
      });
      return;
    }

    soundEngine.playSuccess();
    setCardProgress(1);
    setSwipeTone('OK');
    setSwipeStatus('Keycard accepted! Initializing frequency alignment...');
    window.setTimeout(() => {
      setStage('FREQ');
    }, 450);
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
    let lockAccum = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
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
      setSyncPct(match);

      // Target sine wave (dashed cyan)
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.78)';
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
      const isAligned = match >= 92;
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

      if (isAligned && !doneRef.current) {
        lockAccum += dt;
        setHoldSec(Math.min(0.65, lockAccum));
        if (lockAccum >= 0.65) {
          doneRef.current = true;
          soundEngine.playOverdriveIgnite();
          onSuccess();
          return;
        }
      } else {
        lockAccum = Math.max(0, lockAccum - dt * 1.5);
        setHoldSec(lockAccum);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [onSuccess, stage]);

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
              if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                soundEngine.playSuccess();
                setCardProgress(1);
                setSwipeTone('OK');
                setSwipeStatus('Keycard accepted! Initializing frequency alignment...');
                window.setTimeout(() => setStage('FREQ'), 400);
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

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-xs font-mono text-[#9FB0C8] tabular-nums">
        <span>Step 2 of 2 · Match the Cyan Signal Wave</span>
        <span className={syncPct >= 92 ? 'text-[#00FF9D] font-bold' : 'text-[#FFB800]'}>
          Signal Lock: {syncPct}% {syncPct >= 92 ? `(${Math.round((holdSec / 0.65) * 100)}%)` : ''}
        </span>
      </div>

      <div className="rounded-xl overflow-hidden bg-[#050912] border border-white/15">
        <canvas ref={waveCanvasRef} width={560} height={150} className="w-full h-[150px] block" />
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
            step={0.02}
            value={userAmp}
            onChange={(e) => setUserAmp(Number(e.target.value))}
            className="w-full accent-[#00F0FF] cursor-pointer"
          />
        </label>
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
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      elapsed += dt;
      invuln = Math.max(0, invuln - dt);

      const remaining = Math.max(0, surviveTarget - elapsed);
      setTimeLeft(remaining);
      if (remaining <= 0) {
        finished = true;
        soundEngine.playSuccess();
        onSuccess();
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
          onFail(reason);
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
  }, [gate.speedMultiplier, onFail, onSuccess, surviveTarget]);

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
  const [reward, setReward] = useState<{ bonusPoints: number; batteryBoostPct: number } | null>(null);
  const [runNonce, setRunNonce] = useState(0);

  useEffect(() => {
    setPhase('BRIEFING');
    setAttempts(1);
    setFailReason('');
    setSubmitting(false);
    setReward(null);
    setRunNonce((n) => n + 1);
  }, [gate?.id]);

  if (!gate) return null;

  const isMock = gate.mode === 'MOCK';

  const handleEngineSuccess = async () => {
    setSubmitting(true);
    const res = await completeGateMinigame(gate.id, attempts, false);
    setSubmitting(false);
    if (res) {
      setReward({ bonusPoints: res.bonusPoints, batteryBoostPct: res.batteryBoostPct });
      setPhase('CLEARED');
    } else {
      setFailReason('Could not sync gate breach with server. Please try again.');
      setPhase('FAILED');
    }
  };

  const handleManualOverride = async () => {
    setSubmitting(true);
    const res = await completeGateMinigame(gate.id, attempts, true);
    setSubmitting(false);
    if (res) {
      setReward({ bonusPoints: res.bonusPoints, batteryBoostPct: res.batteryBoostPct });
      setPhase('CLEARED');
    }
  };

  const handleEngineFail = (reason: string) => {
    setFailReason(reason);
    setPhase('FAILED');
  };

  const handleRetry = () => {
    setAttempts((a) => a + 1);
    setFailReason('');
    setRunNonce((n) => n + 1);
    setPhase('PLAYING');
  };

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
        : Shield;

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
              ? 'bg-[#00FF9D]'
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

              <div className="flex flex-wrap items-center justify-between gap-3">
                {attempts >= 2 ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleManualOverride}
                    className="px-4 py-2.5 rounded-xl bg-[#FFB800]/12 border border-[#FFB800]/50 text-[#FDE68A] hover:bg-[#FFB800]/20 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Manual Gate Override (+{GATE_REWARD_CONFIG.OVERRIDE_BATTERY_PCT}% Battery)
                  </button>
                ) : (
                  <span className="text-xs font-mono text-[#9FB0C8]">
                    Retry clear awards +{GATE_REWARD_CONFIG.RETRY_CLEAR_POINTS} Bonus Pts &amp; +{GATE_REWARD_CONFIG.RETRY_CLEAR_BATTERY_PCT}% Battery
                  </span>
                )}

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
              <div className="rounded-xl bg-[#00FF9D]/12 border border-[#00FF9D]/55 p-5 flex items-start gap-3.5">
                <CheckCircle2 className="w-6 h-6 text-[#00FF9D] shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p className="font-display text-lg font-bold text-white">
                    Bulkhead Gate Breached!
                  </p>
                  <p className="text-sm text-[#D8FFF0] font-mono tabular-nums">
                    {reward && reward.bonusPoints > 0
                      ? `+${reward.bonusPoints} Bonus Points · +${reward.batteryBoostPct}% System Battery Recharged`
                      : `Gate Unlocked · +${reward?.batteryBoostPct ?? 10}% System Battery Recharged`}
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
