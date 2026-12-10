import { describe, expect, it } from 'vitest';
import {
  ALL_GATE_MINIGAMES,
  GATE_REWARD_CONFIG,
  MOCK_GATE_MINIGAMES,
  REAL_GATE_MINIGAMES,
  batteryPctToMs,
  getGateForChapterTransition,
  getGateMinigameById,
  getMockGateForObstacle,
} from '../../src/shared/gateMinigames.ts';
import { condenseChallengePrompt } from '../../src/shared/promptFormatter.ts';
import { CUTSCENES, MOCK_CUTSCENE_SEQUENCE, getMidCutsceneForObstacle } from '../../src/shared/cutscenes.ts';

describe('Gate-Breaker Minigames, Prompt Condenser & Expanded Mid-Chapter Cutscenes', () => {
  it('defines 4 Official inter-chapter gates and 3 refreshed Mock inter-chamber gates covering all 6 arcade engines', () => {
    expect(REAL_GATE_MINIGAMES.length).toBe(4);
    expect(MOCK_GATE_MINIGAMES.length).toBe(3);

    const types = new Set(ALL_GATE_MINIGAMES.map((g) => g.minigameType));
    expect(types.has('REACTOR_STABILIZER')).toBe(true);
    expect(types.has('KEYCARD_FREQUENCY')).toBe(true);
    expect(types.has('LASER_SHIELD_DODGE')).toBe(true);
    expect(types.has('NEURAL_GRID_MEMORY')).toBe(true);
    expect(types.has('QUANTUM_RING_ALIGN')).toBe(true);
    expect(types.has('EMP_CORE_INTERCEPTOR')).toBe(true);

    expect(getGateForChapterTransition(1, 2)?.id).toBe('GATE_CH1');
    expect(getGateForChapterTransition(2, 3)?.id).toBe('GATE_CH2');
    expect(getGateForChapterTransition(3, 4)?.id).toBe('GATE_CH3');
    expect(getGateForChapterTransition(4, 5)?.id).toBe('GATE_CH4');
    expect(getGateForChapterTransition(2, 1)).toBeUndefined();

    expect(getMockGateForObstacle(1)?.id).toBe('MOCK_GATE_1');
    expect(getMockGateForObstacle(1)?.minigameType).toBe('NEURAL_GRID_MEMORY');
    expect(getMockGateForObstacle(2)?.id).toBe('MOCK_GATE_2');
    expect(getMockGateForObstacle(2)?.minigameType).toBe('QUANTUM_RING_ALIGN');
    expect(getMockGateForObstacle(3)?.id).toBe('MOCK_GATE_3');
    expect(getMockGateForObstacle(3)?.minigameType).toBe('EMP_CORE_INTERCEPTOR');
    expect(getMockGateForObstacle(4)).toBeUndefined();

    expect(getGateMinigameById('GATE_CH2')?.minigameType).toBe('KEYCARD_FREQUENCY');
    expect(batteryPctToMs(20)).toBe(Math.round(0.2 * GATE_REWARD_CONFIG.PERSONAL_WINDOW_MS));
  });

  it('condenses verbose story-prefixed prompts without losing numbers, rules, or core questions', () => {
    const raw =
      'ECHO scrambled the auxiliary power logs. Calculate the total current I = V / R when V = 24V and R = 6 ohms. Solving this station unlocks Chamber 02.';
    const condensed = condenseChallengePrompt(raw);
    expect(condensed).toContain('24V');
    expect(condensed).toContain('6 ohms');
    expect(condensed).not.toMatch(/ECHO scrambled/i);
    expect(condensed).not.toMatch(/unlocks Chamber 02/i);
    expect(condensed.length).toBeLessThan(raw.length);

    // Short direct prompts remain untouched
    const shortPrompt = 'Find x if 3x + 5 = 20.';
    expect(condenseChallengePrompt(shortPrompt)).toBe(shortPrompt);
  });

  it('triggers mid-chapter cutscenes in both Official (4 mid-cutscenes) and Mock (2 mid-cutscenes) modes', () => {
    expect(getMidCutsceneForObstacle(2, false)).toBe('CS01B');
    expect(getMidCutsceneForObstacle(6, false)).toBe('CS02B');
    expect(getMidCutsceneForObstacle(10, false)).toBe('CS03B');
    expect(getMidCutsceneForObstacle(14, false)).toBe('CS04B');
    expect(getMidCutsceneForObstacle(4, false)).toBeNull();

    expect(getMidCutsceneForObstacle(2, true)).toBe('MCS01B');
    expect(getMidCutsceneForObstacle(3, true)).toBe('MCS02A');
    expect(getMidCutsceneForObstacle(1, true)).toBeNull();

    expect(MOCK_CUTSCENE_SEQUENCE).toEqual(['MCS01', 'MCS01B', 'MCS02A', 'MCS02']);
    for (const id of MOCK_CUTSCENE_SEQUENCE) {
      expect(CUTSCENES[id]).toBeDefined();
      expect(CUTSCENES[id].beats.length).toBeGreaterThanOrEqual(2);
    }
  });
});
