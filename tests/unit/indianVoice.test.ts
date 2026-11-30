import { describe, expect, it } from 'vitest';
import { scoreIndianVoiceCandidate } from '../../src/audio/soundEngine.ts';
import { generateSecMsGecV2 } from '../../src/server/services/edgeNeuralTts.ts';
import { CUTSCENES, getStudentSpokenName, personalizeDialogue } from '../../src/shared/cutscenes.ts';
import { createEchoIntercept } from '../../src/shared/echoReactions.ts';

const SAMPLE_VOICES = [
  { name: 'Google US English', lang: 'en-US' },
  { name: 'Google UK English Male', lang: 'en-GB' },
  { name: 'Microsoft David - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Neerja Online (Natural) - English (India)', lang: 'en-IN' },
  { name: 'Microsoft Prabhat Online (Natural) - English (India)', lang: 'en-IN' },
  { name: 'Veena (Enhanced)', lang: 'en-IN' },
  { name: 'Rishi (Enhanced)', lang: 'en-IN' },
  { name: 'Fred', lang: 'en-US' },
];

describe('Humanized Indian-Accent Voice Ranking & Student Name Personalization', () => {
  it('selects natural Indian female voice for TEMI over US/UK and male voices', () => {
    const ranked = [...SAMPLE_VOICES].sort(
      (a, b) => scoreIndianVoiceCandidate(b, 'TEMI') - scoreIndianVoiceCandidate(a, 'TEMI'),
    );
    expect(ranked[0].lang).toBe('en-IN');
    expect(ranked[0].name).toMatch(/Neerja|Veena/i);
    expect(ranked[ranked.length - 1].name).toBe('Fred');
  });

  it('selects natural Indian male voice for ECHO over US/UK and female voices', () => {
    const ranked = [...SAMPLE_VOICES].sort(
      (a, b) => scoreIndianVoiceCandidate(b, 'ECHO') - scoreIndianVoiceCandidate(a, 'ECHO'),
    );
    expect(ranked[0].lang).toBe('en-IN');
    expect(ranked[0].name).toMatch(/Prabhat|Rishi/i);
    expect(ranked[ranked.length - 1].name).toBe('Fred');
  });

  it('selects natural Indian male voice for NARRATOR and SYSTEM', () => {
    for (const speaker of ['NARRATOR', 'SYSTEM'] as const) {
      const ranked = [...SAMPLE_VOICES].sort(
        (a, b) => scoreIndianVoiceCandidate(b, speaker) - scoreIndianVoiceCandidate(a, speaker),
      );
      expect(ranked[0].lang).toBe('en-IN');
      expect(ranked[0].name).toMatch(/Prabhat|Rishi/i);
    }
  });

  it('selects natural Indian female voice for Dr. Mira Sen', () => {
    const ranked = [...SAMPLE_VOICES].sort(
      (a, b) => scoreIndianVoiceCandidate(b, 'MIRA') - scoreIndianVoiceCandidate(a, 'MIRA'),
    );
    expect(ranked[0].lang).toBe('en-IN');
    expect(ranked[0].name).toMatch(/Neerja|Veena/i);
  });

  it('replaces Operator with the logged-in student name in cutscenes and ECHO intercepts', () => {
    expect(getStudentSpokenName('Aarav Sharma')).toBe('Aarav');
    expect(getStudentSpokenName('A. Patel')).toBe('A Patel');

    const cs01Greeting = personalizeDialogue(CUTSCENES.CS01.beats[3].text, 'Aarav Sharma');
    expect(cs01Greeting).toContain('Welcome back, Aarav.');
    expect(cs01Greeting).not.toMatch(/\bOperator\b/i);

    const cs02Echo = personalizeDialogue(CUTSCENES.CS02.beats[5].text, 'Priya Verma');
    expect(cs02Echo).toContain('Priya');
    expect(cs02Echo).not.toMatch(/\bOperator\b/i);

    const intercept = createEchoIntercept('SECTOR_ENTER', 1, 'Rohan Deshmukh');
    expect(intercept.line).toContain('Rohan');
    expect(intercept.line).not.toMatch(/\bOperator\b/i);
  });

  it('generates valid v2 Sec-MS-GEC tokens for Edge Neural TTS', () => {
    const token = generateSecMsGecV2();
    expect(token).toMatch(/^[0-9A-F]{16}-[0-9A-F]{64}$/);
  });
});
