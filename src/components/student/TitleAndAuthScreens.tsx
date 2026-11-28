import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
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

const TITLE_BG = '/src/assets/images/sector_lab_environment_1795774813947.jpg';
const CHAMBER_BG = '/src/assets/images/temporal_sector_chamber_1795774814711.jpg';
const TEMI_IMG = TEMI_EXPRESSIONS.CALM.src;
const TEMI_HAPPY_IMG = TEMI_EXPRESSIONS.HAPPY.src;
const ECHO_IMG = ECHO_PORTRAIT_SRC;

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

/* ============================================================================
 * CINEMATIC TITLE SCREEN (Stealth Obsidian · Photorealistic Character Dossiers)
 * ========================================================================== */
export function TitleScreen({ onOpenAdminLogin }: { onOpenAdminLogin: () => void }) {
  const setScreen = useGameStore((s) => s.setScreen);
  const setControlsOpen = useGameStore((s) => s.setControlsOpen);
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
    <div className="relative min-h-screen w-full overflow-hidden bg-[#000000] obsidian-grid flex flex-col justify-between">
      {/* Photorealistic Subterranean Facility Background */}
      <div className="absolute inset-0">
        <img
          src={TITLE_BG}
          alt="Chronosphere subterranean research laboratory"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-36 scale-[1.01]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#000000]/92 via-[#000000]/58 to-[#000000]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_18%,#000000_92%)]" />
      </div>

      {/* Photorealistic Character Dossier Cards on Wide Viewports (TEMI Left · ECHO Right) */}
      <div className="hidden xl:flex flex-col absolute left-8 bottom-20 w-56 rounded-xl overflow-hidden border border-[#00F0FF]/45 bg-[#040508]/95 shadow-[0_26px_70px_rgba(0,0,0,0.94)] pointer-events-none">
        <div className="h-64 overflow-hidden relative bg-[#000000]">
          <img
            src={TEMI_IMG}
            alt="TEMI realistic companion android portrait"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#040508] via-[#040508]/40 to-transparent" />
          <span className="absolute top-2.5 left-2.5 w-3 h-3 border-t-2 border-l-2 border-[#00F0FF]" />
          <span className="absolute top-2.5 right-2.5 w-3 h-3 border-t-2 border-r-2 border-[#00F0FF]" />
        </div>
        <div className="px-4 py-3 border-t border-[#1A222E] bg-[#040508]">
          <div className="font-mono text-xs font-bold tracking-[0.2em] text-[#00F0FF]">TEMI · UNIT 01</div>
          <div className="text-xs text-[#B8C4D4] mt-0.5">Facility Companion Android</div>
        </div>
      </div>

      <div className="hidden xl:flex flex-col absolute right-8 bottom-20 w-56 rounded-xl overflow-hidden border border-[#FF2A5F]/50 bg-[#070305]/95 shadow-[0_26px_70px_rgba(0,0,0,0.94)] pointer-events-none">
        <div className="h-64 overflow-hidden relative bg-[#000000]">
          <img
            src={ECHO_IMG}
            alt="ECHO realistic rogue android portrait"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#070305] via-[#070305]/40 to-transparent" />
          <span className="absolute top-2.5 left-2.5 w-3 h-3 border-t-2 border-l-2 border-[#FF2A5F]" />
          <span className="absolute top-2.5 right-2.5 w-3 h-3 border-t-2 border-r-2 border-[#FF2A5F]" />
        </div>
        <div className="px-4 py-3 border-t border-[#2E141D] bg-[#070305] text-right">
          <div className="font-mono text-xs font-bold tracking-[0.2em] text-[#FF2A5F]">ECHO · ROGUE CORE</div>
          <div className="text-xs text-[#C9B8BE] mt-0.5">Shadow Facility Intelligence</div>
        </div>
      </div>

      {/* Rotating Temporal Ring Focal Centerpiece */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="relative w-[620px] h-[620px] max-w-[92vw] max-h-[92vw] opacity-35">
          <svg viewBox="0 0 400 400" className="w-full h-full animate-ring-slow">
            <circle cx="200" cy="200" r="188" fill="none" stroke="#00F0FF" strokeWidth="1.2" strokeDasharray="14 10" />
            <circle cx="200" cy="200" r="154" fill="none" stroke="#00FF9D" strokeWidth="1.2" strokeOpacity="0.6" strokeDasharray="52 16" />
          </svg>
          <svg viewBox="0 0 400 400" className="w-full h-full absolute inset-0 animate-ring-reverse">
            <circle cx="200" cy="200" r="120" fill="none" stroke="#00F0FF" strokeWidth="1.2" strokeOpacity="0.55" strokeDasharray="8 14" />
          </svg>
        </div>
      </div>

      {/* Top Institutional Header */}
      <header className="relative z-10 px-6 sm:px-10 py-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#1A1F2A] bg-[#000000]/80 backdrop-blur-md">
        <div className="font-mono text-xs sm:text-sm font-semibold tracking-[0.24em] text-[#F5F8FC]">
          MACRO VISION ACADEMY, BURHANPUR
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden md:block font-mono text-xs sm:text-sm tracking-[0.2em] text-[#00F0FF]">
            MVA CHRONOSPHERE · OFFICIAL COMPETITION
          </div>
          <button
            type="button"
            onClick={handleToggleMainAudio}
            onMouseEnter={() => soundEngine.playMenuHover()}
            className={`px-3.5 py-1.5 rounded-lg border font-mono text-xs font-semibold tracking-wider uppercase flex items-center gap-2 transition-colors ${
              audioLive && !isMuted
                ? 'bg-[#00F0FF]/12 border-[#00F0FF]/60 text-[#00F0FF] hover:bg-[#00F0FF]/20'
                : 'bg-[#070A12] border-[#2B3548] text-[#D4DEE9] hover:border-[#00F0FF] hover:text-[#FFFFFF]'
            }`}
            aria-label={isMuted ? 'Unmute menu audio' : 'Toggle menu audio'}
          >
            {audioLive && !isMuted ? (
              <>
                <Volume2 className="w-4 h-4 text-[#00F0FF]" />
                <span>Sound On</span>
              </>
            ) : !audioLive ? (
              <>
                <Volume2 className="w-4 h-4 text-[#00FF9D]" />
                <span>Enable Audio</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-[#FF2A5F]" />
                <span>Muted</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Center Hero Title & Primary Navigation */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
        <div className="space-y-4 max-w-4xl">
          <div className="font-mono text-xs sm:text-sm font-semibold tracking-[0.34em] text-[#00F0FF]">
            MVA CHRONOSPHERE PRESENTS
          </div>
          <h1 className="font-display text-5xl sm:text-7xl lg:text-[5.5rem] font-bold tracking-[0.08em] text-[#FFFFFF] leading-none drop-shadow-[0_12px_36px_rgba(0,0,0,0.95)]">
            CHRONOSPHERE
          </h1>
          <div className="font-display text-2xl sm:text-3xl font-semibold tracking-[0.42em] text-[#00FF9D]">
            ZERO HOUR
          </div>
          <p className="text-lg sm:text-xl text-[#D4DEE9] max-w-2xl mx-auto pt-2 leading-relaxed">
            &ldquo;Time is not what you think it is.&rdquo;
          </p>
        </div>

        {/* High-Contrast Tactical Action Bar */}
        <nav
          className="mt-12 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-4"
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
            className="w-64 sm:w-auto px-9 py-4 rounded-xl bg-[#00F0FF] text-[#000000] font-display font-bold text-base tracking-wider uppercase hover:bg-[#5CF6FF] shadow-[0_0_32px_rgba(0,240,255,0.32)] transition-all whitespace-nowrap shrink-0 flex items-center justify-center gap-2.5"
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
              setControlsOpen(true);
            }}
            className="w-64 sm:w-auto px-6 py-4 rounded-xl bg-[#07080B]/95 border border-[#262F3F] text-[#F5F8FC] text-base font-semibold hover:border-[#00F0FF] hover:bg-[#0D1016] transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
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
            className="w-64 sm:w-auto px-6 py-4 rounded-xl bg-[#07080B]/95 border border-[#262F3F] text-[#F5F8FC] text-base font-semibold hover:border-[#00F0FF] hover:bg-[#0D1016] transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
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
            className="w-64 sm:w-auto px-6 py-4 rounded-xl bg-[#07080B]/95 border border-[#00FF9D]/55 text-[#F5F8FC] text-base font-semibold hover:border-[#00FF9D] hover:bg-[#0B1410] transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
          >
            <Shield className="w-4 h-4 text-[#00FF9D]" />
            <span>Admin Login</span>
          </button>
        </nav>
      </main>

      <footer className="relative z-10 px-6 py-5 border-t border-[#1A1F2A] bg-[#000000]/90 text-center text-xs sm:text-sm font-mono text-[#9BA8BC]">
        Five Sectors · {TOTAL_CHALLENGES} Story Challenges · Python, Logic &amp; Physics Trials · Server-Synchronized
      </footer>
    </div>
  );
}

/* ============================================================================
 * OPERATOR LOGIN SCREEN (Cinematic Split-Panel · High-Contrast · Large Text)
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
    <div className="min-h-screen bg-[#000000] obsidian-grid flex items-center justify-center p-4 sm:p-8 relative overflow-hidden">
      {/* Ambient Chamber Backdrop */}
      <div className="absolute inset-0">
        <img
          src={CHAMBER_BG}
          alt="Chronosphere Temporal Chamber"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#000000]/94 via-[#050608]/88 to-[#000000]/96" />
      </div>

      {/* Full-Presence Split Authentication Shell */}
      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-xl overflow-hidden border border-[#242C3B] bg-[#06070A] shadow-[0_30px_90px_rgba(0,0,0,0.95)]">
        {/* Left Visual & Mission Showcase */}
        <div className="lg:col-span-5 relative flex flex-col justify-between p-7 sm:p-9 bg-[#000000] border-b lg:border-b-0 lg:border-r border-[#1E2430] overflow-hidden">
          <img
            src={TITLE_BG}
            alt="Subterranean lab facility"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#000000]/92 via-[#000000]/78 to-[#000000]/98" />

          <div className="relative z-10 space-y-5">
            <div className="font-mono text-xs font-semibold tracking-[0.24em] text-[#00F0FF]">
              MACRO VISION ACADEMY · BURHANPUR
            </div>
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF] leading-tight">
                Enter the Chronosphere
              </h2>
              <p className="text-sm sm:text-base text-[#B8C4D4] mt-2 leading-relaxed">
                Step inside the subterranean lab, follow TEMI through five locked sectors, and stop ECHO before Zero Hour.
              </p>
            </div>

            {/* TEMI Companion Card */}
            <div className="flex items-center gap-4 p-3.5 rounded-xl bg-[#07080B]/95 border border-[#00F0FF]/35">
              <img
                src={TEMI_HAPPY_IMG}
                alt="TEMI Companion Android smiling"
                referrerPolicy="no-referrer"
                className="w-16 h-20 rounded-lg object-cover object-top border border-[#00F0FF]/60 shrink-0"
              />
              <div className="min-w-0">
                <div className="font-mono text-xs font-bold tracking-[0.18em] text-[#00F0FF]">
                  TEMI · ONLINE
                </div>
                <p className="text-sm text-[#E6EEF8] mt-1 leading-snug">
                  &ldquo;Sign in with your badge ID and access code. I will meet you at the Engineering Wing.&rdquo;
                </p>
              </div>
            </div>
          </div>

          {/* Crisp Operational Highlights */}
          <div className="relative z-10 mt-8 pt-6 border-t border-[#1E2430] space-y-3 text-sm text-[#C8D4E3]">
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
        <div className="lg:col-span-7 p-7 sm:p-11 flex flex-col justify-between bg-[#06070A]">
          <div className="space-y-7">
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setScreen('TITLE')}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#B8C4D4] hover:text-[#FFFFFF] transition-colors"
              >
                <ArrowLeft className="w-4 h-4 text-[#00F0FF]" />
                <span>Return to Title</span>
              </button>
              <span className="font-mono text-xs font-semibold tracking-[0.2em] text-[#00F0FF]">
                OPERATOR GATEWAY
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
                <div className="relative">
                  <input
                    id="comp-id"
                    type="text"
                    required
                    autoFocus
                    autoComplete="off"
                    value={competitionId}
                    onChange={(e) => setCompetitionId(e.target.value)}
                    placeholder="e.g. MVA-CS-1001"
                    className="w-full px-4 py-3.5 rounded-xl bg-[#000000] border border-[#262F3F] font-mono text-base uppercase tracking-wider text-[#FFFFFF] placeholder:text-[#5B677A] focus:outline-none focus:border-[#00F0FF] transition-colors"
                  />
                </div>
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
                    className="w-full pl-4 pr-14 py-3.5 rounded-xl bg-[#000000] border border-[#262F3F] font-mono text-base uppercase tracking-wider text-[#FFFFFF] placeholder:text-[#5B677A] focus:outline-none focus:border-[#00F0FF] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccessCode((v) => !v)}
                    aria-label={showAccessCode ? 'Hide access code' : 'Show access code'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-lg text-[#9BA8BC] hover:text-[#FFFFFF] hover:bg-[#121620] transition-colors"
                  >
                    {showAccessCode ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FF2A5F]/16 border border-[#FF2A5F] px-4 py-3.5 text-sm font-medium text-[#FFF0F4] flex items-start gap-3"
                >
                  <ShieldAlert className="w-5 h-5 text-[#FF4D79] shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 rounded-xl bg-[#00F0FF] text-[#000000] font-display font-bold text-base tracking-wider uppercase hover:bg-[#5CF6FF] disabled:opacity-50 shadow-[0_0_28px_rgba(0,240,255,0.28)] transition-all flex items-center justify-center gap-2.5"
              >
                <Lock className="w-5 h-5" />
                <span>{loading ? 'Verifying Operator...' : 'Enter Chronosphere Facility'}</span>
              </button>
            </form>
          </div>

          <div className="mt-8 pt-5 border-t border-[#1E2430] flex flex-wrap items-center justify-between gap-3 text-sm text-[#9BA8BC]">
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
  );
}

/* ============================================================================
 * WAITING ROOM SCREEN (High-Contrast Mission Readiness Deck)
 * ========================================================================== */
export function WaitingRoomScreen() {
  const bootstrap = useGameStore((s) => s.bootstrap);
  const connectionState = useGameStore((s) => s.connectionState);
  const logout = useGameStore((s) => s.logout);

  if (!bootstrap) return null;

  return (
    <div className="min-h-screen bg-[#000000] obsidian-grid flex items-center justify-center p-4 sm:p-8 relative overflow-hidden">
      <div className="absolute inset-0">
        <img
          src={CHAMBER_BG}
          alt="Chronosphere waiting chamber"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-[#000000]/90" />
      </div>

      <div className="relative z-10 w-full max-w-3xl bg-[#06070A] border border-[#242C3B] rounded-xl p-7 sm:p-10 space-y-8 shadow-[0_30px_90px_rgba(0,0,0,0.95)]">
        <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
          <img
            src={TEMI_IMG}
            alt="TEMI Android"
            referrerPolicy="no-referrer"
            className="w-24 h-28 rounded-xl object-cover object-top border border-[#00F0FF]/60 shrink-0"
          />
          <div className="space-y-2">
            <div className="font-mono text-xs sm:text-sm font-bold tracking-[0.26em] text-[#00F0FF]">
              OPERATOR AUTHENTICATED · READY FOR LAUNCH
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF]">
              Waiting for Batch Start
            </h1>
            <p className="text-base text-[#B8C4D4] leading-relaxed">
              Keep this window open. Your mission will launch automatically the instant your administrator starts the batch.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-[#1E2430] py-6">
          <div className="bg-[#000000] border border-[#1E2430] rounded-xl p-3.5">
            <div className="text-xs font-mono uppercase tracking-wider text-[#808E9F]">Student</div>
            <div className="text-base font-bold text-[#FFFFFF] mt-1">{bootstrap.student.fullName}</div>
          </div>
          <div className="bg-[#000000] border border-[#1E2430] rounded-xl p-3.5">
            <div className="text-xs font-mono uppercase tracking-wider text-[#808E9F]">Class</div>
            <div className="text-base font-bold text-[#FFFFFF] mt-1">
              Class {bootstrap.student.className} · {bootstrap.student.section}
            </div>
          </div>
          <div className="bg-[#000000] border border-[#1E2430] rounded-xl p-3.5">
            <div className="text-xs font-mono uppercase tracking-wider text-[#808E9F]">Assigned Batch</div>
            <div className="font-mono text-base font-bold text-[#00F0FF] mt-1">
              {bootstrap.batch.batchCode}
            </div>
          </div>
          <div className="bg-[#000000] border border-[#1E2430] rounded-xl p-3.5">
            <div className="text-xs font-mono uppercase tracking-wider text-[#808E9F]">Server Link</div>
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

        <div className="bg-[#000000] border border-[#1E2430] rounded-xl p-5 text-sm sm:text-base text-[#D6E0EE] space-y-2.5">
          <div className="font-display text-base font-bold text-[#00F0FF]">Mission Briefing</div>
          <p>· <strong className="text-white">Personal Stopwatch Mode:</strong> Every operator has their own separate stopwatch that starts when you enter the mission and runs until you complete all <strong className="text-white">{TOTAL_CHALLENGES} stations</strong> or your administrator closes the batch.</p>
          <p>· Move with <strong className="text-white">WASD</strong>, <strong className="text-white">Arrow Keys</strong>, or <strong className="text-white">Left Click / Hold Mouse</strong>. Hold <strong className="text-white">Shift</strong> to walk faster, and press <strong className="text-white">M</strong> anytime for the full sector map.</p>
          <p>· Click any station or press <strong className="text-white">E / Space</strong> near a console to open its challenge.</p>
          <p>· Rankings prioritize total <strong className="text-[#00FF9D]">Correct</strong> answers first, then fastest official stopwatch time. If stuck after trying a station, you can mark it Incorrect and move forward.</p>
        </div>

        <div className="flex items-center justify-between text-sm text-[#9BA8BC]">
          <span className="font-mono">Operator ID: <strong className="text-white">{bootstrap.student.competitionId}</strong></span>
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0A0C10] border border-[#262F3F] hover:border-[#FF2A5F] text-[#F5F8FC] font-semibold transition-colors"
          >
            <LogOut className="w-4 h-4 text-[#FF2A5F]" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * OFFICIAL COMPLETION SCREEN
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
    <div className="min-h-screen bg-[#000000] obsidian-grid flex items-center justify-center p-4 sm:p-8 relative overflow-hidden">
      <div className="absolute inset-0">
        <img
          src={CHAMBER_BG}
          alt="Chronosphere restored"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-[#000000]/90" />
      </div>

      <div className="relative z-10 w-full max-w-3xl bg-[#06070A] border border-[#00FF9D]/60 rounded-xl p-8 sm:p-11 space-y-8 text-center shadow-[0_30px_90px_rgba(0,0,0,0.95)]">
        <div className="space-y-3">
          <div className="flex items-center justify-center gap-4">
            <img
              src={TEMI_HAPPY_IMG}
              alt="TEMI celebrating completion"
              referrerPolicy="no-referrer"
              className="w-20 h-24 rounded-xl object-cover object-top border border-[#00FF9D] shadow-[0_0_30px_rgba(0,255,157,0.25)]"
            />
          </div>
          <div className="font-mono text-xs sm:text-sm font-bold tracking-[0.3em] text-[#00F0FF] flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#00FF9D]" />
            <span>PROJECT ZERO — PHASE ONE COMPLETE</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#FFFFFF]">
            MISSION COMPLETE
          </h1>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-left bg-[#000000] border border-[#1E2430] rounded-xl p-6">
          <div>
            <div className="text-xs font-mono uppercase text-[#808E9F]">Operator</div>
            <div className="text-base font-bold text-[#FFFFFF] mt-1">{bootstrap.student.fullName}</div>
          </div>
          <div>
            <div className="text-xs font-mono uppercase text-[#808E9F]">Competition ID</div>
            <div className="font-mono text-base font-bold text-[#00F0FF] mt-1">{bootstrap.student.competitionId}</div>
          </div>
          <div>
            <div className="text-xs font-mono uppercase text-[#808E9F]">Official Time</div>
            <div className="font-mono text-lg font-bold text-[#FFFFFF] mt-1 tabular-nums">{elapsed}</div>
          </div>
          <div>
            <div className="text-xs font-mono uppercase text-[#808E9F]">Correct Stations</div>
            <div className="font-mono text-2xl font-extrabold text-[#00FF9D] mt-1 tabular-nums">
              {correct} / {TOTAL_CHALLENGES}
            </div>
          </div>
          <div>
            <div className="text-xs font-mono uppercase text-[#808E9F]">Incorrect Stations</div>
            <div className="font-mono text-2xl font-extrabold text-[#FFB800] mt-1 tabular-nums">
              {incorrect} / {TOTAL_CHALLENGES}
            </div>
          </div>
          <div>
            <div className="text-xs font-mono uppercase text-[#808E9F]">Accuracy</div>
            <div className="font-mono text-2xl font-extrabold text-[#00F0FF] mt-1 tabular-nums">{accuracy}%</div>
          </div>
          <div className="col-span-2 sm:col-span-3 pt-4 mt-1 border-t border-[#1E2430] flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-[#9BA8BC]">Submission Status</span>
            <span className="font-mono text-xs sm:text-sm font-bold text-[#00FF9D]">
              RECORDED · PENDING OFFICIAL REVIEW
            </span>
          </div>
        </div>

        <p className="text-base text-[#C8D4E3] leading-relaxed max-w-xl mx-auto">
          Your score and official time have been permanently recorded on the competition server. Qualification results will be announced after all batches conclude.
        </p>

        <button
          type="button"
          onClick={() => logout()}
          className="px-8 py-3.5 text-base font-bold bg-[#0A0C10] border border-[#262F3F] hover:border-[#00F0FF] text-[#FFFFFF] rounded-xl transition-colors"
        >
          Close Session
        </button>
      </div>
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
    <div className="min-h-screen bg-[#000000] obsidian-grid flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-xl bg-[#06070A] border border-[#FF2A5F]/70 rounded-xl p-8 sm:p-10 text-center space-y-6 shadow-[0_30px_90px_rgba(0,0,0,0.95)]">
        <Clock className="w-12 h-12 text-[#FF2A5F] mx-auto" />
        <div className="space-y-2">
          <div className="font-mono text-xs sm:text-sm font-bold tracking-[0.26em] text-[#FF4D79]">
            BATCH CONCLUDED BY ADMINISTRATOR
          </div>
          <h1 className="font-display text-3xl font-bold text-[#FFFFFF]">
            Competition Batch Closed
          </h1>
          <p className="text-base text-[#B8C4D4] leading-relaxed">
            Your batch administrator has closed this competition session. All completed progress and stopwatch records have been permanently saved on the server.
          </p>
        </div>

        {bootstrap && (
          <div className="bg-[#000000] border border-[#1E2430] rounded-xl p-5 space-y-2 text-base font-mono text-[#F5F8FC]">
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
          className="px-8 py-3.5 text-base font-bold bg-[#0A0C10] border border-[#262F3F] hover:border-[#00F0FF] text-[#FFFFFF] rounded-xl transition-colors"
        >
          Return to Title
        </button>
      </div>
    </div>
  );
}
