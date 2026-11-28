import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Film,
  KeyRound,
  Keyboard,
  Layers,
  LogOut,
  Map as MapIcon,
  Maximize2,
  MonitorCheck,
  Radio,
  Search,
  Settings,
  ShieldAlert,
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
import { CutscenePlayer } from '../cutscene/CutscenePlayer.tsx';
import { TOTAL_CHALLENGES, type SectorId } from '../../shared/types.ts';
import { TEMI_EXPRESSIONS, type TemiMood } from '../../shared/temiExpressions.ts';
import { createEchoIntercept, type EchoInterceptMessage } from '../../shared/echoReactions.ts';
import { EchoLiveAvatar, TemiLiveAvatar } from './TemiLiveAvatar.tsx';
import { formatDurationMs } from './TitleAndAuthScreens.tsx';
import { SystemBatteryIndicator, computePersonalTimerTelemetry, type PersonalTimerTelemetry } from './SystemBatteryIndicator.tsx';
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
  const lastVfxEvent = useGameStore((s) => s.lastVfxEvent);
  const toastBanner = useGameStore((s) => s.toastBanner);

  const openChallenge = useGameStore((s) => s.openChallenge);
  const saveCheckpoint = useGameStore((s) => s.saveCheckpoint);
  const advanceChapter = useGameStore((s) => s.advanceChapter);
  const setJournalOpen = useGameStore((s) => s.setJournalOpen);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);

  const [nearbyPrompt, setNearbyPrompt] = useState<string | null>(null);
  const [fullMapOpen, setFullMapOpen] = useState(false);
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

  const progress = bootstrap?.progress;
  const activeSectorId: SectorId = progress?.currentSector || 'SECTOR_1_ENGINEERING';
  const sectorMap = WORLD_MAPS[activeSectorId];
  const activeCutsceneId = progress?.activeCutsceneId || null;

  const triggerEchoMessage = useCallback(
    (kind: Parameters<typeof createEchoIntercept>[0], chapterNum?: number) => {
      const msg = createEchoIntercept(kind, chapterNum);
      setEchoIntercept({ ...msg, expiresAt: Date.now() + 5600 });
      soundEngine.playEchoCue();
      soundEngine.speakDialogue(msg.line, 'ECHO');
    },
    []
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
      const t = window.setTimeout(() => {
        triggerEchoMessage('SECTOR_ENTER', sectorMap.chapterNumber);
      }, 1100);
      return () => clearTimeout(t);
    }
  }, [activeCutsceneId, activeSectorId, sectorMap.chapterNumber, triggerEchoMessage]);

  // Trigger ECHO chamber scan intercept when student crosses into a new chamber
  useEffect(() => {
    if (activeCutsceneId || !livePos.roomId) return;
    if (prevRoomRef.current && prevRoomRef.current !== livePos.roomId) {
      triggerEchoMessage('ROOM_ENTER');
    }
    prevRoomRef.current = livePos.roomId;
  }, [activeCutsceneId, livePos.roomId, triggerEchoMessage]);

  // Keyboard shortcuts: 'M' toggles Full Sector Map, 'J' toggles Evidence Journal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeChallenge || activeCutsceneId) return;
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
  }, [activeChallenge, activeCutsceneId, fullMapOpen, setJournalOpen]);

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
    bootstrap?.progress.completedGameAt,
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
  let activeTemiMood: TemiMood = 'CALM';
  let activeTemiLine = CHAPTER_OBJECTIVES[sectorMap.chapterNumber];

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
      graphicsPreset: 'HIGH' as const,
      inputLocked: Boolean(activeChallenge || activeCutsceneId || fullMapOpen),
      lastVfxEvent,
      temiMood: activeTemiMood,
    }),
    [
      activeChallenge,
      activeCutsceneId,
      activeTemiMood,
      fullMapOpen,
      lastVfxEvent,
      progress?.challengeOutcomes,
      progress?.completedChallenges,
      progress?.completedChapters,
      progress?.completedObstacles,
      progress?.posX,
      progress?.posY,
      sectorMap,
    ]
  );

  const handleInteractChallenge = useCallback((cid: string) => openChallenge(cid), [openChallenge]);
  const handleUseElevator = useCallback((targetChapter: number) => advanceChapter(targetChapter), [advanceChapter]);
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
  for (let ch = 2; ch <= 5; ch++) {
    if (progress.completedChapters.includes(ch - 1)) unlockedChapters.push(ch);
  }

  const sectorProgressPct = Math.round((sectorSolvedCount / Math.max(1, sectorMap.interactables.length)) * 100);
  const completedCount = progress.completedChallenges.length;
  const correctCount = progress.correctChallenges.length;
  const incorrectCount = progress.incorrectChallenges.length;
  const remainingCount = Math.max(0, TOTAL_CHALLENGES - completedCount);
  const overallProgressPct = Math.round((completedCount / TOTAL_CHALLENGES) * 100);
  const temiVisual = TEMI_EXPRESSIONS[activeTemiMood];
  const nextOpenStation = sectorMap.interactables.find((n) => !progress.completedChallenges.includes(n.challengeId));
  const activeRoom = sectorMap.rooms.find((r) => r.id === livePos.roomId);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#000000] select-none">
      {/* Phaser 3 2.5D Sculpted Non-Cube Facility World */}
      <PhaserFacilityView
        dynamicState={dynamicState}
        callbacks={{
          onInteractChallenge: handleInteractChallenge,
          onUseElevator: handleUseElevator,
          onCheckpoint: handleCheckpoint,
          onOpenSettings: handleOpenSettings,
          onNearbyPromptChange: setNearbyPrompt,
          onPlayerPositionChange: handlePositionChange,
        }}
      />

      {/* Top Aerospace Obsidian Command Bar */}
      <header className="absolute top-0 inset-x-0 z-20 px-3 xl:px-4 pt-2.5 pb-3 flex items-center justify-between gap-2 xl:gap-3 bg-gradient-to-b from-[#020408]/95 via-[#020408]/60 to-transparent pointer-events-none">
        {/* Sector & Operator Identity */}
        <div className="pointer-events-auto relative min-w-0 max-w-[235px] xl:max-w-[355px] flex items-center gap-3 chrono-glass rounded-xl px-3.5 py-2 overflow-hidden">
          <div className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-[#00F0FF]/80 via-[#00F0FF]/25 to-transparent" />
          <div className="min-w-0">
            <div className="font-mono text-xs font-bold text-[#00F0FF] tracking-wide flex items-center gap-1.5 truncate">
              <span className="shrink-0">CH 0{sectorMap.chapterNumber}</span>
              <span className="text-[#4B5B73] shrink-0">·</span>
              <span className="truncate">{sectorMap.title}</span>
              {activeRoom && (
                <>
                  <span className="text-[#4B5B73] hidden xl:inline shrink-0">·</span>
                  <span className="text-[#C8D4E6] font-medium hidden xl:inline truncate">{activeRoom.name}</span>
                </>
              )}
            </div>
            <div className="text-sm font-semibold text-[#F5F8FC] mt-0.5 flex items-center gap-2 truncate">
              <span className="truncate whitespace-nowrap">
                {bootstrap.student.fullName}
                <span className="text-[#4B5B73] mx-1.5">·</span>
                <span className="font-mono text-xs text-[#94A5BD]">{bootstrap.student.competitionId}</span>
              </span>
              <span className="lg:hidden font-mono text-xs font-bold text-[#00F0FF] tabular-nums shrink-0">
                · {completedCount}/{TOTAL_CHALLENGES}
              </span>
            </div>
          </div>

          {unlockedChapters.length > 1 && (
            <div className="hidden 2xl:flex items-center gap-1.5 pl-3 border-l border-white/[0.09] shrink-0">
              {unlockedChapters.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => advanceChapter(ch)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all whitespace-nowrap shrink-0 ${
                    SECTOR_BY_CHAPTER[ch] === activeSectorId
                      ? 'bg-[#00F0FF] text-[#02070C] shadow-[0_0_16px_rgba(0,240,255,0.38)]'
                      : 'bg-white/[0.04] border border-white/[0.1] text-[#B8C4D4] hover:text-[#FFFFFF] hover:border-[#00F0FF]'
                  }`}
                >
                  S0{ch}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Center Per-User STOPWATCH + Live Score + System Battery Telemetry */}
        <div
          className={`relative pointer-events-auto shrink-0 px-4 xl:px-5 py-2 rounded-xl chrono-glass text-[#FFFFFF] flex items-center gap-3.5 xl:gap-5 transition-colors overflow-hidden ${
            timerTelemetry.isLowWarning
              ? '!border-[#FF2A5F]/80 shadow-[0_0_32px_rgba(255,42,95,0.22)]'
              : timerTelemetry.level === 'CAUTION'
                ? '!border-[#FFB800]/55'
                : ''
          }`}
        >
          <div
            className={`pointer-events-none absolute top-0 inset-x-0 h-[1.5px] ${
              timerTelemetry.isLowWarning
                ? 'bg-gradient-to-r from-transparent via-[#FF2A5F] to-transparent'
                : timerTelemetry.level === 'CAUTION'
                  ? 'bg-gradient-to-r from-transparent via-[#FFB800]/80 to-transparent'
                  : 'bg-gradient-to-r from-transparent via-[#00F0FF]/85 to-transparent'
            }`}
          />
          <div className="text-center" title="Your personal mission stopwatch (tracked separately for each operator)">
            <div className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#00F0FF] flex items-center justify-center gap-1 whitespace-nowrap">
              <Timer className="w-3 h-3" /> MY STOPWATCH
            </div>
            <div className="font-mono text-xl xl:text-2xl font-extrabold tabular-nums leading-tight tracking-tight text-[#FFFFFF]">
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
          </div>

          <div className="h-8 w-px bg-white/[0.09]" />

          <SystemBatteryIndicator telemetry={timerTelemetry} />
        </div>

        {/* Right Command Actions */}
        <div className="pointer-events-auto flex items-center gap-2">
          {connectionState !== 'CONNECTED' && (
            <div className="px-3 py-2.5 rounded-xl bg-[#FF2A5F]/20 border border-[#FF2A5F] text-xs font-bold text-[#FFE8EE] flex items-center gap-1.5 backdrop-blur-xl">
              <WifiOff className="w-4 h-4" />
              <span>Syncing</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playMapToggle();
              setFullMapOpen(true);
            }}
            className="px-3.5 py-2.5 rounded-xl chrono-btn-ghost text-sm font-semibold text-[#FFFFFF] flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <MapIcon className="w-4 h-4 text-[#00F0FF]" />
            <span className="hidden md:inline">Map</span>
            <span className="hidden xl:inline font-mono text-[10px] text-[#7E92AE]">M</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setJournalOpen(true);
            }}
            className="px-3.5 py-2.5 rounded-xl chrono-btn-ghost text-sm font-semibold text-[#FFFFFF] flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4 text-[#00F0FF]" />
            <span>Journal ({progress.evidenceInventory.length})</span>
            <span className="hidden xl:inline font-mono text-[10px] text-[#7E92AE]">J</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setSettingsOpen(true);
            }}
            className="px-3.5 py-2.5 rounded-xl chrono-btn-ghost text-sm font-semibold text-[#FFFFFF] flex items-center gap-2 whitespace-nowrap shrink-0"
            aria-label="Open Settings"
          >
            <Settings className="w-4 h-4 text-[#00F0FF]" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* Live Non-Blocking ECHO Intercept Transmission with Realistic Portrait (Top-Right under Header) */}
      {echoIntercept && !activeCutsceneId && !fullMapOpen && (
        <div
          key={echoIntercept.id}
          className="absolute top-[74px] right-4 z-30 w-80 sm:w-96 chrono-glass !border-[#FF2A5F]/75 rounded-xl p-3.5 flex items-center gap-3.5 shadow-[0_20px_54px_rgba(255,42,95,0.28)] hud-slide-in pointer-events-none overflow-hidden"
          role="status"
          aria-live="polite"
        >
          <div className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-[#FF2A5F] via-[#FF7A9A]/60 to-transparent" />
          <EchoLiveAvatar size="md" speaking glitch />
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[11px] font-bold tracking-[0.16em] text-[#FF4D79] flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{echoIntercept.tag}</span>
            </div>
            <p className="text-sm text-[#FFF0F4] leading-snug mt-1 font-medium">&ldquo;{echoIntercept.line}&rdquo;</p>
          </div>
        </div>
      )}

      {/* Environmental Toast Banner */}
      {toastBanner && (
        <div className="absolute top-[76px] left-1/2 -translate-x-1/2 z-30 px-5 py-2.5 rounded-xl chrono-glass !border-[#00F0FF]/75 text-sm font-semibold text-[#FFFFFF] shadow-[0_16px_46px_rgba(0,0,0,0.92)] modal-pop-in">
          {toastBanner}
        </div>
      )}

      {/* Floating Proximity Interaction Prompt */}
      {nearbyPrompt && !activeChallenge && !activeCutsceneId && !fullMapOpen && (
        <div className="absolute bottom-[98px] left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl chrono-glass !border-[#00F0FF]/85 text-sm font-mono font-bold text-[#FFFFFF] shadow-[0_0_32px_rgba(0,240,255,0.28)] whitespace-nowrap flex items-center gap-2.5 modal-pop-in">
          <kbd className="chrono-kbd !text-[#00F0FF] !border-[#00F0FF]/50">E</kbd>
          <span>{nearbyPrompt}</span>
        </div>
      )}

      {/* Real-Time 100-Question Mission Progress Matrix (Bottom-Center Dock so Upper Playfield Stays Wide Open) */}
      <section
        aria-label="Mission Progress"
        className="hidden lg:block absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(36vw,480px)] pointer-events-auto"
      >
        <div className="relative chrono-glass rounded-xl px-3.5 py-2.5 space-y-1.5 overflow-hidden">
          <div className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#00F0FF]/65 to-transparent" />
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold tracking-wide text-[#FFFFFF]">
                Mission Progress
              </span>
              <span className="font-mono font-bold text-[#00F0FF] tabular-nums">
                {completedCount}/{TOTAL_CHALLENGES}
              </span>
              <span className="font-mono text-[#8B97AB] tabular-nums">
                ({overallProgressPct}%)
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-[#9BA8BC]">
              <span className="text-[#00FF9D]">{correctCount} OK</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FFB800]">{incorrectCount} Err</span>
              <span aria-hidden="true">·</span>
              <span>{remainingCount} Left</span>
            </div>
          </div>

          {/* 5-Sector × 20-Station Live 100-Cell Matrix */}
          <div
            className="grid grid-cols-5 gap-1.5"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={TOTAL_CHALLENGES}
            aria-valuenow={completedCount}
            aria-label={`${completedCount} of ${TOTAL_CHALLENGES} questions completed`}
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

                      let cellColor = 'bg-[#171E2B]';
                      let statusLabel = 'Pending';
                      if (outcome === 'CORRECT' || (done && outcome !== 'INCORRECT')) {
                        cellColor = 'bg-[#00FF9D] shadow-[0_0_6px_rgba(0,255,157,0.45)]';
                        statusLabel = 'Correct';
                      } else if (outcome === 'INCORRECT') {
                        cellColor = 'bg-[#FFB800]';
                        statusLabel = 'Incorrect';
                      } else if (isNext) {
                        cellColor = 'bg-[#00F0FF] shadow-[0_0_8px_rgba(0,240,255,0.85)]';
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
                    <span className={isActiveSector ? 'text-[#00F0FF] font-bold' : 'text-[#6D7E96]'}>
                      S0{sectorNum}
                    </span>
                    <span className="text-[#6D7E96]">
                      {startIdx}–{startIdx + 19}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom-Left Expressive Realistic TEMI Companion Dock */}
      <div
        className={`absolute bottom-4 left-4 z-20 max-w-sm chrono-glass ${temiVisual.borderClass} ${temiVisual.glowShadow} rounded-xl p-3 flex items-center gap-3.5 transition-all duration-300 overflow-hidden`}
      >
        <div
          className={`pointer-events-none absolute top-0 inset-x-0 h-[1.5px] ${
            activeTemiMood === 'HAPPY'
              ? 'bg-gradient-to-r from-[#00FF9D] via-[#00FF9D]/40 to-transparent'
              : activeTemiMood === 'ALERT'
                ? 'bg-gradient-to-r from-[#FF2A5F] via-[#FF2A5F]/40 to-transparent'
                : activeTemiMood === 'THINKING'
                  ? 'bg-gradient-to-r from-[#C4B5FD] via-[#C4B5FD]/40 to-transparent'
                  : 'bg-gradient-to-r from-[#00F0FF] via-[#00F0FF]/40 to-transparent'
          }`}
        />
        <TemiLiveAvatar mood={activeTemiMood} size="md" speaking={Boolean(temiReaction)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className={`font-mono text-xs font-bold tracking-wider ${temiVisual.accentTextClass}`}>
              {temiVisual.label}
            </span>
            <span className="font-mono text-xs font-bold text-[#DCEBFF] tabular-nums">
              SECTOR {sectorSolvedCount}/{sectorMap.interactables.length}
            </span>
          </div>
          <p className="text-sm text-[#F5F8FC] leading-snug mt-1">{activeTemiLine}</p>
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <div className="flex-1 h-1.5 bg-[#020408] rounded-full overflow-hidden border border-white/[0.08]">
              <div
                className={`h-full transition-all duration-300 ${
                  activeTemiMood === 'HAPPY'
                    ? 'bg-[#00FF9D] shadow-[0_0_10px_rgba(0,255,157,0.65)]'
                    : activeTemiMood === 'ALERT'
                      ? 'bg-[#FF2A5F]'
                      : activeTemiMood === 'THINKING'
                        ? 'bg-[#C4B5FD]'
                        : 'bg-[#00F0FF] shadow-[0_0_10px_rgba(0,240,255,0.65)]'
                }`}
                style={{ width: `${sectorProgressPct}%` }}
              />
            </div>
            {nextOpenStation && !sectorComplete && (
              <span className="font-mono text-[11px] font-bold text-[#00F0FF] whitespace-nowrap">
                NEXT: {nextOpenStation.challengeId}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom-Right Architectural Chamfered Sector Radar */}
      <div className="absolute bottom-4 right-4 z-20 w-64 chrono-glass rounded-xl p-3 hidden sm:block overflow-hidden">
        <div className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-l from-[#00F0FF]/80 via-[#00F0FF]/25 to-transparent" />
        <div className="flex items-center justify-between text-xs font-mono font-semibold text-[#B8C4D4] mb-1.5">
          <span className="flex items-center gap-1.5 text-[#00F0FF]">
            <Compass className="w-3.5 h-3.5" /> SECTOR RADAR
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playMapToggle();
              setFullMapOpen(true);
            }}
            className="inline-flex items-center gap-1 text-[11px] text-[#F5F8FC] hover:text-[#00F0FF] transition-colors"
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
          <svg viewBox={`0 0 ${sectorMap.width} ${sectorMap.height}`} className="w-full h-32 bg-[#000000]">
            {/* Chamfered Octagonal Rooms */}
            {sectorMap.rooms.map((room, idx) => {
              const discovered = progress.discoveredRooms.includes(room.id) || room.id === livePos.roomId;
              const isCurrent = room.id === livePos.roomId;
              return (
                <g key={room.id}>
                  <polygon
                    points={chamferPoints(room.x, room.y, room.width, room.height, 42)}
                    fill={isCurrent ? '#172E54' : discovered ? '#0E1C36' : '#081020'}
                    stroke={isCurrent ? '#3CE0FF' : discovered ? '#34588A' : '#1B2B47'}
                    strokeWidth={isCurrent ? '16' : '10'}
                  />
                  <text
                    x={room.x + 48}
                    y={room.y + 76}
                    fill={discovered ? '#9CC4F0' : '#3E557A'}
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
              stroke="#3CE0FF"
              strokeOpacity="0.34"
              strokeWidth="18"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Bulkhead Doors */}
            {sectorMap.doors.map((door) => {
              const open = progress.completedObstacles.includes(door.unlockAfterObstacle);
              return (
                <rect
                  key={door.id}
                  x={door.x}
                  y={door.y}
                  width={door.width}
                  height={door.height}
                  rx="14"
                  fill={open ? '#4ADE80' : '#FF4D73'}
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
                    ? '#4ADE80'
                    : '#FF4D73'
                }
                opacity="0.88"
              />
            )}

            {/* Station Nodes */}
            {sectorMap.interactables.map((node) => {
              const outcome = progress.challengeOutcomes?.[node.challengeId];
              const isNext = nextOpenStation?.challengeId === node.challengeId;
              const fill =
                outcome === 'CORRECT' ? '#4ADE80' : outcome === 'INCORRECT' ? '#FCD34D' : isNext ? '#3CE0FF' : '#C4B5FD';
              return (
                <g key={node.challengeId}>
                  {isNext && <circle cx={node.x} cy={node.y} r="44" fill="none" stroke="#3CE0FF" strokeWidth="10" />}
                  <circle cx={node.x} cy={node.y} r={isNext ? '28' : '22'} fill={fill} opacity="0.96" />
                </g>
              );
            })}

            {/* Operator Live Position */}
            <circle cx={livePos.x} cy={livePos.y} r="40" fill="#FFFFFF" stroke="#3CE0FF" strokeWidth="16" />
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
          <span className="text-[#4ADE80]">● Correct</span>
          <span className="text-[#FCD34D]">● Incorrect</span>
          <span className="text-[#3CE0FF]">◎ Next</span>
          <span className="text-[#C4B5FD]">● Open</span>
        </div>
      </div>

      {/* Interactive Full Sector Blueprint Map Overlay */}
      {fullMapOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#020408]/88 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Full Sector Blueprint Map"
        >
          <div className="w-full max-w-5xl max-h-[92vh] chrono-glass rounded-2xl overflow-hidden flex flex-col modal-pop-in">
            <div className="h-[2px] w-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D]/65 to-transparent" />
            <div className="px-6 py-4 bg-[#03050A]/90 border-b border-white/[0.08] flex items-center justify-between gap-4">
              <div>
                <div className="font-mono text-xs font-bold tracking-[0.22em] text-[#00F0FF]">
                  CHAPTER 0{sectorMap.chapterNumber} · FACILITY BLUEPRINT MAP · {completedCount}/{TOTAL_CHALLENGES} TOTAL
                </div>
                <h2 className="font-display text-2xl font-bold text-[#FFFFFF] mt-0.5">
                  {sectorMap.title} ({sectorSolvedCount}/{sectorMap.interactables.length} Stations)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFullMapOpen(false)}
                className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#FFFFFF] hover:bg-[#11151E]"
                aria-label="Close sector map"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Detailed Architectural Chamfered SVG Map */}
              <div className="lg:col-span-8 space-y-3">
                <div className="rounded-xl overflow-hidden border border-[#222936] bg-[#000000] p-2">
                  <svg viewBox={`0 0 ${sectorMap.width} ${sectorMap.height}`} className="w-full h-auto">
                    {sectorMap.rooms.map((room, idx) => {
                      const isCurrent = room.id === livePos.roomId;
                      const roomNodes = sectorMap.interactables.filter((n) => n.roomId === room.id);
                      const roomDone = roomNodes.filter((n) => progress.completedChallenges.includes(n.challengeId)).length;
                      return (
                        <g key={room.id}>
                          <polygon
                            points={chamferPoints(room.x, room.y, room.width, room.height, 36)}
                            fill={isCurrent ? '#172E54' : '#0D1A32'}
                            stroke={isCurrent ? '#3CE0FF' : '#314F80'}
                            strokeWidth={isCurrent ? '10' : '6'}
                          />
                          <text
                            x={room.x + 42}
                            y={room.y + 46}
                            fill="#FFFFFF"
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
                      stroke="#3CE0FF"
                      strokeOpacity="0.45"
                      strokeWidth="14"
                      strokeDasharray="24 14"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Doors */}
                    {sectorMap.doors.map((door) => {
                      const open = progress.completedObstacles.includes(door.unlockAfterObstacle);
                      return (
                        <g key={door.id}>
                          <rect
                            x={door.x}
                            y={door.y}
                            width={door.width}
                            height={door.height}
                            rx="12"
                            fill={open ? '#4ADE80' : '#FF4D73'}
                          />
                          <text
                            x={door.x + door.width / 2}
                            y={door.y + door.height / 2 + 8}
                            textAnchor="middle"
                            fill="#040812"
                            fontSize="20"
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight="bold"
                          >
                            {open ? 'OPEN' : 'LOCK'}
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
                              ? '#164E37'
                              : '#451424'
                          }
                          stroke={
                            progress.completedObstacles.includes(sectorMap.exitElevator.unlockAfterObstacle)
                              ? '#4ADE80'
                              : '#FF4D73'
                          }
                          strokeWidth="6"
                        />
                        <text
                          x={sectorMap.exitElevator.x}
                          y={sectorMap.exitElevator.y + 8}
                          textAnchor="middle"
                          fill="#FFFFFF"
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
                          ? '#4ADE80'
                          : outcome === 'INCORRECT'
                            ? '#FCD34D'
                            : isNext
                              ? '#3CE0FF'
                              : '#C4B5FD';
                      return (
                        <g key={node.challengeId}>
                          {isNext && (
                            <circle cx={node.x} cy={node.y} r="36" fill="none" stroke="#3CE0FF" strokeWidth="6" />
                          )}
                          <circle cx={node.x} cy={node.y} r="22" fill={fill} stroke="#050A16" strokeWidth="4" />
                          <text
                            x={node.x}
                            y={node.y - 28}
                            textAnchor="middle"
                            fill="#F4F9FF"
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
                    <circle cx={livePos.x} cy={livePos.y} r="26" fill="#FFFFFF" stroke="#3CE0FF" strokeWidth="10" />
                  </svg>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-mono text-[#D0DFF2] px-1">
                  <span className="text-[#FFFFFF]">● You Are Here</span>
                  <span className="text-[#3CE0FF]">◎ Next Station</span>
                  <span className="text-[#4ADE80]">■ Correct / Open</span>
                  <span className="text-[#FCD34D]">■ Incorrect</span>
                  <span className="text-[#FF6B8A]">■ Sealed Bulkhead</span>
                </div>
              </div>

              {/* Station Checklist Sidebar */}
              <div className="lg:col-span-4 bg-[#000000] border border-[#1E2430] rounded-xl p-4 flex flex-col max-h-[520px]">
                <div className="font-mono text-xs font-bold tracking-wider text-[#00F0FF] mb-3">
                  SECTOR STATIONS ({sectorSolvedCount}/{sectorMap.interactables.length})
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-[#1C2E4D] pr-1">
                  {sectorMap.interactables.map((node) => {
                    const outcome = progress.challengeOutcomes?.[node.challengeId];
                    const isNext = nextOpenStation?.challengeId === node.challengeId;
                    return (
                      <div key={node.challengeId} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#3CE0FF]">{node.challengeId}</span>
                            {isNext && (
                              <span className="font-mono text-[11px] font-bold text-[#FFFFFF]">· NEXT</span>
                            )}
                          </div>
                          <div className="text-xs text-[#CBD9EC] truncate">{node.label}</div>
                        </div>
                        <span
                          className={`font-mono text-xs font-bold shrink-0 ${
                            outcome === 'CORRECT'
                              ? 'text-[#4ADE80]'
                              : outcome === 'INCORRECT'
                                ? 'text-[#FCD34D]'
                                : 'text-[#A6BBD9]'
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

      {/* Active Puzzle Station Overlay */}
      <ChallengeModal />

      {/* Mandatory Unskippable Cutscene Engine */}
      {activeCutsceneId && <CutscenePlayer cutsceneId={activeCutsceneId} />}
    </div>
  );
}

/* ============================================================================
 * EVIDENCE JOURNAL DRAWER (Chapter Filter + Instant Clue Search)
 * ========================================================================== */
export function EvidenceJournalDrawer() {
  const open = useGameStore((s) => s.journalOpen);
  const setOpen = useGameStore((s) => s.setJournalOpen);
  const evidenceInventory = useGameStore((s) => s.bootstrap?.progress.evidenceInventory);
  const items = evidenceInventory ?? [];
  const [chapterFilter, setChapterFilter] = useState<number | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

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
      className="fixed inset-0 z-50 bg-[#020408]/82 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Evidence Journal"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg chrono-glass !rounded-none !border-y-0 !border-r-0 h-full flex flex-col drawer-slide-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[2px] w-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D]/65 to-transparent" />
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between bg-[#03050A]/90">
          <div>
            <div className="font-mono text-xs font-bold tracking-[0.2em] text-[#00F0FF]">
              Operator Archive · {items.length} Recorded
            </div>
            <h2 className="font-display text-2xl font-bold text-[#FFFFFF] mt-0.5">Evidence Journal</h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#FFFFFF] hover:bg-white/[0.06] transition-colors"
            aria-label="Close journal"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Search & Chapter Segmented Filter */}
        {items.length > 0 && (
          <div className="px-6 py-3.5 border-b border-white/[0.08] bg-[#04070E]/80 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#7E92AE] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search clues, fragments, codes..."
                className="w-full pl-10 pr-8 py-2 rounded-lg chrono-glass-well text-sm text-[#FFFFFF] placeholder:text-[#63748C] focus:outline-none focus:border-[#00F0FF]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7E92AE] hover:text-[#FFFFFF]"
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
                        ? 'bg-[#00F0FF] text-[#02070C]'
                        : 'text-[#93A5BE] hover:text-[#FFFFFF]'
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
            <div className="text-center py-14 text-base text-[#9BA8BC] leading-relaxed">
              No evidence records recovered yet. Resolve stations across the five sectors to log protocol fragments and forensic notes here.
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-sm text-[#9BA8BC]">
              No matching evidence records found for this filter.
            </div>
          ) : (
            filtered.map((item) => (
              <div key={item.itemKey} className="chrono-glass-well rounded-xl p-5 space-y-2">
                <div className="font-mono text-xs font-bold text-[#00F0FF]">
                  Chapter {item.chapterNumber} · {item.category}
                </div>
                <div className="text-base font-bold text-[#FFFFFF]">{item.title}</div>
                <p className="text-sm text-[#D2DCEB] leading-relaxed whitespace-pre-wrap">{item.content}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

type RulesTabId = 'ALL' | 'STRUCTURE' | 'SCORING' | 'RANKING' | 'INTEGRITY' | 'CONTROLS';

const RULES_SECTORS = [
  { code: 'SECTOR 01', name: 'Engineering Wing', range: 'Q01 – Q20', obstacles: 'Obstacles 1 – 4', focus: 'Entrance access, power distribution, security corridor, and sector elevator.' },
  { code: 'SECTOR 02', name: 'Communications Laboratory', range: 'Q21 – Q40', obstacles: 'Obstacles 5 – 8', focus: 'Signal arrays, transmission logs, cipher relays, and tracing ECHO.' },
  { code: 'SECTOR 03', name: 'Research Archives', range: 'Q41 – Q60', obstacles: 'Obstacles 9 – 12', focus: 'Dr. Mira Sen’s records, forensic data recovery, and TEMI’s memory core.' },
  { code: 'SECTOR 04', name: 'Temporal Sector', range: 'Q61 – Q80', obstacles: 'Obstacles 13 – 16', focus: 'Chrono-chamber physics, paradox reconciliation, and timing anomalies.' },
  { code: 'SECTOR 05', name: 'Central Chronosphere Chamber', range: 'Q81 – Q100', obstacles: 'Obstacles 17 – 20', focus: 'Core stabilization, final override sequence, and Final Protocol (Q100).' },
] as const;

function CompetitionRulesModal({ onClose }: { onClose: () => void }) {
  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  const bootstrap = useGameStore((s) => s.bootstrap);
  const [activeTab, setActiveTab] = useState<RulesTabId>('ALL');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const showSection = (tab: Exclude<RulesTabId, 'ALL'>) => activeTab === 'ALL' || activeTab === tab;

  const tabs: Array<{ id: RulesTabId; label: string }> = [
    { id: 'ALL', label: 'All Rules' },
    { id: 'STRUCTURE', label: 'Mission & Sectors' },
    { id: 'SCORING', label: 'Timing & Scoring' },
    { id: 'RANKING', label: 'Ranking & Top 72' },
    { id: 'INTEGRITY', label: 'Fair Play & Recovery' },
    { id: 'CONTROLS', label: 'Controls' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#020408]/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] chrono-glass rounded-2xl overflow-hidden flex flex-col modal-pop-in border border-[#00F0FF]/35 shadow-[0_32px_90px_rgba(0,0,0,0.92)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Bar */}
        <div className="h-[2px] w-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D]/80 to-transparent shrink-0" />

        {/* Sticky Modal Header */}
        <div className="px-6 sm:px-8 pt-6 pb-4 border-b border-white/[0.08] bg-[#04070E]/90 shrink-0 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="font-mono text-[11px] font-bold tracking-[0.22em] text-[#00F0FF] uppercase">
                MVA Chronosphere · Zero Hour · Official Protocol
              </div>
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-6 h-6 text-[#00F0FF] shrink-0" />
                <h2 id="rules-modal-title" className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF]">
                  Competition Rules &amp; Mission Briefing
                </h2>
              </div>
              <p className="text-sm text-[#B8C7DC]">
                Read every section carefully before entering the facility. All scoring, timing, and progress are strictly enforced on the official competition server.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#FFFFFF] hover:bg-white/[0.08] transition-colors shrink-0"
              aria-label="Close competition rules"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* At-a-Glance Official Parameters Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                ['5 SECTORS', '20 Rooms / Obstacles', '#00F0FF'],
                [`${TOTAL_CHALLENGES} STATIONS`, 'Python, Logic, Physics & More', '#00FF9D'],
                ['6 CUTSCENES', 'Mandatory · Unskippable', '#F59E0B'],
                ['TOP 72', 'Phase Two Qualification', '#00F0FF'],
              ] as const
            ).map(([metric, sub, color]) => (
              <div key={metric} className="chrono-glass-well rounded-xl px-3.5 py-2.5 border border-white/[0.07]">
                <div className="font-mono text-sm sm:text-base font-bold tabular-nums" style={{ color }}>
                  {metric}
                </div>
                <div className="text-[11px] sm:text-xs text-[#C6D5E8] mt-0.5 leading-snug">{sub}</div>
              </div>
            ))}
          </div>

          {/* Section Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Rule sections">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setActiveTab(tab.id);
                  }}
                  className={`px-3.5 py-2 rounded-lg font-mono text-xs font-bold tracking-wide transition-all whitespace-nowrap shrink-0 border ${
                    active
                      ? 'bg-[#00F0FF] text-[#02070C] border-[#00F0FF] shadow-[0_0_16px_rgba(0,240,255,0.28)]'
                      : 'bg-[#080E1A] text-[#A9BCD4] border-white/[0.08] hover:text-[#FFFFFF] hover:border-[#00F0FF]/45'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Detailed Rules Content */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-6 text-sm sm:text-[15px] text-[#DCE6F4] leading-relaxed">
          {/* SECTION 01: MISSION STRUCTURE & 5 SECTORS */}
          {showSection('STRUCTURE') && (
            <section className="chrono-glass-well rounded-xl p-5 sm:p-6 space-y-4 border border-white/[0.08]">
              <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3">
                <Layers className="w-5 h-5 text-[#00F0FF] shrink-0" />
                <div>
                  <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#00F0FF]">SECTION 01</div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFFFFF]">
                    Mission Structure &amp; Five-Sector Facility
                  </h3>
                </div>
              </div>

              <p className="text-[#D4E0EE]">
                You are an operator investigating the subterranean Chronosphere research facility alongside <strong className="text-white">TEMI</strong> while countering the rogue intelligence <strong className="text-[#FF6B8E]">ECHO</strong>. The competition spans <strong className="text-white">5 sequential sectors</strong> containing <strong className="text-white">20 sealed rooms (obstacles)</strong> and <strong className="text-white">{TOTAL_CHALLENGES} interactive challenge stations</strong>.
              </p>

              <div className="grid grid-cols-1 gap-2">
                {RULES_SECTORS.map((sec) => (
                  <div
                    key={sec.code}
                    className="rounded-lg bg-[#050912]/90 border border-white/[0.07] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#00F0FF]">{sec.code}</span>
                        <span className="font-semibold text-[#FFFFFF]">{sec.name}</span>
                      </div>
                      <div className="text-xs text-[#A7B9D0] mt-0.5">{sec.focus}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono text-xs">
                      <span className="text-[#00FF9D] font-bold">{sec.range}</span>
                      <span className="text-[#7D92AE]">{sec.obstacles}</span>
                    </div>
                  </div>
                ))}
              </div>

              <ul className="space-y-2 text-[#D4E0EE] list-disc pl-5 marker:text-[#00F0FF]">
                <li>
                  <strong className="text-white">Room &amp; Bulkhead Unlocking:</strong> Each sector has 4 rooms with 5 stations per room (20 stations per sector). Resolving all 5 stations inside a room automatically unseals the bulkhead door to the next room.
                </li>
                <li>
                  <strong className="text-white">Sector Exit Elevators:</strong> You must resolve all 20 stations in your current sector before the Exit Elevator activates to carry you into the next chapter.
                </li>
                <li>
                  <strong className="text-white">Challenge Disciplines:</strong> Stations test Python programming &amp; debugging, algorithms, logic deduction, cryptography, binary/hex encoding, circuit routing, physics, signal matching, and rhythm synchronization.
                </li>
                <li>
                  <strong className="text-white">Final Protocol Lock (Q100):</strong> The final console <span className="font-mono text-[#00F0FF] font-bold">Q100</span> in Sector 05 remains strictly locked until all 99 preceding stations (<span className="font-mono text-white">Q01–Q99</span>) have been resolved.
                </li>
              </ul>
            </section>
          )}

          {/* SECTION 02: TIMING & STOPWATCH */}
          {showSection('SCORING') && (
            <section className="chrono-glass-well rounded-xl p-5 sm:p-6 space-y-4 border border-white/[0.08]">
              <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3">
                <Timer className="w-5 h-5 text-[#00FF9D] shrink-0" />
                <div>
                  <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#00FF9D]">SECTION 02</div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFFFFF]">
                    Live Personal Stopwatch &amp; Pacing Rules
                  </h3>
                </div>
              </div>

              <ul className="space-y-2.5 text-[#D4E0EE] list-disc pl-5 marker:text-[#00FF9D]">
                <li>
                  <strong className="text-white">Briefing Lobby Synchronization:</strong> After signing in, wait in the Briefing Lobby until the Competition Administrator officially starts your batch (<span className="font-mono text-[#00FF9D]">RUNNING</span>). Your screen transitions automatically when your batch launches.
                </li>
                <li>
                  <strong className="text-white">Personal Stopwatch Mode (No Automatic Cutoff):</strong> Your official server-side stopwatch starts the instant your gameplay begins and runs continuously until you complete all {TOTAL_CHALLENGES} stations and the finale cutscene (<span className="font-mono text-white">CS06</span>), or until the Competition Administrator formally closes the batch.
                </li>
                <li>
                  <strong className="text-white">Strict No-Pause Policy:</strong> There is <strong className="text-white">no pause button</strong>. Opening Settings, Controls, the Sector Map, or the Evidence Journal—or watching mandatory cutscenes—does <strong className="text-white">not</strong> stop your official clock.
                </li>
                <li>
                  <strong className="text-white">Server-Authoritative Clock:</strong> All timestamps and final elapsed times are calculated strictly by the central server clock to ensure complete fairness across every workstation.
                </li>
              </ul>
            </section>
          )}

          {/* SECTION 03: SCORING, ATTEMPTS & BYPASS PROTOCOL */}
          {showSection('SCORING') && (
            <section className="chrono-glass-well rounded-xl p-5 sm:p-6 space-y-4 border border-white/[0.08]">
              <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3">
                <CheckCircle2 className="w-5 h-5 text-[#00F0FF] shrink-0" />
                <div>
                  <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#00F0FF]">SECTION 03</div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFFFFF]">
                    Scoring, Attempts, Zero-Hints &amp; Bypass Protocol
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="rounded-lg bg-[#050A14] border border-[#00FF9D]/30 p-4 space-y-1.5">
                  <div className="font-mono text-xs font-bold text-[#00FF9D] uppercase">Correct Solution (+1 Point)</div>
                  <p className="text-xs sm:text-sm text-[#D4E0EE]">
                    Every station verified as accurate by the server awards <strong className="text-white">1 Correct Point</strong> (maximum possible score: <strong className="text-white">100 / 100</strong>) and records forensic evidence in your Journal.
                  </p>
                </div>
                <div className="rounded-lg bg-[#0F070C] border border-[#FF2A5F]/35 p-4 space-y-1.5">
                  <div className="font-mono text-xs font-bold text-[#FF6B8E] uppercase">Mark Incorrect / Bypass (0 Points)</div>
                  <p className="text-xs sm:text-sm text-[#E4CDD5]">
                    Stuck on a station? After submitting <strong className="text-white">at least 1 real attempt</strong>, you may choose <strong className="text-white">Mark Incorrect &amp; Continue</strong>. It permanently logs the station as <span className="font-mono text-[#FF6B8E]">INCORRECT (0 pts)</span> and lets you move forward so you never get soft-locked.
                  </p>
                </div>
              </div>

              <ul className="space-y-2.5 text-[#D4E0EE] list-disc pl-5 marker:text-[#00F0FF]">
                <li>
                  <strong className="text-white">Zero Hints Policy:</strong> There are <strong className="text-white">no hint buttons</strong>, answer reveals, or step-by-step walkthroughs inside the competition. Read the briefing, station logs, and your Evidence Journal carefully.
                </li>
                <li>
                  <strong className="text-white">Unlimited Retries (Tracked for Tie-Breaking):</strong> You may retry an unsolved station as many times as you want before deciding whether to bypass. However, <strong className="text-white">every rejected submission increments your Incorrect Submissions counter</strong>, which acts as the third official ranking tie-breaker.
                </li>
                <li>
                  <strong className="text-white">Permanent Station Lock:</strong> Once a station is resolved (either <span className="font-mono text-[#00FF9D]">CORRECT</span> or bypassed as <span className="font-mono text-[#FF6B8E]">INCORRECT</span>), its outcome is permanently locked and cannot be re-scored.
                </li>
                <li>
                  <strong className="text-white">100% Server-Side Validation:</strong> No answer keys exist in the browser. Every submission is evaluated securely on the competition server.
                </li>
              </ul>
            </section>
          )}

          {/* SECTION 04: MANDATORY STORY CUTSCENES */}
          {showSection('STRUCTURE') && (
            <section className="chrono-glass-well rounded-xl p-5 sm:p-6 space-y-4 border border-white/[0.08]">
              <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3">
                <Film className="w-5 h-5 text-[#F59E0B] shrink-0" />
                <div>
                  <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#F59E0B]">SECTION 04</div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFFFFF]">
                    Mandatory Story Cutscenes (CS01 – CS06)
                  </h3>
                </div>
              </div>

              <ul className="space-y-2 text-[#D4E0EE] list-disc pl-5 marker:text-[#F59E0B]">
                <li>
                  <strong className="text-white">Six Required Sequences:</strong> Cutscenes <span className="font-mono text-white">CS01–CS05</span> play when entering each of the five sectors, and <span className="font-mono text-white">CS06</span> plays as the mission finale immediately after resolving <span className="font-mono text-[#00F0FF]">Q100</span>.
                </li>
                <li>
                  <strong className="text-white">Unskippable &amp; No Fast-Forward:</strong> Story cutscenes cannot be skipped or fast-forwarded. Advance through dialogue beats cleanly at your reading pace—they contain narrative context relevant to your mission.
                </li>
                <li>
                  <strong className="text-white">Required for Official Finish:</strong> Your completion is only finalized once <span className="font-mono text-white">CS06</span> finishes and is verified by the server.
                </li>
              </ul>
            </section>
          )}

          {/* SECTION 05: VALID COMPLETION, RANKING & TOP 72 */}
          {showSection('RANKING') && (
            <section className="chrono-glass-well rounded-xl p-5 sm:p-6 space-y-4 border border-white/[0.08]">
              <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3">
                <Trophy className="w-5 h-5 text-[#00FF9D] shrink-0" />
                <div>
                  <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#00FF9D]">SECTION 05</div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFFFFF]">
                    Valid Completion, Official Ranking &amp; Phase Two Qualification
                  </h3>
                </div>
              </div>

              <div className="rounded-lg bg-[#050A14] border border-[#00F0FF]/25 p-4 space-y-2">
                <div className="font-mono text-xs font-bold text-[#00F0FF] uppercase">
                  Requirements for a Valid Completion
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm text-[#DCE6F4]">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#00FF9D] shrink-0" />
                    <span>All <strong>100 / 100 stations</strong> resolved (Correct or Bypassed)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#00FF9D] shrink-0" />
                    <span>All <strong>20 / 20 facility obstacles</strong> cleared</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#00FF9D] shrink-0" />
                    <span>All <strong>5 / 5 chapters</strong> completed in sequence</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#00FF9D] shrink-0" />
                    <span>All <strong>6 / 6 mandatory cutscenes</strong> (CS01–CS06) completed</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-[#FFFFFF]">Official Leaderboard Tie-Breaking Order:</div>
                <ol className="space-y-2 text-[#D4E0EE]">
                  <li className="flex items-start gap-3 rounded-lg bg-[#050912]/80 border border-white/[0.06] px-3.5 py-2.5">
                    <span className="font-mono text-xs font-bold text-[#00F0FF] mt-0.5 shrink-0">01.</span>
                    <span><strong className="text-white">Highest Correct Score (/100)</strong> — Competitors who solve more stations accurately always rank higher than faster runs with lower accuracy.</span>
                  </li>
                  <li className="flex items-start gap-3 rounded-lg bg-[#050912]/80 border border-white/[0.06] px-3.5 py-2.5">
                    <span className="font-mono text-xs font-bold text-[#00FF9D] mt-0.5 shrink-0">02.</span>
                    <span><strong className="text-white">Fastest Official Elapsed Time</strong> — When two competitors have the same Correct Score, the shorter server stopwatch time ranks higher.</span>
                  </li>
                  <li className="flex items-start gap-3 rounded-lg bg-[#050912]/80 border border-white/[0.06] px-3.5 py-2.5">
                    <span className="font-mono text-xs font-bold text-[#F59E0B] mt-0.5 shrink-0">03.</span>
                    <span><strong className="text-white">Fewest Incorrect Submissions</strong> — If score and official time are identical, the competitor with fewer wrong attempts across the run ranks higher.</span>
                  </li>
                  <li className="flex items-start gap-3 rounded-lg bg-[#050912]/80 border border-white/[0.06] px-3.5 py-2.5">
                    <span className="font-mono text-xs font-bold text-[#9EB2CB] mt-0.5 shrink-0">04.</span>
                    <span><strong className="text-white">Exact 3-Way Tie</strong> — Identical score, time, and incorrect count are automatically flagged for official organizer review.</span>
                  </li>
                </ol>
              </div>

              <div className="rounded-lg bg-[#04120E] border border-[#00FF9D]/35 px-4 py-3 flex items-start gap-3">
                <Award className="w-5 h-5 text-[#00FF9D] shrink-0 mt-0.5" />
                <div className="text-sm text-[#D6F4E7]">
                  <strong className="text-white">Phase Two Qualification:</strong> The <strong className="text-[#00FF9D]">Top 72</strong> valid completions across all official batches qualify for Phase Two, subject to final verification and approval by the MVA Chronosphere organizing committee.
                </div>
              </div>
            </section>
          )}

          {/* SECTION 06: FAIR PLAY, WORKSTATION LOCKDOWN & CRASH RECOVERY */}
          {showSection('INTEGRITY') && (
            <section className="chrono-glass-well rounded-xl p-5 sm:p-6 space-y-4 border border-[#FF2A5F]/25">
              <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3">
                <ShieldAlert className="w-5 h-5 text-[#FF4D79] shrink-0" />
                <div>
                  <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#FF4D79]">SECTION 06</div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFFFFF]">
                    Fair Play, Workstation Lockdown &amp; Crash Recovery
                  </h3>
                </div>
              </div>

              <ul className="space-y-2.5 text-[#D4E0EE] list-disc pl-5 marker:text-[#FF4D79]">
                <li>
                  <strong className="text-white">Personal Credentials Only:</strong> Sign in exclusively using your own assigned <strong className="text-white">Competition ID</strong> and <strong className="text-white">Unique Access Code</strong>. Sharing codes, communicating answers, or using external devices/AI tools results in immediate disqualification.
                </li>
                <li>
                  <strong className="text-white">Single Active Session Lock:</strong> Each competitor account can only be active on <strong className="text-white">one workstation at a time</strong>. Attempting to log in simultaneously on a second computer will be blocked until an administrator releases the prior lock.
                </li>
                <li>
                  <strong className="text-white">Continuous Auto-Save &amp; Instant Crash Recovery:</strong> Every resolved console, journal clue, and room checkpoint is saved in real time on the server. If your PC freezes, restarts, or loses network connectivity, <strong className="text-white">notify an invigilator immediately</strong>—the Administrator can click <span className="font-mono text-[#00F0FF]">Recover Session</span> so you can sign right back in on another PC with <strong className="text-white">100% of your progress intact</strong>.
                </li>
                <li>
                  <strong className="text-white">Anti-Cheat Lockdown &amp; Audit Trail:</strong> During student gameplay, right-click menus, browser DevTools (<kbd className="chrono-kbd">F12</kbd>, <kbd className="chrono-kbd">Ctrl+Shift+I/J/C</kbd>, <kbd className="chrono-kbd">Ctrl+U</kbd>), page refresh shortcuts (<kbd className="chrono-kbd">F5</kbd>, <kbd className="chrono-kbd">Ctrl+R</kbd>), and external copy actions are locked. All submissions, logins, and state transitions are recorded in an immutable server audit log.
                </li>
              </ul>

              <div className="rounded-lg bg-[#16080E] border border-[#FF2A5F]/40 px-4 py-3 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[#FF4D79] shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-[#F4D1DC]">
                  Any attempt to tamper with network traffic, inspect client bundles, automate submissions, or disrupt another competitor’s session will trigger automatic review and disqualification by Competition Command.
                </p>
              </div>
            </section>
          )}

          {/* SECTION 07: ESSENTIAL FIELD CONTROLS & EVIDENCE JOURNAL */}
          {showSection('CONTROLS') && (
            <section className="chrono-glass-well rounded-xl p-5 sm:p-6 space-y-4 border border-white/[0.08]">
              <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3">
                <Keyboard className="w-5 h-5 text-[#00F0FF] shrink-0" />
                <div>
                  <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#00F0FF]">SECTION 07</div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFFFFF]">
                    Essential Field Controls &amp; Evidence Journal
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    [['W', 'A', 'S', 'D'], 'Walk across facility sectors'],
                    [['↑', '↓', '←', '→'], 'Alternative directional movement'],
                    [['Click / Hold'], 'Walk to clicked point or steer'],
                    [['Shift'], 'Hold to sprint faster'],
                    [['E', 'Space'], 'Interact with stations, doors & elevators'],
                    [['J'], 'Toggle Evidence Journal (clues & logs)'],
                    [['M'], 'Toggle Full Sector Radar Map'],
                    [['D', 'F', 'J', 'K'], 'Rhythm synchronization station keys'],
                  ] as const
                ).map(([keys, desc]) => (
                  <div
                    key={desc}
                    className="rounded-lg bg-[#050912]/85 border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-1 shrink-0">
                      {keys.map((k) => (
                        <kbd key={k} className="chrono-kbd">
                          {k}
                        </kbd>
                      ))}
                    </div>
                    <span className="text-xs sm:text-sm text-[#DCE6F4] text-right">{desc}</span>
                  </div>
                ))}
              </div>

              <p className="text-xs sm:text-sm text-[#B8C7DC]">
                <strong className="text-white">Pro Tip — Use Your Evidence Journal (<kbd className="chrono-kbd">J</kbd>):</strong> Every solved station records forensic logs, cipher fragments, and facility notes in your Evidence Journal. Cross-reference those entries when cracking multi-stage investigations in later sectors.
              </p>
            </section>
          )}
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-6 sm:px-8 py-4 border-t border-white/[0.08] bg-[#04070E]/95 shrink-0 flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono text-xs text-[#8FA4BE]">
            Press <kbd className="chrono-kbd">Esc</kbd> or click Close to return
          </div>
          <div className="flex items-center gap-2.5">
            {screen === 'TITLE' && !bootstrap && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.unlockNow();
                  soundEngine.playMenuConfirm();
                  onClose();
                  setScreen('LOGIN');
                }}
                className="px-5 py-2.5 rounded-xl chrono-btn-primary font-display text-xs sm:text-sm font-bold tracking-wider uppercase flex items-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                <span>Proceed to Login</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              className="px-5 py-2.5 rounded-xl chrono-btn-ghost text-[#FFFFFF] text-sm font-semibold"
            >
              Close Rules
            </button>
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
          className="fixed inset-0 z-50 bg-[#020408]/86 backdrop-blur-md flex items-center justify-center p-4"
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
                  <Keyboard className="w-6 h-6 text-[#00F0FF]" />
                  <h2 className="font-display text-2xl font-bold text-[#FFFFFF]">Game Controls</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setControlsOpen(false)}
                  className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#FFFFFF] hover:bg-white/[0.06] transition-colors"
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
                    [['Click / Hold'], 'Walk to Point or Steer with Mouse'],
                    [['E', 'Space'], 'Inspect Station or Use Elevator'],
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
                    <span className="text-[#E6EEF8] text-right text-sm">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {(settingsOpen || accessibilityOpen) && (
        <div
          className="fixed inset-0 z-50 bg-[#020408]/86 backdrop-blur-md flex items-center justify-center p-4"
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
                  <Volume2 className="w-6 h-6 text-[#00F0FF]" />
                  <h2 className="font-display text-2xl font-bold text-[#FFFFFF]">Audio &amp; Session Settings</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setAccessibilityOpen(false);
                  }}
                  className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#FFFFFF] hover:bg-white/[0.06] transition-colors"
                  aria-label="Close settings"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Locked High-Quality Display Status */}
              <div className="rounded-xl chrono-glass-well px-4 py-3.5 flex items-center gap-3 text-sm text-[#D6E0EE]">
                <MonitorCheck className="w-5 h-5 text-[#00F0FF] shrink-0" />
                <span>
                  Display automatically locked to <strong className="text-white">High Visual Detail</strong> and{' '}
                  <strong className="text-white">Full Contrast</strong>.
                </span>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block text-sm font-semibold text-[#F4F9FF]">
                    <div className="flex items-center justify-between mb-2">
                      <span>Master</span>
                      <span className="font-mono text-xs text-[#00F0FF] tabular-nums">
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
                  <label className="block text-sm font-semibold text-[#F4F9FF]">
                    <div className="flex items-center justify-between mb-2">
                      <span>Music / BGM</span>
                      <span className="font-mono text-xs text-[#00F0FF] tabular-nums">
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
                  <label className="block text-sm font-semibold text-[#F4F9FF]">
                    <div className="flex items-center justify-between mb-2">
                      <span>SFX</span>
                      <span className="font-mono text-xs text-[#00F0FF] tabular-nums">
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

                <div className="space-y-2">
                  <div className="text-sm font-semibold text-[#F4F9FF]">Dialogue Voice Effects</div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#020408] border border-white/[0.08]">
                    {(
                      [
                        ['NATURAL', 'Natural Voice'],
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
                              ? 'bg-[#00F0FF] text-[#02070C] shadow-[0_0_16px_rgba(0,240,255,0.3)]'
                              : 'text-[#A8B8CE] hover:text-[#FFFFFF]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#F4F9FF]">
                    <div className="flex items-center justify-between mb-2">
                      <span>Rhythm Audio Latency Offset</span>
                      <span className="font-mono text-xs text-[#00F0FF] tabular-nums">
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

                {/* Custom Tactile Toggle Switches */}
                <div className="space-y-2 pt-4 border-t border-white/[0.08]">
                  {(
                    [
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
                        className="w-full flex items-center justify-between text-base font-medium text-[#F4F9FF] py-2 px-1 rounded-lg hover:bg-white/[0.03] transition-colors text-left"
                      >
                        <span>{label}</span>
                        <span
                          className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
                            active
                              ? 'bg-[#00F0FF]/25 border-[#00F0FF]'
                              : 'bg-[#0C121E] border-white/[0.15]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 rounded-full transition-transform ${
                              active
                                ? 'translate-x-5.5 bg-[#00F0FF] shadow-[0_0_10px_rgba(0,240,255,0.8)]'
                                : 'translate-x-1 bg-[#7C8FA8]'
                            }`}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="text-xs sm:text-sm text-[#95A8C2]">
                Note: Opening Settings does not pause the official server stopwatch.
              </div>

              {bootstrap && (
                <div className="pt-5 border-t border-white/[0.08] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[#FFFFFF]">Session Account</div>
                      <div className="text-xs sm:text-sm text-[#CBD9EC]">
                        Signed in as{' '}
                        <span className="font-mono font-bold text-[#00F0FF]">{bootstrap.student.competitionId}</span> ·
                        Progress is saved on the server.
                      </div>
                    </div>
                    {!confirmSignOut && (
                      <button
                        type="button"
                        onClick={() => setConfirmSignOut(true)}
                        className="px-4 py-2.5 rounded-xl bg-[#FF2A5F]/14 border border-[#FF2A5F]/75 hover:bg-[#FF2A5F]/24 text-[#FFD6DF] text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    )}
                  </div>

                  {confirmSignOut && (
                    <div className="rounded-xl bg-[#FF2A5F]/14 border border-[#FF2A5F]/85 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-sm text-[#FFF0F4]">
                        Sign out and return to the Title Screen? Your progress remains saved, and your personal stopwatch keeps running.
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmSignOut(false)}
                          disabled={signingOut}
                          className="px-4 py-2 rounded-lg chrono-btn-ghost text-[#F4F9FF] text-sm font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSignOut}
                          disabled={signingOut}
                          className="px-4 py-2 rounded-lg bg-[#FF2A5F] hover:bg-[#ff4d79] text-[#FFFFFF] text-sm font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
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
