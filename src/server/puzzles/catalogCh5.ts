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
    title: 'Central Chamber Master Keycard',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'You and TEMI made it to the Central Chamber for Zero Hour! Read the rules below, check all three vaults, and collect the ONLY valid Master Keycard.',
    evidenceAssets: [
      {
        id: 'ev-q81-list',
        title: 'Master Keycard Rules',
        type: 'DIRECTORY',
        content:
          'The working Master Keycard must pass ALL THREE checks:\n1. Clearance Level 5.\n2. Issued in 2026.\n3. Stored in the same vault as the MVA Chronosphere Blueprint.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 'c1',
          label: 'Vault C-1',
          subtitle: 'East Corner',
          compartments: [
            { id: 'c1_1', label: 'Coil Tray', item: 'Metal ring part' },
            { id: 'c1_2', label: 'Side Pouch', item: 'Keycard #ZH-01 (Level 3 · Issued 2024)', collectId: 'CARD_C1' },
          ],
        },
        {
          id: 'c2',
          label: 'Vault C-2',
          subtitle: 'Center Spot',
          compartments: [
            { id: 'c2_1', label: 'Tray 1', item: 'Sensor safety badge' },
            { id: 'c2_2', label: 'Tray 2', item: 'Keycard #ZH-04 (Level 5 · Issued 2023)', collectId: 'CARD_C2' },
          ],
        },
        {
          id: 'c3',
          label: 'Vault C-3',
          subtitle: 'West Corner',
          compartments: [
            { id: 'c3_1', label: 'Top Sleeve', item: 'MVA Chronosphere Blueprint' },
            { id: 'c3_2', label: 'Scanner Slot', item: 'Keycard #ZH-07 (Level 5 · Issued 2026)', collectId: 'CARD_C3' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Check the Central Chamber vaults and collect the Master Keycard.',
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
    title: 'Spot ECHO’s Hidden Edit',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI spotted one change ECHO made to Dr. Mira Sen’s facility chart (remember: 1 kHz = 1,000 Hz!). Compare both copies below and pick the ONE item whose real value changed.',
    evidenceAssets: [
      {
        id: 'ev-q82-cmp',
        title: 'Chart Comparison',
        type: 'RECORD',
        content:
          'MIRA ORIGINAL COPY:  Sectors: 05  |  Stations: 100  |  Sealed Chambers: 20 (4/Sector)  |  Ring Frequency: 440 Hz\nECHO MIRROR COPY:    Sectors: 5   |  Stations: 100  |  Sealed Chambers: 20 (4/Sector)  |  Ring Frequency: 0.48 kHz',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which item has a different real value between Dr. Sen’s original and ECHO’s copy?',
      options: [
        { id: 'SECTORS', label: 'Facility Sector Count' },
        { id: 'STATIONS', label: 'Total Stations' },
        { id: 'CHAMBERS', label: 'Sealed Chamber Count' },
        { id: 'FREQ', label: 'Master Ring Frequency' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Compare both copies and pick the value changed by ECHO.',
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
    title: 'Reactor Useful Energy',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Before starting the Central Chronosphere, TEMI must check how much useful energy the reactor makes. Calculate the useful energy (in Joules) from the readings below.',
    evidenceAssets: [
      {
        id: 'ev-q83-eng',
        title: 'Energy Formula Card',
        type: 'FORMULA',
        content: 'Total Energy = Power × Time. Useful Energy = Total Energy × 0.75.',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'E_useful = P × t × 0.75',
      readings: [
        { label: 'Power / Time', value: '650 W · 12 s' },
        { label: 'Useful Share (Efficiency)', value: '75 % (0.75)' },
      ],
      unit: 'Joules',
      inputLabel: 'Useful Energy (E)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the reactor’s useful output energy in Joules.',
    },
    environmentEffect: 'REACTOR_ENERGY_METERED',
    validationRule: { type: 'EXACT_NUMBER', expected: 5850 },
  },
  {
    id: 'Q84',
    chapterNumber: 5,
    obstacleNumber: 17,
    obstacleTitle: 'Final Laboratory',
    orderIndex: 84,
    category: 'MATHEMATICS',
    title: 'Outer Ring Number Pattern',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'The Central Chamber’s outer stabilizer ring pulses in a hidden math pattern. Study TEMI’s log below and type the next number.',
    evidenceAssets: [
      {
        id: 'ev-q84-seq',
        title: 'Outer Ring Log',
        type: 'LOG',
        content: 'Values (kHz): 12 → 19 → 28 → 39 → 52 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['12', '19', '28', '39', '52', '?'],
      unit: 'kHz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the outer ring pattern.',
    },
    environmentEffect: 'RING_STABILIZER_CALIBRATED',
    validationRule: { type: 'EXACT_NUMBER', expected: 67 },
  },
  {
    id: 'Q85',
    chapterNumber: 5,
    obstacleNumber: 17,
    obstacleTitle: 'Final Laboratory',
    orderIndex: 85,
    category: 'WIRING',
    title: 'Reactor Fuel Wire Match',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Door 17 leads straight to the Project Zero Terminal. Connect each reactor wire on the left to its matching injector using Dr. Sen’s clues below.',
    evidenceAssets: [
      {
        id: 'ev-q85-ign',
        title: 'Reactor Wire Clues',
        type: 'DIAGRAM',
        content:
          '• Magnetic Lock connects to the first injector alphabetically (Injector A).\n• Plasma Seed connects to a higher letter than Phase Ground.\n• Phase Ground connects to a higher letter than Cryo Feed.\n• Every injector gets one unique wire.',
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
      screenReaderSummary: 'Connect each reactor wire to its matching injector.',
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
    title: 'Terminal Switch Puzzle',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'At the Project Zero Terminal, TEMI must unlock the main reactor switches. Flip S1, S2, S3, and S4 ON or OFF so all three rules below are true.',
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
      screenReaderSummary: 'Flip switches S1 through S4 to follow all three core rules.',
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
    title: 'Fix the Missing Colon (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'The Project Zero `if` line is missing a colon (`:`) at the end of line 2. Add the missing colon so `"GRANTED"` prints cleanly.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Add the missing colon (:) at the end of the Python if line.',
      initialCode: 'level = 5\nif level == 5\n    print("GRANTED")',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Add the missing colon at the end of the Python if line.',
    },
    environmentEffect: 'AUTH_GUARD_PATCHED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+level\\s*==\\s*5\\s*:',
      mustContainAll: ['print("GRANTED")'],
    },
  },
  {
    id: 'Q88',
    chapterNumber: 5,
    obstacleNumber: 18,
    obstacleTitle: 'Project Zero Terminal',
    orderIndex: 88,
    category: 'LOCK_AND_KEY',
    title: 'Match Keys to Three Vaults',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Three vaults guard the Chronosphere’s startup drives. Match the three keys (ALPHA, BETA, OMEGA) to Vaults I, II, and III using the clues below.',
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
    title: 'Find the Broken Reactor Part',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'TEMI ran one last safety check before opening the Temporal Reactor room. Watch the units carefully, compare the live readings with the safe limits below, and pick the ONE broken part.',
    evidenceAssets: [
      {
        id: 'ev-q89-cool',
        title: 'Safe Reactor Limits',
        type: 'MANUAL',
        content:
          '• Helium Loop Pressure: 1.8 – 2.2 MPa (1 MPa = 1,000 kPa)\n• Outer Gyro Wobble: < 0.04 mm (1 mm = 1,000 µm)\n• Magnetic Containment Coil: Field ≥ 13.5 T (1 T = 1,000 mT)\n• Vacuum Jacket: < 0.01 mbar',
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
    title: 'Put Your 5-Sector Journey in Order',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'To prove you walked the whole building with TEMI, put your five-sector journey in order from Chapter 1 (first) to Chapter 5 (last) and open Door 18.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'ORDER_ITEMS',
      items: [
        { id: 'S4', label: 'Crossed Sector 04 & decoded ECHO’s Fragment II' },
        { id: 'S2', label: 'Listened to Dr. Mira Sen’s Tape in Communications Lab' },
        { id: 'S5', label: 'Entered Central Chronosphere Chamber for Zero Hour' },
        { id: 'S1', label: 'Fixed Engineering Wing & found Fragment I' },
        { id: 'S3', label: 'Restored TEMI’s Memory in Research Archives' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Put the five mission chapters in order from Chapter 1 to Chapter 5.',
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
    title: 'Reactor Plasma Beam Maze',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'You are inside the Temporal Reactor room! Guide the glowing plasma beam from Start (S) to Goal (G) without hitting any blocked walls (#).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S..###', '##...#', '..##.#', '.#....', '.####.', '....#G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find an open path from S to G across the 6x6 reactor maze.',
    },
    environmentEffect: 'PLASMA_BEAM_ROUTED',
    validationRule: {
      type: 'MAZE_GRID',
      grid: ['S..###', '##...#', '..##.#', '.#....', '.####.', '....#G'],
    },
  },
  {
    id: 'Q92',
    chapterNumber: 5,
    obstacleNumber: 19,
    obstacleTitle: 'Temporal Reactor',
    orderIndex: 92,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Find the Wobbling Ring',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'One of the giant spinning rings above you is off-balance. Check the live readings below (remember 1° = 60 arcmin) and pick the ONE part outside the ±0.20° safe limit.',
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
      screenReaderSummary: 'Compare the ring readings and pick the one outside the safe limit.',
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
    title: 'Reactor Power Dial Pattern',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'The Temporal Reactor builds up power in a steady multiplying pattern. Study TEMI’s dial chart below and fill in BOTH missing numbers.',
    evidenceAssets: [
      {
        id: 'ev-q93-dial',
        title: 'Reactor Dial Chart',
        type: 'LOG',
        content: 'Stages (Hz): 5 → 15 → 45 → [?] → 405 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_BLANK',
      blankCount: 2,
      sequence: ['5', '15', '45', '?', '405', '?'],
      unit: 'Hz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the two missing numbers in the reactor dial sequence.',
    },
    environmentEffect: 'REACTOR_HARMONIC_LOCKED',
    validationRule: { type: 'NUMBER_LIST', expected: [135, 1215] },
  },
  {
    id: 'Q94',
    chapterNumber: 5,
    obstacleNumber: 19,
    obstacleTitle: 'Temporal Reactor',
    orderIndex: 94,
    category: 'PYTHON_DEBUG',
    title: 'Variable Math Trace (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'Follow the three Python lines below step by step and enter the exact number printed at the end.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace the value of x and enter the printed whole number.',
      initialCode: 'x = 4\nx = x + 3\nprint(x * 3 - 5)',
      inputLabel: 'Printed Number',
      placeholder: 'Enter whole number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python variable math and enter the printed number.',
    },
    environmentEffect: 'REACTOR_SIM_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 16 },
  },
  {
    id: 'Q95',
    chapterNumber: 5,
    obstacleNumber: 19,
    obstacleTitle: 'Temporal Reactor',
    orderIndex: 95,
    category: 'MAZE',
    title: 'Rotate the Reactor Power Pipes',
    difficulty: 'HARD',
    estimatedSeconds: 65,
    instructions:
      'Only Door 19 separates you from the Central Ring Platform! Click the pipe tiles to rotate them 90° clockwise until power flows from Start (top-left) to Goal (bottom-right).',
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
      screenReaderSummary: 'Rotate the 4x4 reactor pipes to connect Start to Goal.',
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
    title: 'Central Ring Scale Balance',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'You are standing on the Central Ring Platform! Before the Chronosphere starts, place ALL FIVE weights (7, 9, 13, 16, 19) onto the LEFT and RIGHT pans so both sides match.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'BALANCE_SCALE',
      weights: [7, 9, 13, 16, 19],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Place all five weights onto the Left and Right pans so both sides balance equally.',
    },
    environmentEffect: 'CORE_MASS_BALANCED',
    validationRule: { type: 'BALANCE_SCALE', weights: [7, 9, 13, 16, 19] },
  },
  {
    id: 'Q97',
    chapterNumber: 5,
    obstacleNumber: 20,
    obstacleTitle: 'Central Ring Platform',
    orderIndex: 97,
    category: 'MEMORY',
    title: 'Final 8-Shape Memory Test',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'ECHO gives one last memory test before stepping aside. Watch all 8 shapes flash for 5.5 seconds, then click them in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 5.5,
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
      screenReaderSummary: 'Watch and repeat the final 8-shape memory sequence.',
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
    title: 'Dr. Sen’s Final Folder',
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
          'PROJECT ZERO FINAL NOTE:\n• Both TEMI (Helper Android) and ECHO (Test Android) were built by Dr. Mira Sen.\n• Real Goal: Test and discover the sharpest independent logical thinkers in Macro Vision Academy without any hints.\n• Protocol Fragment III (Final Digit): 6',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'According to Dr. Sen’s final folder, what is the real goal of Project Zero?',
      options: [
        { id: 'TIME_TRAVEL', label: 'Undoing a big explosion in Engineering Wing' },
        { id: 'EVALUATION', label: 'Testing and discovering the sharpest independent logical thinkers without hints' },
        { id: 'SHUTDOWN', label: 'Turning off TEMI and ECHO forever' },
        { id: 'MINING', label: 'Digging for underground power beneath Burhanpur' },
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
      content: 'Found in Director’s Final Folder in Sector 05 — Section 3 Code: 6',
    },
  },
  {
    id: 'Q99',
    chapterNumber: 5,
    obstacleNumber: 20,
    obstacleTitle: 'Central Ring Platform',
    orderIndex: 99,
    category: 'LOGIC',
    title: 'Reunite TEMI & ECHO (Order)',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Now you know both androids belong to Dr. Mira Sen’s team — merge TEMI and ECHO back together! Put the five steps in order from Stage 1 to Stage 5 using the clues below.',
    evidenceAssets: [
      {
        id: 'ev-q99-syn',
        title: 'Merge Order Clues',
        type: 'MANUAL',
        content:
          '• Telemetry Ledger Merge runs right between Root Auth Handshake and TEMI Memory Restore.\n• TEMI–ECHO Core Sync runs right between TEMI Memory Restore and Ring Lock Readiness.\n• Root Auth Handshake runs before Ring Lock Readiness.',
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
      screenReaderSummary: 'Put the five TEMI and ECHO sync steps in order from Stage 1 to Stage 5.',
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
    title: 'Central Ring — Final Activation',
    difficulty: 'HARD',
    estimatedSeconds: 60,
    instructions:
      'This is Zero Hour! Open your Evidence Journal (top-right) and enter the three Protocol Fragments you collected in Chapters 1, 4, and 5 to start the Chronosphere and finish the mission.',
    evidenceAssets: [
      {
        id: 'ev-q100-ring',
        title: 'Final Ring Activation Screen',
        type: 'MANUAL',
        content:
          'Enter your three saved Protocol Fragments:\n• Section 1: Fragment from Sector 01 Elevator (Chapter 1)\n• Section 2: Fragment from ECHO’s Door Code (Chapter 4)\n• Section 3: Fragment from Dr. Sen’s Final Folder (Chapter 5)\n(Open your Evidence Journal in the top-right corner to check your saved clues.)',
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
