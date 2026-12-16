import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Film,
  Flame,
  KeyRound,
  Keyboard,
  Lock,
  LogOut,
  Map as MapIcon,
  Maximize2,
  MonitorCheck,
  Radio,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Timer,
  Trophy,
  Volume2,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore.ts';
import { SECTOR_BY_CHAPTER, WORLD_MAPS } from '../../shared/worldMaps.ts';
import { PhaserFacilityView } from '../../game/PhaserFacilityView.tsx';
import { ChallengeModal } from '../puzzles/ChallengeModal.tsx';
import { GateBreakerModal } from '../minigames/GateBreakerModal.tsx';
import { CutscenePlayer } from '../cutscene/CutscenePlayer.tsx';
import { TOTAL_CHALLENGES, type SectorId } from '../../shared/types.ts';
import { getGateForChapterTransition, getMockGateForObstacle } from '../../shared/gateMinigames.ts';
import { TEMI_EXPRESSIONS, type TemiMood } from '../../shared/temiExpressions.ts';
import { IMAGE_ASSETS } from '../../shared/imageAssets.ts';
import { createEchoIntercept, type EchoInterceptMessage } from '../../shared/echoReactions.ts';
import { personalizeDialogue } from '../../shared/cutscenes.ts';
import {
  getRoomInterferenceEvent,
  getStoryShardsArchive,
  type ChamberStoryBeat,
} from '../../shared/storyDirector.ts';
import { EchoLiveAvatar, TemiLiveAvatar } from './TemiLiveAvatar.tsx';
import { formatDurationMs } from './TitleAndAuthScreens.tsx';
import { SystemBatteryIndicator, computePersonalTimerTelemetry, type PersonalTimerTelemetry } from './SystemBatteryIndicator.tsx';
import { KineticVfxOverlay } from './KineticVfxOverlay.tsx';
import { soundEngine } from '../../audio/soundEngine.ts';

const CHAPTER_OBJECTIVES: Record<number, string> = {
  1: 'Restore the Engineering Wing entrance, power station, security corridor, and elevator.',
  2: 'Investigate the Communications Laboratory and trace ECHO’s unauthorized transmission.',
  3: 'Search the Research Archives for Dr. Mira Sen’s records and repair my memory core.',
  4: 'Navigate the Temporal Sector and reconcile the paradox across the chamber records.',
  5: 'Enter the Central Chronosphere Chamber and execute the Final Protocol (Q100).',
};

function chamferPoints(x: number, y: number, w: number, h: number, cut = 34): string {
  return [
    `${x + cut},${y}`,
    `${x + w - cut},${y}`,
    `${x + w},${y + cut}`,
    `${x + w},${y + h - cut}`,
    `${x + w - cut},${y + h}`,
    `${x + cut},${y + h}`,
    `${x},${y + h - cut}`,
    `${x},${y + cut}`,
  ].join(' ');
}

/* ============================================================================
 * PLAYABLE GAME WORKSPACE + STOPWATCH HUD + TEMI EXPRESSIONS + LIVE ECHO + MAP
 * ========================================================================== */
