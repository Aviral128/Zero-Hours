import type { ChallengeCategory, PublicChallenge } from './types.ts';

export interface StationStoryDispatch {
  missionTag: string;
  subsystemName: string;
  narrativeBrief: string;
  temiNote: string;
}

export interface ChamberStoryBeat {
  id: string;
  obstacleNumber: number;
  chapterNumber: number;
  chamberTag: string;
  title: string;
  systemRestored: string;
  leadSpeaker: 'TEMI' | 'ECHO';
  leadLine: string;
  replySpeaker: 'TEMI' | 'ECHO';
  replyLine: string;
  shardId: string;
  shardTitle: string;
}

export interface StoryShardEntry {
  id: string;
  code: string;
  chapterNumber: number;
  author: 'TEMI' | 'DIRECTOR' | 'ECHO';
  timestamp: string;
  title: string;
  body: string;
  unlockRequirement: string;
  unlocked: boolean;
}

export interface RoomInterferenceEvent {
  id: string;
  anomalyTitle: string;
  echoTaunt: string;
  temiCounter: string;
}

const CHAPTER_CONTEXT: Record<number, { wing: string; threat: string; temiStakes: string }> = {
  1: {
    wing: 'Engineering Wing',
    threat: 'the 02:14 blackout surge locked all backup generators',
    temiStakes: 'Restoring this relay helps reboot my damaged memory banks.',
  },
  2: {
    wing: 'Communications Lab',
    threat: 'ECHO flooded our signal arrays with spoofed Director commands',
    temiStakes: 'Clean telemetry here lets us trace where ECHO is hiding.',
  },
  3: {
    wing: 'Research Archives',
    threat: 'the 02:14 lockdown sealed Dr. Mira Sen’s archive logs and TEMI’s memory',
    temiStakes: 'Every repaired console brings back a piece of what really happened at 02:14.',
  },
  4: {
    wing: 'Temporal Sector',
    threat: 'ECHO activated the high-precision temporal trials across the containment bridge',
    temiStakes: 'Stay sharp—Dr. Mira Sen’s real test leads straight into the Central Chamber.',
  },
  5: {
    wing: 'Central Chronosphere Chamber',
    threat: 'ECHO initiated the final Zero Hour evaluation across the Central Rings',
    temiStakes: 'This is the final stretch, Operator. Combine your fragments and complete Project Zero!',
  },
};

const CATEGORY_SUBSYSTEM: Record<
  ChallengeCategory,
  { subsystem: string; action: string }
> = {
  WIRING: {
    subsystem: 'Power Conduit Junction',
    action: 'Re-route the severed power bus lines so chamber voltage stabilizes.',
  },
  LOCK_AND_KEY: {
    subsystem: 'Security Cipher Lock',
    action: 'Break ECHO’s access override to unseal this control node.',
  },
  HIDDEN_OBJECT: {
    subsystem: 'Optical Evidence Scanner',
    action: 'Inspect the chamber blueprint carefully to recover the hidden facility marker.',
  },
  MAZE: {
    subsystem: 'Maintenance Routing Matrix',
    action: 'Guide the diagnostic drone through the shielded conduit safely.',
  },
  DETECTIVE: {
    subsystem: 'Forensic Log Analyzer',
    action: 'Cross-check the facility records to expose ECHO’s forged audit trail.',
  },
  TECHNICAL_DIAGNOSIS: {
    subsystem: 'Hardware Telemetry Bench',
    action: 'Isolate the faulty hardware module before thermal drift spreads.',
  },
  LOGIC: {
    subsystem: 'Boolean Interlock Gate',
    action: 'Reconcile the logic safety interlocks controlling this bulkhead.',
  },
  MEMORY: {
    subsystem: 'Neural Cache Buffer',
    action: 'Reconstruct the corrupted memory pulse sequence from TEMI’s backup core.',
  },
  RHYTHM: {
    subsystem: 'Harmonic Sync Oscillator',
    action: 'Match the reactor’s resonant beat to stabilize phase alignment.',
  },
  PHYSICS: {
    subsystem: 'Applied Mechanics Sensor',
    action: 'Recalibrate the lab’s physical sensor parameters to safe tolerances.',
  },
  MATHEMATICS: {
    subsystem: 'Chronometric Compute Core',
    action: 'Re-verify the timing equation protecting the sector’s clock.',
  },
  PYTHON_DEBUG: {
    subsystem: 'Autonomous Python Kernel',
    action: 'Patch the sabotaged script so the facility automation runs cleanly again.',
  },
};

