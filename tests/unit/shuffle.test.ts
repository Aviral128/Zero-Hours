import { describe, expect, it } from 'vitest';
import { getShuffledChallengeForStudent, getStudentSlotMapping } from '../../src/server/puzzles/shuffle.ts';
import { SERVER_CHALLENGES } from '../../src/server/puzzles/catalog.ts';

describe('Per-User Deterministic Question Set Shuffling', () => {
  it('returns the exact same mapping for the same student across calls', () => {
    const mapA = getStudentSlotMapping(101);
    const mapB = getStudentSlotMapping(101);
    expect(Array.from(mapA.entries())).toEqual(Array.from(mapB.entries()));
  });

  it('produces different shuffled orders for different students', () => {
    const map1 = getStudentSlotMapping(101);
    const map2 = getStudentSlotMapping(102);
    let differences = 0;
    for (const ch of SERVER_CHALLENGES) {
      if (map1.get(ch.id) !== map2.get(ch.id)) differences++;
    }
    expect(differences).toBeGreaterThan(20);
  });

  it('preserves chapter boundaries, covers all 100 unique questions, and pins Q100', () => {
    const map = getStudentSlotMapping(42);
    expect(map.size).toBe(100);
    expect(map.get('Q100')).toBe('Q100');

    const seenTargets = new Set<string>();
    for (const ch of SERVER_CHALLENGES) {
      const targetId = map.get(ch.id)!;
      expect(targetId).toBeTruthy();
      seenTargets.add(targetId);

      const resolved = getShuffledChallengeForStudent(42, ch.id);
      expect(resolved).not.toBeNull();
      expect(resolved!.effectiveDef.id).toBe(ch.id);
      expect(resolved!.effectiveDef.chapterNumber).toBe(ch.chapterNumber);
      expect(resolved!.effectiveDef.obstacleNumber).toBe(ch.obstacleNumber);
    }
    expect(seenTargets.size).toBe(100);
  });
});
