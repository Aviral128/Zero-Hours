import { useGameStore } from '../store/gameStore.ts';

type ClientErrorCategory = 'AUTO_CLIENT' | 'API_ERROR' | 'MINIGAME' | 'NETWORK' | 'AUDIO';

const CLIENT_DEDUPE_MS = 30_000;
const CLIENT_MAX_PER_MIN = 10;
const recentClientErrors = new Map<string, number>();
let recentReportTimestamps: number[] = [];
let installed = false;

export function shouldIgnoreNoise(message: string): boolean {
  const lower = message.toLowerCase();
  if (!lower.trim()) return true;
  // Ignore harmless ResizeObserver browser warnings and Vite HMR / proxy dev WebSocket noise
  if (lower.includes('resizeobserver loop')) return true;
  if (lower.includes('websocket closed without opened')) return true;
  if (lower.includes('failed to connect to websocket')) return true;
  if (lower.includes('websocket') && (lower.includes('hmr') || lower.includes('vite'))) return true;
  if (lower.includes('aborterror') || lower.includes('the user aborted a request')) return true;
  return false;
}

export function reportClientError(
  category: ClientErrorCategory,
  message: string,
  context?: string,
): void {
  if (typeof window === 'undefined') return;
  const cleanMsg = String(message || '').replace(/\s+/g, ' ').trim().slice(0, 260);
  if (shouldIgnoreNoise(cleanMsg)) return;

  const now = Date.now();
  const key = `${category}::${cleanMsg.slice(0, 120)}`;
  const last = recentClientErrors.get(key);
  if (last && now - last < CLIENT_DEDUPE_MS) return;

  recentReportTimestamps = recentReportTimestamps.filter((ts) => now - ts < 60_000);
  if (recentReportTimestamps.length >= CLIENT_MAX_PER_MIN) return;

  recentClientErrors.set(key, now);
  recentReportTimestamps.push(now);

  const state = useGameStore.getState();
  const isAdminRoute = window.location.pathname.startsWith('/admin');
  const mode = isAdminRoute ? 'ADMIN' : (state.bootstrap?.mode ?? state.activeMode);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (!isAdminRoute && state.authToken) {
    headers.Authorization = `Bearer ${state.authToken}`;
  }

  const payload = JSON.stringify({
    category,
    message: cleanMsg,
    context: context ? String(context).slice(0, 120) : undefined,
    route: window.location.pathname.slice(0, 80),
    mode,
  });

  fetch('/api/incidents/report', {
    method: 'POST',
    headers,
    credentials: 'include',
    keepalive: true,
    body: payload,
  }).catch(() => {
    // never recurse on network failure while reporting an error
  });
}

export function installGlobalErrorReporter(): void {
  if (typeof window === 'undefined' || installed) return;
  installed = true;

  window.addEventListener('error', (event) => {
    const err = event.error;
    const msg =
      (err instanceof Error ? `${err.name}: ${err.message}` : event.message) ||
      'Unhandled window error';
    const src = event.filename
      ? `${event.filename.split('/').pop()}:${event.lineno ?? 0}`
      : 'window.onerror';
    reportClientError('AUTO_CLIENT', msg, src);
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? `${reason.name}: ${reason.message}`
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    reportClientError('AUTO_CLIENT', msg, 'unhandledrejection');
  });
}
