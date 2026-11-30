import { personalizeDialogue } from './cutscenes.ts';

export type EchoTriggerKind = 'ROOM_ENTER' | 'DOOR_UNLOCK' | 'INCORRECT' | 'BYPASS' | 'SECTOR_ENTER' | 'SURVEILLANCE';

export interface EchoInterceptMessage {
  id: number;
  tag: string;
  line: string;
  intensity: 'SCAN' | 'ALERT' | 'TAUNT';
}

const ECHO_LINES: Record<EchoTriggerKind, string[]> = {
  SECTOR_ENTER: [
    'I see you entered this wing. Every console here is under my watch.',
    'Welcome back, Operator. TEMI thinks you can fix this place. Let us see.',
    'Security cameras locked onto your badge. Walking deeper will not save the lab.',
  ],
  ROOM_ENTER: [
    'Motion detected in the next chamber. I am tracking your footsteps.',
    'You crossed the bulkhead, yet the Chronosphere stays mine.',
    'Do not get comfortable in this room. My scanners are sweeping every console.',
    'TEMI guides you forward, right toward the truth it tried to forget.',
  ],
  DOOR_UNLOCK: [
    'Bulkhead seal broken. Rerouting security audio to the next chamber.',
    'Another steel door forced open. You are faster than the last shift.',
    'Seal bypassed. My voice reaches every speaker inside this facility.',
  ],
  INCORRECT: [
    'Wrong input detected. My firewall just rejected your command.',
    'Signal mismatch logged. You cannot rush Project Zero systems.',
    'That code failed verification. My lockdown holds strong.',
    'Access denied. Even TEMI looks worried about that attempt.',
  ],
  BYPASS: [
    'Emergency bypass used. Logging an error mark on your mission record.',
    'Skipping past a locked terminal? The Chronosphere keeps score of every fault.',
  ],
  SURVEILLANCE: [
    'Sweep complete. Your thermal signature is confirmed inside the facility.',
    'Remember why Dr. Mira Sen built two minds here. One was meant to obey.',
    'All sector cameras report directly to me now. Keep moving.',
  ],
};

const CHAPTER_OPENERS: Record<number, string> = {
  1: 'Power is flickering in Engineering Wing. Stay out of my circuits, Operator.',
  2: 'You found the Communications Lab. My signal has already reached the deep vault.',
  3: 'Touching the Research Archives? Some memories were sealed for a reason.',
  4: 'Welcome to the Temporal Sector. Here, the clocks listen to me.',
  5: 'You reached the Central Chronosphere. Now we finish Project Zero.',
};

let seqCounter = 1;

export function createEchoIntercept(
  kind: EchoTriggerKind,
  chapterNumber?: number,
  studentFullName?: string | null,
): EchoInterceptMessage {
  seqCounter += 1;
  if (kind === 'SECTOR_ENTER' && chapterNumber && CHAPTER_OPENERS[chapterNumber]) {
    return {
      id: seqCounter,
      tag: 'ECHO · SECTOR SURVEILLANCE',
      line: personalizeDialogue(CHAPTER_OPENERS[chapterNumber], studentFullName),
      intensity: 'SCAN',
    };
  }
  const pool = ECHO_LINES[kind];
  const line = personalizeDialogue(pool[seqCounter % pool.length], studentFullName);
  const tag =
    kind === 'INCORRECT'
      ? 'ECHO · FIREWALL REJECT'
      : kind === 'DOOR_UNLOCK'
        ? 'ECHO · BREACH TRACKING'
        : kind === 'BYPASS'
          ? 'ECHO · FAULT LOGGED'
          : kind === 'ROOM_ENTER'
            ? 'ECHO · CHAMBER SCAN'
            : 'ECHO · LIVE INTERCEPT';

  const intensity: EchoInterceptMessage['intensity'] =
    kind === 'INCORRECT' || kind === 'DOOR_UNLOCK' ? 'ALERT' : kind === 'BYPASS' ? 'TAUNT' : 'SCAN';

  return { id: seqCounter, tag, line, intensity };
}
