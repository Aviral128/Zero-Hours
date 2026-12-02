import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Lock, Maximize2, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useGameStore } from '../../store/gameStore.ts';
import { PROCTOR_MAX_WARNINGS, type ProctorViolationReason } from '../../shared/types.ts';
import { soundEngine } from '../../audio/soundEngine.ts';

function isDocumentFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    mozFullScreenElement?: Element | null;
    msFullscreenElement?: Element | null;
  };
  return Boolean(
    doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      doc.mozFullScreenElement ||
      doc.msFullscreenElement
  );
}

/**
 * Detects true Fullscreen API mode OR OS/Chrome Kiosk borderless fullscreen
 * (where URL bar, tabs, and OS taskbar/menu bar are completely hidden).
 */
function isBrowserFullscreenOrKiosk(): boolean {
  if (isDocumentFullscreen()) return true;
  if (typeof window === 'undefined' || typeof window.screen === 'undefined') return false;
  try {
    if (window.top !== window.self) return false;
    const sw = window.screen.width;
    const sh = window.screen.height;
    return (
      sw >= 800 &&
      sh >= 600 &&
      window.innerWidth >= sw - 2 &&
      window.innerHeight >= sh - 2
    );
  } catch {
    return false;
  }
}

async function lockEscapeKeyInFullscreen(): Promise<void> {
  try {
    const nav = navigator as Navigator & {
      keyboard?: {
        lock?: (keyCodes?: string[]) => Promise<void>;
        unlock?: () => void;
      };
    };
    if (nav.keyboard && typeof nav.keyboard.lock === 'function') {
      await nav.keyboard.lock(['Escape']);
    }
  } catch {
    // Supported in Chrome/Edge top-level fullscreen; safely ignored elsewhere
  }
}

function unlockEscapeKey(): void {
  try {
    const nav = navigator as Navigator & {
      keyboard?: {
        unlock?: () => void;
      };
    };
    if (nav.keyboard && typeof nav.keyboard.unlock === 'function') {
      nav.keyboard.unlock();
    }
  } catch {
    // ignore
  }
}

