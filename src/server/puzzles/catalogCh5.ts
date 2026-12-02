import { PYTHON_SYNTAX_REFERENCE, type ServerChallengeDef } from './catalogShared.ts';

export const CHAPTER_5_CHALLENGES: ServerChallengeDef[] = [
  // OBSTACLE 17 — FINAL LABORATORY (Q81–Q85)
  {
    id: 'Q81',
    chapterNumber: 5,
    obstacleNumber: 17,
    obstacleTitle: 'Final Laboratory',
    orderIndex: 81,
    category: 'HIDDEN_OBJECT',
    title: 'Central Containment Vault Inspection',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'You and TEMI made it to the Central Chamber for Zero Hour! Read the keycard validation policy below, inspect all three vaults, and collect the ONLY valid Zero-Hour Master Keycard.',
    evidenceAssets: [
      {
        id: 'ev-q81-list',
        title: 'Zero-Hour Master Keycard Policy',
        type: 'DIRECTORY',
        content:
          'The active Zero-Hour Master Keycard must satisfy ALL THREE checks:\n1. Clearance Level 5.\n2. Issued in 2026.\n3. Stored in the same vault as the MVA Chronosphere Blueprint.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 'c1',
          label: 'Vault C-1',
          subtitle: 'Bay East',
          compartments: [
            { id: 'c1_1', label: 'Coil Bay', item: 'Niobium-titanium ring segment' },
            { id: 'c1_2', label: 'Side Pouch', item: 'Keycard #ZH-01 (Level 3 · Issued 2024)', collectId: 'CARD_C1' },
          ],
        },
        {
          id: 'c2',
          label: 'Vault C-2',
          subtitle: 'Bay Center',
          compartments: [
            { id: 'c2_1', label: 'Tray 1', item: 'Zero-drift dosimeter badge' },
            { id: 'c2_2', label: 'Tray 2', item: 'Keycard #ZH-04 (Level 5 · Issued 2023)', collectId: 'CARD_C2' },
          ],
        },
        {
          id: 'c3',
          label: 'Vault C-3',
          subtitle: 'Bay West',
          compartments: [
            { id: 'c3_1', label: 'Top Sleeve', item: 'MVA Chronosphere Blueprint' },
            { id: 'c3_2', label: 'Biometric Cradle', item: 'Keycard #ZH-07 (Level 5 · Issued 2026)', collectId: 'CARD_C3' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Inspect the Central Chamber vaults and collect the Zero-Hour Master Keycard.',
    },
    environmentEffect: 'ZERO_HOUR_KEYCARD_COLLECTED',
    validationRule: { type: 'EXACT_STRING', expected: 'CARD_C3' },
  },
  {
    id: 'Q82',
    chapterNumber: 5,
    obstacleNumber: 17,
    obstacleTitle: 'Final Laboratory',
    orderIndex: 82,
    category: 'DETECTIVE',
    title: 'Research Log Comparator',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI spotted a small edit ECHO made to Dr. Mira Sen’s Project Zero charter. Compare both copies below and pick the ONE number that ECHO changed.',
    evidenceAssets: [
      {
        id: 'ev-q82-cmp',
        title: 'Charter Comparison',
        type: 'RECORD',
        content:
          'MIRA ORIGINAL COPY:  Sectors: 05  |  Stations: 100  |  Phase Two Qualifiers: 20 (10/Batch)  |  Ring Frequency: 440 Hz\nECHO MIRROR COPY:    Sectors: 5   |  Stations: 100  |  Phase Two Qualifiers: 20 (10/Batch)  |  Ring Frequency: 0.48 kHz',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which parameter has a different real value between Dr. Sen’s original and ECHO’s copy?',
      options: [
        { id: 'SECTORS', label: 'Facility Sector Count' },
        { id: 'STATIONS', label: 'Total Diagnostic Stations' },
        { id: 'QUALIFIERS', label: 'Phase Two Qualifier Count' },
        { id: 'FREQ', label: 'Master Ring Frequency' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Compare both charters and pick the parameter altered by ECHO.',
    },
    environmentEffect: 'CHARTER_DIFF_VERIFIED',
    validationRule: { type: 'EXACT_STRING', expected: 'FREQ' },
  },
  {
    id: 'Q83',
    chapterNumber: 5,
    obstacleNumber: 17,
    obstacleTitle: 'Final Laboratory',
    orderIndex: 83,
    category: 'PHYSICS',
    title: 'Reactor Useful Energy Output',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Before starting the Central Chronosphere, TEMI must check how much useful energy the reactor produces. Calculate the useful energy (in Joules) from the readings below.',
    evidenceAssets: [
      {
        id: 'ev-q83-eng',
        title: 'Energy Formula Card',
        type: 'FORMULA',
        content: 'Total Energy = Power × Time. Useful Energy = Total Energy × 0.80.',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'E_useful = P × t × 0.80',
      readings: [
        { label: 'Input Power / Time', value: '450 W · 12 s' },
        { label: 'Conversion Efficiency', value: '80 % (0.80)' },
      ],
      unit: 'Joules',
      inputLabel: 'Useful Output Energy (E)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the reactor’s useful output energy in Joules.',
    },
    environmentEffect: 'REACTOR_ENERGY_METERED',
    validationRule: { type: 'EXACT_NUMBER', expected: 4320 },
  },
  {
    id: 'Q84',
    chapterNumber: 5,
    obstacleNumber: 17,
    obstacleTitle: 'Final Laboratory',
    orderIndex: 84,
    category: 'MATHEMATICS',
    title: 'Containment Ring Harmonic Series',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'The Central Chamber’s outer stabilizer ring pulses in a hidden mathematical pattern. Study TEMI’s log below and enter the next number.',
    evidenceAssets: [
      {
        id: 'ev-q84-seq',
        title: 'Stabilizer Harmonic Register',
        type: 'LOG',
        content: 'Values (kHz): 5 → 10 → 17 → 26 → 37 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['5', '10', '17', '26', '37', '?'],
      unit: 'kHz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the stabilizer ring pattern.',
    },
    environmentEffect: 'RING_STABILIZER_CALIBRATED',
    validationRule: { type: 'EXACT_NUMBER', expected: 50 },
  },
  {
    id: 'Q85',
    chapterNumber: 5,
    obstacleNumber: 17,
    obstacleTitle: 'Final Laboratory',
    orderIndex: 85,
    category: 'WIRING',
    title: 'Reactor Ignition Bus Matrix',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Door 17 leads straight to the Project Zero Terminal. Connect each of the four reactor wires on the left to its matching injector using Dr. Sen’s diagram below.',
    evidenceAssets: [
      {
        id: 'ev-q85-ign',
        title: 'Superconductor Ignition Rules',
        type: 'DIAGRAM',
        content:
          '• Magnetic Lock connects to the first injector alphabetically (Injector A).\n• Plasma Seed connects to a higher letter than Phase Ground.\n• Phase Ground connects to a higher letter than Cryo Feed.\n• Every injector receives one unique feed wire.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'CRYO', label: 'Cryo Feed' },
        { id: 'PLASMA', label: 'Plasma Seed' },
        { id: 'MAG', label: 'Magnetic Lock' },
        { id: 'GND', label: 'Phase Ground' },
      ],
      targets: [
        { id: 'INJ_A', label: 'Injector A' },
        { id: 'INJ_B', label: 'Injector B' },
        { id: 'INJ_C', label: 'Injector C' },
        { id: 'INJ_D', label: 'Injector D' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Connect each reactor feed wire to its matching injector.',
    },
    environmentEffect: 'BULKHEAD_17_OPENED',
    validationRule: { type: 'MAP_EXACT', expected: { CRYO: 'INJ_B', PLASMA: 'INJ_D', MAG: 'INJ_A', GND: 'INJ_C' } },
  },

  // OBSTACLE 18 — PROJECT ZERO TERMINAL (Q86–Q90)
  {
    id: 'Q86',
    chapterNumber: 5,
    obstacleNumber: 18,
    obstacleTitle: 'Project Zero Terminal',
    orderIndex: 86,
    category: 'LOGIC',
    title: 'Reactor Permission Logic Matrix',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'At the Project Zero Terminal, TEMI must unlock the main reactor permissions. Set switches S1, S2, S3, and S4 ON or OFF so all three core rules below are true.',
    evidenceAssets: [
      {
        id: 'ev-q86-gov',
        title: 'Core Switch Rules',
        type: 'MANUAL',
        content:
          '1. Exactly THREE switches must be ON.\n2. Switch S1 and Switch S2 cannot BOTH be ON.\n3. If Switch S2 is ON, then Switch S3 must be OFF.',
      },
    ],
    interactiveConfig: {
      mode: 'TOGGLE_SWITCHES',
      ruleDescription: 'Set S1, S2, S3, and S4 so all three rules above are followed.',
      switches: [
        { id: 'S1', label: 'Core S1' },
        { id: 'S2', label: 'Core S2' },
        { id: 'S3', label: 'Core S3' },
        { id: 'S4', label: 'Core S4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Toggle switches S1 through S4 to satisfy all three core rules.',
    },
    environmentEffect: 'ZERO_PERMISSIONS_UNLOCKED',
    validationRule: {
      type: 'ANY_OF_MAPS',
      expectedList: [{ S1: true, S2: false, S3: true, S4: true }],
    },
  },
  {
    id: 'Q87',
    chapterNumber: 5,
    obstacleNumber: 18,
    obstacleTitle: 'Project Zero Terminal',
    orderIndex: 87,
    category: 'PYTHON_DEBUG',
    title: 'Project Zero Auth Guard Patch (Python)',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'ECHO weakened the Project Zero security script so it lets unverified users in and blocks Level 5 operators. Fix the `if` line so access is granted ONLY when clearance is at least 5 AND verified is True.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Fix the Python `if` line so clearance of 5 or higher AND verified are both required.',
      initialCode: 'def authorize_zero(clearance, verified):\n    if clearance > 5 or verified:\n        return "GRANTED"\n    return "DENIED"',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the comparison and boolean operator in authorize_zero.',
    },
    environmentEffect: 'AUTH_GUARD_PATCHED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+clearance\\s*>=\\s*5\\s+and\\s+verified\\s*:',
      forbiddenSubstrings: ['clearance > 5', 'or verified'],
      mustContainAll: ['def authorize_zero(clearance, verified):', 'return "GRANTED"'],
    },
  },
  {
    id: 'Q88',
    chapterNumber: 5,
    obstacleNumber: 18,
    obstacleTitle: 'Project Zero Terminal',
    orderIndex: 88,
    category: 'LOCK_AND_KEY',
    title: 'Triple Archive Chamber Lock',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Three core vaults protect the Chronosphere’s startup drives. Match the three Master Keys (ALPHA, BETA, OMEGA) to Vaults I, II, and III using the clues below.',
    evidenceAssets: [
      {
        id: 'ev-q88-keys',
        title: 'Vault Key Clues',
        type: 'RECORD',
        content:
          '• Neither Vault II nor Vault III uses OMEGA.\n• Neither Vault I nor Vault II uses ALPHA.\n• Each vault uses a different key.',
      },
    ],
    interactiveConfig: {
      mode: 'KEY_ASSIGNMENT',
      keys: ['ALPHA', 'BETA', 'OMEGA'],
      chambers: [
        { id: 'V1', label: 'Vault I' },
        { id: 'V2', label: 'Vault II' },
        { id: 'V3', label: 'Vault III' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Match ALPHA, BETA, and OMEGA keys to Vaults I, II, and III.',
    },
    environmentEffect: 'TRIPLE_VAULT_OPENED',
    validationRule: { type: 'MAP_EXACT', expected: { V1: 'OMEGA', V2: 'BETA', V3: 'ALPHA' } },
  },
  {
    id: 'Q89',
    chapterNumber: 5,
    obstacleNumber: 18,
    obstacleTitle: 'Project Zero Terminal',
    orderIndex: 89,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Reactor Coolant Loop Telemetry',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'TEMI ran one last safety check before opening the Temporal Reactor room. Compare the live readings with the safe limits below and pick the ONE broken part.',
    evidenceAssets: [
      {
        id: 'ev-q89-cool',
        title: 'Reactor Safe Envelope',
        type: 'MANUAL',
        content:
          '• Helium Loop Pressure: 1.8 – 2.2 MPa\n• Outer Gyro Bearing: < 0.04 mm wobble\n• Magnetic Containment Coil: Field ≥ 13.5 T\n• Vacuum Jacket: < 0.01 mbar',
      },
    ],
    interactiveConfig: {
      telemetry: [
        { label: 'Helium Loop Pressure', value: '2,020 kPa' },
        { label: 'Outer Gyro Bearing Wobble', value: '35 µm' },
        { label: 'Magnetic Containment Coil', value: '12,800 mT' },
        { label: 'Vacuum Jacket Pressure', value: '0.009 mbar' },
      ],
      modules: [
        { id: 'HELIUM', label: 'Helium Loop Pump' },
        { id: 'GYRO', label: 'Outer Gyro Bearing' },
        { id: 'MAG_COIL', label: 'Magnetic Containment Coil' },
        { id: 'VAC_JACKET', label: 'Vacuum Jacket Seal' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Compare the reactor readings against safe limits and select the broken part.',
    },
    environmentEffect: 'MAG_COIL_STABILIZED',
    validationRule: { type: 'EXACT_STRING', expected: 'MAG_COIL' },
  },
  {
    id: 'Q90',
    chapterNumber: 5,
    obstacleNumber: 18,
    obstacleTitle: 'Project Zero Terminal',
    orderIndex: 90,
    category: 'DETECTIVE',
    title: 'Project Zero Master Timeline',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'To prove you walked the entire facility with TEMI, put your five-sector mission in order from Chapter 1 (first) to Chapter 5 (last) and unlock Door 18.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'ORDER_ITEMS',
      items: [
        { id: 'S4', label: 'Crossed Temporal Sector & decoded ECHO’s Fragment II' },
        { id: 'S2', label: 'Decoded Dr. Mira Sen’s Vault Tape in Communications Lab' },
        { id: 'S5', label: 'Entered Central Chronosphere Chamber for Zero Hour' },
        { id: 'S1', label: 'Restored Engineering Wing & recovered Fragment I' },
        { id: 'S3', label: 'Restored TEMI’s Memory Core in Research Archives' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Arrange the five mission sectors in order from Chapter 1 to Chapter 5.',
    },
    environmentEffect: 'BULKHEAD_18_OPENED',
    validationRule: { type: 'ORDERED_LIST', expected: ['S1', 'S2', 'S3', 'S4', 'S5'] },
  },

  // OBSTACLE 19 — TEMPORAL REACTOR (Q91–Q95)
  {
    id: 'Q91',
    chapterNumber: 5,
    obstacleNumber: 19,
    obstacleTitle: 'Temporal Reactor',
    orderIndex: 91,
    category: 'MAZE',
    title: 'Reactor Plasma Routing Maze',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'You are inside the Temporal Reactor room! Guide the glowing plasma beam from Start (S) to Goal (G) without hitting any blocked tiles (#).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S..##', '##..#', '..#..', '.##.#', '....G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Plot an open path from S to G across the 5x5 reactor grid.',
    },
    environmentEffect: 'PLASMA_BEAM_ROUTED',
    validationRule: {
      type: 'MAZE_GRID',
      grid: ['S..##', '##..#', '..#..', '.##.#', '....G'],
    },
  },
  {
    id: 'Q92',
    chapterNumber: 5,
    obstacleNumber: 19,
    obstacleTitle: 'Temporal Reactor',
    orderIndex: 92,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Central Ring Display Telemetry',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'One of the giant spinning rings above you is wobbling out of alignment. Check the live readings below and select the ONE part outside the ±0.20° safe limit.',
    evidenceAssets: [
      {
        id: 'ev-q92-gyro',
        title: 'Safe Ring Limit',
        type: 'MANUAL',
        content:
          'Every ring (Inner, Middle, Outer) and the Clock must stay within ±0.20° error (1° = 60 arcmin).',
      },
    ],
    interactiveConfig: {
      telemetry: [
        { label: 'Inner Ring Phase Error', value: '+0.18°' },
        { label: 'Middle Ring Phase Error', value: '-9 arcmin' },
        { label: 'Outer Ring Phase Error', value: '+15 arcmin' },
        { label: 'Master Clock Oscillator', value: '-0.19°' },
      ],
      modules: [
        { id: 'INNER', label: 'Inner Gyroscopic Ring' },
        { id: 'MIDDLE', label: 'Middle Gyroscopic Ring' },
        { id: 'OUTER', label: 'Outer Gyroscopic Ring' },
        { id: 'CLOCK', label: 'Master Clock Oscillator' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Compare the gyroscopic readings and select the out-of-range ring.',
    },
    environmentEffect: 'OUTER_RING_ALIGNED',
    validationRule: { type: 'EXACT_STRING', expected: 'OUTER' },
  },
  {
    id: 'Q93',
    chapterNumber: 5,
    obstacleNumber: 19,
    obstacleTitle: 'Temporal Reactor',
    orderIndex: 93,
    category: 'MATHEMATICS',
    title: 'Harmonic Reactor Ratio Dial',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'The Temporal Reactor builds up power in a steady number pattern. Study TEMI’s dial chart below and fill in BOTH missing numbers.',
    evidenceAssets: [
      {
        id: 'ev-q93-dial',
        title: 'Reactor Harmonic Multipliers',
        type: 'LOG',
        content: 'Stages (Hz): 4 → 12 → 36 → [?] → 324 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_BLANK',
      blankCount: 2,
      sequence: ['4', '12', '36', '?', '324', '?'],
      unit: 'Hz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the two missing numbers in the reactor dial sequence.',
    },
    environmentEffect: 'REACTOR_HARMONIC_LOCKED',
    validationRule: { type: 'NUMBER_LIST', expected: [108, 972] },
  },
  {
    id: 'Q94',
    chapterNumber: 5,
    obstacleNumber: 19,
    obstacleTitle: 'Temporal Reactor',
    orderIndex: 94,
    category: 'PYTHON_DEBUG',
    title: 'Resonance Factorial Simulator (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI found this Python check inside the Temporal Reactor’s startup console. Read the code carefully and type the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace the Python loop and enter the exact printed integer.',
      initialCode: 'x = 1\nfor i in range(1, 5):\n    x = x * i\nprint(x + 6)',
      inputLabel: 'Printed Integer',
      placeholder: 'Enter integer output',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python multiplication loop and enter the printed integer.',
    },
    environmentEffect: 'REACTOR_SIM_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 30 },
  },
  {
    id: 'Q95',
    chapterNumber: 5,
    obstacleNumber: 19,
    obstacleTitle: 'Temporal Reactor',
    orderIndex: 95,
    category: 'MAZE',
    title: 'Central Ring Energy Conduit',
    difficulty: 'HARD',
    estimatedSeconds: 65,
    instructions:
      'Only Door 19 separates you from the Central Ring Platform! Click the pipe tiles to rotate them 90° clockwise until reactor energy flows from Start (top-left) to Goal (bottom-right).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'ROTATING_PIPES',
      rows: 4,
      cols: 4,
      start: [0, 0],
      goal: [3, 3],
      baseTiles: [
        ['START', 'BLOCK', 'BLOCK', 'BLOCK'],
        ['STRAIGHT', 'CORNER', 'STRAIGHT', 'CORNER'],
        ['CORNER', 'CORNER', 'BLOCK', 'STRAIGHT'],
        ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
      ],
      initialRotations: [
        [0, 0, 0, 0],
        [1, 3, 0, 0],
        [2, 1, 0, 1],
        [0, 0, 0, 0],
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Rotate the 4x4 reactor conduit pipes to connect Start to Goal.',
    },
    environmentEffect: 'BULKHEAD_19_OPENED',
    validationRule: {
      type: 'ROTATING_PIPE_GRID',
      rows: 4,
      cols: 4,
      start: [0, 0],
      goal: [3, 3],
      baseTiles: [
        ['START', 'BLOCK', 'BLOCK', 'BLOCK'],
        ['STRAIGHT', 'CORNER', 'STRAIGHT', 'CORNER'],
        ['CORNER', 'CORNER', 'BLOCK', 'STRAIGHT'],
        ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
      ],
    },
  },

  // OBSTACLE 20 — CENTRAL RING PLATFORM (Q96–Q100)
  {
    id: 'Q96',
    chapterNumber: 5,
    obstacleNumber: 20,
    obstacleTitle: 'Central Ring Platform',
    orderIndex: 96,
    category: 'LOGIC',
    title: 'Temporal Core Mass Calibration',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'You are standing on the Central Ring Platform! Before the Chronosphere spins up, place ALL FIVE weights (6, 8, 10, 12, 16) onto the LEFT and RIGHT pans so both sides match.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'BALANCE_SCALE',
      weights: [6, 8, 10, 12, 16],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Place all five weights onto the Left and Right pans so both sides balance equally.',
    },
    environmentEffect: 'CORE_MASS_BALANCED',
    validationRule: { type: 'BALANCE_SCALE', weights: [6, 8, 10, 12, 16] },
  },
  {
    id: 'Q97',
    chapterNumber: 5,
    obstacleNumber: 20,
    obstacleTitle: 'Central Ring Platform',
    orderIndex: 97,
    category: 'MEMORY',
    title: 'Zero Hour Master Glyph Core',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'ECHO launches one final memory test before stepping aside. Watch the 8-symbol pattern for 6 seconds, then click all 8 symbols in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 6,
      sequenceLength: 8,
      previewSequence: ['CIRCLE', 'STAR', 'TRIANGLE', 'SQUARE', 'STAR', 'CIRCLE', 'SQUARE', 'TRIANGLE'],
      palette: [
        { id: 'CIRCLE', label: 'Circle' },
        { id: 'STAR', label: 'Star' },
        { id: 'SQUARE', label: 'Square' },
        { id: 'TRIANGLE', label: 'Triangle' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the final 8-symbol Zero Hour glyph sequence.',
    },
    environmentEffect: 'ZERO_HOUR_GLYPH_ACCEPTED',
    validationRule: {
      type: 'ORDERED_LIST',
      expected: ['CIRCLE', 'STAR', 'TRIANGLE', 'SQUARE', 'STAR', 'CIRCLE', 'SQUARE', 'TRIANGLE'],
    },
  },
  {
    id: 'Q98',
    chapterNumber: 5,
    obstacleNumber: 20,
    obstacleTitle: 'Central Ring Platform',
    orderIndex: 98,
    category: 'DETECTIVE',
    title: 'Project Zero Sealed Director’s Dossier',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Dr. Mira Sen left her final folder right beside the Central Ring. Read it to learn the real truth behind Project Zero and collect Protocol Fragment III.',
    evidenceAssets: [
      {
        id: 'ev-q98-dossier',
        title: 'Director’s Final Folder — MVA Chronosphere',
        type: 'RECORD',
        content:
          'PROJECT ZERO FINAL NOTE:\n• Both TEMI (Helper Android) and ECHO (Test Android) were built by Dr. Mira Sen.\n• Real Goal: Find the top 20 sharpest logical thinkers (10 from each batch) in Macro Vision Academy without any hints.\n• Protocol Fragment III (Final Digit): 6',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'According to Dr. Sen’s final folder, what is the real goal of Project Zero?',
      options: [
        { id: 'TIME_TRAVEL', label: 'Reversing a catastrophic explosion in Engineering Wing' },
        { id: 'EVALUATION', label: 'Testing and selecting the top 20 sharpest logical operators (10 per batch) for Phase Two' },
        { id: 'SHUTDOWN', label: 'Permanently decommissioning TEMI and ECHO' },
        { id: 'MINING', label: 'Extracting geothermal power beneath Burhanpur' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Read the final folder and select the true goal of Project Zero.',
    },
    environmentEffect: 'FINAL_DOSSIER_UNSEALED',
    validationRule: { type: 'EXACT_STRING', expected: 'EVALUATION' },
    evidenceReward: {
      itemKey: 'ev_protocol_clue_3',
      title: 'Project Zero Protocol Fragment III',
      category: 'PROTOCOL_CLUE',
      content: 'Recovered from Director’s Final Dossier in Sector 05 — Section 3 Code: 6',
    },
  },
  {
    id: 'Q99',
    chapterNumber: 5,
    obstacleNumber: 20,
    obstacleTitle: 'Central Ring Platform',
    orderIndex: 99,
    category: 'LOGIC',
    title: 'TEMI & ECHO Memory Synthesis',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Now that you know both androids belong to Dr. Mira Sen’s team, merge TEMI and ECHO back together! Put the five sync steps in order from Stage 1 to Stage 5 using the rules below.',
    evidenceAssets: [
      {
        id: 'ev-q99-syn',
        title: 'Merge Order Rules',
        type: 'MANUAL',
        content:
          '• Telemetry Ledger Merge runs immediately between Root Auth Handshake and TEMI Memory Restore.\n• TEMI–ECHO Core Sync runs immediately between TEMI Memory Restore and Ring Lock Readiness.\n• Root Auth Handshake runs before Ring Lock Readiness.',
      },
    ],
    interactiveConfig: {
      mode: 'SEQUENCE_ORDER',
      slotLabels: ['Stage 1', 'Stage 2', 'Stage 3', 'Stage 4', 'Stage 5'],
      items: [
        { id: 'LOCK', label: 'Ring Lock Readiness' },
        { id: 'SYNC', label: 'TEMI–ECHO Core Sync' },
        { id: 'MERGE', label: 'Telemetry Ledger Merge' },
        { id: 'RESTORE', label: 'TEMI Memory Restore' },
        { id: 'HANDSHAKE', label: 'Root Auth Handshake' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Arrange the five TEMI and ECHO sync steps from Stage 1 to Stage 5.',
    },
    environmentEffect: 'ANDROID_CORES_SYNTHESIZED',
    validationRule: { type: 'ORDERED_LIST', expected: ['HANDSHAKE', 'MERGE', 'RESTORE', 'SYNC', 'LOCK'] },
  },
  {
    id: 'Q100',
    chapterNumber: 5,
    obstacleNumber: 20,
    obstacleTitle: 'Central Ring Platform',
    orderIndex: 100,
    category: 'LOCK_AND_KEY',
    title: 'Central Temporal Ring — Final Protocol',
    difficulty: 'HARD',
    estimatedSeconds: 60,
    instructions:
      'This is Zero Hour! Open your Evidence Journal (top-right) and enter the three Protocol Fragments you collected in Chapters 1, 4, and 5 to activate the Chronosphere and finish the mission.',
    evidenceAssets: [
      {
        id: 'ev-q100-ring',
        title: 'Final Ring Ignition Console',
        type: 'MANUAL',
        content:
          'Enter your three collected Protocol Fragments:\n• Section 1: Fragment from Sector 01 Elevator (Chapter 1)\n• Section 2: Fragment from ECHO’s Door Code (Chapter 4)\n• Section 3: Fragment from Dr. Sen’s Final Folder (Chapter 5)\n(Open your Evidence Journal at the top-right to check your saved clues.)',
      },
    ],
    interactiveConfig: {
      mode: 'FINAL_PROTOCOL_RING',
      sections: [
        { id: 'section1', label: 'SECTION 01 · ENGINEERING', description: 'Single-digit Protocol Fragment I (Chapter 1)' },
        { id: 'section2', label: 'SECTION 02 · TEMPORAL', description: 'Two-digit Protocol Fragment II (Chapter 4)' },
        { id: 'section3', label: 'SECTION 03 · ZERO HOUR', description: 'Single-digit Protocol Fragment III (Chapter 5)' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Enter the three Protocol Fragments collected across Chapters 1, 4, and 5.',
    },
    environmentEffect: 'CHRONOSPHERE_ACTIVATED',
    validationRule: {
      type: 'FINAL_PROTOCOL_3_PART',
      part1: '2',
      part2: '13',
      part3: '6',
      combined: '2136',
    },
  },
];
