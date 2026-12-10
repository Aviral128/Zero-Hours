import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Flame,
  Mountain,
  Play,
  RotateCcw,
  Shield,
  Snowflake,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  INITIAL_RIVALS,
  SUMMIT_TARGET_METERS,
  computePeakRushGrade,
  generatePeakRushChallenge,
  getStreakMultiplier,
  type BitGateChallenge,
  type FrequencySnapChallenge,
  type HexPathChallenge,
  type NeuralFlashChallenge,
  type PeakBreachKind,
  type PeakRushChallenge,
  type PeakRushMode,
  type QuantumSnapChallenge,
  type RivalClimber,
} from './peakRushChallenges.ts';
import { soundEngine } from '../../audio/soundEngine.ts';
import { useGameStore } from '../../store/gameStore.ts';

type PeakPhase = 'LOBBY' | 'PLAYING' | 'SUMMARY';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
}

interface FloatingCallout {
  id: string;
  text: string;
  subtext?: string;
  color: string;
}

/* ============================================================================
 * 60FPS FULL-SCREEN KINETIC BACKGROUND & BURST VFX CANVAS
 * ========================================================================== */
interface PeakCanvasHandle {
  burst: (color: string, count?: number, ring?: boolean) => void;
}

function PeakRushCanvas({
  overdrive,
  frozen,
  altitude,
  stormAltitude,
  reducedMotion,
  handleRef,
}: {
  overdrive: boolean;
  frozen: boolean;
  altitude: number;
  stormAltitude: number;
  reducedMotion: boolean;
  handleRef: React.MutableRefObject<PeakCanvasHandle | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const wavesRef = useRef<Shockwave[]>([]);
  const stateRef = useRef({ overdrive, frozen, altitude, stormAltitude });
  stateRef.current = { overdrive, frozen, altitude, stormAltitude };

  useEffect(() => {
    handleRef.current = {
      burst: (color: string, count = 42, ring = true) => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const cx = w * 0.56;
        const cy = h * 0.5;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 120 + Math.random() * 440;
          particlesRef.current.push({
            x: cx + (Math.random() - 0.5) * 80,
            y: cy + (Math.random() - 0.5) * 60,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 60,
            r: 1.8 + Math.random() * 3.2,
            color,
            life: 0,
            maxLife: 0.45 + Math.random() * 0.45,
          });
        }
        if (ring) {
          wavesRef.current.push({
            x: cx,
            y: cy,
            radius: 26,
            maxRadius: Math.min(w, h) * 0.48,
            color,
            alpha: 0.85,
          });
        }
      },
    };
    return () => {
      handleRef.current = null;
    };
  }, [handleRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stars = Array.from({ length: 85 }, (_, i) => ({
      x: ((i * 197) % 1000) / 1000,
      y: ((i * 419) % 1000) / 1000,
      len: 14 + (i % 5) * 14,
      speed: 0.14 + (i % 6) * 0.07,
      tone: i % 4 === 0 ? '#00F0FF' : i % 7 === 0 ? '#FBBF24' : '#7DD3FC',
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const st = stateRef.current;

      ctx.clearRect(0, 0, w, h);

      // Deep space-spire vertical gradient
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (st.frozen) {
        bg.addColorStop(0, '#020B18');
        bg.addColorStop(0.55, '#041428');
        bg.addColorStop(1, '#061D36');
      } else if (st.overdrive) {
        bg.addColorStop(0, '#090314');
        bg.addColorStop(0.55, '#060918');
        bg.addColorStop(1, '#1A0814');
      } else {
        bg.addColorStop(0, '#02040A');
        bg.addColorStop(0.6, '#050A14');
        bg.addColorStop(1, '#10070D');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Parallax hexagonal spire ribs
      const scrollY = (st.altitude * 2.2) % 64;
      ctx.strokeStyle = st.overdrive
        ? 'rgba(255, 184, 0, 0.08)'
        : st.frozen
          ? 'rgba(56, 189, 248, 0.1)'
          : 'rgba(0, 240, 255, 0.06)';
      ctx.lineWidth = 1;
      for (let y = -64 + scrollY; y < h + 64; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Vertical speedlines / starfield streaming downward as you climb
      const speedMul = reducedMotion ? 0.15 : st.overdrive ? 4.4 : 1.35;
      for (const s of stars) {
        s.y = (s.y + dt * s.speed * speedMul) % 1;
        const px = s.x * w;
        const py = s.y * h;
        const streakLen = st.overdrive ? s.len * 2.8 : s.len * 0.7;
        ctx.strokeStyle = st.overdrive ? (Math.random() > 0.5 ? '#FFB800' : '#00F0FF') : s.tone;
        ctx.globalAlpha = st.overdrive ? 0.42 : 0.22;
        ctx.lineWidth = st.overdrive ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - streakLen);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Rising Zero-Hour Storm plasma glow at bottom edge (grows taller when storm is close)
      const gap = Math.max(0, st.altitude - st.stormAltitude);
      const dangerRatio = Math.max(0, Math.min(1, 1 - gap / 160));
      const stormHeight = 56 + dangerRatio * 135;
      const stormGrad = ctx.createLinearGradient(0, h - stormHeight, 0, h);
      stormGrad.addColorStop(0, 'rgba(255, 42, 95, 0)');
      stormGrad.addColorStop(
        0.55,
        st.frozen ? 'rgba(56, 189, 248, 0.14)' : `rgba(255, 42, 95, ${(0.12 + dangerRatio * 0.28).toFixed(3)})`
      );
      stormGrad.addColorStop(
        1,
        st.frozen ? 'rgba(56, 189, 248, 0.34)' : `rgba(255, 42, 95, ${(0.34 + dangerRatio * 0.42).toFixed(3)})`
      );
      ctx.fillStyle = stormGrad;
      ctx.fillRect(0, h - stormHeight, w, stormHeight);

      // Shockwave rings
      for (let i = wavesRef.current.length - 1; i >= 0; i--) {
        const wave = wavesRef.current[i];
        wave.radius += dt * 780;
        wave.alpha -= dt * 1.65;
        if (wave.alpha <= 0 || wave.radius >= wave.maxRadius) {
          wavesRef.current.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = wave.color;
        ctx.globalAlpha = Math.max(0, wave.alpha);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Burst particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        const alpha = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />;
}

/* ============================================================================
 * SUB-MINIGAME 1: PRAGMATA HEX-PATH BREACH (4x4 Circuit Routing)
 * ========================================================================== */
function HexPathWidget({
  challenge,
  onResolve,
}: {
  challenge: HexPathChallenge;
  onResolve: (success: boolean, bonusLabel?: string) => void;
}) {
  const [path, setPath] = useState<number[]>([challenge.startIndex]);

  useEffect(() => {
    setPath([challenge.startIndex]);
  }, [challenge.id, challenge.startIndex]);

  const blockedSet = useMemo(() => new Set(challenge.blockedIndices), [challenge.blockedIndices]);
  const relaySet = useMemo(() => new Set(challenge.relayIndices), [challenge.relayIndices]);

  const isAdjacent = (a: number, b: number) => {
    const ar = Math.floor(a / 4);
    const ac = a % 4;
    const br = Math.floor(b / 4);
    const bc = b % 4;
    return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
  };

  const handleCellClick = (idx: number) => {
    if (blockedSet.has(idx)) {
      soundEngine.playReject();
      onResolve(false);
      return;
    }
    const last = path[path.length - 1];
    if (idx === last && path.length > 1) {
      soundEngine.playUiClick();
      setPath((p) => p.slice(0, -1));
      return;
    }
    const existingPos = path.indexOf(idx);
    if (existingPos >= 0) {
      soundEngine.playUiClick();
      setPath((p) => p.slice(0, existingPos + 1));
      return;
    }
    if (!isAdjacent(last, idx)) return;

    soundEngine.playUiClick();
    const nextPath = [...path, idx];
    setPath(nextPath);

    if (idx === challenge.coreIndex) {
      const hitAllRelays = challenge.relayIndices.every((r) => nextPath.includes(r));
      if (hitAllRelays) {
        onResolve(true, 'CIRCUIT BREACHED');
      } else {
        onResolve(false);
      }
    }
  };

  const head = path[path.length - 1];
  const relaysHit = challenge.relayIndices.filter((r) => path.includes(r)).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-mono text-[#A9BCD4]">
        <span>{challenge.instruction}</span>
        <span className="text-[#FCD34D] shrink-0 ml-2">
          Relays {relaysHit}/{challenge.relayIndices.length}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-2.5 max-w-sm mx-auto">
        {Array.from({ length: 16 }, (_, idx) => {
          const inPath = path.includes(idx);
          const isHead = head === idx;
          const isStart = idx === challenge.startIndex;
          const isCore = idx === challenge.coreIndex;
          const isRelay = relaySet.has(idx);
          const isBlocked = blockedSet.has(idx);
          const canStep = !isBlocked && !inPath && isAdjacent(head, idx);

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCellClick(idx)}
              className={`h-16 sm:h-[72px] rounded-xl border font-mono text-xs font-bold transition-all flex flex-col items-center justify-center relative ${
                isBlocked
                  ? 'bg-[#22070F] border-[#FF2A5F]/65 text-[#FF5C85] cursor-pointer hover:bg-[#330A16]'
                  : isCore
                    ? inPath
                      ? 'bg-[#00FF9D] border-[#00FF9D] text-[#02080A] shadow-[0_0_24px_rgba(0,255,157,0.65)] scale-[1.04]'
                      : canStep
                        ? 'bg-[#00FF9D]/20 border-[#00FF9D] text-[#00FF9D] shadow-[0_0_20px_rgba(0,255,157,0.35)] hover:scale-[1.04]'
                        : 'bg-[#061812] border-[#00FF9D]/55 text-[#00FF9D]'
                    : isStart
                      ? 'bg-[#00F0FF] border-[#00F0FF] text-[#02080D] shadow-[0_0_20px_rgba(0,240,255,0.5)]'
                      : inPath
                        ? isHead
                          ? 'bg-[#00F0FF]/85 border-white text-[#02080D] shadow-[0_0_22px_rgba(0,240,255,0.65)] scale-[1.03]'
                          : 'bg-[#00F0FF]/35 border-[#00F0FF] text-white'
                        : isRelay
                          ? canStep
                            ? 'bg-[#F59E0B]/30 border-[#FCD34D] text-[#FCD34D] shadow-[0_0_18px_rgba(251,191,36,0.4)] hover:scale-[1.04]'
                            : 'bg-[#1D1405] border-[#F59E0B]/65 text-[#FCD34D]'
                          : canStep
                            ? 'bg-[#0D1A2B] border-[#00F0FF]/70 text-[#9AEFFF] hover:bg-[#00F0FF]/20 hover:scale-[1.03]'
                            : 'bg-[#070B14] border-white/10 text-slate-600'
              }`}
            >
              <span>
                {isBlocked
                  ? 'WALL'
                  : isStart
                    ? 'START'
                    : isCore
                      ? 'CORE'
                      : isRelay
                        ? 'RELAY'
                        : inPath
                          ? `#${path.indexOf(idx)}`
                          : canStep
                            ? '•'
                            : ''}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setPath([challenge.startIndex])}
          className="px-3.5 py-1.5 rounded-lg bg-white/5 border border-white/15 text-xs font-mono text-slate-300 hover:text-white"
        >
          Reset Circuit
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * SUB-MINIGAME 2: SIGNAL FREQUENCY SNAP (Reflex Phase Lock)
 * ========================================================================== */
function FrequencySnapWidget({
  challenge,
  frozen,
  onResolve,
}: {
  challenge: FrequencySnapChallenge;
  frozen: boolean;
  onResolve: (success: boolean, bonusLabel?: string) => void;
}) {
  const [cursor, setCursor] = useState(8);
  const cursorRef = useRef(8);
  const dirRef = useRef(1);
  const lockedRef = useRef(false);

  useEffect(() => {
    cursorRef.current = 8;
    dirRef.current = 1;
    lockedRef.current = false;
    setCursor(8);

    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (lockedRef.current) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const speed = frozen ? challenge.speed * 0.48 : challenge.speed;
      let next = cursorRef.current + dirRef.current * speed * dt;
      if (next >= 98) {
        next = 98;
        dirRef.current = -1;
      } else if (next <= 2) {
        next = 2;
        dirRef.current = 1;
      }
      cursorRef.current = next;
      setCursor(next);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [challenge.id, challenge.speed, frozen]);

  const handleLock = useCallback(() => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    const pos = cursorRef.current;
    if (pos >= challenge.targetStart && pos <= challenge.targetEnd) {
      const perfect = Math.abs(pos - challenge.perfectCenter) <= 3.5;
      onResolve(true, perfect ? 'PERFECT BULLSEYE!' : 'PHASE LOCKED');
    } else {
      onResolve(false);
    }
  }, [challenge.perfectCenter, challenge.targetEnd, challenge.targetStart, onResolve]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        handleLock();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleLock]);

  return (
    <div className="space-y-6 py-2">
      <p className="text-sm text-[#C7D7EA] text-center">{challenge.instruction}</p>

      <div className="relative h-20 rounded-xl bg-[#04070F] border border-[#00F0FF]/35 overflow-hidden px-2">
        {/* Harmonic Grid Ticks */}
        <div className="absolute inset-0 flex justify-between px-4 pointer-events-none opacity-25">
          {Array.from({ length: 19 }, (_, i) => (
            <div key={i} className="w-px h-full bg-[#00F0FF]" />
          ))}
        </div>

        {/* Neon Target Lock Window */}
        <div
          className="absolute top-2 bottom-2 rounded-lg bg-[#00FF9D]/25 border-2 border-[#00FF9D] shadow-[0_0_24px_rgba(0,255,157,0.4)]"
          style={{
            left: `${challenge.targetStart}%`,
            width: `${challenge.targetEnd - challenge.targetStart}%`,
          }}
        >
          {/* Bullseye Core Hairline */}
          <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-1 bg-[#FCD34D] shadow-[0_0_12px_#FCD34D]" />
        </div>

        {/* Oscillating Scanner Needle */}
        <div
          className="absolute top-0 bottom-0 w-2 -ml-1 rounded-full bg-white shadow-[0_0_18px_#00F0FF,0_0_32px_#00F0FF]"
          style={{ left: `${cursor}%` }}
        />
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={handleLock}
          className="px-10 py-4 rounded-xl chrono-btn-primary font-display text-base font-extrabold tracking-wider uppercase flex items-center gap-2.5"
        >
          <Zap className="w-5 h-5" />
          <span>Lock Signal (Space)</span>
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * SUB-MINIGAME 3: NEURAL FLASH (Pragmata 3x3 Sequence Echo)
 * ========================================================================== */
function NeuralFlashWidget({
  challenge,
  onResolve,
}: {
  challenge: NeuralFlashChallenge;
  onResolve: (success: boolean, bonusLabel?: string) => void;
}) {
  const [revealIndex, setRevealIndex] = useState<number>(0);
  const [ready, setReady] = useState(false);
  const [inputSeq, setInputSeq] = useState<number[]>([]);

  useEffect(() => {
    setRevealIndex(0);
    setReady(false);
    setInputSeq([]);
    const stepMs = Math.max(290, Math.floor(challenge.flashMs / challenge.sequence.length));
    const timers: number[] = [];

    challenge.sequence.forEach((_, idx) => {
      timers.push(
        window.setTimeout(() => {
          setRevealIndex(idx);
          soundEngine.playTone(520 + idx * 110, 0.11, 'sine', 0.18);
        }, idx * stepMs + 140)
      );
    });

    timers.push(
      window.setTimeout(() => {
        setRevealIndex(-1);
        setReady(true);
      }, challenge.sequence.length * stepMs + 340)
    );

    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [challenge.flashMs, challenge.id, challenge.sequence]);

  const handleTap = (cell: number) => {
    if (!ready) return;
    const expected = challenge.sequence[inputSeq.length];
    if (cell !== expected) {
      onResolve(false);
      return;
    }
    soundEngine.playTone(620 + inputSeq.length * 130, 0.12, 'triangle', 0.22);
    const next = [...inputSeq, cell];
    setInputSeq(next);
    if (next.length >= challenge.sequence.length) {
      onResolve(true, 'NEURAL SYNC!');
    }
  };

  const activeFlashCell = !ready && revealIndex >= 0 ? challenge.sequence[revealIndex] : -1;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-mono">
        <span className={ready ? 'text-[#00FF9D] font-bold' : 'text-[#FCD34D] font-bold'}>
          {ready
            ? `TAP SEQUENCE (${inputSeq.length}/${challenge.sequence.length})`
            : 'SCANNING NEURAL PATTERN — WATCH CLOSELY'}
        </span>
        <span className="text-slate-400">3×3 Matrix</span>
      </div>

      <div className="grid grid-cols-3 gap-3 max-w-[280px] mx-auto">
        {Array.from({ length: 9 }, (_, cell) => {
          const isFlashing = activeFlashCell === cell;
          const hitPos = inputSeq.indexOf(cell);
          const isHit = hitPos >= 0;
          return (
            <button
              key={cell}
              type="button"
              disabled={!ready}
              onClick={() => handleTap(cell)}
              className={`h-20 rounded-xl border font-mono text-lg font-extrabold transition-all ${
                isFlashing
                  ? 'bg-[#00F0FF] border-white text-[#02070C] scale-105 shadow-[0_0_30px_rgba(0,240,255,0.85)]'
                  : isHit
                    ? 'bg-[#00FF9D]/30 border-[#00FF9D] text-[#00FF9D] shadow-[0_0_18px_rgba(0,255,157,0.4)]'
                    : ready
                      ? 'bg-[#09101D] border-[#253247] text-slate-400 hover:border-[#00F0FF] hover:text-white active:scale-95'
                      : 'bg-[#060911] border-white/10 text-slate-700'
              }`}
            >
              {isFlashing ? revealIndex + 1 : isHit ? hitPos + 1 : `N${cell + 1}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * SUB-MINIGAME 4: REACTOR BIT GATES (Tactile Binary Power Switches)
 * ========================================================================== */
function BitGateWidget({
  challenge,
  onResolve,
}: {
  challenge: BitGateChallenge;
  onResolve: (success: boolean, bonusLabel?: string) => void;
}) {
  const [bits, setBits] = useState<[boolean, boolean, boolean, boolean]>([false, false, false, false]);

  useEffect(() => {
    setBits([false, false, false, false]);
  }, [challenge.id]);

  const currentSum = bits.reduce((acc, on, idx) => acc + (on ? challenge.weights[idx] : 0), 0);

  const toggleBit = (index: number) => {
    soundEngine.playUiClick();
    const next = [...bits] as [boolean, boolean, boolean, boolean];
    next[index] = !next[index];
    setBits(next);
    const sum = next.reduce((acc, on, i) => acc + (on ? challenge.weights[i] : 0), 0);
    if (sum === challenge.targetValue) {
      onResolve(true, 'REACTOR BALANCED!');
    }
  };

  return (
    <div className="space-y-5 py-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[#C7D7EA]">{challenge.instruction}</p>
        <div className="font-mono text-sm font-bold tabular-nums">
          <span className="text-slate-400">OUTPUT </span>
          <span className={currentSum > challenge.targetValue ? 'text-[#FF5C85]' : 'text-[#00F0FF]'}>
            {currentSum}
          </span>
          <span className="text-slate-500"> / </span>
          <span className="text-[#00FF9D]">{challenge.targetValue} MW</span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 max-w-md mx-auto">
        {challenge.weights.map((weight, idx) => {
          const on = bits[idx];
          return (
            <button
              key={idx}
              type="button"
              onClick={() => toggleBit(idx)}
              className={`py-6 rounded-xl border font-mono transition-all flex flex-col items-center justify-center gap-2 ${
                on
                  ? 'bg-[#00FF9D]/20 border-[#00FF9D] text-[#00FF9D] shadow-[0_0_24px_rgba(0,255,157,0.35)] -translate-y-0.5'
                  : 'bg-[#070B14] border-white/15 text-slate-400 hover:border-[#00F0FF] hover:text-white'
              }`}
            >
              <span className="text-2xl font-extrabold tabular-nums">+{weight}</span>
              <span className="text-[11px] font-bold tracking-wider">{on ? 'ON · 1' : 'OFF · 0'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * SUB-MINIGAME 5: QUANTUM SNAP (4-Tile Speed Reflex)
 * ========================================================================== */
function QuantumSnapWidget({
  challenge,
  onResolve,
}: {
  challenge: QuantumSnapChallenge;
  onResolve: (success: boolean, bonusLabel?: string) => void;
}) {
  const handlePick = useCallback(
    (idx: number) => {
      if (idx === challenge.correctIndex) {
        onResolve(true, 'SNAP BREACH!');
      } else {
        onResolve(false);
      }
    },
    [challenge.correctIndex, onResolve]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handlePick(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handlePick]);

  return (
    <div className="space-y-5 py-1">
      <div className="rounded-xl bg-[#04070F] border border-[#00F0FF]/25 px-5 py-5 text-center">
        <p className="font-mono text-base sm:text-lg font-bold text-white tracking-wide">
          {challenge.prompt}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {challenge.options.map((opt, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handlePick(idx)}
            className="group px-5 py-4 rounded-xl bg-[#080E1A] border border-white/15 hover:border-[#00F0FF] hover:bg-[#00F0FF]/12 text-left transition-all flex items-center gap-3.5 active:scale-[0.98]"
          >
            <span className="w-8 h-8 rounded-lg bg-[#00F0FF]/15 border border-[#00F0FF]/45 font-mono text-xs font-bold text-[#00F0FF] flex items-center justify-center shrink-0 group-hover:bg-[#00F0FF] group-hover:text-[#02070C] transition-colors">
              {idx + 1}
            </span>
            <span className="font-mono text-sm sm:text-base font-bold text-white">{opt}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * MAIN PEAK RUSH: SPIRE ASCENT ARCADE ARENA
 * ========================================================================== */
export function PeakRushArena({ onExit }: { onExit: () => void }) {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const isMuted = settings.masterVolume <= 0.01;

  const [phase, setPhase] = useState<PeakPhase>('LOBBY');
  const [mode, setMode] = useState<PeakRushMode>('SPRINT_1000');

  // Run telemetry
  const [altitude, setAltitude] = useState(0);
  const [stormAltitude, setStormAltitude] = useState(-130);
  const [rivals, setRivals] = useState<RivalClimber[]>(() =>
    INITIAL_RIVALS.map((r) => ({ ...r, altitude: 0 }))
  );
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [breachesCleared, setBreachesCleared] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [wonSummit, setWonSummit] = useState(false);

  // Power-ups (earned via streaks)
  const [boostCharges, setBoostCharges] = useState(1);
  const [freezeCharges, setFreezeCharges] = useState(1);
  const [shieldCharges, setShieldCharges] = useState(1);
  const [shieldArmed, setShieldArmed] = useState(false);
  const [freezeRemainingSec, setFreezeRemainingSec] = useState(0);

  // Active challenge & speed bonus timer
  const [challenge, setChallenge] = useState<PeakRushChallenge>(() => generatePeakRushChallenge(0));
  const [breachTimerPct, setBreachTimerPct] = useState(100);
  const challengeStartedAtRef = useRef<number>(Date.now());
  const lastKindRef = useRef<PeakBreachKind>(challenge.kind);

  // Kinetic feedback (timed classes so PeakRushCanvas and breach panel never unmount/lose VFX)
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const [isGlitching, setIsGlitching] = useState(false);
  const shakeTimerRef = useRef<number | null>(null);
  const glitchTimerRef = useRef<number | null>(null);
  const [bestAltitude, setBestAltitude] = useState(0);
  const prevRankRef = useRef(5);
  const canvasHandleRef = useRef<PeakCanvasHandle | null>(null);
  const altitudeRef = useRef(0);
  altitudeRef.current = altitude;
  const freezeRemainingRef = useRef(0);
  freezeRemainingRef.current = freezeRemainingSec;

  const triggerShake = useCallback(() => {
    setIsShaking(false);
    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    window.requestAnimationFrame(() => {
      setIsShaking(true);
      shakeTimerRef.current = window.setTimeout(() => {
        shakeTimerRef.current = null;
        setIsShaking(false);
      }, 320);
    });
  }, []);

  const triggerGlitch = useCallback(() => {
    setIsGlitching(false);
    if (glitchTimerRef.current !== null) window.clearTimeout(glitchTimerRef.current);
    window.requestAnimationFrame(() => {
      setIsGlitching(true);
      glitchTimerRef.current = window.setTimeout(() => {
        glitchTimerRef.current = null;
        setIsGlitching(false);
      }, 360);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (glitchTimerRef.current !== null) window.clearTimeout(glitchTimerRef.current);
    };
  }, []);

  const triggerCallout = useCallback((text: string, color: string, subtext?: string) => {
    const id = `co_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setCallout({ id, text, subtext, color });
  }, []);

  useEffect(() => {
    if (!callout) return;
    const t = window.setTimeout(() => setCallout(null), 1350);
    return () => window.clearTimeout(t);
  }, [callout]);

  // Ambient high-energy soundtrack during Peak Rush
  useEffect(() => {
    soundEngine.startAmbient(phase === 'PLAYING' ? 'ZERO_HOUR' : 'TITLE');
    return () => {
      soundEngine.startAmbient('TITLE');
    };
  }, [phase]);

  const startRun = useCallback(
    (selectedMode: PeakRushMode) => {
      soundEngine.unlockNow();
      soundEngine.playOverdriveIgnite();
      setMode(selectedMode);
      setAltitude(20);
      setStormAltitude(-125);
      setRivals(INITIAL_RIVALS.map((r) => ({ ...r, altitude: 15 + Math.random() * 25 })));
      setStreak(0);
      setMaxStreak(0);
      setBreachesCleared(0);
      setMistakes(0);
      setElapsedSec(0);
      setWonSummit(false);
      setBoostCharges(1);
      setFreezeCharges(1);
      setShieldCharges(1);
      setShieldArmed(false);
      setFreezeRemainingSec(0);
      prevRankRef.current = 5;

      const first = generatePeakRushChallenge(0);
      lastKindRef.current = first.kind;
      challengeStartedAtRef.current = Date.now();
      setChallenge(first);
      setBreachTimerPct(100);
      setPhase('PLAYING');
      canvasHandleRef.current?.burst('#00F0FF', 55, true);
      triggerCallout('SPIRE LAUNCH!', '#00F0FF', 'OUTRUN THE ZERO-HOUR STORM');
    },
    [triggerCallout]
  );

  // Live 100ms physics & race simulation tick
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const dt = 0.1;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + dt);

      // Update Cryo Freeze countdown
      setFreezeRemainingSec((prev) => Math.max(0, Number((prev - dt).toFixed(2))));

      // Advance rivals dynamically
      setRivals((prev) =>
        prev.map((r) => {
          const wave = 1 + 0.32 * Math.sin(performance.now() * 0.0014 + r.burstPhase);
          const cap = mode === 'SPRINT_1000' ? SUMMIT_TARGET_METERS : Number.POSITIVE_INFINITY;
          const nextAlt = Math.min(cap, r.altitude + r.baseSpeed * wave * dt);
          return { ...r, altitude: nextAlt };
        })
      );

      // Advance rising Zero-Hour Storm (paused during Cryo Freeze)
      setStormAltitude((prevStorm) => {
        if (freezeRemainingRef.current > 0) return prevStorm;
        const speedEscalation = Math.min(18, altitudeRef.current * 0.009);
        const stormSpeed = 7.4 + speedEscalation;
        const nextStorm = prevStorm + stormSpeed * dt;
        if (nextStorm >= altitudeRef.current) {
          soundEngine.playReject();
          setBestAltitude((b) => Math.max(b, Math.round(altitudeRef.current)));
          setPhase('SUMMARY');
        }
        return nextStorm;
      });

      // Update speed bonus bar for current breach (10 seconds for full speed bonus)
      const ageMs = Date.now() - challengeStartedAtRef.current;
      setBreachTimerPct(Math.max(0, 100 - (ageMs / 10_000) * 100));
    }, 100);

    return () => window.clearInterval(interval);
  }, [mode, phase]);

  // Compute live race rank & detect overtakes
  const currentRank = useMemo(() => {
    let ahead = 0;
    for (const r of rivals) {
      if (r.altitude > altitude) ahead += 1;
    }
    return ahead + 1;
  }, [altitude, rivals]);

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    if (currentRank < prevRankRef.current) {
      soundEngine.playOvertake();
      triggerCallout(`OVERTAKE! RANK #${currentRank}`, '#FCD34D', 'CLIMBING PAST RIVALS');
      canvasHandleRef.current?.burst('#FCD34D', 26, false);
    }
    prevRankRef.current = currentRank;
  }, [currentRank, phase, triggerCallout]);

  const spawnNextChallenge = useCallback((nextAlt: number) => {
    const next = generatePeakRushChallenge(nextAlt, lastKindRef.current);
    lastKindRef.current = next.kind;
    challengeStartedAtRef.current = Date.now();
    setChallenge(next);
    setBreachTimerPct(100);
  }, []);

  const handleResolveChallenge = useCallback(
    (success: boolean, bonusLabel?: string) => {
      if (phase !== 'PLAYING') return;

      if (success) {
        const nextStreak = streak + 1;
        const mult = getStreakMultiplier(nextStreak);
        const speedBonus = Math.round((breachTimerPct / 100) * 28);
        const bullseyeBonus = bonusLabel?.includes('BULLSEYE') ? 35 : 0;
        const gain = Math.round((56 + speedBonus + bullseyeBonus) * mult);
        const nextAlt = altitude + gain;

        setStreak(nextStreak);
        setMaxStreak((m) => Math.max(m, nextStreak));
        setBreachesCleared((c) => c + 1);
        setAltitude(nextAlt);
        setBestAltitude((b) => Math.max(b, Math.round(nextAlt)));
        triggerShake();

        // Award tactical power-up charge every 3rd consecutive breach
        if (nextStreak % 3 === 0) {
          const cycle = (nextStreak / 3) % 3;
          if (cycle === 1) setBoostCharges((b) => Math.min(3, b + 1));
          else if (cycle === 2) setFreezeCharges((f) => Math.min(3, f + 1));
          else setShieldCharges((s) => Math.min(3, s + 1));
        }

        if (nextStreak === 3) {
          soundEngine.playOverdriveIgnite();
          canvasHandleRef.current?.burst('#FFB800', 70, true);
          triggerCallout(`OVERDRIVE x${mult}!`, '#FFB800', `+${gain}m · POWER-UP CHARGED`);
        } else if (nextStreak >= 5) {
          soundEngine.playComboHit(nextStreak);
          canvasHandleRef.current?.burst('#00FF9D', 62, true);
          triggerCallout(`HYPER STREAK x${mult}!`, '#00FF9D', `+${gain}m · ${bonusLabel || 'BREACHED'}`);
        } else {
          soundEngine.playComboHit(nextStreak);
          canvasHandleRef.current?.burst('#00F0FF', 40, true);
          triggerCallout(`+${gain}m`, '#00F0FF', bonusLabel || `STREAK ${nextStreak}`);
        }

        if (mode === 'SPRINT_1000' && nextAlt >= SUMMIT_TARGET_METERS) {
          setAltitude(SUMMIT_TARGET_METERS);
          setWonSummit(true);
          soundEngine.playPeakSummitFanfare();
          canvasHandleRef.current?.burst('#00FF9D', 95, true);
          setPhase('SUMMARY');
          return;
        }

        spawnNextChallenge(nextAlt);
      } else {
        setMistakes((m) => m + 1);
        if (shieldArmed) {
          setShieldArmed(false);
          soundEngine.playPowerupActivate('SHIELD');
          canvasHandleRef.current?.burst('#A78BFA', 32, true);
          triggerCallout('SHIELD ABSORBED!', '#C4B5FD', 'OVERDRIVE STREAK PROTECTED');
          spawnNextChallenge(altitude);
          return;
        }
        soundEngine.playReject();
        setStreak(0);
        triggerGlitch();
        setStormAltitude((s) => Math.min(altitude - 8, s + 22));
        canvasHandleRef.current?.burst('#FF2A5F', 28, false);
        triggerCallout('BREACH MISSED!', '#FF4D79', 'STREAK RESET · STORM SURGING');
        spawnNextChallenge(altitude);
      }
    },
    [altitude, breachTimerPct, mode, phase, shieldArmed, spawnNextChallenge, streak, triggerCallout, triggerGlitch, triggerShake]
  );

  // Tactical power-up handlers (Q / E / R)
  const useBoost = useCallback(() => {
    if (phase !== 'PLAYING' || boostCharges <= 0) return;
    setBoostCharges((c) => c - 1);
    const nextAlt = altitude + 140;
    setAltitude(nextAlt);
    setBestAltitude((b) => Math.max(b, Math.round(nextAlt)));
    triggerShake();
    soundEngine.playPowerupActivate('BOOST');
    canvasHandleRef.current?.burst('#FFB800', 75, true);
    triggerCallout('PHASE JET +140m!', '#FFB800', 'ROCKET THRUST ENGAGED');
    if (mode === 'SPRINT_1000' && nextAlt >= SUMMIT_TARGET_METERS) {
      setAltitude(SUMMIT_TARGET_METERS);
      setWonSummit(true);
      soundEngine.playPeakSummitFanfare();
      setPhase('SUMMARY');
    }
  }, [altitude, boostCharges, mode, phase, triggerCallout, triggerShake]);

  const useFreeze = useCallback(() => {
    if (phase !== 'PLAYING' || freezeCharges <= 0) return;
    setFreezeCharges((c) => c - 1);
    setFreezeRemainingSec((s) => s + 8);
    soundEngine.playPowerupActivate('FREEZE');
    canvasHandleRef.current?.burst('#38BDF8', 56, true);
    triggerCallout('CRYO FREEZE · 8s!', '#38BDF8', 'STORM HALTED & SLOW-MO SCANNER');
  }, [freezeCharges, phase, triggerCallout]);

  const useShield = useCallback(() => {
    if (phase !== 'PLAYING' || shieldCharges <= 0 || shieldArmed) return;
    setShieldCharges((c) => c - 1);
    setShieldArmed(true);
    soundEngine.playPowerupActivate('SHIELD');
    canvasHandleRef.current?.burst('#A78BFA', 42, true);
    triggerCallout('AEGIS SHIELD ARMED!', '#C4B5FD', 'NEXT MISTAKE ABSORBED');
  }, [phase, shieldArmed, shieldCharges, triggerCallout]);

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'q') {
        e.preventDefault();
        useBoost();
      } else if (k === 'e') {
        e.preventDefault();
        useFreeze();
      } else if (k === 'r') {
        e.preventDefault();
        useShield();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, useBoost, useFreeze, useShield]);

  const isOverdrive = streak >= 3;
  const multiplier = getStreakMultiplier(streak);
  const stormLead = Math.max(0, Math.round(altitude - stormAltitude));
  const spireMax = mode === 'SPRINT_1000' ? SUMMIT_TARGET_METERS : Math.max(1000, Math.ceil((altitude + 250) / 500) * 500);
  const toSpirePct = (val: number) => Math.max(2, Math.min(97, (val / spireMax) * 100));
  const summaryGrade = computePeakRushGrade({
    altitude,
    maxStreak,
    breachesCleared,
    rank: currentRank,
    wonSummit,
  });

  const toggleMute = () => {
    if (isMuted) {
      updateSettings({ masterVolume: 0.95 });
      soundEngine.unlockNow();
    } else {
      updateSettings({ masterVolume: 0 });
    }
  };

  return (
    <div
      className={`relative min-h-screen w-full overflow-hidden bg-[#02040A] text-[#F5F8FC] flex flex-col justify-between ${
        isShaking ? 'kinetic-screen-shake' : ''
      }`}
    >
      {/* 60fps Parallax Spire, Warp Speedlines & Explosion Particle Canvas */}
      <PeakRushCanvas
        overdrive={isOverdrive}
        frozen={freezeRemainingSec > 0}
        altitude={altitude}
        stormAltitude={stormAltitude}
        reducedMotion={settings.reducedMotion}
        handleRef={canvasHandleRef}
      />

      {/* Pragmata Overdrive Edge Visor Glow */}
      {phase === 'PLAYING' && (isOverdrive || freezeRemainingSec > 0) && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-10 kinetic-overdrive-aura border-4 ${
            freezeRemainingSec > 0
              ? 'border-[#38BDF8]/65 shadow-[inset_0_0_70px_rgba(56,189,248,0.28)]'
              : 'border-[#FFB800]/65 shadow-[inset_0_0_85px_rgba(255,184,0,0.26)]'
          }`}
        />
      )}

      {/* Top Arcade Command Bar */}
      <header className="relative z-20 px-5 sm:px-8 py-3.5 border-b border-white/10 bg-[#02040A]/80 backdrop-blur-md flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onExit();
          }}
          className="px-3.5 py-2 rounded-lg chrono-btn-ghost text-xs sm:text-sm font-semibold text-slate-200 flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-[#00F0FF]" />
          <span>Back to Title</span>
        </button>

        <div className="flex items-center gap-3 font-display font-bold text-sm sm:text-base tracking-wider whitespace-nowrap">
          <Mountain className="w-5 h-5 text-[#FFB800]" />
          <span className="text-white">PEAK RUSH</span>
          <span className="text-white/25" aria-hidden="true">·</span>
          <span className="font-mono text-xs text-[#FCD34D]">
            {mode === 'SPRINT_1000' ? '1,000m Spire Sprint' : 'Endless Ascent'}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleMute}
          className="px-3.5 py-2 rounded-lg chrono-btn-ghost text-xs font-mono font-semibold text-slate-200 flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4 text-[#FF4D79]" />
              <span>Muted</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-[#00F0FF]" />
              <span>Sound On</span>
            </>
          )}
        </button>
      </header>

      {/* =====================================================================
       * PHASE 1: PEAK RUSH LOBBY
       * ===================================================================== */}
      {phase === 'LOBBY' && (
        <main className="relative z-20 flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-4xl chrono-glass pragmata-chamfer p-7 sm:p-10 space-y-7 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#FFB800] to-transparent"
            />
            <div className="space-y-2 text-center">
              <div className="font-mono text-xs font-bold tracking-[0.26em] text-[#FFB800]">
                ARCADE MODE · PRAGMATA BREACH × SPIRE ASCENT
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-white tracking-tight">
                PEAK RUSH
              </h1>
              <p className="text-sm sm:text-base text-[#C4D4E8] max-w-2xl mx-auto">
                Race four rival drones up the 1,000m Chrono-Spire by cracking rapid-fire cyber breaches. Chain 3+ fast solves to ignite{' '}
                <strong className="text-[#FFB800]">Overdrive</strong>, fire tactical power-ups, and outrun the rising Zero-Hour Storm.
              </p>
            </div>

            {/* Mode Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setMode('SPRINT_1000');
                }}
                className={`p-5 rounded-xl border text-left transition-all ${
                  mode === 'SPRINT_1000'
                    ? 'bg-[#FFB800]/14 border-[#FFB800] shadow-[0_0_28px_rgba(255,184,0,0.2)]'
                    : 'bg-[#060912] border-white/12 hover:border-white/30'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-bold text-white">1,000m Apex Sprint</span>
                  <Trophy className="w-5 h-5 text-[#FFB800]" />
                </div>
                <p className="text-xs sm:text-sm text-[#B8C7DC] mt-1.5">
                  Overtake ARIA-7, VEX-09, NOVA-X, and KRONOS to reach the 1,000m summit first.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setMode('ENDLESS');
                }}
                className={`p-5 rounded-xl border text-left transition-all ${
                  mode === 'ENDLESS'
                    ? 'bg-[#00F0FF]/14 border-[#00F0FF] shadow-[0_0_28px_rgba(0,240,255,0.2)]'
                    : 'bg-[#060912] border-white/12 hover:border-white/30'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-bold text-white">Endless Overdrive</span>
                  <Flame className="w-5 h-5 text-[#00F0FF]" />
                </div>
                <p className="text-xs sm:text-sm text-[#B8C7DC] mt-1.5">
                  No altitude ceiling. The Zero-Hour Storm accelerates forever—see how high you can climb.
                </p>
              </button>
            </div>

            {/* Power-ups & Minigames Quick Briefing */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#03060D]/80 border border-white/10 rounded-xl p-4">
              <div className="flex items-start gap-2.5">
                <Zap className="w-4 h-4 text-[#FFB800] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-white">Phase Jet (Key Q)</div>
                  <div className="text-slate-400">Instant +140m rocket surge up the spire.</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Snowflake className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-white">Cryo Freeze (Key E)</div>
                  <div className="text-slate-400">Halts the storm &amp; slows scanners for 8s.</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-[#C4B5FD] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-white">Aegis Shield (Key R)</div>
                  <div className="text-slate-400">Absorbs 1 miss without losing Overdrive.</div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="text-xs font-mono text-slate-400">
                {bestAltitude > 0 ? (
                  <>
                    Session Best: <strong className="text-[#00FF9D]">{bestAltitude}m</strong>
                  </>
                ) : (
                  '5 Cyber-Breach Engines: Circuit Link · Phase Lock · Neural Flash · Binary Gates · Quantum Snap'
                )}
              </div>

              <button
                type="button"
                onClick={() => startRun(mode)}
                className="px-9 py-4 rounded-xl peak-rush-btn-glow font-display text-base font-extrabold tracking-wider uppercase flex items-center gap-2.5"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Start Climb</span>
              </button>
            </div>
          </div>
        </main>
      )}

      {/* =====================================================================
       * PHASE 2: ACTIVE PEAK RUSH CLIMB
       * ===================================================================== */}
      {phase === 'PLAYING' && (
        <main className="relative z-20 flex-1 grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 px-4 sm:px-7 py-5 max-w-6xl w-full mx-auto items-stretch">
          {/* LEFT RAIL: LIVE VERTICAL CHRONO-SPIRE MOUNTAIN TRACK */}
          <aside className="chrono-glass rounded-2xl p-4 flex flex-col justify-between min-h-[260px] lg:min-h-[540px] relative overflow-hidden">
            <div className="flex items-center justify-between text-xs font-mono pb-2 border-b border-white/10">
              <span className="text-[#00F0FF] font-bold">SPIRE ASCENT</span>
              <span className="text-white font-bold tabular-nums">
                {Math.round(altitude)}m{mode === 'SPRINT_1000' ? ` / ${SUMMIT_TARGET_METERS}m` : ''}
              </span>
            </div>

            {/* Vertical Summit Shaft */}
            <div className="relative flex-1 my-3 rounded-xl bg-[#03060E] border border-white/10 overflow-hidden min-h-[190px]">
              {/* Summit Finish Banner */}
              <div className="absolute top-0 inset-x-0 px-2.5 py-1.5 bg-[#00FF9D]/15 border-b border-[#00FF9D]/50 text-[10px] font-mono font-bold text-[#00FF9D] flex items-center justify-between">
                <span>APEX SUMMIT</span>
                <span>{spireMax}m</span>
              </div>

              {/* Altitude tick lines */}
              {[25, 50, 75].map((pct) => (
                <div
                  key={pct}
                  className="absolute inset-x-2 border-t border-dashed border-white/10 text-[9px] font-mono text-slate-600 pl-1"
                  style={{ bottom: `${pct}%` }}
                >
                  {Math.round((spireMax * pct) / 100)}m
                </div>
              ))}

              {/* Rising Zero-Hour Storm Fill */}
              <div
                className={`absolute bottom-0 inset-x-0 transition-all duration-150 ${
                  freezeRemainingSec > 0
                    ? 'bg-gradient-to-t from-[#0EA5E9]/55 to-[#38BDF8]/15 border-t-2 border-[#38BDF8]'
                    : 'bg-gradient-to-t from-[#FF2A5F]/65 via-[#FF2A5F]/35 to-[#FF2A5F]/10 border-t-2 border-[#FF2A5F]'
                }`}
                style={{ height: `${Math.max(0, toSpirePct(Math.max(0, stormAltitude)))}%` }}
              />

              {/* 4 Live AI Rival Drones */}
              {rivals.map((r) => (
                <div
                  key={r.id}
                  className="absolute left-3 right-3 flex items-center justify-between transition-all duration-150 pointer-events-none"
                  style={{ bottom: `${toSpirePct(r.altitude)}%` }}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: r.color, boxShadow: `0 0 10px ${r.color}` }}
                    />
                    <span className="font-mono text-[10px] font-semibold text-slate-300">{r.name}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {Math.round(r.altitude)}m
                  </span>
                </div>
              ))}

              {/* YOUR GLOWING CLIMBER DRONE */}
              <div
                className="absolute left-2 right-2 flex items-center justify-between px-2 py-1 rounded-lg bg-[#041422]/95 border border-[#00F0FF] shadow-[0_0_22px_rgba(0,240,255,0.55)] transition-all duration-200"
                style={{ bottom: `${toSpirePct(altitude)}%` }}
              >
                <div className="flex items-center gap-1.5">
                  <Sparkles className={`w-3.5 h-3.5 ${isOverdrive ? 'text-[#FFB800]' : 'text-[#00F0FF]'}`} />
                  <span className="font-mono text-[11px] font-extrabold text-white">YOU</span>
                </div>
                <span className="font-mono text-[11px] font-bold text-[#00FF9D] tabular-nums">
                  {Math.round(altitude)}m
                </span>
              </div>
            </div>

            {/* Storm Margin Footer */}
            <div className="flex items-center justify-between text-xs font-mono pt-2 border-t border-white/10">
              <span className={freezeRemainingSec > 0 ? 'text-[#38BDF8]' : stormLead < 65 ? 'text-[#FF5C85] font-bold' : 'text-slate-400'}>
                {freezeRemainingSec > 0 ? `FROZEN ${freezeRemainingSec.toFixed(1)}s` : `STORM GAP`}
              </span>
              <span className={stormLead < 65 ? 'text-[#FF5C85] font-bold tabular-nums' : 'text-[#00FF9D] font-bold tabular-nums'}>
                +{stormLead}m
              </span>
            </div>
          </aside>

          {/* CENTER: PRAGMATA BREACH STAGE + TELEMETRY + POWER-UPS */}
          <section className="flex flex-col justify-between gap-4">
            {/* Live Telemetry Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="chrono-glass rounded-xl px-4 py-3">
                <div className="font-mono text-[11px] text-slate-400">Race Rank</div>
                <div className="font-display text-2xl font-extrabold text-[#FCD34D] tabular-nums">
                  #{currentRank} <span className="text-xs text-slate-400 font-mono">/ 5</span>
                </div>
              </div>
              <div
                className={`chrono-glass rounded-xl px-4 py-3 transition-colors ${
                  isOverdrive ? '!border-[#FFB800]/80 bg-[#FFB800]/10' : ''
                }`}
              >
                <div className="font-mono text-[11px] text-slate-400">Streak Thrust</div>
                <div
                  className={`font-display text-2xl font-extrabold tabular-nums ${
                    isOverdrive ? 'text-[#FFB800]' : 'text-[#00F0FF]'
                  }`}
                >
                  ×{multiplier}
                  <span className="text-xs font-mono ml-1.5 text-slate-300">({streak})</span>
                </div>
              </div>
              <div className="chrono-glass rounded-xl px-4 py-3">
                <div className="font-mono text-[11px] text-slate-400">Breaches</div>
                <div className="font-display text-2xl font-extrabold text-[#00FF9D] tabular-nums">
                  {breachesCleared}
                </div>
              </div>
              <div className="chrono-glass rounded-xl px-4 py-3">
                <div className="font-mono text-[11px] text-slate-400">Clock</div>
                <div className="font-mono text-2xl font-extrabold text-white tabular-nums">
                  {elapsedSec.toFixed(1)}s
                </div>
              </div>
            </div>

            {/* Active Pragmata Cyber-Breach Panel */}
            <div
              className={`relative flex-1 chrono-glass pragmata-chamfer p-6 sm:p-7 flex flex-col justify-between overflow-hidden ${
                isGlitching ? 'kinetic-glitch-hit' : ''
              } ${
                isOverdrive
                  ? '!border-[#FFB800]/65 shadow-[0_0_45px_rgba(255,184,0,0.16)]'
                  : '!border-[#00F0FF]/40'
              }`}
            >
              {/* Animated Pragmata Horizontal Laser Scan */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 w-1/3 h-[2px] bg-gradient-to-r from-transparent via-[#00F0FF] to-transparent pragmata-scan-line"
              />

              {/* Challenge Header + Speed Bonus Drain */}
              <div className="space-y-2.5 pb-4 border-b border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`font-mono text-xs font-bold tracking-[0.2em] ${
                      isOverdrive ? 'text-[#FFB800]' : 'text-[#00F0FF]'
                    }`}
                  >
                    {challenge.label}
                  </span>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    {shieldArmed && (
                      <span className="text-[#C4B5FD] font-bold">SHIELD ACTIVE ·</span>
                    )}
                    <span className="text-slate-400">
                      Speed Bonus: <strong className="text-[#00FF9D]">{Math.round(breachTimerPct)}%</strong>
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      isOverdrive
                        ? 'bg-gradient-to-r from-[#FF5E1A] via-[#FFB800] to-[#00FF9D]'
                        : 'bg-gradient-to-r from-[#00F0FF] to-[#00FF9D]'
                    }`}
                    style={{ width: `${breachTimerPct}%` }}
                  />
                </div>
              </div>

              {/* Dynamic Minigame Body */}
              <div className="my-auto py-4">
                {challenge.kind === 'HEX_PATH' && (
                  <HexPathWidget challenge={challenge} onResolve={handleResolveChallenge} />
                )}
                {challenge.kind === 'FREQUENCY_SNAP' && (
                  <FrequencySnapWidget
                    challenge={challenge}
                    frozen={freezeRemainingSec > 0}
                    onResolve={handleResolveChallenge}
                  />
                )}
                {challenge.kind === 'NEURAL_FLASH' && (
                  <NeuralFlashWidget challenge={challenge} onResolve={handleResolveChallenge} />
                )}
                {challenge.kind === 'BIT_GATE' && (
                  <BitGateWidget challenge={challenge} onResolve={handleResolveChallenge} />
                )}
                {challenge.kind === 'QUANTUM_SNAP' && (
                  <QuantumSnapWidget challenge={challenge} onResolve={handleResolveChallenge} />
                )}
              </div>

              {/* Floating Kinetic Callout Slam */}
              {callout && (
                <div
                  key={callout.id}
                  className="pointer-events-none absolute inset-x-0 top-14 flex flex-col items-center justify-center z-30 kinetic-combo-slam"
                >
                  <div
                    className="font-display text-3xl sm:text-4xl font-black tracking-wider drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]"
                    style={{ color: callout.color }}
                  >
                    {callout.text}
                  </div>
                  {callout.subtext && (
                    <div className="font-mono text-xs font-bold tracking-[0.2em] text-white/90 mt-0.5">
                      {callout.subtext}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Tactical Power-Up Deck */}
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                disabled={boostCharges <= 0}
                onClick={useBoost}
                className={`px-4 py-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                  boostCharges > 0
                    ? 'bg-[#FFB800]/14 border-[#FFB800]/70 hover:bg-[#FFB800]/24 text-white'
                    : 'bg-[#060911]/80 border-white/10 text-slate-500 cursor-not-allowed'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-display text-xs sm:text-sm font-bold flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-[#FFB800] shrink-0" />
                    <span className="truncate">Phase Jet</span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-300">+140m · Key Q</div>
                </div>
                <span className="font-mono text-base font-extrabold text-[#FFB800] tabular-nums">
                  ×{boostCharges}
                </span>
              </button>

              <button
                type="button"
                disabled={freezeCharges <= 0}
                onClick={useFreeze}
                className={`px-4 py-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                  freezeCharges > 0
                    ? 'bg-[#38BDF8]/14 border-[#38BDF8]/70 hover:bg-[#38BDF8]/24 text-white'
                    : 'bg-[#060911]/80 border-white/10 text-slate-500 cursor-not-allowed'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-display text-xs sm:text-sm font-bold flex items-center gap-1.5">
                    <Snowflake className="w-4 h-4 text-[#38BDF8] shrink-0" />
                    <span className="truncate">Cryo Freeze</span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-300">8s Halt · Key E</div>
                </div>
                <span className="font-mono text-base font-extrabold text-[#38BDF8] tabular-nums">
                  ×{freezeCharges}
                </span>
              </button>

              <button
                type="button"
                disabled={shieldCharges <= 0 || shieldArmed}
                onClick={useShield}
                className={`px-4 py-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                  shieldArmed
                    ? 'bg-[#A78BFA]/25 border-[#C4B5FD] text-white shadow-[0_0_20px_rgba(167,139,250,0.3)]'
                    : shieldCharges > 0
                      ? 'bg-[#A78BFA]/14 border-[#A78BFA]/70 hover:bg-[#A78BFA]/24 text-white'
                      : 'bg-[#060911]/80 border-white/10 text-slate-500 cursor-not-allowed'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-display text-xs sm:text-sm font-bold flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-[#C4B5FD] shrink-0" />
                    <span className="truncate">{shieldArmed ? 'Armed' : 'Aegis Shield'}</span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-300">Guard · Key R</div>
                </div>
                <span className="font-mono text-base font-extrabold text-[#C4B5FD] tabular-nums">
                  ×{shieldCharges}
                </span>
              </button>
            </div>
          </section>
        </main>
      )}

      {/* =====================================================================
       * PHASE 3: SUMMIT VICTORY / STORM CAUGHT SUMMARY
       * ===================================================================== */}
      {phase === 'SUMMARY' && (
        <main className="relative z-20 flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-2xl chrono-glass pragmata-chamfer p-8 sm:p-10 text-center space-y-6">
            <div className="space-y-1.5">
              <div className="font-mono text-xs font-bold tracking-[0.26em] text-[#FFB800]">
                {wonSummit ? 'SUMMIT CONQUERED · CHRONO-SPIRE APEX' : 'ZERO-HOUR STORM INTERCEPT'}
              </div>
              <div
                className="font-display text-6xl font-black tracking-tight"
                style={{ color: summaryGrade.color }}
              >
                {summaryGrade.grade}
              </div>
              <div className="font-display text-xl font-bold text-white">{summaryGrade.title}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-xl bg-[#04070F] border border-white/10 p-3.5">
                <div className="font-mono text-[11px] text-slate-400">Altitude</div>
                <div className="font-mono text-2xl font-extrabold text-[#00F0FF] tabular-nums mt-0.5">
                  {Math.round(altitude)}m
                </div>
              </div>
              <div className="rounded-xl bg-[#04070F] border border-white/10 p-3.5">
                <div className="font-mono text-[11px] text-slate-400">Race Rank</div>
                <div className="font-mono text-2xl font-extrabold text-[#FCD34D] tabular-nums mt-0.5">
                  #{currentRank} / 5
                </div>
              </div>
              <div className="rounded-xl bg-[#04070F] border border-white/10 p-3.5">
                <div className="font-mono text-[11px] text-slate-400">Max Streak</div>
                <div className="font-mono text-2xl font-extrabold text-[#00FF9D] tabular-nums mt-0.5">
                  {maxStreak}×
                </div>
              </div>
              <div className="rounded-xl bg-[#04070F] border border-white/10 p-3.5">
                <div className="font-mono text-[11px] text-slate-400">Breaches</div>
                <div className="font-mono text-2xl font-extrabold text-white tabular-nums mt-0.5">
                  {breachesCleared}
                  <span className="text-xs text-slate-500 ml-1">({mistakes} miss)</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => startRun(mode)}
                className="px-8 py-3.5 rounded-xl peak-rush-btn-glow font-display text-sm sm:text-base font-extrabold tracking-wider uppercase flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setPhase('LOBBY');
                }}
                className="px-6 py-3.5 rounded-xl chrono-btn-ghost text-sm font-semibold text-white flex items-center gap-2"
              >
                <Award className="w-4 h-4 text-[#00F0FF]" />
                <span>Change Mode</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onExit();
                }}
                className="px-6 py-3.5 rounded-xl chrono-btn-ghost text-sm font-semibold text-slate-300"
              >
                Back to Title
              </button>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