async function requestBrowserFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (isBrowserFullscreenOrKiosk()) {
    void lockEscapeKeyInFullscreen();
    return true;
  }
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
    msRequestFullscreen?: () => Promise<void> | void;
  };
  try {
    if (typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        await el.requestFullscreen();
      }
      void lockEscapeKeyInFullscreen();
      return true;
    }
    if (typeof el.webkitRequestFullscreen === 'function') {
      await el.webkitRequestFullscreen();
      void lockEscapeKeyInFullscreen();
      return true;
    }
    if (typeof el.msRequestFullscreen === 'function') {
      await el.msRequestFullscreen();
      void lockEscapeKeyInFullscreen();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

interface ActiveWarningBanner {
  warningsCount: number;
  reasonText: string;
}

interface ProctorGuardProps {
  onOpenAdminLogin?: () => void;
}

export function ProctorGuard({ onOpenAdminLogin }: ProctorGuardProps) {
  const screen = useGameStore((s) => s.screen);
  const bootstrap = useGameStore((s) => s.bootstrap);
  const authToken = useGameStore((s) => s.authToken);
  const updateProgress = useGameStore((s) => s.updateProgress);
  const closeChallenge = useGameStore((s) => s.closeChallenge);
  const refreshSession = useGameStore((s) => s.refreshSession);

  // Strict server-logged proctoring (warnings, live admin alerts, lockout) runs during active competition
  const isProctoringActive =
    screen === 'PLAYING' &&
    Boolean(bootstrap) &&
    bootstrap?.batch.status === 'RUNNING' &&
    !bootstrap?.progress.completedGameAt;

  const proctorLocked = Boolean(bootstrap?.progress.proctorLocked);
  const warningsCount = bootstrap?.progress.proctorWarningsCount ?? 0;
  const lastViolation = bootstrap?.progress.proctorLastViolation ?? null;

  const [inFullscreen, setInFullscreen] = useState<boolean>(() => isBrowserFullscreenOrKiosk());
  const [fullscreenBlockedByEmbed, setFullscreenBlockedByEmbed] = useState(false);
  const [activeWarning, setActiveWarning] = useState<ActiveWarningBanner | null>(null);
  const [enteringFs, setEnteringFs] = useState(false);

  const wasFullscreenRef = useRef(isBrowserFullscreenOrKiosk());
  const lastReportAtRef = useRef(0);
  const blurTimerRef = useRef<number | null>(null);
  const mountedAtRef = useRef(Date.now());
  const prevLockedRef = useRef(proctorLocked);

  useEffect(() => {
    if (isProctoringActive) {
      mountedAtRef.current = Date.now();
      const currentlyFs = isBrowserFullscreenOrKiosk();
      setInFullscreen(currentlyFs);
      if (currentlyFs) {
        wasFullscreenRef.current = true;
        void lockEscapeKeyInFullscreen();
      }
    } else {
      setActiveWarning(null);
    }
  }, [isProctoringActive]);

  // Release Keyboard Lock on unmount
  useEffect(() => {
    return () => {
      unlockEscapeKey();
    };
  }, []);

  // Close open puzzle modal and stop dialogue the instant the workstation locks
  useEffect(() => {
    if (proctorLocked && !prevLockedRef.current) {
      closeChallenge();
      soundEngine.stopSpeech();
      soundEngine.playReject();
      setActiveWarning(null);
    }
    prevLockedRef.current = proctorLocked;
  }, [closeChallenge, proctorLocked]);

  // While locked, poll faster (4s) in addition to SSE SYNC so Super Admin unlock takes effect immediately
  useEffect(() => {
    if (!isProctoringActive || !proctorLocked) return;
    const id = window.setInterval(() => {
      void refreshSession();
    }, 4000);
    return () => window.clearInterval(id);
  }, [isProctoringActive, proctorLocked, refreshSession]);

  const reportViolation = useCallback(
    async (reason: ProctorViolationReason, detail?: string) => {
      if (!isProctoringActive || proctorLocked) return;
      // 1.5s startup grace right after entering PLAYING so initial focus transition isn't penalized
      if (Date.now() - mountedAtRef.current < 1500) return;

      const now = Date.now();
      if (now - lastReportAtRef.current < 2600) return;
      lastReportAtRef.current = now;

      soundEngine.playReject();

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch('/api/student/proctor/violation', {
          method: 'POST',
          headers,
          credentials: 'include',
          keepalive: true,
          body: JSON.stringify({ reason, detail }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.progress) {
          updateProgress(data.progress);
        }
        if (data?.locked) {
          setActiveWarning(null);
        } else if (typeof data?.warningsCount === 'number' && data.warningsCount > 0) {
          setActiveWarning({
            warningsCount: data.warningsCount,
            reasonText: data.lastViolation || detail || 'Left mandatory fullscreen competition window',
          });
        }
      } catch {
        // Keep local warning visible even if network blipped
        setActiveWarning({
          warningsCount: Math.min(PROCTOR_MAX_WARNINGS, warningsCount + 1),
          reasonText: detail || 'Window or tab switch detected',
        });
      }
    },
    [authToken, isProctoringActive, proctorLocked, updateProgress, warningsCount]
  );

  // Track fullscreen state from the very start across ALL student screens (Title, Login, Waiting, Playing, etc.)
  useEffect(() => {
    const syncFullscreenState = () => {
      const nowFs = isBrowserFullscreenOrKiosk();
      setInFullscreen(nowFs);
      if (nowFs) {
        wasFullscreenRef.current = true;
        setFullscreenBlockedByEmbed(false);
        void lockEscapeKeyInFullscreen();
      } else {
        unlockEscapeKey();
        if (wasFullscreenRef.current && isProctoringActive && !proctorLocked) {
          void reportViolation('FULLSCREEN_EXIT', 'Pressed Esc or exited fullscreen mode');
        }
      }
    };

    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState as EventListener);
    window.addEventListener('resize', syncFullscreenState);

    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      document.removeEventListener('webkitfullscreenchange', syncFullscreenState as EventListener);
      window.removeEventListener('resize', syncFullscreenState);
    };
  }, [isProctoringActive, proctorLocked, reportViolation]);

  // Active competition proctoring listeners: tab switch, window minimize/blur, shrink, DevTools & new-tab shortcuts
  useEffect(() => {
    if (!isProctoringActive || proctorLocked) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        void reportViolation('TAB_SWITCH', 'Switched browser tab or minimized window');
      }
    };

    const handleWindowBlur = () => {
      if (blurTimerRef.current !== null) clearTimeout(blurTimerRef.current);
      blurTimerRef.current = window.setTimeout(() => {
        if (!document.hasFocus()) {
          void reportViolation('WINDOW_MINIMIZE', 'Switched away from competition window');
        }
      }, 220);
    };

    const handleWindowFocus = () => {
      if (blurTimerRef.current !== null) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
    };

    const handleResize = () => {
      if (isBrowserFullscreenOrKiosk()) return;
      if (
        fullscreenBlockedByEmbed &&
        typeof window.screen !== 'undefined' &&
        window.screen.availWidth >= 900 &&
        window.outerWidth > 0 &&
        window.outerHeight > 0 &&
        (window.outerWidth < window.screen.availWidth * 0.78 ||
          window.outerHeight < window.screen.availHeight * 0.74)
      ) {
        void reportViolation('WINDOW_MINIMIZE', 'Window resized / minimized below maximized size');
      }
    };

    const handleProctorKeydown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const code = e.code;
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      // Detect Inspect / DevTools / View Source shortcuts across Windows, Linux & macOS iMacs
      const isDevToolsKey =
        e.key === 'F12' ||
        code === 'F12' ||
        (ctrlOrMeta &&
          e.shiftKey &&
          ['KeyI', 'KeyJ', 'KeyC', 'KeyK', 'KeyE', 'KeyM'].includes(code)) ||
        (ctrlOrMeta &&
          e.altKey &&
          ['KeyI', 'KeyJ', 'KeyC', 'KeyK', 'KeyE', 'KeyU'].includes(code)) ||
        (ctrlOrMeta && !e.shiftKey && !e.altKey && (code === 'KeyU' || key === 'u'));

      if (isDevToolsKey) {
        e.preventDefault();
        e.stopPropagation();
        const label =
          e.key === 'F12' || code === 'F12'
            ? 'F12'
            : `${e.metaKey ? 'Cmd' : 'Ctrl'}${e.altKey ? '+Opt' : ''}${e.shiftKey ? '+Shift' : ''}+${code.replace(/^Key/, '')}`;
        void reportViolation('DEVTOOLS_ATTEMPT', `Blocked Inspect/DevTools shortcut (${label})`);
        return;
      }

      if (ctrlOrMeta && (['t', 'n', 'w'].includes(key) || ['KeyT', 'KeyN', 'KeyW'].includes(code))) {
        e.preventDefault();
        e.stopPropagation();
        const label = `${e.metaKey ? 'Cmd' : 'Ctrl'}${e.shiftKey ? '+Shift' : ''}+${code.replace(/^Key/, '')}`;
        void reportViolation('NEW_TAB_SHORTCUT', `Blocked shortcut ${label}`);
      }
    };

    // Detect docked DevTools opened via browser menu (top-level standalone window only; 2 consecutive checks)
    let consecutiveDevToolsHits = 0;
    const devToolsInterval = window.setInterval(() => {
      try {
        if (window.top !== window.self) return;
        const widthGap = Math.max(0, window.outerWidth - window.innerWidth);
        const heightGap = Math.max(0, window.outerHeight - window.innerHeight);
        const looksOpen = widthGap > 220 || heightGap > 240;
        if (looksOpen) {
          consecutiveDevToolsHits += 1;
          if (consecutiveDevToolsHits >= 2) {
            consecutiveDevToolsHits = 0;
            void reportViolation('DEVTOOLS_ATTEMPT', 'Browser Developer Tools / Inspector panel detected');
          }
        } else {
          consecutiveDevToolsHits = 0;
        }
      } catch {
        // cross-origin iframe: skip outer/inner heuristic
      }
    }, 900);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleProctorKeydown, { capture: true });

    return () => {
      if (blurTimerRef.current !== null) clearTimeout(blurTimerRef.current);
      window.clearInterval(devToolsInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleProctorKeydown, { capture: true });
    };
  }, [fullscreenBlockedByEmbed, isProctoringActive, proctorLocked, reportViolation]);

  const handleEnterFullscreen = async () => {
    setEnteringFs(true);
    soundEngine.unlockNow();
    const ok = await requestBrowserFullscreen();
    setEnteringFs(false);
    if (ok) {
      wasFullscreenRef.current = true;
      setInFullscreen(true);
      setFullscreenBlockedByEmbed(false);
      setActiveWarning(null);
      soundEngine.playMenuConfirm();
    } else {
      // Embedded iframe preview policy prevented Fullscreen API; keep active anti-tab/minimize protection enabled
      setFullscreenBlockedByEmbed(true);
      setActiveWarning(null);
    }
  };

  /* ============================================================================
   * 1. HARD WORKSTATION LOCK SCREEN (AFTER 2 WARNINGS -> 3RD VIOLATION)
   * ========================================================================== */
  if (isProctoringActive && bootstrap && proctorLocked) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="proctor-locked-title"
        className="fixed inset-0 z-[95] bg-[#040104]/96 backdrop-blur-2xl flex items-center justify-center p-4 sm:p-6"
      >
        <div className="w-full max-w-xl rounded-2xl border-2 border-[#FF2A5F] bg-[#0A0308] shadow-[0_0_90px_rgba(255,42,95,0.45)] overflow-hidden">
          <div className="px-6 py-4 bg-[#FF2A5F]/18 border-b border-[#FF2A5F]/45 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 font-mono text-xs font-bold uppercase tracking-[0.22em] text-[#FF5C85]">
              <Lock className="w-4 h-4 animate-pulse" />
              <span>PROCTORING SECURITY LOCKOUT</span>
            </div>
            <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded bg-[#FF2A5F]/25 border border-[#FF2A5F]/60 text-[#FFD5E0]">
              STRIKES: {warningsCount} / {PROCTOR_MAX_WARNINGS} EXCEEDED
            </span>
          </div>

          <div className="p-6 sm:p-8 space-y-5 text-center">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FF2A5F]/20 border border-[#FF2A5F]/60 flex items-center justify-center text-[#FF5C85] shadow-[0_0_30px_rgba(255,42,95,0.35)]">
              <ShieldAlert className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <h1 id="proctor-locked-title" className="font-display text-2xl sm:text-3xl font-bold text-white">
                Workstation Locked
              </h1>
              <p className="text-sm sm:text-base text-[#E2CDD5] leading-relaxed">
                Your competition screen has been <strong className="text-white">locked automatically</strong> after
                exceeding the maximum of <strong className="text-[#FF6B8E]">{PROCTOR_MAX_WARNINGS} proctoring warnings</strong>.
              </p>
            </div>

            <div className="rounded-xl bg-[#050205] border border-[#FF2A5F]/35 p-4 text-left space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[#9E8894]">OPERATOR</span>
                <span className="font-mono font-bold text-white">
                  {bootstrap.student.fullName} ({bootstrap.student.competitionId})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[#9E8894]">LAST VIOLATION</span>
                <span className="font-medium text-[#FF7A9C] text-right">
                  {lastViolation || 'Tab switch, minimize, or fullscreen exit'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[#9E8894]">ADMIN ALERT</span>
                <span className="font-mono font-bold text-[#00FF9D]">TRANSMITTED LIVE</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#14070D] border border-[#FFB800]/45 px-4 py-3 text-xs sm:text-sm text-[#FFE5A3] leading-relaxed">
              <strong className="text-white">Super Administrator Unlock Required:</strong> Stay seated and call an
              invigilator. Only a <strong className="text-[#FFD166]">Super Administrator</strong> can unlock this
              workstation from the Super Admin Panel. Your screen will resume automatically once unlocked.
            </div>

            <div className="font-mono text-[11px] text-[#8F7A87] flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#FF2A5F] animate-ping" />
              <span>Awaiting live unlock signal from Super Admin Panel...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ============================================================================
   * 2. PROCTORING WARNING MODAL (WARNING 1/2 OR FINAL WARNING 2/2)
   * ========================================================================== */
  if (isProctoringActive && activeWarning) {
    const isFinalWarning = activeWarning.warningsCount >= PROCTOR_MAX_WARNINGS;
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="proctor-warning-title"
        className="fixed inset-0 z-[92] bg-[#040308]/92 backdrop-blur-xl flex items-center justify-center p-4 sm:p-6"
      >
        <div
          className={`w-full max-w-lg rounded-2xl border-2 overflow-hidden bg-[#09070F] ${
            isFinalWarning
              ? 'border-[#FF2A5F] shadow-[0_0_75px_rgba(255,42,95,0.4)]'
              : 'border-[#FFB800] shadow-[0_0_70px_rgba(255,184,0,0.32)]'
          }`}
        >
          <div
            className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
              isFinalWarning
                ? 'bg-[#FF2A5F]/18 border-[#FF2A5F]/45 text-[#FF6B8E]'
                : 'bg-[#FFB800]/16 border-[#FFB800]/45 text-[#FFD166]'
            }`}
          >
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em]">
              <AlertTriangle className="w-4 h-4" />
              <span>
                {isFinalWarning
                  ? `FINAL WARNING (${activeWarning.warningsCount} OF ${PROCTOR_MAX_WARNINGS})`
                  : `PROCTORING WARNING (${activeWarning.warningsCount} OF ${PROCTOR_MAX_WARNINGS})`}
              </span>
            </div>
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-black/40 border border-current">
              ADMIN ALERTED
            </span>
          </div>

          <div className="p-6 space-y-4 text-center">
            <h2 id="proctor-warning-title" className="font-display text-2xl font-bold text-white">
              {isFinalWarning ? 'Final Warning — Next Violation Locks Screen!' : 'Fullscreen & Tab Rule Violation'}
            </h2>
            <p className="text-sm text-[#D6E0EE] leading-relaxed">
              Detected: <strong className="text-white">{activeWarning.reasonText}</strong>. This event has been
              reported to the Competition Administrators immediately.
            </p>

            <div className="rounded-xl bg-[#050811] border border-white/10 px-4 py-3 text-xs text-[#C7D4E6] leading-relaxed">
              {isFinalWarning ? (
                <span>
                  You have used <strong className="text-[#FF6B8E]">2 of 2 warnings</strong>. One more tab switch,
                  minimize, or fullscreen exit will <strong className="text-white">lock your workstation</strong> until
                  a <strong className="text-[#FFD166]">Super Administrator</strong> unlocks it.
                </span>
              ) : (
                <span>
                  You have <strong className="text-[#FFD166]">1 warning remaining</strong>. Do not minimize the window,
                  exit fullscreen, or switch/open browser tabs.
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={enteringFs}
              onClick={handleEnterFullscreen}
              className="w-full py-3.5 px-5 rounded-xl bg-[#00F0FF] hover:bg-[#5CF6FF] text-[#02060D] font-display font-bold text-sm uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-all shadow-[0_0_28px_rgba(0,240,255,0.38)]"
            >
              <Maximize2 className="w-4 h-4" />
              <span>{enteringFs ? 'Maximizing...' : 'Return to Fullscreen & Resume'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ============================================================================
   * 3. MANDATORY FULLSCREEN GATE (ENFORCED FROM START ACROSS ALL STUDENT SCREENS)
   * ========================================================================== */
  if (!inFullscreen && !fullscreenBlockedByEmbed) {
    const isPreLogin = screen === 'TITLE' || screen === 'LOGIN';
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="proctor-fs-title"
        className="fixed inset-0 z-[85] bg-[#02050D]/95 backdrop-blur-2xl flex items-center justify-center p-4 sm:p-6"
      >
        <div className="w-full max-w-lg rounded-2xl border border-[#00F0FF]/55 bg-[#070D1B] shadow-[0_0_75px_rgba(0,240,255,0.24)] overflow-hidden">
          <div className="px-5 py-3.5 bg-[#00F0FF]/12 border-b border-[#00F0FF]/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#00F0FF]">
              <ShieldCheck className="w-4 h-4" />
              <span>MANDATORY FULLSCREEN MODE</span>
            </div>
            {isProctoringActive ? (
              <span className="font-mono text-[11px] text-[#9EB4CE]">
                Warnings: {warningsCount}/{PROCTOR_MAX_WARNINGS}
              </span>
            ) : (
              <span className="font-mono text-[11px] text-[#00FF9D]">
                EXAM LOCKDOWN
              </span>
            )}
          </div>

          <div className="p-6 sm:p-7 space-y-5 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#00F0FF]/15 border border-[#00F0FF]/45 flex items-center justify-center text-[#00F0FF]">
              <Maximize2 className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h2 id="proctor-fs-title" className="font-display text-2xl font-bold text-white">
                {isProctoringActive ? 'Return to Fullscreen to Continue' : 'Enter Fullscreen to Launch CHRONOSPHERE'}
              </h2>
              <p className="text-sm text-[#C8D7EA] leading-relaxed">
                CHRONOSPHERE runs in <strong className="text-white">Full Borderless Browser Mode</strong> from start to
                finish — hiding the URL bar, tabs, and toolbar. Minimizing, exiting fullscreen, or switching tabs triggers
                an instant admin alert.
              </p>
            </div>

            <div className="rounded-xl bg-[#040812] border border-white/10 p-3.5 text-left text-xs text-[#BFD0E5] space-y-1.5">
              <div>• <strong className="text-white">Zero Browser Chrome:</strong> Fullscreen hides the address bar, tabs, and OS bar completely.</div>
              <div>• <strong className="text-[#FFD166]">2-Warning Limit:</strong> During gameplay, 2 violations issue warnings and the 3rd locks your workstation.</div>
              <div>• <strong className="text-[#FF6B8E]">Super Admin Unlock Only:</strong> Locked workstations can only be opened by a Super Admin.</div>
            </div>

            <button
              type="button"
              disabled={enteringFs}
              onClick={handleEnterFullscreen}
              className="w-full py-3.5 px-5 rounded-xl chrono-btn-primary font-display font-bold text-sm uppercase tracking-wider inline-flex items-center justify-center gap-2"
            >
              <Maximize2 className="w-4 h-4" />
              <span>
                {enteringFs
                  ? 'Entering Fullscreen...'
                  : isProctoringActive
                    ? 'Enter Fullscreen & Resume'
                    : 'Enter Fullscreen & Continue'}
              </span>
            </button>

            {isPreLogin && onOpenAdminLogin && (
              <div className="pt-1 border-t border-white/[0.07]">
                <button
                  type="button"
                  onClick={onOpenAdminLogin}
                  className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#00FF9D] hover:text-white transition-colors pt-2"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Faculty / Administrator Login</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
