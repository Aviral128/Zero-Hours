import { useEffect, useRef, useState } from 'react';
import { Flame, ShieldAlert, Unlock, Zap } from 'lucide-react';
import { useGameStore } from '../../store/gameStore.ts';

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'SPARK' | 'DIAMOND' | 'STREAK';
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

interface CalloutState {
  id: number;
  kicker: string;
  headline: string;
  subline: string;
  tone: 'EMERALD' | 'CYAN' | 'AMBER' | 'CRIMSON';
}

/**
 * Full-viewport AAA Sci-Fi Tactical Visor frame + 60fps kinetic VFX burst layer.
 * Pure client-side presentation layer — zero effect on competition scoring or rules.
 */
export function KineticVfxOverlay() {
  const lastVfxEvent = useGameStore((s) => s.lastVfxEvent);
  const currentStreak = useGameStore((s) => s.currentStreak);
  const overdriveActive = useGameStore((s) => s.overdriveActive);
  const reducedMotion = useGameStore((s) => s.settings.reducedMotion);
  const isMockMode = useGameStore((s) => (s.bootstrap?.mode ?? s.activeMode) === 'MOCK');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<BurstParticle[]>([]);
  const ringsRef = useRef<ShockRing[]>([]);
  const flashAlphaRef = useRef(0);
  const flashColorRef = useRef('0, 240, 255');
  const lastHandledTsRef = useRef<number>(0);

  const [callout, setCallout] = useState<CalloutState | null>(null);

  useEffect(() => {
    if (!lastVfxEvent || lastVfxEvent.ts === lastHandledTsRef.current) return;
    lastHandledTsRef.current = lastVfxEvent.ts;

    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 720;
    const cx = w * 0.5;
    const cy = h * 0.45;

    if (!reducedMotion) {
      if (lastVfxEvent.type === 'CORRECT' || lastVfxEvent.type === 'DOOR_UNLOCK') {
        const isUnlock = lastVfxEvent.type === 'DOOR_UNLOCK';
        const isOverdrive = currentStreak >= 3;
        const primary = isOverdrive ? '#FFB800' : isUnlock ? '#00F0FF' : '#00FF9D';
        const secondary = isOverdrive ? '#00FF9D' : '#00F0FF';
        const count = isUnlock ? 74 : isOverdrive ? 66 : 48;

        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
          const speed = 170 + Math.random() * (isUnlock ? 520 : 420);
          particlesRef.current.push({
            x: cx + (Math.random() - 0.5) * 28,
            y: cy + (Math.random() - 0.5) * 20,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 36,
            size: 2.4 + Math.random() * 4.2,
            color: i % 5 === 0 ? '#FFFFFF' : i % 2 === 0 ? primary : secondary,
            life: 0,
            maxLife: 0.56 + Math.random() * 0.44,
            shape: i % 3 === 0 ? 'STREAK' : i % 3 === 1 ? 'DIAMOND' : 'SPARK',
          });
        }

        ringsRef.current.push(
          {
            x: cx,
            y: cy,
            radius: 26,
            maxRadius: Math.min(w, h) * (isUnlock ? 0.52 : 0.4),
            color: primary,
            lineWidth: isUnlock ? 4.5 : 3.2,
            life: 0,
            maxLife: 0.56,
          },
          {
            x: cx,
            y: cy,
            radius: 14,
            maxRadius: Math.min(w, h) * (isUnlock ? 0.35 : 0.26),
            color: secondary,
            lineWidth: 2.2,
            life: 0,
            maxLife: 0.42,
          }
        );

        flashColorRef.current = isOverdrive ? '255, 184, 0' : isUnlock ? '0, 240, 255' : '0, 255, 157';
        flashAlphaRef.current = isUnlock ? 0.22 : 0.15;
      } else if (lastVfxEvent.type === 'INCORRECT') {
        for (let i = 0; i < 30; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 130 + Math.random() * 280;
          particlesRef.current.push({
            x: cx + (Math.random() - 0.5) * 44,
            y: cy + (Math.random() - 0.5) * 28,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2 + Math.random() * 3.2,
            color: i % 3 === 0 ? '#FF8FA8' : '#FF2A5F',
            life: 0,
            maxLife: 0.38 + Math.random() * 0.26,
            shape: 'STREAK',
          });
        }
        ringsRef.current.push({
          x: cx,
          y: cy,
          radius: 18,
          maxRadius: Math.min(w, h) * 0.27,
          color: '#FF2A5F',
          lineWidth: 2.8,
          life: 0,
          maxLife: 0.34,
        });
        flashColorRef.current = '255, 42, 95';
        flashAlphaRef.current = 0.13;
      } else if (lastVfxEvent.type === 'BYPASS') {
        ringsRef.current.push({
          x: cx,
          y: cy,
          radius: 18,
          maxRadius: Math.min(w, h) * 0.25,
          color: '#FFB800',
          lineWidth: 2.4,
          life: 0,
          maxLife: 0.4,
        });
      }
    }

    if (lastVfxEvent.type === 'DOOR_UNLOCK') {
      setCallout({
        id: lastVfxEvent.ts,
        kicker: currentStreak >= 3 ? `Overdrive ×${currentStreak} · Sector Breach` : 'Security Bulkhead Cleared',
        headline: 'BULKHEAD UNLOCKED',
        subline: lastVfxEvent.challengeId ? `${lastVfxEvent.challengeId} Verified · Proceed Forward` : 'Pathway Open',
        tone: currentStreak >= 3 ? 'AMBER' : 'CYAN',
      });
    } else if (lastVfxEvent.type === 'CORRECT') {
      if (currentStreak === 3) {
        setCallout({
          id: lastVfxEvent.ts,
          kicker: '3 Consecutive Clean Solves',
          headline: 'OVERDRIVE IGNITED ×3',
          subline: 'Visor Resonance Locked at Peak Velocity',
          tone: 'AMBER',
        });
      } else if (currentStreak >= 4) {
        setCallout({
          id: lastVfxEvent.ts,
          kicker: 'Unstoppable Momentum',
          headline: `OVERDRIVE STREAK ×${currentStreak}`,
          subline: `${lastVfxEvent.challengeId ?? 'Station'} Restored Cleanly`,
          tone: 'AMBER',
        });
      } else if (currentStreak === 2) {
        setCallout({
          id: lastVfxEvent.ts,
          kicker: 'Streak Locked',
          headline: 'DOUBLE BREACH ×2',
          subline: 'One More Clean Solve for Overdrive',
          tone: 'EMERALD',
        });
      } else {
        setCallout({
          id: lastVfxEvent.ts,
          kicker: 'Terminal Verified',
          headline: 'STATION RESTORED',
          subline: `${lastVfxEvent.challengeId ?? 'Console'} Logged Correct`,
          tone: 'EMERALD',
        });
      }
    } else if (lastVfxEvent.type === 'INCORRECT') {
      setCallout({
        id: lastVfxEvent.ts,
        kicker: 'Verification Fault',
        headline: 'SIGNAL REJECTED',
        subline: 'Inspect Evidence & Retry',
        tone: 'CRIMSON',
      });
    }
  }, [lastVfxEvent, currentStreak, reducedMotion]);

  useEffect(() => {
    if (!callout) return;
    const timer = window.setTimeout(() => {
      setCallout((prev) => (prev?.id === callout.id ? null : prev));
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [callout]);

  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const w = window.innerWidth;
      const h = window.innerHeight;

      const hasWork =
        particlesRef.current.length > 0 ||
        ringsRef.current.length > 0 ||
        flashAlphaRef.current > 0.004;

      if (hasWork) {
        ctx.clearRect(0, 0, w, h);

        if (flashAlphaRef.current > 0.004) {
          const grad = ctx.createRadialGradient(
            w * 0.5,
            h * 0.45,
            Math.min(w, h) * 0.16,
            w * 0.5,
            h * 0.45,
            Math.max(w, h) * 0.68
          );
          grad.addColorStop(0, `rgba(${flashColorRef.current}, ${(flashAlphaRef.current * 0.28).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${flashColorRef.current}, ${flashAlphaRef.current.toFixed(3)})`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
          flashAlphaRef.current = Math.max(0, flashAlphaRef.current - dt * 0.68);
        }

        const nextRings: ShockRing[] = [];
        for (const r of ringsRef.current) {
          r.life += dt;
          if (r.life >= r.maxLife) continue;
          const p = r.life / r.maxLife;
          const easeOut = 1 - Math.pow(1 - p, 3);
          const curR = r.radius + (r.maxRadius - r.radius) * easeOut;

          ctx.save();
          ctx.globalAlpha = (1 - p) * 0.85;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = Math.max(1, r.lineWidth * (1 - p * 0.65));
          ctx.shadowColor = r.color;
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          nextRings.push(r);
        }
        ringsRef.current = nextRings;

        const nextParticles: BurstParticle[] = [];
        for (const pt of particlesRef.current) {
          pt.life += dt;
          if (pt.life >= pt.maxLife) continue;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vx *= 0.94;
          pt.vy = pt.vy * 0.94 + 170 * dt;

          const p = pt.life / pt.maxLife;
          ctx.save();
          ctx.globalAlpha = 1 - p;
          ctx.fillStyle = pt.color;
          ctx.strokeStyle = pt.color;
          ctx.shadowColor = pt.color;
          ctx.shadowBlur = 9;

          if (pt.shape === 'STREAK') {
            ctx.lineWidth = Math.max(1.4, pt.size * 0.58);
            ctx.beginPath();
            ctx.moveTo(pt.x, pt.y);
            ctx.lineTo(pt.x - pt.vx * 0.04, pt.y - pt.vy * 0.04);
            ctx.stroke();
          } else if (pt.shape === 'DIAMOND') {
            ctx.translate(pt.x, pt.y);
            ctx.rotate(Math.PI / 4 + pt.life * 6);
            const s = pt.size * (1 - p * 0.45);
            ctx.fillRect(-s, -s, s * 2, s * 2);
          } else {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, Math.max(1, pt.size * (1 - p * 0.4)), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          nextParticles.push(pt);
        }
        particlesRef.current = nextParticles;
      } else {
        ctx.clearRect(0, 0, w, h);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion]);

  const reticleColor = overdriveActive
    ? 'border-[#FFB800]/65'
    : isMockMode
      ? 'border-[#F59E0B]/40'
      : 'border-[#00F0FF]/40';

  const toneStyles = callout
    ? callout.tone === 'AMBER'
      ? {
          border: 'border-[#FFB800]/80',
          bg: 'bg-[#070501]/92',
          kicker: 'text-[#FFD166]',
          headline: 'text-[#FFF4CC]',
          glow: 'shadow-[0_0_46px_rgba(255,184,0,0.38)]',
          Icon: Flame,
        }
      : callout.tone === 'CYAN'
        ? {
            border: 'border-[#00F0FF]/80',
            bg: 'bg-[#02080E]/92',
            kicker: 'text-[#67F6FF]',
            headline: 'text-[#FFFFFF]',
            glow: 'shadow-[0_0_46px_rgba(0,240,255,0.36)]',
            Icon: Unlock,
          }
        : callout.tone === 'CRIMSON'
          ? {
              border: 'border-[#FF2A5F]/80',
              bg: 'bg-[#0E0206]/92',
              kicker: 'text-[#FF6B91]',
              headline: 'text-[#FFE6EE]',
              glow: 'shadow-[0_0_40px_rgba(255,42,95,0.34)]',
              Icon: ShieldAlert,
            }
          : {
              border: 'border-[#00FF9D]/80',
              bg: 'bg-[#020C08]/92',
              kicker: 'text-[#5CFFB9]',
              headline: 'text-[#FFFFFF]',
              glow: 'shadow-[0_0_44px_rgba(0,255,157,0.34)]',
              Icon: Zap,
            }
    : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      {/* Subtle Tactical Visor Viewport Corner Brackets (Zero Center Obstruction) */}
      <span className={`absolute top-2.5 left-2.5 w-4 h-4 border-t-2 border-l-2 transition-colors duration-300 ${reticleColor}`} />
      <span className={`absolute top-2.5 right-2.5 w-4 h-4 border-t-2 border-r-2 transition-colors duration-300 ${reticleColor}`} />
      <span className={`absolute bottom-2.5 left-2.5 w-4 h-4 border-b-2 border-l-2 transition-colors duration-300 ${reticleColor}`} />
      <span className={`absolute bottom-2.5 right-2.5 w-4 h-4 border-b-2 border-r-2 transition-colors duration-300 ${reticleColor}`} />

      {/* Overdrive Visor Edge Aura at 3+ Consecutive Clean Solves */}
      {overdriveActive && !reducedMotion && (
        <div className="absolute inset-0 kinetic-overdrive-aura border border-[#FFB800]/35" />
      )}

      {/* 60fps Particle & Shockwave Canvas */}
      {!reducedMotion && <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />}

      {/* Kinetic Combo Slam Banner */}
      {callout && toneStyles && (
        <div
          key={callout.id}
          className="absolute top-[15%] left-1/2 -translate-x-1/2 flex flex-col items-center kinetic-combo-slam"
        >
          <div
            className={`relative pragmata-chamfer-sm px-7 py-3 border backdrop-blur-xl ${toneStyles.border} ${toneStyles.bg} ${toneStyles.glow}`}
          >
            <div className="flex items-center justify-center gap-2 font-mono text-[11px] font-bold tracking-[0.22em]">
              <toneStyles.Icon className={`w-3.5 h-3.5 ${toneStyles.kicker}`} />
              <span className={toneStyles.kicker}>{callout.kicker}</span>
            </div>
            <div
              className={`font-display text-2xl sm:text-3xl font-extrabold tracking-[0.1em] text-center mt-0.5 ${toneStyles.headline}`}
            >
              {callout.headline}
            </div>
            <div className="font-mono text-[11px] tracking-[0.14em] text-[#B8C7DC] text-center mt-0.5">
              {callout.subline}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
