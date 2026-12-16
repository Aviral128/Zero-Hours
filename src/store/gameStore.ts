import { create } from 'zustand';
import type {
  AccessibilitySettings,
  BatchSnapshot,
  ChallengeOutcome,
  GameMode,
  PublicChallenge,
  StudentProgressSnapshot,
  StudentSessionBootstrap,
} from '../shared/types.ts';
import { soundEngine } from '../audio/soundEngine.ts';
import { reportClientError } from '../lib/errorReporter.ts';
import type { ChamberStoryBeat } from '../shared/storyDirector.ts';
import { getGateMinigameById, type GateMinigameDef } from '../shared/gateMinigames.ts';

export type AppScreen = 'TITLE' | 'LOGIN' | 'WAITING' | 'PLAYING' | 'COMPLETED' | 'EXPIRED';

export interface VfxEvent {
  type: 'CORRECT' | 'INCORRECT' | 'BYPASS' | 'DOOR_UNLOCK';
  challengeId?: string;
  ts: number;
}

export interface WorldAnomalyPulse {
  id: string;
  type: 'ECHO_INTERFERENCE' | 'DOOR_SURGE';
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
  activeMode: GameMode;
  modeLoaded: boolean;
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
  worldAnomalyPulse: WorldAnomalyPulse | null;
  activeStoryBeat: ChamberStoryBeat | null;
  activeGateMinigame: GateMinigameDef | null;
  batteryRechargeNotice: string | null;
  currentStreak: number;
  maxStreak: number;
  overdriveActive: boolean;
  journalOpen: boolean;
  journalTab: 'EVIDENCE' | 'STORY';
  settingsOpen: boolean;
  controlsOpen: boolean;
  rulesOpen: boolean;
  accessibilityOpen: boolean;
  toastBanner: string | null;
  adminBroadcast: AdminBroadcastNotice | null;
  settings: AccessibilitySettings;

