export type TemiMood = 'CALM' | 'HAPPY' | 'ALERT' | 'THINKING';

/**
 * Photorealistic cinema-grade portrait for ECHO (used on Main Menu, Cutscenes, and HUD Intercepts).
 * Note: ECHO has NO physical walking/floating object inside the playable Phaser game world.
 */
export const ECHO_PORTRAIT_SRC = '/src/assets/images/echo_realistic_portrait_1795832591344.jpg';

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
    src: '/src/assets/images/temi_realistic_calm_1795832586930.jpg',
    label: 'TEMI · GUIDING',
    borderClass: 'border-[#00F0FF]/75',
    accentTextClass: 'text-[#00F0FF]',
    glowShadow: 'shadow-[0_0_28px_rgba(0,240,255,0.22)]',
  },
  HAPPY: {
    src: '/src/assets/images/temi_realistic_happy_1795832587616.jpg',
    label: 'TEMI · CELEBRATING',
    borderClass: 'border-[#00FF9D]/85',
    accentTextClass: 'text-[#00FF9D]',
    glowShadow: 'shadow-[0_0_30px_rgba(0,255,157,0.28)]',
  },
  ALERT: {
    src: '/src/assets/images/temi_realistic_alert_1795832589549.jpg',
    label: 'TEMI · ALERT',
    borderClass: 'border-[#FF2A5F]/85',
    accentTextClass: 'text-[#FF4D79]',
    glowShadow: 'shadow-[0_0_30px_rgba(255,42,95,0.3)]',
  },
  THINKING: {
    src: '/src/assets/images/temi_realistic_thinking_1795832590990.jpg',
    label: 'TEMI · ANALYZING',
    borderClass: 'border-[#C4B5FD]/85',
    accentTextClass: 'text-[#C4B5FD]',
    glowShadow: 'shadow-[0_0_30px_rgba(196,181,253,0.28)]',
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
