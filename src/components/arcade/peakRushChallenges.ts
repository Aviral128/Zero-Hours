export type PeakRushMode = 'SPRINT_1000' | 'ENDLESS';

export type PeakBreachKind =
  | 'HEX_PATH'
  | 'FREQUENCY_SNAP'
  | 'NEURAL_FLASH'
  | 'BIT_GATE'
  | 'QUANTUM_SNAP';

export interface HexPathChallenge {
  id: string;
  kind: 'HEX_PATH';
  label: string;
  instruction: string;
  gridSize: 4;
  startIndex: number;
  coreIndex: number;
  relayIndices: number[];
  blockedIndices: number[];
}

export interface FrequencySnapChallenge {
  id: string;
  kind: 'FREQUENCY_SNAP';
  label: string;
  instruction: string;
  targetStart: number; // 0..100
  targetEnd: number;   // 0..100
  perfectCenter: number;
  speed: number;       // units per second
}

export interface NeuralFlashChallenge {
  id: string;
  kind: 'NEURAL_FLASH';
  label: string;
  instruction: string;
  sequence: number[]; // indices in 0..8
  flashMs: number;
}

export interface BitGateChallenge {
  id: string;
  kind: 'BIT_GATE';
  label: string;
  instruction: string;
  weights: [number, number, number, number];
  targetValue: number;
}