  fetchSystemMode: () => Promise<GameMode>;
  setActiveMode: (mode: GameMode, announce?: boolean) => void;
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
  openGateMinigame: (gateId: string) => void;
  closeGateMinigame: () => void;
  completeGateMinigame: (
    gateId: string,
    attempts: number,
    usedOverride: boolean
  ) => Promise<{ bonusPoints: number; batteryBoostPct: number; totalBonusPoints: number } | null>;
  startCutscene: (cutsceneId: string) => Promise<{ startedAt: string; requiredDurationSec: number } | null>;
  completeCutscene: (cutsceneId: string) => Promise<{ ok: boolean; fatal?: boolean; error?: string }>;
  refreshSession: () => Promise<boolean>;
  disconnectSession: (targetScreen: 'LOGIN' | 'EXPIRED') => void;
  logout: () => Promise<void>;
  setJournalOpen: (open: boolean) => void;
  openJournalTab: (tab: 'EVIDENCE' | 'STORY') => void;
  setSettingsOpen: (open: boolean) => void;
  setControlsOpen: (open: boolean) => void;
  setRulesOpen: (open: boolean) => void;
  setAccessibilityOpen: (open: boolean) => void;
  dismissStoryBeat: () => void;
  triggerWorldAnomalyPulse: (type: WorldAnomalyPulse['type'], id?: string) => void;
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

let inFlightSystemModeFetch: Promise<GameMode> | null = null;

export const useGameStore = create<GameStoreState>((set, get) => ({
  activeMode: 'REAL',
  modeLoaded: false,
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
  worldAnomalyPulse: null,
  activeStoryBeat: null,
  activeGateMinigame: null,
  batteryRechargeNotice: null,
  currentStreak: 0,
  maxStreak: 0,
  overdriveActive: false,
  journalOpen: false,
  journalTab: 'EVIDENCE',
  settingsOpen: false,
  controlsOpen: false,
  rulesOpen: false,
  accessibilityOpen: false,
  toastBanner: null,
  adminBroadcast: null,
  settings: DEFAULT_SETTINGS,

  fetchSystemMode: async () => {
    if (inFlightSystemModeFetch) {
      return inFlightSystemModeFetch;
    }

    const runFetch = async (): Promise<GameMode> => {
      const maxAttempts = get().modeLoaded ? 1 : 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const res = await fetch(`/api/system/mode?t=${Date.now()}`, {
            cache: 'no-store',
            credentials: 'include',
            headers: {
              Accept: 'application/json',
              'Cache-Control': 'no-cache',
            },
          });
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          if (res.ok && contentType.includes('application/json')) {
            const data = await res.json().catch(() => null);
            const rawMode = data?.mode;
            if (rawMode === 'MOCK' || rawMode === 'REAL') {
              const nextMode: GameMode = rawMode;
              const prevMode = get().activeMode;
              const wasLoaded = get().modeLoaded;
              if (wasLoaded && prevMode !== nextMode) {
                get().setActiveMode(nextMode, true);
              } else {
                set({ activeMode: nextMode, modeLoaded: true });
              }
              return nextMode;
            }
          }
        } catch {
          // transient error — keep current mode and retry on initial boot
        }
        if (attempt < maxAttempts) {
          await new Promise((resolve) => window.setTimeout(resolve, 750 * attempt));
        }
      }
      return get().activeMode;
    };

    inFlightSystemModeFetch = runFetch().finally(() => {
      inFlightSystemModeFetch = null;
    });
    return inFlightSystemModeFetch;
  },

  setActiveMode: (nextMode, announce = true) => {
    const prevMode = get().activeMode;
    const boot = get().bootstrap;
    const bootMode: GameMode = boot?.mode ?? prevMode;

    // If student was logged into a session of the opposite mode, cleanly exit to Title
    if (boot && bootMode !== nextMode) {
      soundEngine.stopSpeech();
      soundEngine.stopAmbient();
      set({
        activeMode: nextMode,
        modeLoaded: true,
        authToken: null,
        bootstrap: null,
        activeChallenge: null,
        activeChallengeOutcome: null,
        activeChallengeAttempts: 0,
        challengeFeedback: null,
        activeGateMinigame: null,
        batteryRechargeNotice: null,
        currentStreak: 0,
        maxStreak: 0,
        overdriveActive: false,
        journalOpen: false,
        screen: 'TITLE',
      });
      if (announce) {
        get().showToast(
          nextMode === 'MOCK'
            ? 'Admin switched the arena to Mock Practice Mode (20 Questions).'
            : 'Admin switched the arena to Official Competition Mode (100 Questions).'
        );
      }
      return;
    }

    set({ activeMode: nextMode, modeLoaded: true });
    if (announce && prevMode !== nextMode) {
      get().showToast(
        nextMode === 'MOCK'
          ? 'Mock Practice Edition (20 Questions) is now active.'
          : 'Official Competition Edition (100 Questions) is now active.'
      );
    }
  },

  setScreen: (screen) => set({ screen }),

  setAuthSession: (token, bootstrap) => {
    const serverNow = Date.parse(bootstrap.batch.serverNow);
    const offset = Number.isFinite(serverNow) ? serverNow - Date.now() : 0;
    const resolvedMode: GameMode = bootstrap.mode === 'MOCK' ? 'MOCK' : 'REAL';
    set({
      activeMode: resolvedMode,
      modeLoaded: true,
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
    const apiBase = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK' ? '/api/mock' : '/api/student';
    set({ loadingChallenge: true, challengeFeedback: null });
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${apiBase}/challenges/${encodeURIComponent(challengeId)}`, {
        headers,
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 && data?.modeMismatch && (data.activeMode === 'MOCK' || data.activeMode === 'REAL')) {
          set({ loadingChallenge: false });
          get().setActiveMode(data.activeMode, true);
          return;
        }
        if (res.status >= 500) {
          reportClientError('API_ERROR', `Station ${challengeId} load failed (${res.status}): ${data.error || 'Server error'}`, 'openChallenge');
        }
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
      reportClientError('NETWORK', `Network interruption while opening station ${challengeId}`, 'openChallenge');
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
    const apiBase = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK' ? '/api/mock' : '/api/student';
    set({ challengeFeedback: null });
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${apiBase}/challenges/${encodeURIComponent(challengeId)}/submit`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 && data?.modeMismatch && (data.activeMode === 'MOCK' || data.activeMode === 'REAL')) {
          get().setActiveMode(data.activeMode, true);
          return false;
        }
        soundEngine.playReject();
        set((s) => ({
          activeChallengeAttempts: Math.max(s.activeChallengeAttempts + 1, Number(data.attemptsOnChallenge ?? 0)),
          currentStreak: 0,
          overdriveActive: false,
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
        if (data.lockedIncorrect) {
          if (data.obstacleCleared) {
            soundEngine.playDoorSlide();
          }
          if (data.progress) {
            get().updateProgress(data.progress);
          }

          const clearedObstacleNumber = data.obstacleCleared
            ? (get().activeChallenge?.obstacleNumber ?? null)
            : null;
          const isMockMode = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK';

          const lockMsg = data.chapterCleared
            ? 'Incorrect choice — single-attempt station locked. Breach the Exit Elevator gate to advance.'
            : data.obstacleCleared && isMockMode && clearedObstacleNumber !== null && clearedObstacleNumber <= 3
              ? 'Incorrect choice — single-attempt station locked. Gate-Breaker minigame unlocked at the bulkhead!'
              : data.obstacleCleared
                ? 'Incorrect choice — single-attempt station locked. Sealed bulkhead has opened.'
                : data.message || 'Incorrect choice — single-attempt station locked as Incorrect.';

          set((s) => ({
            activeChallengeAttempts: Math.max(s.activeChallengeAttempts + 1, Number(data.attemptsOnChallenge ?? 1)),
            activeChallengeAlreadySolved: true,
            activeChallengeOutcome: 'INCORRECT',
            currentStreak: 0,
            overdriveActive: false,
            lastVfxEvent: {
              type: data.obstacleCleared ? 'DOOR_UNLOCK' : 'INCORRECT',
              challengeId,
              ts: Date.now(),
            },
            challengeFeedback: {
              type: 'NEUTRAL_REJECT',
              message: lockMsg,
            },
            ...(data.obstacleCleared
              ? {
                  worldAnomalyPulse: {
                    id: `door_surge_${clearedObstacleNumber ?? Date.now()}`,
                    type: 'DOOR_SURGE' as const,
                    ts: Date.now(),
                  },
                }
              : {}),
          }));
          get().showToast(lockMsg);

          setTimeout(() => {
            if (get().activeChallenge?.id === challengeId) {
              set({
                activeChallenge: null,
                challengeFeedback: null,
              });
            }
          }, 1350);

          return false;
        }

        set((s) => ({
          activeChallengeAttempts: Math.max(s.activeChallengeAttempts + 1, Number(data.attemptsOnChallenge ?? 0)),
          currentStreak: 0,
          overdriveActive: false,
          lastVfxEvent: { type: 'INCORRECT', challengeId, ts: Date.now() },
          challengeFeedback: {
            type: 'NEUTRAL_REJECT',
            message: data.message || 'Verification rejected. Submitted sequence was not accepted.',
          },
        }));
        return false;
      }

      const nextStreak = get().currentStreak + 1;
      const nextMaxStreak = Math.max(get().maxStreak, nextStreak);
      const nextOverdrive = nextStreak >= 3;

      soundEngine.playSuccess();
      if (nextStreak === 3) {
        soundEngine.playOverdriveIgnite();
      } else if (nextStreak >= 2) {
        soundEngine.playComboHit(nextStreak);
      }
      if (data.obstacleCleared) {
        soundEngine.playDoorSlide();
      }
      if (data.progress) {
        get().updateProgress(data.progress);
      }

      const clearedObstacleNumber = data.obstacleCleared
        ? (get().activeChallenge?.obstacleNumber ?? null)
        : null;
      const isMockMode = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK';

      const bannerMsg = data.chapterCleared
        ? 'Sector systems restored — breach the Exit Elevator gate to advance.'
        : data.obstacleCleared && isMockMode && clearedObstacleNumber !== null && clearedObstacleNumber <= 3
          ? 'Chamber cleared — Gate-Breaker minigame unlocked at the bulkhead!'
          : data.obstacleCleared
            ? 'Obstacle cleared — sealed bulkhead has opened.'
            : 'Station verified and restored (Correct).';

      set({
        challengeFeedback: { type: 'SUCCESS', message: bannerMsg },
        activeChallengeAlreadySolved: true,
        activeChallengeOutcome: 'CORRECT',
        currentStreak: nextStreak,
        maxStreak: nextMaxStreak,
        overdriveActive: nextOverdrive,
        lastVfxEvent: {
          type: data.obstacleCleared ? 'DOOR_UNLOCK' : 'CORRECT',
          challengeId,
          ts: Date.now(),
        },
        ...(data.obstacleCleared
          ? {
              worldAnomalyPulse: {
                id: `door_surge_${clearedObstacleNumber ?? Date.now()}`,
                type: 'DOOR_SURGE' as const,
                ts: Date.now(),
              },
            }
          : {}),
      });
      get().showToast(bannerMsg);

      setTimeout(() => {
        if (get().activeChallenge?.id === challengeId) {
          set({
            activeChallenge: null,
            challengeFeedback: null,
          });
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
    const apiBase = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK' ? '/api/mock' : '/api/student';
    set({ challengeFeedback: null });
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${apiBase}/challenges/${encodeURIComponent(challengeId)}/bypass`, {
        method: 'POST',
        headers,
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 && data?.modeMismatch && (data.activeMode === 'MOCK' || data.activeMode === 'REAL')) {
          get().setActiveMode(data.activeMode, true);
          return false;
        }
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

      const clearedObstacleNumber = data.obstacleCleared
        ? (get().activeChallenge?.obstacleNumber ?? null)
        : null;
      const isMockMode = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK';

      const bannerMsg = data.chapterCleared
        ? 'Station logged as Incorrect — breach the Exit Elevator gate to advance.'
        : data.obstacleCleared && isMockMode && clearedObstacleNumber !== null && clearedObstacleNumber <= 3
          ? 'Chamber cleared — Gate-Breaker minigame unlocked at the bulkhead!'
          : data.obstacleCleared
            ? 'Station logged as Incorrect — sealed bulkhead opened.'
            : 'Station logged as Incorrect. You may proceed to the next console.';

      set({
        challengeFeedback: { type: 'BYPASSED', message: bannerMsg },
        activeChallengeAlreadySolved: true,
        activeChallengeOutcome: 'INCORRECT',
        currentStreak: 0,
        overdriveActive: false,
        lastVfxEvent: {
          type: data.obstacleCleared ? 'DOOR_UNLOCK' : 'BYPASS',
          challengeId,
          ts: Date.now(),
        },
        ...(data.obstacleCleared
          ? {
              worldAnomalyPulse: {
                id: `door_surge_${clearedObstacleNumber ?? Date.now()}`,
                type: 'DOOR_SURGE' as const,
                ts: Date.now(),
              },
            }
          : {}),
      });
      get().showToast(bannerMsg);

      setTimeout(() => {
        if (get().activeChallenge?.id === challengeId) {
          set({
            activeChallenge: null,
            challengeFeedback: null,
          });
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
    const apiBase = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK' ? '/api/mock' : '/api/student';
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${apiBase}/checkpoint`, {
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
        if (data?.requiresGateMinigame) {
          get().openGateMinigame(String(data.requiresGateMinigame));
          return;
        }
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

  openGateMinigame: (gateId) => {
    const def = getGateMinigameById(gateId);
    if (!def) return;
    soundEngine.stopSpeech();
    soundEngine.playInteract();
    set({ activeGateMinigame: def });
  },

  closeGateMinigame: () => set({ activeGateMinigame: null }),

  completeGateMinigame: async (gateId, attempts, usedOverride) => {
    const token = get().authToken;
    const apiBase = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK' ? '/api/mock' : '/api/student';
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${apiBase}/gate-minigame/complete`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ gateId, attempts, usedOverride }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status >= 500 || (res.status !== 403 && res.status !== 423)) {
          reportClientError(
            'MINIGAME',
            `Gate ${gateId} completion failed (${res.status}): ${data.error || 'Verification rejected'}`,
            'completeGateMinigame',
          );
        }
        get().showToast(data.error || 'Could not verify gate breach.');
        return null;
      }

      const bonusPoints = Number(data.reward?.bonusPoints ?? data.bonusPoints ?? 0);
      const batteryBoostPct = Number(data.reward?.batteryBoostPct ?? data.batteryBoostPct ?? 0);
      const totalBonusPoints = Number(
        data.reward?.totalBonusPoints ?? data.totalBonusPoints ?? bonusPoints
      );

      if (data.progress) {
        get().updateProgress(data.progress);
      }

      soundEngine.playOverdriveIgnite();
      soundEngine.playDoorSlide();

      const notice = batteryBoostPct > 0 ? `+${batteryBoostPct}% CHARGE` : null;
      set({
        lastVfxEvent: { type: 'DOOR_UNLOCK', ts: Date.now() },
        worldAnomalyPulse: { id: `gate_${gateId}_${Date.now()}`, type: 'DOOR_SURGE', ts: Date.now() },
        batteryRechargeNotice: notice,
      });

      if (notice) {
        window.setTimeout(() => {
          if (get().batteryRechargeNotice === notice) {
            set({ batteryRechargeNotice: null });
          }
        }, 4800);
      }

      get().showToast(
        bonusPoints > 0
          ? `Gate breached! +${bonusPoints} Bonus Pts · +${batteryBoostPct}% Battery recharged.`
          : `Gate unlocked! +${batteryBoostPct}% Battery recharged.`
      );

      return { bonusPoints, batteryBoostPct, totalBonusPoints };
    } catch {
      reportClientError('MINIGAME', `Network failure syncing gate ${gateId} breach`, 'completeGateMinigame');
      set({ connectionState: 'RECONNECTING' });
      return null;
    }
  },

  startCutscene: async (cutsceneId) => {
    const token = get().authToken;
    const apiBase = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK' ? '/api/mock' : '/api/student';
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${apiBase}/cutscene/start`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ cutsceneId }),
      });
      if (res.status === 401) {
        const data = await res.json().catch(() => ({}));
        const msg = String(data.error || '').toLowerCase();
        get().disconnectSession(msg.includes('expired') ? 'EXPIRED' : 'LOGIN');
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
    const apiBase = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK' ? '/api/mock' : '/api/student';
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${apiBase}/cutscene/complete`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ cutsceneId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        const msg = String(data.error || '').toLowerCase();
        get().disconnectSession(msg.includes('expired') ? 'EXPIRED' : 'LOGIN');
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
    const mode = get().bootstrap?.mode ?? get().activeMode;
    const apiBase = mode === 'MOCK' ? '/api/mock' : '/api/student';
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${apiBase}/session?t=${Date.now()}`, {
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.status === 401) {
        const currentScreen = get().screen;
        if (currentScreen === 'PLAYING' || currentScreen === 'WAITING') {
          const data = await res.json().catch(() => ({}));
          const msg = String(data.error || '').toLowerCase();
          get().disconnectSession(msg.includes('expired') ? 'EXPIRED' : 'LOGIN');
        }
        return false;
      }
      if (res.status >= 500) {
        set({ connectionState: 'RECONNECTING' });
        return false;
      }
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !contentType.includes('application/json')) {
        return false;
      }
      const data = (await res.json()) as StudentSessionBootstrap & {
        authenticated?: boolean;
        expired?: boolean;
        modeMismatch?: boolean;
        activeMode?: GameMode;
      };
      if (data.modeMismatch && (data.activeMode === 'MOCK' || data.activeMode === 'REAL')) {
        get().setActiveMode(data.activeMode, true);
        return false;
      }
      if (data.authenticated === false) {
        const currentScreen = get().screen;
        if (currentScreen === 'PLAYING' || currentScreen === 'WAITING') {
          get().disconnectSession(data.expired ? 'EXPIRED' : 'LOGIN');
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

  disconnectSession: (targetScreen) => {
    soundEngine.stopSpeech();
    soundEngine.stopAmbient();
    if (targetScreen === 'EXPIRED') {
      set({
        activeChallenge: null,
        activeChallengeOutcome: null,
        activeChallengeAttempts: 0,
        activeStoryBeat: null,
        activeGateMinigame: null,
        journalOpen: false,
        settingsOpen: false,
        controlsOpen: false,
        rulesOpen: false,
        accessibilityOpen: false,
        screen: 'EXPIRED',
      });
      return;
    }
    set({
      authToken: null,
      bootstrap: null,
      activeChallenge: null,
      activeChallengeOutcome: null,
      activeChallengeAttempts: 0,
      currentStreak: 0,
      maxStreak: 0,
      overdriveActive: false,
      activeStoryBeat: null,
      activeGateMinigame: null,
      batteryRechargeNotice: null,
      worldAnomalyPulse: null,
      journalOpen: false,
      settingsOpen: false,
      controlsOpen: false,
      rulesOpen: false,
      accessibilityOpen: false,
      screen: 'LOGIN',
    });
  },

  logout: async () => {
    const token = get().authToken;
    const apiBase = (get().bootstrap?.mode ?? get().activeMode) === 'MOCK' ? '/api/mock' : '/api/student';
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      await fetch(`${apiBase}/logout`, { method: 'POST', headers, credentials: 'include' });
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
      currentStreak: 0,
      maxStreak: 0,
      overdriveActive: false,
      settingsOpen: false,
      accessibilityOpen: false,
      controlsOpen: false,
      rulesOpen: false,
      journalOpen: false,
      activeStoryBeat: null,
      activeGateMinigame: null,
      batteryRechargeNotice: null,
      worldAnomalyPulse: null,
      screen: 'TITLE',
    });
  },

  setJournalOpen: (journalOpen) => set({ journalOpen }),
  openJournalTab: (journalTab) => set({ journalOpen: true, journalTab }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setControlsOpen: (controlsOpen) => set({ controlsOpen }),
  setRulesOpen: (rulesOpen) => set({ rulesOpen }),
  setAccessibilityOpen: (accessibilityOpen) => set({ accessibilityOpen }),
  dismissStoryBeat: () => set({ activeStoryBeat: null }),
  triggerWorldAnomalyPulse: (type, id) =>
    set({
      worldAnomalyPulse: {
        id: id ?? `${type}_${Date.now()}`,
        type,
        ts: Date.now(),
      },
    }),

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
    };
    soundEngine.setVolumes(next.masterVolume, next.musicVolume, next.sfxVolume);
    soundEngine.setVoiceMode(next.voiceMode);
    set({ settings: next });
  },
}));