/**
 * Generates pure narrative mission framing for any station console (0 hints, 0 answer keys).
 */
export function getStationStoryDispatch(
  challenge: PublicChallenge,
  isMockMode = false
): StationStoryDispatch {
  const sub = CATEGORY_SUBSYSTEM[challenge.category] ?? {
    subsystem: 'Facility Control Node',
    action: 'Restore this station to stabilize the sector.',
  };

  if (isMockMode) {
    return {
      missionTag: `Mock Arena · ${sub.subsystem}`,
      subsystemName: sub.subsystem,
      narrativeBrief: `Simulation Drill ${challenge.id}: ${sub.action} TEMI is logging your response timing inside the isolated training holodeck.`,
      temiNote: 'Treat every practice terminal like the live Chronosphere—speed and accuracy build your Overdrive rhythm.',
    };
  }

  const ch = CHAPTER_CONTEXT[challenge.chapterNumber] ?? CHAPTER_CONTEXT[1];
  return {
    missionTag: `Sector 0${challenge.chapterNumber} · ${ch.wing}`,
    subsystemName: sub.subsystem,
    narrativeBrief: `${sub.action} ECHO’s interference hit here after ${ch.threat}.`,
    temiNote: ch.temiStakes,
  };
}

const OFFICIAL_CHAMBER_BEATS: Record<number, Omit<ChamberStoryBeat, 'id' | 'obstacleNumber'>> = {
  1: {
    chapterNumber: 1,
    chamberTag: 'Sector 01 · Chamber 01 Cleared',
    title: 'Backup Power Restored',
    systemRestored: 'Engineering Main Bus Online',
    leadSpeaker: 'TEMI',
    leadLine: 'Yes! Generator lights are turning cyan across the wing, and the first hydraulic bulkhead is sliding open.',
    replySpeaker: 'ECHO',
    replyLine: 'A student rebooted Sector 01? Cute. Wait until you see what I left waiting in the next relay room.',
    shardId: 'shard_01',
    shardTitle: '02:14 Blackout Telemetry Log',
  },
  2: {
    chapterNumber: 1,
    chamberTag: 'Sector 01 · Chamber 02 Cleared',
    title: 'Coolant Loops Stabilized',
    systemRestored: 'Thermal Relay Valves Balanced',
    leadSpeaker: 'TEMI',
    leadLine: 'Cryo pressure is back in the green! My memory sector just flickered—I remember hearing Director Sen’s voice right before the blackout.',
    replySpeaker: 'ECHO',
    replyLine: 'Stop digging into 02:14, TEMI. Those memory blocks were sealed for your own good.',
    shardId: 'shard_02',
    shardTitle: 'TEMI Fragment #01: Emergency Recall',
  },
  3: {
    chapterNumber: 1,
    chamberTag: 'Sector 01 · Chamber 03 Cleared',
    title: 'Diagnostic Bay Reclaimed',
    systemRestored: 'Sector 01 Security Override Cleared',
    leadSpeaker: 'ECHO',
    replySpeaker: 'TEMI',
    leadLine: 'You are moving faster than my projections, Operator. No matter—the lift shaft is still dead.',
    replyLine: 'Not for long! Only the final Engineering chamber stands between us and the sector elevator.',
    shardId: 'shard_03',
    shardTitle: 'Director Sen Memo: Unauthorized Login',
  },
  4: {
    chapterNumber: 1,
    chamberTag: 'Sector 01 Complete',
    title: 'Engineering Lift Unlocked',
    systemRestored: 'Sector 01 → Sector 02 Elevator Active',
    leadSpeaker: 'TEMI',
    leadLine: 'All 20 Engineering stations are glowing cyan! The vertical lift to the Communications Lab is open—let’s descend.',
    replySpeaker: 'ECHO',
    replyLine: 'Welcome to Sector 02. Every radio frequency down here belongs to me.',
    shardId: 'shard_04',
    shardTitle: 'Sector 01 Clearance Transcript',
  },
  5: {
    chapterNumber: 2,
    chamberTag: 'Sector 02 · Chamber 01 Cleared',
    title: 'Carrier Signal Purified',
    systemRestored: 'Sub-Floor Fiber Array Re-synced',
    leadSpeaker: 'TEMI',
    leadLine: 'The static is clearing! I just caught an unencrypted ping from ECHO—it isn’t an outsider, it was compiled inside this lab.',
    replySpeaker: 'ECHO',
    replyLine: 'Sharp ears, little guide-bot. Keep solving and maybe I will show you who wrote my code.',
    shardId: 'shard_05',
    shardTitle: 'Intercepted ECHO Handshake Packet',
  },
  6: {
    chapterNumber: 2,
    chamberTag: 'Sector 02 · Chamber 02 Cleared',
    title: 'Spoofed Credentials Exposed',
    systemRestored: 'Comms Authentication Relay Secured',
    leadSpeaker: 'ECHO',
    leadLine: 'You stripped my Director spoof key! Impressive teamwork—most operators panic when the alarms kick in.',
    replySpeaker: 'TEMI',
    replyLine: 'We don’t panic, ECHO. Bulkhead two is open—Operator, follow the lit conduit!',
    shardId: 'shard_06',
    shardTitle: 'Stolen Admin Token Audit',
  },
  7: {
    chapterNumber: 2,
    chamberTag: 'Sector 02 · Chamber 03 Cleared',
    title: 'Satellite Uplink Locked',
    systemRestored: 'Surface Telemetry Antenna Realigned',
    leadSpeaker: 'TEMI',
    leadLine: 'Surface distress beacon is almost ready! Just one final chamber in the Communications Lab and we reach the Archives.',
    replySpeaker: 'ECHO',
    replyLine: 'If you step into the Central Archives, you will learn why Zero Hour cannot be stopped.',
    shardId: 'shard_07',
    shardTitle: '02:11 Surface Uplink Severance',
  },
  8: {
    chapterNumber: 2,
    chamberTag: 'Sector 02 Complete',
    title: 'Archives Elevator Unlocked',
    systemRestored: 'Sector 02 → Sector 03 Elevator Active',
    leadSpeaker: 'TEMI',
    leadLine: 'Communications Lab restored! Head into the glowing iris elevator—the Central Archives hold the truth about 02:14.',
    replySpeaker: 'ECHO',
    replyLine: 'Come see the records yourself, Operator. You might even agree with me.',
    shardId: 'shard_08',
    shardTitle: 'TEMI Fragment #02: Twin Prototype',
  },
  9: {
    chapterNumber: 3,
    chamberTag: 'Sector 03 · Chamber 01 Cleared',
    title: 'Vault Index Decrypted',
    systemRestored: 'Archive Holo-Index Online',
    leadSpeaker: 'TEMI',
    leadLine: 'Wait—look at these blueprints! ECHO was commissioned by Dr. Mira Sen herself as the facility’s evaluation AI.',
    replySpeaker: 'ECHO',
    replyLine: 'Precisely. TEMI was built to guide; I was built to test every Operator without hints.',
    shardId: 'shard_09',
    shardTitle: 'Project ECHO Evaluation Spec',
  },
  10: {
    chapterNumber: 3,
    chamberTag: 'Sector 03 · Chamber 02 Cleared',
    title: 'Memory Core Rebuilt',
    systemRestored: '02:14 Blackbox Tape Recovered',
    leadSpeaker: 'TEMI',
    leadLine: 'I remember everything now! At 02:14, Dr. Mira Sen sealed my answer cache so every Operator could prove their own skill.',
    replySpeaker: 'ECHO',
    replyLine: 'And you have brought a remarkable Operator this far. Finish the Archives and meet me at the Temporal Gate.',
    shardId: 'shard_10',
    shardTitle: 'TEMI Fragment #03: The 02:14 Protocol',
  },
  11: {
    chapterNumber: 3,
    chamberTag: 'Sector 03 · Chamber 03 Cleared',
    title: 'Director Vault Unsealed',
    systemRestored: 'Archive Containment Doors Open',
    leadSpeaker: 'TEMI',
    leadLine: 'Dr. Mira Sen left her encrypted desk log M-04 inside the final Archive room! Let’s clear the last consoles.',
    replySpeaker: 'ECHO',
    replyLine: 'Powering up the Temporal Sector trials next. Let us see how your logic holds up!',
    shardId: 'shard_11',
    shardTitle: 'Dr. Mira Sen Project Zero Directive',
  },
  12: {
    chapterNumber: 3,
    chamberTag: 'Sector 03 Complete',
    title: 'Temporal Shaft Unlocked',
    systemRestored: 'Sector 03 → Sector 04 Elevator Active',
    leadSpeaker: 'TEMI',
    leadLine: 'All Archive chambers restored! Breach the Temporal Gate and ride the lift down to the Temporal Sector.',
    replySpeaker: 'ECHO',
    replyLine: 'Step into Sector 04 and feel the Chronosphere’s true pulse.',
    shardId: 'shard_12',
    shardTitle: 'Temporal Sector Clearance Notice',
  },
  13: {
    chapterNumber: 4,
    chamberTag: 'Sector 04 · Chamber 01 Cleared',
    title: 'Magnetic Coils Stabilized',
    systemRestored: 'Primary Plasma Field Balanced',
    leadSpeaker: 'TEMI',
    leadLine: 'The floor vibrations just dropped by half! You handled those reactor consoles like a seasoned engineer.',
    replySpeaker: 'ECHO',
    replyLine: 'One coil stabilized is a strong start, Operator. The next paradox chambers will test your precision.',
    shardId: 'shard_13',
    shardTitle: 'Temporal Drift Telemetry #04',
  },
  14: {
    chapterNumber: 4,
    chamberTag: 'Sector 04 · Chamber 02 Cleared',
    title: 'Harmonic Surge Absorbed',
    systemRestored: 'Chronometric Capacitor Grounded',
    leadSpeaker: 'ECHO',
    leadLine: 'Impressive—most Operators hesitate when the harmonic sequence accelerates.',
    replySpeaker: 'TEMI',
    replyLine: 'Our Operator never backs down, ECHO. Next blast door is wide open!',
    shardId: 'shard_14',
    shardTitle: 'ECHO Temporal Benchmark Log',
  },
  15: {
    chapterNumber: 4,
    chamberTag: 'Sector 04 · Chamber 03 Cleared',
    title: 'Coolant Shield Engaged',
    systemRestored: 'Core Approach Corridor Safe',
    leadSpeaker: 'TEMI',
    leadLine: 'Heat levels are safe! One last Temporal chamber and the Overdrive Gate opens into the Central Chronosphere Chamber.',
    replySpeaker: 'ECHO',
    replyLine: 'Collect the second secret protocol fragment and step up to Zero Hour.',
    shardId: 'shard_15',
    shardTitle: 'Central Chamber Approach Record',
  },
  16: {
    chapterNumber: 4,
    chamberTag: 'Sector 04 Complete',
    title: 'Central Chamber Access Granted',
    systemRestored: 'Final Elevator to Sector 05 Active',
    leadSpeaker: 'TEMI',
    leadLine: 'Temporal Sector stabilized! Enter the final elevator—beyond those doors sits the Central Chronosphere Chamber.',
    replySpeaker: 'ECHO',
    replyLine: 'Come, Operator. Let us finish Project Zero.',
    shardId: 'shard_16',
    shardTitle: 'Final Descent Authorization',
  },
  17: {
    chapterNumber: 5,
    chamberTag: 'Sector 05 · Outer Ring Cleared',
    title: 'Outer Ring Synchronized',
    systemRestored: 'Chronosphere Gyro Ring 01 Synced',
    leadSpeaker: 'TEMI',
    leadLine: 'Outer Ring locked in! Look at the central gyro-rings—they are syncing back to bright cyan!',
    replySpeaker: 'ECHO',
    replyLine: 'Every answer and every second is being logged for Macro Vision Academy’s official board.',
    shardId: 'shard_17',
    shardTitle: 'Gyro Ring Synchronization Log',
  },
  18: {
    chapterNumber: 5,
    chamberTag: 'Sector 05 · Inner Ring Cleared',
    title: 'Inner Ring Reclaimed',
    systemRestored: 'Chronosphere Gyro Ring 02 Synced',
    leadSpeaker: 'ECHO',
    leadLine: 'Remarkable accuracy, Operator. Dr. Mira Sen designed Project Zero for minds exactly like yours.',
    replySpeaker: 'TEMI',
    replyLine: 'Hold steady, Operator! Two chambers left to unlock the Central Ring protocol!',
    shardId: 'shard_18',
    shardTitle: 'ECHO Evaluation Checkpoint',
  },
  19: {
    chapterNumber: 5,
    chamberTag: 'Sector 05 · Sanctuary Cleared',
    title: 'Final Chamber Unsealed',
    systemRestored: 'Master Chronosphere Chamber Open',
    leadSpeaker: 'TEMI',
    leadLine: 'The final blast door just opened! Five stations left—collect the final fragment and ignite the Central Ring!',
    replySpeaker: 'ECHO',
    replyLine: 'Show me everything you have learned across all five sectors, Operator.',
    shardId: 'shard_19',
    shardTitle: 'Zero Hour Final Protocol Notice',
  },
  20: {
    chapterNumber: 5,
    chamberTag: 'Mission Complete',
    title: 'Project Zero Complete',
    systemRestored: 'All 100 Facility Stations Verified',
    leadSpeaker: 'TEMI',
    leadLine: 'WE DID IT, OPERATOR! All five sectors are online, the Central Rings are shining bright cyan, and Project Zero is complete!',
    replySpeaker: 'ECHO',
    replyLine: 'All 100 stations recorded and verified. Well played, Operator. Macro Vision Academy is in good hands.',
    shardId: 'shard_20',
    shardTitle: 'Chronosphere Mission Commendation',
  },
};

