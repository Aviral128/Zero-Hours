import { useCallback, useEffect, useState } from 'react';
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
  const refreshSession = useGameStore((s) => s.refreshSession);
  const updateBatch = useGameStore((s) => s.updateBatch);
  const setConnectionState = useGameStore((s) => s.setConnectionState);
  const adminBroadcast = useGameStore((s) => s.adminBroadcast);
  const setAdminBroadcast = useGameStore((s) => s.setAdminBroadcast);
  const showToast = useGameStore((s) => s.showToast);
  const setScreen = useGameStore((s) => s.setScreen);

  // Block right-click context menu, Inspect/DevTools, View Source, and browser shortcuts
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    };

    const blockContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const blockSecondaryMouse = (e: MouseEvent) => {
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
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      // Always block DevTools / Inspect / View Source / Reload / Function shortcuts
      if (
        e.key === 'F12' ||
        e.key === 'F1' ||
        e.key === 'F3' ||
        e.key === 'F5' ||
        e.key === 'F6' ||
        e.key === 'F7'
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (ctrlOrMeta) {
        // DevTools & Inspector shortcuts (Windows, Linux, macOS)
        if (
          (e.shiftKey && ['i', 'j', 'c', 'k', 'e', 'm', 's', 'r', 'p', 'u', 'f', 'g'].includes(key)) ||
          (e.altKey && ['i', 'j', 'c', 'k', 'e', 'u'].includes(key)) ||
          ['u', 's', 'p', 'r', 'f', 'g', 'h', 'j', 'k', 'l', 'o', 'e'].includes(key)
        ) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        // On student screens, also block copy/cut/paste/select-all outside inputs
        if (!isAdminRoute && ['c', 'x', 'v', 'a'].includes(key) && !isEditableTarget(e.target)) {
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
    document.addEventListener('dragstart', blockClipboardOrDrag, { capture: true });

    return () => {
      window.removeEventListener('contextmenu', blockContextMenu, { capture: true });
      window.removeEventListener('auxclick', blockSecondaryMouse, { capture: true });
      window.removeEventListener('mousedown', blockSecondaryMouse, { capture: true });
      window.removeEventListener('keydown', blockShortcuts, { capture: true });
      document.removeEventListener('copy', blockClipboardOrDrag, { capture: true });
      document.removeEventListener('cut', blockClipboardOrDrag, { capture: true });
      document.removeEventListener('dragstart', blockClipboardOrDrag, { capture: true });
    };
  }, [isAdminRoute]);

  // Sync optional Large Readable Text scaling on the document root
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('large-text-mode', settings.largeText);
    return () => {
      document.documentElement.classList.remove('large-text-mode');
    };
  }, [settings.largeText]);

  // Automatic session recovery on browser refresh (HttpOnly session cookie)
  useEffect(() => {
    if (isAdminRoute) return;
    refreshSession();
  }, [isAdminRoute, refreshSession]);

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

        const res = await fetch('/api/student/events', {
          method: 'GET',
          headers,
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });

        if (cancelled) return;
        const contentType = res.headers.get('content-type') || '';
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
            } else if (eventName === 'session:command' && dataLines.length > 0) {
              try {
                const payload = JSON.parse(dataLines.join('\n'));
                if (payload?.action === 'KICK') {
                  showToast(payload.reason || 'Session disconnected by Competition Command.');
                  setScreen('LOGIN');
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
  }, [authToken, bootstrap?.student.id, isAdminRoute, refreshSession, screen, setAdminBroadcast, setConnectionState, setScreen, showToast, updateBatch]);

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
    <div className={`min-h-screen bg-[#000000] text-[#F5F8FC] student-lockdown ${motionClass}`}>
      {screen === 'TITLE' && <TitleScreen onOpenAdminLogin={() => navigateTo('/admin')} />}
      {screen === 'LOGIN' && <OperatorLoginScreen onOpenAdminLogin={() => navigateTo('/admin')} />}
      {screen === 'WAITING' && <WaitingRoomScreen />}
      {screen === 'PLAYING' && <GameWorkspace />}
      {screen === 'COMPLETED' && <CompletionScreen />}
      {screen === 'EXPIRED' && <ExpiredScreen />}

      <EvidenceJournalDrawer />
      <UtilityModals />

      {adminBroadcast && (
        <div
          role="alert"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,38rem)] modal-pop-in"
        >
          <div
            className={`chrono-glass rounded-2xl px-5 py-4 border backdrop-blur-xl shadow-2xl flex items-start justify-between gap-4 ${
              adminBroadcast.severity === 'ECHO_GLITCH'
                ? 'border-[#FF2A5F]/75 shadow-[0_0_44px_rgba(255,42,95,0.35)]'
                : adminBroadcast.severity === 'ALERT'
                  ? 'border-[#FFB800]/75 shadow-[0_0_38px_rgba(255,184,0,0.28)]'
                  : adminBroadcast.severity === 'OVERRIDE'
                    ? 'border-[#00FF9D]/70 shadow-[0_0_38px_rgba(0,255,157,0.25)]'
                    : 'border-[#00F0FF]/70 shadow-[0_0_38px_rgba(0,240,255,0.28)]'
            }`}
          >
            <div className="space-y-1 min-w-0">
              <div
                className={`font-mono text-[11px] font-bold uppercase tracking-[0.22em] ${
                  adminBroadcast.severity === 'ECHO_GLITCH'
                    ? 'text-[#FF5C85]'
                    : adminBroadcast.severity === 'ALERT'
                      ? 'text-[#FFD166]'
                      : adminBroadcast.severity === 'OVERRIDE'
                        ? 'text-[#00FF9D]'
                        : 'text-[#00F0FF]'
                }`}
              >
                {adminBroadcast.severity === 'ECHO_GLITCH'
                  ? 'ECHO SIGNAL INTRUSION'
                  : adminBroadcast.severity === 'ALERT'
                    ? 'PRIORITY FACILITY ALERT'
                    : adminBroadcast.severity === 'OVERRIDE'
                      ? 'COMMAND SYSTEM OVERRIDE'
                      : 'COMMAND TRANSMISSION'}{' '}
                · {adminBroadcast.scopeLabel}
              </div>
              <p className="text-sm sm:text-base font-medium text-[#FFFFFF] leading-snug break-words">
                {adminBroadcast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAdminBroadcast(null)}
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-xs font-mono text-[#D0DCEB] shrink-0 transition-colors"
            >
              ACK
            </button>
          </div>
        </div>
      )}

      <div className="crt-scanline-overlay" aria-hidden="true" />
    </div>
  );
}
