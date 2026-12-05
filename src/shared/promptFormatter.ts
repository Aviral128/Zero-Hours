/**
 * Condenses verbose station instructions into crisp, instant-scan directives
 * without ever removing numbers, formulas, rules, or answer format constraints.
 * Narrative lore lives exclusively in voiced cutscenes.
 */

const PURE_STORY_OPENERS = [
  /^welcome to mock round \d+!?\s*/i,
  /^final round \d+ station!?\s*/i,
  /^you and temi just woke up[^.!?]*[.!?]\s*/i,
  /^alarms are blaring[^.!?]*[.!?]\s*/i,
  /^temi noticed a physically impossible[^.!?]*[.!?]\s*/i,
  /^echo (?:injected|scrambled|locked|spoofed|flooded|cut|hijacked|planted)[^.!?]*[.!?]\s*/i,
  /^deep inside [^,.!?]+,[^.!?]*[.!?]\s*/i,
  /^inside the [^,.!?]+,[^.!?]*[.!?]\s*/i,
];

const TRAILING_UNLOCK_FLUFF = [
  /\s*resolving this(?: station)? unlocks[^.!?]*[.!?]?\s*$/i,
  /\s*solving this(?: station)? unlocks[^.!?]*[.!?]?\s*$/i,
  /\s*completing this(?: station)? unlocks[^.!?]*[.!?]?\s*$/i,
];

function containsCriticalData(sentence: string): boolean {
  // Never drop a sentence containing numbers, math operators, explicit rules, or quoted code/values
  return /\d|[=×÷+\-<>]|`[^`]+`|ONLY if|Rule|formula|index|minutes|seconds|MHz|kHz|Hz|kg|m\/s/i.test(sentence);
}

export function condenseChallengePrompt(raw: string): string {
  let text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return text;

  // 1. Strip non-essential trailing unlock announcements (HUD handles unlock notices)
  for (const re of TRAILING_UNLOCK_FLUFF) {
    const candidate = text.replace(re, '').trim();
    if (candidate.length >= 24) {
      text = candidate;
    }
  }

  // 2. Strip purely atmospheric opening sentences when another actionable sentence follows
  for (const re of PURE_STORY_OPENERS) {
    const match = text.match(re);
    if (match) {
      const removed = match[0];
      const remainder = text.slice(removed.length).trim();
      if (remainder.length >= 28 && !containsCriticalData(removed)) {
        text = remainder;
      }
    }
  }

  // 3. Tighten common wordy lead-ins without changing meaning
  text = text
    .replace(/^Carefully check units,\s*/i, 'Check units, ')
    .replace(/^Read the [^,]+ below,\s*/i, '')
    .replace(/^Analyze how the difference between consecutive readings grows in the [^,]+,\s*then\s*/i, 'Find the pattern and ')
    .replace(/^Deduce the exact ([^ ]+) map from the [^ ]+ clues below and\s*/i, 'Use the clues to ')
    .replace(/^Calibrate the [^ ]+ lock receptor by inserting /i, 'Insert ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Capitalize first letter cleanly
  if (text.length > 0) {
    text = text[0].toUpperCase() + text.slice(1);
  }
  return text;
}
