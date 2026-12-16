export type ChallengeCategory =
  | 'HIDDEN_OBJECT'
  | 'LOCK_AND_KEY'
  | 'WIRING'
  | 'PHYSICS'
  | 'TECHNICAL_DIAGNOSIS'
  | 'LOGIC'
  | 'MEMORY'
  | 'MAZE'
  | 'DETECTIVE'
  | 'RHYTHM'
  | 'MATHEMATICS'
  | 'PYTHON_DEBUG';

export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';

export type ChallengeOutcome = 'CORRECT' | 'INCORRECT';

export type SectorId =
  | 'SECTOR_1_ENGINEERING'
  | 'SECTOR_2_COMMS'
  | 'SECTOR_3_ARCHIVES'
  | 'SECTOR_4_TEMPORAL'
  | 'SECTOR_5_CHRONOSPHERE'
  | 'MOCK_TRAINING_SECTOR';

export type GameMode = 'REAL' | 'MOCK';

export type BatchStatus = 'DRAFT' | 'LOGIN_OPEN' | 'LOCKED' | 'RUNNING' | 'CLOSED';

export type GraphicsPreset = 'LOW' | 'BALANCED' | 'HIGH';

export const TOTAL_CHALLENGES = 100;
export const CHALLENGES_PER_OBSTACLE = 5;
export const CHALLENGES_PER_CHAPTER = 20;

export const MOCK_TOTAL_CHALLENGES = 20;
export const MOCK_OBSTACLES_COUNT = 4;
export const MOCK_DEFAULT_DURATION_MINUTES = 180; // Personal 3-hour battery window matching Real Arena

export const MAX_TOTAL_STUDENTS = 500;
export const MAX_COMPETITION_BATCHES = 10;
export const QUALIFIERS_PER_BATCH = 10;
export const TOTAL_QUALIFIER_TARGET = MAX_COMPETITION_BATCHES * QUALIFIERS_PER_BATCH;
export const DEFAULT_BATCH_DURATION_MINUTES = 180; // 3 hours per batch

export interface SystemModeSnapshot {
  mode: GameMode;
  updatedAt: string | null;
  realChallengeCount: number;
  mockChallengeCount: number;
}

export type VoiceMode = 'NATURAL' | 'COMMS' | 'OFF';

export interface AccessibilitySettings {
  highContrast: boolean;
  largeText: boolean;
  reducedMotion: boolean;
  captionsEnabled: boolean;
  rhythmVisualAssist: boolean;
  audioLatencyOffsetMs: number;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  voiceMode: VoiceMode;
  graphicsPreset: GraphicsPreset;
}

export interface EvidenceAsset {
  id: string;
  title: string;
  type: 'DIRECTORY' | 'MANUAL' | 'RECORD' | 'MANIFEST' | 'LOG' | 'FORMULA' | 'SYNTAX_REF' | 'DIAGRAM';
  content: string;
}

export interface PublicChallenge {
  id: string; // 'Q01' .. 'Q100'
  chapterNumber: number;
  obstacleNumber: number;
  obstacleTitle: string;
  orderIndex: number;
  category: ChallengeCategory;
  title: string;
  difficulty: DifficultyLevel;
  estimatedSeconds: number;
  instructions: string;
  evidenceAssets: EvidenceAsset[];
  interactiveConfig: Record<string, unknown>;
  accessibilityConfig: {
    keyboardSupported: boolean;
    screenReaderSummary: string;
  };
  environmentEffect: string;
}

export interface EvidenceItem {
  itemKey: string;
  title: string;
  category: string;
  content: string;
  chapterNumber: number;
  collectedAt: string;
}

