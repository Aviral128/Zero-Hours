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
  }, [authToken, bootstrap?.student.id, isAdminRoute, refreshSession, screen, setConnectionState, updateBatch]);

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
      <div className="crt-scanline-overlay" aria-hidden="true" />
    </div>
  );
}
