/**
 * Original Web Audio API Cinematic Adaptive Sci-Fi Soundtrack, Boosted SFX & Natural Dialogue Voice Engine
 * Zero external audio files required — works 100% offline in school LAN mode at 400+ concurrent players.
 */
import type { VoiceMode } from '../shared/types.ts';
import { prepareTextForSpeech } from '../shared/speechPronunciation.ts';

export type AmbientMood = 'TITLE' | 'EXPLORE' | 'TENSE' | 'ARCHIVE' | 'PARADOX' | 'ZERO_HOUR' | 'REVELATION';
export type SpeechSpeaker = 'TEMI' | 'ECHO' | 'MIRA' | 'SYSTEM' | 'NARRATOR';

interface MoodScore {
  bpm: number;
  // 4-bar chord progression (frequencies in Hz)
  chords: number[][];
  // 4-bar root sub-bass notes (Hz)
  bassRoots: number[];
  // 16-step bass rhythm velocity (0 = rest, >0 = accent)
  bassPattern: number[];
  // 16-step bass octave lift (1 = root, 2 = +1 octave, 1.5 = fifth)
  bassOctave: number[];
  // 16-step arp note index into active chord/scale (-1 = rest)
  arpSteps: number[];
  // Optional high lead motif over 32 steps (Hz or 0 = rest)
  leadSteps: number[];
  // Percussion intensity & style
  kickSteps: number[];
  hatSteps: number[];
  snareSteps: number[];
  sonarStep?: number;
  tickMode?: boolean;
  padCutoff: number;
  arpCutoff: number;
  padWave: OscillatorType;
  bassWave: OscillatorType;
  reverbSend: number;
}

