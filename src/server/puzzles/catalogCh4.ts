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
    title: 'Temporal Containment Locker',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'You and TEMI just stepped into Sector 04, where ECHO’s time field warps normal metal keys. Read the shielding spec below, inspect all three lockers, and collect the ONLY phase-safe chronometer key.',
    evidenceAssets: [
      {
        id: 'ev-q61-ledg',
        title: 'Sector 04 Shielding Spec',
        type: 'DIRECTORY',
        content:
          '• Copper-brass alloys warp under ECHO’s temporal field.\n• Borosilicate glass shatters during lock torque.\n• Only a Lead-Quartz shielded key with an ODD serial number under 8 survives Sector 04.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 't1',
          label: 'Locker T-1',
          subtitle: 'Bay North',
          compartments: [
            { id: 't1_1', label: 'Upper Tray', item: 'Warped brass bolt' },
            { id: 't1_2', label: 'Hook Rack', item: 'Alloy Key #04 (Copper-Zinc)', collectId: 'KEY_T1' },
          ],
        },
        {
          id: 't2',
          label: 'Locker T-2',
          subtitle: 'Bay Center',
          compartments: [
            { id: 't2_1', label: 'Calibration Pad', item: 'Quartz dampener strip' },
            { id: 't2_2', label: 'Inner Case', item: 'Alloy Key #07 (Lead-Quartz Core)', collectId: 'KEY_T2' },
          ],
        },
        {
          id: 't3',
          label: 'Locker T-3',
          subtitle: 'Bay South',
          compartments: [
            { id: 't3_1', label: 'Foam Insert', item: 'Fractured diffraction lens' },
            { id: 't3_2', label: 'Side Slot', item: 'Alloy Key #09 (Borosilicate Glass)', collectId: 'KEY_T3' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Inspect the Temporal Storage lockers and collect the Phase-Shielded Chronometer Key.',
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
    title: 'Mirror-Reflected Optical Keypad',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'ECHO placed a glass mirror across the storage door keypad so its code appears backwards. Read the mirror note below and type the real 4-digit passcode.',
    evidenceAssets: [
      {
        id: 'ev-q62-ref',
        title: 'Mirror + Shift Lock Rule',
        type: 'MANUAL',
        content:
          'Reflected Display: 5-0-2-7\nStep 1: Subtract 1 from every digit (if a digit is 0, it wraps around to 9).\nStep 2: Reverse the resulting 4 digits to get the real passcode.',
      },
    ],
    interactiveConfig: {
      mode: 'KEYPAD',
      digits: 4,
      prompt: 'Enter Un-Reflected 4-Digit Code',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Reverse the mirrored code and enter the real 4-digit passcode.',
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
    title: 'Temporal Drift Interval Series',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'The clocks inside Temporal Storage are drifting out of sync in a growing pattern. Study TEMI’s sensor log below and enter BOTH missing readings.',
    evidenceAssets: [
      {
        id: 'ev-q63-seq',
        title: 'Drift Sensor Log (ms)',
        type: 'LOG',
        content: 'Readings: 3 → 5 → 9 → 17 → [?] → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_BLANK',
      blankCount: 2,
      sequence: ['3', '5', '9', '17', '?', '?'],
      unit: 'ms',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the two missing numbers in the temporal drift pattern.',
    },
    environmentEffect: 'DRIFT_ARRAY_CALIBRATED',
    validationRule: { type: 'NUMBER_LIST', expected: [33, 65] },
  },
  {
    id: 'Q64',
    chapterNumber: 4,
    obstacleNumber: 13,
    obstacleTitle: 'Temporal Storage',
    orderIndex: 64,
    category: 'PHYSICS',
    title: 'Chronometric Pendulum Period',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'To steady Sector 04’s master clock, TEMI extended the room’s pendulum from 4 m to 16 m. Using the scaling law below, find its new swing time T2 (in seconds).',
    evidenceAssets: [
      {
        id: 'ev-q64-pend',
        title: 'Pendulum Scaling Law',
        type: 'FORMULA',
        content: 'T2 / T1 = √(L2 / L1)',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'T2 = T1 × √(L2 / L1)',
      readings: [
        { label: 'Reference Length / Period', value: 'L1 = 4 m · T1 = 4 s' },
        { label: 'Extended Length (L2)', value: '16 m' },
      ],
      unit: 'seconds',
      inputLabel: 'New Period (T2)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the new pendulum period from the given lengths and reference time.',
    },
    environmentEffect: 'PENDULUM_SYNCED',
    validationRule: { type: 'EXACT_NUMBER', expected: 8 },
  },
  {
    id: 'Q65',
    chapterNumber: 4,
    obstacleNumber: 13,
    obstacleTitle: 'Temporal Storage',
    orderIndex: 65,
    category: 'PYTHON_DEBUG',
    title: 'Paradox Time-Shift Function (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'ECHO locked Door 13 behind a short Python script that calls `shift` twice. Read the code carefully and enter the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace the Python function calls and enter the exact printed integer.',
      initialCode: 'def shift(x):\n    return x * 3 - 4\n\nprint(shift(shift(3)))',
      inputLabel: 'Printed Integer',
      placeholder: 'Enter integer output',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the nested Python function call and enter the printed integer.',
    },
    environmentEffect: 'BULKHEAD_13_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 11 },
  },

  // OBSTACLE 14 — LOGIC CHAMBER (Q66–Q70)
  {
    id: 'Q66',
    chapterNumber: 4,
    obstacleNumber: 14,
    obstacleTitle: 'Logic Chamber',
    orderIndex: 66,
    category: 'LOGIC',
    title: 'Paradox Platform Alignment',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'The floor inside the Logic Chamber broke into five floating platforms! Put Platforms P1–P5 in the right order from Stage 1 to Stage 5 using the clues below so you and TEMI can cross.',
    evidenceAssets: [
      {
        id: 'ev-q66-plat',
        title: 'Platform Order Rules',
        type: 'MANUAL',
        content:
          '• Platform P5 sits immediately between Platform P2 and Platform P1.\n• Platform P2 comes before Platform P1.\n• Platform P1 comes immediately before Platform P3.\n• Platform P3 comes immediately before Platform P4.',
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
      screenReaderSummary: 'Place the five floating platforms in order from Stage 1 to Stage 5.',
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
    title: 'ECHO Autonomous Telemetry Audit',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI detected an unauthorized process issuing lockdown overrides inside the Logic Chamber. Cross-check every running daemon against the Root Authorization Policy below and isolate the rogue process.',
    evidenceAssets: [
      {
        id: 'ev-q67-echo',
        title: 'Root Authorization Policy',
        type: 'MANUAL',
        content:
          'A process may issue root overrides ONLY if ALL conditions hold:\n1. Signed by certificate CERT-MIRA.\n2. Running on an EVEN-numbered port.\nAny process violating these rules while issuing > 0 root calls is a rogue spoofing daemon.',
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
      screenReaderSummary: 'Review the AI logs and select the rogue program.',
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
    title: 'Tri-Chamber Temporal Key Lock',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Three locked temporal pods block the Logic Chamber’s main power switch. Match the three keys (CHRONO, PHASE, NULL) to Chambers Alpha, Beta, and Gamma using the clues below.',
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
      screenReaderSummary: 'Assign CHRONO, PHASE, and NULL keys to Chambers Alpha, Beta, and Gamma.',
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
    title: 'Fibonacci Resonance Sequence',
    difficulty: 'MEDIUM',
    estimatedSeconds: 40,
    instructions:
      'The Logic Chamber’s resonator hums in a classic number pattern. Study the trace TEMI recorded below and enter the next frequency.',
    evidenceAssets: [
      {
        id: 'ev-q69-fib',
        title: 'Resonator Harmonic Trace',
        type: 'LOG',
        content: 'Harmonics (Hz): 2 → 3 → 5 → 8 → 13 → 21 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['2', '3', '5', '8', '13', '21', '?'],
      unit: 'Hz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the resonator sequence.',
    },
    environmentEffect: 'FIBONACCI_RESONATOR_SET',
    validationRule: { type: 'EXACT_NUMBER', expected: 34 },
  },
  {
    id: 'Q70',
    chapterNumber: 4,
    obstacleNumber: 14,
    obstacleTitle: 'Logic Chamber',
    orderIndex: 70,
    category: 'MEMORY',
    title: 'Temporal Echo Flash Memory',
    difficulty: 'HARD',
    estimatedSeconds: 45,
    instructions:
      'ECHO flashed a fast 7-symbol barrier across Door 14 leading to the Resonance Bridge. Watch carefully for 4 seconds, then click the symbols in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 4,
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
      screenReaderSummary: 'Watch and repeat the 7-symbol temporal echo sequence.',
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
    title: 'Dual-Channel Harmonic Sync',
    difficulty: 'HARD',
    estimatedSeconds: 60,
    instructions:
      'The Resonance Bridge is shaking under ECHO’s wave pulse! Watch the 8-beat rhythm — including two-key presses (`D+J` and `F+K`) — and repeat it to steady the bridge.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 88,
      allowSimultaneous: true,
      pattern: [['D'], ['F'], ['D', 'J'], ['K'], ['F', 'K'], ['J'], ['D', 'J'], ['K']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat dual-key bridge rhythm.',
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
    title: 'Phase Accumulator Step Bug (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI’s bridge stabilizer script is supposed to add the even numbers `2, 4, 6, 8, and 10`, but the final sum is too low. Fix the Python loop so `10` is also included.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Fix the Python loop so phase_sum adds 2, 4, 6, 8, and 10.',
      initialCode: 'phase_sum = 0\nfor hz in range(2, 10, 2):\n    phase_sum += hz\nprint(phase_sum)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the range stop bound in the Python loop so 10 is included.',
    },
    environmentEffect: 'PHASE_ACCUMULATOR_PATCHED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'for\\s+hz\\s+in\\s+range\\(\\s*2\\s*,\\s*(11|12)\\s*,\\s*2\\s*\\)\\s*:',
      forbiddenSubstrings: ['range(2, 10, 2)'],
      mustContainAll: ['phase_sum += hz'],
    },
  },
  {
    id: 'Q73',
    chapterNumber: 4,
    obstacleNumber: 15,
    obstacleTitle: 'Resonance Bridge',
    orderIndex: 73,
    category: 'RHYTHM',
    title: 'Paradox Syncopation Matrix',
    difficulty: 'HARD',
    estimatedSeconds: 60,
    instructions:
      'ECHO switched the bridge dampeners to a tricky beat with silent REST gaps and two-key presses (`D+K` and `F+J`). Watch carefully and repeat all 8 beats.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 86,
      allowSimultaneous: true,
      pattern: [['D', 'K'], ['REST'], ['F', 'J'], ['D'], ['REST'], ['F', 'J'], ['K'], ['D', 'K']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat rhythm with chords and silent rests.',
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
    title: 'Bridge Phase Conduit Panel',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The bridge’s four anchor cables came loose during the tremor. Connect each flux cable on the left to its right anchor using TEMI’s diagram below.',
    evidenceAssets: [
      {
        id: 'ev-q74-wire',
        title: 'Bridge Field Routing Rules',
        type: 'DIAGRAM',
        content:
          '• Opposite directions (North & South, or East & West) NEVER connect to consecutive anchor numbers (e.g., not 1 & 2, 2 & 3, or 3 & 4).\n• Flux West connects to Anchor 1.\n• Flux South connects to an even-numbered anchor lower than Flux North’s anchor.',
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
      screenReaderSummary: 'Connect each flux cable to its matching bridge anchor.',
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
    title: 'Bridge Coil Power Dissipation',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Door 15 will only unlock once TEMI logs the exact electrical power (in Watts) used by the bridge coil. Calculate P using the readings below.',
    evidenceAssets: [
      {
        id: 'ev-q75-pow',
        title: 'Coil Power Equation',
        type: 'FORMULA',
        content: 'Electrical Power P = V² / R',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'P = V² / R',
      readings: [
        { label: 'Coil Voltage (V)', value: '24 V' },
        { label: 'Coil Resistance (R)', value: '8 Ω' },
      ],
      unit: 'Watts',
      inputLabel: 'Dissipated Power (P)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the bridge coil power from voltage and resistance.',
    },
    environmentEffect: 'BULKHEAD_15_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 72 },
  },

  // OBSTACLE 16 — DISTORTED PASSAGE (Q76–Q80)
  {
    id: 'Q76',
    chapterNumber: 4,
    obstacleNumber: 16,
    obstacleTitle: 'Distorted Passage',
    orderIndex: 76,
    category: 'MAZE',
    title: 'Rotating Temporal Conduit Matrix',
    difficulty: 'HARD',
    estimatedSeconds: 65,
    instructions:
      'The hallway power pipes twisted inside the Distorted Passage. Click the pipe tiles to turn them 90° clockwise until power flows from Start (top-left) to Goal (bottom-right).',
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
      screenReaderSummary: 'Rotate the conduit tiles to connect Start to Goal.',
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
    title: 'Paradox Mass Equilibrium',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'A gravity gate blocks the passage to Sector 05. Place ALL FIVE weights (5, 7, 9, 11, 14) onto the LEFT and RIGHT pans so both sides match.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'BALANCE_SCALE',
      weights: [5, 7, 9, 11, 14],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Place all five weights onto the Left and Right pans so both sides balance equally.',
    },
    environmentEffect: 'PARADOX_SCALE_BALANCED',
    validationRule: { type: 'BALANCE_SCALE', weights: [5, 7, 9, 11, 14] },
  },
  {
    id: 'Q78',
    chapterNumber: 4,
    obstacleNumber: 16,
    obstacleTitle: 'Distorted Passage',
    orderIndex: 78,
    category: 'DETECTIVE',
    title: 'Archive Discrepancy Screen',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI pulled up the public accident report next to the real reactor sensor log. Pick the reading below that proves there was NEVER a reactor crash at 02:13.',
    evidenceAssets: [
      {
        id: 'ev-q78-disc',
        title: 'Public Report vs. Real Sensor Log',
        type: 'RECORD',
        content:
          'Public Report (02:13): "A cryo-jacket leak raised coolant temperature above 10 K, collapsing the magnetic field below 5 Tesla."\n\nReal Sensor Log (02:13 – 02:15):\n• Magnetic Containment Field: 14.20 T (Safe threshold: > 13.5 T)\n• Liquid Helium Coolant: 4.1 K (Safe threshold: < 4.5 K)\n• Corridor Bulkheads: Sealed at 02:14 via Manual Override\n• Comms Band-7 Noise Floor: +18 dB (Active jammer detected)',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which statement accurately matches the real sensor log and disproves the public crash report?',
      options: [
        { id: 'FIELD_STEADY', label: 'Magnetic field held at 14.20 T and coolant stayed at 4.1 K, well inside safe limits' },
        { id: 'DOOR_SEAL', label: 'Corridor bulkheads remained open until 02:15 with no override' },
        { id: 'DESK_B', label: 'Coolant temperature spiked to 14.20 K before stabilizing' },
        { id: 'NOISE', label: 'Comms Band-7 noise floor stayed at 0 dB with zero interference' },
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
    title: 'Temporal Event Filter Output (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'ECHO left a short Python script running on the Distorted Passage gate console. Read the code carefully and type the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace the Python loop and enter the exact printed integer.',
      initialCode: 'vals = [2, 5, 8, 11, 14]\ns = 0\nfor v in vals:\n    if v % 2 == 0:\n        s += v\nprint(s)',
      inputLabel: 'Printed Sum',
      placeholder: 'Enter integer sum',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python script and enter the printed sum.',
    },
    environmentEffect: 'EVENT_FILTER_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 24 },
  },
  {
    id: 'Q80',
    chapterNumber: 4,
    obstacleNumber: 16,
    obstacleTitle: 'Distorted Passage',
    orderIndex: 80,
    category: 'DETECTIVE',
    title: 'ECHO’s Hidden Protocol Signature',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'ECHO hid Protocol Fragment II inside a short packet on the giant blast door to the Central Chamber. Follow the rule below to get the 2-digit number and unlock Sector 05.',
    evidenceAssets: [
      {
        id: 'ev-q80-sig',
        title: 'ECHO Door Packet Stream',
        type: 'RECORD',
        content:
          'PKT-A · RING-04 · MASK=OFF · VAL=19\nPKT-B · RING-02 · MASK=ON  · VAL=21\nPKT-C · RING-04 · MASK=ON  · VAL=07\nPKT-D · RING-04 · MASK=ON  · VAL=06\nPKT-E · RING-01 · MASK=ON  · VAL=11\n\nRule: Sum the VAL numbers of ONLY the packets belonging to RING-04 that have MASK=ON.',
      },
    ],
    interactiveConfig: {
      mode: 'TEXT_INPUT',
      inputLabel: 'Protocol Fragment II (2-Digit Number)',
      placeholder: 'Enter 2-digit number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Decode the 2-digit Protocol Fragment II from ECHO’s door packet.',
    },
    environmentEffect: 'SECTOR_04_BLAST_DOOR_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 13 },
    evidenceReward: {
      itemKey: 'ev_protocol_clue_2',
      title: 'Project Zero Protocol Fragment II',
      category: 'PROTOCOL_CLUE',
      content: 'Decoded from ECHO’s Sector 04 Gate Signature — Section 2 Code: 13',
    },
  },
];
