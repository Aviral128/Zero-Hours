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

interface WindowSizeCheck {
  shrunk: boolean;
  widthPct: number;
  heightPct: number;
}

/**
 * Checks if the browser window has been shrunk/unmaximized even slightly
 * relative to the available desktop workspace (screen.availWidth/availHeight)
 * or relative to the largest window size seen during this session.
 */
function checkBrowserWindowShrunk(
  baselineOuter?: { w: number; h: number } | null
): WindowSizeCheck {
  if (typeof window === 'undefined' || typeof window.screen === 'undefined') {
    return { shrunk: false, widthPct: 100, heightPct: 100 };
  }
  if (isBrowserFullscreenOrKiosk()) {
    return { shrunk: false, widthPct: 100, heightPct: 100 };
  }

  const availW = window.screen.availWidth || window.screen.width || 0;
  const availH = window.screen.availHeight || window.screen.height || 0;
  const outerW = window.outerWidth || 0;
  const outerH = window.outerHeight || 0;

  // Only enforce on desktop/laptop screens where window resizing applies
  if (availW < 760 || availH < 520 || outerW <= 0 || outerH <= 0) {
    return { shrunk: false, widthPct: 100, heightPct: 100 };
  }

  const widthPct = Math.min(100, Math.round((outerW / availW) * 100));
  const heightPct = Math.min(100, Math.round((outerH / availH) * 100));

  // A maximized window fills ~97–100% of availWidth and ~94–100% of availHeight.
  // Shrinking width below 93% or height below 90% (or pulling inward by >= 55px from peak size) triggers immediately.
  const belowMaximizedThreshold = outerW < availW * 0.93 || outerH < availH * 0.9;
  const pulledInFromBaseline =
    Boolean(baselineOuter && baselineOuter.w > 0 && baselineOuter.h > 0) &&
    (baselineOuter!.w - outerW >= 55 || baselineOuter!.h - outerH >= 55);

  return {
    shrunk: belowMaximizedThreshold || pulledInFromBaseline,
    widthPct,
    heightPct,
  };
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
  const activeMode = useGameStore((s) => s.activeMode);
  const screen = useGameStore((s) => s.screen);
  const bootstrap = useGameStore((s) => s.bootstrap);
  const authToken = useGameStore((s) => s.authToken);
  const updateProgress = useGameStore((s) => s.updateProgress);
  const closeChallenge = useGameStore((s) => s.closeChallenge);
  const refreshSession = useGameStore((s) => s.refreshSession);
  const isMockMode = (bootstrap?.mode ?? activeMode) === 'MOCK';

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
  const [windowSizeState, setWindowSizeState] = useState<WindowSizeCheck>(() =>
    checkBrowserWindowShrunk(null)
  );
  const [shrinkNotice, setShrinkNotice] = useState<string | null>(null);
  const [activeWarning, setActiveWarning] = useState<ActiveWarningBanner | null>(null);
  const [enteringFs, setEnteringFs] = useState(false);

  const wasFullscreenRef = useRef(isBrowserFullscreenOrKiosk());
  const wasShrunkRef = useRef(windowSizeState.shrunk);
  const baselineOuterRef = useRef<{ w: number; h: number } | null>(
    typeof window !== 'undefined' && window.outerWidth > 0 && window.outerHeight > 0
      ? { w: window.outerWidth, h: window.outerHeight }
      : null
  );
  const lastReportAtRef = useRef(0);
  const blurTimerRef = useRef<number | null>(null);
  const resizeCheckTimerRef = useRef<number | null>(null);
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
      const sizeCheck = checkBrowserWindowShrunk(baselineOuterRef.current);
      setWindowSizeState(sizeCheck);
      wasShrunkRef.current = sizeCheck.shrunk;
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
      // 4.0s startup grace right after login / entering PLAYING or fullscreen so browser transitions never trigger a false warning
      if (Date.now() - mountedAtRef.current < 4000) return;

      const now = Date.now();
      if (now - lastReportAtRef.current < 2600) return;
      lastReportAtRef.current = now;

      soundEngine.playReject();

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const violationUrl =
          bootstrap?.mode === 'MOCK'
            ? '/api/mock/proctor/violation'
            : '/api/student/proctor/violation';
        const res = await fetch(violationUrl, {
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
    [authToken, bootstrap?.mode, isProctoringActive, proctorLocked, updateProgress, warningsCount]
  );

  // Track fullscreen AND browser window size across ALL student screens (Title, Login, Waiting, Playing, etc.)
  useEffect(() => {
    const evaluateWindowAndFullscreen = (fromResizeOrPoll = false) => {
      const nowFs = isBrowserFullscreenOrKiosk();
      setInFullscreen(nowFs);
      if (nowFs) {
        wasFullscreenRef.current = true;
        setFullscreenBlockedByEmbed(false);
        setWindowSizeState({ shrunk: false, widthPct: 100, heightPct: 100 });
        setShrinkNotice(null);
        wasShrunkRef.current = false;
        void lockEscapeKeyInFullscreen();
        return;
      }

      unlockEscapeKey();
      if (!fromResizeOrPoll && wasFullscreenRef.current && isProctoringActive && !proctorLocked) {
        void reportViolation('FULLSCREEN_EXIT', 'Pressed Esc or exited fullscreen mode');
      }

      // Keep track of the largest browser window size seen so pulling edges inward even slightly is detected
      if (typeof window !== 'undefined' && window.outerWidth > 0 && window.outerHeight > 0) {
        if (!baselineOuterRef.current) {
          baselineOuterRef.current = { w: window.outerWidth, h: window.outerHeight };
        } else {
          baselineOuterRef.current = {
            w: Math.max(baselineOuterRef.current.w, window.outerWidth),
            h: Math.max(baselineOuterRef.current.h, window.outerHeight),
          };
        }
      }

      const sizeCheck = checkBrowserWindowShrunk(baselineOuterRef.current);
      setWindowSizeState(sizeCheck);

      if (!sizeCheck.shrunk) {
        setShrinkNotice(null);
        wasShrunkRef.current = false;
        return;
      }

      // Trigger an immediate proctoring strike if the student shrinks the browser window during active gameplay
      if (sizeCheck.shrunk && !wasShrunkRef.current && isProctoringActive && !proctorLocked) {
        wasShrunkRef.current = true;
        void reportViolation(
          'WINDOW_MINIMIZE',
          `Browser window shrunk below full size (${sizeCheck.widthPct}% × ${sizeCheck.heightPct}%)`
        );
      } else if (sizeCheck.shrunk) {
        wasShrunkRef.current = true;
      }
    };

    const handleFullscreenChange = () => evaluateWindowAndFullscreen(false);
    const handleWindowResize = () => {
      if (resizeCheckTimerRef.current !== null) {
        window.clearTimeout(resizeCheckTimerRef.current);
      }
      resizeCheckTimerRef.current = window.setTimeout(() => {
        evaluateWindowAndFullscreen(true);
      }, 140);
    };

    evaluateWindowAndFullscreen(true);
    const sizePollId = window.setInterval(() => evaluateWindowAndFullscreen(true), 650);

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange as EventListener);
    window.addEventListener('resize', handleWindowResize);

    return () => {
      if (resizeCheckTimerRef.current !== null) {
        window.clearTimeout(resizeCheckTimerRef.current);
        resizeCheckTimerRef.current = null;
      }
      window.clearInterval(sizePollId);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange as EventListener);
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [isProctoringActive, proctorLocked, reportViolation]);

  // Active competition proctoring listeners: tab switch, window minimize/blur, DevTools & new-tab shortcuts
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
    window.addEventListener('keydown', handleProctorKeydown, { capture: true });

    return () => {
      if (blurTimerRef.current !== null) clearTimeout(blurTimerRef.current);
      window.clearInterval(devToolsInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('keydown', handleProctorKeydown, { capture: true });
    };
  }, [isProctoringActive, proctorLocked, reportViolation]);

  const handleEnterFullscreen = async () => {
    setEnteringFs(true);
    setShrinkNotice(null);
    mountedAtRef.current = Date.now();
    soundEngine.unlockNow();
    const ok = await requestBrowserFullscreen();
    setEnteringFs(false);
    if (ok) {
      mountedAtRef.current = Date.now();
      wasFullscreenRef.current = true;
      setInFullscreen(true);
      setFullscreenBlockedByEmbed(false);
      setWindowSizeState({ shrunk: false, widthPct: 100, heightPct: 100 });
      wasShrunkRef.current = false;
      setActiveWarning(null);
      soundEngine.playMenuConfirm();
    } else {
      // Embedded iframe preview policy prevented Fullscreen API; enforce maximized browser window size
      const sizeCheck = checkBrowserWindowShrunk(null);
      setWindowSizeState(sizeCheck);
      setFullscreenBlockedByEmbed(true);
      if (sizeCheck.shrunk) {
        soundEngine.playReject();
        setShrinkNotice(
          `Your browser window is currently ${sizeCheck.widthPct}% × ${sizeCheck.heightPct}% of screen size. Maximize the browser window to full size before continuing.`
        );
      } else {
        baselineOuterRef.current = { w: window.outerWidth, h: window.outerHeight };
        wasShrunkRef.current = false;
        setActiveWarning(null);
        soundEngine.playMenuConfirm();
      }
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
              <strong className="text-white">Administrator Unlock Required:</strong> Stay seated and call an
              invigilator. An <strong className="text-[#FFD166]">Administrator</strong> can unlock this
              workstation from the Admin Panel. Your screen will resume automatically once unlocked.
            </div>

            <div className="font-mono text-[11px] text-[#8F7A87] flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#FF2A5F] animate-ping" />
              <span>Awaiting live unlock signal from Admin Panel...</span>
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
                  an <strong className="text-[#FFD166]">Administrator</strong> unlocks it.
                </span>
              ) : (
                <span>
                  You have <strong className="text-[#FFD166]">1 warning remaining</strong>. Do not minimize the window,
                  exit fullscreen, or switch/open browser tabs.
                </span>
              )}
            </div>

            {shrinkNotice && (
              <div className="rounded-xl bg-[#FF2A5F]/14 border border-[#FF2A5F]/55 px-4 py-2.5 text-xs text-[#FFD5E0] font-medium">
                {shrinkNotice}
              </div>
            )}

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
   * 3. MANDATORY FULLSCREEN / MAXIMIZED WINDOW GATE (ENFORCED UNTIL COMPLETION)
   * ========================================================================== */
  if (screen === 'COMPLETED' || screen === 'EXPIRED') {
    return null;
  }

  const showWindowShrunkGate = !inFullscreen && fullscreenBlockedByEmbed && windowSizeState.shrunk;
  if ((!inFullscreen && !fullscreenBlockedByEmbed) || showWindowShrunkGate) {
    const isPreLogin = screen === 'TITLE' || screen === 'LOGIN';
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="proctor-fs-title"
        className="fixed inset-0 z-[85] bg-[#02050D]/95 backdrop-blur-2xl flex items-center justify-center p-4 sm:p-6"
      >
        <div
          className={`w-full max-w-lg rounded-2xl border bg-[#070D1B] overflow-hidden ${
            showWindowShrunkGate
              ? 'border-[#FFB800]/75 shadow-[0_0_75px_rgba(255,184,0,0.28)]'
              : 'border-[#00F0FF]/55 shadow-[0_0_75px_rgba(0,240,255,0.24)]'
          }`}
        >
          <div
            className={`px-5 py-3.5 border-b flex items-center justify-between gap-2 ${
              showWindowShrunkGate
                ? 'bg-[#FFB800]/16 border-[#FFB800]/40'
                : isMockMode
                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/35'
                  : 'bg-[#00F0FF]/12 border-[#00F0FF]/30'
            }`}
          >
            <div
              className={`flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em] ${
                showWindowShrunkGate
                  ? 'text-[#FFD166]'
                  : isMockMode
                    ? 'text-[#FCD34D]'
                    : 'text-[#00F0FF]'
              }`}
            >
              {showWindowShrunkGate ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>
                {showWindowShrunkGate
                  ? 'WINDOW RESIZE WARNING'
                  : isMockMode
                    ? 'MOCK ARENA · FULLSCREEN'
                    : 'MANDATORY FULLSCREEN MODE'}
              </span>
            </div>
            {showWindowShrunkGate ? (
              <span className="font-mono text-[11px] font-bold text-[#FFD166]">
                SIZE: {windowSizeState.widthPct}% × {windowSizeState.heightPct}%
              </span>
            ) : isProctoringActive ? (
              <span className="font-mono text-[11px] text-[#9EB4CE]">
                Warnings: {warningsCount}/{PROCTOR_MAX_WARNINGS}
              </span>
            ) : (
              <span className={`font-mono text-[11px] ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00FF9D]'}`}>
                {isMockMode ? '20-QUESTION PRACTICE' : 'EXAM LOCKDOWN'}
              </span>
            )}
          </div>

          <div className="p-6 sm:p-7 space-y-5 text-center">
            <div
              className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center ${
                showWindowShrunkGate
                  ? 'bg-[#FFB800]/15 border-[#FFB800]/55 text-[#FFD166]'
                  : 'bg-[#00F0FF]/15 border-[#00F0FF]/45 text-[#00F0FF]'
              }`}
            >
              {showWindowShrunkGate ? (
                <AlertTriangle className="w-7 h-7" />
              ) : (
                <Maximize2 className="w-7 h-7" />
              )}
            </div>

            <div className="space-y-2">
              <h2 id="proctor-fs-title" className="font-display text-2xl font-bold text-white">
                {showWindowShrunkGate
                  ? 'Browser Window Shrunk — Maximize to Continue'
                  : isProctoringActive
                    ? 'Return to Fullscreen to Continue'
                    : 'Enter Fullscreen to Launch CHRONOSPHERE'}
              </h2>
              <p className="text-sm text-[#C8D7EA] leading-relaxed">
                {showWindowShrunkGate ? (
                  <>
                    Your browser window was resized to{' '}
                    <strong className="text-[#FFD166]">
                      {windowSizeState.widthPct}% × {windowSizeState.heightPct}%
                    </strong>{' '}
                    of the screen. Shrinking or split-screening the window is not permitted during CHRONOSPHERE.
                    Expand your browser to full screen to resume immediately.
                  </>
                ) : (
                  <>
                    CHRONOSPHERE runs in <strong className="text-white">Full Borderless Browser Mode</strong> from
                    start to finish — hiding the URL bar, tabs, and toolbar. Minimizing, resizing, exiting fullscreen,
                    or switching tabs triggers an instant admin alert.
                  </>
                )}
              </p>
            </div>

            {shrinkNotice && (
              <div className="rounded-xl bg-[#FF2A5F]/14 border border-[#FF2A5F]/55 px-4 py-2.5 text-xs text-[#FFD5E0] font-medium">
                {shrinkNotice}
              </div>
            )}

            <div className="rounded-xl bg-[#040812] border border-white/10 p-3.5 text-left text-xs text-[#BFD0E5] space-y-1.5">
              <div>• <strong className="text-white">Full Screen Required:</strong> Keep the browser maximized or in borderless fullscreen at all times.</div>
              <div>• <strong className="text-[#FFD166]">2-Warning Limit:</strong> During gameplay, shrinking, minimizing, or switching tabs triggers warnings and locks on the 3rd strike.</div>
              <div>• <strong className="text-[#FF6B8E]">Admin Unlock Only:</strong> Locked workstations can only be opened by an Admin.</div>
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
                  ? 'Checking Fullscreen...'
                  : showWindowShrunkGate
                    ? 'I Maximized My Window — Resume'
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