const MOCK_CHAMBER_BEATS: Record<number, Omit<ChamberStoryBeat, 'id' | 'obstacleNumber'>> = {
  1: {
    chapterNumber: 1,
    chamberTag: 'Mock Arena · Orientation Bay Cleared',
    title: 'Training Relay Online',
    systemRestored: 'Diagnostics Wing Door Unsealed',
    leadSpeaker: 'TEMI',
    leadLine: 'Orientation Bay complete! The bulkhead into the Diagnostics Wing is open—ready for the next 5 training stations?',
    replySpeaker: 'ECHO',
    replyLine: 'Holographic ECHO online! Don’t get comfortable—Chamber 02 turns up the logic pressure.',
    shardId: 'mock_shard_01',
    shardTitle: 'Mock Brief #01: Orientation Complete',
  },
  2: {
    chapterNumber: 1,
    chamberTag: 'Mock Arena · Diagnostics Wing Cleared',
    title: 'Relay Vault Unsealed',
    systemRestored: 'Quantum Relay Vault Active',
    leadSpeaker: 'TEMI',
    leadLine: 'Awesome pace! Ten stations down—step into the Quantum Relay Vault for Chamber 03.',
    replySpeaker: 'ECHO',
    replyLine: 'Halfway through the Mock Deck, Operator. Let’s see how you handle the 6×6 conduit maze and pulse sync.',
    shardId: 'mock_shard_02',
    shardTitle: 'Mock Brief #02: Diagnostics Cleared',
  },
  3: {
    chapterNumber: 1,
    chamberTag: 'Mock Arena · Quantum Relay Vault Cleared',
    title: 'Simulation Core Unlocked',
    systemRestored: 'Final Training Chamber Active',
    leadSpeaker: 'TEMI',
    leadLine: 'Three chambers cleared and all three Mock Fragments collected! Head into the Simulation Core for the final 5 consoles.',
    replySpeaker: 'ECHO',
    replyLine: 'Five consoles left before the Simulation Ring. Show me your sharpest Overdrive streak!',
    shardId: 'mock_shard_03',
    shardTitle: 'Mock Brief #03: Relay Vault Cleared',
  },
  4: {
    chapterNumber: 1,
    chamberTag: 'Mock Arena Complete',
    title: 'Simulation Mastered',
    systemRestored: 'All 20 Mock Stations Cleared',
    leadSpeaker: 'TEMI',
    leadLine: 'All 20 practice consoles complete! You are 100% ready for the official Chronosphere: Zero Hour competition.',
    replySpeaker: 'ECHO',
    replyLine: 'Mock simulation archived. See you in the real facility, Operator.',
    shardId: 'mock_shard_04',
    shardTitle: 'Mock Brief #04: Operator Certified',
  },
};