export interface CutsceneBeat {
  atSec: number;
  durationSec: number;
  speaker: 'NARRATOR' | 'TEMI' | 'ECHO' | 'MIRA' | 'TITLE' | 'SYSTEM';
  text: string;
  visualCue:
    | 'BLACK_HUM'
    | 'EMERGENCY_LIGHTS'
    | 'LAB_PAN'
    | 'TEMI_MATERIALIZE'
    | 'ELEVATOR_DESCENT'
    | 'CORRUPT_STATIC'
    | 'ECHO_APPEAR'
    | 'MIRA_TRANSMISSION'
    | 'TEMI_GLITCH'
    | 'TEMI_ECHO_DUEL'
    | 'CHRONOSPHERE_CHAMBER'
    | 'TEMPORAL_RING_CHAMBER'
    | 'RING_ACTIVATE'
    | 'MONTAGE'
    | 'PHASE_TWO_REVEAL'
    | 'CHAPTER_TITLE';
  subtext?: string;
}

export type GateMinigameType =
  | 'REACTOR_STABILIZER'
  | 'KEYCARD_FREQUENCY'
  | 'LASER_SHIELD_DODGE'
  | 'NEURAL_GRID_MEMORY'
  | 'QUANTUM_RING_ALIGN'
  | 'EMP_CORE_INTERCEPTOR';

export interface GateMinigameCompletionRecord {
  gateId: string;
  minigameType: GateMinigameType;
  clearedCleanly: boolean;
  usedOverride: boolean;
  attempts: number;
  bonusPoints: number;
  batteryBoostPct: number;
  completedAt: string;
}

export interface CutsceneDef {
  id:
    | 'CS01'
    | 'CS01B'
    | 'CS02'
    | 'CS02B'
    | 'CS03'
    | 'CS03B'
    | 'CS04'
    | 'CS04B'
    | 'CS05'
    | 'CS06'
    | 'MCS01'
    | 'MCS01B'
    | 'MCS02A'
    | 'MCS02';
  chapterNumber: number;
  title: string;
  subtitle: string;
  durationSec: number;
  audioMood: 'AWAKENING' | 'INTERFERENCE' | 'ARCHIVE' | 'PARADOX' | 'ZERO_HOUR' | 'REVELATION';
  beats: CutsceneBeat[];
}

export interface BatchSnapshot {
  id: number;
  batchCode: string;
  name: string;
  status: BatchStatus;
  durationMinutes: number;
  questionSet?: number;
  loginOpenedAt: string | null;
  startedAt: string | null;
  deadlineAt: string | null;
  closedAt: string | null;
  serverNow: string;
}

export interface StudentProgressSnapshot {
  currentChapter: number;
  currentObstacle: number;
  currentSector: SectorId;
  posX: number;
  posY: number;
  discoveredRooms: string[];
  repairedMachinery: string[];
  unlockedPathways: string[];
  completedChallenges: string[];
  correctChallenges: string[];
  incorrectChallenges: string[];
  challengeOutcomes: Record<string, ChallengeOutcome>;
  completedObstacles: number[];
  completedChapters: number[];
  completedCutscenes: string[];
  evidenceInventory: EvidenceItem[];
  incorrectSubmissionsCount: number;
  startedPlayingAt: string | null;
  accumulatedElapsedMs?: number;
  activeTimerStartedAt?: string | null;
  completedGateMinigames?: GateMinigameCompletionRecord[];
  minigameBonusPoints?: number;
  batteryBonusMs?: number;
  completedGameAt: string | null;
  activeCutsceneId: CutsceneDef['id'] | null;
  activeCutsceneStartedAt: string | null;
  proctorWarningsCount: number;
  proctorLocked: boolean;
  proctorLockedAt: string | null;
  proctorLastViolation: string | null;
}

export const PROCTOR_MAX_WARNINGS = 2;

export type ProctorViolationReason =
  | 'TAB_SWITCH'
  | 'WINDOW_MINIMIZE'
  | 'FULLSCREEN_EXIT'
  | 'NEW_TAB_SHORTCUT'
  | 'WINDOW_BLUR'
  | 'DEVTOOLS_ATTEMPT';

