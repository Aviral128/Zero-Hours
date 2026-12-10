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
  CS01B: {
    id: 'CS01B',
    chapterNumber: 1,
    title: 'SIGNAL IN THE CONDUIT',
    subtitle: 'ENGINEERING WING — MID-SECTOR INTERCEPT',
    durationSec: 20,
    audioMood: 'INTERFERENCE',
    beats: [
      {
        atSec: 0,
        durationSec: 5,
        speaker: 'TEMI',
        text: 'Power is flowing back through Sector 01, Operator! Wait—my diagnostic log just caught an unknown voice on the backup wire.',
        visualCue: 'TEMI_GLITCH',
      },
      {
        atSec: 5,
        durationSec: 5,
        speaker: 'ECHO',
        text: 'Not bad for a warm-up. Someone locked these doors at 02:14 for a reason—let us see if you can reach the lift.',
        visualCue: 'CORRUPT_STATIC',
      },
      {
        atSec: 10,
        durationSec: 5,
        speaker: 'TEMI',
        text: 'That voice came from deeper inside the facility! Finish the Power Station and breach the Sector 01 Gate.',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 15,
        durationSec: 5,
        speaker: 'TITLE',
        text: 'CONDUIT ALERT — HALFWAY THROUGH SECTOR 01',
        subtext: 'RESTORE THE FINAL 10 STATIONS TO REACH THE GATE-BREAKER',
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
  CS02B: {
    id: 'CS02B',
    chapterNumber: 2,
    title: 'THE STOLEN CREDENTIAL',
    subtitle: 'COMMUNICATIONS LAB — MID-SECTOR TRACE',
    durationSec: 20,
    audioMood: 'INTERFERENCE',
    beats: [
      {
        atSec: 0,
        durationSec: 5,
        speaker: 'TEMI',
        text: 'I traced ECHO’s radio packet, Operator! It was signed with Chief Scientist Dr. Mira Sen’s private encryption key.',
        visualCue: 'TEMI_ECHO_DUEL',
      },
      {
        atSec: 5,
        durationSec: 5,
        speaker: 'ECHO',
        text: 'Sharp eyes. Ask yourself why Dr. Sen trusted me with her master key instead of leaving it with TEMI.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 10,
        durationSec: 5,
        speaker: 'TEMI',
        text: 'Do not listen to ECHO’s riddles! Clear the remaining relay dishes so we can crack open the Comms Vault.',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 15,
        durationSec: 5,
        speaker: 'TITLE',
        text: 'SIGNAL LOCKED — COMMS VAULT AHEAD',
        subtext: 'COMPLETE SECTOR 02 TO TRIGGER THE KEYCARD GATE-BREAKER',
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
  CS03B: {
    id: 'CS03B',
    chapterNumber: 3,
    title: 'FILE M-04 DECRYPTED',
    subtitle: 'RESEARCH ARCHIVES — MID-SECTOR DISCOVERY',
    durationSec: 20,
    audioMood: 'ARCHIVE',
    beats: [
      {
        atSec: 0,
        durationSec: 5,
        speaker: 'MIRA',
        text: '[Encrypted Audio] Log M-04: TEMI’s memory lock is temporary. Once the Archives come online, the full truth will surface.',
        visualCue: 'MIRA_TRANSMISSION',
      },
      {
        atSec: 5,
        durationSec: 5,
        speaker: 'TEMI',
        text: 'My neural cache is waking up, Operator! I remember bright spinning rings... and Dr. Sen smiling before the lockdown.',
        visualCue: 'TEMI_GLITCH',
      },
      {
        atSec: 10,
        durationSec: 5,
        speaker: 'ECHO',
        text: 'Almost there. Finish the Archive Wing and face my laser defense grid at the Temporal Gate.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 15,
        durationSec: 5,
        speaker: 'TITLE',
        text: 'ARCHIVE DECRYPTED — TEMPORAL GATE AHEAD',
        subtext: 'COMPLETE SECTOR 03 TO BREACH THE SHIELD DEFENSE GATE',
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
  CS04B: {
    id: 'CS04B',
    chapterNumber: 4,
    title: 'CORE RESONANCE RISING',
    subtitle: 'TEMPORAL SECTOR — FINAL APPROACH',
    durationSec: 20,
    audioMood: 'PARADOX',
    beats: [
      {
        atSec: 0,
        durationSec: 5,
        speaker: 'SYSTEM',
        text: 'Temporal bridge power hits 75%. Deep below the floor, the Central Chronosphere rings begin to hum.',
        visualCue: 'TEMPORAL_RING_CHAMBER',
      },
      {
        atSec: 5,
        durationSec: 5,
        speaker: 'ECHO',
        text: 'Impressive persistence, Operator. Only the fastest thinkers make it past the Temporal Sector with time to spare.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 10,
        durationSec: 5,
        speaker: 'TEMI',
        text: 'Ten more stations and one final Overdrive Gate stand between us and the Central Chronosphere Chamber. Let’s go!',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 15,
        durationSec: 5,
        speaker: 'TITLE',
        text: 'CORE APPROACH — ZERO HOUR NEAR',
        subtext: 'FINISH SECTOR 04 TO FACE THE FINAL OVERDRIVE GATE',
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
        text: '[Live Video — Control Room] We built this test to discover the sharpest independent thinkers in Macro Vision Academy.',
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
        text: 'Final Core Code accepted! The giant rings spin together in bright blue light, waking up all five labs.',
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
        text: 'Engineering Wing · Comms Lab · Research Archives · Temporal Sector · Final Core Protocol — All 100 Stations Checked.',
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
        text: 'PROJECT ZERO — MISSION COMPLETE',
        subtext: 'CHRONOSPHERE STABILIZED · ALL 100 STATIONS RECORDED · OFFICIAL RUN VERIFIED.',
        visualCue: 'PHASE_TWO_REVEAL',
      },
    ],
  },
  MCS01: {
    id: 'MCS01',
    chapterNumber: 1,
    title: 'MOCK ARENA BRIEFING',
    subtitle: 'MOCK PRACTICE DECK — 20 TRAINING STATIONS',
    durationSec: 9,
    audioMood: 'AWAKENING',
    beats: [
      {
        atSec: 0,
        durationSec: 3,
        speaker: 'TEMI',
        text: 'Welcome to the Mock Arena, Operator! This 20-station simulation sharpens your skills for the official 100-station competition.',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 3,
        durationSec: 3,
        speaker: 'TEMI',
        text: 'Explore four practice chambers, clear all 12 puzzle engines, and collect three Mock Fragments for the final Simulation Ring at M20.',
        visualCue: 'LAB_PAN',
      },
      {
        atSec: 6,
        durationSec: 3,
        speaker: 'TITLE',
        text: 'CHRONOSPHERE — MOCK PRACTICE ARENA',
        subtext: '4 CHAMBERS · 20 STATIONS · GATE-BREAKER MINIGAMES ACTIVE',
        visualCue: 'CHAPTER_TITLE',
      },
    ],
  },
  MCS01B: {
    id: 'MCS01B',
    chapterNumber: 1,
    title: 'ECHO SIMULATION INTRUSION',
    subtitle: 'MOCK ARENA — MID-RUN TWIST',
    durationSec: 9,
    audioMood: 'INTERFERENCE',
    beats: [
      {
        atSec: 0,
        durationSec: 3.5,
        speaker: 'ECHO',
        text: 'Halfway through the Mock Deck, Operator? Let us see if your focus survives my Quantum Dial and Cyber Interceptor gates ahead.',
        visualCue: 'ECHO_APPEAR',
      },
      {
        atSec: 3.5,
        durationSec: 3,
        speaker: 'TEMI',
        text: 'Stay sharp! Every Gate-Breaker you clear recharges your System Battery and stacks bonus points!',
        visualCue: 'TEMI_MATERIALIZE',
      },
      {
        atSec: 6.5,
        durationSec: 2.5,
        speaker: 'TITLE',
        text: 'HALFWAY CHECKPOINT — CHAMBERS 03 & 04 AHEAD',
        subtext: 'BREACH THE NEXT GATE TO RECHARGE BATTERY + EARN BONUS',
        visualCue: 'CHAPTER_TITLE',
      },
    ],
  },
  MCS02A: {
    id: 'MCS02A',
    chapterNumber: 1,
    title: 'SIMULATION RING UNLOCKED',
    subtitle: 'MOCK ARENA — FINAL CHAMBER APPROACH',
    durationSec: 7.5,
    audioMood: 'ZERO_HOUR',
    beats: [
      {
        atSec: 0,
        durationSec: 4,
        speaker: 'TEMI',
        text: 'Chamber 04 is live, Operator! Clear the Cyber Threat Interceptor Gate and combine your three Mock Fragments at Station M20.',
        visualCue: 'CHRONOSPHERE_CHAMBER',
      },
      {
        atSec: 4,
        durationSec: 3.5,
        speaker: 'TITLE',
        text: 'FINAL MOCK CHAMBER — RING PROTOCOL READY',
        subtext: '5 STATIONS REMAINING · FINISH STRONG',
        visualCue: 'CHAPTER_TITLE',
      },
    ],
  },
  MCS02: {
    id: 'MCS02',
    chapterNumber: 1,
    title: 'MOCK SIMULATION COMPLETE',
    subtitle: 'MOCK TELEMETRY VERIFIED',
    durationSec: 7,
    audioMood: 'REVELATION',
    beats: [
      {
        atSec: 0,
        durationSec: 3.5,
        speaker: 'TEMI',
        text: 'Simulation complete, Operator! All 20 practice stations, Gate-Breakers, and the Mock Ring have been verified.',
        visualCue: 'RING_ACTIVATE',
      },
      {
        atSec: 3.5,
        durationSec: 3.5,
        speaker: 'TITLE',
        text: 'MOCK ARENA COMPLETE',
        subtext: 'YOUR PRACTICE SCORE, BONUS & TIME ARE LOGGED · READY FOR REAL ZERO HOUR',
        visualCue: 'PHASE_TWO_REVEAL',
      },
    ],
  },
};

export const CUTSCENE_SEQUENCE: CutsceneDef['id'][] = [
  'CS01',
  'CS01B',
  'CS02',
  'CS02B',
  'CS03',
  'CS03B',
  'CS04',
  'CS04B',
  'CS05',
  'CS06',
];
export const MOCK_CUTSCENE_SEQUENCE: CutsceneDef['id'][] = ['MCS01', 'MCS01B', 'MCS02A', 'MCS02'];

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

export function getMidCutsceneForObstacle(obstacleNumber: number, isMock: boolean): CutsceneDef['id'] | null {
  if (isMock) {
    if (obstacleNumber === 2) return 'MCS01B';
    if (obstacleNumber === 3) return 'MCS02A';
    return null;
  }
  const realMap: Record<number, CutsceneDef['id']> = {
    2: 'CS01B',
    6: 'CS02B',
    10: 'CS03B',
    14: 'CS04B',
  };
  return realMap[obstacleNumber] ?? null;
}

/**
 * Extracts a natural spoken name from the logged-in student's full name
 * so characters in cutscenes and intercepts address them personally instead of "Operator".
 */
function formatSpokenNameWord(word: string): string {
  if (!word) return word;
  if (word.length >= 2 && word === word.toUpperCase()) {
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }
  return word;
}

export function getStudentSpokenName(fullName?: string | null): string {
  const cleaned = String(fullName || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return 'Explorer';
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length >= 2 && parts[0].replace(/\./g, '').length <= 2) {
    return `${parts[0].replace(/\./g, '')} ${formatSpokenNameWord(parts[1])}`;
  }
  return formatSpokenNameWord(parts[0]);
}

export function personalizeDialogue(text: string, fullName?: string | null): string {
  const spokenName = getStudentSpokenName(fullName);
  return text.replace(/\bOperator\b/gi, spokenName);
}