const SCORES: Record<AmbientMood, MoodScore> = {
  TITLE: {
    bpm: 92,
    // Dm9 -> Bbmaj7 -> Gm9 -> A7sus4
    chords: [
      [146.83, 174.61, 220.0, 261.63, 329.63],
      [116.54, 174.61, 220.0, 293.66, 349.23],
      [98.0, 146.83, 174.61, 233.08, 293.66],
      [110.0, 164.81, 220.0, 293.66, 329.63],
    ],
    bassRoots: [73.42, 58.27, 49.0, 55.0],
    bassPattern: [1, 0, 0, 0, 0, 0, 0.5, 0, 0.85, 0, 0, 0, 0, 0, 0.45, 0],
    bassOctave: [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1.5, 1],
    arpSteps: [0, -1, 2, -1, 3, -1, 4, -1, 2, -1, 3, -1, 1, -1, 4, -1],
    leadSteps: [
      587.33, 0, 0, 0, 659.25, 0, 523.25, 0, 440.0, 0, 0, 0, 0, 0, 0, 0,
      587.33, 0, 0, 0, 698.46, 0, 659.25, 0, 523.25, 0, 0, 0, 440.0, 0, 0, 0,
    ],
    kickSteps: [1, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0],
    hatSteps: [0, 0, 0.2, 0, 0, 0, 0.25, 0, 0, 0, 0.2, 0, 0, 0, 0.28, 0],
    snareSteps: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0, 0],
    padCutoff: 900,
    arpCutoff: 1900,
    padWave: 'sawtooth',
    bassWave: 'sawtooth',
    reverbSend: 0.55,
  },
  EXPLORE: {
    bpm: 108,
    // Am9 -> Fmaj7 -> Dm9 -> Em7 (Sleek cyberpunk infiltration groove)
    chords: [
      [110.0, 164.81, 196.0, 246.94, 329.63],
      [87.31, 130.81, 164.81, 220.0, 261.63],
      [146.83, 174.61, 220.0, 261.63, 329.63],
      [123.47, 164.81, 196.0, 246.94, 293.66],
    ],
    bassRoots: [55.0, 43.65, 73.42, 61.74],
    bassPattern: [1, 0, 0.65, 0, 0.85, 0, 0.6, 0.45, 1, 0, 0.65, 0, 0.8, 0, 0.7, 0.4],
    bassOctave: [1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 1.5, 1, 1, 1, 2, 1],
    arpSteps: [0, 2, 3, -1, 4, 2, -1, 3, 1, 2, 4, -1, 3, 2, 0, -1],
    leadSteps: [
      0, 0, 0, 0, 440.0, 0, 523.25, 0, 659.25, 0, 0, 0, 587.33, 0, 523.25, 0,
      0, 0, 0, 0, 440.0, 0, 493.88, 0, 523.25, 0, 0, 0, 392.0, 0, 0, 0,
    ],
    kickSteps: [1, 0, 0, 0, 0.85, 0, 0, 0, 1, 0, 0.4, 0, 0.85, 0, 0, 0],
    hatSteps: [0, 0.22, 0.42, 0.18, 0, 0.22, 0.45, 0.2, 0, 0.22, 0.42, 0.18, 0, 0.25, 0.48, 0.25],
    snareSteps: [0, 0, 0, 0, 0.45, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0.2],
    padCutoff: 1050,
    arpCutoff: 2200,
    padWave: 'sawtooth',
    bassWave: 'sawtooth',
    reverbSend: 0.42,
  },
  TENSE: {
    bpm: 118,
    // Cm9 -> Abmaj7 -> Fm9 -> G7sus4 (Covert Comms tension + sonar radar)
    chords: [
      [130.81, 155.56, 196.0, 233.08, 293.66],
      [103.83, 155.56, 196.0, 246.94, 311.13],
      [87.31, 130.81, 155.56, 207.65, 261.63],
      [98.0, 146.83, 196.0, 233.08, 293.66],
    ],
    bassRoots: [65.41, 51.91, 43.65, 49.0],
    bassPattern: [1, 0.5, 0.75, 0.4, 0.9, 0.5, 0.7, 0.45, 1, 0.5, 0.75, 0.4, 0.9, 0.55, 0.8, 0.5],
    bassOctave: [1, 1, 2, 1, 1, 1, 1.5, 1, 1, 1, 2, 1, 1, 2, 1.5, 1],
    arpSteps: [0, -1, 1, 2, -1, 3, 2, -1, 4, -1, 2, 1, -1, 3, 4, -1],
    leadSteps: [
      523.25, 0, 0, 0, 0, 0, 466.16, 0, 392.0, 0, 0, 0, 0, 0, 0, 0,
      587.33, 0, 0, 0, 622.25, 0, 523.25, 0, 466.16, 0, 0, 0, 392.0, 0, 0, 0,
    ],
    kickSteps: [1, 0, 0, 0.45, 0.8, 0, 0, 0, 1, 0, 0.55, 0, 0.85, 0, 0.35, 0],
    hatSteps: [0.3, 0.18, 0.5, 0.22, 0.3, 0.18, 0.52, 0.22, 0.3, 0.18, 0.5, 0.22, 0.3, 0.25, 0.55, 0.3],
    snareSteps: [0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0],
    sonarStep: 12,
    padCutoff: 950,
    arpCutoff: 2400,
    padWave: 'sawtooth',
    bassWave: 'sawtooth',
    reverbSend: 0.44,
  },
  ARCHIVE: {
    bpm: 96,
    // Em9 -> Cmaj9 -> Am9 -> B7sus4 (Ethereal memory vault bells & warm strings)
    chords: [
      [164.81, 196.0, 246.94, 293.66, 369.99],
      [130.81, 196.0, 246.94, 293.66, 329.63],
      [110.0, 164.81, 196.0, 246.94, 329.63],
      [123.47, 164.81, 220.0, 246.94, 329.63],
    ],
    bassRoots: [82.41, 65.41, 55.0, 61.74],
    bassPattern: [1, 0, 0, 0, 0.6, 0, 0, 0, 0.85, 0, 0, 0, 0.55, 0, 0.4, 0],
    bassOctave: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 1, 2, 1],
    arpSteps: [0, -1, 2, 4, -1, 3, -1, 2, 1, -1, 3, 4, -1, 2, 0, -1],
    leadSteps: [
      659.25, 0, 0, 0, 739.99, 0, 783.99, 0, 659.25, 0, 0, 0, 587.33, 0, 0, 0,
      523.25, 0, 0, 0, 587.33, 0, 659.25, 0, 493.88, 0, 0, 0, 0, 0, 0, 0,
    ],
    kickSteps: [0.85, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0, 0, 0, 0, 0.35, 0],
    hatSteps: [0, 0, 0.25, 0, 0.18, 0, 0.28, 0, 0, 0, 0.25, 0, 0.2, 0, 0.3, 0.15],
    snareSteps: [0, 0, 0, 0, 0.32, 0, 0, 0, 0, 0, 0, 0, 0.35, 0, 0, 0],
    padCutoff: 1100,
    arpCutoff: 2800,
    padWave: 'triangle',
    bassWave: 'triangle',
    reverbSend: 0.62,
  },
  PARADOX: {
    bpm: 122,
    // F#m9 -> Dmaj7 -> Bm9 -> C#7 (Quantum anomaly dark synthwave)
    chords: [
      [185.0, 220.0, 277.18, 329.63, 415.3],
      [146.83, 185.0, 220.0, 277.18, 369.99],
      [123.47, 185.0, 220.0, 277.18, 293.66],
      [138.59, 174.61, 207.65, 246.94, 329.63],
    ],
    bassRoots: [46.25, 73.42, 61.74, 69.3],
    bassPattern: [1, 0.55, 0.85, 0.45, 0.9, 0.5, 0.85, 0.5, 1, 0.55, 0.85, 0.45, 0.9, 0.6, 0.85, 0.6],
    bassOctave: [1, 2, 1, 1.5, 1, 2, 1, 1, 1, 2, 1.5, 1, 1, 2, 1, 2],
    arpSteps: [0, 3, 1, 4, 2, -1, 3, 1, 4, 2, 0, 3, -1, 4, 2, 1],
    leadSteps: [
      739.99, 0, 659.25, 0, 554.37, 0, 0, 0, 659.25, 0, 739.99, 0, 830.61, 0, 0, 0,
      739.99, 0, 659.25, 0, 587.33, 0, 554.37, 0, 493.88, 0, 0, 0, 0, 0, 0, 0,
    ],
    kickSteps: [1, 0, 0, 0.5, 0.9, 0, 0, 0, 1, 0, 0.55, 0, 0.9, 0, 0.4, 0],
    hatSteps: [0.35, 0.22, 0.55, 0.28, 0.35, 0.22, 0.55, 0.3, 0.35, 0.22, 0.55, 0.28, 0.35, 0.3, 0.6, 0.38],
    snareSteps: [0, 0, 0, 0, 0.62, 0, 0, 0.2, 0, 0, 0, 0, 0.65, 0, 0, 0.25],
    padCutoff: 1200,
    arpCutoff: 2700,
    padWave: 'sawtooth',
    bassWave: 'sawtooth',
    reverbSend: 0.45,
  },
  ZERO_HOUR: {
    bpm: 130,
    // Cm -> Bb -> Ab -> G (High-stakes chronometer countdown thriller)
    chords: [
      [130.81, 155.56, 196.0, 261.63, 311.13],
      [116.54, 146.83, 174.61, 233.08, 293.66],
      [103.83, 130.81, 155.56, 207.65, 261.63],
      [98.0, 123.47, 146.83, 196.0, 246.94],
    ],
    bassRoots: [65.41, 58.27, 51.91, 49.0],
    bassPattern: [1, 0.7, 0.85, 0.65, 1, 0.7, 0.85, 0.65, 1, 0.7, 0.85, 0.65, 1, 0.75, 0.9, 0.8],
    bassOctave: [1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 2, 1.5, 2],
    arpSteps: [0, 2, 3, 4, 2, 3, 4, 1, 0, 2, 3, 4, 3, 2, 4, 3],
    leadSteps: [
      523.25, 0, 0, 587.33, 622.25, 0, 523.25, 0, 783.99, 0, 0, 0, 698.46, 0, 622.25, 0,
      587.33, 0, 0, 622.25, 698.46, 0, 587.33, 0, 783.99, 0, 698.46, 0, 523.25, 0, 0, 0,
    ],
    kickSteps: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0.5, 0],
    hatSteps: [0.42, 0.26, 0.62, 0.28, 0.42, 0.26, 0.62, 0.3, 0.42, 0.26, 0.62, 0.28, 0.42, 0.32, 0.65, 0.4],
    snareSteps: [0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0.75, 0, 0.3, 0.35],
    tickMode: true,
    padCutoff: 1450,
    arpCutoff: 3000,
    padWave: 'sawtooth',
    bassWave: 'sawtooth',
    reverbSend: 0.4,
  },
  REVELATION: {
    bpm: 100,
    // Cmaj9 -> Am9 -> Fmaj9 -> G6 (Warm uplifting victory & dawn)
    chords: [
      [130.81, 164.81, 196.0, 246.94, 293.66],
      [110.0, 164.81, 196.0, 246.94, 329.63],
      [87.31, 130.81, 164.81, 220.0, 261.63],
      [98.0, 146.83, 196.0, 246.94, 329.63],
    ],
    bassRoots: [65.41, 55.0, 43.65, 49.0],
    bassPattern: [1, 0, 0, 0, 0.6, 0, 0, 0, 0.85, 0, 0, 0, 0.55, 0, 0.5, 0],
    bassOctave: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 1],
    arpSteps: [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 3, 4, 3, 2, 4, -1],
    leadSteps: [
      523.25, 0, 0, 0, 659.25, 0, 783.99, 0, 987.77, 0, 0, 0, 880.0, 0, 783.99, 0,
      659.25, 0, 0, 0, 783.99, 0, 880.0, 0, 1046.5, 0, 0, 0, 0, 0, 0, 0,
    ],
    kickSteps: [0.85, 0, 0, 0, 0, 0, 0, 0, 0.75, 0, 0, 0, 0, 0, 0, 0],
    hatSteps: [0, 0, 0.28, 0, 0, 0, 0.3, 0, 0, 0, 0.28, 0, 0, 0, 0.35, 0],
    snareSteps: [0, 0, 0, 0, 0.38, 0, 0, 0, 0, 0, 0, 0, 0.42, 0, 0, 0],
    padCutoff: 1400,
    arpCutoff: 2900,
    padWave: 'triangle',
    bassWave: 'triangle',
    reverbSend: 0.6,
  },
};

