import type { GameMode, GateMinigameType } from './types.ts';

export interface GateMinigameDef {
  id: string;
  mode: GameMode;
  minigameType: GateMinigameType;
  /** Obstacle that must be cleared before this gate can be breached */
  requiredObstacle: number;
  /** For Real mode: target chapter unlocked after breaching this gate */
  targetChapter?: number;
  /** Display title shown in the arcade modal */
  title: string;
  subtitle: string;
  briefing: string;
  controlsHint: string;
  /** Difficulty tuning passed to the arcade engine */
  rounds: number;
  speedMultiplier: number;
  surviveSeconds?: number;
}

export const GATE_REWARD_CONFIG = {
  CLEAN_FIRST_TRY_POINTS: 150,
  CLEAN_FIRST_TRY_BATTERY_PCT: 20,
  RETRY_CLEAR_POINTS: 75,
  RETRY_CLEAR_BATTERY_PCT: 15,
  OVERRIDE_POINTS: 0,
  OVERRIDE_BATTERY_PCT: 10,
  PERSONAL_WINDOW_MS: 180 * 60 * 1000, // 3 hours personal battery window
} as const;

export function batteryPctToMs(pct: number): number {
  return Math.round((Math.max(0, pct) / 100) * GATE_REWARD_CONFIG.PERSONAL_WINDOW_MS);
}

export const REAL_GATE_MINIGAMES: GateMinigameDef[] = [
  {
    id: 'GATE_CH1',
    mode: 'REAL',
    minigameType: 'REACTOR_STABILIZER',
    requiredObstacle: 4,
    targetChapter: 2,
    title: 'Sector 01 Bulkhead Stabilizer',
    subtitle: 'Engineering Wing → Communications Lab',
    briefing: 'Lock the plasma needle inside the green zone 3 times to power open the Sector 02 elevator.',
    controlsHint: 'Press Space or click Lock Phase when the bar enters the green zone.',
    rounds: 3,
    speedMultiplier: 1.0,
  },
  {
    id: 'GATE_CH2',
    mode: 'REAL',
    minigameType: 'KEYCARD_FREQUENCY',
    requiredObstacle: 8,
    targetChapter: 3,
    title: 'Comms Vault Keycard & Signal Sync',
    subtitle: 'Communications Lab → Research Archives',
    briefing: 'Swipe your security keycard at a steady pace, then align both radio waveforms into green phase lock.',
    controlsHint: 'Drag the card left-to-right smoothly, then match the two frequency sliders.',
    rounds: 2,
    speedMultiplier: 1.0,
  },
  {
    id: 'GATE_CH3',
    mode: 'REAL',
    minigameType: 'LASER_SHIELD_DODGE',
    requiredObstacle: 12,
    targetChapter: 4,
    title: 'Archive Defense Shield Breach',
    subtitle: 'Research Archives → Temporal Sector',
    briefing: 'Pilot TEMI’s deflector shield for 14 seconds: block incoming red plasma orbs and dodge sweep lasers.',
    controlsHint: 'Move with Mouse or WASD / Arrow Keys inside the containment grid.',
    rounds: 1,
    speedMultiplier: 1.0,
    surviveSeconds: 14,
  },
  {
    id: 'GATE_CH4',
    mode: 'REAL',
    minigameType: 'REACTOR_STABILIZER',
    requiredObstacle: 16,
    targetChapter: 5,
    title: 'Temporal Core Overdrive Lock',
    subtitle: 'Temporal Sector → Chronosphere Core',
    briefing: 'ECHO accelerated the core coils. Lock 4 rapid stabilizer phases to breach the final Chronosphere chamber.',
    controlsHint: 'Press Space or click Lock Phase with crisp timing across 4 escalating phases.',
    rounds: 4,
    speedMultiplier: 1.24,
  },
];

export const MOCK_GATE_MINIGAMES: GateMinigameDef[] = [
  {
    id: 'MOCK_GATE_1',
    mode: 'MOCK',
    minigameType: 'REACTOR_STABILIZER',
    requiredObstacle: 1,
    title: 'Chamber 01 Gate Stabilizer',
    subtitle: 'Orientation Bay → Signal Relay Deck',
    briefing: 'Lock the plasma bar inside the green sweet spot 3 times to unlock Chamber 02 and recharge battery.',
    controlsHint: 'Press Space or click Lock Phase when the bar crosses the green zone.',
    rounds: 3,
    speedMultiplier: 0.95,
  },
  {
    id: 'MOCK_GATE_2',
    mode: 'MOCK',
    minigameType: 'KEYCARD_FREQUENCY',
    requiredObstacle: 2,
    title: 'Chamber 02 Keycard & Frequency Lock',
    subtitle: 'Signal Relay Deck → Logic Foundry',
    briefing: 'Swipe the Mock Keycard at steady speed, then tune both waveforms into green sync to open Chamber 03.',
    controlsHint: 'Drag the card smoothly across the reader, then align both sliders.',
    rounds: 2,
    speedMultiplier: 1.0,
  },
  {
    id: 'MOCK_GATE_3',
    mode: 'MOCK',
    minigameType: 'LASER_SHIELD_DODGE',
    requiredObstacle: 3,
    title: 'Chamber 03 Shield Reflex Gate',
    subtitle: 'Logic Foundry → Simulation Ring Core',
    briefing: 'Survive 13 seconds of ECHO defense sweeps and deflect plasma shards to breach the Simulation Ring.',
    controlsHint: 'Move your shield drone with Mouse or WASD / Arrow Keys.',
    rounds: 1,
    speedMultiplier: 0.95,
    surviveSeconds: 13,
  },
];

export const ALL_GATE_MINIGAMES: GateMinigameDef[] = [...REAL_GATE_MINIGAMES, ...MOCK_GATE_MINIGAMES];

export function getGateMinigameById(gateId: string): GateMinigameDef | undefined {
  return ALL_GATE_MINIGAMES.find((g) => g.id === gateId);
}

export function getGateForChapterTransition(currentChapter: number, targetChapter: number): GateMinigameDef | undefined {
  if (targetChapter !== currentChapter + 1) return undefined;
  return REAL_GATE_MINIGAMES.find((g) => g.targetChapter === targetChapter);
}

export function getMockGateForObstacle(obstacleNumber: number): GateMinigameDef | undefined {
  return MOCK_GATE_MINIGAMES.find((g) => g.requiredObstacle === obstacleNumber);
}
