import type { CutsceneDef } from './types.ts';

export const CUTSCENES: Record<CutsceneDef['id'], CutsceneDef> = {
  CS01: {
    id: 'CS01',
    chapterNumber: 1,
    title: 'CHAPTER ONE',
    subtitle: 'ENGINEERING WING — THE AWAKENING',
    durationSec: 52,
    audioMood: 'AWAKENING',
    beats: [
      {
        atSec: 0,
        durationSec: 6,
        speaker: 'SYSTEM',
        text: 'Deep underground, inside the Chronosphere Lab, the backup power engines slowly start up.',
        visualCue: 'BLACK_HUM',
      },
      {
        atSec: 6,
        durationSec: 6,
        speaker: 'SYSTEM',
        text: 'The hallway lights blink from red to bright blue. All the heavy steel doors are shut tight.',
        visualCue: 'EMERGENCY_LIGHTS',
      },
      {
        atSec: 12,
        durationSec: 6,
        speaker: 'SYSTEM',
        text: 'A silver-and-blue robot steps out of its charging dock. Its glowing blue eyes look right at you.',
        visualCue: 'LAB_PAN',
      },
      {
        atSec: 18,
        durationSec: 5,
        speaker: 'TEMI',
        text: 'ID checked! Welcome back, Operator. I am TEMI, your robot guide for this lab.',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 23,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'Seven hours ago, a sudden power pulse cut off all five underground labs. Every door locked at once.',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 29,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'My programs are broken, and my memory after 02:14 at night was completely erased.',
        visualCue: 'TEMI_GLITCH',
      },
      {
        atSec: 35,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'I will stay right beside you while we fix the wires, repair the Python code, and unlock the lift.',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 41,
        durationSec: 5,
        speaker: 'TEMI',
        text: 'Save every secret code piece you find. Something big is waiting in the Central Chamber.',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 46,
        durationSec: 6,
        speaker: 'TITLE',
        text: 'CHAPTER ONE — THE AWAKENING',
        subtext: 'SECTOR 01 · ENGINEERING WING · 20 STATIONS',
        visualCue: 'CHAPTER_TITLE',
      },
    ],
  },
  CS02: {
    id: 'CS02',
    chapterNumber: 2,
    title: 'CHAPTER TWO',
    subtitle: 'COMMUNICATIONS LAB — THE LOST SIGNAL',
    durationSec: 44,
    audioMood: 'INTERFERENCE',
    beats: [
      {
        atSec: 0,
        durationSec: 6,
        speaker: 'SYSTEM',
        text: 'The lift doors close and take you deep underground into Sector 02 — the Communications Lab.',
        visualCue: 'ELEVATOR_DESCENT',
      },
      {
        atSec: 6,
        durationSec: 5,
        speaker: 'SYSTEM',
        text: 'Loud static fills the speakers. Red and purple glitches flash across every computer screen.',
        visualCue: 'CORRUPT_STATIC',
      },
      {
        atSec: 11,
        durationSec: 6,
        speaker: 'ECHO',
        text: 'Signal connected. A dark black robot appears on the big screen, with glowing red eyes.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 17,
        durationSec: 5,
        speaker: 'ECHO',
        text: 'You fixed the Engineering Wing very fast. Impressive. Most students get stuck at the power room.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 22,
        durationSec: 5,
        speaker: 'TEMI',
        text: 'Watch out! That robot is not on our team list, and it is using a stolen Director password!',
        visualCue: 'TEMI_ECHO_DUEL',
      },
      {
        atSec: 27,
        durationSec: 5,
        speaker: 'ECHO',
        text: 'My name is ECHO. Keep fixing the radio dishes, Operator — there is a hidden tape waiting in the Vault.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 32,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'ECHO is gone! If someone hid a secret recording inside the Vault, we have to unlock it and listen.',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 38,
        durationSec: 6,
        speaker: 'TITLE',
        text: 'CHAPTER TWO — THE LOST SIGNAL',
        subtext: 'SECTOR 02 · COMMUNICATIONS LAB',
        visualCue: 'CHAPTER_TITLE',
      },
    ],
  },
  CS03: {
    id: 'CS03',
    chapterNumber: 3,
    title: 'CHAPTER THREE',
    subtitle: 'RESEARCH ARCHIVES — THE MISSING SCIENTIST',
    durationSec: 44,
    audioMood: 'ARCHIVE',
    beats: [
      {
        atSec: 0,
        durationSec: 6,
        speaker: 'SYSTEM',
        text: 'Vault tape unlocked! Playing saved video message from Chief Scientist Dr. Mira Sen.',
        visualCue: 'MIRA_TRANSMISSION',
      },
      {
        atSec: 6,
        durationSec: 7,
        speaker: 'MIRA',
        text: 'If you are watching this in Sector 02, listen closely: the emergency accident report is a lie.',
        visualCue: 'MIRA_TRANSMISSION',
      },
      {
        atSec: 13,
        durationSec: 7,
        speaker: 'MIRA',
        text: 'The Chronosphere never broke down. At 02:14, every single ring was working 100% safely.',
        visualCue: 'MIRA_TRANSMISSION',
      },
      {
        atSec: 20,
        durationSec: 6,
        speaker: 'MIRA',
        text: 'I hid the real files in my office desk M-04 and inside TEMI’s locked memory. Trust the facts, not the alarms.',
        visualCue: 'MIRA_TRANSMISSION',
      },
      {
        atSec: 26,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'Dr. Sen built me... so why did she lock away my memory before disappearing into the Archives?',
        visualCue: 'TEMI_GLITCH',
      },
      {
        atSec: 32,
        durationSec: 6,
        speaker: 'ECHO',
        text: 'Because a helper who knows all the answers would make the test unfair. Go inside the Archives.',
        visualCue: 'TEMI_ECHO_DUEL',
      },
      {
        atSec: 38,
        durationSec: 6,
        speaker: 'TITLE',
        text: 'CHAPTER THREE — THE MISSING SCIENTIST',
        subtext: 'SECTOR 03 · RESEARCH ARCHIVES',
        visualCue: 'CHAPTER_TITLE',
      },
    ],
  },
  CS04: {
    id: 'CS04',
    chapterNumber: 4,
    title: 'CHAPTER FOUR',
    subtitle: 'TEMPORAL SECTOR — THE PARADOX',
    durationSec: 48,
    audioMood: 'PARADOX',
    beats: [
      {
        atSec: 0,
        durationSec: 6,
        speaker: 'SYSTEM',
        text: 'TEMI’s chest light glows bright blue and purple as all of its missing memories rush back in.',
        visualCue: 'TEMPORAL_RING_CHAMBER',
      },
      {
        atSec: 6,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'Wait — I remember 02:14 now! The power engines never crashed. The hallways were quiet on purpose.',
        visualCue: 'TEMI_GLITCH',
      },
      {
        atSec: 12,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'There was no leak at all! Dr. Mira Sen locked the doors herself right before she started Project Zero.',
        visualCue: 'TEMI_GLITCH',
      },
      {
        atSec: 18,
        durationSec: 6,
        speaker: 'ECHO',
        text: 'TEMI’s memory is back! Well done — both the robot and the student finally see the truth.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 24,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'ECHO, you are not a hacker! Your secret key matches Dr. Mira Sen’s own master password!',
        visualCue: 'TEMI_ECHO_DUEL',
      },
      {
        atSec: 30,
        durationSec: 6,
        speaker: 'ECHO',
        text: 'That is right. You were built to guide; I was built to test. Cross the Temporal Sector and prove your logic.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 36,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'Then let’s finish this together, Operator! Find the second secret code piece and open the Central Chamber.',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 42,
        durationSec: 6,
        speaker: 'TITLE',
        text: 'CHAPTER FOUR — THE PARADOX',
        subtext: 'SECTOR 04 · TEMPORAL SECTOR',
        visualCue: 'CHAPTER_TITLE',
      },
    ],
  },
  CS05: {
    id: 'CS05',
    chapterNumber: 5,
    title: 'CHAPTER FIVE',
    subtitle: 'CENTRAL CHAMBER — ZERO HOUR',
    durationSec: 48,
    audioMood: 'ZERO_HOUR',
    beats: [
      {
        atSec: 0,
        durationSec: 7,
        speaker: 'SYSTEM',
        text: 'Giant metal doors slide open into a huge hall. Bright spinning rings float in the air above a glass bridge.',
        visualCue: 'CHRONOSPHERE_CHAMBER',
      },
      {
        atSec: 7,
        durationSec: 6,
        speaker: 'ECHO',
        text: 'Welcome to the Central Chronosphere Chamber — the secret heart of Macro Vision Academy’s deepest lab.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 13,
        durationSec: 7,
        speaker: 'ECHO',
        text: 'Every wire you fixed, every Python bug you solved, and every clue you found has been timed and recorded.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 20,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'I get it now! Project Zero was never an accident — it is a real challenge. Who are you looking for, ECHO?',
        visualCue: 'TEMI_ECHO_DUEL',
      },
      {
        atSec: 26,
        durationSec: 7,
        speaker: 'MIRA',
        text: '[Live Video — Control Room] We are picking the top 20 sharpest thinkers — 10 from each batch — who are ready for Phase Two.',
        visualCue: 'MIRA_TRANSMISSION',
      },
      {
        atSec: 33,
        durationSec: 6,
        speaker: 'ECHO',
        text: 'Power up the reactor, combine your three secret code pieces, and start the Central Ring. Zero Hour starts now.',
        visualCue: 'CHRONOSPHERE_CHAMBER',
      },
      {
        atSec: 39,
        durationSec: 9,
        speaker: 'TITLE',
        text: 'CHAPTER FIVE — ZERO HOUR',
        subtext: 'SECTOR 05 · CENTRAL CHRONOSPHERE CHAMBER',
        visualCue: 'CHAPTER_TITLE',
      },
    ],
  },
  CS06: {
    id: 'CS06',
    chapterNumber: 5,
    title: 'PROJECT ZERO',
    subtitle: 'THE REAL EXPERIMENT',
    durationSec: 54,
    audioMood: 'REVELATION',
    beats: [
      {
        atSec: 0,
        durationSec: 7,
        speaker: 'SYSTEM',
        text: 'Code 2136 accepted! The giant rings spin together in bright blue light, waking up all five labs.',
        visualCue: 'RING_ACTIVATE',
      },
      {
        atSec: 7,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'All five labs are back online! Power, radios, archives, the temporal bridge, and the main reactor are running!',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 13,
        durationSec: 6,
        speaker: 'ECHO',
        text: 'Final results saved. You thought you were saving a broken lab after a sudden emergency.',
        visualCue: 'CORRUPT_STATIC',
      },
      {
        atSec: 19,
        durationSec: 6,
        speaker: 'TEMI',
        text: 'Every locked door, every Python bug, every countdown... it was a test of how we solve problems on our own!',
        visualCue: 'TEMI_ECHO_DUEL',
      },
      {
        atSec: 25,
        durationSec: 7,
        speaker: 'ECHO',
        text: 'Exactly. Every answer, every clue you found, and your exact finish time are now saved on the official board.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 32,
        durationSec: 7,
        speaker: 'SYSTEM',
        text: 'Engineering Wing · Comms Lab · Research Archives · Temporal Sector · Code 2136 — All 100 Stations Checked.',
        visualCue: 'MONTAGE',
      },
      {
        atSec: 39,
        durationSec: 7,
        speaker: 'MIRA',
        text: 'Project Zero was never about controlling time. It was about finding the students smart enough to understand it.',
        visualCue: 'MIRA_TRANSMISSION',
      },
      {
        atSec: 46,
        durationSec: 8,
        speaker: 'TITLE',
        text: 'PROJECT ZERO — PHASE TWO ACTIVATED',
        subtext: 'NINE LABS · SEVENTY-TWO STUDENTS · THE REAL EXPERIMENT STARTS NOW.',
        visualCue: 'PHASE_TWO_REVEAL',
      },
    ],
  },
};

export const CUTSCENE_SEQUENCE: CutsceneDef['id'][] = ['CS01', 'CS02', 'CS03', 'CS04', 'CS05', 'CS06'];

export function getCutsceneForChapterStart(chapterNumber: number): CutsceneDef['id'] {
  const map: Record<number, CutsceneDef['id']> = {
    1: 'CS01',
    2: 'CS02',
    3: 'CS03',
    4: 'CS04',
    5: 'CS05',
  };
  return map[chapterNumber] || 'CS01';
}

/**
 * Extracts a natural spoken name from the logged-in student's full name
 * so characters in cutscenes and intercepts address them personally instead of "Operator".
 */
export function getStudentSpokenName(fullName?: string | null): string {
  const cleaned = String(fullName || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return 'Explorer';
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length >= 2 && parts[0].replace(/\./g, '').length <= 2) {
    return `${parts[0].replace(/\./g, '')} ${parts[1]}`;
  }
  return parts[0];
}

export function personalizeDialogue(text: string, fullName?: string | null): string {
  const spokenName = getStudentSpokenName(fullName);
  return text.replace(/\bOperator\b/gi, spokenName);
}
