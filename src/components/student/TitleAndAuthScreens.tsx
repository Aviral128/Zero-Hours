import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Keyboard,
  Lock,
  LogOut,
  MousePointerClick,
  Settings,
  Shield,
  ShieldAlert,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore.ts';
import { soundEngine } from '../../audio/soundEngine.ts';
import { MOCK_TOTAL_CHALLENGES, TOTAL_CHALLENGES } from '../../shared/types.ts';
import { ECHO_PORTRAIT_SRC, TEMI_EXPRESSIONS } from '../../shared/temiExpressions.ts';
import { IMAGE_ASSETS } from '../../shared/imageAssets.ts';
import { ChronosphereLogo } from '../shared/ChronosphereLogo.tsx';
import { DeveloperFooter } from '../shared/DeveloperFooter.tsx';
import { ParticipationCertificate } from './ParticipationCertificate.tsx';

const TITLE_BG = IMAGE_ASSETS.sectorLabEnvironment;
const CHAMBER_BG = IMAGE_ASSETS.temporalSectorChamber;
const TEMI_IMG = TEMI_EXPRESSIONS.CALM.src;
const TEMI_HAPPY_IMG = TEMI_EXPRESSIONS.HAPPY.src;
const ECHO_IMG = ECHO_PORTRAIT_SRC;

const SECTOR_ITINERARY = [
  '01. Engineering Wing',
  '02. Comms Lab',
  '03. Research Archives',
  '04. Temporal Sector',
  '05. Central Core',
];

const MOCK_CHAMBER_ITINERARY = [
  '01. Orientation Bay (M01–M05)',
  '02. Diagnostics Wing (M06–M10)',
  '03. Quantum Relay Vault (M11–M15)',
  '04. Simulation Core (M16–M20)',
];

export function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Lightweight 60fps ambient orbital particle field with subtle pointer parallax
 * for the Title Screen. Respects reduced-motion setting.
 */
function TitleAmbientCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0, tx: 0, ty: 0, rawX: -999, rawY: -999 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motes = Array.from({ length: 62 }, (_, i) => ({
      x: ((i * 211) % 1000) / 1000,
      y: ((i * 389) % 1000) / 1000,
      r: 1.0 + (i % 4) * 0.65,
      vy: 0.014 + (i % 5) * 0.008,
      vx: ((i % 7) - 3) * 0.0045,
      depth: 0.4 + (i % 4) * 0.28,
      tone: i % 5 === 0 ? '0, 255, 157' : i % 7 === 0 ? '255, 184, 0' : i % 11 === 0 ? '255, 42, 95' : '0, 240, 255',
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 32;
      pointerRef.current.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 22;
      pointerRef.current.rawX = e.clientX;
      pointerRef.current.rawY = e.clientY;
    };

    window.addEventListener('resize', resize);
    if (!reducedMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    let rafId = 0;
    const render = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w < 2 || h < 2) {
        if (!reducedMotion) {
          rafId = window.requestAnimationFrame(render);
        }
        return;
      }

      const t = reducedMotion ? 1 : now * 0.001;
      const p = pointerRef.current;
      p.x += (p.tx - p.x) * 0.06;
      p.y += (p.ty - p.y) * 0.06;

      ctx.clearRect(0, 0, w, h);

      // Dual Pragmata precision orbital compass ticks + glowing telemetry sweep arcs
      const cx = w * 0.5 + p.x * 0.55;
      const cy = h * 0.49 + p.y * 0.55;
      const ringR = Math.min(w, h) * 0.35;
      if (ringR > 16) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.14)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * Math.PI * 2 + t * 0.045;
          const inner = Math.max(1, i % 5 === 0 ? ringR - 14 : ringR - 5);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
          ctx.lineTo(Math.cos(a) * ringR, Math.sin(a) * ringR);
          ctx.stroke();
        }
        // Animated counter-rotating Pragmata visor arcs
        const outerArcR = ringR + 18;
        ctx.strokeStyle = 'rgba(0, 255, 157, 0.24)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, outerArcR, t * 0.32, t * 0.32 + Math.PI * 0.36);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, outerArcR, t * 0.32 + Math.PI, t * 0.32 + Math.PI * 1.36);
        ctx.stroke();

        const innerArcR = ringR - 26;
        if (innerArcR > 1) {
          ctx.strokeStyle = 'rgba(255, 184, 0, 0.18)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 0, innerArcR, -t * 0.45, -t * 0.45 + Math.PI * 0.28);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Compute projected mote coordinates
      const pts = motes.map((m) => ({
        mx: (((m.x + t * m.vx + 10) % 1) * w) + p.x * m.depth,
        my: (((m.y - t * m.vy + 10) % 1) * h) + p.y * m.depth,
        r: m.r,
        tone: m.tone,
        alpha: 0.22 + 0.34 * Math.sin(t * 2.1 + m.x * 16),
      }));

      // Pragmata cyber-constellation hairlines between nearby nodes
      const maxDistSq = 128 * 128;
      ctx.lineWidth = 0.85;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j];
          const dx = a.mx - b.mx;
          const dy = a.my - b.my;
          const dSq = dx * dx + dy * dy;
          if (dSq < maxDistSq) {
            const fade = (1 - dSq / maxDistSq) * 0.16;
            ctx.strokeStyle = `rgba(0, 240, 255, ${fade.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.mx, a.my);
            ctx.lineTo(b.mx, b.my);
            ctx.stroke();
          }
        }
        // Magnetic pointer tether lines for interactive tactile feel
        if (!reducedMotion && p.rawX > 0 && p.rawY > 0) {
          const pdx = a.mx - p.rawX;
          const pdy = a.my - p.rawY;
          const pdSq = pdx * pdx + pdy * pdy;
          if (pdSq < 185 * 185) {
            const fade = (1 - pdSq / (185 * 185)) * 0.34;
            ctx.strokeStyle = `rgba(0, 255, 157, ${fade.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.mx, a.my);
            ctx.lineTo(p.rawX, p.rawY);
            ctx.stroke();
          }
        }
      }

      // Draw luminous motes
      for (const pt of pts) {
        ctx.fillStyle = `rgba(${pt.tone}, ${pt.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.mx, pt.my, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  );
}

/* ============================================================================
 * CINEMATIC TITLE SCREEN (Machined Obsidian Glass · Interactive Orbital Field)
 * ========================================================================== */
export function TitleScreen({ onOpenAdminLogin }: { onOpenAdminLogin: () => void }) {
  const activeMode = useGameStore((s) => s.activeMode);
  const isMockMode = activeMode === 'MOCK';
  const setScreen = useGameStore((s) => s.setScreen);
  const setControlsOpen = useGameStore((s) => s.setControlsOpen);
  const setRulesOpen = useGameStore((s) => s.setRulesOpen);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const [audioLive, setAudioLive] = useState(() => soundEngine.isAudioUnlocked());
  const bootedRef = useRef(false);

  useEffect(() => {
    soundEngine.startAmbient('TITLE');
    const unsub = soundEngine.onUnlock(() => {
      setAudioLive(true);
      if (!bootedRef.current) {
        bootedRef.current = true;
        soundEngine.playMenuBoot();
      }
    });
    if (soundEngine.isAudioUnlocked() && !bootedRef.current) {
      bootedRef.current = true;
      setAudioLive(true);
    }
    return unsub;
  }, []);

  const isMuted = settings.masterVolume <= 0.01;

  const handleToggleMainAudio = () => {
    if (!audioLive) {
      bootedRef.current = true;
      soundEngine.unlockNow();
      soundEngine.startAmbient('TITLE');
      soundEngine.playMenuBoot();
      setAudioLive(true);
      if (isMuted) {
        updateSettings({ masterVolume: 0.95 });
      }
      return;
    }
    if (isMuted) {
      updateSettings({ masterVolume: 0.95 });
      soundEngine.startAmbient('TITLE');
      soundEngine.playMenuBoot();
    } else {
      soundEngine.playUiClick();
      updateSettings({ masterVolume: 0 });
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#000000] flex flex-col justify-between">
      {/* Pure Pitch-Black OLED Backdrop with Slow Breathing Lab Silhouette */}
      <div className="absolute inset-0 bg-[#000000]">
        <img
          src={TITLE_BG}
          alt="Chronosphere subterranean research laboratory"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-40 contrast-[1.35] brightness-[0.85] saturate-[1.15] title-bg-breathe"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#000000]/92 via-transparent to-[#000000]/96" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_54%_60%_at_50%_50%,transparent_0%,rgba(0,0,0,0.52)_55%,#000000_86%)]" />
      </div>

      {/* Subtle Orbital Motes & Magnetic Constellation */}
      <TitleAmbientCanvas reducedMotion={settings.reducedMotion} />

      {/* Optical Radar Horizon Sweep */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className={`w-full h-[2px] visor-horizon-sweep ${
            isMockMode
              ? 'bg-gradient-to-r from-transparent via-[#F59E0B]/45 to-transparent shadow-[0_0_24px_rgba(245,158,11,0.35)]'
              : 'bg-gradient-to-r from-transparent via-[#00F0FF]/45 to-transparent shadow-[0_0_24px_rgba(0,240,255,0.35)]'
          }`}
        />
      </div>

      {/* 3-Layer Rotating Temporal Astrolabe with Pulsing Core Halo & Orbiting Nodes */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
        <div
          className={`absolute w-[560px] h-[560px] max-w-[85vw] max-h-[85vw] rounded-full blur-3xl hero-halo-pulse ${
            isMockMode
              ? 'bg-[radial-gradient(circle,rgba(245,158,11,0.16)_0%,rgba(245,158,11,0.03)_55%,transparent_72%)]'
              : 'bg-[radial-gradient(circle,rgba(0,240,255,0.14)_0%,rgba(0,255,157,0.05)_48%,transparent_72%)]'
          }`}
        />
        <div className="relative w-[650px] h-[650px] max-w-[92vw] max-h-[92vw] opacity-48">
          <svg viewBox="0 0 400 400" className="w-full h-full animate-ring-slow">
            <circle cx="200" cy="200" r="192" fill="none" stroke={isMockMode ? '#F59E0B' : '#00F0FF'} strokeWidth="1.2" strokeDasharray="16 10" />
            <circle cx="200" cy="200" r="158" fill="none" stroke={isMockMode ? '#FCD34D' : '#00FF9D'} strokeWidth="1.2" strokeOpacity="0.68" strokeDasharray="58 18" />
            <circle cx="200" cy="8" r="3.4" fill={isMockMode ? '#FCD34D' : '#00F0FF'} />
            <circle cx="200" cy="392" r="2.6" fill={isMockMode ? '#F59E0B' : '#00FF9D'} />
            <circle cx="358" cy="200" r="2.8" fill={isMockMode ? '#FCD34D' : '#00F0FF'} opacity="0.85" />
          </svg>
          <svg viewBox="0 0 400 400" className="w-full h-full absolute inset-0 animate-ring-reverse">
            <circle cx="200" cy="200" r="124" fill="none" stroke={isMockMode ? '#F59E0B' : '#00F0FF'} strokeWidth="1.1" strokeOpacity="0.58" strokeDasharray="6 14" />
            <circle cx="200" cy="76" r="2.8" fill={isMockMode ? '#FCD34D' : '#00FF9D'} />
            <circle cx="76" cy="200" r="2.4" fill="#FF4D79" opacity="0.75" />
          </svg>
          <svg viewBox="0 0 400 400" className="w-full h-full absolute inset-0 animate-ring-slow opacity-55">
            <circle cx="200" cy="200" r="88" fill="none" stroke="#FFFFFF" strokeWidth="0.7" strokeOpacity="0.28" strokeDasharray="2 12" />
            <line x1="200" y1="22" x2="200" y2="34" stroke={isMockMode ? '#FCD34D' : '#00F0FF'} strokeWidth="1.2" strokeOpacity="0.6" />
            <line x1="200" y1="366" x2="200" y2="378" stroke={isMockMode ? '#FCD34D' : '#00F0FF'} strokeWidth="1.2" strokeOpacity="0.6" />
            <line x1="22" y1="200" x2="34" y2="200" stroke={isMockMode ? '#FCD34D' : '#00F0FF'} strokeWidth="1.2" strokeOpacity="0.6" />
            <line x1="366" y1="200" x2="378" y2="200" stroke={isMockMode ? '#FCD34D' : '#00F0FF'} strokeWidth="1.2" strokeOpacity="0.6" />
          </svg>
        </div>
      </div>

      {/* Elevated Tactical Visor Character Dossiers on Wide Viewports (TEMI Left · ECHO Right) */}
      <aside className="hidden xl:flex flex-col absolute left-8 bottom-20 w-60 rounded-xl overflow-hidden visor-hud-pod !border-[#00F0FF]/45 shadow-[0_24px_60px_rgba(0,0,0,0.92)] pointer-events-none portrait-float-left">
        <div className="pragmata-scan-line z-20" />
        <div className="h-64 overflow-hidden relative bg-[#000000]">
          <img
            src={TEMI_IMG}
            alt="TEMI realistic companion android portrait"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top scale-[1.02]"
          />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#03060D] via-[#03060D]/55 to-transparent" />
          <span className="absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-[#00F0FF]" />
          <span className="absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-[#00F0FF]" />
          <span className="absolute bottom-2 left-2 w-2.5 h-2.5 border-b border-l border-[#00F0FF]/65" />
          <span className="absolute bottom-2 right-2 w-2.5 h-2.5 border-b border-r border-[#00F0FF]/65" />
        </div>
        <div className="px-4 py-3 border-t border-white/[0.08] bg-[#04070E]/95">
          <div className="font-mono text-[11px] font-bold tracking-[0.2em] text-[#00F0FF]">TEMI · UNIT 01</div>
          <div className="text-xs text-[#C6D3E3] mt-0.5">Facility Companion Android</div>
        </div>
      </aside>

      <aside className="hidden xl:flex flex-col absolute right-8 bottom-20 w-60 rounded-xl overflow-hidden visor-hud-pod !border-[#FF2A5F]/50 shadow-[0_24px_60px_rgba(0,0,0,0.92)] pointer-events-none portrait-float-right">
        <div className="pragmata-scan-line pragmata-scan-line-crimson z-20" />
        <div className="h-64 overflow-hidden relative bg-[#000000]">
          <img
            src={ECHO_IMG}
            alt="ECHO realistic rogue android portrait"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top scale-[1.02]"
          />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#080306] via-[#080306]/55 to-transparent" />
          <span className="absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-[#FF2A5F]" />
          <span className="absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-[#FF2A5F]" />
          <span className="absolute bottom-2 left-2 w-2.5 h-2.5 border-b border-l border-[#FF2A5F]/65" />
          <span className="absolute bottom-2 right-2 w-2.5 h-2.5 border-b border-r border-[#FF2A5F]/65" />
        </div>
        <div className="px-4 py-3 border-t border-[#FF2A5F]/20 bg-[#080306]/95 text-right">
          <div className="font-mono text-[11px] font-bold tracking-[0.2em] text-[#FF4D79]">ECHO · ROGUE CORE</div>
          <div className="text-xs text-[#D1BCC4] mt-0.5">Shadow Facility Intelligence</div>
        </div>
      </aside>

      {/* Clean 3-Zone Institutional Header */}
      <header className="relative z-10 px-6 sm:px-10 py-4 flex items-center justify-between gap-8 border-b border-white/[0.08] bg-[#000000]/92 backdrop-blur-md">
        <div className="font-display text-sm sm:text-base font-bold tracking-[0.16em] text-[#F5F8FC] whitespace-nowrap shrink-0">
          Macro Vision Academy, Burhanpur
        </div>

        <div className="hidden lg:flex items-center gap-2.5 font-mono text-xs tracking-[0.18em] text-[#9EB2CB] whitespace-nowrap shrink-0">
          <span className={isMockMode ? 'text-[#FCD34D] font-bold' : 'text-[#00F0FF] font-semibold'}>
            MVA Chronosphere
          </span>
          <span aria-hidden="true" className="text-[#3C4B62]">·</span>
          <span className={isMockMode ? 'text-[#FCD34D] font-bold' : ''}>
            {isMockMode ? `Mock Practice Arena (${MOCK_TOTAL_CHALLENGES} Q)` : 'Official Competition'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleToggleMainAudio}
          onMouseEnter={() => soundEngine.playMenuHover()}
          className={`px-3.5 py-2 rounded-lg border font-mono text-xs font-semibold tracking-wider flex items-center gap-2 transition-all whitespace-nowrap shrink-0 ${
            audioLive && !isMuted
              ? 'bg-[#00F0FF]/12 border-[#00F0FF]/55 text-[#8BF7FF] hover:bg-[#00F0FF]/20'
              : 'chrono-btn-ghost text-[#D4DEE9]'
          }`}
          aria-label={isMuted ? 'Unmute menu audio' : 'Toggle menu audio'}
        >
          {audioLive && !isMuted ? (
            <>
              <Volume2 className="w-4 h-4 text-[#00F0FF]" />
              <span>Sound On</span>
              <span className="flex items-end gap-[2px] h-3 ml-0.5" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="w-[2px] h-full rounded-full bg-[#00F0FF] temi-wave-bar"
                    style={{ animationDelay: `${i * 120}ms` }}
                  />
                ))}
              </span>
            </>
          ) : !audioLive ? (
            <>
              <Volume2 className="w-4 h-4 text-[#00FF9D]" />
              <span>Enable Audio</span>
            </>
          ) : (
            <>
              <VolumeX className="w-4 h-4 text-[#FF4D79]" />
              <span>Muted</span>
            </>
          )}
        </button>
      </header>

      {/* Center Hero Title & Primary Navigation */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
        <div className="space-y-4 max-w-4xl w-full flex flex-col items-center">
          <div
            className={`font-mono text-xs sm:text-sm font-semibold tracking-[0.34em] hero-stagger-in ${
              isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]/90'
            }`}
            style={{ animationDelay: '0ms' }}
          >
            {isMockMode ? 'MOCK PRACTICE EDITION · SEPARATE TRAINING ARENA' : 'MVA CHRONOSPHERE PRESENTS'}
          </div>

          <h1 className="w-full flex justify-center py-1 hero-stagger-in" style={{ animationDelay: '75ms' }}>
            <span className="sr-only">CHRONOSPHERE — Ahead of Time</span>
            <ChronosphereLogo
              className="w-full max-w-[320px] sm:max-w-[560px] lg:max-w-[680px]"
              glowIntensity="hero"
            />
          </h1>

          <div
            className="flex items-center justify-center gap-4 pt-1 hero-stagger-in"
            style={{ animationDelay: '150ms' }}
          >
            <span
              className={`h-px w-12 sm:w-20 bg-gradient-to-r from-transparent ${
                isMockMode ? 'to-[#F59E0B]/80' : 'to-[#00FF9D]/75'
              }`}
              aria-hidden="true"
            />
            <span
              className={`font-display text-xl sm:text-3xl font-semibold tracking-[0.36em] ${
                isMockMode ? 'text-[#FCD34D]' : 'text-[#00FF9D]'
              }`}
            >
              {isMockMode ? `MOCK ARENA · ${MOCK_TOTAL_CHALLENGES} STATIONS` : 'ZERO HOUR'}
            </span>
            <span
              className={`h-px w-12 sm:w-20 bg-gradient-to-l from-transparent ${
                isMockMode ? 'to-[#F59E0B]/80' : 'to-[#00FF9D]/75'
              }`}
              aria-hidden="true"
            />
          </div>

          <p
            className="text-base sm:text-xl text-[#D4E0EE] max-w-xl mx-auto pt-2 leading-relaxed hero-stagger-in"
            style={{ animationDelay: '220ms' }}
          >
            {isMockMode
              ? `Full ${MOCK_TOTAL_CHALLENGES}-station warm-up covering every puzzle engine — completely isolated from the official competition.`
              : '“Time is not what you think it is.”'}
          </p>
        </div>

        {/* Tactile Primary Action Bar */}
        <nav
          className="mt-10 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5 hero-stagger-in"
          style={{ animationDelay: '290ms' }}
          aria-label="Main Menu"
        >
          <button
            type="button"
            onMouseEnter={() => soundEngine.playMenuHover()}
            onClick={() => {
              soundEngine.unlockNow();
              soundEngine.playMenuConfirm();
              soundEngine.startAmbient('TITLE');
              setScreen('LOGIN');
            }}
            className={`group btn-sheen-container w-64 sm:w-auto px-10 py-4 pragmata-chamfer-sm font-display font-bold text-base tracking-wider uppercase whitespace-nowrap shrink-0 flex items-center justify-center gap-2.5 hover:-translate-y-0.5 active:translate-y-0 transition-transform duration-200 ${
              isMockMode
                ? 'bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#F59E0B] text-[#050810] shadow-[0_0_32px_rgba(245,158,11,0.42)] hover:brightness-110'
                : 'chrono-btn-primary'
            }`}
          >
            <KeyRound className="w-5 h-5" />
            <span>{isMockMode ? 'Mock Operator Login' : 'Operator Login'}</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
          </button>

          <button
            type="button"
            onMouseEnter={() => soundEngine.playMenuHover()}
            onClick={() => {
              soundEngine.unlockNow();
              soundEngine.playMenuConfirm();
              setRulesOpen(true);
            }}
            className="w-64 sm:w-auto px-6 py-4 rounded-xl chrono-btn-ghost border-[#00F0FF]/40 hover:border-[#00F0FF] text-[#F5F8FC] text-base font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200"
          >
            <BookOpen className="w-4 h-4 text-[#00F0FF]" />
            <span>Rules</span>
          </button>

          <button
            type="button"
            onMouseEnter={() => soundEngine.playMenuHover()}
            onClick={() => {
              soundEngine.unlockNow();
              soundEngine.playMenuConfirm();
              setControlsOpen(true);
            }}
            className="w-64 sm:w-auto px-6 py-4 rounded-xl chrono-btn-ghost text-[#F5F8FC] text-base font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200"
          >
            <Keyboard className="w-4 h-4 text-[#00F0FF]" />
            <span>Controls</span>
          </button>

          <button
            type="button"
            onMouseEnter={() => soundEngine.playMenuHover()}
            onClick={() => {
              soundEngine.unlockNow();
              soundEngine.playMenuConfirm();
              setSettingsOpen(true);
            }}
            className="w-64 sm:w-auto px-6 py-4 rounded-xl chrono-btn-ghost text-[#F5F8FC] text-base font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200"
          >
            <Settings className="w-4 h-4 text-[#00F0FF]" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onMouseEnter={() => soundEngine.playMenuHover()}
            onClick={() => {
              soundEngine.unlockNow();
              soundEngine.playMenuConfirm();
              onOpenAdminLogin();
            }}
            className="w-64 sm:w-auto px-6 py-4 rounded-xl chrono-btn-ghost border-[#00FF9D]/45 hover:border-[#00FF9D] text-[#F5F8FC] text-base font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200"
          >
            <Shield className="w-4 h-4 text-[#00FF9D]" />
            <span>Admin Login</span>
          </button>
        </nav>

        {/* Clean Unboxed Mission Itinerary */}
        <div
          className="mt-10 hidden md:flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs font-mono text-[#8FA2BC] max-w-3xl hero-stagger-in"
          style={{ animationDelay: '360ms' }}
        >
          {(isMockMode ? MOCK_CHAMBER_ITINERARY : SECTOR_ITINERARY).map((sector, idx, arr) => (
            <span key={sector} className="inline-flex items-center gap-3">
              <span className={idx === 0 ? (isMockMode ? 'text-[#FCD34D] font-semibold' : 'text-[#D6E6F8] font-semibold') : ''}>
                {sector}
              </span>
              {idx < arr.length - 1 && (
                <span aria-hidden="true" className="text-[#334157]">→</span>
              )}
            </span>
          ))}
        </div>
      </main>

      <DeveloperFooter
        subtitle={
          isMockMode
            ? `Mock Practice Arena · 4 Chambers · ${MOCK_TOTAL_CHALLENGES} Practice Challenges · Isolated from Official Competition`
            : `Five Sectors · ${TOTAL_CHALLENGES} Interactive Challenges · Python, Logic & Physics Trials · Server-Synchronized`
        }
      />
    </div>
  );
}

/* ============================================================================
 * OPERATOR LOGIN SCREEN (Machined Split-Panel · High-Contrast · Optical Focus)
 * ========================================================================== */
export function OperatorLoginScreen({ onOpenAdminLogin }: { onOpenAdminLogin?: () => void }) {
  const activeMode = useGameStore((s) => s.activeMode);
  const isMockMode = activeMode === 'MOCK';
  const setScreen = useGameStore((s) => s.setScreen);
  const setActiveMode = useGameStore((s) => s.setActiveMode);
  const setAuthSession = useGameStore((s) => s.setAuthSession);
  const settings = useGameStore((s) => s.settings);

  const [competitionId, setCompetitionId] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [focusedField, setFocusedField] = useState<'id' | 'code' | null>('id');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setError(null);
  }, [activeMode]);

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (loading) return;
    if (!competitionId.trim() || !accessCode.trim()) {
      soundEngine.playReject();
      setError(
        isMockMode
          ? 'Please enter both your Mock Operator ID and Mock Access Code.'
          : 'Please enter both your Competition ID and Unique Access Code.'
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const loginUrl = isMockMode ? '/api/mock/login' : '/api/student/login';
      const payload = isMockMode
        ? {
            mockId: competitionId.trim().toUpperCase(),
            accessCode: accessCode.trim().toUpperCase(),
          }
        : {
            competitionId: competitionId.trim().toUpperCase(),
            accessCode: accessCode.trim().toUpperCase(),
          };

      const maxAttempts = 3;
      let lastNetworkError = false;
      let res: Response | null = null;
      let data: Record<string, unknown> | null = null;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        lastNetworkError = false;
        try {
          res = await fetch(loginUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            credentials: 'include',
            cache: 'no-store',
            body: JSON.stringify(payload),
          });
          const rawText = await res.text();
          try {
            data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
          } catch {
            data = null;
          }

          const isTransientStatus =
            res.status === 502 ||
            res.status === 503 ||
            res.status === 504 ||
            Boolean(data?.retryable);
          const isNonJsonGatewayResponse = !data && (res.status >= 500 || !res.ok);

          if ((isTransientStatus || isNonJsonGatewayResponse) && attempt < maxAttempts) {
            await new Promise((resolve) => window.setTimeout(resolve, 750 * attempt));
            continue;
          }
          break;
        } catch {
          lastNetworkError = true;
          if (attempt < maxAttempts) {
            await new Promise((resolve) => window.setTimeout(resolve, 750 * attempt));
            continue;
          }
        }
      }

      if (lastNetworkError || !res) {
        soundEngine.playReject();
        setError('Unable to reach the competition server. Please wait a second and click Sign In again.');
        setLoading(false);
        return;
      }

      if (!res.ok || !data || !data.bootstrap) {
        soundEngine.playReject();
        if (
          res.status === 403 &&
          (data?.activeMode === 'MOCK' || data?.activeMode === 'REAL') &&
          data.activeMode !== activeMode
        ) {
          setActiveMode(data.activeMode, false);
        }
        const serverErr = typeof data?.error === 'string' && data.error.trim() ? data.error : null;
        setError(
          serverErr ||
            (res.status >= 500
              ? 'Server is reconnecting right now. Please click Sign In again in a moment.'
              : isMockMode
                ? 'Mock Arena sign-in failed. Check your Mock Operator ID and Mock Access Code.'
                : 'Authentication failed. Check your Competition ID and Access Code.')
        );
        setLoading(false);
        return;
      }

      soundEngine.playSuccess();
      setAuthSession(
        typeof data.token === 'string' ? data.token : null,
        data.bootstrap as Parameters<typeof setAuthSession>[1]
      );
    } catch {
      soundEngine.playReject();
      setError('Unable to reach the competition server. Please wait a second and click Sign In again.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020408] obsidian-grid flex flex-col justify-between relative overflow-hidden">
      {/* Breathing Ambient Chamber Backdrop */}
      <div className="absolute inset-0">
        <img
          src={CHAMBER_BG}
          alt="Chronosphere Temporal Chamber"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-24 title-bg-breathe"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#020408]/94 via-[#050811]/84 to-[#020408]/95" />
      </div>

      {/* Live Orbital Particle Constellation & Interactive Pointer Tethers */}
      <TitleAmbientCanvas reducedMotion={settings.reducedMotion} />

      {/* Rotating Temporal Rings & Horizon Sweep Behind Authentication Shell */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className={`absolute w-[680px] h-[680px] max-w-[95vw] max-h-[95vw] rounded-full blur-3xl hero-halo-pulse ${
            isMockMode
              ? 'bg-[radial-gradient(circle,rgba(245,158,11,0.14)_0%,transparent_68%)]'
              : 'bg-[radial-gradient(circle,rgba(0,240,255,0.12)_0%,rgba(0,255,157,0.04)_48%,transparent_68%)]'
          }`}
        />
        <div className="relative w-[820px] h-[820px] max-w-[110vw] max-h-[110vw] opacity-24">
          <svg viewBox="0 0 400 400" className="w-full h-full animate-ring-slow">
            <circle cx="200" cy="200" r="190" fill="none" stroke={isMockMode ? '#F59E0B' : '#00F0FF'} strokeWidth="1" strokeDasharray="18 12" />
            <circle cx="200" cy="10" r="3" fill={isMockMode ? '#FCD34D' : '#00F0FF'} />
            <circle cx="200" cy="390" r="2.6" fill={isMockMode ? '#F59E0B' : '#00FF9D'} />
          </svg>
          <svg viewBox="0 0 400 400" className="w-full h-full absolute inset-0 animate-ring-reverse">
            <circle cx="200" cy="200" r="146" fill="none" stroke={isMockMode ? '#FCD34D' : '#00FF9D'} strokeWidth="0.9" strokeOpacity="0.6" strokeDasharray="8 16" />
          </svg>
        </div>
        <div
          className={`absolute inset-x-0 top-0 h-[2px] visor-horizon-sweep ${
            isMockMode
              ? 'bg-gradient-to-r from-transparent via-[#F59E0B]/40 to-transparent'
              : 'bg-gradient-to-r from-transparent via-[#00F0FF]/40 to-transparent'
          }`}
        />
      </div>

      {/* Full-Presence Tactical Visor Split Authentication Shell */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
      <div
        className={`relative w-full max-w-5xl rounded-2xl overflow-hidden chrono-glass modal-pop-in ${
          isMockMode ? '!border-[#F59E0B]/50' : '!border-[#00F0FF]/35'
        } ${error ? 'kinetic-glitch-hit' : ''}`}
      >
        {/* Tactical Corner Reticles & Optical Scanline */}
        <span aria-hidden="true" className={`pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 z-30 ${isMockMode ? 'border-[#FCD34D]/80' : 'border-[#00F0FF]/80'}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 z-30 ${isMockMode ? 'border-[#FCD34D]/80' : 'border-[#00F0FF]/80'}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 z-30 ${isMockMode ? 'border-[#FCD34D]/55' : 'border-[#00F0FF]/55'}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 z-30 ${isMockMode ? 'border-[#FCD34D]/55' : 'border-[#00F0FF]/55'}`} />
        <div aria-hidden="true" className={`pragmata-scan-line z-20 ${isMockMode ? 'pragmata-scan-line-amber' : ''}`} />

        {/* Top Luminous Hairline Accent */}
        <div
          className={`h-[2px] w-full bg-gradient-to-r ${
            isMockMode
              ? 'from-[#F59E0B] via-[#FCD34D]/80 to-transparent'
              : 'from-[#00F0FF] via-[#00FF9D]/70 to-transparent'
          }`}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Visual & Mission Showcase */}
          <div className="lg:col-span-5 relative flex flex-col justify-between p-7 sm:p-9 bg-[#03050A] border-b lg:border-b-0 lg:border-r border-white/[0.08] overflow-hidden">
            <img
              src={TITLE_BG}
              alt="Subterranean lab facility"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-26 title-bg-breathe"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#03050A]/92 via-[#03050A]/76 to-[#03050A]/98" />

            <div className="relative z-10 space-y-6">
              <div className="space-y-3 hero-stagger-in" style={{ animationDelay: '50ms' }}>
                <ChronosphereLogo className="w-full max-w-[270px]" glowIntensity="standard" />
                <div className={`font-mono text-xs font-semibold tracking-[0.22em] ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`}>
                  {isMockMode ? `MOCK PRACTICE EDITION · ${MOCK_TOTAL_CHALLENGES} STATIONS` : 'Macro Vision Academy · Burhanpur'}
                </div>
              </div>
              <div className="hero-stagger-in" style={{ animationDelay: '120ms' }}>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF] leading-tight">
                  {isMockMode ? 'Enter the Mock Arena' : 'Enter the Chronosphere'}
                </h2>
                <p className="text-sm sm:text-base text-[#B9C8DC] mt-2.5 leading-relaxed">
                  {isMockMode
                    ? `Practice all 12 puzzle systems plus Gate-Breaker minigames across 4 training chambers (${MOCK_TOTAL_CHALLENGES} stations). Separate logins and data — zero impact on the official competition.`
                    : 'Step inside the subterranean lab, follow TEMI through five locked sectors, and stop ECHO before Zero Hour.'}
                </p>
              </div>

              {/* TEMI Briefing Strip with Animated Optical Scanline */}
              <div className="flex items-start gap-4 pt-4 border-t border-white/[0.09] hero-stagger-in" style={{ animationDelay: '190ms' }}>
                <div
                  className={`relative w-16 h-20 rounded-xl overflow-hidden border shrink-0 portrait-float-left ${
                    isMockMode
                      ? 'border-[#F59E0B]/65 shadow-[0_0_24px_rgba(245,158,11,0.22)]'
                      : 'border-[#00F0FF]/55 shadow-[0_0_24px_rgba(0,240,255,0.2)]'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className={`pragmata-scan-line z-10 ${isMockMode ? 'pragmata-scan-line-amber' : ''}`}
                  />
                  <img
                    src={TEMI_HAPPY_IMG}
                    alt="TEMI Companion Android smiling"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0">
                  <div className={`font-mono text-xs font-bold tracking-[0.16em] ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`}>
                    TEMI · Unit 01
                  </div>
                  <p className="text-sm text-[#E7F0FA] mt-1 leading-snug">
                    {isMockMode
                      ? `“Sign in with your Mock Operator ID and Mock Access Code. Let’s warm up across all ${MOCK_TOTAL_CHALLENGES} practice consoles!”`
                      : '“Sign in with your Competition ID and access code. I will meet you at the Engineering Wing.”'}
                  </p>
                </div>
              </div>
            </div>

            {/* Crisp Operational Highlights */}
            <div
              className="relative z-10 mt-8 pt-6 border-t border-white/[0.08] space-y-3 text-sm text-[#C8D5E6] hero-stagger-in"
              style={{ animationDelay: '260ms' }}
            >
              <div className="flex items-center gap-3">
                <Compass className={`w-4 h-4 shrink-0 ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`} />
                <span>
                  {isMockMode
                    ? `4 Training Chambers · ${MOCK_TOTAL_CHALLENGES} Mock Stations`
                    : `5 Interconnected Sectors · ${TOTAL_CHALLENGES} Story Stations`}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <MousePointerClick className={`w-4 h-4 shrink-0 ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`} />
                <span>Move with Mouse Click/Hold, WASD, or Arrow Keys</span>
              </div>
              <div className="flex items-center gap-3">
                <Cpu className="w-4 h-4 text-[#00FF9D] shrink-0" />
                <span>
                  {isMockMode
                    ? '100% isolated mock database — never affects real rankings'
                    : 'Progress auto-saved securely on the school server'}
                </span>
              </div>
            </div>
          </div>

          {/* Right High-Contrast Login Form */}
          <div className="lg:col-span-7 p-7 sm:p-11 flex flex-col justify-between bg-[#060911]/95">
            <div className="space-y-7">
              <div className="flex items-center justify-between gap-4 hero-stagger-in" style={{ animationDelay: '60ms' }}>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setScreen('TITLE');
                  }}
                  className="group inline-flex items-center gap-2 text-sm font-medium text-[#B8C4D4] hover:text-[#FFFFFF] transition-colors"
                >
                  <ArrowLeft className={`w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1 ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`} />
                  <span>Return to Title</span>
                </button>
                <span className={`font-mono text-xs font-semibold tracking-[0.18em] ${isMockMode ? 'text-[#FCD34D]' : 'text-[#8EA2BC]'}`}>
                  {isMockMode ? 'Mock Arena Gateway' : 'Operator Gateway'}
                </span>
              </div>

              <div className="hero-stagger-in" style={{ animationDelay: '110ms' }}>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF]">
                  {isMockMode ? 'Mock Arena Sign In' : 'Operator Sign In'}
                </h1>
                <p className="text-base text-[#B8C4D4] mt-2">
                  {isMockMode ? (
                    <>
                      Enter your separate <strong className="text-[#FCD34D]">Mock Operator ID</strong> and{' '}
                      <strong className="text-[#FCD34D]">Mock Access Code</strong> provided by your Administrator.
                    </>
                  ) : (
                    <>
                      Enter your assigned <strong className="text-[#FFFFFF]">Competition ID</strong> and{' '}
                      <strong className="text-[#FFFFFF]">Unique Access Code</strong> provided by your competition invigilator.
                    </>
                  )}
                </p>
              </div>

              <div
                role="form"
                aria-label={isMockMode ? 'Mock Arena Sign In' : 'Operator Sign In'}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                className="space-y-5"
              >
                <div className="hero-stagger-in" style={{ animationDelay: '165ms' }}>
                  <label
                    htmlFor="comp-id"
                    className={`block text-sm font-semibold mb-2 transition-colors duration-200 ${
                      focusedField === 'id'
                        ? isMockMode
                          ? 'text-[#FCD34D]'
                          : 'text-[#00F0FF]'
                        : 'text-[#F5F8FC]'
                    }`}
                  >
                    {isMockMode ? 'Mock Operator ID' : 'Competition ID'}
                  </label>
                  <div className="relative overflow-hidden rounded-xl">
                    <input
                      id="comp-id"
                      name="operator_comp_id_nocache"
                      type="text"
                      required
                      autoFocus
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-form-type="other"
                      value={competitionId}
                      onFocus={() => setFocusedField('id')}
                      onBlur={() => setFocusedField((f) => (f === 'id' ? null : f))}
                      onChange={(e) => setCompetitionId(e.target.value)}
                      placeholder={isMockMode ? 'e.g. MOCK-101' : 'e.g. MVA-CS-1001'}
                      className={`w-full px-4 py-3.5 rounded-xl chrono-glass-well font-mono text-base uppercase tracking-wider text-[#FFFFFF] placeholder:text-[#5B687D] focus:outline-none transition-all ${
                        isMockMode
                          ? 'focus:border-[#F59E0B] focus:shadow-[0_0_0_3px_rgba(245,158,11,0.18)]'
                          : 'focus:border-[#00F0FF] focus:shadow-[0_0_0_3px_rgba(0,240,255,0.16)]'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-0 inset-x-0 h-[2px] origin-left transition-transform duration-300 ${
                        isMockMode
                          ? 'bg-gradient-to-r from-[#F59E0B] via-[#FCD34D] to-transparent'
                          : 'bg-gradient-to-r from-[#00F0FF] via-[#00FF9D] to-transparent'
                      } ${focusedField === 'id' ? 'scale-x-100' : 'scale-x-0'}`}
                    />
                  </div>
                </div>

                <div className="hero-stagger-in" style={{ animationDelay: '220ms' }}>
                  <label
                    htmlFor="access-code"
                    className={`block text-sm font-semibold mb-2 transition-colors duration-200 ${
                      focusedField === 'code'
                        ? isMockMode
                          ? 'text-[#FCD34D]'
                          : 'text-[#00F0FF]'
                        : 'text-[#F5F8FC]'
                    }`}
                  >
                    {isMockMode ? 'Mock Access Code' : 'Unique Access Code'}
                  </label>
                  <div className="relative overflow-hidden rounded-xl">
                    <input
                      id="access-code"
                      name="operator_access_token_nocache"
                      type="text"
                      required
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-form-type="other"
                      value={accessCode}
                      onFocus={() => setFocusedField('code')}
                      onBlur={() => setFocusedField((f) => (f === 'code' ? null : f))}
                      onChange={(e) => setAccessCode(e.target.value)}
                      placeholder={isMockMode ? 'Enter mock access code' : 'Enter access code'}
                      className={`w-full pl-4 pr-14 py-3.5 rounded-xl chrono-glass-well font-mono text-base uppercase tracking-wider text-[#FFFFFF] placeholder:text-[#5B687D] focus:outline-none transition-all ${
                        !showAccessCode ? 'masked-access-input' : ''
                      } ${
                        isMockMode
                          ? 'focus:border-[#F59E0B] focus:shadow-[0_0_0_3px_rgba(245,158,11,0.18)]'
                          : 'focus:border-[#00F0FF] focus:shadow-[0_0_0_3px_rgba(0,240,255,0.16)]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccessCode((v) => !v)}
                      aria-label={showAccessCode ? 'Hide access code' : 'Show access code'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-[#9BA8BC] hover:text-[#FFFFFF] hover:bg-white/[0.06] transition-colors"
                    >
                      {showAccessCode ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-0 inset-x-0 h-[2px] origin-left transition-transform duration-300 ${
                        isMockMode
                          ? 'bg-gradient-to-r from-[#F59E0B] via-[#FCD34D] to-transparent'
                          : 'bg-gradient-to-r from-[#00F0FF] via-[#00FF9D] to-transparent'
                      } ${focusedField === 'code' ? 'scale-x-100' : 'scale-x-0'}`}
                    />
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FF2A5F]/14 border border-[#FF2A5F]/80 px-4 py-3.5 text-sm font-medium text-[#FFF0F4] flex items-start gap-3"
                  >
                    <ShieldAlert className="w-5 h-5 text-[#FF4D79] shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="hero-stagger-in" style={{ animationDelay: '275ms' }}>
                  <button
                    type="button"
                    disabled={loading}
                    onMouseEnter={() => soundEngine.playMenuHover()}
                    onClick={() => void handleSubmit()}
                    className={`group btn-sheen-container w-full py-4 rounded-xl font-display font-bold text-base tracking-wider uppercase disabled:opacity-50 flex items-center justify-center gap-2.5 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 ${
                      isMockMode
                        ? 'bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#F59E0B] text-[#050810] shadow-[0_0_28px_rgba(245,158,11,0.38)] hover:brightness-110'
                        : 'chrono-btn-primary'
                    }`}
                  >
                    {loading ? (
                      <span
                        aria-hidden="true"
                        className="w-5 h-5 rounded-full border-2 border-current border-t-transparent animate-spin"
                      />
                    ) : (
                      <Lock className="w-5 h-5" />
                    )}
                    <span>
                      {loading
                        ? 'Verifying Operator...'
                        : isMockMode
                          ? 'Sign In & Enter Mock Arena'
                          : 'Sign In & Enter Facility'}
                    </span>
                    {!loading && (
                      <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-sm text-[#9BA8BC]">
              <span>
                {isMockMode
                  ? 'Official competition IDs do not work in Mock Mode.'
                  : 'Need help with your code? Ask your lab invigilator.'}
              </span>
              {onOpenAdminLogin && (
                <button
                  type="button"
                  onClick={onOpenAdminLogin}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#00FF9D] hover:text-[#FFFFFF] transition-colors whitespace-nowrap"
                >
                  <Shield className="w-4 h-4" />
                  <span>Admin Portal</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      </div>

      <DeveloperFooter />
    </div>
  );
}

/* ============================================================================
 * WAITING ROOM SCREEN (Machined Standby Deck · Single-Elevation Clarity)
 * ========================================================================== */
export function WaitingRoomScreen() {
  const bootstrap = useGameStore((s) => s.bootstrap);
  const connectionState = useGameStore((s) => s.connectionState);
  const logout = useGameStore((s) => s.logout);

  if (!bootstrap) return null;
  const isMockMode = bootstrap.mode === 'MOCK';
  const totalStations = bootstrap.totalChallenges ?? TOTAL_CHALLENGES;

  return (
    <div className="min-h-screen bg-[#020408] obsidian-grid flex flex-col justify-between relative overflow-hidden">
      <div className="absolute inset-0">
        <img
          src={CHAMBER_BG}
          alt="Chronosphere waiting chamber"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-22"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#020408]/92 via-[#020408]/86 to-[#020408]/96" />
      </div>

      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
      <div className={`relative w-full max-w-3xl chrono-glass rounded-2xl overflow-hidden modal-pop-in ${isMockMode ? '!border-[#F59E0B]/50' : '!border-[#00F0FF]/35'}`}>
        {/* Tactical Corner Reticles */}
        <span aria-hidden="true" className={`pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 z-30 ${isMockMode ? 'border-[#FCD34D]/80' : 'border-[#00F0FF]/80'}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 z-30 ${isMockMode ? 'border-[#FCD34D]/80' : 'border-[#00F0FF]/80'}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 z-30 ${isMockMode ? 'border-[#FCD34D]/55' : 'border-[#00F0FF]/55'}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 z-30 ${isMockMode ? 'border-[#FCD34D]/55' : 'border-[#00F0FF]/55'}`} />

        {/* Animated Standby Readiness Sweep */}
        <div className="relative h-1 w-full bg-[#111826] overflow-hidden">
          <div className={`absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent ${isMockMode ? 'via-[#F59E0B]' : 'via-[#00F0FF]'} to-transparent standby-bar-sweep`} />
        </div>

        <div className="p-7 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
            <div className="relative shrink-0">
              <img
                src={TEMI_IMG}
                alt="TEMI Android"
                referrerPolicy="no-referrer"
                className={`w-24 h-28 rounded-xl object-cover object-top border ${isMockMode ? 'border-[#F59E0B]/60' : 'border-[#00F0FF]/55 shadow-[0_0_28px_rgba(0,240,255,0.2)]'}`}
              />
            </div>
            <div className="space-y-2">
              <div className={`font-mono text-xs sm:text-sm font-bold tracking-[0.22em] ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`}>
                {isMockMode ? `MOCK PRACTICE EDITION · ${totalStations} STATIONS` : 'Operator Authenticated · Standby Ready'}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF]">
                {isMockMode ? 'Waiting for Mock Session Start' : 'Waiting for Batch Start'}
              </h1>
              <p className="text-base text-[#B8C4D4] leading-relaxed">
                Keep this window open. Your mission launches automatically the instant your administrator starts the batch.
              </p>
            </div>
          </div>

          {/* Single-Elevation Operator Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-y border-white/[0.09] py-5">
            <div className="px-3 py-2 sm:py-0 first:pl-0">
              <div className="text-xs font-mono text-[#8697AE]">Student</div>
              <div className="text-base font-bold text-[#FFFFFF] mt-1 truncate">{bootstrap.student.fullName}</div>
            </div>
            <div className="px-3 py-2 sm:py-0">
              <div className="text-xs font-mono text-[#8697AE]">Class</div>
              <div className="text-base font-bold text-[#FFFFFF] mt-1 tabular-nums">
                Class {bootstrap.student.className} · {bootstrap.student.section}
              </div>
            </div>
            <div className="px-3 py-2 sm:py-0">
              <div className="text-xs font-mono text-[#8697AE]">Operator ID</div>
              <div className={`font-mono text-base font-bold mt-1 ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`}>
                {bootstrap.student.competitionId}
              </div>
            </div>
            <div className="px-3 py-2 sm:py-0">
              <div className="text-xs font-mono text-[#8697AE]">Server Link</div>
              <div className="text-base font-bold mt-1 flex items-center gap-2">
                {connectionState === 'CONNECTED' ? (
                  <>
                    <Wifi className="w-4 h-4 text-[#00FF9D]" />
                    <span className="text-[#00FF9D]">Connected</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-4 h-4 text-[#FFB800]" />
                    <span className="text-[#FFB800]">Reconnecting</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="chrono-glass-well rounded-xl p-5 text-sm sm:text-base text-[#D6E0EE] space-y-2.5">
            <div className={`font-display text-base font-bold ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`}>
              {isMockMode ? 'Mock Arena Briefing' : 'Mission Briefing'}
            </div>
            <p>
              · <strong className="text-white">Personal Stopwatch:</strong> Your stopwatch runs only while you are logged in to an active batch — it pauses if you sign out and resumes when you return until you complete all <strong className="text-white">{totalStations} stations</strong>.
            </p>
            <p className="flex flex-wrap items-center gap-1.5">
              <span>· Move with</span>
              <kbd className="chrono-kbd">W</kbd>
              <kbd className="chrono-kbd">A</kbd>
              <kbd className="chrono-kbd">S</kbd>
              <kbd className="chrono-kbd">D</kbd>
              <span>, Arrow Keys, or Left Click. Hold</span>
              <kbd className="chrono-kbd">Shift</kbd>
              <span>to sprint, press</span>
              <kbd className="chrono-kbd">M</kbd>
              <span>for Map,</span>
              <kbd className="chrono-kbd">J</kbd>
              <span>for Journal.</span>
            </p>
            <p>
              · Click any station or press <kbd className="chrono-kbd">E</kbd> / <kbd className="chrono-kbd">Space</kbd> nearby to open its challenge.
            </p>
            <p>
              · Rankings prioritize total <strong className="text-[#00FF9D]">Correct</strong> answers first, then fastest official stopwatch time.
            </p>
          </div>

          <div className="flex items-center justify-between text-sm text-[#9BA8BC]">
            <span className="font-mono">
              Operator ID: <strong className="text-white">{bootstrap.student.competitionId}</strong>
            </span>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg chrono-btn-ghost hover:border-[#FF2A5F] text-[#F5F8FC] font-semibold"
            >
              <LogOut className="w-4 h-4 text-[#FF4D79]" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
      </div>

      <DeveloperFooter />
    </div>
  );
}

/* ============================================================================
 * OFFICIAL COMPLETION COMMENDATION SCREEN
 * ========================================================================== */
export function CompletionScreen() {
  const bootstrap = useGameStore((s) => s.bootstrap);
  const maxStreak = useGameStore((s) => s.maxStreak);
  const logout = useGameStore((s) => s.logout);
  if (!bootstrap) return null;

  const isMockMode = bootstrap.mode === 'MOCK';
  const totalStations = bootstrap.totalChallenges ?? TOTAL_CHALLENGES;
  const rec = bootstrap.completionRecord;
  const elapsed = rec ? formatDurationMs(rec.officialElapsedMs) : '—';
  const correct = rec?.correctChallenges ?? bootstrap.progress.correctChallenges.length;
  const incorrect = rec?.incorrectChallenges ?? bootstrap.progress.incorrectChallenges.length;
  const resolved = rec?.completedChallenges ?? bootstrap.progress.completedChallenges.length;
  const gateBonus = rec?.minigameBonusPoints ?? bootstrap.progress.minigameBonusPoints ?? 0;
  const accuracy = resolved > 0 ? Math.round((correct / resolved) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#020408] obsidian-grid flex flex-col justify-between relative overflow-hidden">
      <div className="absolute inset-0">
        <img
          src={CHAMBER_BG}
          alt="Chronosphere restored"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-24"
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,255,157,0.14)_0%,rgba(2,4,8,0.94)_65%)]" />
      </div>

      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
      <div className={`relative w-full max-w-4xl chrono-glass rounded-2xl overflow-hidden text-center modal-pop-in ${isMockMode ? 'border-[#F59E0B]/55' : 'border-[#00FF9D]/55'}`}>
        <span aria-hidden="true" className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-[#00FF9D]/80 z-30" />
        <span aria-hidden="true" className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-[#00FF9D]/80 z-30" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-[#00FF9D]/55 z-30" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-[#00FF9D]/55 z-30" />
        <div aria-hidden="true" className={`pragmata-scan-line z-20 ${isMockMode ? 'pragmata-scan-line-amber' : ''}`} />
        <div className={`h-[3px] w-full bg-gradient-to-r ${isMockMode ? 'from-[#F59E0B] via-[#FCD34D] to-[#00FF9D]' : 'from-[#00F0FF] via-[#00FF9D] to-[#00F0FF]'}`} />

        <div className="p-8 sm:p-11 space-y-8">
          <div className="space-y-3">
            <div className="flex justify-center mb-3">
              <ChronosphereLogo className="w-full max-w-[290px]" glowIntensity="standard" />
            </div>
            <div className="flex items-center justify-center">
              <div className="relative">
                <img
                  src={TEMI_HAPPY_IMG}
                  alt="TEMI celebrating completion"
                  referrerPolicy="no-referrer"
                  className="w-24 h-28 rounded-2xl object-cover object-top border border-[#00FF9D]/80 shadow-[0_0_40px_rgba(0,255,157,0.28)]"
                />
                <span className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-[#04140D] border border-[#00FF9D] flex items-center justify-center shadow-lg">
                  <Award className="w-4 h-4 text-[#00FF9D]" />
                </span>
              </div>
            </div>

            <div className={`font-mono text-xs sm:text-sm font-bold tracking-[0.28em] flex items-center justify-center gap-2 pt-2 ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`}>
              <CheckCircle2 className="w-4 h-4 text-[#00FF9D]" />
              <span>{isMockMode ? `Mock Practice Arena — ${totalStations} Stations Cleared` : `Project Zero — All ${totalStations} Stations Cleared`}</span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold chrono-title-glow">
              {isMockMode ? 'MOCK RUN COMPLETE' : 'MISSION COMPLETE'}
            </h1>
          </div>

          <div className="chrono-glass-well rounded-xl p-6 text-left space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-5">
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Operator</div>
                <div className="text-base font-bold text-[#FFFFFF] mt-1">{bootstrap.student.fullName}</div>
              </div>
              <div>
                <div className="text-xs font-mono text-[#8697AE]">{isMockMode ? 'Mock Operator ID' : 'Competition ID'}</div>
                <div className={`font-mono text-base font-bold mt-1 ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`}>{bootstrap.student.competitionId}</div>
              </div>
              <div>
                <div className="text-xs font-mono text-[#8697AE]">{isMockMode ? 'Practice Time' : 'Official Time'}</div>
                <div className="font-mono text-xl font-extrabold text-[#FFFFFF] mt-0.5 tabular-nums">{elapsed}</div>
              </div>
            </div>

            <div className={`grid gap-4 pt-4 border-t border-white/[0.08] ${gateBonus > 0 || maxStreak >= 2 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Correct</div>
                <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#00FF9D] mt-1 tabular-nums">
                  {correct}<span className="text-sm text-[#6E8099] font-normal">/{totalStations}</span>
                </div>
              </div>
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Incorrect</div>
                <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#FFB800] mt-1 tabular-nums">
                  {incorrect}<span className="text-sm text-[#6E8099] font-normal">/{totalStations}</span>
                </div>
              </div>
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Accuracy</div>
                <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#00F0FF] mt-1 tabular-nums">
                  {accuracy}%
                </div>
              </div>
              {gateBonus > 0 ? (
                <div>
                  <div className="text-xs font-mono text-[#00F0FF]">Gate Bonus</div>
                  <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#00F0FF] mt-1 tabular-nums">
                    +{gateBonus}
                  </div>
                </div>
              ) : maxStreak >= 2 ? (
                <div>
                  <div className="text-xs font-mono text-[#FFD166] inline-flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" /> Peak Streak
                  </div>
                  <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#FFD166] mt-1 tabular-nums">
                    ×{maxStreak}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Visual Accuracy Bar */}
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-[#0E1420] overflow-hidden flex">
                <div
                  className="h-full bg-[#00FF9D]"
                  style={{ width: `${(correct / Math.max(1, totalStations)) * 100}%` }}
                />
                <div
                  className="h-full bg-[#FFB800]"
                  style={{ width: `${(incorrect / Math.max(1, totalStations)) * 100}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#8E9FB6]">
                <span>Submission Status</span>
                <span className={isMockMode ? 'text-[#FCD34D] font-bold' : 'text-[#00FF9D] font-bold'}>
                  {isMockMode ? 'Mock Practice Recorded · Isolated from Real Leaderboard' : 'Recorded · Pending Official Review'}
                </span>
              </div>
            </div>
          </div>

          <ParticipationCertificate
            participant={{
              fullName: bootstrap.student.fullName,
              competitionId: bootstrap.student.competitionId,
              className: bootstrap.student.className,
              section: bootstrap.student.section,
              mode: bootstrap.mode ?? 'REAL',
              resolvedCount: resolved,
              totalChallenges: totalStations,
              issuedAt: rec?.recordedAt ?? bootstrap.progress.completedGameAt ?? bootstrap.batch.serverNow,
            }}
          />

          <p className="text-sm sm:text-base text-[#C8D4E3] leading-relaxed max-w-xl mx-auto">
            {isMockMode
              ? 'Great warm-up! Your Mock Practice run has been recorded in the isolated Mock Arena leaderboard. You are ready for the official 100-station Chronosphere competition.'
              : 'Your score and official time have been permanently recorded on the competition server. Official results will be announced by the Organizing Committee.'}
          </p>

          <button
            type="button"
            onClick={() => logout()}
            className="px-8 py-3.5 text-base font-bold chrono-btn-ghost text-[#FFFFFF] rounded-xl cursor-pointer"
          >
            Close Session
          </button>
        </div>
      </div>
      </div>

      <DeveloperFooter />
    </div>
  );
}

/* ============================================================================
 * SESSION EXPIRED SCREEN
 * ========================================================================== */
export function ExpiredScreen() {
  const bootstrap = useGameStore((s) => s.bootstrap);
  const logout = useGameStore((s) => s.logout);

  const totalStations = bootstrap?.totalChallenges ?? TOTAL_CHALLENGES;
  const correct = bootstrap?.progress.correctChallenges.length ?? 0;
  const incorrect = bootstrap?.progress.incorrectChallenges.length ?? 0;
  const resolved = bootstrap?.progress.completedChallenges.length ?? 0;

  return (
    <div className="min-h-screen bg-[#020408] obsidian-grid flex flex-col justify-between">
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
      <div className="relative w-full max-w-4xl chrono-glass border-[#FF2A5F]/55 rounded-2xl overflow-hidden text-center modal-pop-in">
        <span aria-hidden="true" className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-[#FF2A5F]/80 z-30" />
        <span aria-hidden="true" className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-[#FF2A5F]/80 z-30" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-[#FF2A5F]/55 z-30" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-[#FF2A5F]/55 z-30" />
        <div className="h-[3px] w-full bg-gradient-to-r from-transparent via-[#FF2A5F] to-transparent" />
        <div className="p-6 sm:p-10 space-y-6">
          <Clock className="w-12 h-12 text-[#FF4D79] mx-auto" />
          <div className="space-y-2">
            <div className="font-mono text-xs sm:text-sm font-bold tracking-[0.22em] text-[#FF4D79]">
              Batch Concluded by Administrator
            </div>
            <h1 className="font-display text-3xl font-bold text-[#FFFFFF]">
              {bootstrap?.mode === 'MOCK' ? 'Mock Practice Batch Closed' : 'Competition Batch Closed'}
            </h1>
            <p className="text-base text-[#B8C4D4] leading-relaxed max-w-2xl mx-auto">
              Your batch administrator has closed this session. All completed progress and stopwatch records have been saved on the server, and your Certificate of Participation is ready below.
            </p>
          </div>

          {bootstrap && (
            <>
              <div className="chrono-glass-well rounded-xl p-5 space-y-2 text-base font-mono text-[#F5F8FC]">
                <div className="font-bold">
                  {bootstrap.student.fullName} ({bootstrap.student.competitionId})
                </div>
                <div className="text-sm pt-2 flex flex-wrap items-center justify-center gap-5 tabular-nums">
                  <span className="text-[#D2DCEB]">Resolved: {resolved}/{totalStations}</span>
                  <span className="text-[#00FF9D] font-bold">Correct: {correct}</span>
                  <span className="text-[#FFB800] font-bold">Incorrect: {incorrect}</span>
                </div>
              </div>

              <ParticipationCertificate
                participant={{
                  fullName: bootstrap.student.fullName,
                  competitionId: bootstrap.student.competitionId,
                  className: bootstrap.student.className,
                  section: bootstrap.student.section,
                  mode: bootstrap.mode ?? 'REAL',
                  resolvedCount: resolved,
                  totalChallenges: totalStations,
                  issuedAt: bootstrap.batch.closedAt ?? bootstrap.batch.serverNow,
                }}
              />
            </>
          )}

          <button
            type="button"
            onClick={() => logout()}
            className="px-8 py-3.5 text-base font-bold chrono-btn-ghost text-[#FFFFFF] rounded-xl cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
      </div>

      <DeveloperFooter />
    </div>
  );
}