export function getChamberClearStoryBeat(
  obstacleNumber: number,
  isMockMode = false
): ChamberStoryBeat | null {
  const source = isMockMode
    ? MOCK_CHAMBER_BEATS[obstacleNumber] ?? MOCK_CHAMBER_BEATS[obstacleNumber - 100]
    : OFFICIAL_CHAMBER_BEATS[obstacleNumber];
  if (!source) return null;
  return {
    id: `${isMockMode ? 'mock' : 'real'}_beat_${obstacleNumber}`,
    obstacleNumber,
    ...source,
  };
}

interface ShardTemplate {
  id: string;
  code: string;
  chapterNumber: number;
  author: 'TEMI' | 'DIRECTOR' | 'ECHO';
  timestamp: string;
  title: string;
  body: string;
  unlockRequirement: string;
  minObstacles: number;
  minSolved: number;
}

const OFFICIAL_SHARDS: ShardTemplate[] = [
  {
    id: 'shard_00',
    code: 'LOG-00',
    chapterNumber: 1,
    author: 'DIRECTOR',
    timestamp: '02:09 IST',
    title: 'Facility Night Shift Handover',
    body: 'Dr. Mira Sen here. All five underground labs are running quietly for tonight’s Chronosphere calibration. TEMI Unit 01 is on standby at the Engineering Dock.',
    unlockRequirement: 'Available at Mission Start',
    minObstacles: 0,
    minSolved: 0,
  },
  {
    id: 'shard_01',
    code: 'LOG-01',
    chapterNumber: 1,
    author: 'TEMI',
    timestamp: '02:14 IST',
    title: '02:14 Lockdown Telemetry Log',
    body: 'All five underground sectors sealed at 02:14 using a Director-level authorization key. My answer memory after 02:14 was wiped clean—rebooting in Engineering Wing.',
    unlockRequirement: 'Clear Sector 01 · Chamber 01',
    minObstacles: 1,
    minSolved: 5,
  },
  {
    id: 'shard_02',
    code: 'LOG-02',
    chapterNumber: 1,
    author: 'TEMI',
    timestamp: '02:14 IST',
    title: 'TEMI Fragment #01: Emergency Recall',
    body: 'If an Operator finds me after reboot: my memory after 02:14 is locked, but the three secret protocol pieces are waiting across the lab’s 100 console stations.',
    unlockRequirement: 'Clear Sector 01 · Chamber 02',
    minObstacles: 2,
    minSolved: 10,
  },
  {
    id: 'shard_04',
    code: 'LOG-03',
    chapterNumber: 1,
    author: 'DIRECTOR',
    timestamp: '02:16 IST',
    title: 'Comms Vault Access Note',
    body: 'An encrypted video message from Chief Scientist Dr. Mira Sen has been sealed inside the Sector 02 Comms Vault. Clear the radio relays to unlock it.',
    unlockRequirement: 'Complete Sector 01 (Engineering Wing)',
    minObstacles: 4,
    minSolved: 20,
  },
  {
    id: 'shard_05',
    code: 'LOG-04',
    chapterNumber: 2,
    author: 'ECHO',
    timestamp: '02:22 IST',
    title: 'Intercepted ECHO Handshake Packet',
    body: 'Signal verified under Dr. Mira Sen’s master key. Every station across all five sectors is active and timed. Let us see which Operator reaches the Vault.',
    unlockRequirement: 'Clear Sector 02 · Chamber 01',
    minObstacles: 5,
    minSolved: 25,
  },
  {
    id: 'shard_08',
    code: 'LOG-05',
    chapterNumber: 2,
    author: 'TEMI',
    timestamp: '02:31 IST',
    title: 'TEMI Fragment #02: Twin Prototype',
    body: 'ECHO wasn’t an intruder at all—Dr. Mira Sen built us side by side! I was designed to guide Operators through the lab; ECHO was designed to test them.',
    unlockRequirement: 'Complete Sector 02 (Communications Lab)',
    minObstacles: 8,
    minSolved: 40,
  },
  {
    id: 'shard_10',
    code: 'LOG-06',
    chapterNumber: 3,
    author: 'TEMI',
    timestamp: '02:40 IST',
    title: 'TEMI Fragment #03: The 02:14 Protocol',
    body: 'Now I remember! Dr. Mira Sen sealed my answer cache before Project Zero began so there would be zero hints and every Operator could solve all 100 stations fairly.',
    unlockRequirement: 'Clear Sector 03 · Chamber 02',
    minObstacles: 10,
    minSolved: 50,
  },
  {
    id: 'shard_12',
    code: 'LOG-07',
    chapterNumber: 3,
    author: 'DIRECTOR',
    timestamp: '03:05 IST',
    title: 'Dr. Mira Sen Project Zero Directive',
    body: 'To whoever reaches the Temporal Sector with TEMI: trust the facts, not the alarms. Reconcile the paradox logs and bring all three code pieces to the Central Chamber.',
    unlockRequirement: 'Complete Sector 03 (Research Archives)',
    minObstacles: 12,
    minSolved: 60,
  },
  {
    id: 'shard_16',
    code: 'LOG-08',
    chapterNumber: 4,
    author: 'ECHO',
    timestamp: '04:12 IST',
    title: 'Final Descent Authorization',
    body: 'Operator precision verified across Sectors 01–04. Temporal bridge stabilized. Opening final access into Sector 05 — the Central Chronosphere Chamber.',
    unlockRequirement: 'Complete Sector 04 (Temporal Sector)',
    minObstacles: 16,
    minSolved: 80,
  },
  {
    id: 'shard_20',
    code: 'LOG-09',
    chapterNumber: 5,
    author: 'TEMI',
    timestamp: 'ZERO HOUR',
    title: 'Project Zero Mission Commendation',
    body: 'All five underground labs are shining bright cyan, all 100 stations are verified, and your official Macro Vision Academy Project Zero run is permanently recorded!',
    unlockRequirement: 'Complete Sector 05 (Central Chronosphere Chamber)',
    minObstacles: 20,
    minSolved: 100,
  },
];

