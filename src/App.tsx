import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Radio, ShieldAlert, Terminal, X } from 'lucide-react';
import { useGameStore } from './store/gameStore.ts';
import {
  CompletionScreen,
  ExpiredScreen,
  OperatorLoginScreen,
  TitleScreen,
  WaitingRoomScreen,
} from './components/student/TitleAndAuthScreens.tsx';
import {
  EvidenceJournalDrawer,
  GameWorkspace,
  UtilityModals,
} from './components/student/GameHudAndOverlays.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import { ProctorGuard } from './components/student/ProctorGuard.tsx';

export default function App() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  const navigateTo = useCallback((nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  const screen = useGameStore((s) => s.screen);
  const bootstrap = useGameStore((s) => s.bootstrap);
  const authToken = useGameStore((s) => s.authToken);
  const settings = useGameStore((s) => s.settings);
  const fetchSystemMode = useGameStore((s) => s.fetchSystemMode);
  const setActiveMode = useGameStore((s) => s.setActiveMode);
  const refreshSession = useGameStore((s) => s.refreshSession);
  const updateBatch = useGameStore((s) => s.updateBatch);
  const setConnectionState = useGameStore((s) => s.setConnectionState);
  const adminBroadcast = useGameStore((s) => s.adminBroadcast);
  const setAdminBroadcast = useGameStore((s) => s.setAdminBroadcast);
  const showToast = useGameStore((s) => s.showToast);
  const disconnectSession = useGameStore((s) => s.disconnectSession);

  // Block right-click context menu, Inspect/DevTools, View Source, and browser shortcuts
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    };

    const blockContextMenu = (e: MouseEvent) => {
      if (isAdminRoute) return;
      e.preventDefault();
      e.stopPropagation();
    };

    const blockSecondaryMouse = (e: MouseEvent) => {
      if (isAdminRoute) return;
      if (e.button === 2 || e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const blockClipboardOrDrag = (e: Event) => {
      if (isAdminRoute) return;
      if (e.type === 'dragstart' || !isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    const blockShortcuts = (e: KeyboardEvent) => {
      if (isAdminRoute) return;

      const key = e.key.toLowerCase();
      const code = e.code;
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      // Block all Function keys F1-F12 (Inspect F12, Help F1, Find F3, Reload F5, Address F6, Caret F7, Fullscreen F11, etc.) and PrintScreen
      if (
        /^F([1-9]|1[0-2])$/.test(e.key) ||
        /^F([1-9]|1[0-2])$/.test(code) ||
        e.key === 'PrintScreen' ||
        code === 'PrintScreen' ||
        e.key === 'ContextMenu' ||
        code === 'ContextMenu'
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Block Alt/Option browser navigation (Back / Forward / Home)
      if (e.altKey && ['ArrowLeft', 'ArrowRight', 'Home', 'F4'].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (ctrlOrMeta) {
        // Match physical key codes too so macOS Cmd+Option+I/J/C/U/K (which alters e.key) are always caught
        const devToolsShiftCodes = new Set([
          'KeyI', 'KeyJ', 'KeyC', 'KeyK', 'KeyE', 'KeyM', 'KeyS', 'KeyR', 'KeyP', 'KeyU', 'KeyF', 'KeyG', 'KeyT', 'KeyN', 'KeyQ', 'KeyB', 'Delete', 'Backspace',
        ]);
        const devToolsAltCodes = new Set([
          'KeyI', 'KeyJ', 'KeyC', 'KeyK', 'KeyE', 'KeyU', 'KeyS', 'KeyF',
        ]);
        const blockedSingleCodes = new Set([
          'KeyU', 'KeyS', 'KeyP', 'KeyR', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'KeyO', 'KeyE', 'KeyT', 'KeyN', 'KeyW', 'KeyD', 'KeyB', 'KeyQ',
          'Tab', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9',
          'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract',
        ]);

        if (
          (e.shiftKey && (devToolsShiftCodes.has(code) || ['i', 'j', 'c', 'k', 'e', 'm', 's', 'r', 'p', 'u', 'f', 'g', 't', 'n', 'q', 'b'].includes(key))) ||
          (e.altKey && (devToolsAltCodes.has(code) || ['i', 'j', 'c', 'k', 'e', 'u', 's', 'f'].includes(key))) ||
          blockedSingleCodes.has(code) ||
          ['u', 's', 'p', 'r', 'f', 'g', 'h', 'j', 'k', 'l', 'o', 'e', 't', 'n', 'w', 'd', 'b', 'q'].includes(key)
        ) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        // Block copy/cut/paste/select-all outside inputs and textareas
        if (
          (['c', 'x', 'v', 'a'].includes(key) || ['KeyC', 'KeyX', 'KeyV', 'KeyA'].includes(code)) &&
          !isEditableTarget(e.target)
        ) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
    };

    window.addEventListener('contextmenu', blockContextMenu, { capture: true });
    window.addEventListener('auxclick', blockSecondaryMouse, { capture: true });
    window.addEventListener('mousedown', blockSecondaryMouse, { capture: true });
    window.addEventListener('keydown', blockShortcuts, { capture: true });
    document.addEventListener('copy', blockClipboardOrDrag, { capture: true });
    document.addEventListener('cut', blockClipboardOrDrag, { capture: true });
    document.addEventListener('paste', blockClipboardOrDrag, { capture: true });
    document.addEventListener('selectstart', blockClipboardOrDrag, { capture: true });
    document.addEventListener('dragstart', blockClipboardOrDrag, { capture: true });

    return () => {
      window.removeEventListener('contextmenu', blockContextMenu, { capture: true });
      window.removeEventListener('auxclick', blockSecondaryMouse, { capture: true });
      window.removeEventListener('mousedown', blockSecondaryMouse, { capture: true });
      window.removeEventListener('keydown', blockShortcuts, { capture: true });
      document.removeEventListener('copy', blockClipboardOrDrag, { capture: true });
      document.removeEventListener('cut', blockClipboardOrDrag, { capture: true });
      document.removeEventListener('paste', blockClipboardOrDrag, { capture: true });
      document.removeEventListener('selectstart', blockClipboardOrDrag, { capture: true });
      document.removeEventListener('dragstart', blockClipboardOrDrag, { capture: true });
    };
  }, [isAdminRoute]);

  // Sync Accessibility root classes (Large Text, High-Contrast Mode, Reduced Motion)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('large-text-mode', settings.largeText);
    document.documentElement.classList.toggle('high-contrast-mode', settings.highContrast);
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
    return () => {
      document.documentElement.classList.remove('large-text-mode', 'high-contrast-mode', 'reduced-motion');
    };
  }, [settings.largeText, settings.highContrast, settings.reducedMotion]);

  // Fetch global REAL/MOCK mode first, then attempt automatic session recovery for that mode
  useEffect(() => {
    if (isAdminRoute) return;
    let active = true;
    void (async () => {
      await fetchSystemMode();
      if (active) {
        await refreshSession();
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchSystemMode, isAdminRoute, refreshSession]);

  // Keep non-playing screens (Title, Login, Completed, Expired) live-synced whenever Super Admin toggles between Real & Mock modes
  useEffect(() => {
    if (isAdminRoute) return;
    if (screen !== 'TITLE' && screen !== 'LOGIN' && screen !== 'COMPLETED' && screen !== 'EXPIRED') return;
    const syncNow = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void fetchSystemMode();
    };
    const id = window.setInterval(syncNow, 4000);
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', syncNow);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', syncNow);
    };
  }, [fetchSystemMode, isAdminRoute, screen]);

  // Real-time SSE connection (via fetch + Bearer header for iframe reliability) + polling fallback
  useEffect(() => {
    if (isAdminRoute || !bootstrap) return;
    if (screen !== 'WAITING' && screen !== 'PLAYING') return;

    let cancelled = false;
    let activeController: AbortController | null = null;
    let reconnectTimer: number | null = null;

    const connectSse = async () => {
      if (cancelled) return;
      const controller = new AbortController();
      activeController = controller;

      try {
        const headers: Record<string, string> = { Accept: 'text/event-stream' };
        if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }

        const eventsUrl = bootstrap.mode === 'MOCK' ? '/api/mock/events' : '/api/student/events';
        const res = await fetch(eventsUrl, {
          method: 'GET',
          headers,
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });

        if (cancelled) return;
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 403 && contentType.includes('application/json')) {
          const errData = await res.json().catch(() => null);
          if (errData?.modeMismatch && (errData.activeMode === 'MOCK' || errData.activeMode === 'REAL')) {
            setActiveMode(errData.activeMode, true);
            return;
          }
        }
        if (!res.ok || !res.body || !contentType.includes('text/event-stream')) {
          setConnectionState('RECONNECTING');
          if (res.status !== 401 && !cancelled) {
            reconnectTimer = window.setTimeout(connectSse, 5000);
          }
          return;
        }

        setConnectionState('CONNECTED');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done || cancelled) break;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            if (!frame.trim()) continue;
            let eventName = 'message';
            const dataLines: string[] = [];

            for (const line of frame.split(/\r?\n/)) {
              if (!line || line.startsWith(':')) continue;
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trimStart());
              }
            }

            if (eventName === 'connected') {
              setConnectionState('CONNECTED');
            } else if (eventName === 'batch:update' && dataLines.length > 0) {
              try {
                const payload = JSON.parse(dataLines.join('\n'));
                updateBatch(payload);
              } catch {
                // ignore malformed event
              }
            } else if (eventName === 'admin:broadcast' && dataLines.length > 0) {
              try {
                const payload = JSON.parse(dataLines.join('\n'));
                if (payload && typeof payload.message === 'string') {
                  setAdminBroadcast(payload);
                }
              } catch {
                // ignore malformed event
              }
            } else if (eventName === 'system:mode_changed' && dataLines.length > 0) {
              try {
                const payload = JSON.parse(dataLines.join('\n'));
                if (payload?.mode === 'MOCK' || payload?.mode === 'REAL') {
                  setActiveMode(payload.mode, true);
                }
              } catch {
                // ignore malformed event
              }
            } else if (eventName === 'session:command' && dataLines.length > 0) {
              try {
                const payload = JSON.parse(dataLines.join('\n'));
                if (payload?.action === 'KICK' || payload?.action === 'REVOKE') {
                  disconnectSession('LOGIN');
                  showToast(payload.reason || 'Session disconnected by Competition Command.');
                } else if (payload?.action === 'SYNC') {
                  if (payload.reason) showToast(String(payload.reason));
                  void refreshSession();
                }
              } catch {
                // ignore malformed event
              }
            }
          }
        }

        if (!cancelled) {
          setConnectionState('RECONNECTING');
          reconnectTimer = window.setTimeout(connectSse, 4000);
        }
      } catch {
        if (!cancelled) {
          setConnectionState('RECONNECTING');
          reconnectTimer = window.setTimeout(connectSse, 5000);
        }
      }
    };

    void connectSse();

    // Resilient polling fallback (handles school proxies or dropped SSE)
    const poll = window.setInterval(async () => {
      const ok = await refreshSession();
      if (ok) setConnectionState('CONNECTED');
    }, 6000);

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      if (activeController) activeController.abort();
      clearInterval(poll);
    };
  }, [authToken, bootstrap?.mode, bootstrap?.student.id, disconnectSession, isAdminRoute, refreshSession, screen, setActiveMode, setAdminBroadcast, setConnectionState, showToast, updateBatch]);

  if (isAdminRoute) {
    return (
      <>
        <AdminDashboard onReturnHome={() => navigateTo('/')} />
        <div className="crt-scanline-overlay" aria-hidden="true" />
      </>
    );
  }

  const motionClass = settings.reducedMotion ? 'reduced-motion' : '';

  return (
    <div className={`min-h-screen bg-[#020408] text-[#F5F8FC] student-lockdown ${motionClass}`}>
      {screen === 'TITLE' && <TitleScreen onOpenAdminLogin={() => navigateTo('/admin')} />}
      {screen === 'LOGIN' && <OperatorLoginScreen onOpenAdminLogin={() => navigateTo('/admin')} />}
      {screen === 'WAITING' && <WaitingRoomScreen />}
      {screen === 'PLAYING' && <GameWorkspace />}
      {screen === 'COMPLETED' && <CompletionScreen />}
      {screen === 'EXPIRED' && <ExpiredScreen />}

      <EvidenceJournalDrawer />
      <UtilityModals />
      <ProctorGuard onOpenAdminLogin={() => navigateTo('/admin')} />

      {adminBroadcast && (() => {
        const sev = adminBroadcast.severity;
        const theme =
          sev === 'ECHO_GLITCH'
            ? {
                title: 'ECHO SIGNAL INTRUSION',
                ackLabel: 'PURGE SIGNAL',
                accent: '#FF2A5F',
                textCls: 'text-[#FF4267]',
                borderCls: 'border-[#FF2A5F]/80 shadow-[0_0_28px_rgba(255,42,95,0.35)]',
                headerBg: 'bg-[#FF2A5F]/15 hazard-stripe-crimson border-b border-[#FF2A5F]/35',
                iconWrap: 'bg-[#FF2A5F]/20 border-[#FF2A5F]/65 text-[#FF4267]',
                btnCls: 'bg-[#FF2A5F]/20 border border-[#FF2A5F]/75 text-[#F5F8FC] hover:bg-[#FF2A5F] hover:text-white',
                barCls: 'bg-gradient-to-r from-[#FF2A5F] via-[#FF4267] to-[#FF2A5F]',
                Icon: ShieldAlert,
                glitch: true,
              }
            : sev === 'ALERT'
              ? {
                  title: 'PRIORITY FACILITY ALERT',
                  ackLabel: 'ACKNOWLEDGE',
                  accent: '#FFB800',
                  textCls: 'text-[#FCD34D]',
                  borderCls: 'border-[#FFB800]/80 shadow-[0_0_28px_rgba(255,184,0,0.3)]',
                  headerBg: 'bg-[#FFB800]/14 hazard-stripe-amber border-b border-[#FFB800]/35',
                  iconWrap: 'bg-[#FFB800]/20 border-[#FFB800]/65 text-[#FCD34D]',
                  btnCls: 'bg-[#FFB800]/20 border border-[#FFB800]/75 text-[#FCD34D] hover:bg-[#FFB800] hover:text-[#020408]',
                  barCls: 'bg-gradient-to-r from-[#FFB800] via-[#FCD34D] to-[#F59E0B]',
                  Icon: AlertTriangle,
                  glitch: false,
                }
              : sev === 'OVERRIDE'
                ? {
                    title: 'COMMAND SYSTEM OVERRIDE',
                    ackLabel: 'CONFIRM',
                    accent: '#00FF9D',
                    textCls: 'text-[#00FF9D]',
                    borderCls: 'border-[#00FF9D]/80 shadow-[0_0_28px_rgba(0,255,157,0.28)]',
                    headerBg: 'bg-[#00FF9D]/10 border-b border-[#00FF9D]/30',
                    iconWrap: 'bg-[#00FF9D]/18 border-[#00FF9D]/60 text-[#00FF9D]',
                    btnCls: 'bg-[#00FF9D]/18 border border-[#00FF9D]/70 text-[#F5F8FC] hover:bg-[#00FF9D] hover:text-[#020408]',
                    barCls: 'bg-gradient-to-r from-[#00FF9D] via-[#00F0FF] to-[#00FF9D]',
                    Icon: Terminal,
                    glitch: false,
                  }
                : {
                    title: 'COMMAND BRIEFING',
                    ackLabel: 'ACKNOWLEDGE',
                    accent: '#00F0FF',
                    textCls: 'text-[#35D9FF]',
                    borderCls: 'border-[#00F0FF]/80 shadow-[0_0_28px_rgba(0,240,255,0.28)]',
                    headerBg: 'bg-[#00F0FF]/10 border-b border-[#00F0FF]/30',
                    iconWrap: 'bg-[#00F0FF]/18 border-[#00F0FF]/60 text-[#35D9FF]',
                    btnCls: 'bg-[#00F0FF]/18 border border-[#00F0FF]/70 text-[#F5F8FC] hover:bg-[#00F0FF] hover:text-[#020408]',
                    barCls: 'bg-gradient-to-r from-[#00F0FF] via-[#00FF9D] to-[#00F0FF]',
                    Icon: Radio,
                    glitch: false,
                  };

        const Icon = theme.Icon;
        const sentTime = adminBroadcast.ts
          ? new Date(adminBroadcast.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          : '';

        return (
          <div
            key={adminBroadcast.id}
            role="alert"
            aria-live="assertive"
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[65] w-[min(94vw,42rem)] modal-pop-in"
          >
            <div className={`relative chrono-glass rounded-2xl overflow-hidden border  ${theme.borderCls}`}>
              {/* Precision Corner Reticles */}
              <span className="pointer-events-none absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2" style={{ borderColor: theme.accent }} />
              <span className="pointer-events-none absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t-2 border-r-2" style={{ borderColor: theme.accent }} />

              {/* Top Channel Telemetry Strip */}
              <div className={`px-5 py-2 flex items-center justify-between gap-3 ${theme.headerBg}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full animate-pulse shrink-0"
                    style={{ backgroundColor: theme.accent, boxShadow: `0 0 10px ${theme.accent}` }}
                  />
                  <span className={`font-mono text-[11px] font-bold uppercase tracking-[0.22em] truncate ${theme.textCls} ${theme.glitch ? 'echo-glitch-text' : ''}`}>
                    {theme.title}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 font-mono text-[10px] text-[#35D9FF] shrink-0">
                  <span className="hidden sm:inline uppercase tracking-wider">{adminBroadcast.scopeLabel}</span>
                  {sentTime && <span className="tabular-nums opacity-80">{sentTime}</span>}
                </div>
              </div>

              {/* Message Body */}
              <div className="px-5 py-4 bg-[#020408]/90 backdrop-blur-md flex items-start gap-4">
                <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${theme.iconWrap}`}>
                  <Icon className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <p className={`text-base sm:text-[17px] font-semibold text-[#F5F8FC] leading-snug break-words ${theme.glitch ? 'echo-glitch-text' : ''}`}>
                    {adminBroadcast.message}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#B8C4D4]">
                    <span>ORIGIN: <strong className="text-[#F5F8FC]">{adminBroadcast.sender}</strong></span>
                    <span className="sm:hidden">· {adminBroadcast.scopeLabel}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAdminBroadcast(null)}
                    className={`px-3.5 py-2 rounded-xl font-mono text-[11px] font-bold tracking-wider uppercase inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${theme.btnCls}`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{theme.ackLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminBroadcast(null)}
                    aria-label="Dismiss announcement"
                    className="p-2 rounded-xl text-[#B8C4D4] hover:text-white hover:bg-white/[0.08] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 14s Auto-Dismiss Countdown Laser Bar */}
              <div className="h-[3px] w-full bg-white/[0.08] overflow-hidden">
                <div className={`h-full w-full broadcast-drain-bar ${theme.barCls}`} />
              </div>
            </div>
          </div>
        );
      })()}

      <div className="crt-scanline-overlay" aria-hidden="true" />
    </div>
  );
}