export function GameWorkspace() {
  const bootstrap = useGameStore((s) => s.bootstrap);
  const serverTimeOffsetMs = useGameStore((s) => s.serverTimeOffsetMs);
  const connectionState = useGameStore((s) => s.connectionState);
  const activeChallenge = useGameStore((s) => s.activeChallenge);
  const activeGateMinigame = useGameStore((s) => s.activeGateMinigame);
  const batteryRechargeNotice = useGameStore((s) => s.batteryRechargeNotice);
  const lastVfxEvent = useGameStore((s) => s.lastVfxEvent);
  const worldAnomalyPulse = useGameStore((s) => s.worldAnomalyPulse);
  const activeStoryBeat = useGameStore((s) => s.activeStoryBeat);
  const currentStreak = useGameStore((s) => s.currentStreak);
  const overdriveActive = useGameStore((s) => s.overdriveActive);
  const toastBanner = useGameStore((s) => s.toastBanner);
  const settings = useGameStore((s) => s.settings);

  const openChallenge = useGameStore((s) => s.openChallenge);
  const openGateMinigame = useGameStore((s) => s.openGateMinigame);
  const saveCheckpoint = useGameStore((s) => s.saveCheckpoint);
  const advanceChapter = useGameStore((s) => s.advanceChapter);
  const setJournalOpen = useGameStore((s) => s.setJournalOpen);
  const openJournalTab = useGameStore((s) => s.openJournalTab);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const dismissStoryBeat = useGameStore((s) => s.dismissStoryBeat);
  const triggerWorldAnomalyPulse = useGameStore((s) => s.triggerWorldAnomalyPulse);

  const [nearbyPrompt, setNearbyPrompt] = useState<string | null>(null);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [temiCompact, setTemiCompact] = useState(false);
  const [visorPulse, setVisorPulse] = useState<'ECHO' | 'TEMI' | null>(null);
  const [livePos, setLivePos] = useState<{ x: number; y: number; roomId: string }>({
    x: bootstrap?.progress.posX ?? 170,
    y: bootstrap?.progress.posY ?? 310,
    roomId: 'engineering_entrance',
  });
  const [timerTelemetry, setTimerTelemetry] = useState<PersonalTimerTelemetry>(() =>
    computePersonalTimerTelemetry(bootstrap, serverTimeOffsetMs)
  );
  const [temiReaction, setTemiReaction] = useState<{ mood: TemiMood; message: string; expiresAt: number } | null>(null);
  const [echoIntercept, setEchoIntercept] = useState<(EchoInterceptMessage & { expiresAt: number }) | null>(null);
  const lowBatteryWarnedRef = useRef<'NONE' | 'LOW' | 'CRITICAL'>('NONE');

  const prevSectorRef = useRef<string | null>(null);
  const prevRoomRef = useRef<string | null>(null);
  const seenInterferenceRoomsRef = useRef<Set<string>>(new Set());
  const interferenceTimersRef = useRef<number[]>([]);

  const progress = bootstrap?.progress;
  const activeSectorId: SectorId = progress?.currentSector || 'SECTOR_1_ENGINEERING';
  const sectorMap = WORLD_MAPS[activeSectorId];
  const activeCutsceneId = progress?.activeCutsceneId || null;

  const studentFullName = bootstrap?.student.fullName;

  const triggerEchoMessage = useCallback(
    (kind: Parameters<typeof createEchoIntercept>[0], chapterNum?: number) => {
      const msg = createEchoIntercept(kind, chapterNum, studentFullName);
      setEchoIntercept({ ...msg, expiresAt: Date.now() + 5600 });
      soundEngine.playEchoCue();
      soundEngine.speakDialogue(msg.line, 'ECHO');
    },
    [studentFullName]
  );

  // Chapter-adaptive ambient electronic BGM
  useEffect(() => {
    if (!activeCutsceneId) {
      soundEngine.setChapterMood(sectorMap.chapterNumber);
    }
  }, [activeCutsceneId, sectorMap.chapterNumber]);

  // Trigger ECHO surveillance intercept when entering a new sector (after cutscene finishes)
  useEffect(() => {
    if (activeCutsceneId) return;
    if (prevSectorRef.current !== activeSectorId) {
      prevSectorRef.current = activeSectorId;
      seenInterferenceRoomsRef.current.clear();
      const t = window.setTimeout(() => {
        triggerEchoMessage('SECTOR_ENTER', sectorMap.chapterNumber);
      }, 1100);
      return () => clearTimeout(t);
    }
  }, [activeCutsceneId, activeSectorId, sectorMap.chapterNumber, triggerEchoMessage]);

  // Clear pending ECHO interference timers on unmount
  useEffect(() => {
    return () => {
      for (const id of interferenceTimersRef.current) {
        window.clearTimeout(id);
      }
      interferenceTimersRef.current = [];
    };
  }, []);

  // Trigger live in-world ECHO interference events & TEMI counter-shields when entering a new chamber
  useEffect(() => {
    if (activeCutsceneId || !livePos.roomId) return;
    if (prevRoomRef.current && prevRoomRef.current !== livePos.roomId) {
      const isMock = bootstrap?.mode === 'MOCK' || activeSectorId === 'MOCK_TRAINING_SECTOR';
      const roomEv = getRoomInterferenceEvent(livePos.roomId, sectorMap.chapterNumber, isMock);

      if (roomEv && !seenInterferenceRoomsRef.current.has(livePos.roomId)) {
        seenInterferenceRoomsRef.current.add(livePos.roomId);
        for (const id of interferenceTimersRef.current) {
          window.clearTimeout(id);
        }
        interferenceTimersRef.current = [];

        const echoLine = personalizeDialogue(roomEv.echoTaunt, studentFullName);
        const temiLine = personalizeDialogue(roomEv.temiCounter, studentFullName);

        triggerWorldAnomalyPulse('ECHO_INTERFERENCE', roomEv.id);
        setVisorPulse('ECHO');
        setEchoIntercept({
          id: Date.now(),
          tag: roomEv.anomalyTitle.toUpperCase(),
          line: echoLine,
          intensity: 'ALERT',
          expiresAt: Date.now() + 5400,
        });
        soundEngine.playEchoCue();
        soundEngine.speakDialogue(echoLine, 'ECHO');

        const shieldTimer = window.setTimeout(() => {
          setVisorPulse('TEMI');
          setTemiReaction({
            mood: 'HAPPY',
            message: temiLine,
            expiresAt: Date.now() + 6000,
          });
          soundEngine.playUiClick();
          soundEngine.speakDialogue(temiLine, 'TEMI');
        }, 1350);

        const clearTimer = window.setTimeout(() => {
          setVisorPulse(null);
        }, 2300);

        interferenceTimersRef.current.push(shieldTimer, clearTimer);
      } else {
        triggerEchoMessage('ROOM_ENTER');
      }
    }
    prevRoomRef.current = livePos.roomId;
  }, [
    activeCutsceneId,
    activeSectorId,
    bootstrap?.mode,
    livePos.roomId,
    sectorMap.chapterNumber,
    studentFullName,
    triggerEchoMessage,
    triggerWorldAnomalyPulse,
  ]);

  // Keyboard shortcuts: 'M' toggles Full Sector Map, 'J' toggles Evidence Journal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeChallenge || activeGateMinigame || activeCutsceneId || activeStoryBeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        soundEngine.playMapToggle();
        setFullMapOpen((v) => !v);
      } else if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        soundEngine.playUiClick();
        setJournalOpen(!useGameStore.getState().journalOpen);
      } else if (e.key === 'Escape' && fullMapOpen) {
        setFullMapOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeChallenge, activeGateMinigame, activeCutsceneId, activeStoryBeat, fullMapOpen, setJournalOpen]);

  // Trigger live TEMI expression reactions + ECHO active counter-reactions on solve / wrong attempt / door unlock
  useEffect(() => {
    if (!lastVfxEvent) return;
    const now = Date.now();
    if (lastVfxEvent.type === 'DOOR_UNLOCK') {
      setTemiReaction({
        mood: 'HAPPY',
        message: 'Bulkhead opened! Follow the lit walkway to the next chamber.',
        expiresAt: now + 6500,
      });
      triggerEchoMessage('DOOR_UNLOCK');
    } else if (lastVfxEvent.type === 'CORRECT') {
      const msg = 'Awesome job! Station restored and logged as Correct.';
      setTemiReaction({
        mood: 'HAPPY',
        message: msg,
        expiresAt: now + 5500,
      });
      soundEngine.speakDialogue(msg, 'TEMI');
    } else if (lastVfxEvent.type === 'INCORRECT') {
      setTemiReaction({
        mood: 'ALERT',
        message: 'Careful! Check the evidence closely, or mark Incorrect if you want to move on.',
        expiresAt: now + 5500,
      });
      triggerEchoMessage('INCORRECT');
    } else if (lastVfxEvent.type === 'BYPASS') {
      setTemiReaction({
        mood: 'ALERT',
        message: 'Station logged as Incorrect. Follow the glowing path to the next console!',
        expiresAt: now + 5500,
      });
      triggerEchoMessage('BYPASS');
    }
  }, [lastVfxEvent, triggerEchoMessage]);

  // Auto-clear temporary TEMI reaction & ECHO intercept after timeout
  useEffect(() => {
    if (!temiReaction) return;
    const wait = Math.max(200, temiReaction.expiresAt - Date.now());
    const t = window.setTimeout(() => setTemiReaction(null), wait);
    return () => clearTimeout(t);
  }, [temiReaction]);

  useEffect(() => {
    if (!echoIntercept) return;
    const wait = Math.max(200, echoIntercept.expiresAt - Date.now());
    const t = window.setTimeout(() => setEchoIntercept(null), wait);
    return () => clearTimeout(t);
  }, [echoIntercept]);

  // Server-authoritative per-user personal STOPWATCH + System Battery reserve monitor
  useEffect(() => {
    if (!bootstrap) return;
    const tick = () => {
      const next = computePersonalTimerTelemetry(bootstrap, serverTimeOffsetMs);
      setTimerTelemetry(next);
      if (next.level === 'CRITICAL' && lowBatteryWarnedRef.current !== 'CRITICAL') {
        lowBatteryWarnedRef.current = 'CRITICAL';
        soundEngine.playReject();
      } else if (next.level === 'LOW' && lowBatteryWarnedRef.current === 'NONE') {
        lowBatteryWarnedRef.current = 'LOW';
        soundEngine.playEchoCue();
      } else if (!next.isLowWarning) {
        lowBatteryWarnedRef.current = 'NONE';
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => clearInterval(id);
  }, [
    bootstrap,
    bootstrap?.progress.startedPlayingAt,
    bootstrap?.progress.accumulatedElapsedMs,
    bootstrap?.progress.activeTimerStartedAt,
    bootstrap?.progress.completedGameAt,
    bootstrap?.progress.batteryBonusMs,
    bootstrap?.batch.startedAt,
    bootstrap?.batch.deadlineAt,
    bootstrap?.batch.durationMinutes,
    bootstrap?.sessionExpiresAt,
    serverTimeOffsetMs,
  ]);

  const sectorSolvedCount = sectorMap.interactables.filter((n) =>
    progress?.completedChallenges.includes(n.challengeId)
  ).length;
  const sectorComplete = sectorSolvedCount >= sectorMap.interactables.length;

  // Resolve current live TEMI mood & dialogue line (shared with both HUD and in-world Phaser model!)
  const isMockMode = bootstrap?.mode === 'MOCK' || activeSectorId === 'MOCK_TRAINING_SECTOR';
  let activeTemiMood: TemiMood = 'CALM';
  let activeTemiLine = isMockMode
    ? 'Complete all 20 Mock Arena practice stations across Orientation Bay, Diagnostics Wing, Quantum Relay Vault, and Simulation Core (M20).'
    : CHAPTER_OBJECTIVES[sectorMap.chapterNumber];

  if (temiReaction) {
    activeTemiMood = temiReaction.mood;
    activeTemiLine = temiReaction.message;
  } else if (activeChallenge) {
    activeTemiMood = 'THINKING';
    activeTemiLine = `Analyzing ${activeChallenge.id}: ${activeChallenge.title}. Read the evidence carefully.`;
  } else if (sectorComplete && sectorMap.exitElevator) {
    activeTemiMood = 'HAPPY';
    activeTemiLine = `All ${sectorMap.interactables.length} stations complete! Follow the green path to ${sectorMap.exitElevator.label}.`;
  }

  const dynamicState = useMemo(
    () => ({
      map: sectorMap,
      spawnX: progress?.posX ?? sectorMap.spawnX,
      spawnY: progress?.posY ?? sectorMap.spawnY,
      completedChallenges: progress?.completedChallenges ?? [],
      challengeOutcomes: progress?.challengeOutcomes ?? {},
      completedObstacles: progress?.completedObstacles ?? [],
      completedChapters: progress?.completedChapters ?? [],
      completedGateMinigames: (progress?.completedGateMinigames ?? []).map((g) => g.gateId),
      graphicsPreset: settings.graphicsPreset,
      inputLocked: Boolean(activeChallenge || activeGateMinigame || activeCutsceneId || fullMapOpen || activeStoryBeat),
      lastVfxEvent,
      worldAnomalyPulse,
      temiMood: activeTemiMood,
    }),
    [
      activeChallenge,
      activeGateMinigame,
      activeCutsceneId,
      activeStoryBeat,
      activeTemiMood,
      fullMapOpen,
      lastVfxEvent,
      progress?.challengeOutcomes,
      progress?.completedChallenges,
      progress?.completedChapters,
      progress?.completedGateMinigames,
      progress?.completedObstacles,
      progress?.posX,
      progress?.posY,
      sectorMap,
      settings.graphicsPreset,
      worldAnomalyPulse,
    ]
  );

  const handleInteractChallenge = useCallback((cid: string) => openChallenge(cid), [openChallenge]);
  const handleUseElevator = useCallback((targetChapter: number) => advanceChapter(targetChapter), [advanceChapter]);
  const handleInteractGateMinigame = useCallback((gateId: string) => openGateMinigame(gateId), [openGateMinigame]);
  const handleCheckpoint = useCallback(
    (x: number, y: number, roomId?: string) => saveCheckpoint(x, y, roomId),
    [saveCheckpoint]
  );
  const handleOpenSettings = useCallback(() => setSettingsOpen(true), [setSettingsOpen]);
  const handlePositionChange = useCallback((x: number, y: number, roomId: string) => {
    setLivePos({ x, y, roomId });
  }, []);

  if (!bootstrap || !progress) return null;

  const unlockedChapters = [1];
  if (!isMockMode) {
    for (let ch = 2; ch <= 5; ch++) {
      if (progress.completedChapters.includes(ch - 1)) unlockedChapters.push(ch);
    }
  }

  const totalStations = bootstrap.totalChallenges ?? TOTAL_CHALLENGES;
  const sectorProgressPct = Math.round((sectorSolvedCount / Math.max(1, sectorMap.interactables.length)) * 100);
  const completedCount = progress.completedChallenges.length;
  const correctCount = progress.correctChallenges.length;
  const incorrectCount = progress.incorrectChallenges.length;
  const bonusPoints = progress.minigameBonusPoints ?? 0;
  const completedGateIds = (progress.completedGateMinigames ?? []).map((g) => g.gateId);
  const remainingCount = Math.max(0, totalStations - completedCount);
  const overallProgressPct = Math.round((completedCount / Math.max(1, totalStations)) * 100);
  const temiVisual = TEMI_EXPRESSIONS[activeTemiMood];
  const nextOpenStation = sectorMap.interactables.find((n) => !progress.completedChallenges.includes(n.challengeId));
  const activeRoom = sectorMap.rooms.find((r) => r.id === livePos.roomId);

  // Detect any unlocked Gate-Breaker minigame waiting for breach
  const readyGateMinigame = (() => {
    if (isMockMode) {
      for (const obs of [1, 2, 3]) {
        if (progress.completedObstacles.includes(obs)) {
          const g = getMockGateForObstacle(obs);
          if (g && !completedGateIds.includes(g.id)) return g;
        }
      }
      return null;
    }
    if (sectorMap.exitElevator && progress.completedObstacles.includes(sectorMap.exitElevator.unlockAfterObstacle)) {
      const g = getGateForChapterTransition(sectorMap.chapterNumber, sectorMap.exitElevator.targetChapter);
      if (g && !completedGateIds.includes(g.id)) return g;
    }
    return null;
  })();

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#020408] select-none">
      {/* Phaser 3 2.5D Sculpted Non-Cube Facility World */}
      <PhaserFacilityView
        dynamicState={dynamicState}
        callbacks={{
          onInteractChallenge: handleInteractChallenge,
          onUseElevator: handleUseElevator,
          onInteractGateMinigame: handleInteractGateMinigame,
          onCheckpoint: handleCheckpoint,
          onOpenSettings: handleOpenSettings,
          onNearbyPromptChange: setNearbyPrompt,
          onPlayerPositionChange: handlePositionChange,
        }}
      />

      {/* Slim Floating Tactical Visor Top Command Bar */}
      <header className="absolute top-0 inset-x-0 z-20 px-4 xl:px-5 pt-2.5 pb-2 flex items-center justify-between gap-2 xl:gap-3 bg-gradient-to-b from-[#020408]/80 via-[#020408]/30 to-transparent pointer-events-none">
        {/* Sector & Operator Identity Pod */}
        <div className={`pointer-events-auto relative min-w-0 max-w-[235px] xl:max-w-[360px] flex items-center gap-2.5 visor-hud-pod rounded-xl px-3 py-1.5 overflow-hidden ${isMockMode ? '!border-[#FFB800]/45' : ''}`}>
          <div className={`pointer-events-none absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r ${isMockMode ? 'from-[#FFB800]/90 via-[#FFB800]/35 to-transparent' : 'from-[#00F0FF]/85 via-[#00F0FF]/25 to-transparent'}`} />
          <div className="min-w-0">
            <div className={`font-mono text-[11px] font-bold tracking-wide flex items-center gap-1.5 truncate ${isMockMode ? 'text-[#FFB800]' : 'text-[#35D9FF]'}`}>
              <span className="shrink-0">{isMockMode ? `MOCK · ${totalStations}Q` : `CH 0${sectorMap.chapterNumber}`}</span>
              <span className="text-[#B8C4D4] shrink-0">·</span>
              <span className="truncate">{sectorMap.title}</span>
              {activeRoom && (
                <>
                  <span className="text-[#B8C4D4] hidden xl:inline shrink-0">·</span>
                  <span className="text-[#35D9FF] font-medium hidden xl:inline truncate">{activeRoom.name}</span>
                </>
              )}
            </div>
            <div className="text-[13px] font-semibold text-[#F5F8FC] mt-0.5 flex items-center gap-2 truncate">
              <span className="truncate whitespace-nowrap">
                {bootstrap.student.fullName}
                <span className="text-[#B8C4D4] mx-1.5">·</span>
                <span className="font-mono text-[11px] text-[#B8C4D4]">{bootstrap.student.competitionId}</span>
              </span>
              <span className={`lg:hidden font-mono text-[11px] font-bold tabular-nums shrink-0 ${isMockMode ? 'text-[#FFB800]' : 'text-[#35D9FF]'}`}>
                · {completedCount}/{totalStations}
              </span>
            </div>
          </div>

          {!isMockMode && unlockedChapters.length > 1 && (
            <div className="hidden 2xl:flex items-center gap-1 pl-2.5 border-l border-white/[0.09] shrink-0">
              {unlockedChapters.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => advanceChapter(ch)}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold transition-all whitespace-nowrap shrink-0 ${
                    SECTOR_BY_CHAPTER[ch] === activeSectorId
                      ? 'bg-[#00F0FF] text-[#020408] shadow-[0_0_22px_rgba(0,240,255,0.22)]'
                      : 'bg-white/[0.04] border border-white/[0.1] text-[#B8C4D4] hover:text-[#F5F8FC] hover:border-[#00F0FF]'
                  }`}
                >
                  S0{ch}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Center Floating Visor Telemetry Pod (Stopwatch · Score · Overdrive · Battery) */}
        <div
          className={`relative pointer-events-auto shrink-0 px-3.5 xl:px-4 py-1.5 rounded-xl visor-hud-pod text-[#F5F8FC] flex items-center gap-3 xl:gap-4 transition-colors overflow-hidden ${
            timerTelemetry.isLowWarning
              ? '!border-[#FF2A5F]/80 shadow-[0_0_24px_rgba(255,42,95,0.3)]'
              : overdriveActive
                ? '!border-[#FFB800]/70 shadow-[0_0_24px_rgba(255,184,0,0.28)]'
                : timerTelemetry.level === 'CAUTION'
                  ? '!border-[#FFB800]/55'
                  : ''
          }`}
        >
          <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 w-2 h-2 border-t border-l border-[#00F0FF]/65" />
          <span aria-hidden="true" className="pointer-events-none absolute top-1 right-1 w-2 h-2 border-t border-r border-[#00F0FF]/65" />
          <div
            className={`pointer-events-none absolute top-0 inset-x-0 h-[1.5px] ${
              timerTelemetry.isLowWarning
                ? 'bg-gradient-to-r from-transparent via-[#FF2A5F] to-transparent'
                : overdriveActive
                  ? 'bg-gradient-to-r from-transparent via-[#FFB800] to-transparent'
                  : timerTelemetry.level === 'CAUTION'
                    ? 'bg-gradient-to-r from-transparent via-[#FFB800]/80 to-transparent'
                    : 'bg-gradient-to-r from-transparent via-[#00F0FF]/85 to-transparent'
            }`}
          />
          <div className="text-center" title="Your personal mission stopwatch (tracked separately for each operator)">
            <div className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#35D9FF] flex items-center justify-center gap-1 whitespace-nowrap">
              <Timer className="w-3 h-3" /> MY STOPWATCH
            </div>
            <div className="font-mono text-xl xl:text-2xl font-extrabold tabular-nums leading-tight tracking-tight text-[#F5F8FC]">
              {formatDurationMs(timerTelemetry.elapsedMs)}
            </div>
          </div>

          <div className="h-8 w-px bg-white/[0.09]" />

          <div className="flex items-center gap-3.5 xl:gap-4">
            <div className="text-center">
              <div className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#00FF9D] flex items-center justify-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> CORRECT
              </div>
              <div className="font-mono text-base font-extrabold text-[#00FF9D] tabular-nums leading-tight">
                {correctCount}
              </div>
            </div>

            <div className="text-center">
              <div className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#FFB800] flex items-center justify-center gap-1">
                <XCircle className="w-3 h-3" /> INCORRECT
              </div>
              <div className="font-mono text-base font-extrabold text-[#FFB800] tabular-nums leading-tight">
                {incorrectCount}
              </div>
            </div>

            {bonusPoints > 0 && (
              <div className="text-center" title="Bonus points earned from Gate-Breaker minigames">
                <div className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#35D9FF] flex items-center justify-center gap-1 whitespace-nowrap">
                  <Sparkles className="w-3 h-3" /> BONUS
                </div>
                <div className="font-mono text-base font-extrabold text-[#35D9FF] tabular-nums leading-tight">
                  +{bonusPoints}
                </div>
              </div>
            )}

            {currentStreak >= 2 && (
              <div
                className={`text-center px-2.5 py-0.5 rounded-lg border transition-all ${
                  overdriveActive
                    ? 'bg-[#FFB800]/16 border-[#FFB800]/75 text-[#FFB800] shadow-[0_0_24px_rgba(255,184,0,0.28)]'
                    : 'bg-[#00FF9D]/12 border-[#00FF9D]/60 text-[#00FF9D]'
                }`}
              >
                <div className="font-mono text-[10px] font-bold tracking-[0.14em] flex items-center justify-center gap-1 whitespace-nowrap">
                  <Flame className="w-3 h-3" /> {overdriveActive ? 'OVERDRIVE' : 'STREAK'}
                </div>
                <div className="font-mono text-base font-extrabold tabular-nums leading-tight">
                  ×{currentStreak}
                </div>
              </div>
            )}
          </div>

          <div className="h-8 w-px bg-white/[0.09]" />

          <SystemBatteryIndicator telemetry={timerTelemetry} rechargeNotice={batteryRechargeNotice} />
        </div>

        {/* Right Slim Command Actions */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {connectionState !== 'CONNECTED' && (
            <div className="px-2.5 py-2 rounded-xl bg-[#FF2A5F]/20 border border-[#FF2A5F] text-xs font-bold text-[#F5F8FC] flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Syncing</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playMapToggle();
              setFullMapOpen(true);
            }}
            className="px-3 py-2 rounded-xl visor-hud-pod hover:border-[#00F0FF]/70 text-[13px] font-semibold text-[#F5F8FC] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <MapIcon className="w-4 h-4 text-[#35D9FF]" />
            <span className="hidden md:inline">Map</span>
            <span className="hidden xl:inline font-mono text-[10px] text-[#B8C4D4]">M</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setJournalOpen(true);
            }}
            className="px-3 py-2 rounded-xl visor-hud-pod hover:border-[#00F0FF]/70 text-[13px] font-semibold text-[#F5F8FC] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <BookOpen className="w-4 h-4 text-[#35D9FF]" />
            <span>Journal ({progress.evidenceInventory.length})</span>
            <span className="hidden xl:inline font-mono text-[10px] text-[#B8C4D4]">J</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setSettingsOpen(true);
            }}
            className="px-3 py-2 rounded-xl visor-hud-pod hover:border-[#00F0FF]/70 text-[13px] font-semibold text-[#F5F8FC] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            aria-label="Open Settings"
          >
            <Settings className="w-4 h-4 text-[#35D9FF]" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* Live Non-Blocking ECHO Intercept Transmission with Realistic Portrait (Top-Right under Header) */}
      {echoIntercept && !activeCutsceneId && !fullMapOpen && (
        <div
          key={echoIntercept.id}
          className="absolute top-[74px] right-4 z-30 w-80 sm:w-96 chrono-glass !border-[#FF2A5F]/75 rounded-xl p-3.5 flex items-center gap-3.5 shadow-[0_0_24px_rgba(255,42,95,0.3)] hud-slide-in pointer-events-none overflow-hidden"
          role="status"
          aria-live="polite"
        >
          <div className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-[#FF2A5F] via-[#FF2A5F]/60 to-transparent" />
          <EchoLiveAvatar size="md" speaking glitch />
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[11px] font-bold tracking-[0.16em] text-[#FF2A5F] flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{echoIntercept.tag}</span>
            </div>
            <p className="text-sm text-[#F5F8FC] leading-snug mt-1 font-medium">&ldquo;{echoIntercept.line}&rdquo;</p>
          </div>
        </div>
      )}

      {/* Environmental Toast Banner */}
      {toastBanner && (
        <div className="absolute top-[76px] left-1/2 -translate-x-1/2 z-30 px-5 py-2.5 rounded-xl chrono-glass !border-[#00F0FF]/75 text-sm font-semibold text-[#F5F8FC] shadow-[0_0_22px_rgba(0,240,255,0.22)] modal-pop-in">
          {toastBanner}
        </div>
      )}

      {/* One-Click Gate-Breaker Launch Bar when a Chapter/Chamber Gate is Unlocked */}
      {readyGateMinigame && !activeGateMinigame && !activeChallenge && !activeCutsceneId && !fullMapOpen && (
        <div className="absolute top-[74px] left-1/2 -translate-x-1/2 z-25 modal-pop-in">
          <button
            type="button"
            onClick={() => openGateMinigame(readyGateMinigame.id)}
            className="px-4 py-2 rounded-xl bg-[#070A11]/95 border border-[#FFB800]/80 hover:border-[#00FF9D] text-xs sm:text-sm font-mono font-bold text-[#F5F8FC] shadow-[0_0_24px_rgba(255,184,0,0.28)] flex items-center gap-2.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4 text-[#FFB800] shrink-0" />
            <span>Gate Ready · {readyGateMinigame.title}</span>
            <span className="text-[#00FF9D]">+150 Bonus · +20% Battery</span>
            <ArrowRight className="w-4 h-4 text-[#35D9FF] shrink-0" />
          </button>
        </div>
      )}

      {/* Chamfered Visor Proximity Lock-On Prompt */}
      {nearbyPrompt && !activeChallenge && !activeGateMinigame && !activeCutsceneId && !fullMapOpen && (
        <div className="absolute bottom-[82px] left-1/2 -translate-x-1/2 z-20 px-4 py-2 pragmata-chamfer-sm visor-hud-pod !border-[#00F0FF]/85 text-xs sm:text-sm font-mono font-bold text-[#F5F8FC] shadow-[0_0_22px_rgba(0,240,255,0.22)] whitespace-nowrap flex items-center gap-2.5 modal-pop-in">
          <kbd className="chrono-kbd !text-[#35D9FF] !border-[#00F0FF]/55">E</kbd>
          <span>{nearbyPrompt.replace(/^\[E\]\s*/i, '')}</span>
        </div>
      )}

      {/* Slim Bottom-Center Mission Progress Ribbon (Maximizes Open 2.5D Floor) */}
      <section
        aria-label="Mission Progress"
        className="hidden lg:block absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(34vw,450px)] pointer-events-auto"
      >
        <div className={`relative visor-hud-pod rounded-xl px-3 py-2 space-y-1.5 overflow-hidden ${isMockMode ? '!border-[#FFB800]/40' : ''}`}>
          <div className={`pointer-events-none absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent ${isMockMode ? 'via-[#FFB800]/75' : 'via-[#00F0FF]/70'} to-transparent`} />
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold tracking-wide text-[#F5F8FC]">
                {isMockMode ? 'Mock Progress' : 'Mission Progress'}
              </span>
              <span className={`font-mono font-bold tabular-nums ${isMockMode ? 'text-[#FFB800]' : 'text-[#35D9FF]'}`}>
                {completedCount}/{totalStations}
              </span>
              <span className="font-mono text-[#B8C4D4] tabular-nums">
                ({overallProgressPct}%)
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-[#B8C4D4]">
              <span className="text-[#00FF9D]">{correctCount} OK</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FFB800]">{incorrectCount} Err</span>
              <span aria-hidden="true">·</span>
              <span>{remainingCount} Left</span>
            </div>
          </div>

          {isMockMode ? (
            /* 4-Chamber × 5-Station Live 20-Cell Mock Matrix */
            <div
              className="grid grid-cols-4 gap-1.5"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={totalStations}
              aria-valuenow={completedCount}
              aria-label={`${completedCount} of ${totalStations} mock questions completed`}
            >
              {[
                { num: 1, label: 'C01', start: 1 },
                { num: 2, label: 'C02', start: 6 },
                { num: 3, label: 'C03', start: 11 },
                { num: 4, label: 'C04', start: 16 },
              ].map((ch) => (
                <div key={ch.num} className="space-y-0.5">
                  <div className="flex items-center gap-[2px] h-2.5 bg-[#020408] p-[1.5px] rounded-sm border border-white/[0.08]">
                    {Array.from({ length: 5 }, (_, offset) => {
                      const mNum = ch.start + offset;
                      const mId = `M${String(mNum).padStart(2, '0')}`;
                      const outcome = progress.challengeOutcomes?.[mId];
                      const done = progress.completedChallenges.includes(mId);
                      const isNext = nextOpenStation?.challengeId === mId;

                      let cellColor = 'bg-[#070A11]';
                      let statusLabel = 'Pending';
                      if (outcome === 'CORRECT' || (done && outcome !== 'INCORRECT')) {
                        cellColor = 'bg-[#00FF9D] shadow-[0_0_22px_rgba(0,240,255,0.22)]';
                        statusLabel = 'Correct';
                      } else if (outcome === 'INCORRECT') {
                        cellColor = 'bg-[#FFB800]';
                        statusLabel = 'Incorrect';
                      } else if (isNext) {
                        cellColor = 'bg-[#FFB800] shadow-[0_0_24px_rgba(255,184,0,0.28)]';
                        statusLabel = 'Next Station';
                      }

                      return (
                        <div
                          key={mId}
                          title={`${mId} · ${statusLabel}`}
                          className={`flex-1 h-full rounded-[1px] transition-colors duration-200 ${cellColor}`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between font-mono text-[9px] tabular-nums px-0.5">
                    <span className="text-[#FFB800] font-bold">{ch.label}</span>
                    <span className="text-[#B8C4D4]">
                      M{String(ch.start).padStart(2, '0')}–M{String(ch.start + 4).padStart(2, '0')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* 5-Sector × 20-Station Live 100-Cell Matrix */
            <div
              className="grid grid-cols-5 gap-1.5"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={totalStations}
              aria-valuenow={completedCount}
              aria-label={`${completedCount} of ${totalStations} questions completed`}
            >
              {[1, 2, 3, 4, 5].map((sectorNum) => {
                const startIdx = (sectorNum - 1) * 20 + 1;
                const isActiveSector = sectorMap.chapterNumber === sectorNum;
                return (
                  <div key={sectorNum} className="space-y-0.5">
                    <div className="flex items-center gap-[1px] h-2 bg-[#020408] p-[1.5px] rounded-sm border border-white/[0.08]">
                      {Array.from({ length: 20 }, (_, offset) => {
                        const qNum = startIdx + offset;
                        const qId = `Q${String(qNum).padStart(2, '0')}`;
                        const outcome = progress.challengeOutcomes?.[qId];
                        const done = progress.completedChallenges.includes(qId);
                        const isNext = nextOpenStation?.challengeId === qId;

                        let cellColor = 'bg-[#070A11]';
                        let statusLabel = 'Pending';
                        if (outcome === 'CORRECT' || (done && outcome !== 'INCORRECT')) {
                          cellColor = 'bg-[#00FF9D] shadow-[0_0_22px_rgba(0,240,255,0.22)]';
                          statusLabel = 'Correct';
                        } else if (outcome === 'INCORRECT') {
                          cellColor = 'bg-[#FFB800]';
                          statusLabel = 'Incorrect';
                        } else if (isNext) {
                          cellColor = 'bg-[#00F0FF] shadow-[0_0_22px_rgba(0,240,255,0.22)]';
                          statusLabel = 'Next Station';
                        }

                        return (
                          <div
                            key={qId}
                            title={`${qId} · ${statusLabel}`}
                            className={`flex-1 h-full rounded-[1px] transition-colors duration-200 ${cellColor}`}
                          />
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between font-mono text-[9px] tabular-nums px-0.5">
                      <span className={isActiveSector ? 'text-[#35D9FF] font-bold' : 'text-[#B8C4D4]'}>
                        S0{sectorNum}
                      </span>
                      <span className="text-[#B8C4D4]">
                        {startIdx}–{startIdx + 19}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Compact Collapsible Bottom-Left TEMI Visor Pod */}
      <div
        className={`absolute bottom-3 left-4 z-20 visor-hud-pod ${temiVisual.borderClass} ${temiVisual.glowShadow} rounded-xl transition-all duration-200 overflow-hidden ${
          temiCompact ? 'p-2 flex items-center gap-2' : 'max-w-[330px] p-2.5 flex items-center gap-3'
        }`}
      >
        <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 w-2 h-2 border-t border-l border-[#00F0FF]/60" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 w-2 h-2 border-b border-r border-[#00F0FF]/45" />
        <div
          className={`pointer-events-none absolute top-0 inset-x-0 h-[1.5px] ${
            activeTemiMood === 'HAPPY'
              ? 'bg-gradient-to-r from-[#00FF9D] via-[#00FF9D]/40 to-transparent'
              : activeTemiMood === 'ALERT'
                ? 'bg-gradient-to-r from-[#FF2A5F] via-[#FF2A5F]/40 to-transparent'
                : activeTemiMood === 'THINKING'
                  ? 'bg-gradient-to-r from-[#00F0FF] via-[#00F0FF]/40 to-transparent'
                  : 'bg-gradient-to-r from-[#00F0FF] via-[#00F0FF]/40 to-transparent'
          }`}
        />
        <TemiLiveAvatar mood={activeTemiMood} size={temiCompact ? 'sm' : 'md'} speaking={Boolean(temiReaction)} />
        {temiCompact ? (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setTemiCompact(false);
            }}
            className="pr-1.5 flex items-center gap-1.5 text-left whitespace-nowrap shrink-0"
            title="Expand TEMI visor"
          >
            <div className="leading-tight">
              <div className={`font-mono text-[10px] font-bold tracking-wider ${temiVisual.accentTextClass}`}>
                TEMI · {sectorSolvedCount}/{sectorMap.interactables.length}
              </div>
              {nextOpenStation && !sectorComplete && (
                <div className="font-mono text-[11px] font-bold text-[#35D9FF]">
                  NEXT {nextOpenStation.challengeId}
                </div>
              )}
            </div>
            <ChevronRight className="w-4 h-4 text-[#B8C4D4]" />
          </button>
        ) : (
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className={`font-mono text-[11px] font-bold tracking-wider ${temiVisual.accentTextClass}`}>
                {temiVisual.label}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] font-bold text-[#F5F8FC] tabular-nums">
                  {sectorSolvedCount}/{sectorMap.interactables.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setTemiCompact(true);
                  }}
                  className="p-0.5 rounded text-[#B8C4D4] hover:text-[#F5F8FC] hover:bg-white/[0.06] transition-colors"
                  aria-label="Minimize TEMI visor"
                  title="Compact TEMI visor"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <p className="text-[13px] text-[#F5F8FC] leading-snug mt-0.5 line-clamp-2">{activeTemiLine}</p>
            <div className="mt-2 flex items-center justify-between gap-2.5">
              <div className="flex-1 h-1.5 bg-[#020408] rounded-full overflow-hidden border border-white/[0.08]">
                <div
                  className={`h-full transition-all duration-300 ${
                    activeTemiMood === 'HAPPY'
                      ? 'bg-[#00FF9D] shadow-[0_0_22px_rgba(0,240,255,0.22)]'
                      : activeTemiMood === 'ALERT'
                        ? 'bg-[#FF2A5F]'
                        : activeTemiMood === 'THINKING'
                          ? 'bg-[#00F0FF]'
                          : 'bg-[#00F0FF] shadow-[0_0_22px_rgba(0,240,255,0.22)]'
                  }`}
                  style={{ width: `${sectorProgressPct}%` }}
                />
              </div>
              {nextOpenStation && !sectorComplete && (
                <span className="font-mono text-[10px] font-bold text-[#35D9FF] whitespace-nowrap">
                  NEXT: {nextOpenStation.challengeId}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Compact Bottom-Right Architectural Chamfered Sector Radar */}
      <div className="absolute bottom-3 right-4 z-20 w-56 visor-hud-pod rounded-xl p-2.5 hidden sm:block overflow-hidden">
        <span aria-hidden="true" className="pointer-events-none absolute top-1 right-1 w-2 h-2 border-t border-r border-[#00F0FF]/65" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 w-2 h-2 border-b border-l border-[#00F0FF]/45" />
        <div className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-l from-[#00F0FF]/80 via-[#00F0FF]/25 to-transparent" />
        <div className="flex items-center justify-between text-[11px] font-mono font-semibold text-[#B8C4D4] mb-1.5">
          <span className="flex items-center gap-1.5 text-[#35D9FF]">
            <Compass className="w-3.5 h-3.5" /> RADAR
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playMapToggle();
              setFullMapOpen(true);
            }}
            className="inline-flex items-center gap-1 text-[11px] text-[#F5F8FC] hover:text-[#35D9FF] transition-colors whitespace-nowrap shrink-0"
            title="Expand full sector map (M)"
          >
            <span>MAP [M]</span>
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playMapToggle();
            setFullMapOpen(true);
          }}
          className="relative block w-full text-left rounded-lg overflow-hidden border border-white/[0.1] hover:border-[#00F0FF] transition-colors"
          aria-label="Open Full Sector Map"
        >
          <svg viewBox={`0 0 ${sectorMap.width} ${sectorMap.height}`} className="w-full h-28 bg-[#020408]">
            {/* Chamfered Octagonal Rooms */}
            {sectorMap.rooms.map((room, idx) => {
              const discovered = progress.discoveredRooms.includes(room.id) || room.id === livePos.roomId;
              const isCurrent = room.id === livePos.roomId;
              return (
                <g key={room.id}>
                  <polygon
                    points={chamferPoints(room.x, room.y, room.width, room.height, 42)}
                    fill={isCurrent ? "#0E131E" : discovered ? "#070A11" : "#070A11"}
                    stroke={isCurrent ? "#00F0FF" : discovered ? "#00F0FF" : "#0E131E"}
                    strokeWidth={isCurrent ? '16' : '10'}
                  />
                  <text
                    x={room.x + 48}
                    y={room.y + 76}
                    fill={discovered ? "#35D9FF" : "#00F0FF"}
                    fontSize="44"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="bold"
                  >
                    C0{idx + 1}
                  </text>
                </g>
              );
            })}

            {/* Connecting Corridor Conduit */}
            <path
              d="M 170 250 L 1190 250 L 1190 710 L 150 710"
              fill="none"
              stroke={"#00F0FF"}
              strokeOpacity="0.34"
              strokeWidth="18"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Bulkhead Doors */}
            {sectorMap.doors.map((door) => {
              const obsDone = progress.completedObstacles.includes(door.unlockAfterObstacle);
              const mockGate = isMockMode ? getMockGateForObstacle(door.unlockAfterObstacle) : undefined;
              const gatePending = Boolean(obsDone && mockGate && !completedGateIds.includes(mockGate.id));
              const open = obsDone && !gatePending;
              return (
                <rect
                  key={door.id}
                  x={door.x}
                  y={door.y}
                  width={door.width}
                  height={door.height}
                  rx="14"
                  fill={open ? "#00FF9D" : gatePending ? "#FFB800" : "#FF2A5F"}
                  opacity={open ? '0.8' : '0.95'}
                />
              );
            })}

            {/* Circular Exit Elevator */}
            {sectorMap.exitElevator && (
              <circle
                cx={sectorMap.exitElevator.x}
                cy={sectorMap.exitElevator.y}
                r="48"
                fill={
                  progress.completedObstacles.includes(sectorMap.exitElevator.unlockAfterObstacle)
                    ? "#00FF9D"
                    : "#FF2A5F"
                }
                opacity="0.88"
              />
            )}

            {/* Station Nodes */}
            {sectorMap.interactables.map((node) => {
              const outcome = progress.challengeOutcomes?.[node.challengeId];
              const isNext = nextOpenStation?.challengeId === node.challengeId;
              const fill =
                outcome === 'CORRECT' ? "#00FF9D" : outcome === 'INCORRECT' ? "#FFB800" : isNext ? "#00F0FF" : "#00F0FF";
              return (
                <g key={node.challengeId}>
                  {isNext && <circle cx={node.x} cy={node.y} r="44" fill="none" stroke={"#00F0FF"} strokeWidth="10" />}
                  <circle cx={node.x} cy={node.y} r={isNext ? '28' : '22'} fill={fill} opacity="0.96" />
                </g>
              );
            })}

            {/* Operator Live Position */}
            <circle cx={livePos.x} cy={livePos.y} r="40" fill={"#F5F8FC"} stroke={"#00F0FF"} strokeWidth="16" />
          </svg>
          {/* Subtle live rotating radar sweep overlay */}
          <div
            className="pointer-events-none absolute inset-0 opacity-22 radar-sweep-cone"
            style={{
              background:
                'conic-gradient(from 0deg at 50% 50%, rgba(0,240,255,0.42) 0deg, rgba(0,240,255,0) 58deg, transparent 360deg)',
            }}
            aria-hidden="true"
          />
        </button>

        <div className="flex items-center justify-between text-[11px] font-mono font-semibold mt-2">
          <span className="text-[#00FF9D]">● Correct</span>
          <span className="text-[#FFB800]">● Incorrect</span>
          <span className="text-[#35D9FF]">◎ Next</span>
          <span className="text-[#35D9FF]">● Open</span>
        </div>
      </div>

      {/* Interactive Full Sector Blueprint Map Overlay */}
      {fullMapOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#020408]/88 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Full Sector Blueprint Map"
        >
          <div className="w-full max-w-5xl max-h-[92vh] chrono-glass rounded-2xl overflow-hidden flex flex-col modal-pop-in">
            <div className="h-[2px] w-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D]/65 to-transparent" />
            <div className="px-6 py-4 bg-[#020408]/90 border-b border-white/[0.08] flex items-center justify-between gap-4">
              <div>
                <div className={`font-mono text-xs font-bold tracking-[0.22em] ${isMockMode ? 'text-[#FFB800]' : 'text-[#35D9FF]'}`}>
                  {isMockMode
                    ? `MOCK ARENA · TRAINING BLUEPRINT · ${completedCount}/${totalStations} TOTAL`
                    : `CHAPTER 0${sectorMap.chapterNumber} · FACILITY BLUEPRINT MAP · ${completedCount}/${totalStations} TOTAL`}
                </div>
                <h2 className="font-display text-2xl font-bold text-[#F5F8FC] mt-0.5">
                  {sectorMap.title} ({sectorSolvedCount}/{sectorMap.interactables.length} Stations)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFullMapOpen(false)}
                className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#F5F8FC] hover:bg-[#070A11]"
                aria-label="Close sector map"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Detailed Architectural Chamfered SVG Map */}
              <div className="lg:col-span-8 space-y-3">
                <div className="rounded-xl overflow-hidden border border-[#212B3B] bg-[#020408] p-2">
                  <svg viewBox={`0 0 ${sectorMap.width} ${sectorMap.height}`} className="w-full h-auto">
                    {sectorMap.rooms.map((room, idx) => {
                      const isCurrent = room.id === livePos.roomId;
                      const roomNodes = sectorMap.interactables.filter((n) => n.roomId === room.id);
                      const roomDone = roomNodes.filter((n) => progress.completedChallenges.includes(n.challengeId)).length;
                      return (
                        <g key={room.id}>
                          <polygon
                            points={chamferPoints(room.x, room.y, room.width, room.height, 36)}
                            fill={isCurrent ? "#0E131E" : "#070A11"}
                            stroke={isCurrent ? "#00F0FF" : "#0E131E"}
                            strokeWidth={isCurrent ? '10' : '6'}
                          />
                          <text
                            x={room.x + 42}
                            y={room.y + 46}
                            fill={"#F5F8FC"}
                            fontSize="26"
                            fontFamily="Outfit, sans-serif"
                            fontWeight="bold"
                          >
                            0{idx + 1}. {room.name} ({roomDone}/{roomNodes.length})
                          </text>
                        </g>
                      );
                    })}

                    {/* Illuminated Main Path */}
                    <path
                      d="M 170 250 L 1190 250 L 1190 710 L 150 710"
                      fill="none"
                      stroke={"#00F0FF"}
                      strokeOpacity="0.45"
                      strokeWidth="14"
                      strokeDasharray="24 14"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Doors */}
                    {sectorMap.doors.map((door) => {
                      const obsDone = progress.completedObstacles.includes(door.unlockAfterObstacle);
                      const mockGate = isMockMode ? getMockGateForObstacle(door.unlockAfterObstacle) : undefined;
                      const gatePending = Boolean(obsDone && mockGate && !completedGateIds.includes(mockGate.id));
                      const open = obsDone && !gatePending;
                      return (
                        <g key={door.id}>
                          <rect
                            x={door.x}
                            y={door.y}
                            width={door.width}
                            height={door.height}
                            rx="12"
                            fill={open ? "#00FF9D" : gatePending ? "#FFB800" : "#FF2A5F"}
                          />
                          <text
                            x={door.x + door.width / 2}
                            y={door.y + door.height / 2 + 8}
                            textAnchor="middle"
                            fill={"#020408"}
                            fontSize="20"
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight="bold"
                          >
                            {open ? 'OPEN' : gatePending ? 'GATE' : 'LOCK'}
                          </text>
                        </g>
                      );
                    })}

                    {/* Circular Exit Elevator */}
                    {sectorMap.exitElevator && (
                      <g>
                        <circle
                          cx={sectorMap.exitElevator.x}
                          cy={sectorMap.exitElevator.y}
                          r="48"
                          fill={
                            progress.completedObstacles.includes(sectorMap.exitElevator.unlockAfterObstacle)
                              ? "#00FF9D"
                              : "#FF2A5F"
                          }
                          stroke={
                            progress.completedObstacles.includes(sectorMap.exitElevator.unlockAfterObstacle)
                              ? "#00FF9D"
                              : "#FF2A5F"
                          }
                          strokeWidth="6"
                        />
                        <text
                          x={sectorMap.exitElevator.x}
                          y={sectorMap.exitElevator.y + 8}
                          textAnchor="middle"
                          fill={"#F5F8FC"}
                          fontSize="22"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="bold"
                        >
                          EXIT
                        </text>
                      </g>
                    )}

                    {/* All Labeled Stations */}
                    {sectorMap.interactables.map((node) => {
                      const outcome = progress.challengeOutcomes?.[node.challengeId];
                      const isNext = nextOpenStation?.challengeId === node.challengeId;
                      const fill =
                        outcome === 'CORRECT'
                          ? "#00FF9D"
                          : outcome === 'INCORRECT'
                            ? "#FFB800"
                            : isNext
                              ? "#00F0FF"
                              : "#00F0FF";
                      return (
                        <g key={node.challengeId}>
                          {isNext && (
                            <circle cx={node.x} cy={node.y} r="36" fill="none" stroke={"#00F0FF"} strokeWidth="6" />
                          )}
                          <circle cx={node.x} cy={node.y} r="22" fill={fill} stroke={"#020408"} strokeWidth="4" />
                          <text
                            x={node.x}
                            y={node.y - 28}
                            textAnchor="middle"
                            fill={"#F5F8FC"}
                            fontSize="22"
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight="bold"
                          >
                            {node.challengeId}
                          </text>
                        </g>
                      );
                    })}

                    {/* Player */}
                    <circle cx={livePos.x} cy={livePos.y} r="26" fill={"#F5F8FC"} stroke={"#00F0FF"} strokeWidth="10" />
                  </svg>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-mono text-[#F5F8FC] px-1">
                  <span className="text-[#F5F8FC]">● You Are Here</span>
                  <span className="text-[#35D9FF]">◎ Next Station</span>
                  <span className="text-[#00FF9D]">■ Correct / Open</span>
                  <span className="text-[#FFB800]">■ Incorrect</span>
                  <span className="text-[#FF2A5F]">■ Sealed Bulkhead</span>
                </div>
              </div>

              {/* Station Checklist Sidebar */}
              <div className="lg:col-span-4 bg-[#020408] border border-[#212B3B] rounded-xl p-4 flex flex-col max-h-[520px]">
                <div className="font-mono text-xs font-bold tracking-wider text-[#35D9FF] mb-3">
                  SECTOR STATIONS ({sectorSolvedCount}/{sectorMap.interactables.length})
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-[#212B3B] pr-1">
                  {sectorMap.interactables.map((node) => {
                    const outcome = progress.challengeOutcomes?.[node.challengeId];
                    const isNext = nextOpenStation?.challengeId === node.challengeId;
                    return (
                      <div key={node.challengeId} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#35D9FF]">{node.challengeId}</span>
                            {isNext && (
                              <span className="font-mono text-[11px] font-bold text-[#F5F8FC]">· NEXT</span>
                            )}
                          </div>
                          <div className="text-xs text-[#35D9FF] truncate">{node.label}</div>
                        </div>
                        <span
                          className={`font-mono text-xs font-bold shrink-0 ${
                            outcome === 'CORRECT'
                              ? 'text-[#00FF9D]'
                              : outcome === 'INCORRECT'
                                ? 'text-[#FFB800]'
                                : 'text-[#35D9FF]'
                          }`}
                        >
                          {outcome === 'CORRECT' ? 'CORRECT' : outcome === 'INCORRECT' ? 'INCORRECT' : 'OPEN'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live In-World ECHO Interference Glitch / TEMI Cyan Shield Wave Visor Pulse */}
      {visorPulse === 'ECHO' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 echo-visor-glitch"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, transparent 45%, rgba(255,42,95,0.22) 100%)',
            boxShadow: 'inset 0 0 68px rgba(255,42,95,0.34)',
          }}
        />
      )}
      {visorPulse === 'TEMI' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 temi-shield-wave"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(0,240,255,0.16) 0%, rgba(0,255,157,0.1) 48%, transparent 82%)',
            boxShadow: 'inset 0 0 58px rgba(0,240,255,0.34)',
          }}
        />
      )}

      {/* Full-Viewport Kinetic VFX Burst & Overdrive Aura Layer */}
      <KineticVfxOverlay />

      {/* Brief Animated Mid-Chapter Story Transmission after Clearing a Chamber */}
      {activeStoryBeat && !activeCutsceneId && !activeChallenge && (
        <ChamberStoryBeatModal
          beat={activeStoryBeat}
          studentName={studentFullName}
          onContinue={() => {
            soundEngine.playUiClick();
            dismissStoryBeat();
          }}
          onOpenStoryLogs={() => {
            soundEngine.playUiClick();
            dismissStoryBeat();
            openJournalTab('STORY');
          }}
        />
      )}

      {/* Active Puzzle Station Overlay */}
      <ChallengeModal />

      {/* Tactical Gate-Breaker Arcade Minigame Overlay */}
      <GateBreakerModal />

      {/* Mandatory Unskippable Cutscene Engine */}
      {activeCutsceneId && <CutscenePlayer cutsceneId={activeCutsceneId} />}
    </div>
  );
}

/* ============================================================================
 * BRIEF ANIMATED MID-CHAPTER STORY TRANSMISSION MODAL
 * ========================================================================== */
function ChamberStoryBeatModal({
  beat,
  studentName,
  onContinue,
  onOpenStoryLogs,
}: {
  beat: ChamberStoryBeat;
  studentName?: string;
  onContinue: () => void;
  onOpenStoryLogs: () => void;
}) {
  const leadText = personalizeDialogue(beat.leadLine, studentName);
  const replyText = personalizeDialogue(beat.replyLine, studentName);

  useEffect(() => {
    soundEngine.playUiClick();
    soundEngine.speakDialogue(leadText, beat.leadSpeaker);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        onContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [beat.leadSpeaker, leadText, onContinue]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#020408]/78 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Chamber Cleared Transmission: ${beat.title}`}
    >
      <div className="relative w-full max-w-2xl chrono-glass rounded-2xl overflow-hidden story-beat-enter shadow-[0_0_22px_rgba(0,240,255,0.22)]">
        {/* Top Holographic Accent & Corner Reticles */}
        <div className="h-[2.5px] w-full bg-gradient-to-r from-[#00FF9D] via-[#00F0FF] to-[#FF2A5F]" />
        <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 w-3 h-3 border-t-2 border-l-2 border-[#00FF9D]/80" />
        <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 w-3 h-3 border-t-2 border-r-2 border-[#00F0FF]/80" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 w-3 h-3 border-b-2 border-l-2 border-[#00F0FF]/60" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 w-3 h-3 border-b-2 border-r-2 border-[#FF2A5F]/60" />

        {/* Header */}
        <div className="px-6 py-4 bg-[#020408]/92 border-b border-white/[0.08] flex items-start justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] font-bold tracking-[0.22em] text-[#00FF9D] uppercase flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{beat.chamberTag}</span>
            </div>
            <h2 className="font-display text-2xl font-extrabold text-[#F5F8FC] tracking-tight mt-1">
              {beat.title}
            </h2>
            <p className="text-xs font-mono text-[#35D9FF] mt-1">
              Restored: {beat.systemRestored}
            </p>
          </div>
          <button
            type="button"
            onClick={onContinue}
            className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#F5F8FC] hover:bg-white/[0.06] transition-colors shrink-0"
            aria-label="Close chamber transmission"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live TEMI / ECHO Exchange */}
        <div className="p-6 space-y-4">
          {/* Lead Speaker */}
          <div
            className={`rounded-xl p-4 border flex items-start gap-3.5 ${
              beat.leadSpeaker === 'TEMI'
                ? 'bg-[#00F0FF]/[0.06] border-[#00F0FF]/35'
                : 'bg-[#FF2A5F]/[0.07] border-[#FF2A5F]/40'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {beat.leadSpeaker === 'TEMI' ? (
                <TemiLiveAvatar mood="HAPPY" size="md" speaking />
              ) : (
                <EchoLiveAvatar size="md" speaking glitch />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className={`font-mono text-[11px] font-bold tracking-[0.2em] ${
                  beat.leadSpeaker === 'TEMI' ? 'text-[#35D9FF]' : 'text-[#FF2A5F]'
                }`}
              >
                {beat.leadSpeaker === 'TEMI' ? 'TEMI · FIELD PARTNER' : 'ECHO · INTERCEPTED TRANSMISSION'}
              </div>
              <p className="text-[15px] text-[#F5F8FC] leading-relaxed mt-1">“{leadText}”</p>
            </div>
          </div>

          {/* Reply Speaker */}
          <div
            className={`rounded-xl p-4 border flex items-start gap-3.5 ${
              beat.replySpeaker === 'TEMI'
                ? 'bg-[#00F0FF]/[0.05] border-[#00F0FF]/30'
                : 'bg-[#FF2A5F]/[0.06] border-[#FF2A5F]/35'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {beat.replySpeaker === 'TEMI' ? (
                <TemiLiveAvatar mood="CALM" size="sm" />
              ) : (
                <EchoLiveAvatar size="sm" glitch />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className={`font-mono text-[11px] font-bold tracking-[0.2em] ${
                  beat.replySpeaker === 'TEMI' ? 'text-[#35D9FF]' : 'text-[#FF2A5F]'
                }`}
              >
                {beat.replySpeaker === 'TEMI' ? 'TEMI · COUNTER-SIGNAL' : 'ECHO · FACILITY INTERCOM'}
              </div>
              <p className="text-sm text-[#F5F8FC] leading-relaxed mt-1">“{replyText}”</p>
            </div>
          </div>

          {/* Unboxed Memory Shard Unlock Line */}
          <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono text-[#B8C4D4]">
              <span className="text-[#00FF9D] font-bold">STORY LOG UNLOCKED</span> · {beat.shardTitle}
            </div>
            <button
              type="button"
              onClick={onOpenStoryLogs}
              className="text-xs font-mono font-bold text-[#35D9FF] hover:text-[#F5F8FC] underline underline-offset-4 transition-colors whitespace-nowrap"
            >
              Read in Story Logs [J]
            </button>
          </div>
        </div>

        {/* Action Footer */}
        <div className="px-6 py-4 bg-[#020408]/92 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-[#B8C4D4]">
            Bulkhead power restored · Press Enter or Space to continue
          </span>
          <button
            type="button"
            onClick={onContinue}
            className="chrono-btn-primary px-6 py-2.5 rounded-xl font-display font-bold text-sm tracking-wider uppercase inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span>Continue Mission</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * EVIDENCE JOURNAL & STORY LOGS DRAWER (Chapter Filter + Story Memory Shards)
 * ========================================================================== */
export function EvidenceJournalDrawer() {
  const open = useGameStore((s) => s.journalOpen);
  const journalTab = useGameStore((s) => s.journalTab);
  const setOpen = useGameStore((s) => s.setJournalOpen);
  const openJournalTab = useGameStore((s) => s.openJournalTab);
  const bootstrap = useGameStore((s) => s.bootstrap);
  const evidenceInventory = bootstrap?.progress.evidenceInventory;
  const items = evidenceInventory ?? [];
  const completedObstacles = bootstrap?.progress.completedObstacles ?? [];
  const completedChallenges = bootstrap?.progress.completedChallenges ?? [];
  const isMockMode =
    bootstrap?.mode === 'MOCK' || bootstrap?.progress.currentSector === 'MOCK_TRAINING_SECTOR';

  const [chapterFilter, setChapterFilter] = useState<number | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  const storyShards = useMemo(
    () => getStoryShardsArchive(completedObstacles, completedChallenges, isMockMode),
    [completedChallenges, completedObstacles, isMockMode]
  );
  const unlockedShardsCount = useMemo(
    () => storyShards.filter((s) => s.unlocked).length,
    [storyShards]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (chapterFilter !== 'ALL' && item.chapterNumber !== chapterFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [chapterFilter, items, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#020408]/82 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Evidence Journal and Story Logs"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg chrono-glass !rounded-none !border-y-0 !border-r-0 h-full flex flex-col drawer-slide-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[2px] w-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D]/65 to-transparent" />
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between bg-[#020408]/90">
          <div>
            <div className="font-mono text-xs font-bold tracking-[0.2em] text-[#35D9FF]">
              Operator Archive · {items.length} Evidence · {unlockedShardsCount}/{storyShards.length} Story Logs
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5F8FC] mt-0.5">
              {journalTab === 'STORY' ? 'Story Memory Logs' : 'Evidence Journal'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#F5F8FC] hover:bg-white/[0.06] transition-colors"
            aria-label="Close journal"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Segmented Mode Switcher: Station Evidence vs Story Logs */}
        <div className="px-6 pt-3.5 pb-3 border-b border-white/[0.08] bg-[#020408]/90">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#020408] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                openJournalTab('EVIDENCE');
              }}
              className={`py-2 px-3 rounded-lg font-mono text-xs font-bold transition-colors whitespace-nowrap ${
                journalTab === 'EVIDENCE'
                  ? 'bg-[#00F0FF] text-[#020408]'
                  : 'text-[#B8C4D4] hover:text-[#F5F8FC]'
              }`}
            >
              Station Evidence ({items.length})
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                openJournalTab('STORY');
              }}
              className={`py-2 px-3 rounded-lg font-mono text-xs font-bold transition-colors whitespace-nowrap ${
                journalTab === 'STORY'
                  ? 'bg-[#00FF9D] text-[#020408]'
                  : 'text-[#B8C4D4] hover:text-[#F5F8FC]'
              }`}
            >
              Story Logs ({unlockedShardsCount}/{storyShards.length})
            </button>
          </div>
        </div>

        {journalTab === 'EVIDENCE' ? (
          <>
            {/* Search & Chapter Segmented Filter */}
            {items.length > 0 && (
              <div className="px-6 py-3.5 border-b border-white/[0.08] bg-[#020408]/80 space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#B8C4D4] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search clues, fragments, codes..."
                    className="w-full pl-10 pr-8 py-2 rounded-lg chrono-glass-well text-sm text-[#F5F8FC] placeholder:text-[#B8C4D4] focus:outline-none focus:border-[#00F0FF]"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#B8C4D4] hover:text-[#F5F8FC]"
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#020408] border border-white/[0.08]">
                  {(['ALL', 1, 2, 3, 4, 5] as const).map((ch) => {
                    const active = chapterFilter === ch;
                    return (
                      <button
                        key={String(ch)}
                        type="button"
                        onClick={() => setChapterFilter(ch)}
                        className={`flex-1 py-1.5 rounded-md font-mono text-xs font-bold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#00F0FF] text-[#020408]'
                            : 'text-[#B8C4D4] hover:text-[#F5F8FC]'
                        }`}
                      >
                        {ch === 'ALL' ? 'All' : `Ch ${ch}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {items.length === 0 ? (
                <div className="text-center py-14 text-base text-[#B8C4D4] leading-relaxed">
                  No evidence records recovered yet. Resolve stations across the sectors to log protocol fragments and forensic notes here.
                </div>
              ) : filtered.length === 0 ? (
                <div className="text-center py-12 text-sm text-[#B8C4D4]">
                  No matching evidence records found for this filter.
                </div>
              ) : (
                filtered.map((item) => (
                  <div key={item.itemKey} className="chrono-glass-well rounded-xl p-5 space-y-2">
                    <div className="font-mono text-xs font-bold text-[#35D9FF]">
                      Chapter {item.chapterNumber} · {item.category}
                    </div>
                    <div className="text-base font-bold text-[#F5F8FC]">{item.title}</div>
                    <p className="text-sm text-[#35D9FF] leading-relaxed whitespace-pre-wrap">{item.content}</p>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="text-xs text-[#B8C4D4] leading-relaxed">
              Recovered transmissions from TEMI, Dr. Mira Sen, and ECHO. Clear chambers to decrypt the full Chronosphere story timeline.
            </div>
            {storyShards.map((shard) => {
              const authorColor =
                shard.author === 'ECHO'
                  ? 'text-[#FF2A5F]'
                  : shard.author === 'DIRECTOR'
                    ? 'text-[#FFB800]'
                    : 'text-[#35D9FF]';
              const authorLabel =
                shard.author === 'ECHO'
                  ? 'ECHO · INTERCEPT'
                  : shard.author === 'DIRECTOR'
                    ? 'DR. MIRA SEN · DIRECTOR LOG'
                    : 'TEMI · MEMORY CORE';

              if (!shard.unlocked) {
                return (
                  <div
                    key={shard.id}
                    className="rounded-xl p-4 bg-[#020408]/80 border border-white/[0.06] opacity-75 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#B8C4D4]">
                      <span>
                        {shard.code} · {isMockMode ? 'MOCK ARCHIVE' : `CHAPTER 0${shard.chapterNumber}`}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#B8C4D4]">
                        <Lock className="w-3 h-3" /> Encrypted
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#B8C4D4]">Classified Memory Shard</div>
                    <div className="text-xs text-[#B8C4D4]">{shard.unlockRequirement}</div>
                  </div>
                );
              }

              return (
                <div
                  key={shard.id}
                  className="chrono-glass-well rounded-xl p-5 space-y-2.5 border border-white/[0.1]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className={`font-mono text-[11px] font-bold tracking-wider ${authorColor}`}>
                      {shard.code} · {authorLabel} · {shard.timestamp}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        soundEngine.speakDialogue(
                          shard.body,
                          shard.author === 'ECHO' ? 'ECHO' : shard.author === 'DIRECTOR' ? 'MIRA' : 'TEMI'
                        );
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#35D9FF] hover:text-[#F5F8FC] transition-colors whitespace-nowrap shrink-0"
                      title="Listen to this story log"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Listen</span>
                    </button>
                  </div>
                  <div className="text-base font-bold text-[#F5F8FC]">{shard.title}</div>
                  <p className="text-sm text-[#F5F8FC] leading-relaxed">{shard.body}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const RULE_BOOK_SECTIONS = [
  {
    id: 0,
    num: '01',
    tab: 'Mission',
    title: 'Facility Mission & Sectors',
    subtitle: '5 Sectors · 20 Chambers · 100 Stations · 4 Gate Minigames',
    accent: "#00F0FF",
    art: IMAGE_ASSETS.sectorLabEnvironment,
    artAlt: 'Chronosphere Engineering Wing laboratory',
    guideName: 'TEMI · Unit 01',
    guidePortrait: TEMI_EXPRESSIONS.HAPPY.src,
    guideTone: "#00F0FF",
    guideQuote:
      'Clear 5 stations per chamber, then beat each Sector Gate-Breaker minigame to unlock the next sector and recharge battery.',
  },
  {
    id: 1,
    num: '02',
    tab: 'Scoring',
    title: 'Scoring, Attempts & Ranking',
    subtitle: 'Single-Attempt Options · Server-Verified Tie-Breakers',
    accent: "#00FF9D",
    art: IMAGE_ASSETS.centralChronosphereChamber,
    artAlt: 'Central Chronosphere reactor core',
    guideName: 'TEMI · Unit 01',
    guidePortrait: TEMI_EXPRESSIONS.CALM.src,
    guideTone: "#00FF9D",
    guideQuote:
      'Option-based questions allow only 1 attempt — think before clicking! Constructive puzzles allow retries before bypass.',
  },
  {
    id: 2,
    num: '03',
    tab: 'Fair Play',
    title: 'Battery, Stopwatch & Proctoring',
    subtitle: 'Personal 3-Hour Reserve · Fullscreen Integrity · 3-Strike Policy',
    accent: "#FF2A5F",
    art: IMAGE_ASSETS.cutsceneCommsArray,
    artAlt: 'Chronosphere security communications array',
    guideName: 'TEMI · Security Alert',
    guidePortrait: TEMI_EXPRESSIONS.ALERT.src,
    guideTone: "#FF2A5F",
    guideQuote:
      'Your personal 3-hour battery only drains while you play and recharges at Gate-Breaker minigames. Stay in fullscreen!',
  },
  {
    id: 3,
    num: '04',
    tab: 'Controls',
    title: 'Field Controls & Live Test',
    subtitle: 'Keyboard, Mouse, Enter Submit & Minigame Controls',
    accent: '#A78BFA',
    art: IMAGE_ASSETS.temporalSectorChamber,
    artAlt: 'Temporal Sector holographic chamber',
    guideName: 'TEMI · Navigation',
    guidePortrait: TEMI_EXPRESSIONS.THINKING.src,
    guideTone: '#A78BFA',
    guideQuote:
      'Press W, A, S, D, Shift, E, Enter, J, or M right now — or click any key below to test your live field bindings.',
  },
] as const;

const RULE_BOOK_SECTORS = [
  {
    code: 'S1',
    name: 'Engineering',
    range: 'Q01–Q20',
    chambers: '4 Chambers · 5 Stations each',
    objective: 'Restore auxiliary power relays, bypass corridor security locks, and activate the main lift.',
  },
  {
    code: 'S2',
    name: 'Comms Lab',
    range: 'Q21–Q40',
    chambers: '4 Chambers · 5 Stations each',
    objective: 'Trace ECHO’s rogue signal across relay terminals and decrypt intercepted broadcasts.',
  },
  {
    code: 'S3',
    name: 'Archives',
    range: 'Q41–Q60',
    chambers: '4 Chambers · 5 Stations each',
    objective: 'Recover Dr. Mira Sen’s lost lab dossiers and rebuild TEMI’s fractured memory core.',
  },
  {
    code: 'S4',
    name: 'Temporal',
    range: 'Q61–Q80',
    chambers: '4 Chambers · 5 Stations each',
    objective: 'Reconcile paradoxical logs inside the containment rings while resisting ECHO’s pulses.',
  },
  {
    code: 'S5',
    name: 'Central Core',
    range: 'Q81–Q100',
    chambers: '4 Chambers · Final Lock Q100',
    objective: 'Unlock Q100 after resolving all 99 earlier stations and trigger Finale Cutscene CS06.',
  },
] as const;

const PROCTOR_STRIKES = [
  {
    id: 0,
    code: 'Strike 01',
    label: 'Warning 1 of 2',
    tone: "#FFB800",
    summary: 'Immediate on-screen alert.',
    detail:
      'A fullscreen/focus warning interrupts your screen and logs a timestamped event to the Admin Monitor. Re-enter fullscreen right away to resume.',
  },
  {
    id: 1,
    code: 'Strike 02',
    label: 'Final Warning 2 of 2',
    tone: "#FFB800",
    summary: 'Escalation ping sent to invigilators.',
    detail:
      'Your second breach sends a high-priority warning alert to the lab invigilator dashboard. One more violation triggers automatic lockout.',
  },
  {
    id: 2,
    code: 'Strike 03',
    label: 'Workstation Auto-Lock',
    tone: "#FF2A5F",
    summary: 'Admin unlock required.',
    detail:
      'On the 3rd violation, your competition session locks immediately. Only an authorized Administrator can review and unlock your workstation.',
  },
] as const;

const INTERACTIVE_CONTROLS = [
  {
    id: 'move',
    keys: ['W', 'A', 'S', 'D'],
    matchKeys: ['w', 'a', 's', 'd'],
    label: 'Walk in 8 Directions',
    detail: 'Smoothly explore chambers and approach glowing puzzle stations. Arrow keys also move in gameplay and Laser Shield Dodge.',
  },
  {
    id: 'click',
    keys: ['Click'],
    matchKeys: [],
    label: 'Click / Hold to Steer',
    detail: 'Click any floor tile or hold the mouse button down to guide your operator, swipe keycards, or move your shield drone.',
  },
  {
    id: 'sprint',
    keys: ['Shift'],
    matchKeys: ['shift'],
    label: 'Sprint Boost',
    detail: 'Hold Shift while moving to dash swiftly across long corridors and weave past pulsing floor hazards.',
  },
  {
    id: 'interact',
    keys: ['E', 'Space'],
    matchKeys: ['e', ' '],
    label: 'Open Station / Gate Lock',
    detail: 'Stand near a console or elevator and press E or Space to launch it. Press Space during Reactor Stabilizer minigames to lock phase.',
  },
  {
    id: 'submit',
    keys: ['Enter'],
    matchKeys: ['enter'],
    label: 'Submit Puzzle Answer',
    detail: 'Press Enter inside any puzzle modal to submit your selected option or typed answer immediately.',
  },
  {
    id: 'journal',
    keys: ['J'],
    matchKeys: ['j'],
    label: 'Evidence Journal & Story Logs',
    detail: 'Open your collected Chronosphere story shards, TEMI logs, and solved station archive anytime.',
  },
  {
    id: 'map',
    keys: ['M'],
    matchKeys: ['m'],
    label: 'Full Facility Sector Map',
    detail: 'Inspect all 5 sectors, 20 chambers, and remaining stations at a glance (stopwatch keeps running).',
  },
  {
    id: 'rhythm',
    keys: ['D', 'F', 'J', 'K'],
    matchKeys: ['f', 'k'],
    label: 'Rhythm Sync Lanes',
    detail: 'Tap D, F, J, and K in time with the beat grid on Chrono Rhythm Synchronization stations.',
  },
] as const;

function CompetitionRulesModal({ onClose }: { onClose: () => void }) {
  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  const bootstrap = useGameStore((s) => s.bootstrap);

  const [sectionIdx, setSectionIdx] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [visitedSections, setVisitedSections] = useState<number[]>([0]);
  const [selectedSectorIdx, setSelectedSectorIdx] = useState(0);
  const [selectedStrikeIdx, setSelectedStrikeIdx] = useState(0);
  const [activeControlId, setActiveControlId] = useState<string>('move');
  const [litKey, setLitKey] = useState<string | null>(null);
  const litTimerRef = useRef<number | null>(null);

  const totalSections = RULE_BOOK_SECTIONS.length;
  const current = RULE_BOOK_SECTIONS[sectionIdx];
  const progressRatio = (sectionIdx + 1) / totalSections;
  const activeSector = RULE_BOOK_SECTORS[selectedSectorIdx];
  const activeStrike = PROCTOR_STRIKES[selectedStrikeIdx];
  const activeControl =
    INTERACTIVE_CONTROLS.find((c) => c.id === activeControlId) ?? INTERACTIVE_CONTROLS[0];

  const markVisited = useCallback((idx: number) => {
    setVisitedSections((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  }, []);

  const jumpToSection = useCallback(
    (nextIdx: number) => {
      setSectionIdx((prev) => {
        if (nextIdx === prev || nextIdx < 0 || nextIdx >= totalSections) return prev;
        setDirection(nextIdx > prev ? 'next' : 'prev');
        soundEngine.playUiClick();
        markVisited(nextIdx);
        return nextIdx;
      });
    },
    [totalSections, markVisited]
  );

  const goPrev = useCallback(() => {
    setSectionIdx((prev) => {
      if (prev <= 0) return prev;
      const next = prev - 1;
      setDirection('prev');
      soundEngine.playUiClick();
      markVisited(next);
      return next;
    });
  }, [markVisited]);

  const goNext = useCallback(() => {
    setSectionIdx((prev) => {
      if (prev >= totalSections - 1) return prev;
      const next = prev + 1;
      setDirection('next');
      soundEngine.playUiClick();
      markVisited(next);
      return next;
    });
  }, [totalSections, markVisited]);

  const pulseControlKey = useCallback((controlId: string, keyLabel: string) => {
    setActiveControlId(controlId);
    setLitKey(keyLabel);
    soundEngine.playUiClick();
    if (litTimerRef.current !== null) {
      window.clearTimeout(litTimerRef.current);
    }
    litTimerRef.current = window.setTimeout(() => {
      setLitKey(null);
    }, 340);
  }, []);

  useEffect(() => {
    return () => {
      if (litTimerRef.current !== null) {
        window.clearTimeout(litTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
        return;
      }
      // Interactive keycap tester on Chapter 04 (Controls)
      if (sectionIdx === 3) {
        const lower = e.key.toLowerCase();
        const match = INTERACTIVE_CONTROLS.find((ctrl) =>
          (ctrl.matchKeys as readonly string[]).includes(lower)
        );
        if (match) {
          e.preventDefault();
          const label =
            lower === ' '
              ? 'Space'
              : lower === 'shift'
                ? 'Shift'
                : lower === 'enter'
                  ? 'Enter'
                  : lower.toUpperCase();
          pulseControlKey(match.id, label);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, goNext, goPrev, sectionIdx, pulseControlKey]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#020408]/90 flex items-center justify-center p-2.5 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-book-title"
      onClick={onClose}
    >
      {/* AAA Split-Pane Interactive Field Codex */}
      <div
        className="relative w-full max-w-5xl max-h-[92vh] rounded-2xl overflow-hidden chrono-glass !border-[#00F0FF]/35 shadow-[0_0_22px_rgba(0,240,255,0.22)] flex flex-col modal-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Corner Visor Reticles */}
        <span aria-hidden="true" className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-[#00F0FF]/80 z-30" />
        <span aria-hidden="true" className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-[#00F0FF]/80 z-30" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-[#00F0FF]/50 z-30" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-[#00F0FF]/50 z-30" />
        <div aria-hidden="true" className="pragmata-scan-line z-20" />

        {/* Live Reading Progress Rail */}
        <div className="h-[3px] w-full bg-white/[0.06] overflow-hidden shrink-0">
          <div
            className="h-full w-full origin-left bg-gradient-to-r from-[#00F0FF] via-[#00FF9D] to-[#00F0FF] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>

        {/* Main Split Body: Left Visual Chapter Rail + Right Interactive Reading Stage */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT RAIL: Dynamic Chapter Artwork, Chapter Index & Live TEMI Briefing */}
          <aside className="lg:col-span-4 flex flex-col justify-between bg-[#020408] border-b lg:border-b-0 lg:border-r border-white/[0.08] overflow-hidden">
            {/* Dynamic Chapter Artwork Hero (Desktop & Tablet) */}
            <div className="relative h-36 sm:h-44 lg:h-48 overflow-hidden bg-[#020408] shrink-0">
              <img
                key={current.art}
                src={current.art}
                alt={current.artAlt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-75 rulebook-art-reveal"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#020408] via-[#020408]/55 to-[#020408]/30" />
              <div className="absolute inset-x-0 bottom-0 p-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.18em] text-[#35D9FF]">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: current.accent }} />
                    <span>Rulebook</span>
                    <span aria-hidden="true" className="text-[#B8C4D4]">·</span>
                    <span>MVA Burhanpur</span>
                  </div>
                  <div className="font-display text-xl sm:text-2xl font-bold text-white leading-tight mt-1">
                    Chronosphere Codex
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="lg:hidden p-2 rounded-xl bg-[#020408]/85 border border-white/[0.15] text-[#35D9FF] hover:text-white transition-colors shrink-0"
                  aria-label="Close rulebook"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Interactive Chapter Index (Horizontal on Mobile, Vertical Rail on Desktop) */}
            <nav
              role="tablist"
              aria-label="Rulebook Chapters"
              className="p-3 sm:p-4 lg:px-5 lg:py-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1.5 border-b lg:border-b-0 border-white/[0.08]"
            >
              {RULE_BOOK_SECTIONS.map((sec, idx) => {
                const active = idx === sectionIdx;
                const visited = visitedSections.includes(idx);
                const Icon =
                  idx === 0 ? Compass : idx === 1 ? Trophy : idx === 2 ? ShieldAlert : Keyboard;
                return (
                  <button
                    key={sec.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onMouseEnter={() => soundEngine.playMenuHover()}
                    onClick={() => jumpToSection(idx)}
                    className={`group relative px-3.5 py-2.5 lg:py-3 rounded-xl border text-left transition-all duration-200 flex items-center justify-between gap-2.5 whitespace-nowrap shrink-0 overflow-hidden ${
                      active
                        ? 'bg-[#070A11] border-[#00F0FF]/50 text-white shadow-[0_0_22px_rgba(0,240,255,0.22)]'
                        : 'bg-transparent border-transparent text-[#B8C4D4] hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110"
                        style={{ color: active ? sec.accent : "#B8C4D4" }}
                      />
                      <span className="font-mono text-xs font-bold tabular-nums opacity-75">
                        {sec.num}
                      </span>
                      <span className="text-xs sm:text-sm font-semibold truncate">{sec.tab}</span>
                    </span>
                    <span className="hidden lg:inline-flex items-center shrink-0">
                      {visited && !active ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF9D]/70" />
                      ) : active ? (
                        <ChevronRight className="w-4 h-4 text-[#35D9FF]" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Live Contextual TEMI Guide Strip (Desktop) */}
            <div className="hidden lg:flex items-start gap-3.5 px-5 py-4 mt-auto border-t border-white/[0.08] bg-[#020408]/90">
              <div
                className="relative w-12 h-14 rounded-lg overflow-hidden border shrink-0 bg-[#020408]"
                style={{ borderColor: `${current.guideTone}66` }}
              >
                <img
                  key={current.guidePortrait}
                  src={current.guidePortrait}
                  alt={current.guideName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top rulebook-art-reveal"
                />
              </div>
              <div className="min-w-0">
                <div
                  className="font-mono text-[11px] font-bold tracking-[0.14em]"
                  style={{ color: current.guideTone }}
                >
                  {current.guideName}
                </div>
                <p className="text-xs text-[#35D9FF] mt-1 leading-relaxed">
                  “{current.guideQuote}”
                </p>
              </div>
            </div>
          </aside>

          {/* RIGHT STAGE: Chapter Header + Animated Interactive Content */}
          <div className="lg:col-span-8 flex flex-col min-h-0 bg-[#020408]/95">
            {/* Stage Top Header */}
            <div className="px-6 sm:px-8 py-5 border-b border-white/[0.08] flex items-start justify-between gap-4 shrink-0 bg-[#020408]/90">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-xs text-[#B8C4D4]">
                  <span className="font-bold tabular-nums" style={{ color: current.accent }}>
                    Chapter {current.num} of 0{totalSections}
                  </span>
                  <span aria-hidden="true" className="text-[#0E131E]">·</span>
                  <span className="truncate">{current.subtitle}</span>
                </div>
                <h2
                  id="rules-book-title"
                  className="font-display text-2xl sm:text-[28px] font-bold text-white tracking-tight mt-1"
                >
                  {current.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-[#B8C4D4] hover:text-white hover:border-[#00F0FF]/60 hover:bg-white/[0.08] transition-all whitespace-nowrap shrink-0"
                aria-label="Close rulebook"
              >
                <span>Esc</span>
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Animated Chapter Body */}
            <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6">
              <div
                key={sectionIdx}
                className={direction === 'next' ? 'rulebook-page-next' : 'rulebook-page-prev'}
              >
                {/* ===================== 01. MISSION ===================== */}
                {sectionIdx === 0 && (
                  <div className="space-y-6">
                    {/* Interactive 5-Sector Route Inspector */}
                    <div className="pb-6 border-b border-white/[0.08]">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="font-mono text-xs font-semibold text-[#35D9FF]">
                          Click any sector to preview its route
                        </span>
                        <span className="font-mono text-xs tabular-nums text-[#35D9FF]">
                          {activeSector.range}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {RULE_BOOK_SECTORS.map((sec, idx) => {
                          const isSelected = idx === selectedSectorIdx;
                          return (
                            <button
                              key={sec.code}
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setSelectedSectorIdx(idx);
                              }}
                              className={`px-3 py-2.5 rounded-xl border text-left transition-all duration-200 whitespace-nowrap shrink-0 ${
                                isSelected
                                  ? 'bg-[#070A11] border-[#00F0FF]/65 text-white shadow-[0_0_22px_rgba(0,240,255,0.22)] -translate-y-0.5'
                                  : 'bg-white/[0.02] border-white/[0.08] text-[#35D9FF] hover:text-white hover:border-white/[0.2]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`font-mono text-xs font-bold ${
                                    idx === 4 ? 'text-[#00FF9D]' : 'text-[#35D9FF]'
                                  }`}
                                >
                                  {sec.code}
                                </span>
                                <span className="font-mono text-[10px] text-[#B8C4D4] tabular-nums">
                                  {sec.range}
                                </span>
                              </div>
                              <div className="text-xs font-semibold mt-1 truncate">{sec.name}</div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected Sector Live Detail Strip (Unboxed Surface Contrast) */}
                      <div className="mt-4 pt-3.5 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-white">
                            {activeSector.code}. {activeSector.name} — {activeSector.chambers}
                          </div>
                          <p className="text-sm text-[#35D9FF] mt-1 leading-relaxed">
                            {activeSector.objective}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Clean Two-Column Mission Mechanics */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 md:divide-x md:divide-white/[0.08]">
                      <dl className="space-y-4 text-sm">
                        <div className="pb-4 border-b border-white/[0.07]">
                          <dt className="font-semibold text-white">5 Stations &amp; 4 Gate-Breaker Minigames</dt>
                          <dd className="text-[#35D9FF] mt-1 leading-relaxed">
                            Clear 5 stations per chamber to open each bulkhead. Between sectors, play a <strong className="text-white">Gate-Breaker Minigame</strong> (Reactor Stabilizer, Keycard &amp; Frequency Sync, or Laser Shield Dodge) for bonus points and battery recharge — or choose <strong className="text-white">Mark Incorrect &amp; Unlock</strong> (0 bonus pts) if you get stuck.
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-white">5 Rotating Sets (500 Q) + Unique Shuffle</dt>
                          <dd className="text-[#35D9FF] mt-1 leading-relaxed">
                            Batches run on 5 distinct 100-question variants with rotated names, values, and codes — plus all {TOTAL_CHALLENGES} stations are uniquely shuffled per student ID.
                          </dd>
                        </div>
                      </dl>

                      <dl className="space-y-4 text-sm md:pl-8">
                        <div className="pb-4 border-b border-white/[0.07]">
                          <dt className="font-semibold text-white">10 Narrated Story Cutscenes</dt>
                          <dd className="text-[#35D9FF] mt-1 leading-relaxed">
                            The complete storyline unfolds across <strong className="text-white">10 unskippable cutscenes</strong> (<span className="font-mono text-white">CS01–CS06</span> plus 4 mid-sector briefings <span className="font-mono text-white">CS01B–CS04B</span>), keeping puzzle prompts short and sharp.
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-white">Final Lock (Q100) &amp; Mock Arena</dt>
                          <dd className="text-[#35D9FF] mt-1 leading-relaxed">
                            Station <span className="font-mono text-[#00FF9D]">Q100</span> unlocks after resolving stations 1–99 to finish your stopwatch. In Mock Arena mode, practice across 4 isolated chambers (20 stations + 3 gate minigames).
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                )}

                {/* ===================== 02. SCORING ===================== */}
                {sectionIdx === 1 && (
                  <div className="space-y-6">
                    {/* Crisp Scoring Contrast Strip */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pb-6 border-b border-white/[0.08] sm:divide-x sm:divide-white/[0.08]">
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-display text-sm font-bold text-[#00FF9D]">
                            Verified Correct
                          </span>
                          <span className="font-mono text-base font-bold tabular-nums text-[#00FF9D]">
                            +1 pt
                          </span>
                        </div>
                        <p className="text-xs text-[#35D9FF] mt-1.5 leading-relaxed">
                          Checked securely on the server. Each solved station awards <strong className="text-white">+1 point</strong> (up to 100/100) and locks permanently.
                        </p>
                      </div>

                      <div className="sm:pl-5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-display text-sm font-bold text-[#FFB800]">
                            Single-Attempt Options
                          </span>
                          <span className="font-mono text-xs font-bold tabular-nums text-[#FFB800]">
                            1 TRY ONLY
                          </span>
                        </div>
                        <p className="text-xs text-[#35D9FF] mt-1.5 leading-relaxed">
                          4-option Choice, Module Diagnosis, Single-Token &amp; Hidden-Object stations allow <strong className="text-white">strictly 1 attempt</strong>. A wrong pick locks as Incorrect (<strong className="text-white">0 pts</strong>) while keeping doors open.
                        </p>
                      </div>

                      <div className="sm:pl-5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-display text-sm font-bold text-[#FF2A5F]">
                            Constructive Bypass
                          </span>
                          <span className="font-mono text-base font-bold tabular-nums text-[#FF2A5F]">
                            0 pts
                          </span>
                        </div>
                        <p className="text-xs text-[#35D9FF] mt-1.5 leading-relaxed">
                          Wiring, Code, Math, Physics, Mazes, Switches &amp; Keypads allow retries. After <strong className="text-white">1 real try</strong>, you may click <strong className="text-white">Mark Incorrect</strong> to continue safely.
                        </p>
                      </div>
                    </div>

                    {/* 3-Tier Tie-Breaker Ranking Ladder */}
                    <div className="pb-6 border-b border-white/[0.08]">
                      <div className="font-mono text-xs font-semibold text-[#35D9FF] mb-3.5">
                        Official Ranking Order (Zero Hints · Server-Authoritative)
                      </div>
                      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                        {[
                          ['01', "#00F0FF", 'Highest Score (/100)', 'Verified station accuracy always beats raw speed.'],
                          ['02', "#00FF9D", 'Fastest Stopwatch', 'Shorter active logged-in time breaks score ties.'],
                          ['03', "#FFB800", 'Fewest Wrong Tries', 'Cleaner submission accuracy breaks identical ties.'],
                        ].map(([rank, color, title, desc]) => (
                          <li key={rank} className="space-y-1">
                            <div className="font-mono text-xs font-bold tabular-nums" style={{ color }}>
                              Priority {rank}
                            </div>
                            <div className="text-sm font-bold text-white">{title}</div>
                            <p className="text-xs text-[#35D9FF] leading-relaxed">{desc}</p>
                          </li>
                        ))}
                      </ol>
                    </div>

                    {/* Official Competition Evaluation Callout */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <Award className="w-5 h-5 text-[#00FF9D] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-sm font-bold text-white">
                            Official Server Record &amp; Final Standings
                          </div>
                          <p className="text-sm text-[#35D9FF] mt-0.5 leading-relaxed">
                            Your verified score, active stopwatch time, and submission accuracy are permanently recorded on the school server. Final standings are audited and announced by the Organizing Committee.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ===================== 03. FAIR PLAY ===================== */}
                {sectionIdx === 2 && (
                  <div className="space-y-6">
                    {/* Interactive 3-Strike Proctoring Escalation Selector */}
                    <div className="pb-6 border-b border-white/[0.08]">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="font-mono text-xs font-semibold text-[#35D9FF]">
                          Click each strike to inspect proctoring action
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#FF2A5F]">
                          Live Admin Monitor Active
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {PROCTOR_STRIKES.map((strike, idx) => {
                          const selected = idx === selectedStrikeIdx;
                          return (
                            <button
                              key={strike.id}
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setSelectedStrikeIdx(idx);
                              }}
                              className={`px-3.5 py-3 rounded-xl border text-left transition-all duration-200 ${
                                selected
                                  ? 'bg-[#020408] border-[#FF2A5F]/65 shadow-[0_0_24px_rgba(255,42,95,0.3)] -translate-y-0.5'
                                  : 'bg-white/[0.02] border-white/[0.08] hover:border-white/[0.2]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="font-mono text-xs font-bold tabular-nums"
                                  style={{ color: strike.tone }}
                                >
                                  {strike.code}
                                </span>
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: strike.tone }} />
                              </div>
                              <div className="text-sm font-bold text-white mt-1">{strike.label}</div>
                              <div className="text-xs text-[#35D9FF] mt-0.5">{strike.summary}</div>
                            </button>
                          );
                        })}
                      </div>

                      <p className="mt-4 pt-3.5 border-t border-white/[0.06] text-sm text-[#F5F8FC] leading-relaxed">
                        <strong style={{ color: activeStrike.tone }}>{activeStrike.code}:</strong>{' '}
                        {activeStrike.detail}
                      </p>
                    </div>

                    {/* 2x2 Clean Hairline Integrity Rules */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 md:divide-x md:divide-white/[0.08]">
                      <div className="space-y-4 text-sm">
                        <div className="pb-4 border-b border-white/[0.07]">
                          <div className="font-semibold text-white flex items-center gap-2">
                            <Timer className="w-4 h-4 text-[#00FF9D]" />
                            <span>Personal 3-Hour Battery &amp; Stopwatch</span>
                          </div>
                          <p className="text-[#35D9FF] mt-1 leading-relaxed">
                            Every student gets a full <strong className="text-white">180-minute personal reserve</strong> that runs strictly while signed in until <span className="font-mono text-white">Q100 + CS06</span>, and recharges at Gate-Breaker minigames. Opening Map or Journal never pauses it.
                          </p>
                        </div>
                        <div>
                          <div className="font-semibold text-white flex items-center gap-2">
                            <Film className="w-4 h-4 text-[#FFB800]" />
                            <span>10 Unskippable Story Cutscenes</span>
                          </div>
                          <p className="text-[#35D9FF] mt-1 leading-relaxed">
                            Wait for each chapter and mid-sector cutscene (<span className="font-mono text-white">CS01–CS06</span> &amp; <span className="font-mono text-white">CS01B–CS04B</span>) to finish, then click <strong className="text-white">OK</strong> to proceed cleanly.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-4 text-sm md:pl-8">
                        <div className="pb-4 border-b border-white/[0.07]">
                          <div className="font-semibold text-white flex items-center gap-2">
                            <MonitorCheck className="w-4 h-4 text-[#35D9FF]" />
                            <span>Mandatory Fullscreen &amp; Window Lock</span>
                          </div>
                          <p className="text-[#35D9FF] mt-1 leading-relaxed">
                            Never exit fullscreen, shrink the browser window, open new tabs, or launch DevTools during your competition session.
                          </p>
                        </div>
                        <div>
                          <div className="font-semibold text-white flex items-center gap-2">
                            <Lock className="w-4 h-4 text-[#00FF9D]" />
                            <span>Single Active Device &amp; Auto-Save</span>
                          </div>
                          <p className="text-[#35D9FF] mt-1 leading-relaxed">
                            One workstation per Competition ID. Every solved station is persisted immediately on the school server.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ===================== 04. CONTROLS ===================== */}
                {sectionIdx === 3 && (
                  <div className="space-y-6">
                    {/* Interactive Keycap Matrix (Click OR Press Keys Live!) */}
                    <div className="pb-6 border-b border-white/[0.08]">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <span className="font-mono text-xs font-semibold text-[#35D9FF]">
                          Click a row or press keys on your keyboard to test
                        </span>
                        <span className="font-mono text-xs text-[#35D9FF]">
                          {litKey ? `Key detected: ${litKey}` : 'Live Keycap Preview Ready'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {INTERACTIVE_CONTROLS.map((ctrl) => {
                          const isSelected = ctrl.id === activeControl.id;
                          return (
                            <button
                              key={ctrl.id}
                              type="button"
                              onClick={() => pulseControlKey(ctrl.id, ctrl.keys[0])}
                              className={`px-3.5 py-2.5 rounded-xl border text-left transition-all duration-200 flex items-center justify-between gap-3 ${
                                isSelected
                                  ? 'bg-[#070A11] border-[#00F0FF]/55 shadow-[0_0_22px_rgba(0,240,255,0.22)]'
                                  : 'bg-white/[0.02] border-white/[0.08] hover:border-white/[0.2]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 shrink-0">
                                {ctrl.keys.map((k) => (
                                  <kbd
                                    key={k}
                                    className={`chrono-kbd transition-all duration-150 ${
                                      litKey === k ? 'chrono-kbd-lit' : ''
                                    }`}
                                  >
                                    {k}
                                  </kbd>
                                ))}
                              </div>
                              <span className="text-xs sm:text-sm font-semibold text-[#F5F8FC] text-right truncate">
                                {ctrl.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-white/[0.06] text-sm text-[#35D9FF] leading-relaxed">
                        <strong className="text-white">{activeControl.label}:</strong>{' '}
                        {activeControl.detail}
                      </div>
                    </div>

                    {/* Clean Field Survival Notes */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 md:divide-x md:divide-white/[0.08] text-sm">
                      <div>
                        <div className="font-semibold text-white flex items-center gap-2">
                          <Flame className="w-4 h-4 text-[#FFB800]" />
                          <span>Streaks &amp; Overdrive Momentum</span>
                        </div>
                        <p className="text-[#35D9FF] mt-1 leading-relaxed">
                          Back-to-back solves trigger Overdrive visor visuals and energetic audio bursts — official scoring always remains strictly <strong className="text-white">+1 per station</strong>.
                        </p>
                      </div>

                      <div className="md:pl-8">
                        <div className="font-semibold text-white flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#00FF9D]" />
                          <span>Gate Minigames &amp; Floor Hazards</span>
                        </div>
                        <p className="text-[#35D9FF] mt-1 leading-relaxed">
                          Complete Gate-Breaker minigames between sectors to unlock elevators and recharge your personal System Battery. Dodging floor spikes and drones adds atmosphere without deducting points.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Chapter Navigation Bar */}
            <div className="px-6 sm:px-8 py-4 border-t border-white/[0.08] bg-[#020408]/95 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={goPrev}
                disabled={sectionIdx === 0}
                className="px-4 py-2.5 rounded-xl chrono-btn-ghost text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-35 disabled:pointer-events-none"
              >
                <ChevronLeft className="w-4 h-4 text-[#35D9FF]" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-3 font-mono text-xs text-[#35D9FF]">
                <span className="tabular-nums">
                  {current.num} / 0{totalSections}
                </span>
                <span aria-hidden="true" className="text-[#0E131E]">·</span>
                <div className="flex items-center gap-1.5">
                  {RULE_BOOK_SECTIONS.map((sec, i) => (
                    <button
                      key={sec.id}
                      type="button"
                      aria-label={`Jump to ${sec.tab}`}
                      onClick={() => jumpToSection(i)}
                      className={`h-2 rounded-full transition-all duration-200 ${
                        i === sectionIdx ? 'w-7 bg-[#00F0FF]' : 'w-2 bg-white/20 hover:bg-white/45'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {sectionIdx < totalSections - 1 ? (
                  <button
                    type="button"
                    onMouseEnter={() => soundEngine.playMenuHover()}
                    onClick={goNext}
                    className="group px-4 py-2.5 rounded-xl chrono-btn-primary text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <span>Next: {RULE_BOOK_SECTIONS[sectionIdx + 1].tab}</span>
                    <ChevronRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                ) : screen === 'TITLE' && !bootstrap ? (
                  <button
                    type="button"
                    onMouseEnter={() => soundEngine.playMenuHover()}
                    onClick={() => {
                      soundEngine.unlockNow();
                      soundEngine.playMenuConfirm();
                      onClose();
                      setScreen('LOGIN');
                    }}
                    className="group btn-sheen-container px-5 py-2.5 rounded-xl chrono-btn-primary font-display text-xs sm:text-sm font-bold tracking-wider uppercase inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>Operator Login</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onClose();
                    }}
                    className="px-5 py-2.5 rounded-xl chrono-btn-primary text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
                  >
                    Done Reading
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * CONTROLS, RULES & SETTINGS MODALS (Physical Keycaps + Precision Audio Sliders)
 * ========================================================================== */
export function UtilityModals() {
  const controlsOpen = useGameStore((s) => s.controlsOpen);
  const rulesOpen = useGameStore((s) => s.rulesOpen);
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const accessibilityOpen = useGameStore((s) => s.accessibilityOpen);
  const setControlsOpen = useGameStore((s) => s.setControlsOpen);
  const setRulesOpen = useGameStore((s) => s.setRulesOpen);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const setAccessibilityOpen = useGameStore((s) => s.setAccessibilityOpen);
  const bootstrap = useGameStore((s) => s.bootstrap);
  const logout = useGameStore((s) => s.logout);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!settingsOpen && !accessibilityOpen) {
      setConfirmSignOut(false);
      setSigningOut(false);
    }
  }, [settingsOpen, accessibilityOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    await logout();
    setSigningOut(false);
    setConfirmSignOut(false);
  };

  return (
    <>
      {rulesOpen && <CompetitionRulesModal onClose={() => setRulesOpen(false)} />}

      {controlsOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#020408]/86 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setControlsOpen(false)}
        >
          <div
            className="w-full max-w-lg chrono-glass rounded-2xl overflow-hidden modal-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D]/65 to-transparent" />
            <div className="p-7 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Keyboard className="w-6 h-6 text-[#35D9FF]" />
                  <h2 className="font-display text-2xl font-bold text-[#F5F8FC]">Game Controls</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setControlsOpen(false)}
                  className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#F5F8FC] hover:bg-white/[0.06] transition-colors"
                  aria-label="Close controls"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="divide-y divide-white/[0.07] text-sm sm:text-base">
                {(
                  [
                    [['W', 'A', 'S', 'D'], 'Move Across Facility'],
                    [['↑', '↓', '←', '→'], 'Alternative Directional Movement'],
                    [['Click / Hold'], 'Steer / Swipe Keycard / Move Shield'],
                    [['E', 'Space'], 'Open Station, Elevator or Lock Phase'],
                    [['Enter'], 'Submit Answer Inside Puzzle Console'],
                    [['Shift'], 'Walk Faster (Sprint)'],
                    [['M'], 'Open / Close Full Sector Map'],
                    [['J'], 'Open / Close Evidence Journal'],
                    [['D', 'F', 'J', 'K'], 'Rhythm Synchronization Keys'],
                    [['Esc'], 'Open Settings'],
                  ] as const
                ).map(([keys, desc]) => (
                  <div key={desc} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-1.5 shrink-0">
                      {keys.map((k) => (
                        <kbd key={k} className="chrono-kbd">
                          {k}
                        </kbd>
                      ))}
                    </div>
                    <span className="text-[#F5F8FC] text-right text-sm">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {(settingsOpen || accessibilityOpen) && (
        <div
          className="fixed inset-0 z-50 bg-[#020408]/86 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            setSettingsOpen(false);
            setAccessibilityOpen(false);
          }}
        >
          <div
            className="w-full max-w-xl chrono-glass rounded-2xl overflow-hidden max-h-[92vh] flex flex-col modal-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D]/65 to-transparent shrink-0" />
            <div className="p-7 space-y-6 overflow-y-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Volume2 className="w-6 h-6 text-[#35D9FF]" />
                  <h2 className="font-display text-2xl font-bold text-[#F5F8FC]">Audio &amp; Session Settings</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setAccessibilityOpen(false);
                  }}
                  className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#F5F8FC] hover:bg-white/[0.06] transition-colors"
                  aria-label="Close settings"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Locked High-Quality Display Status */}
              <div className="rounded-xl chrono-glass-well px-4 py-3.5 flex items-center gap-3 text-sm text-[#F5F8FC]">
                <MonitorCheck className="w-5 h-5 text-[#35D9FF] shrink-0" />
                <span>
                  Display automatically locked to <strong className="text-white">High Visual Detail</strong> and{' '}
                  <strong className="text-white">Full Contrast</strong>.
                </span>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block text-sm font-semibold text-[#F5F8FC]">
                    <div className="flex items-center justify-between mb-2">
                      <span>Master</span>
                      <span className="font-mono text-xs text-[#35D9FF] tabular-nums">
                        {Math.round(settings.masterVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.masterVolume}
                      onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })}
                      className="w-full chrono-slider"
                    />
                  </label>
                  <label className="block text-sm font-semibold text-[#F5F8FC]">
                    <div className="flex items-center justify-between mb-2">
                      <span>Music / BGM</span>
                      <span className="font-mono text-xs text-[#35D9FF] tabular-nums">
                        {Math.round(settings.musicVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.musicVolume}
                      onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
                      className="w-full chrono-slider"
                    />
                  </label>
                  <label className="block text-sm font-semibold text-[#F5F8FC]">
                    <div className="flex items-center justify-between mb-2">
                      <span>SFX</span>
                      <span className="font-mono text-xs text-[#35D9FF] tabular-nums">
                        {Math.round(settings.sfxVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.sfxVolume}
                      onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
                      className="w-full chrono-slider"
                    />
                  </label>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-[#F5F8FC]">Dialogue Voice Effects</div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#35D9FF]">
                      Indian Accent · Humanized
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#020408] border border-white/[0.08]">
                    {(
                      [
                        ['NATURAL', 'Natural (IN)'],
                        ['COMMS', 'Sci-Fi Comms'],
                        ['OFF', 'Off'],
                      ] as const
                    ).map(([mode, label]) => {
                      const active = settings.voiceMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            updateSettings({ voiceMode: mode });
                          }}
                          className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                            active
                              ? 'bg-[#00F0FF] text-[#020408] shadow-[0_0_22px_rgba(0,240,255,0.22)]'
                              : 'text-[#B8C4D4] hover:text-[#F5F8FC]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  {settings.voiceMode !== 'OFF' && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlockNow();
                          const name = useGameStore.getState().bootstrap?.student.fullName;
                          soundEngine.speakDialogue(
                            personalizeDialogue(
                              'Hello Operator! I am Temi, ready to guide you through the lab.',
                              name,
                            ),
                            'TEMI',
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#00F0FF]/35 hover:border-[#00F0FF] text-xs font-semibold text-[#35D9FF] transition-colors"
                      >
                        Test TEMI (Female)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlockNow();
                          const name = useGameStore.getState().bootstrap?.student.fullName;
                          soundEngine.speakDialogue(
                            personalizeDialogue(
                              'Welcome back, Operator. Let us see if you can unlock the truth.',
                              name,
                            ),
                            'ECHO',
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#020408] border border-[#FF2A5F]/35 hover:border-[#FF2A5F] text-xs font-semibold text-[#FF2A5F] transition-colors"
                      >
                        Test ECHO (Male)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlockNow();
                          soundEngine.speakDialogue(
                            'Deep underground, inside the Chronosphere Lab, the backup power engines slowly start up.',
                            'NARRATOR',
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#070A11] border border-amber-400/35 hover:border-amber-400 text-xs font-semibold text-amber-300 transition-colors"
                      >
                        Test Narrator (Male)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlockNow();
                          soundEngine.speakDialogue(
                            'Trust the facts, not the alarms. Project Zero was built to find the sharpest minds.',
                            'MIRA',
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#070A11] border border-[#00F0FF]/35 hover:border-[#00F0FF] text-xs font-semibold text-[#35D9FF] transition-colors"
                      >
                        Test Dr. Mira (Female)
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#F5F8FC]">
                    <div className="flex items-center justify-between mb-2">
                      <span>Rhythm Audio Latency Offset</span>
                      <span className="font-mono text-xs text-[#35D9FF] tabular-nums">
                        {settings.audioLatencyOffsetMs > 0 ? `+${settings.audioLatencyOffsetMs}` : settings.audioLatencyOffsetMs} ms
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-150}
                      max={150}
                      step={10}
                      value={settings.audioLatencyOffsetMs}
                      onChange={(e) => updateSettings({ audioLatencyOffsetMs: Number(e.target.value) })}
                      className="w-full chrono-slider"
                    />
                  </label>
                </div>

                {/* Graphics Quality Preset Selector (Low / Balanced / High) */}
                <div className="pt-4 border-t-2 border-[#212B3B] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#F5F8FC]">Graphics Quality Preset</span>
                    <span className="font-mono text-xs font-bold text-[#FFB800]">{settings.graphicsPreset}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['LOW', 'BALANCED', 'HIGH'] as const).map((preset) => {
                      const selected = settings.graphicsPreset === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            updateSettings({ graphicsPreset: preset });
                          }}
                          className={`py-2 px-3 rounded-md font-mono text-xs font-bold uppercase tracking-wider border-2 transition-colors ${
                            selected
                              ? 'bg-[#00F0FF] border-[#00F0FF] text-[#020408] shadow-[0_0_20px_rgba(0,240,255,0.35)]'
                              : 'bg-[#020408] border-[#212B3B] text-[#B8C4D4] hover:text-[#F5F8FC] hover:border-[#00F0FF]'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Tactile Toggle Switches */}
                <div className="space-y-2 pt-4 border-t-2 border-[#212B3B]">
                  {(
                    [
                      ['highContrast', 'High-Contrast Mode (WCAG AA+)'],
                      ['largeText', 'Large Readable Text'],
                      ['reducedMotion', 'Reduced Motion Animations'],
                      ['captionsEnabled', 'Subtitles & Narrative Captions'],
                    ] as const
                  ).map(([key, label]) => {
                    const active = Boolean(settings[key]);
                    return (
                      <button
                        key={key}
                        type="button"
                        role="switch"
                        aria-checked={active}
                        onClick={() => {
                          soundEngine.playUiClick();
                          updateSettings({ [key]: !active });
                        }}
                        className="w-full flex items-center justify-between text-base font-medium text-[#F5F8FC] py-2 px-1 rounded-md hover:bg-[#0E131E]/60 transition-colors text-left"
                      >
                        <span>{label}</span>
                        <span
                          className={`relative inline-flex h-6 w-11 items-center rounded-sm border-2 transition-colors ${
                            active
                              ? 'bg-[#00F0FF]/30 border-[#00F0FF]'
                              : 'bg-[#020408] border-[#212B3B]'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-xs transition-transform ${
                              active
                                ? 'translate-x-5 bg-[#FFB800]'
                                : 'translate-x-1 bg-[#B8C4D4]'
                            }`}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="text-xs sm:text-sm text-[#B8C4D4]">
                Note: Opening Settings does not pause the official server stopwatch.
              </div>

              {bootstrap && (
                <div className="pt-5 border-t border-white/[0.08] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[#F5F8FC]">Session Account</div>
                      <div className="text-xs sm:text-sm text-[#35D9FF]">
                        Signed in as{' '}
                        <span className="font-mono font-bold text-[#35D9FF]">{bootstrap.student.competitionId}</span> ·
                        Progress is saved on the server.
                      </div>
                    </div>
                    {!confirmSignOut && (
                      <button
                        type="button"
                        onClick={() => setConfirmSignOut(true)}
                        className="px-4 py-2.5 rounded-xl bg-[#FF2A5F]/14 border border-[#FF2A5F]/75 hover:bg-[#FF2A5F]/24 text-[#F5F8FC] text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    )}
                  </div>

                  {confirmSignOut && (
                    <div className="rounded-xl bg-[#FF2A5F]/14 border border-[#FF2A5F]/85 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-sm text-[#F5F8FC]">
                        Sign out and return to the Title Screen? Your progress remains saved, and your personal stopwatch will pause until you sign back in.
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmSignOut(false)}
                          disabled={signingOut}
                          className="px-4 py-2 rounded-lg chrono-btn-ghost text-[#F5F8FC] text-sm font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSignOut}
                          disabled={signingOut}
                          className="px-4 py-2 rounded-lg bg-[#FF2A5F] hover:bg-[#FF2A5F] text-[#F5F8FC] text-sm font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>{signingOut ? 'Signing Out…' : 'Confirm Sign Out'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