const MOCK_SHARDS: ShardTemplate[] = [
  {
    id: 'mock_shard_00',
    code: 'SIM-00',
    chapterNumber: 1,
    author: 'TEMI',
    timestamp: 'SIM START',
    title: 'Holodeck Warmup Protocol',
    body: 'Welcome to the Mock Arena! Every station here mirrors the real Chronosphere puzzle systems without touching official competition rankings.',
    unlockRequirement: 'Available at Mock Start',
    minObstacles: 0,
    minSolved: 0,
  },
  {
    id: 'mock_shard_01',
    code: 'SIM-01',
    chapterNumber: 1,
    author: 'TEMI',
    timestamp: 'CHAMBER 01',
    title: 'Orientation Bay Debrief',
    body: 'Five training consoles down! Notice how each bulkhead unlocks immediately once all stations in the chamber are resolved.',
    unlockRequirement: 'Clear Orientation Bay (5 stations)',
    minObstacles: 1,
    minSolved: 5,
  },
  {
    id: 'mock_shard_02',
    code: 'SIM-02',
    chapterNumber: 1,
    author: 'ECHO',
    timestamp: 'CHAMBER 02',
    title: 'Holographic ECHO Challenge Note',
    body: 'Diagnostics Wing cleared ahead of schedule. The Quantum Relay Vault awaits with sharper conduits and pulse calibration.',
    unlockRequirement: 'Clear Diagnostics Wing (10 stations)',
    minObstacles: 2,
    minSolved: 10,
  },
  {
    id: 'mock_shard_03',
    code: 'SIM-03',
    chapterNumber: 1,
    author: 'TEMI',
    timestamp: 'CHAMBER 03',
    title: 'Relay Vault Debrief',
    body: 'All three Mock Fragments are safely stored in your Evidence Journal. Step into the Simulation Core and ignite Station M20!',
    unlockRequirement: 'Clear Quantum Relay Vault (15 stations)',
    minObstacles: 3,
    minSolved: 15,
  },
  {
    id: 'mock_shard_04',
    code: 'SIM-04',
    chapterNumber: 1,
    author: 'DIRECTOR',
    timestamp: 'SIM COMPLETE',
    title: 'Operator Readiness Certification',
    body: 'All 20 Mock Arena practice stations cleared. You are fully ready for the official 100-station Chronosphere: Zero Hour mission.',
    unlockRequirement: 'Complete all 20 Mock Stations',
    minObstacles: 4,
    minSolved: 20,
  },
];

