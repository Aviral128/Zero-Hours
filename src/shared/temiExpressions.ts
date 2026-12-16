import { IMAGE_ASSETS } from './imageAssets.ts';

export type TemiMood = 'CALM' | 'HAPPY' | 'ALERT' | 'THINKING';

/**
 * Photorealistic cinema-grade portrait for ECHO (used on Main Menu, Cutscenes, and HUD Intercepts).
 * Note: ECHO has NO physical walking/floating object inside the playable Phaser game world.
 */
export const ECHO_PORTRAIT_SRC = IMAGE_ASSETS.echoRealisticPortrait;

export const TEMI_EXPRESSIONS: Record<
  TemiMood,
  {
    src: string;
    label: string;
    borderClass: string;
    accentTextClass: string;
    glowShadow: string;
  }
> = {
  CALM: {
    src: IMAGE_ASSETS.temiRealisticCalm,
    label: 'TEMI · GUIDING',
    borderClass: 'border-[#00F0FF]/70',
    accentTextClass: 'text-[#35D9FF]',
    glowShadow: 'shadow-[0_0_24px_rgba(0,240,255,0.32)]',
  },
  HAPPY: {
    src: IMAGE_ASSETS.temiRealisticHappy,
    label: 'TEMI · CELEBRATING',
    borderClass: 'border-[#00FF9D]/80',
    accentTextClass: 'text-[#00FF9D]',
    glowShadow: 'shadow-[0_0_24px_rgba(0,255,157,0.34)]',
  },
  ALERT: {
    src: IMAGE_ASSETS.temiRealisticAlert,
    label: 'TEMI · ALERT',
    borderClass: 'border-[#FF2A5F]/85',
    accentTextClass: 'text-[#FF4267]',
    glowShadow: 'shadow-[0_0_26px_rgba(255,42,95,0.42)]',
  },
  THINKING: {
    src: IMAGE_ASSETS.temiRealisticThinking,
    label: 'TEMI · ANALYZING',
    borderClass: 'border-[#A78BFA]/80',
    accentTextClass: 'text-[#A78BFA]',
    glowShadow: 'shadow-[0_0_24px_rgba(167,139,250,0.34)]',
  },
};

export function inferTemiCutsceneMood(text: string, visualCue?: string): TemiMood {
  const lower = text.toLowerCase();
  if (
    visualCue === 'TEMI_GLITCH' ||
    visualCue === 'CORRUPT_STATIC' ||
    visualCue === 'EMERGENCY_LIGHTS' ||
    visualCue === 'TEMI_ECHO_DUEL' ||
    /\b(danger|warning|careful|broken|stopped|trapped|hurry|echo|lock|locked|alarm|shutdown|crash|attack|zero hour|wrong)\b/.test(lower)
  ) {
    return 'ALERT';
  }
  if (
    /\b(great|good job|well done|thank you|we did it|saved|working|restored|open now|unlocked|ready|safe|proud|welcome|nice)\b/.test(lower)
  ) {
    return 'HAPPY';
  }
  if (
    /\b(why|what|remember|memory|record|secret|clue|strange|archive|mira|check|find|look|think|mean|time|paradox|code|signal)\b/.test(lower) ||
    text.includes('?')
  ) {
    return 'THINKING';
  }
  return 'CALM';
}
