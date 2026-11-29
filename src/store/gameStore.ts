import { create } from 'zustand';
import type {
  AccessibilitySettings,
  BatchSnapshot,
  ChallengeOutcome,
  PublicChallenge,
  StudentProgressSnapshot,
  StudentSessionBootstrap,
} from '../shared/types.ts';
import { soundEngine } from '../audio/soundEngine.ts';

export type AppScreen = 'TITLE' | 'LOGIN' | 'WAITING' | 'PLAYING' | 'COMPLETED' | 'EXPIRED';

export interface VfxEvent {
  type: 'CORRECT' | 'INCORRECT' | 'BYPASS' | 'DOOR_UNLOCK';
  challengeId?: string;
  ts: number;
}

export interface AdminBroadcastNotice {
  id: string;
  message: string;
  severity: 'INFO' | 'ALERT' | 'OVERRIDE' | 'ECHO_GLITCH';
  sender: string;
  scopeLabel: string;
  ts: string;
}

interface GameStoreState {
  screen: AppScreen;
  authToken: string | null;
  bootstrap: StudentSessionBootstrap | null;
  connectionState: 'CONNECTED' | 'RECONNECTING' | 'OFFLINE';
  serverTimeOffsetMs: number;
  activeChallenge: PublicChallenge | null;
  activeChallengeAlreadySolved: boolean;
  activeChallengeOutcome: ChallengeOutcome | null;
  activeChallengeAttempts: number;
  loadingChallenge: boolean;
  challengeFeedback: { type: 'NEUTRAL_REJECT' | 'SUCCESS' | 'BYPASSED'; message: string } | null;
  lastVfxEvent: VfxEvent | null;
  journalOpen: boolean;
  settingsOpen: boolean;
  controlsOpen: boolean;
  rulesOpen: boolean;
  accessibilityOpen: boolean;
  toastBanner: string | null;
  adminBroadcast: AdminBroadcastNotice | null;
  settings: AccessibilitySettings;

  setScreen: (screen: AppScreen) => void;
  setAuthSession: (token: string | null, bootstrap: StudentSessionBootstrap) => void;
  updateBatch: (batch: BatchSnapshot) => void;
  updateProgress: (progress: StudentProgressSnapshot, completionRecord?: StudentSessionBootstrap['completionRecord']) => void;
  setConnectionState: (state: 'CONNECTED' | 'RECONNECTING' | 'OFFLINE') => void;
  openChallenge: (challengeId: string) => Promise<void>;
  closeChallenge: () => void;
  submitChallenge: (challengeId: string, payload: Record<string, unknown>) => Promise<boolean>;
  bypassChallenge: (challengeId: string) => Promise<boolean>;
  saveCheckpoint: (posX: number, posY: number, roomId?: string) => Promise<void>;
  advanceChapter: (targetChapter: number) => Promise<void>;
  startCutscene: (cutsceneId: string) => Promise<{ startedAt: string; requiredDurationSec: number } | null>;
  completeCutscene: (cutsceneId: string) => Promise<{ ok: boolean; fatal?: boolean; error?: string }>;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
  setJournalOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setControlsOpen: (open: boolean) => void;
  setRulesOpen: (open: boolean) => void;
  setAccessibilityOpen: (open: boolean) => void;
  showToast: (msg: string) => void;
  setAdminBroadcast: (notice: AdminBroadcastNotice | null) => void;
  updateSettings: (partial: Partial<AccessibilitySettings>) => void;
}

const DEFAULT_SETTINGS: AccessibilitySettings = {
  highContrast: true,
  largeText: false,
  reducedMotion: false,
  captionsEnabled: true,
  rhythmVisualAssist: true,
  audioLatencyOffsetMs: 0,
  masterVolume: 0.95,
  musicVolume: 0.72,
  sfxVolume: 1.0,
  voiceMode: 'NATURAL',
  graphicsPreset: 'HIGH',
};