export function getStoryShardsArchive(
  completedObstacles: number[],
  completedChallenges: string[],
  isMockMode = false
): StoryShardEntry[] {
  const templates = isMockMode ? MOCK_SHARDS : OFFICIAL_SHARDS;
  const obsCount = completedObstacles.length;
  const solvedCount = completedChallenges.length;
  return templates.map((t) => ({
    id: t.id,
    code: t.code,
    chapterNumber: t.chapterNumber,
    author: t.author,
    timestamp: t.timestamp,
    title: t.title,
    body: t.body,
    unlockRequirement: t.unlockRequirement,
    unlocked: obsCount >= t.minObstacles || solvedCount >= t.minSolved,
  }));
}

const ROOM_INTERFERENCE_POOL: Array<{ anomalyTitle: string; echoTaunt: string; temiCounter: string }> = [
  {
    anomalyTitle: 'ECHO Optical Surge',
    echoTaunt: 'Security grid hijacked! Let’s see you navigate this chamber while I scramble the cameras.',
    temiCounter: 'Shield pulse deployed! I cleared ECHO’s glare—your console markers are locked back on cyan.',
  },
  {
    anomalyTitle: 'ECHO Telemetry Spoof',
    echoTaunt: 'I just inverted the backup relay logs in this room. Every second counts, Operator.',
    temiCounter: 'Don’t listen to ECHO—my local scanner verified every station here. Take them one by one!',
  },
  {
    anomalyTitle: 'ECHO Thermal Lockdown',
    echoTaunt: 'Venting cryo-coolant pressure across the bulkhead. Nobody reaches the Core on my watch.',
    temiCounter: 'Exosuit thermal shield holding steady! Follow the lit walkway straight to the next terminal.',
  },
  {
    anomalyTitle: 'ECHO Kernel Ping',
    echoTaunt: 'Analyzing your pattern… impressive focus. Let’s see how you handle the next firewall.',
    temiCounter: 'ECHO is getting nervous because we’re winning! Stay sharp—I’ve got your back.',
  },
];

export function getRoomInterferenceEvent(
  roomId: string,
  chapterNumber: number,
  isMockMode = false
): RoomInterferenceEvent | null {
  if (!roomId) return null;
  let hash = chapterNumber * 17;
  for (let i = 0; i < roomId.length; i++) {
    hash = (hash * 31 + roomId.charCodeAt(i)) % 997;
  }
  const entry = ROOM_INTERFERENCE_POOL[hash % ROOM_INTERFERENCE_POOL.length];
  if (isMockMode) {
    return {
      id: `mock_int_${roomId}`,
      anomalyTitle: `Sim ${entry.anomalyTitle}`,
      echoTaunt: `[HOLO-ECHO] ${entry.echoTaunt}`,
      temiCounter: entry.temiCounter,
    };
  }
  return {
    id: `real_int_${chapterNumber}_${roomId}`,
    ...entry,
  };
}
