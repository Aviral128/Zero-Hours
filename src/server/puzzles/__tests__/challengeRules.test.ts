import { describe, expect, it } from 'vitest';
import { getChallengeMaxAttempts, isSingleAttemptChoiceChallenge } from '../../../shared/challengeRules.ts';
import { getChallengesForSet, TOTAL_QUESTION_SETS } from '../questionSets.ts';
import { MOCK_SERVER_CHALLENGES } from '../mockCatalog.ts';

describe('Single-Attempt Option Challenge Rules (Anti-Brute-Force)', () => {
  it('enforces maxAttempts = 1 on all finite-option stations across Official Sets 1–5', () => {
    for (let setNum = 1; setNum <= TOTAL_QUESTION_SETS; setNum++) {
      const challenges = getChallengesForSet(setNum);
      const singleAttemptStations = challenges.filter((c) => getChallengeMaxAttempts(c) === 1);
      const multiAttemptStations = challenges.filter((c) => getChallengeMaxAttempts(c) === null);

      expect(singleAttemptStations.length).toBe(22);
      expect(multiAttemptStations.length).toBe(78);

      for (const q of challenges) {
        const cfg = (q.interactiveConfig ?? {}) as Record<string, unknown>;
        const mode = String(cfg.mode ?? '').toUpperCase();
        const isFiniteOptionStation =
          q.category === 'TECHNICAL_DIAGNOSIS' ||
          q.category === 'HIDDEN_OBJECT' ||
          (q.category === 'LOCK_AND_KEY' && mode === 'SINGLE_TOKEN') ||
          (q.category === 'DETECTIVE' && (mode === 'CHOICE' || (!mode && Array.isArray(cfg.options))));

        if (isFiniteOptionStation) {
          expect(getChallengeMaxAttempts(q), `Set ${setNum} ${q.id} should be single-attempt`).toBe(1);
          expect(isSingleAttemptChoiceChallenge(q)).toBe(true);
        } else {
          expect(getChallengeMaxAttempts(q), `Set ${setNum} ${q.id} should allow constructive retries`).toBeNull();
          expect(isSingleAttemptChoiceChallenge(q)).toBe(false);
        }
      }
    }
  });

  it('enforces maxAttempts = 1 on all 4 finite-option stations in Mock Arena (M01, M02, M07, M12)', () => {
    const singleIds = MOCK_SERVER_CHALLENGES.filter((c) => getChallengeMaxAttempts(c) === 1).map((c) => c.id);
    expect(singleIds).toEqual(['M01', 'M02', 'M07', 'M12']);

    const constructiveIds = MOCK_SERVER_CHALLENGES.filter((c) => getChallengeMaxAttempts(c) === null).map((c) => c.id);
    expect(constructiveIds).toHaveLength(16);
    expect(constructiveIds).toContain('M03');
    expect(constructiveIds).toContain('M20');
  });

  it('never marks open-ended constructive engines as single-attempt', () => {
    const openEndedCases = [
      { category: 'WIRING', interactiveConfig: { mode: 'WIRE_MATCH' } },
      { category: 'MAZE', interactiveConfig: { mode: 'GRID_MAZE' } },
      { category: 'PYTHON_DEBUG', interactiveConfig: { initialCode: 'def f(): pass' } },
      { category: 'MATHEMATICS', interactiveConfig: { mode: 'NUMBER_INPUT' } },
      { category: 'PHYSICS', interactiveConfig: { mode: 'NUMBER_INPUT' } },
      { category: 'LOGIC', interactiveConfig: { mode: 'SWITCH_BANK' } },
      { category: 'LOGIC', interactiveConfig: { mode: 'BALANCE_SCALE' } },
      { category: 'RHYTHM', interactiveConfig: { mode: 'RHYTHM_PAD' } },
      { category: 'MEMORY', interactiveConfig: { mode: 'SIMON_SEQUENCE' } },
      { category: 'LOCK_AND_KEY', interactiveConfig: { mode: 'KEYPAD' } },
      { category: 'LOCK_AND_KEY', interactiveConfig: { mode: 'FINAL_PROTOCOL_RING' } },
      { category: 'DETECTIVE', interactiveConfig: { mode: 'TEXT_INPUT' } },
      { category: 'DETECTIVE', interactiveConfig: { mode: 'ORDER_ITEMS' } },
    ];

    for (const c of openEndedCases) {
      expect(getChallengeMaxAttempts(c)).toBeNull();
      expect(isSingleAttemptChoiceChallenge(c)).toBe(false);
    }
  });
});