export interface QuantumSnapChallenge {
  id: string;
  kind: 'QUANTUM_SNAP';
  label: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export type PeakRushChallenge =
  | HexPathChallenge
  | FrequencySnapChallenge
  | NeuralFlashChallenge
  | BitGateChallenge
  | QuantumSnapChallenge;

export interface RivalClimber {
  id: string;
  name: string;
  color: string;
  altitude: number;
  baseSpeed: number; // meters per second
  burstPhase: number;
}

export const INITIAL_RIVALS: Omit<RivalClimber, 'altitude'>[] = [
  { id: 'aria', name: 'ARIA-7', color: '#38BDF8', baseSpeed: 11.2, burstPhase: 0.4 },
  { id: 'vex', name: 'VEX-09', color: '#A78BFA', baseSpeed: 13.8, burstPhase: 1.7 },
  { id: 'nova', name: 'NOVA-X', color: '#F472B6', baseSpeed: 16.4, burstPhase: 2.9 },
  { id: 'kronos', name: 'KRONOS', color: '#FBBF24', baseSpeed: 19.2, burstPhase: 4.1 },
];

export const SUMMIT_TARGET_METERS = 1000;

export function getStreakMultiplier(streak: number): number {
  if (streak >= 8) return 5;
  if (streak >= 5) return 3;
  if (streak >= 3) return 2;
  if (streak >= 2) return 1.5;
  return 1;
}

export function computePeakRushGrade(params: {
  altitude: number;
  maxStreak: number;
  breachesCleared: number;
  rank: number;
  wonSummit: boolean;
}): { grade: 'S+ APEX' | 'S' | 'A' | 'B' | 'C'; title: string; color: string } {
  const { altitude, maxStreak, rank, wonSummit } = params;
  if (wonSummit && rank === 1 && maxStreak >= 5) {
    return { grade: 'S+ APEX', title: 'Apex Spire Sovereign', color: '#00FF9D' };
  }
  if (wonSummit || altitude >= 900) {
    return { grade: 'S', title: 'Chrono-Spire Vanguard', color: '#00F0FF' };
  }
  if (altitude >= 600 || maxStreak >= 4) {
    return { grade: 'A', title: 'Overdrive Striker', color: '#FCD34D' };
  }
  if (altitude >= 320) {
    return { grade: 'B', title: 'Kinetic Runner', color: '#C4B5FD' };
  }
  return { grade: 'C', title: 'Rookie Climber', color: '#94A3B8' };
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

let seqCounter = 0;
function nextChallengeId(prefix: string): string {
  seqCounter += 1;
  return `${prefix}_${Date.now()}_${seqCounter}`;
}

/**
 * Generates a guaranteed-solvable 4x4 Pragmata Hex-Path cyber-breach circuit.
 */
function generateHexPathChallenge(difficulty: number): HexPathChallenge {
  const size = 4;
  // Build a clean random monotonic-ish path from left edge to right edge
  const startRow = randInt(0, size - 1);
  let r = startRow;
  let c = 0;
  const path: number[] = [r * size + c];
  const visited = new Set<number>(path);

  let guard = 0;
  while (c < size - 1 && guard < 40) {
    guard += 1;
    const candidates: Array<[number, number]> = [];
    // Bias moving right so path stays crisp and 4-7 steps long
    if (c + 1 < size && !visited.has(r * size + (c + 1))) {
      candidates.push([r, c + 1], [r, c + 1]);
    }
    if (r - 1 >= 0 && !visited.has((r - 1) * size + c)) {
      candidates.push([r - 1, c]);
    }
    if (r + 1 < size && !visited.has((r + 1) * size + c)) {
      candidates.push([r + 1, c]);
    }
    if (candidates.length === 0) break;
    const [nr, nc] = candidates[randInt(0, candidates.length - 1)];
    r = nr;
    c = nc;
    const idx = r * size + c;
    path.push(idx);
    visited.add(idx);
  }

  const startIndex = path[0];
  const coreIndex = path[path.length - 1];
  const middle = path.slice(1, -1);
  const relayCount = Math.min(middle.length, difficulty >= 2 ? 2 : 1);
  const relayIndices = shuffle(middle).slice(0, relayCount);

  const nonPathCells: number[] = [];
  for (let i = 0; i < size * size; i++) {
    if (!visited.has(i)) nonPathCells.push(i);
  }
  const blockCount = Math.min(nonPathCells.length, difficulty >= 2 ? 4 : 3);
  const blockedIndices = shuffle(nonPathCells).slice(0, blockCount);

  return {
    id: nextChallengeId('hex'),
    kind: 'HEX_PATH',
    label: 'HACK BREACH · CIRCUIT LINK',
    instruction:
      relayIndices.length > 0
        ? `Link START → through ${relayIndices.length} gold Relay${relayIndices.length > 1 ? 's' : ''} → CORE. Avoid red firewalls.`
        : 'Link START to CORE using adjacent tiles. Avoid red firewalls.',
    gridSize: 4,
    startIndex,
    coreIndex,
    relayIndices,
    blockedIndices,
  };
}

function generateFrequencySnapChallenge(difficulty: number): FrequencySnapChallenge {
  const width = Math.max(13, 24 - difficulty * 2.5);
  const targetStart = randInt(16, Math.floor(84 - width));
  const targetEnd = Math.round(targetStart + width);
  const perfectCenter = Math.round((targetStart + targetEnd) / 2);
  const speed = Math.min(138, 76 + difficulty * 14);

  return {
    id: nextChallengeId('freq'),
    kind: 'FREQUENCY_SNAP',
    label: 'SIGNAL SNAP · PHASE LOCK',
    instruction: 'Press SPACE or tap LOCK when the scanner hits the neon lock window!',
    targetStart,
    targetEnd,
    perfectCenter,
    speed,
  };
}

function generateNeuralFlashChallenge(difficulty: number): NeuralFlashChallenge {
  const len = difficulty >= 3 ? 4 : 3;
  const cells = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, len);
  return {
    id: nextChallengeId('mem'),
    kind: 'NEURAL_FLASH',
    label: 'NEURAL FLASH · PATTERN ECHO',
    instruction: `Memorize the ${len} flashing nodes, then tap them back in exact order.`,
    sequence: cells,
    flashMs: Math.max(1050, 1450 - difficulty * 90),
  };
}

function generateBitGateChallenge(difficulty: number): BitGateChallenge {
  const weights: [number, number, number, number] =
    difficulty >= 3 ? [16, 8, 4, 2] : [8, 4, 2, 1];
  // Pick a non-trivial combination (2 or 3 bits active)
  const bitMasks = [3, 5, 6, 7, 9, 10, 11, 12, 13, 14];
  const mask = bitMasks[randInt(0, bitMasks.length - 1)];
  let targetValue = 0;
  for (let i = 0; i < 4; i++) {
    if ((mask >> (3 - i)) & 1) {
      targetValue += weights[i];
    }
  }
  return {
    id: nextChallengeId('bit'),
    kind: 'BIT_GATE',
    label: 'REACTOR GATES · BINARY LOCK',
    instruction: `Toggle the power switches to output exactly ${targetValue} MW.`,
    weights,
    targetValue,
  };
}

function generateQuantumSnapChallenge(difficulty: number): QuantumSnapChallenge {
  const variant = randInt(0, 4);
  let prompt = '';
  let answer = '';
  let distractors: string[] = [];

  if (variant === 0) {
    // Fast kinetic sequence
    const start = randInt(2, 11);
    const step = randInt(3, 6 + difficulty * 2);
    const seq = [start, start + step, start + step * 2, start + step * 3];
    const nextVal = start + step * 4;
    prompt = `Complete the thruster pulse sequence:  ${seq.join('  →  ')}  →  ?`;
    answer = String(nextVal);
    distractors = [String(nextVal + step), String(nextVal - 2), String(nextVal + 3)];
  } else if (variant === 1) {
    // Quick modular / multiplication boost
    const a = randInt(4, 9 + difficulty * 2);
    const b = randInt(3, 8);
    const c = randInt(2, 9);
    const val = a * b + c;
    prompt = `Stabilize core voltage:  (${a} × ${b}) + ${c}  =  ?`;
    answer = String(val);
    distractors = [String(val + b), String(val - c), String(val + 2)];
  } else if (variant === 2) {
    // Powers / geometric surge
    const base = randInt(2, 3);
    const start = randInt(1, 3);
    const seq = [start, start * base, start * base * base, start * base * base * base];
    const nextVal = seq[3] * base;
    prompt = `Amplifier multiplier cascade:  ${seq.join('  →  ')}  →  ?`;
    answer = String(nextVal);
    distractors = [String(nextVal - base * 2), String(nextVal + base * 3), String(seq[3] + seq[2])];
  } else if (variant === 3) {
    // Logic gate truth snap
    const a = randInt(0, 1);
    const b = randInt(0, 1);
    const ops = [
      { name: 'AND', fn: (x: number, y: number) => x & y },
      { name: 'OR', fn: (x: number, y: number) => x | y },
      { name: 'XOR', fn: (x: number, y: number) => x ^ y },
      { name: 'NAND', fn: (x: number, y: number) => (x & y ? 0 : 1) },
    ];
    const op = ops[randInt(0, ops.length - 1)];
    const out = op.fn(a, b);
    prompt = `Logic firewall output:  (${a}  ${op.name}  ${b})  returns?`;
    answer = out === 1 ? '1 (HIGH)' : '0 (LOW)';
    distractors = [
      out === 1 ? '0 (LOW)' : '1 (HIGH)',
      'ERROR (NULL)',
      '2 (OVERFLOW)',
    ];
  } else {
    // Speed cipher shift (+1 / +2 letter shift)
    const words = ['APEX', 'CORE', 'NOVA', 'SYNC', 'FLUX', 'VOLT', 'PEAK', 'RUSH'];
    const word = words[randInt(0, words.length - 1)];
    const shift = randInt(1, 2);
    const encode = (w: string, s: number) =>
      w
        .split('')
        .map((ch) => String.fromCharCode(((ch.charCodeAt(0) - 65 + s) % 26) + 65))
        .join('');
    const encoded = encode(word, shift);
    prompt = `Cipher shift +${shift} decoded:  "${word}"  encrypts to?`;
    answer = encoded;
    distractors = [encode(word, shift + 1), encode(word, shift + 2), encode(word, 25)];
  }

  // Ensure unique 4 options
  const uniqueWrong = Array.from(new Set(distractors.filter((d) => d !== answer)));
  while (uniqueWrong.length < 3) {
    uniqueWrong.push(`${Number(answer) ? Number(answer) + uniqueWrong.length + 5 : `ALT-${uniqueWrong.length + 1}`}`);
  }
  const all = shuffle([answer, uniqueWrong[0], uniqueWrong[1], uniqueWrong[2]]) as [
    string,
    string,
    string,
    string,
  ];
  return {
    id: nextChallengeId('qsnap'),
    kind: 'QUANTUM_SNAP',
    label: 'QUANTUM SNAP · REFLEX CIPHER',
    prompt,
    options: all,
    correctIndex: all.indexOf(answer),
  };
}

export function generatePeakRushChallenge(
  altitude: number,
  lastKind?: PeakBreachKind
): PeakRushChallenge {
  const difficulty = Math.min(4, Math.floor(altitude / 250) + 1);
  const allKinds: PeakBreachKind[] = [
    'HEX_PATH',
    'FREQUENCY_SNAP',
    'NEURAL_FLASH',
    'BIT_GATE',
    'QUANTUM_SNAP',
  ];
  const pool = lastKind ? allKinds.filter((k) => k !== lastKind) : allKinds;
  const chosen = pool[randInt(0, pool.length - 1)];

  switch (chosen) {
    case 'HEX_PATH':
      return generateHexPathChallenge(difficulty);
    case 'FREQUENCY_SNAP':
      return generateFrequencySnapChallenge(difficulty);
    case 'NEURAL_FLASH':
      return generateNeuralFlashChallenge(difficulty);
    case 'BIT_GATE':
      return generateBitGateChallenge(difficulty);
    case 'QUANTUM_SNAP':
    default:
      return generateQuantumSnapChallenge(difficulty);
  }
}
