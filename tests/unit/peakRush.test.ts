import { describe, expect, it } from 'vitest';
import {
  computePeakRushGrade,
  generatePeakRushChallenge,
  getStreakMultiplier,
  INITIAL_RIVALS,
  SUMMIT_TARGET_METERS,
  type PeakBreachKind,
} from '../../src/components/arcade/peakRushChallenges.ts';

function isHexPathSolvable(
  gridSize: number,
  startIndex: number,
  coreIndex: number,
  relayIndices: number[],
  blockedIndices: number[]
): boolean {
  const blocked = new Set(blockedIndices);
  if (blocked.has(startIndex) || blocked.has(coreIndex)) return false;
  for (const r of relayIndices) {
    if (blocked.has(r)) return false;
  }

  // BFS connectivity check: every relay and core must be reachable from start without stepping on blocked cells
  const visited = new Set<number>([startIndex]);
  const queue: number[] = [startIndex];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const row = Math.floor(cur / gridSize);
    const col = cur % gridSize;
    const neighbors = [
      [row - 1, col],
      [row + 1, col],
      [row, col - 1],
      [row, col + 1],
    ];
    for (const [nr, nc] of neighbors) {
      if (nr < 0 || nr >= gridSize || nc < 0 || nc >= gridSize) continue;
      const ni = nr * gridSize + nc;
      if (blocked.has(ni) || visited.has(ni)) continue;
      visited.add(ni);
      queue.push(ni);
    }
  }
  return visited.has(coreIndex) && relayIndices.every((r) => visited.has(r));
}

describe('Peak Rush challenge engine & progression math', () => {
  it('generates valid, solvable challenges across all 5 breach kinds and respects lastKind rotation', () => {
    const seen = new Set<PeakBreachKind>();
    let lastKind: PeakBreachKind | undefined;

    for (let i = 0; i < 120; i++) {
      const altitude = (i % 5) * 260;
      const ch = generatePeakRushChallenge(altitude, lastKind);
      if (lastKind) {
        expect(ch.kind).not.toBe(lastKind);
      }
      lastKind = ch.kind;
      seen.add(ch.kind);

      switch (ch.kind) {
        case 'HEX_PATH': {
          expect(ch.gridSize).toBe(4);
          expect(ch.startIndex).toBeGreaterThanOrEqual(0);
          expect(ch.startIndex).toBeLessThan(16);
          expect(ch.coreIndex).toBeGreaterThanOrEqual(0);
          expect(ch.coreIndex).toBeLessThan(16);
          expect(ch.startIndex).not.toBe(ch.coreIndex);
          expect(
            isHexPathSolvable(
              ch.gridSize,
              ch.startIndex,
              ch.coreIndex,
              ch.relayIndices,
              ch.blockedIndices
            )
          ).toBe(true);
          break;
        }
        case 'FREQUENCY_SNAP': {
          expect(ch.targetStart).toBeGreaterThanOrEqual(10);
          expect(ch.targetEnd).toBeLessThanOrEqual(95);
          expect(ch.targetEnd).toBeGreaterThan(ch.targetStart);
          expect(ch.perfectCenter).toBeGreaterThanOrEqual(ch.targetStart);
          expect(ch.perfectCenter).toBeLessThanOrEqual(ch.targetEnd);
          expect(ch.speed).toBeGreaterThan(0);
          break;
        }
        case 'NEURAL_FLASH': {
          expect(ch.sequence.length).toBeGreaterThanOrEqual(3);
          expect(ch.sequence.length).toBeLessThanOrEqual(4);
          expect(new Set(ch.sequence).size).toBe(ch.sequence.length);
          for (const cell of ch.sequence) {
            expect(cell).toBeGreaterThanOrEqual(0);
            expect(cell).toBeLessThan(9);
          }
          break;
        }
        case 'BIT_GATE': {
          expect(ch.weights).toHaveLength(4);
          // Verify targetValue is achievable as a subset sum of weights
          let achievable = false;
          for (let mask = 1; mask < 16; mask++) {
            let sum = 0;
            for (let b = 0; b < 4; b++) {
              if ((mask >> b) & 1) sum += ch.weights[b];
            }
            if (sum === ch.targetValue) {
              achievable = true;
              break;
            }
          }
          expect(achievable).toBe(true);
          break;
        }
        case 'QUANTUM_SNAP': {
          expect(ch.options).toHaveLength(4);
          expect(new Set(ch.options).size).toBe(4);
          expect(ch.correctIndex).toBeGreaterThanOrEqual(0);
          expect(ch.correctIndex).toBeLessThan(4);
          break;
        }
      }
    }

    expect(seen.size).toBe(5);
  });

  it('scales Overdrive streak multipliers smoothly from 1x up to 5x', () => {
    expect(getStreakMultiplier(0)).toBe(1);
    expect(getStreakMultiplier(1)).toBe(1);
    expect(getStreakMultiplier(2)).toBe(1.5);
    expect(getStreakMultiplier(3)).toBe(2);
    expect(getStreakMultiplier(5)).toBe(3);
    expect(getStreakMultiplier(8)).toBe(5);
    expect(getStreakMultiplier(14)).toBe(5);
  });

  it('computes accurate Peak Rush grades and rival roster defaults', () => {
    expect(SUMMIT_TARGET_METERS).toBe(1000);
    expect(INITIAL_RIVALS).toHaveLength(4);

    expect(
      computePeakRushGrade({
        altitude: 1000,
        maxStreak: 6,
        breachesCleared: 14,
        rank: 1,
        wonSummit: true,
      }).grade
    ).toBe('S+ APEX');

    expect(
      computePeakRushGrade({
        altitude: 1000,
        maxStreak: 3,
        breachesCleared: 12,
        rank: 2,
        wonSummit: true,
      }).grade
    ).toBe('S');

    expect(
      computePeakRushGrade({
        altitude: 650,
        maxStreak: 3,
        breachesCleared: 9,
        rank: 3,
        wonSummit: false,
      }).grade
    ).toBe('A');

    expect(
      computePeakRushGrade({
        altitude: 180,
        maxStreak: 1,
        breachesCleared: 2,
        rank: 5,
        wonSummit: false,
      }).grade
    ).toBe('C');
  });
});