function deriveScreen(boot: StudentSessionBootstrap): AppScreen {
  if (boot.sessionStatus === 'COMPLETED' || boot.completionRecord) return 'COMPLETED';
  if (boot.sessionStatus === 'EXPIRED' || boot.batch.status === 'CLOSED') return 'EXPIRED';
  if (boot.batch.status === 'RUNNING') return 'PLAYING';
  return 'WAITING';
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  screen: 'TITLE',
  authToken: null,
  bootstrap: null,
  connectionState: 'CONNECTED',
  serverTimeOffsetMs: 0,
  activeChallenge: null,
  activeChallengeAlreadySolved: false,
  activeChallengeOutcome: null,
  activeChallengeAttempts: 0,
  loadingChallenge: false,
  challengeFeedback: null,
  lastVfxEvent: null,
  journalOpen: false,
  settingsOpen: false,
  controlsOpen: false,
  rulesOpen: false,
  accessibilityOpen: false,
  toastBanner: null,
  adminBroadcast: null,
  settings: DEFAULT_SETTINGS,

  setScreen: (screen) => set({ screen }),

  setAuthSession: (token, bootstrap) => {
    const serverNow = Date.parse(bootstrap.batch.serverNow);
    const offset = Number.isFinite(serverNow) ? serverNow - Date.now() : 0;
    set({
      authToken: token,
      bootstrap,
      serverTimeOffsetMs: offset,
      screen: deriveScreen(bootstrap),
      connectionState: 'CONNECTED',
    });
  },

  updateBatch: (batch) => {
    const current = get().bootstrap;
    if (!current) return;
    const serverNow = Date.parse(batch.serverNow);
    const offset = Number.isFinite(serverNow) ? serverNow - Date.now() : get().serverTimeOffsetMs;
    const nextBoot: StudentSessionBootstrap = {
      ...current,
      batch,
      sessionStatus:
        current.sessionStatus === 'COMPLETED'
          ? 'COMPLETED'
          : batch.status === 'RUNNING'
            ? 'ACTIVE'
            : batch.status === 'CLOSED'
              ? 'EXPIRED'
              : current.sessionStatus,
    };
    set({
      bootstrap: nextBoot,
      serverTimeOffsetMs: offset,
      screen: deriveScreen(nextBoot),
    });
    if (batch.status === 'RUNNING' && (!current.progress.startedPlayingAt || !current.progress.activeTimerStartedAt)) {
      void get().refreshSession();
    }
  },

  updateProgress: (progress, completionRecord) => {
    const current = get().bootstrap;
    if (!current) return;
    const nextBoot: StudentSessionBootstrap = {
      ...current,
      progress,
      completionRecord: completionRecord !== undefined ? completionRecord : current.completionRecord,
      sessionStatus: completionRecord ? 'COMPLETED' : current.sessionStatus,
    };
    set({
      bootstrap: nextBoot,
      screen: deriveScreen(nextBoot),
    });
  },

  setConnectionState: (connectionState) => set({ connectionState }),

  openChallenge: async (challengeId) => {
    const token = get().authToken;
    set({ loadingChallenge: true, challengeFeedback: null });
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/student/challenges/${encodeURIComponent(challengeId)}`, {
        headers,
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        get().showToast(data.error || 'Station unavailable.');
        set({ loadingChallenge: false });
        return;
      }
      soundEngine.stopSpeech();
      soundEngine.playInteract();
      const storedOutcome = get().bootstrap?.progress.challengeOutcomes?.[challengeId] || null;
      const outcome: ChallengeOutcome | null =
        data.outcome || storedOutcome || (data.alreadySolved ? 'CORRECT' : null);
      set({
        activeChallenge: data.challenge,
        activeChallengeAlreadySolved: Boolean(data.alreadySolved),
        activeChallengeOutcome: outcome,
        activeChallengeAttempts: Number(data.attemptsOnChallenge ?? 0),
        loadingChallenge: false,
      });
    } catch {
      set({ loadingChallenge: false, connectionState: 'RECONNECTING' });
      get().showToast('Connection interrupted while accessing station.');
    }
  },

  closeChallenge: () =>
    set({
      activeChallenge: null,
      activeChallengeOutcome: null,
      activeChallengeAttempts: 0,
      challengeFeedback: null,
    }),

  submitChallenge: async (challengeId, payload) => {
    const token = get().authToken;
    set({ challengeFeedback: null });
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/student/challenges/${encodeURIComponent(challengeId)}/submit`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        soundEngine.playReject();
        set((s) => ({
          activeChallengeAttempts: Math.max(s.activeChallengeAttempts + 1, Number(data.attemptsOnChallenge ?? 0)),
          lastVfxEvent: { type: 'INCORRECT', challengeId, ts: Date.now() },
          challengeFeedback: {
            type: 'NEUTRAL_REJECT',
            message: data.message || data.error || 'Verification rejected.',
          },
        }));
        return false;
      }

      if (!data.accepted) {
        soundEngine.playReject();
        set((s) => ({
          activeChallengeAttempts: Math.max(s.activeChallengeAttempts + 1, Number(data.attemptsOnChallenge ?? 0)),
          lastVfxEvent: { type: 'INCORRECT', challengeId, ts: Date.now() },
          challengeFeedback: {
            type: 'NEUTRAL_REJECT',
            message: data.message || 'Verification rejected. Submitted sequence was not accepted.',
          },
        }));
        return false;
      }

      soundEngine.playSuccess();
      if (data.obstacleCleared) {
        soundEngine.playDoorSlide();
      }
      if (data.progress) {
        get().updateProgress(data.progress);
      }

      const bannerMsg = data.chapterCleared
        ? 'Sector systems restored — exit elevator is now active.'
        : data.obstacleCleared
          ? 'Obstacle cleared — sealed bulkhead has opened.'
          : 'Station verified and restored (Correct).';

      set({
        challengeFeedback: { type: 'SUCCESS', message: bannerMsg },
        activeChallengeAlreadySolved: true,
        activeChallengeOutcome: 'CORRECT',
        lastVfxEvent: {
          type: data.obstacleCleared ? 'DOOR_UNLOCK' : 'CORRECT',
          challengeId,
          ts: Date.now(),
        },
      });
      get().showToast(bannerMsg);

      setTimeout(() => {
        if (get().activeChallenge?.id === challengeId) {
          set({ activeChallenge: null, challengeFeedback: null });
        }
      }, 950);

      return true;
    } catch {
      set({ connectionState: 'RECONNECTING' });
      set({
        challengeFeedback: {
          type: 'NEUTRAL_REJECT',
          message: 'Connection interrupted. Retrying server sync...',
        },
      });
      return false;
    }
  },

  bypassChallenge: async (challengeId) => {
    const token = get().authToken;
    set({ challengeFeedback: null });
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/student/challenges/${encodeURIComponent(challengeId)}/bypass`, {
        method: 'POST',
        headers,
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        soundEngine.playReject();
        set({
          challengeFeedback: {
            type: 'NEUTRAL_REJECT',
            message: data.error || 'Could not bypass station yet.',
          },
        });
        return false;
      }

      soundEngine.playBypass();
      if (data.obstacleCleared) {
        soundEngine.playDoorSlide();
      }
      if (data.progress) {
        get().updateProgress(data.progress);
      }

      const bannerMsg = data.chapterCleared
        ? 'Station logged as Incorrect — sector exit elevator unlocked.'
        : data.obstacleCleared
          ? 'Station logged as Incorrect — sealed bulkhead opened.'
          : 'Station logged as Incorrect. You may proceed to the next console.';

      set({
        challengeFeedback: { type: 'BYPASSED', message: bannerMsg },
        activeChallengeAlreadySolved: true,
        activeChallengeOutcome: 'INCORRECT',
        lastVfxEvent: {
          type: data.obstacleCleared ? 'DOOR_UNLOCK' : 'BYPASS',
          challengeId,
          ts: Date.now(),
        },
      });
      get().showToast(bannerMsg);

      setTimeout(() => {
        if (get().activeChallenge?.id === challengeId) {
          set({ activeChallenge: null, challengeFeedback: null });
        }
      }, 1050);

      return true;
    } catch {
      set({ connectionState: 'RECONNECTING' });
      return false;
    }
  },

  saveCheckpoint: async (posX, posY, roomId) => {
    const token = get().authToken;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/student/checkpoint', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ posX, posY, roomId }),
      });
      if (res.ok) {
        const data = await res.json();
        const cur = get().bootstrap;
        if (cur && Array.isArray(data.discoveredRooms)) {
          set({
            bootstrap: {
              ...cur,
              progress: {
                ...cur.progress,
                posX,
                posY,
                discoveredRooms: data.discoveredRooms,
              },
            },
          });
        }
      }
    } catch {
      set({ connectionState: 'RECONNECTING' });
    }
  },

  advanceChapter: async (targetChapter) => {
    const token = get().authToken;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/student/advance-chapter', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ targetChapter }),
      });
      const data = await res.json();
      if (!res.ok) {
        get().showToast(data.error || 'Sector transition unavailable.');
        return;
      }
      soundEngine.playDoorSlide();
      if (data.progress) {
        get().updateProgress(data.progress);
      }
    } catch {
      set({ connectionState: 'RECONNECTING' });
    }
  },

  startCutscene: async (cutsceneId) => {
    const token = get().authToken;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/student/cutscene/start', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ cutsceneId }),
      });
      if (res.status === 401) {
        const data = await res.json().catch(() => ({}));
        const msg = String(data.error || '').toLowerCase();
        set({ screen: msg.includes('expired') ? 'EXPIRED' : 'LOGIN' });
        return null;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  completeCutscene: async (cutsceneId) => {
    const token = get().authToken;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/student/cutscene/complete', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ cutsceneId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        const msg = String(data.error || '').toLowerCase();
        set({ screen: msg.includes('expired') ? 'EXPIRED' : 'LOGIN' });
        return { ok: false, fatal: true, error: data.error || 'Session expired.' };
      }
      if (!res.ok) {
        return { ok: false, fatal: false, error: data.error || 'Synchronizing sequence...' };
      }
      if (data.progress) {
        get().updateProgress(data.progress, data.completionRecord);
      }
      return { ok: true };
    } catch {
      return { ok: false, fatal: false, error: 'Connection interrupted.' };
    }
  },

  refreshSession: async () => {
    const token = get().authToken;
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/student/session', {
        headers,
        credentials: 'include',
      });
      if (res.status === 401) {
        const currentScreen = get().screen;
        if (currentScreen === 'PLAYING' || currentScreen === 'WAITING') {
          const data = await res.json().catch(() => ({}));
          const msg = String(data.error || '').toLowerCase();
          set({ screen: msg.includes('expired') ? 'EXPIRED' : 'LOGIN' });
        }
        return false;
      }
      if (!res.ok) {
        return false;
      }
      const data = (await res.json()) as StudentSessionBootstrap & {
        authenticated?: boolean;
        expired?: boolean;
      };
      if (data.authenticated === false) {
        const currentScreen = get().screen;
        if (currentScreen === 'PLAYING' || currentScreen === 'WAITING') {
          set({ screen: data.expired ? 'EXPIRED' : 'LOGIN' });
        }
        return false;
      }
      get().setAuthSession(token, data);
      return true;
    } catch {
      set({ connectionState: 'RECONNECTING' });
      return false;
    }
  },

  logout: async () => {
    const token = get().authToken;
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      await fetch('/api/student/logout', { method: 'POST', headers, credentials: 'include' });
    } catch {
      // ignore network error during logout
    }
    soundEngine.stopSpeech();
    soundEngine.stopAmbient();
    set({
      authToken: null,
      bootstrap: null,
      activeChallenge: null,
      activeChallengeOutcome: null,
      activeChallengeAttempts: 0,
      settingsOpen: false,
      accessibilityOpen: false,
      controlsOpen: false,
      rulesOpen: false,
      journalOpen: false,
      screen: 'TITLE',
    });
  },

  setJournalOpen: (journalOpen) => set({ journalOpen }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setControlsOpen: (controlsOpen) => set({ controlsOpen }),
  setRulesOpen: (rulesOpen) => set({ rulesOpen }),
  setAccessibilityOpen: (accessibilityOpen) => set({ accessibilityOpen }),

  showToast: (toastBanner) => {
    set({ toastBanner });
    setTimeout(() => {
      if (get().toastBanner === toastBanner) {
        set({ toastBanner: null });
      }
    }, 3600);
  },

  setAdminBroadcast: (adminBroadcast) => {
    if (adminBroadcast) {
      if (adminBroadcast.severity === 'ECHO_GLITCH' || adminBroadcast.severity === 'ALERT') {
        soundEngine.playReject();
      } else {
        soundEngine.playInteract();
      }
      set({ adminBroadcast });
      const id = adminBroadcast.id;
      setTimeout(() => {
        if (get().adminBroadcast?.id === id) {
          set({ adminBroadcast: null });
        }
      }, 14_000);
    } else {
      set({ adminBroadcast: null });
    }
  },

  updateSettings: (partial) => {
    const next: AccessibilitySettings = {
      ...get().settings,
      ...partial,
      graphicsPreset: 'HIGH',
      highContrast: true,
    };
    soundEngine.setVolumes(next.masterVolume, next.musicVolume, next.sfxVolume);
    soundEngine.setVoiceMode(next.voiceMode);
    set({ settings: next });
  },
}));