const ROBOTIC_VOICE_PENALTY =
  /espeak|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|fred|good news|hysterical|junior|kathy|organ|princess|ralph|trinoids|whisper|wobble|zarvox|superstar|jester/i;

const INDIAN_LOCALE_RE = /^en[-_]in\b|india|indian/i;
const INDIAN_FEMALE_NAMES =
  /\b(neerja|veena|isha|sangeeta|kavya|heera|aditi|raveena|kajal|priya|ananya|aarti|meera|divya|shruti|swara)\b|en-in-x-(ena|enc|ene|end-female)/i;
const INDIAN_MALE_NAMES =
  /\b(prabhat|rishi|ravi|arjun|kabir|aarav|vikram|kunal|rohan|madhur|hemant|dev)\b|en-in-x-(end|ahp|ahd|enc-male)/i;

export function scoreIndianVoiceCandidate(
  v: { name: string; lang: string },
  speaker: SpeechSpeaker,
): number {
  const name = v.name || '';
  const lang = v.lang || '';
  let score = 0;

  // Strongly prioritize authentic Indian English (en-IN) voices for humanized Indian accent
  const isIndian = INDIAN_LOCALE_RE.test(lang) || INDIAN_LOCALE_RE.test(name);
  if (isIndian) score += 140;

  // Strongly reward modern neural / natural / enhanced human voices
  if (/natural|neural|online/i.test(name)) score += 62;
  if (/premium|enhanced|siri/i.test(name)) score += 50;
  if (/google/i.test(name)) score += 42;
  if (ROBOTIC_VOICE_PENALTY.test(name)) score -= 120;
  if (/microsoft (david|zira|mark)/i.test(name)) score -= 24;

  if (speaker === 'ECHO') {
    // Deep, composed, charismatic Indian male human voice
    if (INDIAN_MALE_NAMES.test(name)) score += 75;
    if (/daniel|google uk english male|andrew|brian|ryan|guy|alex|oliver|arthur|aaron|evan|nathan|reed|christopher|liam|davis/i.test(name)) {
      score += 28;
    }
    if (/\bmale\b/i.test(name) && !/female/i.test(name)) score += 20;
    if (/female|neerja|veena|isha|sangeeta|kavya|heera|aditi|aria|jenny|samantha|ava|zoe|karen|victoria|sonia|libby|moira/i.test(name)) {
      score -= 45;
    }
  } else if (speaker === 'TEMI') {
    // Warm, friendly, expressive Indian female human voice
    if (INDIAN_FEMALE_NAMES.test(name)) score += 75;
    if (/neerja|veena|isha|sangeeta/i.test(name)) score += 16;
    if (/aria|jenny|ava|zoe|samantha|google us english|emma|michelle|clara|nova|allison|victoria/i.test(name)) {
      score += 24;
    }
    if (/female/i.test(name)) score += 18;
    if (/\bmale\b|prabhat|rishi|ravi|daniel|guy|ryan|david|mark/i.test(name)) score -= 45;
  } else if (speaker === 'MIRA') {
    // Refined, poised Indian female scientist voice
    if (/\b(veena|sangeeta|isha|heera|neerja|aditi|raveena)\b/i.test(name)) score += 75;
    if (/sonia|libby|google uk english female|serena|kate|karen|moira|tessa|fiona/i.test(name)) {
      score += 26;
    }
    if (/female/i.test(name)) score += 16;
    if (/\bmale\b|prabhat|rishi|ravi|daniel|guy|ryan|david|mark/i.test(name)) score -= 40;
  } else {
    // SYSTEM / NARRATOR: deep, warm cinematic Indian male storyteller
    if (INDIAN_MALE_NAMES.test(name)) score += 75;
    if (/daniel|google uk english male|andrew|brian|ryan|guy|oliver|arthur/i.test(name)) score += 26;
    if (/\bmale\b/i.test(name) && !/female/i.test(name)) score += 20;
    if (/female|neerja|veena|isha|sangeeta|kavya|heera|aditi|aria|jenny|samantha|ava|zoe|sonia|libby/i.test(name)) {
      score -= 42;
    }
  }

  return score;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private delayLeft: DelayNode | null = null;
  private delayRight: DelayNode | null = null;
  private delaySend: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Sequencer state
  private schedulerInterval: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private currentMood: AmbientMood | null = null;

  // Voice bed (subtle comms ambience during dialogue)
  private activeVoiceBedStop: (() => void) | null = null;
  private speechGen = 0;
  private speechChunkTimer: number | null = null;
  private voiceMode: VoiceMode = 'NATURAL';
  private activeAudio: HTMLAudioElement | null = null;
  private activeVoiceAbort: AbortController | null = null;
  private neuralVoiceAvailable: boolean | null = null;
  private neuralAudioCache = new Map<string, string>();
  private neuralInFlight = new Map<string, Promise<string | null>>();

  private masterVol = 0.95;
  private musicVol = 0.72;
  private sfxVol = 1.0;
  private lastFootstepMs = 0;
  private lastHoverMs = 0;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private userUnlocked = false;
  private pendingMood: AmbientMood | null = null;
  private unlockListeners = new Set<() => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockAudio = () => {
        if (this.userUnlocked) return;
        this.userUnlocked = true;
        window.removeEventListener('pointerdown', unlockAudio, true);
        window.removeEventListener('keydown', unlockAudio, true);
        const moodToStart = this.pendingMood;
        this.pendingMood = null;
        if (moodToStart) {
          this.startAmbient(moodToStart);
        } else if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        this.unlockListeners.forEach((cb) => {
          try {
            cb();
          } catch {
            // ignore
          }
        });
      };
      window.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
      window.addEventListener('keydown', unlockAudio, { capture: true, passive: true });

      if ('speechSynthesis' in window) {
        const loadVoices = () => {
          try {
            this.cachedVoices = window.speechSynthesis.getVoices() || [];
          } catch {
            this.cachedVoices = [];
          }
        };
        loadVoices();
        window.speechSynthesis.onvoiceschanged = loadVoices;
      }

      // Probe once whether server-side neural Indian TTS is configured (zero overhead in offline LAN mode)
      if (typeof fetch === 'function') {
        fetch('/api/voice/status')
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && typeof data.neuralAvailable === 'boolean') {
              this.neuralVoiceAvailable = data.neuralAvailable;
            }
          })
          .catch(() => {
            // Keep null so playback retries once the server is reachable
          });
      }
    }
  }

  isAudioUnlocked(): boolean {
    return this.userUnlocked;
  }

  unlockNow(): boolean {
    if (!this.userUnlocked) {
      this.userUnlocked = true;
      const moodToStart = this.pendingMood;
      this.pendingMood = null;
      if (moodToStart) {
        this.startAmbient(moodToStart);
      }
      this.unlockListeners.forEach((cb) => {
        try {
          cb();
        } catch {
          // ignore
        }
      });
    }
    const ctx = this.ensureContext();
    return Boolean(ctx);
  }

  onUnlock(cb: () => void): () => void {
    this.unlockListeners.add(cb);
    return () => {
      this.unlockListeners.delete(cb);
    };
  }

  private buildImpulseResponse(ctx: AudioContext, durationSec = 2.3, decay = 2.6): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        // Gentle low-pass damping inside reverb tail for warm dark cinematic space
        const white = (Math.random() * 2 - 1) * env;
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp;
      }
    }
    return impulse;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.userUnlocked) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.musicDuckGain = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.compressor = this.ctx.createDynamicsCompressor();

      // Master studio glue compressor/limiter
      this.compressor.threshold.setValueAtTime(-11, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(16, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(5, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.006, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.2, this.ctx.currentTime);

      this.masterGain.gain.value = this.masterVol;
      this.musicGain.gain.value = this.musicVol * 1.28;
      this.musicDuckGain.gain.value = 1.0;
      this.musicBus.gain.value = 1.0;
      this.sfxGain.gain.value = this.sfxVol * 1.85;

      // Algorithmic stereo reverb bus
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.buildImpulseResponse(this.ctx, 2.3, 2.6);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.45;
      this.reverbNode.connect(this.reverbGain);
      this.reverbGain.connect(this.musicDuckGain);

      // Stereo ping-pong echo delay bus for shimmering arps & leads
      this.delaySend = this.ctx.createGain();
      this.delaySend.gain.value = 0.32;
      this.delayLeft = this.ctx.createDelay(1.0);
      this.delayRight = this.ctx.createDelay(1.0);
      this.delayLeft.delayTime.value = 0.28;
      this.delayRight.delayTime.value = 0.42;

      const fbLeft = this.ctx.createGain();
      const fbRight = this.ctx.createGain();
      fbLeft.gain.value = 0.32;
      fbRight.gain.value = 0.28;

      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2100;

      const merger = this.ctx.createChannelMerger(2);
      this.delaySend.connect(delayFilter);
      delayFilter.connect(this.delayLeft);
      delayFilter.connect(this.delayRight);

      this.delayLeft.connect(fbLeft);
      fbLeft.connect(this.delayRight);
      this.delayRight.connect(fbRight);
      fbRight.connect(this.delayLeft);

      this.delayLeft.connect(merger, 0, 0);
      this.delayRight.connect(merger, 0, 1);
      merger.connect(this.musicDuckGain);

      // Dry music bus -> ducking stage -> user music volume -> compressor
      this.musicBus.connect(this.musicDuckGain);
      this.musicDuckGain.connect(this.musicGain);
      this.musicGain.connect(this.compressor);

      // SFX bus -> compressor -> master -> destination
      this.sfxGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-generate 1.5s white noise buffer for percussion, radio squelch & hydraulic SFX
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolumes(master: number, music: number, sfx: number) {
    this.masterVol = Math.max(0, Math.min(1, master));
    this.musicVol = Math.max(0, Math.min(1, music));
    this.sfxVol = Math.max(0, Math.min(1, sfx));
    if (this.masterGain) this.masterGain.gain.value = this.masterVol;
    if (this.musicGain) this.musicGain.gain.value = this.musicVol * 1.28;
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVol * 1.85;
    if (this.masterVol <= 0.01) {
      this.stopSpeech();
    }
  }

  setVoiceMode(mode: VoiceMode) {
    this.voiceMode = mode;
    if (mode === 'OFF') {
      this.stopSpeech();
    }
  }

  private duckMusic(ducked: boolean) {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setValueAtTime(this.musicDuckGain.gain.value, now);
    this.musicDuckGain.gain.linearRampToValueAtTime(ducked ? 0.3 : 1.0, now + (ducked ? 0.18 : 0.65));
  }

  /**
   * Score available system/browser voices so humanized Indian English (en-IN) natural/neural
   * voices are strongly prioritized for TEMI, ECHO, and MIRA, while rejecting robotic desktop voices.
   */
  private pickNaturalVoice(speaker: SpeechSpeaker): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = this.cachedVoices.length > 0 ? this.cachedVoices : window.speechSynthesis.getVoices() || [];
    const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    if (enVoices.length === 0) return null;

    const ranked = [...enVoices].sort(
      (a, b) => scoreIndianVoiceCandidate(b, speaker) - scoreIndianVoiceCandidate(a, speaker),
    );
    return ranked[0] || enVoices[0];
  }

  /**
   * Subtle sci-fi comms open/close chirp + atmospheric bed underneath character speech
   * so voice transmissions sound integrated into the facility audio world.
   */
  private playCommsFrame(speaker: SpeechSpeaker, edge: 'OPEN' | 'CLOSE') {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    if (edge === 'OPEN') {
      if (speaker === 'ECHO') {
        // Clean, smooth low-sine cinematic intercom tone (no harsh buzz or static)
        this.playTone(220.0, 0.14, 'sine', 0.065);
        setTimeout(() => this.playTone(196.0, 0.16, 'sine', 0.05), 55);
      } else if (speaker === 'TEMI') {
        // Warm holographic link-open shimmer
        this.playTone(659.25, 0.07, 'sine', 0.08);
        setTimeout(() => this.playTone(880, 0.09, 'sine', 0.07), 38);
      } else if (speaker === 'MIRA') {
        // Soft archival chime
        this.playTone(440, 0.08, 'sine', 0.06);
      } else {
        this.playTone(587.33, 0.06, 'sine', 0.06);
      }
    } else {
      // Gentle clean end-of-transmission tone
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(speaker === 'ECHO' ? 220 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(speaker === 'ECHO' ? 165 : 340, now + 0.065);
      env.gain.setValueAtTime(0.032, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.075);
    }
  }

  private startVoiceBed(_speaker: SpeechSpeaker) {
    // Keep vocal channel crystal-clear and human-like with zero distracting oscillator hum
    this.stopVoiceBed();
  }

  private stopVoiceBed() {
    if (this.activeVoiceBedStop) {
      this.activeVoiceBedStop();
      this.activeVoiceBedStop = null;
    }
  }

  /**
   * Sci-fi non-TTS character vocal cadence blips (used in COMMS mode or when browser has no voices).
   */
  private playSciFiCommsCadence(
    text: string,
    speaker: SpeechSpeaker,
    gen: number,
    onDone?: () => void,
    speedMultiplier = 1,
  ) {
    const basePitch =
      speaker === 'ECHO' ? 210 : speaker === 'TEMI' ? 520 : speaker === 'MIRA' ? 390 : 310;
    const wave: OscillatorType = speaker === 'ECHO' ? 'sine' : speaker === 'TEMI' ? 'sine' : 'triangle';
    const wordCount = Math.min(22, Math.max(5, text.split(/\s+/).length));
    const stepMs = Math.max(60, Math.round(95 / speedMultiplier));

    this.duckMusic(true);
    this.playCommsFrame(speaker, 'OPEN');

    for (let i = 0; i < wordCount; i++) {
      window.setTimeout(() => {
        if (this.speechGen !== gen) return;
        const inflection = 0.88 + ((i * 37) % 10) * 0.032;
        this.playTone(basePitch * inflection, 0.068, wave, speaker === 'ECHO' ? 0.11 : 0.09);
      }, 90 + i * stepMs);
    }

    window.setTimeout(() => {
      if (this.speechGen !== gen) return;
      this.playCommsFrame(speaker, 'CLOSE');
      this.duckMusic(false);
      onDone?.();
    }, 180 + wordCount * stepMs);
  }

  private activeUtterance: SpeechSynthesisUtterance | null = null;

  private getNeuralCacheKey(speaker: SpeechSpeaker, text: string): string {
    return `${speaker}::${text}`;
  }

  private async fetchNeuralIndianAudioUrl(
    text: string,
    speaker: SpeechSpeaker,
    signal?: AbortSignal,
  ): Promise<string | null> {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
    if (this.neuralVoiceAvailable === false) return null;
    const clean = prepareTextForSpeech(text);
    if (!clean || clean.length > 420) return null;

    const key = this.getNeuralCacheKey(speaker, clean);
    const cached = this.neuralAudioCache.get(key);
    if (cached) return cached;

    const existing = this.neuralInFlight.get(key);
    if (existing) return existing;

    const reqPromise = (async () => {
      try {
        const timeoutCtrl = new AbortController();
        const timeoutId = window.setTimeout(() => timeoutCtrl.abort(), 9500);
        const onOuterAbort = () => timeoutCtrl.abort();
        signal?.addEventListener('abort', onOuterAbort, { once: true });

        try {
          const res = await fetch('/api/voice/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ speaker, text: clean }),
            signal: timeoutCtrl.signal,
          });
          if (res.status === 503) {
            this.neuralVoiceAvailable = false;
            return null;
          }
          if (!res.ok) return null;
          this.neuralVoiceAvailable = true;
          const blob = await res.blob();
          if (!blob || blob.size < 100) return null;
          const url = URL.createObjectURL(blob);
          if (this.neuralAudioCache.size >= 80) {
            const oldestKey = this.neuralAudioCache.keys().next().value;
            if (oldestKey) {
              const oldUrl = this.neuralAudioCache.get(oldestKey);
              if (oldUrl) URL.revokeObjectURL(oldUrl);
              this.neuralAudioCache.delete(oldestKey);
            }
          }
          this.neuralAudioCache.set(key, url);
          return url;
        } finally {
          clearTimeout(timeoutId);
          signal?.removeEventListener('abort', onOuterAbort);
        }
      } catch {
        return null;
      } finally {
        this.neuralInFlight.delete(key);
      }
    })();

    this.neuralInFlight.set(key, reqPromise);
    return reqPromise;
  }

  /**
   * Warm the client & server Indian-accented neural voice cache ahead of upcoming cutscene beats
   * so speaker transitions happen instantaneously.
   */
  prefetchDialogue(text: string, speaker: SpeechSpeaker = 'SYSTEM') {
    if (typeof window === 'undefined' || this.voiceMode !== 'NATURAL') return;
    if (this.neuralVoiceAvailable === false) return;
    const clean = prepareTextForSpeech(text);
    if (!clean || clean.length > 420) return;
    void this.fetchNeuralIndianAudioUrl(clean, speaker);
  }

  private speakWithBrowserIndianVoice(
    clean: string,
    speaker: SpeechSpeaker,
    effectiveVol: number,
    gen: number,
    finishOnce: () => void,
    speedMultiplier = 1,
  ) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.playSciFiCommsCadence(clean, speaker, gen, finishOnce, speedMultiplier);
      return;
    }

    // Split into natural spoken sentences so browser TTS breathes with realistic Indian conversational rhythm
    const chunks = clean
      .split(/(?<=[.!?—])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (chunks.length === 0) {
      finishOnce();
      return;
    }

    const voice = this.pickNaturalVoice(speaker);

    // Humanized conversational cadence calibrated for warm Indian English clarity & distinct gender separation if offline
    const profile: Record<SpeechSpeaker, { pitch: number; rate: number }> = {
      TEMI: { pitch: 1.12, rate: 0.99 },
      ECHO: { pitch: 0.85, rate: 0.94 },
      MIRA: { pitch: 1.04, rate: 0.93 },
      SYSTEM: { pitch: 0.88, rate: 0.9 },
      NARRATOR: { pitch: 0.88, rate: 0.9 },
    };
    const p = profile[speaker] || profile.SYSTEM;

    const speakChunk = (idx: number) => {
      if (this.speechGen !== gen) return;
      if (idx >= chunks.length) {
        this.stopVoiceBed();
        this.playCommsFrame(speaker, 'CLOSE');
        this.duckMusic(false);
        finishOnce();
        return;
      }

      try {
        const sentence = chunks[idx];
        const utter = new SpeechSynthesisUtterance(sentence);
        this.activeUtterance = utter;
        utter.lang = voice?.lang || 'en-IN';
        utter.volume = effectiveVol;

        // Expressive human inflection: warm lift on questions, grounded resolve on statements
        const isQuestion = sentence.endsWith('?');
        const isExclamation = sentence.endsWith('!');
        const pitchDelta = isQuestion ? 0.03 : isExclamation ? 0.015 : idx % 2 === 1 ? -0.015 : 0;
        const rateDelta = isQuestion ? 0.01 : idx === chunks.length - 1 ? -0.02 : 0;
        utter.pitch = Math.max(0.85, Math.min(1.14, p.pitch + pitchDelta));
        const baseRate = Math.max(0.84, Math.min(1.06, p.rate + rateDelta));
        utter.rate = Math.max(0.84, Math.min(1.3, baseRate * speedMultiplier));
        if (voice) utter.voice = voice;

        utter.onend = () => {
          if (this.speechGen !== gen) return;
          const pauseMs = Math.max(80, Math.round(155 / speedMultiplier));
          this.speechChunkTimer = window.setTimeout(() => speakChunk(idx + 1), pauseMs);
        };
        utter.onerror = () => {
          if (this.speechGen !== gen) return;
          this.stopVoiceBed();
          this.duckMusic(false);
          finishOnce();
        };

        window.speechSynthesis.speak(utter);
      } catch {
        this.stopVoiceBed();
        this.duckMusic(false);
        finishOnce();
      }
    };

    this.speechChunkTimer = window.setTimeout(() => speakChunk(0), Math.max(45, Math.round(90 / speedMultiplier)));
  }

  /**
   * Dictate story & character dialogues (TEMI, ECHO, MIRA, SYSTEM) with humanized Indian-accented
   * neural voice playback (server-cached Gemini 3.8 TTS), automatic seamless fallback to Indian
   * English (en-IN) browser speech synthesis, subtle comms framing, and automatic BGM ducking.
   * Returns true if voice/comms playback was started (and will invoke onDone upon completion).
   * Strictly used for story dialogues — never called for puzzle questions.
   */
  speakDialogue(
    text: string,
    speaker: SpeechSpeaker = 'SYSTEM',
    onDone?: () => void,
    options?: { speedMultiplier?: number },
  ): boolean {
    if (typeof window === 'undefined') return false;
    if (this.voiceMode === 'OFF') return false;
    const clean = prepareTextForSpeech(text);
    if (!clean) return false;
    const effectiveVol = Math.min(1, this.masterVol * Math.max(0.7, this.sfxVol));
    if (effectiveVol <= 0.02) return false;
    const speedMultiplier = Math.max(0.85, Math.min(1.35, options?.speedMultiplier ?? 1));

    this.stopSpeech();
    const gen = ++this.speechGen;
    let doneFired = false;
    const finishOnce = () => {
      if (doneFired || this.speechGen !== gen) return;
      doneFired = true;
      this.activeUtterance = null;
      this.activeAudio = null;
      this.activeVoiceAbort = null;
      onDone?.();
    };

    if (this.voiceMode === 'COMMS') {
      this.playSciFiCommsCadence(clean, speaker, gen, finishOnce, speedMultiplier);
      return true;
    }

    this.duckMusic(true);
    this.playCommsFrame(speaker, 'OPEN');
    this.startVoiceBed(speaker);

    // Try studio-quality server-cached humanized Indian accent voice first for character dialogue
    if (this.neuralVoiceAvailable !== false && clean.length <= 420) {
      const abortCtrl = new AbortController();
      this.activeVoiceAbort = abortCtrl;

      this.fetchNeuralIndianAudioUrl(clean, speaker, abortCtrl.signal)
        .then((audioUrl) => {
          if (this.speechGen !== gen) return;
          if (!audioUrl) {
            this.speakWithBrowserIndianVoice(clean, speaker, effectiveVol, gen, finishOnce, speedMultiplier);
            return;
          }

          const audio = new Audio(audioUrl);
          audio.volume = effectiveVol;
          audio.playbackRate = speedMultiplier;
          this.activeAudio = audio;

          audio.onended = () => {
            if (this.speechGen !== gen) return;
            this.stopVoiceBed();
            this.playCommsFrame(speaker, 'CLOSE');
            this.duckMusic(false);
            finishOnce();
          };
          audio.onerror = () => {
            if (this.speechGen !== gen) return;
            this.activeAudio = null;
            this.speakWithBrowserIndianVoice(clean, speaker, effectiveVol, gen, finishOnce, speedMultiplier);
          };

          const playPromise = audio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
              if (this.speechGen !== gen) return;
              this.activeAudio = null;
              this.speakWithBrowserIndianVoice(clean, speaker, effectiveVol, gen, finishOnce, speedMultiplier);
            });
          }
        })
        .catch(() => {
          if (this.speechGen !== gen) return;
          this.speakWithBrowserIndianVoice(clean, speaker, effectiveVol, gen, finishOnce, speedMultiplier);
        });

      return true;
    }

    this.speakWithBrowserIndianVoice(clean, speaker, effectiveVol, gen, finishOnce, speedMultiplier);
    return true;
  }

  stopSpeech() {
    this.speechGen++;
    this.activeUtterance = null;
    if (this.activeVoiceAbort) {
      try {
        this.activeVoiceAbort.abort();
      } catch {
        // ignore
      }
      this.activeVoiceAbort = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    if (this.speechChunkTimer !== null) {
      clearTimeout(this.speechChunkTimer);
      this.speechChunkTimer = null;
    }
    this.stopVoiceBed();
    this.duckMusic(false);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  setChapterMood(chapterNumber: number) {
    const map: Record<number, AmbientMood> = {
      1: 'EXPLORE',
      2: 'TENSE',
      3: 'ARCHIVE',
      4: 'PARADOX',
      5: 'ZERO_HOUR',
    };
    this.startAmbient(map[chapterNumber] || 'EXPLORE');
  }

  // ==================== MULTI-LAYER ADAPTIVE SCI-FI BGM ENGINE ====================

  private schedulePadChord(time: number, chord: number[], barDur: number, cfg: MoodScore) {
    if (!this.ctx || !this.musicBus || !this.reverbNode) return;
    const ctx = this.ctx;

    chord.forEach((hz, idx) => {
      // Stereo-detuned twin oscillators for rich lush cinematic synth pads
      const detunes = idx < 2 ? [-7, 7] : [0];
      detunes.forEach((det) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const env = ctx.createGain();

        osc.type = idx === 0 ? cfg.padWave : 'triangle';
        osc.frequency.setValueAtTime(hz, time);
        osc.detune.setValueAtTime(det, time);

        filter.type = 'lowpass';
        filter.Q.setValueAtTime(1.4, time);
        filter.frequency.setValueAtTime(cfg.padCutoff * 0.55, time);
        filter.frequency.linearRampToValueAtTime(cfg.padCutoff * 1.25, time + barDur * 0.55);
        filter.frequency.linearRampToValueAtTime(cfg.padCutoff * 0.6, time + barDur);

        const peak = idx === 0 ? 0.036 : 0.024;
        env.gain.setValueAtTime(0.0001, time);
        env.gain.linearRampToValueAtTime(peak, time + Math.min(0.95, barDur * 0.28));
        env.gain.setValueAtTime(peak * 0.85, time + barDur * 0.72);
        env.gain.exponentialRampToValueAtTime(0.0001, time + barDur + 0.55);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.musicBus!);
        env.connect(this.reverbNode!);

        osc.start(time);
        osc.stop(time + barDur + 0.62);
      });
    });
  }

  private scheduleBassNote(time: number, freq: number, velocity: number, stepDur: number, cfg: MoodScore) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;

    // Punchy sub-sine + resonant filtered synth bass layer
    const sub = ctx.createOscillator();
    const subEnv = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);
    subEnv.gain.setValueAtTime(0.0001, time);
    subEnv.gain.linearRampToValueAtTime(0.115 * velocity, time + 0.015);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 1.65);
    sub.connect(subEnv);
    subEnv.connect(this.musicBus);
    sub.start(time);
    sub.stop(time + stepDur * 1.75);

    const synth = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const synthEnv = ctx.createGain();
    synth.type = cfg.bassWave;
    synth.frequency.setValueAtTime(freq * 2, time);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(3.2, time);
    filter.frequency.setValueAtTime(220 + velocity * 580, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + stepDur * 1.4);

    synthEnv.gain.setValueAtTime(0.0001, time);
    synthEnv.gain.linearRampToValueAtTime(0.052 * velocity, time + 0.01);
    synthEnv.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 1.45);

    synth.connect(filter);
    filter.connect(synthEnv);
    synthEnv.connect(this.musicBus);
    synth.start(time);
    synth.stop(time + stepDur * 1.55);
  }

  private scheduleArpPluck(time: number, freq: number, stepDur: number, cfg: MoodScore) {
    if (!this.ctx || !this.musicBus || !this.delaySend || !this.reverbNode) return;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 2, time);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.0, time);
    filter.frequency.setValueAtTime(cfg.arpCutoff, time);
    filter.frequency.exponentialRampToValueAtTime(cfg.arpCutoff * 0.3, time + stepDur * 2.2);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.048, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 2.4);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.musicBus);
    env.connect(this.delaySend);
    env.connect(this.reverbNode);

    osc.start(time);
    osc.stop(time + stepDur * 2.5);
  }

  private scheduleLeadNote(time: number, freq: number, stepDur: number) {
    if (!this.ctx || !this.musicBus || !this.delaySend || !this.reverbNode) return;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    // Subtle expressive vibrato
    lfo.frequency.setValueAtTime(5.2, time);
    lfoGain.gain.setValueAtTime(3.2, time);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, time);

    const dur = stepDur * 3.8;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.042, time + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.musicBus);
    env.connect(this.delaySend);
    env.connect(this.reverbNode);

    osc.start(time);
    lfo.start(time);
    osc.stop(time + dur + 0.05);
    lfo.stop(time + dur + 0.05);
  }

  private scheduleKick(time: number, velocity: number) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.16 * velocity, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(env);
    env.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  private scheduleHat(time: number, velocity: number, crispTick = false) {
    if (!this.ctx || !this.musicBus || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(crispTick ? 5400 : 7200, time);

    const env = ctx.createGain();
    const dur = crispTick ? 0.032 : 0.048;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.045 * velocity, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.musicBus);
    src.start(time, Math.random() * 0.5, dur + 0.02);
  }

  private scheduleSnareRim(time: number, velocity: number) {
    if (!this.ctx || !this.musicBus || !this.noiseBuffer || !this.reverbNode) return;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, time);
    bp.Q.setValueAtTime(1.4, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.058 * velocity, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.musicBus);
    env.connect(this.reverbNode);
    src.start(time, Math.random() * 0.4, 0.14);
  }

  private scheduleSonarPing(time: number) {
    if (!this.ctx || !this.reverbNode || !this.delaySend) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1318.5, time);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.026, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.45);
    osc.connect(env);
    env.connect(this.reverbNode);
    env.connect(this.delaySend);
    osc.start(time);
    osc.stop(time + 0.48);
  }

  private scheduleMusicStep(step: number, time: number, cfg: MoodScore) {
    const stepDur = 60 / cfg.bpm / 4; // 16th-note duration
    const barDur = stepDur * 16;
    const barIdx = Math.floor(step / 16) % cfg.chords.length;
    const stepInBar = step % 16;
    const stepIn32 = step % 32;

    const chord = cfg.chords[barIdx];
    const bassRoot = cfg.bassRoots[barIdx];

    // 1. Wide detuned pad chord at the top of every bar
    if (stepInBar === 0) {
      this.schedulePadChord(time, chord, barDur, cfg);
    }

    // 2. Driving sub-bass & synth bassline
    const bassVel = cfg.bassPattern[stepInBar] || 0;
    if (bassVel > 0) {
      const mult = cfg.bassOctave[stepInBar] || 1;
      this.scheduleBassNote(time, bassRoot * mult, bassVel, stepDur, cfg);
    }

    // 3. Stereo-delayed arpeggio plucks
    const arpIdx = cfg.arpSteps[stepInBar];
    if (arpIdx !== undefined && arpIdx >= 0) {
      const note = chord[arpIdx % chord.length];
      if (note) {
        this.scheduleArpPluck(time, note, stepDur, cfg);
      }
    }

    // 4. Sparse atmospheric lead melody (breathes every 2nd cycle so it stays cinematic)
    const cycleNum = Math.floor(step / 32);
    if (cycleNum % 2 === 1) {
      const leadHz = cfg.leadSteps[stepIn32] || 0;
      if (leadHz > 0) {
        this.scheduleLeadNote(time, leadHz, stepDur);
      }
    }

    // 5. Sci-fi electronic percussion & pulse
    const kickVel = cfg.kickSteps[stepInBar] || 0;
    if (kickVel > 0) this.scheduleKick(time, kickVel);

    const hatVel = cfg.hatSteps[stepInBar] || 0;
    if (hatVel > 0) this.scheduleHat(time, hatVel, Boolean(cfg.tickMode));

    const snareVel = cfg.snareSteps[stepInBar] || 0;
    if (snareVel > 0) this.scheduleSnareRim(time, snareVel);

    if (cfg.sonarStep !== undefined && stepInBar === cfg.sonarStep && barIdx % 2 === 0) {
      this.scheduleSonarPing(time);
    }
  }

  startAmbient(mood: AmbientMood = 'EXPLORE') {
    if (!this.userUnlocked) {
      this.pendingMood = mood;
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain || !this.musicBus) return;
    if (this.currentMood === mood && this.schedulerInterval !== null) return;

    this.stopAmbient();
    this.currentMood = mood;

    const cfg = SCORES[mood] || SCORES.EXPLORE;
    if (this.reverbGain) {
      this.reverbGain.gain.setTargetAtTime(cfg.reverbSend, ctx.currentTime, 0.25);
    }

    // Tempo-sync stereo ping-pong delay to dotted 8th & quarter note
    const beatSec = 60 / cfg.bpm;
    if (this.delayLeft) this.delayLeft.delayTime.setTargetAtTime(beatSec * 0.5, ctx.currentTime, 0.15);
    if (this.delayRight) this.delayRight.delayTime.setTargetAtTime(beatSec * 0.75, ctx.currentTime, 0.15);

    // Smooth crossfade-in on mood change
    this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
    this.musicBus.gain.setValueAtTime(0.001, ctx.currentTime);
    this.musicBus.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.9);

    this.currentStep = 0;
    this.nextStepTime = ctx.currentTime + 0.06;

    const stepDur = 60 / cfg.bpm / 4;
    const lookaheadSec = 0.14;

    const tick = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      // Guard against browser tab sleep causing huge catch-up bursts
      if (this.ctx.currentTime - this.nextStepTime > 0.6) {
        this.nextStepTime = this.ctx.currentTime + 0.04;
      }
      while (this.nextStepTime < this.ctx.currentTime + lookaheadSec) {
        this.scheduleMusicStep(this.currentStep, this.nextStepTime, cfg);
        this.nextStepTime += stepDur;
        this.currentStep++;
      }
    };

    tick();
    this.schedulerInterval = window.setInterval(tick, 40);
  }

  stopAmbient() {
    if (this.schedulerInterval !== null) {
      clearInterval(this.schedulerInterval);
      this.schedulerInterval = null;
    }
    this.currentMood = null;
  }

  // ==================== BOOSTED PROCEDURAL SFX ====================

  playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', peak = 0.24) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.025);
  }

  private playFilteredNoise(
    durationSec: number,
    filterFreq: number,
    q: number,
    peak: number,
    type: BiquadFilterType = 'bandpass'
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    src.start(now, Math.random() * 0.4, durationSec + 0.025);
  }

  playFootstep(sprint = false) {
    const nowMs = performance.now();
    const minGap = sprint ? 220 : 320;
    if (nowMs - this.lastFootstepMs < minGap) return;
    this.lastFootstepMs = nowMs;

    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone(108 * jitter, 0.075, 'triangle', sprint ? 0.19 : 0.14);
    this.playTone(230 * jitter, 0.04, 'sine', sprint ? 0.09 : 0.065);
    this.playFilteredNoise(0.06, 920 * jitter, 2.0, sprint ? 0.165 : 0.12, 'bandpass');
  }

  playUiClick() {
    this.playTone(720, 0.06, 'triangle', 0.19);
    setTimeout(() => this.playTone(1046.5, 0.07, 'sine', 0.16), 28);
  }

  playMenuHover() {
    const nowMs = performance.now();
    if (nowMs - this.lastHoverMs < 65) return;
    this.lastHoverMs = nowMs;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playMenuBoot() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    // Sci-fi terminal power-on resonance + shimmering harmonic triad
    this.playFilteredNoise(0.24, 1450, 1.5, 0.12, 'bandpass');
    const chord = [293.66, 440.0, 587.33, 880.0];
    chord.forEach((hz, idx) => {
      setTimeout(() => this.playTone(hz, 0.36, idx < 2 ? 'triangle' : 'sine', 0.17), idx * 55);
    });
  }

  playMenuConfirm() {
    this.playTone(392.0, 0.12, 'triangle', 0.24);
    this.playFilteredNoise(0.1, 2100, 1.8, 0.11, 'bandpass');
    setTimeout(() => this.playTone(587.33, 0.16, 'triangle', 0.24), 45);
    setTimeout(() => this.playTone(880.0, 0.22, 'sine', 0.22), 95);
  }

  playMapToggle() {
    this.playTone(440, 0.08, 'triangle', 0.18);
    this.playFilteredNoise(0.09, 1800, 1.8, 0.09, 'bandpass');
    setTimeout(() => this.playTone(659.25, 0.11, 'sine', 0.16), 45);
  }

  playRoomEnter() {
    this.playTone(392, 0.14, 'sine', 0.17);
    setTimeout(() => this.playTone(587.33, 0.22, 'triangle', 0.18), 70);
    this.playFilteredNoise(0.16, 1300, 1.6, 0.085, 'bandpass');
  }

  playInteract() {
    this.playTone(587.33, 0.11, 'triangle', 0.26);
    setTimeout(() => this.playTone(880, 0.15, 'sine', 0.24), 48);
    setTimeout(() => this.playTone(1174.66, 0.12, 'sine', 0.16), 95);
  }

  playSuccess() {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.34, idx < 3 ? 'triangle' : 'sine', 0.28), idx * 62);
    });
    this.playFilteredNoise(0.24, 2400, 1.4, 0.11, 'highpass');
  }

  playReject() {
    this.playTone(185, 0.18, 'sawtooth', 0.24);
    this.playFilteredNoise(0.16, 480, 1.4, 0.15, 'lowpass');
    setTimeout(() => this.playTone(138.59, 0.28, 'sawtooth', 0.22), 115);
  }

  playBypass() {
    this.playTone(311.13, 0.15, 'triangle', 0.22);
    setTimeout(() => this.playTone(261.63, 0.22, 'sine', 0.2), 90);
    this.playFilteredNoise(0.18, 960, 1.6, 0.13, 'bandpass');
  }

  playDoorSlide() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.62);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.68);

    this.playFilteredNoise(0.52, 1650, 1.1, 0.2, 'bandpass');
    setTimeout(() => this.playTone(523.25, 0.18, 'triangle', 0.22), 300);
    setTimeout(() => this.playTone(783.99, 0.22, 'sine', 0.2), 390);
  }

  playGlitch() {
    this.playFilteredNoise(0.24, 2300, 2.6, 0.24, 'bandpass');
    this.playTone(118, 0.16, 'sawtooth', 0.2);
    setTimeout(() => this.playTone(88, 0.14, 'square', 0.16), 65);
  }

  playTemiCue() {
    this.playTone(659.25, 0.16, 'sine', 0.16);
    setTimeout(() => this.playTone(987.77, 0.22, 'sine', 0.15), 75);
  }

  playEchoCue() {
    // Smooth, composed low-sine cinematic resonance (no harsh buzz or static)
    this.playTone(220.0, 0.24, 'sine', 0.12);
    setTimeout(() => this.playTone(164.81, 0.3, 'sine', 0.11), 95);
  }

  playMiraCue() {
    this.playTone(523.25, 0.2, 'sine', 0.16);
    setTimeout(() => this.playTone(659.25, 0.24, 'sine', 0.15), 90);
  }

  playRhythmKey(key: 'D' | 'F' | 'J' | 'K' | 'TICK') {
    const map: Record<string, number> = {
      D: 329.63,
      F: 392.0,
      J: 493.88,
      K: 587.33,
      TICK: 920,
    };
    this.playTone(
      map[key] || 440,
      key === 'TICK' ? 0.07 : 0.18,
      key === 'TICK' ? 'sine' : 'triangle',
      key === 'TICK' ? 0.18 : 0.3
    );
  }

  playComboHit(streak: number) {
    const clamped = Math.max(1, Math.min(streak, 10));
    const scale = [440, 493.88, 554.37, 659.25, 739.99, 880, 987.77, 1108.73, 1318.51, 1479.98];
    const base = scale[clamped - 1];
    this.playTone(base, 0.14, 'triangle', 0.28);
    setTimeout(() => this.playTone(base * 1.25, 0.18, 'sine', 0.26), 45);
    if (streak >= 3) {
      setTimeout(() => this.playTone(base * 1.5, 0.22, 'sawtooth', 0.16), 88);
      this.playFilteredNoise(0.16, 2600, 1.5, 0.1, 'highpass');
    }
  }

  playOverdriveIgnite() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.34);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.44);

    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.26, 'triangle', 0.24), 60 + idx * 44);
    });
    this.playFilteredNoise(0.32, 3200, 1.2, 0.16, 'bandpass');
  }

  playPowerupActivate(kind: 'BOOST' | 'FREEZE' | 'SHIELD') {
    if (kind === 'BOOST') {
      this.playTone(220, 0.18, 'sawtooth', 0.22);
      setTimeout(() => this.playTone(440, 0.2, 'triangle', 0.26), 55);
      setTimeout(() => this.playTone(880, 0.28, 'sine', 0.28), 115);
      this.playFilteredNoise(0.32, 1800, 1.2, 0.18, 'bandpass');
    } else if (kind === 'FREEZE') {
      [1318.51, 1046.5, 1567.98, 2093].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.28, 'sine', 0.2), idx * 45);
      });
    } else {
      this.playTone(329.63, 0.22, 'triangle', 0.24);
      setTimeout(() => this.playTone(493.88, 0.26, 'sine', 0.24), 65);
      setTimeout(() => this.playTone(659.25, 0.3, 'triangle', 0.22), 130);
    }
  }

  playOvertake() {
    this.playTone(587.33, 0.1, 'triangle', 0.22);
    setTimeout(() => this.playTone(880, 0.16, 'sine', 0.24), 55);
  }

  playPeakSummitFanfare() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    chord.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.48, idx % 2 === 0 ? 'triangle' : 'sine', 0.26), idx * 75);
    });
    this.playFilteredNoise(0.36, 3600, 1.1, 0.14, 'highpass');
  }
}

export const soundEngine = new SoundEngine();