export interface StudentSessionBootstrap {
  mode?: GameMode;
  totalChallenges?: number;
  student: {
    id: number;
    competitionId: string;
    fullName: string;
    className: string;
    section: string;
  };
  batch: BatchSnapshot;
  sessionStatus: 'WAITING' | 'ACTIVE' | 'COMPLETED' | 'EXPIRED' | 'REVOKED';
  sessionExpiresAt?: string | null;
  progress: StudentProgressSnapshot;
  completionRecord?: {
    completedChallenges: number;
    correctChallenges: number;
    incorrectChallenges: number;
    minigameBonusPoints?: number;
    officialElapsedMs: number;
    status: string;
    recordedAt: string;
  } | null;
}

export interface InteractableNode {
  id: string;
  challengeId: string;
  obstacleNumber: number;
  label: string;
  kind: 'DESK' | 'DOOR_PANEL' | 'WIRING_BOX' | 'TERMINAL' | 'CABINET' | 'CONSOLE' | 'REACTOR' | 'CHRONOSPHERE_RING';
  x: number;
  y: number;
  roomId: string;
}

export interface DoorBarrier {
  id: string;
  unlockAfterObstacle: number;
  x: number;
  y: number;
  width: number;
  height: number;
  orientation: 'H' | 'V';
  label: string;
}

export interface RoomZone {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  floorTone: 'STEEL' | 'LAB' | 'GLASS' | 'CORRIDOR' | 'REACTOR';
}

export interface SectorMapDef {
  sectorId: SectorId;
  chapterNumber: number;
  title: string;
  subtitle: string;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  accentHex: string;
  ambientHex: string;
  rooms: RoomZone[];
  walls: Array<{ x: number; y: number; w: number; h: number; glass?: boolean }>;
  props: Array<{ x: number; y: number; w: number; h: number; kind: 'DESK' | 'SERVER' | 'TANK' | 'CRATE' | 'HOLO_TABLE' | 'PILLAR' | 'RING_BASE' }>;
  doors: DoorBarrier[];
  interactables: InteractableNode[];
  exitElevator?: {
    x: number;
    y: number;
    unlockAfterObstacle: number;
    targetChapter: number;
    label: string;
  };
}

export type LeaderboardEdition = GameMode;

export type LeaderboardTimerStatus = 'FINAL' | 'LIVE' | 'PAUSED' | 'IDLE';

export interface LeaderboardEntry {
  rank: number;
  batchRank: number | null;
  inQualifierZone: boolean;
  studentId: number;
  operatorId: string;
  fullName: string;
  className: string;
  section: string;
  batchId: number | null;
  batchCode: string;
  batchName: string;
  batchStatus: string;
  currentChapter: number;
  currentSector: string;
  correctChallenges: number;
  incorrectChallenges: number;
  completedChallenges: number;
  totalChallenges: number;
  accuracyPct: number;
  incorrectSubmissions: number;
  minigameBonusPoints: number;
  elapsedMs: number;
  isTimerRunning: boolean;
  timerStatus: LeaderboardTimerStatus;
  online: boolean;
  startedPlayingAt: string | null;
  completedGameAt: string | null;
  proctorLocked: boolean;
  hasActivity: boolean;
}

export interface LeaderboardBatchOption {
  id: number;
  batchCode: string;
  name: string;
  status: string;
  studentCount: number;
  onlineCount: number;
  completedCount: number;
}

export interface LeaderboardSummary {
  totalRoster: number;
  rankedCount: number;
  activeNow: number;
  completedCount: number;
  topScore: number;
  fastestFinishMs: number | null;
  avgScore: number | null;
}

export interface LeaderboardSnapshot {
  edition: LeaderboardEdition;
  activeSystemMode: GameMode;
  totalChallenges: number;
  qualifiersPerBatch: number;
  batches: LeaderboardBatchOption[];
  classes: string[];
  summary: LeaderboardSummary;
  entries: LeaderboardEntry[];
  serverNowMs: number;
}

