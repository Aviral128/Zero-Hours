import { PYTHON_SYNTAX_REFERENCE, type ServerChallengeDef } from './catalogShared.ts';

export const CHAPTER_4_CHALLENGES: ServerChallengeDef[] = [
  // OBSTACLE 13 — TEMPORAL STORAGE (Q61–Q65)
  {
    id: 'Q61',
    chapterNumber: 4,
    obstacleNumber: 13,
    obstacleTitle: 'Temporal Storage',
    orderIndex: 61,
    category: 'HIDDEN_OBJECT',
    title: 'Temporal Storage Key Locker',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'You and TEMI stepped into Sector 04, where ECHO’s time field bends normal metal keys. Read the rules below, check all three lockers, and collect the ONLY key that survives.',
    evidenceAssets: [
      {
        id: 'ev-q61-ledg',
        title: 'Sector 04 Key Rules',
        type: 'DIRECTORY',
        content:
          '• Copper-brass keys bend under ECHO’s time field.\n• Glass keys crack when turned in the lock.\n• Only a Lead-Quartz key with an ODD number under 8 survives Sector 04.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 't1',
          label: 'Locker T-1',
          subtitle: 'North Corner',
          compartments: [
            { id: 't1_1', label: 'Upper Tray', item: 'Bent brass bolt' },
            { id: 't1_2', label: 'Hook Rack', item: 'Alloy Key #04 (Copper-Zinc)', collectId: 'KEY_T1' },
          ],
        },
        {
          id: 't2',
          label: 'Locker T-2',
          subtitle: 'Center Spot',
          compartments: [
            { id: 't2_1', label: 'Pad', item: 'Quartz cushion strip' },
            { id: 't2_2', label: 'Inner Case', item: 'Alloy Key #07 (Lead-Quartz Core)', collectId: 'KEY_T2' },
          ],
        },
        {
          id: 't3',
          label: 'Locker T-3',
          subtitle: 'South Corner',
          compartments: [
            { id: 't3_1', label: 'Foam Tray', item: 'Cracked glass lens' },
            { id: 't3_2', label: 'Side Slot', item: 'Alloy Key #09 (Borosilicate Glass)', collectId: 'KEY_T3' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Check the Temporal Storage lockers and collect the safe key.',
    },
    environmentEffect: 'CHRONOMETER_KEY_RECOVERED',
    validationRule: { type: 'EXACT_STRING', expected: 'KEY_T2' },
  },
  {
    id: 'Q62',
    chapterNumber: 4,
    obstacleNumber: 13,
    obstacleTitle: 'Temporal Storage',
    orderIndex: 62,
    category: 'LOCK_AND_KEY',
    title: 'Mirror Keypad Code',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'ECHO put a mirror across the door keypad so the digits look backwards. Follow the two steps below and type the real 4-digit passcode.',
    evidenceAssets: [
      {
        id: 'ev-q62-ref',
        title: 'Mirror Code Rule',
        type: 'MANUAL',
        content:
          'Mirror Display: 5-0-2-7\nStep 1: Subtract 1 from every digit (if a digit is 0, it wraps around to 9).\nStep 2: Reverse the order of those 4 new digits to get the real passcode.',
      },
    ],
    interactiveConfig: {
      mode: 'KEYPAD',
      digits: 4,
      prompt: 'Enter Real 4-Digit Passcode',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Decode the mirror passcode and enter the real 4 digits.',
    },
    environmentEffect: 'OPTICAL_LOCK_DISENGAGED',
    validationRule: { type: 'EXACT_STRING', expected: '6194' },
  },
  {
    id: 'Q63',
    chapterNumber: 4,
    obstacleNumber: 13,
    obstacleTitle: 'Temporal Storage',
    orderIndex: 63,
    category: 'MATHEMATICS',
    title: 'Clock Drift Number Pattern',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'The clocks inside Temporal Storage are drifting out of sync in a growing pattern. Study TEMI’s log below and fill in BOTH missing readings.',
    evidenceAssets: [
      {
        id: 'ev-q63-seq',
        title: 'Clock Drift Log (ms)',
        type: 'LOG',
        content: 'Readings: 4 → 7 → 13 → 25 → [?] → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_BLANK',
      blankCount: 2,
      sequence: ['4', '7', '13', '25', '?', '?'],
      unit: 'ms',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the two missing numbers in the clock drift pattern.',
    },
    environmentEffect: 'DRIFT_ARRAY_CALIBRATED',
    validationRule: { type: 'NUMBER_LIST', expected: [49, 97] },
  },
  {
    id: 'Q64',
    chapterNumber: 4,
    obstacleNumber: 13,
    obstacleTitle: 'Temporal Storage',
    orderIndex: 64,
    category: 'PHYSICS',
    title: 'Pendulum Swing Time',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'To steady Sector 04’s master clock, TEMI lengthened the room’s pendulum from 3 m to 27 m. Using the formula below, find its new swing time T2 (in seconds).',
    evidenceAssets: [
      {
        id: 'ev-q64-pend',
        title: 'Pendulum Formula',
        type: 'FORMULA',
        content: 'T2 / T1 = √(L2 / L1)',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'T2 = T1 × √(L2 / L1)',
      readings: [
        { label: 'Starting Length / Swing Time', value: 'L1 = 3 m · T1 = 4 s' },
        { label: 'New Length (L2)', value: '27 m' },
      ],
      unit: 'seconds',
      inputLabel: 'New Swing Time (T2)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the new pendulum swing time from the given lengths and time.',
    },
    environmentEffect: 'PENDULUM_SYNCED',
    validationRule: { type: 'EXACT_NUMBER', expected: 12 },
  },
  {
    id: 'Q65',
    chapterNumber: 4,
    obstacleNumber: 13,
    obstacleTitle: 'Temporal Storage',
    orderIndex: 65,
    category: 'PYTHON_DEBUG',
    title: 'Boost Function Trace (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'Door 13 runs a short Python function that multiplies and adds to a number. Read the code and enter the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace boost(7) and enter the printed whole number.',
      initialCode: 'def boost(x):\n    return x * 2 + 3\n\nprint(boost(7))',
      inputLabel: 'Printed Integer',
      placeholder: 'Enter whole number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate what the Python boost(7) function prints.',
    },
    environmentEffect: 'BULKHEAD_13_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 17 },
  },

  // OBSTACLE 14 — LOGIC CHAMBER (Q66–Q70)
  {
    id: 'Q66',
    chapterNumber: 4,
    obstacleNumber: 14,
    obstacleTitle: 'Logic Chamber',
    orderIndex: 66,
    category: 'LOGIC',
    title: 'Floating Platform Bridge Order',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'The floor inside the Logic Chamber broke into five floating platforms! Put Platforms P1–P5 in order from Stage 1 to Stage 5 using the clues below so you and TEMI can cross.',
    evidenceAssets: [
      {
        id: 'ev-q66-plat',
        title: 'Platform Order Clues',
        type: 'MANUAL',
        content:
          '• Platform P5 sits right between Platform P2 and Platform P1.\n• Platform P2 comes before Platform P1.\n• Platform P1 comes right before Platform P3.\n• Platform P3 comes right before Platform P4.',
      },
    ],
    interactiveConfig: {
      mode: 'SEQUENCE_ORDER',
      slotLabels: ['Stage 1', 'Stage 2', 'Stage 3', 'Stage 4', 'Stage 5'],
      items: [
        { id: 'P4', label: 'Platform P4 — Exit Anchor' },
        { id: 'P3', label: 'Platform P3 — Phase Bridge' },
        { id: 'P5', label: 'Platform P5 — Stabilizer Ring' },
        { id: 'P1', label: 'Platform P1 — Harmonic Node' },
        { id: 'P2', label: 'Platform P2 — Entry Dock' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Put the five floating platforms in order from Stage 1 to Stage 5.',
    },
    environmentEffect: 'PLATFORMS_ALIGNED',
    validationRule: { type: 'ORDERED_LIST', expected: ['P2', 'P5', 'P1', 'P3', 'P4'] },
  },
  {
    id: 'Q67',
    chapterNumber: 4,
    obstacleNumber: 14,
    obstacleTitle: 'Logic Chamber',
    orderIndex: 67,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Find the Rogue Background Program',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI caught a sneaky program breaking the security rules inside the Logic Chamber. Check each program against the rules below and pick the ONE rule-breaker.',
    evidenceAssets: [
      {
        id: 'ev-q67-echo',
        title: 'Security Permission Rules',
        type: 'MANUAL',
        content:
          'A program is ONLY allowed to run root calls if BOTH rules hold:\n1. Signed by CERT-MIRA.\n2. Running on an EVEN-numbered port.\nAny program making > 0 root calls while breaking these rules is a rogue program.',
      },
    ],
    interactiveConfig: {
      telemetry: [
        { label: 'Process #01 · Nav-Kernel', value: 'Port 402 · CERT-MIRA · 0 root calls' },
        { label: 'Process #02 · HVAC-Gov', value: 'Port 408 · CERT-MIRA · 2 root calls' },
        { label: 'Process #03 · Relay-Sync', value: 'Port 407 · CERT-ECHO · 14 root calls' },
        { label: 'Process #04 · Light-Sched', value: 'Port 412 · CERT-MIRA · 1 root call' },
      ],
      modules: [
        { id: 'NAV', label: 'Process #01 · Nav-Kernel' },
        { id: 'HVAC', label: 'Process #02 · HVAC-Gov' },
        { id: 'SPOOF', label: 'Process #03 · Relay-Sync' },
        { id: 'LIGHT', label: 'Process #04 · Light-Sched' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Check the logs and pick the rogue program.',
    },
    environmentEffect: 'ECHO_SPOOF_ISOLATED',
    validationRule: { type: 'EXACT_STRING', expected: 'SPOOF' },
  },
  {
    id: 'Q68',
    chapterNumber: 4,
    obstacleNumber: 14,
    obstacleTitle: 'Logic Chamber',
    orderIndex: 68,
    category: 'LOCK_AND_KEY',
    title: 'Match Keys to Three Chambers',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Three locked chambers block the Logic Chamber’s main power switch. Match the three keys (CHRONO, PHASE, NULL) to Chambers Alpha, Beta, and Gamma using the clues below.',
    evidenceAssets: [
      {
        id: 'ev-q68-tri',
        title: 'Chamber Key Clues',
        type: 'RECORD',
        content:
          '• Chamber Gamma does NOT take CHRONO or NULL.\n• Chamber Alpha does NOT take CHRONO.\n• Every chamber uses a different key.',
      },
    ],
    interactiveConfig: {
      mode: 'KEY_ASSIGNMENT',
      keys: ['CHRONO', 'PHASE', 'NULL'],
      chambers: [
        { id: 'ALPHA', label: 'Chamber Alpha' },
        { id: 'BETA', label: 'Chamber Beta' },
        { id: 'GAMMA', label: 'Chamber Gamma' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Match CHRONO, PHASE, and NULL keys to Chambers Alpha, Beta, and Gamma.',
    },
    environmentEffect: 'TRI_CHAMBER_UNLOCKED',
    validationRule: { type: 'MAP_EXACT', expected: { ALPHA: 'NULL', BETA: 'CHRONO', GAMMA: 'PHASE' } },
  },
  {
    id: 'Q69',
    chapterNumber: 4,
    obstacleNumber: 14,
    obstacleTitle: 'Logic Chamber',
    orderIndex: 69,
    category: 'MATHEMATICS',
    title: 'Resonator Number Pattern',
    difficulty: 'MEDIUM',
    estimatedSeconds: 40,
    instructions:
      'The Logic Chamber’s resonator hums in a classic number pattern. Study TEMI’s log below and type the next number.',
    evidenceAssets: [
      {
        id: 'ev-q69-fib',
        title: 'Resonator Pattern Log',
        type: 'LOG',
        content: 'Harmonics (Hz): 3 → 5 → 8 → 13 → 21 → 34 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['3', '5', '8', '13', '21', '34', '?'],
      unit: 'Hz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the resonator sequence.',
    },
    environmentEffect: 'FIBONACCI_RESONATOR_SET',
    validationRule: { type: 'EXACT_NUMBER', expected: 55 },
  },
  {
    id: 'Q70',
    chapterNumber: 4,
    obstacleNumber: 14,
    obstacleTitle: 'Logic Chamber',
    orderIndex: 70,
    category: 'MEMORY',
    title: 'Fast 7-Shape Flash Lock',
    difficulty: 'HARD',
    estimatedSeconds: 45,
    instructions:
      'ECHO flashed a fast 7-shape lock across Door 14 leading to the Resonance Bridge. Watch carefully for 3.5 seconds, then click the shapes in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 3.5,
      sequenceLength: 7,
      previewSequence: ['SQUARE', 'STAR', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'STAR', 'CIRCLE'],
      palette: [
        { id: 'CIRCLE', label: 'Circle' },
        { id: 'STAR', label: 'Star' },
        { id: 'SQUARE', label: 'Square' },
        { id: 'TRIANGLE', label: 'Triangle' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 7-shape flash sequence.',
    },
    environmentEffect: 'BULKHEAD_14_OPENED',
    validationRule: {
      type: 'ORDERED_LIST',
      expected: ['SQUARE', 'STAR', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'STAR', 'CIRCLE'],
    },
  },

  // OBSTACLE 15 — RESONANCE BRIDGE (Q71–Q75)
  {
    id: 'Q71',
    chapterNumber: 4,
    obstacleNumber: 15,
    obstacleTitle: 'Resonance Bridge',
    orderIndex: 71,
    category: 'RHYTHM',
    title: 'Two-Key Bridge Rhythm Sync',
    difficulty: 'HARD',
    estimatedSeconds: 60,
    instructions:
      'The Resonance Bridge is shaking under ECHO’s wave pulse! Watch the 8-beat rhythm — including pressing two keys at once (`D+J` and `F+K`) — and repeat it to steady the bridge.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 94,
      allowSimultaneous: true,
      pattern: [['D'], ['F'], ['D', 'J'], ['K'], ['F', 'K'], ['J'], ['D', 'J'], ['K']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat two-key bridge rhythm.',
    },
    environmentEffect: 'BRIDGE_HARMONIC_SYNCED',
    validationRule: {
      type: 'RHYTHM_PATTERN',
      expectedBeats: [['D'], ['F'], ['D', 'J'], ['K'], ['F', 'K'], ['J'], ['D', 'J'], ['K']],
      minAccuracy: 0.75,
    },
  },
  {
    id: 'Q72',
    chapterNumber: 4,
    obstacleNumber: 15,
    obstacleTitle: 'Resonance Bridge',
    orderIndex: 72,
    category: 'PYTHON_DEBUG',
    title: 'Fix the Loop Range (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'This Python loop is supposed to print `1, 2, 3, 4, 5`, but `range(1, 5)` stops at `4`. Change the stop number so `5` is printed too.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Update range(1, 5) to range(1, 6) so numbers 1 through 5 are printed.',
      initialCode: 'for n in range(1, 5):\n    print(n)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Update range(1, 5) so the Python loop prints 1 through 5.',
    },
    environmentEffect: 'PHASE_ACCUMULATOR_PATCHED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'for\\s+n\\s+in\\s+range\\(\\s*1\\s*,\\s*6\\s*\\)\\s*:',
      forbiddenSubstrings: ['range(1, 5)'],
      mustContainAll: ['print(n)'],
    },
  },
  {
    id: 'Q73',
    chapterNumber: 4,
    obstacleNumber: 15,
    obstacleTitle: 'Resonance Bridge',
    orderIndex: 73,
    category: 'RHYTHM',
    title: 'Bridge Rhythm with Pauses',
    difficulty: 'HARD',
    estimatedSeconds: 60,
    instructions:
      'ECHO switched the bridge to a tricky beat with silent REST pauses and two-key presses (`D+K` and `F+J`). Watch carefully and repeat all 8 beats.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 92,
      allowSimultaneous: true,
      pattern: [['D', 'K'], ['REST'], ['F', 'J'], ['D'], ['REST'], ['F', 'J'], ['K'], ['D', 'K']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat rhythm with two-key presses and silent rests.',
    },
    environmentEffect: 'BRIDGE_DAMPENERS_LOCKED',
    validationRule: {
      type: 'RHYTHM_PATTERN',
      expectedBeats: [['D', 'K'], ['REST'], ['F', 'J'], ['D'], ['REST'], ['F', 'J'], ['K'], ['D', 'K']],
      minAccuracy: 0.75,
    },
  },
  {
    id: 'Q74',
    chapterNumber: 4,
    obstacleNumber: 15,
    obstacleTitle: 'Resonance Bridge',
    orderIndex: 74,
    category: 'WIRING',
    title: 'Bridge Anchor Wire Match',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The bridge’s four anchor cables came loose during the shake. Connect each cable on the left to its matching anchor using TEMI’s clues below.',
    evidenceAssets: [
      {
        id: 'ev-q74-wire',
        title: 'Bridge Cable Clues',
        type: 'DIAGRAM',
        content:
          '• Opposite directions (North & South, or East & West) NEVER go on back-to-back anchor numbers (like 1 & 2, 2 & 3, or 3 & 4).\n• Flux West connects to Anchor 1.\n• Flux South connects to an even-numbered anchor lower than Flux North’s anchor.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'FN', label: 'Flux North' },
        { id: 'FS', label: 'Flux South' },
        { id: 'FE', label: 'Flux East' },
        { id: 'FW', label: 'Flux West' },
      ],
      targets: [
        { id: 'A1', label: 'Bridge Anchor 1' },
        { id: 'A2', label: 'Bridge Anchor 2' },
        { id: 'A3', label: 'Bridge Anchor 3' },
        { id: 'A4', label: 'Bridge Anchor 4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Connect each cable to its matching bridge anchor.',
    },
    environmentEffect: 'BRIDGE_CONDUITS_ROUTED',
    validationRule: { type: 'MAP_EXACT', expected: { FN: 'A4', FS: 'A2', FE: 'A3', FW: 'A1' } },
  },
  {
    id: 'Q75',
    chapterNumber: 4,
    obstacleNumber: 15,
    obstacleTitle: 'Resonance Bridge',
    orderIndex: 75,
    category: 'PHYSICS',
    title: 'Bridge Coil Power Check',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Door 15 will only open once TEMI calculates the electrical power (in Watts) used by the bridge coil. Find P using the formula and readings below.',
    evidenceAssets: [
      {
        id: 'ev-q75-pow',
        title: 'Electric Power Formula',
        type: 'FORMULA',
        content: 'Electrical Power P = V² ÷ R',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'P = V² / R',
      readings: [
        { label: 'Coil Voltage (V)', value: '36 V' },
        { label: 'Coil Resistance (R)', value: '9 Ω' },
      ],
      unit: 'Watts',
      inputLabel: 'Power Used (P)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the bridge coil power from voltage and resistance.',
    },
    environmentEffect: 'BULKHEAD_15_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 144 },
  },

  // OBSTACLE 16 — DISTORTED PASSAGE (Q76–Q80)
  {
    id: 'Q76',
    chapterNumber: 4,
    obstacleNumber: 16,
    obstacleTitle: 'Distorted Passage',
    orderIndex: 76,
    category: 'MAZE',
    title: 'Rotating Pipe Maze',
    difficulty: 'HARD',
    estimatedSeconds: 65,
    instructions:
      'The hallway power pipes got twisted inside the Distorted Passage. Click the pipe tiles to rotate them 90° clockwise until power flows from Start (top-left) to Goal (bottom-right).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'ROTATING_PIPES',
      rows: 4,
      cols: 4,
      start: [0, 0],
      goal: [3, 3],
      baseTiles: [
        ['START', 'STRAIGHT', 'CORNER', 'BLOCK'],
        ['BLOCK', 'CORNER', 'CORNER', 'BLOCK'],
        ['BLOCK', 'CORNER', 'STRAIGHT', 'CORNER'],
        ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
      ],
      initialRotations: [
        [0, 0, 0, 0],
        [0, 3, 1, 0],
        [0, 2, 0, 0],
        [0, 0, 0, 0],
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Rotate the pipe tiles to connect Start to Goal.',
    },
    environmentEffect: 'TEMPORAL_CONDUIT_CONNECTED',
    validationRule: {
      type: 'ROTATING_PIPE_GRID',
      rows: 4,
      cols: 4,
      start: [0, 0],
      goal: [3, 3],
      baseTiles: [
        ['START', 'STRAIGHT', 'CORNER', 'BLOCK'],
        ['BLOCK', 'CORNER', 'CORNER', 'BLOCK'],
        ['BLOCK', 'CORNER', 'STRAIGHT', 'CORNER'],
        ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
      ],
    },
  },
  {
    id: 'Q77',
    chapterNumber: 4,
    obstacleNumber: 16,
    obstacleTitle: 'Distorted Passage',
    orderIndex: 77,
    category: 'LOGIC',
    title: 'Gravity Gate Weight Balance',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'A gravity gate blocks the passage to Sector 05. Place ALL FIVE weights (7, 9, 12, 14, 18) onto the LEFT and RIGHT pans so both sides match.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'BALANCE_SCALE',
      weights: [7, 9, 12, 14, 18],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Place all five weights onto the Left and Right pans so both sides balance equally.',
    },
    environmentEffect: 'PARADOX_SCALE_BALANCED',
    validationRule: { type: 'BALANCE_SCALE', weights: [7, 9, 12, 14, 18] },
  },
  {
    id: 'Q78',
    chapterNumber: 4,
    obstacleNumber: 16,
    obstacleTitle: 'Distorted Passage',
    orderIndex: 78,
    category: 'DETECTIVE',
    title: 'Public Report vs. Real Sensor Log',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI pulled up the public crash report next to the real reactor sensor log. Pick the statement below that matches the real log and proves there was NO reactor crash at 02:13.',
    evidenceAssets: [
      {
        id: 'ev-q78-disc',
        title: 'Public Report vs. Real Sensor Log',
        type: 'RECORD',
        content:
          'Public Report (02:13): "A coolant leak warmed the tank above 10 K, dropping the magnetic field below 5 Tesla."\n\nReal Sensor Log (02:13 – 02:15):\n• Magnetic Field: 14.20 T (Safe: > 13.5 T)\n• Liquid Helium Coolant: 4.1 K (Safe: < 4.5 K)\n• Corridor Doors: Locked at 02:14 by Manual Override\n• Comms Band-7 Static: +18 dB (Active jammer detected)',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which statement matches the real sensor log and disproves the public crash report?',
      options: [
        { id: 'FIELD_STEADY', label: 'Magnetic field held at 14.20 T and coolant stayed at 4.1 K, both inside safe limits' },
        { id: 'DOOR_SEAL', label: 'Corridor doors stayed open until 02:15 with no override' },
        { id: 'DESK_B', label: 'Coolant temperature jumped to 14.20 K before cooling down' },
        { id: 'NOISE', label: 'Comms Band-7 static stayed at 0 dB with zero jamming' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Compare the public report with the sensor log and pick the proof.',
    },
    environmentEffect: 'DISCREPANCY_PROVED',
    validationRule: { type: 'EXACT_STRING', expected: 'FIELD_STEADY' },
  },
  {
    id: 'Q79',
    chapterNumber: 4,
    obstacleNumber: 16,
    obstacleTitle: 'Distorted Passage',
    orderIndex: 79,
    category: 'PYTHON_DEBUG',
    title: 'Filtered Total Loop (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'This short Python loop adds ONLY the numbers bigger than 4 (`n > 4`) to `total`. Read the code carefully and enter the final number printed.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Add only the numbers greater than 4 in [3, 6, 5, 8] and enter the printed total.',
      initialCode: 'total = 0\nfor n in [3, 6, 5, 8]:\n    if n > 4:\n        total = total + n\nprint(total)',
      inputLabel: 'Printed Sum',
      placeholder: 'Enter whole number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the filtered Python sum loop over [3, 6, 5, 8].',
    },
    environmentEffect: 'EVENT_FILTER_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 19 },
  },
  {
    id: 'Q80',
    chapterNumber: 4,
    obstacleNumber: 16,
    obstacleTitle: 'Distorted Passage',
    orderIndex: 80,
    category: 'DETECTIVE',
    title: 'ECHO’s 2-Digit Gate Code',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'ECHO hid Protocol Fragment II inside a short packet list on the blast door to the Central Chamber. Follow the rule below to get the 2-digit number and unlock Sector 05.',
    evidenceAssets: [
      {
        id: 'ev-q80-sig',
        title: 'ECHO Door Packet List',
        type: 'RECORD',
        content:
          'PKT-A · RING-04 · MASK=OFF · VAL=19\nPKT-B · RING-02 · MASK=ON  · VAL=21\nPKT-C · RING-04 · MASK=ON  · VAL=07\nPKT-D · RING-04 · MASK=ON  · VAL=06\nPKT-E · RING-01 · MASK=ON  · VAL=11\nPKT-F · RING-04 · MASK=OFF · VAL=09\n\nRule: Add up the VAL numbers of ONLY the packets in RING-04 that have MASK=ON.',
      },
    ],
    interactiveConfig: {
      mode: 'TEXT_INPUT',
      inputLabel: 'Protocol Fragment II (2-Digit Number)',
      placeholder: 'Enter 2-digit number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the 2-digit Protocol Fragment II from ECHO’s door packet list.',
    },
    environmentEffect: 'SECTOR_04_BLAST_DOOR_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 13 },
    evidenceReward: {
      itemKey: 'ev_protocol_clue_2',
      title: 'Project Zero Protocol Fragment II',
      category: 'PROTOCOL_CLUE',
      content: 'Decoded from ECHO’s Sector 04 Gate Code — Section 2 Code: 13',
    },
  },
];
