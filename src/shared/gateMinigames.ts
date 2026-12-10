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
    minigameType: 'NEURAL_GRID_MEMORY',
    requiredObstacle: 1,
    title: 'Chamber 01 Neural Grid Lock',
    subtitle: 'Orientation Bay → Diagnostics Wing',
    briefing: 'Watch the 3×3 plasma matrix flash a cipher sequence across 3 rounds, then tap the tiles in exact order to unlock Chamber 02.',
    controlsHint: 'Click/tap the glowing tiles (or press keys 1–9) in the exact sequence shown.',
    rounds: 3,
    speedMultiplier: 1.0,
  },
  {
    id: 'MOCK_GATE_2',
    mode: 'MOCK',
    minigameType: 'QUANTUM_RING_ALIGN',
    requiredObstacle: 2,
    title: 'Chamber 02 Quantum Dial Lock',
    subtitle: 'Diagnostics Wing → Quantum Relay Vault',
    briefing: 'Freeze all 3 rotating concentric quantum rings inside the top green alignment notch to unseal Chamber 03.',
    controlsHint: 'Press Space or click Lock Ring as the active ring pointer crosses the top green notch.',
    rounds: 3,
    speedMultiplier: 1.0,
  },
  {
    id: 'MOCK_GATE_3',
    mode: 'MOCK',
    minigameType: 'EMP_CORE_INTERCEPTOR',
    requiredObstacle: 3,
    title: 'Chamber 03 Cyber Threat Interceptor',
    subtitle: 'Quantum Relay Vault → Simulation Core',
    briefing: 'Defend the Mock Core for 12 seconds: click or tap incoming red EMP drones before they collide with the central reactor.',
    controlsHint: 'Click or tap each red EMP node on the radar grid to fire a cyan interceptor beam.',
    rounds: 1,
    speedMultiplier: 1.0,
    surviveSeconds: 12,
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
