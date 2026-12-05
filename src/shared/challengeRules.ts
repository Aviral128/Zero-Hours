/**
 * Public competition attempt rules per station type.
 * Contains ZERO answer keys or validation secrets.
 *
 * Single-choice option stations (4-option multiple choice, faulty module diagnosis,
 * single-token selection, and hidden-object item collection) allow ONLY 1 attempt
 * so students must analyze the evidence instead of brute-forcing every option.
 */

export interface ChallengeRuleSubject {
  category: string;
  interactiveConfig?: Record<string, unknown> | null;
}

export function getChallengeMaxAttempts(challenge: ChallengeRuleSubject): number | null {
  const cfg = challenge.interactiveConfig ?? {};
  const mode = String(cfg.mode ?? '').toUpperCase();

  if (challenge.category === 'TECHNICAL_DIAGNOSIS') {
    return 1;
  }

  if (
    challenge.category === 'DETECTIVE' &&
    (mode === 'CHOICE' || (!mode && Array.isArray(cfg.options)))
  ) {
    return 1;
  }

  if (challenge.category === 'LOCK_AND_KEY' && mode === 'SINGLE_TOKEN') {
    return 1;
  }

  if (challenge.category === 'HIDDEN_OBJECT') {
    return 1;
  }

  return null;
}

export function isSingleAttemptChoiceChallenge(challenge: ChallengeRuleSubject): boolean {
  return getChallengeMaxAttempts(challenge) === 1;
}
