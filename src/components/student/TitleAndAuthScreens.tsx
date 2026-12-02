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
import { TOTAL_CHALLENGES } from '../../shared/types.ts';
import { ECHO_PORTRAIT_SRC, TEMI_EXPRESSIONS } from '../../shared/temiExpressions.ts';
import { ChronosphereLogo } from '../shared/ChronosphereLogo.tsx';
import { DeveloperFooter } from '../shared/DeveloperFooter.tsx';

const TITLE_BG = '/src/assets/images/sector_lab_environment_1795774813947.jpg';
const CHAMBER_BG = '/src/assets/images/temporal_sector_chamber_1795774814711.jpg';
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
  const pointerRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motes = Array.from({ length: 54 }, (_, i) => ({
      x: ((i * 211) % 1000) / 1000,
      y: ((i * 389) % 1000) / 1000,
      r: 0.9 + (i % 4) * 0.65,
      vy: 0.012 + (i % 5) * 0.008,
      vx: ((i % 7) - 3) * 0.004,
      depth: 0.4 + (i % 4) * 0.25,
      tone: i % 5 === 0 ? '0, 255, 157' : i % 7 === 0 ? '255, 42, 95' : '0, 240, 255',
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 26;
      pointerRef.current.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 18;
    };

    window.addEventListener('resize', resize);
    if (!reducedMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    let rafId = 0;
    const render = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const t = reducedMotion ? 1 : now * 0.001;
      const p = pointerRef.current;
      p.x += (p.tx - p.x) * 0.05;
      p.y += (p.ty - p.y) * 0.05;

      ctx.clearRect(0, 0, w, h);

      // Subtle precision orbital compass ticks on pure pitch black (no foggy wash)
      const cx = w * 0.5 + p.x * 0.5;
      const cy = h * 0.49 + p.y * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      const ringR = Math.min(w, h) * 0.34;
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.11)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2 + t * 0.035;
        const inner = i % 4 === 0 ? ringR - 11 : ringR - 5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * ringR, Math.sin(a) * ringR);
        ctx.stroke();
      }
      ctx.restore();

      // Floating luminous dust motes
      for (const m of motes) {
        const mx = (((m.x + t * m.vx + 10) % 1) * w) + p.x * m.depth;
        const my = (((m.y - t * m.vy + 10) % 1) * h) + p.y * m.depth;
        const alpha = 0.18 + 0.28 * Math.sin(t * 1.9 + m.x * 16);
        ctx.fillStyle = `rgba(${m.tone}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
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
      {/* Pure Pitch-Black OLED Backdrop with Exact High-Contrast Center Lab Silhouette */}
      <div className="absolute inset-0 bg-[#000000]">
        <img
          src={TITLE_BG}
          alt="Chronosphere subterranean research laboratory"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-40 contrast-[1.35] brightness-[0.85] saturate-[1.15] scale-[1.02]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#000000]/92 via-transparent to-[#000000]/96" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_54%_60%_at_50%_50%,transparent_0%,rgba(0,0,0,0.52)_55%,#000000_86%)]" />
      </div>

      {/* Subtle Orbital Motes */}
      <TitleAmbientCanvas reducedMotion={settings.reducedMotion} />

      {/* Crisp Concentric Dashed Temporal Rings */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="relative w-[620px] h-[620px] max-w-[90vw] max-h-[90vw] opacity-42">
          <svg viewBox="0 0 400 400" className="w-full h-full animate-ring-slow">
            <circle cx="200" cy="200" r="190" fill="none" stroke="#00F0FF" strokeWidth="1.2" strokeDasharray="16 10" />
            <circle cx="200" cy="200" r="154" fill="none" stroke="#00FF9D" strokeWidth="1.2" strokeOpacity="0.68" strokeDasharray="58 18" />
          </svg>
          <svg viewBox="0 0 400 400" className="w-full h-full absolute inset-0 animate-ring-reverse">
            <circle cx="200" cy="200" r="118" fill="none" stroke="#00F0FF" strokeWidth="1.1" strokeOpacity="0.58" strokeDasharray="6 14" />
          </svg>
        </div>
      </div>

      {/* Elevated Character Dossiers on Wide Viewports (TEMI Left · ECHO Right) */}
      <aside className="hidden xl:flex flex-col absolute left-8 bottom-20 w-60 rounded-2xl overflow-hidden bg-[#000000] border border-[#00F0FF]/40 shadow-[0_24px_60px_rgba(0,0,0,0.95)] pointer-events-none">
        <div className="h-64 overflow-hidden relative bg-[#000000]">
          <img
            src={TEMI_IMG}
            alt="TEMI realistic companion android portrait"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top scale-[1.02]"
          />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#000000] via-[#000000]/55 to-transparent" />
          <span className="absolute top-2.5 left-2.5 w-3 h-3 border-t border-l border-[#00F0FF]" />
          <span className="absolute top-2.5 right-2.5 w-3 h-3 border-t border-r border-[#00F0FF]" />
        </div>
        <div className="px-4 py-3.5 border-t border-[#141C28] bg-[#000000]">
          <div className="font-mono text-[11px] font-bold tracking-[0.2em] text-[#00F0FF]">TEMI · UNIT 01</div>
          <div className="text-xs text-[#C6D3E3] mt-0.5">Facility Companion Android</div>
        </div>
      </aside>

      <aside className="hidden xl:flex flex-col absolute right-8 bottom-20 w-60 rounded-2xl overflow-hidden bg-[#000000] border border-[#FF2A5F]/45 shadow-[0_24px_60px_rgba(0,0,0,0.95)] pointer-events-none">
        <div className="h-64 overflow-hidden relative bg-[#000000]">
          <img
            src={ECHO_IMG}
            alt="ECHO realistic rogue android portrait"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top scale-[1.02]"
          />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#000000] via-[#000000]/55 to-transparent" />
          <span className="absolute top-2.5 left-2.5 w-3 h-3 border-t border-l border-[#FF2A5F]" />
          <span className="absolute top-2.5 right-2.5 w-3 h-3 border-t border-r border-[#FF2A5F]" />
        </div>
        <div className="px-4 py-3.5 border-t border-[#2A111A] bg-[#000000] text-right">
          <div className="font-mono text-[11px] font-bold tracking-[0.2em] text-[#FF4D79]">ECHO · ROGUE CORE</div>
          <div className="text-xs text-[#D1BCC4] mt-0.5">Shadow Facility Intelligence</div>
        </div>
      </aside>

      {/* Clean 3-Zone Institutional Header */}
      <header className="relative z-10 px-6 sm:px-10 py-4 flex items-center justify-between gap-8 border-b border-white/[0.08] bg-[#000000]">
        <div className="font-display text-sm sm:text-base font-bold tracking-[0.16em] text-[#F5F8FC] whitespace-nowrap shrink-0">
          Macro Vision Academy, Burhanpur
        </div>

        <div className="hidden lg:flex items-center gap-2.5 font-mono text-xs tracking-[0.18em] text-[#9EB2CB] whitespace-nowrap shrink-0">
          <span className="text-[#00F0FF] font-semibold">MVA Chronosphere</span>
          <span aria-hidden="true" className="text-[#3C4B62]">·</span>
          <span>Official Competition</span>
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
          <div className="font-mono text-xs sm:text-sm font-semibold tracking-[0.34em] text-[#00F0FF]/90">
            MVA CHRONOSPHERE PRESENTS
          </div>

          <h1 className="w-full flex justify-center py-1">
            <span className="sr-only">CHRONOSPHERE — Ahead of Time</span>
            <ChronosphereLogo
              className="w-full max-w-[320px] sm:max-w-[560px] lg:max-w-[680px]"
              glowIntensity="hero"
            />
          </h1>

          <div className="flex items-center justify-center gap-4 pt-1">
            <span className="h-px w-12 sm:w-20 bg-gradient-to-r from-transparent to-[#00FF9D]/75" aria-hidden="true" />
            <span className="font-display text-xl sm:text-3xl font-semibold tracking-[0.44em] text-[#00FF9D]">
              ZERO HOUR
            </span>
            <span className="h-px w-12 sm:w-20 bg-gradient-to-l from-transparent to-[#00FF9D]/75" aria-hidden="true" />
          </div>

          <p className="text-base sm:text-xl text-[#D4E0EE] max-w-xl mx-auto pt-2 leading-relaxed">
            &ldquo;Time is not what you think it is.&rdquo;
          </p>
        </div>

        {/* Tactile Primary Action Bar */}
        <nav
          className="mt-10 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5"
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
            className="w-64 sm:w-auto px-9 py-4 rounded-xl chrono-btn-primary font-display font-bold text-base tracking-wider uppercase whitespace-nowrap shrink-0 flex items-center justify-center gap-2.5"
          >
            <KeyRound className="w-5 h-5" />
            <span>Operator Login</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onMouseEnter={() => soundEngine.playMenuHover()}
            onClick={() => {
              soundEngine.unlockNow();
              soundEngine.playMenuConfirm();
              setRulesOpen(true);
            }}
            className="w-64 sm:w-auto px-6 py-4 rounded-xl chrono-btn-ghost border-[#00F0FF]/40 hover:border-[#00F0FF] text-[#F5F8FC] text-base font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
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
            className="w-64 sm:w-auto px-6 py-4 rounded-xl chrono-btn-ghost text-[#F5F8FC] text-base font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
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
            className="w-64 sm:w-auto px-6 py-4 rounded-xl chrono-btn-ghost text-[#F5F8FC] text-base font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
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
            className="w-64 sm:w-auto px-6 py-4 rounded-xl chrono-btn-ghost border-[#00FF9D]/45 hover:border-[#00FF9D] text-[#F5F8FC] text-base font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
          >
            <Shield className="w-4 h-4 text-[#00FF9D]" />
            <span>Admin Login</span>
          </button>
        </nav>

        {/* Clean Unboxed 5-Sector Mission Itinerary */}
        <div className="mt-10 hidden md:flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs font-mono text-[#8FA2BC] max-w-3xl">
          {SECTOR_ITINERARY.map((sector, idx) => (
            <span key={sector} className="inline-flex items-center gap-3">
              <span className={idx === 0 ? 'text-[#D6E6F8] font-semibold' : ''}>{sector}</span>
              {idx < SECTOR_ITINERARY.length - 1 && (
                <span aria-hidden="true" className="text-[#334157]">→</span>
              )}
            </span>
          ))}
        </div>
      </main>

      <DeveloperFooter
        subtitle={`Five Sectors · ${TOTAL_CHALLENGES} Interactive Challenges · Python, Logic & Physics Trials · Server-Synchronized`}
      />
    </div>
  );
}

/* ============================================================================
 * OPERATOR LOGIN SCREEN (Machined Split-Panel · High-Contrast · Optical Focus)
 * ========================================================================== */
export function OperatorLoginScreen({ onOpenAdminLogin }: { onOpenAdminLogin?: () => void }) {
  const setScreen = useGameStore((s) => s.setScreen);
  const setAuthSession = useGameStore((s) => s.setAuthSession);

  const [competitionId, setCompetitionId] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          competitionId: competitionId.trim().toUpperCase(),
          accessCode: accessCode.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        soundEngine.playReject();
        setError(data.error || 'Authentication failed. Check your Competition ID and Access Code.');
        setLoading(false);
        return;
      }
      soundEngine.playSuccess();
      setAuthSession(data.token, data.bootstrap);
    } catch {
      setError('Unable to reach the competition server. Check your network connection.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020408] obsidian-grid flex flex-col justify-between relative overflow-hidden">
      {/* Ambient Chamber Backdrop */}
      <div className="absolute inset-0">
        <img
          src={CHAMBER_BG}
          alt="Chronosphere Temporal Chamber"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-22"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#020408]/95 via-[#050811]/86 to-[#020408]/96" />
      </div>

      {/* Full-Presence Split Authentication Shell */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl rounded-2xl overflow-hidden chrono-glass modal-pop-in">
        {/* Top Luminous Hairline Accent */}
        <div className="h-[2px] w-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D]/70 to-transparent" />

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Visual & Mission Showcase */}
          <div className="lg:col-span-5 relative flex flex-col justify-between p-7 sm:p-9 bg-[#03050A] border-b lg:border-b-0 lg:border-r border-white/[0.08] overflow-hidden">
            <img
              src={TITLE_BG}
              alt="Subterranean lab facility"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-25"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#03050A]/92 via-[#03050A]/76 to-[#03050A]/98" />

            <div className="relative z-10 space-y-6">
              <div className="space-y-3">
                <ChronosphereLogo className="w-full max-w-[270px]" glowIntensity="standard" />
                <div className="font-mono text-xs font-semibold tracking-[0.22em] text-[#00F0FF]">
                  Macro Vision Academy · Burhanpur
                </div>
              </div>
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF] leading-tight">
                  Enter the Chronosphere
                </h2>
                <p className="text-sm sm:text-base text-[#B9C8DC] mt-2.5 leading-relaxed">
                  Step inside the subterranean lab, follow TEMI through five locked sectors, and stop ECHO before Zero Hour.
                </p>
              </div>

              {/* TEMI Briefing Strip (clean unboxed separation, no heavy nested box) */}
              <div className="flex items-start gap-4 pt-4 border-t border-white/[0.09]">
                <img
                  src={TEMI_HAPPY_IMG}
                  alt="TEMI Companion Android smiling"
                  referrerPolicy="no-referrer"
                  className="w-16 h-20 rounded-xl object-cover object-top border border-[#00F0FF]/55 shadow-[0_0_24px_rgba(0,240,255,0.18)] shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold tracking-[0.16em] text-[#00F0FF]">
                    TEMI · Unit 01
                  </div>
                  <p className="text-sm text-[#E7F0FA] mt-1 leading-snug">
                    &ldquo;Sign in with your Competition ID and access code. I will meet you at the Engineering Wing.&rdquo;
                  </p>
                </div>
              </div>
            </div>

            {/* Crisp Operational Highlights */}
            <div className="relative z-10 mt-8 pt-6 border-t border-white/[0.08] space-y-3 text-sm text-[#C8D5E6]">
              <div className="flex items-center gap-3">
                <Compass className="w-4 h-4 text-[#00F0FF] shrink-0" />
                <span>5 Interconnected Sectors · {TOTAL_CHALLENGES} Story Stations</span>
              </div>
              <div className="flex items-center gap-3">
                <MousePointerClick className="w-4 h-4 text-[#00F0FF] shrink-0" />
                <span>Move with Mouse Click/Hold, WASD, or Arrow Keys</span>
              </div>
              <div className="flex items-center gap-3">
                <Cpu className="w-4 h-4 text-[#00FF9D] shrink-0" />
                <span>Progress auto-saved securely on the school server</span>
              </div>
            </div>
          </div>

          {/* Right High-Contrast Login Form */}
          <div className="lg:col-span-7 p-7 sm:p-11 flex flex-col justify-between bg-[#060911]/95">
            <div className="space-y-7">
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setScreen('TITLE');
                  }}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#B8C4D4] hover:text-[#FFFFFF] transition-colors"
                >
                  <ArrowLeft className="w-4 h-4 text-[#00F0FF]" />
                  <span>Return to Title</span>
                </button>
                <span className="font-mono text-xs font-semibold tracking-[0.18em] text-[#8EA2BC]">
                  Operator Gateway
                </span>
              </div>

              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF]">
                  Operator Sign In
                </h1>
                <p className="text-base text-[#B8C4D4] mt-2">
                  Enter your assigned <strong className="text-[#FFFFFF]">Competition ID</strong> and{' '}
                  <strong className="text-[#FFFFFF]">Unique Access Code</strong> from your batch roster sheet.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label htmlFor="comp-id" className="block text-sm font-semibold text-[#F5F8FC] mb-2">
                    Competition ID
                  </label>
                  <input
                    id="comp-id"
                    type="text"
                    required
                    autoFocus
                    autoComplete="off"
                    value={competitionId}
                    onChange={(e) => setCompetitionId(e.target.value)}
                    placeholder="e.g. MVA-CS-1001"
                    className="w-full px-4 py-3.5 rounded-xl chrono-glass-well font-mono text-base uppercase tracking-wider text-[#FFFFFF] placeholder:text-[#5B687D] focus:outline-none focus:border-[#00F0FF] focus:shadow-[0_0_0_3px_rgba(0,240,255,0.16)] transition-all"
                  />
                </div>

                <div>
                  <label htmlFor="access-code" className="block text-sm font-semibold text-[#F5F8FC] mb-2">
                    Unique Access Code
                  </label>
                  <div className="relative">
                    <input
                      id="access-code"
                      type={showAccessCode ? 'text' : 'password'}
                      required
                      autoComplete="off"
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value)}
                      placeholder="Enter access code"
                      className="w-full pl-4 pr-14 py-3.5 rounded-xl chrono-glass-well font-mono text-base uppercase tracking-wider text-[#FFFFFF] placeholder:text-[#5B687D] focus:outline-none focus:border-[#00F0FF] focus:shadow-[0_0_0_3px_rgba(0,240,255,0.16)] transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccessCode((v) => !v)}
                      aria-label={showAccessCode ? 'Hide access code' : 'Show access code'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-[#9BA8BC] hover:text-[#FFFFFF] hover:bg-white/[0.06] transition-colors"
                    >
                      {showAccessCode ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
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

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-4 rounded-xl chrono-btn-primary font-display font-bold text-base tracking-wider uppercase disabled:opacity-50 flex items-center justify-center gap-2.5"
                >
                  <Lock className="w-5 h-5" />
                  <span>{loading ? 'Verifying Operator...' : 'Sign In & Enter Facility'}</span>
                </button>
              </form>
            </div>

            <div className="mt-8 pt-5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-sm text-[#9BA8BC]">
              <span>Need help with your code? Ask your batch invigilator.</span>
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
      <div className="w-full max-w-3xl chrono-glass rounded-2xl overflow-hidden modal-pop-in">
        {/* Animated Standby Readiness Sweep */}
        <div className="relative h-1 w-full bg-[#111826] overflow-hidden">
          <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#00F0FF] to-transparent standby-bar-sweep" />
        </div>

        <div className="p-7 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
            <div className="relative shrink-0">
              <img
                src={TEMI_IMG}
                alt="TEMI Android"
                referrerPolicy="no-referrer"
                className="w-24 h-28 rounded-xl object-cover object-top border border-[#00F0FF]/55 shadow-[0_0_28px_rgba(0,240,255,0.2)]"
              />
            </div>
            <div className="space-y-2">
              <div className="font-mono text-xs sm:text-sm font-bold tracking-[0.22em] text-[#00F0FF]">
                Operator Authenticated · Standby Ready
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF]">
                Waiting for Batch Start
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
              <div className="text-xs font-mono text-[#8697AE]">Assigned Batch</div>
              <div className="font-mono text-base font-bold text-[#00F0FF] mt-1">
                {bootstrap.batch.batchCode}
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
            <div className="font-display text-base font-bold text-[#00F0FF]">Mission Briefing</div>
            <p>
              · <strong className="text-white">Personal Stopwatch:</strong> Your stopwatch runs only while you are logged in to an active batch — it pauses if you sign out and resumes when you return until you complete all <strong className="text-white">{TOTAL_CHALLENGES} stations</strong>.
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
  const logout = useGameStore((s) => s.logout);
  if (!bootstrap) return null;

  const rec = bootstrap.completionRecord;
  const elapsed = rec ? formatDurationMs(rec.officialElapsedMs) : '—';
  const correct = rec?.correctChallenges ?? bootstrap.progress.correctChallenges.length;
  const incorrect = rec?.incorrectChallenges ?? bootstrap.progress.incorrectChallenges.length;
  const resolved = rec?.completedChallenges ?? bootstrap.progress.completedChallenges.length;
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
      <div className="w-full max-w-3xl chrono-glass border-[#00FF9D]/45 rounded-2xl overflow-hidden text-center modal-pop-in">
        <div className="h-[3px] w-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D] to-[#00F0FF]" />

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

            <div className="font-mono text-xs sm:text-sm font-bold tracking-[0.28em] text-[#00F0FF] flex items-center justify-center gap-2 pt-2">
              <CheckCircle2 className="w-4 h-4 text-[#00FF9D]" />
              <span>Project Zero — Phase One Complete</span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold chrono-title-glow">
              MISSION COMPLETE
            </h1>
          </div>

          <div className="chrono-glass-well rounded-xl p-6 text-left space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-5">
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Operator</div>
                <div className="text-base font-bold text-[#FFFFFF] mt-1">{bootstrap.student.fullName}</div>
              </div>
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Competition ID</div>
                <div className="font-mono text-base font-bold text-[#00F0FF] mt-1">{bootstrap.student.competitionId}</div>
              </div>
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Official Time</div>
                <div className="font-mono text-xl font-extrabold text-[#FFFFFF] mt-0.5 tabular-nums">{elapsed}</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/[0.08]">
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Correct</div>
                <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#00FF9D] mt-1 tabular-nums">
                  {correct}<span className="text-sm text-[#6E8099] font-normal">/{TOTAL_CHALLENGES}</span>
                </div>
              </div>
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Incorrect</div>
                <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#FFB800] mt-1 tabular-nums">
                  {incorrect}<span className="text-sm text-[#6E8099] font-normal">/{TOTAL_CHALLENGES}</span>
                </div>
              </div>
              <div>
                <div className="text-xs font-mono text-[#8697AE]">Accuracy</div>
                <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#00F0FF] mt-1 tabular-nums">
                  {accuracy}%
                </div>
              </div>
            </div>

            {/* Visual Accuracy Bar */}
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-[#0E1420] overflow-hidden flex">
                <div
                  className="h-full bg-[#00FF9D]"
                  style={{ width: `${(correct / TOTAL_CHALLENGES) * 100}%` }}
                />
                <div
                  className="h-full bg-[#FFB800]"
                  style={{ width: `${(incorrect / TOTAL_CHALLENGES) * 100}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#8E9FB6]">
                <span>Submission Status</span>
                <span className="text-[#00FF9D] font-bold">Recorded · Pending Official Review</span>
              </div>
            </div>
          </div>

          <p className="text-sm sm:text-base text-[#C8D4E3] leading-relaxed max-w-xl mx-auto">
            Your score and official time have been permanently recorded on the competition server. Qualification results will be announced after all batches conclude.
          </p>

          <button
            type="button"
            onClick={() => logout()}
            className="px-8 py-3.5 text-base font-bold chrono-btn-ghost text-[#FFFFFF] rounded-xl"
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

  const correct = bootstrap?.progress.correctChallenges.length ?? 0;
  const incorrect = bootstrap?.progress.incorrectChallenges.length ?? 0;
  const resolved = bootstrap?.progress.completedChallenges.length ?? 0;

  return (
    <div className="min-h-screen bg-[#020408] obsidian-grid flex flex-col justify-between">
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-xl chrono-glass border-[#FF2A5F]/55 rounded-2xl overflow-hidden text-center modal-pop-in">
        <div className="h-[3px] w-full bg-gradient-to-r from-transparent via-[#FF2A5F] to-transparent" />
        <div className="p-8 sm:p-10 space-y-6">
          <Clock className="w-12 h-12 text-[#FF4D79] mx-auto" />
          <div className="space-y-2">
            <div className="font-mono text-xs sm:text-sm font-bold tracking-[0.22em] text-[#FF4D79]">
              Batch Concluded by Administrator
            </div>
            <h1 className="font-display text-3xl font-bold text-[#FFFFFF]">
              Competition Batch Closed
            </h1>
            <p className="text-base text-[#B8C4D4] leading-relaxed">
              Your batch administrator has closed this competition session. All completed progress and stopwatch records have been permanently saved on the server.
            </p>
          </div>

          {bootstrap && (
            <div className="chrono-glass-well rounded-xl p-5 space-y-2 text-base font-mono text-[#F5F8FC]">
              <div className="font-bold">
                {bootstrap.student.fullName} ({bootstrap.student.competitionId})
              </div>
              <div className="text-sm pt-2 flex flex-wrap items-center justify-center gap-5 tabular-nums">
                <span className="text-[#D2DCEB]">Resolved: {resolved}/{TOTAL_CHALLENGES}</span>
                <span className="text-[#00FF9D] font-bold">Correct: {correct}</span>
                <span className="text-[#FFB800] font-bold">Incorrect: {incorrect}</span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => logout()}
            className="px-8 py-3.5 text-base font-bold chrono-btn-ghost text-[#FFFFFF] rounded-xl"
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
