/**
 * SERVER-ONLY MOCK EDITION ROUND 2 — 20-CHALLENGE CATALOG (M01–M20)
 * 100% isolated from the official 100-question competition catalog — zero real spoilers!
 * Covers all 12 interactive puzzle engines + the 3-part Final Protocol Ring across 4 training chambers.
 */

import crypto from 'crypto';
import { PYTHON_SYNTAX_REFERENCE, type ServerChallengeDef } from './catalogShared.ts';

export const MOCK_SERVER_CHALLENGES: readonly ServerChallengeDef[] = [
  // ============================================================================
  // CHAMBER 01 — ORIENTATION BAY (Obstacle 1: M01–M05)
  // ============================================================================
  {
    id: 'M01',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Chamber 01 · Orientation Bay',
    orderIndex: 1,
    category: 'HIDDEN_OBJECT',
    title: 'Round 2 Keyfob Audit',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'Welcome to Mock Round 2! Inspect all four practice lockers below and collect the ONLY valid operator keyfob that satisfies all four security rules.',
    evidenceAssets: [
      {
        id: 'ev-m01-rules',
        title: 'Round 2 Keyfob Rules',
        type: 'DIRECTORY',
        content:
          'A valid Round 2 keyfob satisfies ALL FOUR conditions:\n1. Its badge number is a multiple of 3 (divisible by 3).\n2. Its clearance timestamp is BEFORE 14:30.\n3. Its upper drawer holds a titanium stylus.\n4. Its tag color is AMBER.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 'locker_1',
          label: 'Locker 01',
          subtitle: 'North Bay',
          compartments: [
            { id: 'l1_top', label: 'Upper Drawer', item: 'Titanium stylus' },
            { id: 'l1_bin', label: 'Key Tray', item: 'Keyfob #R-27 · AMBER (Cleared 14:45)', collectId: 'MOCK_R2_FOB_1' },
          ],
        },
        {
          id: 'locker_2',
          label: 'Locker 02',
          subtitle: 'East Bay',
          compartments: [
            { id: 'l2_top', label: 'Upper Drawer', item: 'Brass stylus' },
            { id: 'l2_bin', label: 'Key Tray', item: 'Keyfob #R-36 · AMBER (Cleared 14:10)', collectId: 'MOCK_R2_FOB_2' },
          ],
        },
        {
          id: 'locker_3',
          label: 'Locker 03',
          subtitle: 'South Bay',
          compartments: [
            { id: 'l3_top', label: 'Upper Drawer', item: 'Titanium stylus' },
            { id: 'l3_bin', label: 'Key Tray', item: 'Keyfob #R-32 · AMBER (Cleared 14:15)', collectId: 'MOCK_R2_FOB_3' },
          ],
        },
        {
          id: 'locker_4',
          label: 'Locker 04',
          subtitle: 'West Bay',
          compartments: [
            { id: 'l4_top', label: 'Upper Drawer', item: 'Titanium stylus' },
            { id: 'l4_bin', label: 'Key Tray', item: 'Keyfob #R-39 · AMBER (Cleared 14:20)', collectId: 'MOCK_R2_FOB_4' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Inspect Lockers 01 through 04 and collect the keyfob matching all four rules.',
    },
    environmentEffect: 'MOCK_PASSCARD_COLLECTED',
    validationRule: { type: 'EXACT_STRING', expected: 'MOCK_R2_FOB_4' },
  },
  {
    id: 'M02',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Chamber 01 · Orientation Bay',
    orderIndex: 2,
    category: 'LOCK_AND_KEY',
    title: 'Geometric Receptor Alignment',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'Calibrate the bulkhead lock receptor by inserting the ONLY geometric token that satisfies every specification below.',
    evidenceAssets: [
      {
        id: 'ev-m02-rules',
        title: 'Receptor Calibration Specs',
        type: 'MANUAL',
        content:
          '• Rule 1: The token must be a regular polygon with an EVEN number of straight sides.\n• Rule 2: All interior angles are equal right angles summing to 360°.\n• Rule 3: Curved rings and star-pointed emblems are rejected.',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_TOKEN',
      prompt: 'Select & Insert Receptor Alignment Token',
      tokens: [
        { id: 'CIRCLE', label: 'Orbital Ring', shape: 'circle' },
        { id: 'TRIANGLE', label: 'Tri-Apex Seal', shape: 'triangle' },
        { id: 'SQUARE', label: 'Quad Core Seal', shape: 'square' },
        { id: 'STAR', label: 'Nova Star', shape: 'star' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Select the square token matching the geometric rules.',
    },
    environmentEffect: 'MOCK_SEAL_CALIBRATED',
    validationRule: { type: 'EXACT_STRING', expected: 'SQUARE' },
  },
  {
    id: 'M03',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Chamber 01 · Orientation Bay',
    orderIndex: 3,
    category: 'WIRING',
    title: 'Cross-Bus Signal Patch',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Deduce the exact cross-bus patch map from the four clues below and wire each input line (A1–A4) to its matching terminal (B1–B4).',
    evidenceAssets: [
      {
        id: 'ev-m03-wire',
        title: 'Cross-Bus Wiring Notes',
        type: 'DIAGRAM',
        content:
          '• Line A2 connects to Terminal B4.\n• Line A4 connects to the terminal whose number is HALF of Line A2’s terminal number.\n• Line A1 does NOT connect to Terminal B1.\n• Line A3 takes the final remaining terminal.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'A1', label: 'Line A1 (Telemetry)', symbol: 'circle' },
        { id: 'A2', label: 'Line A2 (Main Bus)', symbol: 'triangle' },
        { id: 'A3', label: 'Line A3 (Sync)', symbol: 'square' },
        { id: 'A4', label: 'Line A4 (Backup)', symbol: 'star' },
      ],
      targets: [
        { id: 'B1', label: 'Terminal B1' },
        { id: 'B2', label: 'Terminal B2' },
        { id: 'B3', label: 'Terminal B3' },
        { id: 'B4', label: 'Terminal B4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Wire Lines A1 through A4 to Terminals B1 through B4 using the four clues.',
    },
    environmentEffect: 'MOCK_CONDUIT_ONLINE',
    validationRule: { type: 'MAP_EXACT', expected: { A1: 'B3', A2: 'B4', A3: 'B1', A4: 'B2' } },
  },
  {
    id: 'M04',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Chamber 01 · Orientation Bay',
    orderIndex: 4,
    category: 'MATHEMATICS',
    title: 'Harmonic Drift Sequence',
    difficulty: 'MEDIUM',
    estimatedSeconds: 40,
    instructions:
      'Analyze how the difference between consecutive readings grows in the harmonic drift log, then enter the next value in the sequence.',
    evidenceAssets: [
      {
        id: 'ev-m04-seq',
        title: 'Harmonic Drift Telemetry',
        type: 'LOG',
        content: 'Reading 1: 6  |  Reading 2: 10  |  Reading 3: 16  |  Reading 4: 24  |  Reading 5: 34  |  Reading 6: ?',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['6', '10', '16', '24', '34', '?'],
      unit: 'kHz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the sequence 6, 10, 16, 24, 34.',
    },
    environmentEffect: 'MOCK_ROTOR_CALIBRATED',
    validationRule: { type: 'EXACT_NUMBER', expected: 46 },
  },
  {
    id: 'M05',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Chamber 01 · Orientation Bay',
    orderIndex: 5,
    category: 'PYTHON_DEBUG',
    title: 'Python Condition & Print Trace',
    difficulty: 'EASY',
    estimatedSeconds: 40,
    instructions:
      'Trace the basic Python `if / else` snippet below and enter the exact integer printed. Resolving this station unlocks Bulkhead 01 and logs Mock Fragment I in your Evidence Journal!',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Enter the exact integer printed by this Python code.',
      initialCode: 'score = 12\nif score > 10:\n    score = score + 5\nelse:\n    score = score - 2\nprint(score * 2)',
      inputLabel: 'Printed Output',
      placeholder: 'Enter integer output',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python if-else code and enter the printed integer.',
    },
    environmentEffect: 'MOCK_BULKHEAD_01_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 34 },
    evidenceReward: {
      itemKey: 'mock_frag_1',
      title: 'Mock Protocol Fragment I — Value: 7',
      category: 'FRAGMENT',
      content: 'Orientation Bay Key Fragment I = 7. Save this in your Evidence Journal for Station M20 (Mock Simulation Ring).',
    },
  },

  // ============================================================================
  // CHAMBER 02 — DIAGNOSTICS WING (Obstacle 2: M06–M10)
  // ============================================================================
  {
    id: 'M06',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Chamber 02 · Diagnostics Wing',
    orderIndex: 6,
    category: 'PHYSICS',
    title: 'Kinetic Energy Calibration',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Calculate the exact kinetic energy of the test shuttle gliding down the Diagnostics rail using the formula below.',
    evidenceAssets: [
      {
        id: 'ev-m06-formula',
        title: 'Mechanics Reference',
        type: 'FORMULA',
        content: 'Kinetic Energy KE = 0.5 × m × v², where m is mass in kg and v is velocity in m/s.',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'KE = 0.5 × m × v²',
      readings: [
        { label: 'Shuttle Mass (m)', value: '4 kg' },
        { label: 'Rail Velocity (v)', value: '5 m/s' },
      ],
      unit: 'Joules',
      inputLabel: 'Kinetic Energy (J)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate kinetic energy for a 4 kg mass moving at 5 m/s.',
    },
    environmentEffect: 'MOCK_CIRCUIT_BALANCED',
    validationRule: { type: 'EXACT_NUMBER', expected: 50 },
  },
  {
    id: 'M07',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Chamber 02 · Diagnostics Wing',
    orderIndex: 7,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Thermal & Unit Cross-Check',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Check the units carefully! Compare all four live telemetry values against the safe thresholds below and isolate the ONLY module operating outside limits.',
    evidenceAssets: [
      {
        id: 'ev-m07-limits',
        title: 'Diagnostics Safe Limits',
        type: 'MANUAL',
        content:
          '• Bus Current: 2.0 A – 3.5 A (2000 – 3500 mA)\n• Coolant Pressure: 140 kPa – 180 kPa\n• Optical Laser Power: 0.40 W – 0.60 W (400 – 600 mW)\n• Core Fan Speed: 1800 – 2400 RPM',
      },
    ],
    interactiveConfig: {
      telemetry: [
        { label: 'Bus Current', value: '2950 mA' },
        { label: 'Coolant Pressure', value: '162 kPa' },
        { label: 'Optical Laser Power', value: '720 mW' },
        { label: 'Core Fan Speed', value: '2150 RPM' },
      ],
      modules: [
        { id: 'BUS', label: 'Main Power Bus' },
        { id: 'COOLANT', label: 'Coolant Pump' },
        { id: 'LASER', label: 'Optical Laser Emitter' },
        { id: 'FAN', label: 'Core Cooling Fan' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Convert units if needed and select the single module exceeding safe thresholds.',
    },
    environmentEffect: 'MOCK_FAULT_ISOLATED',
    validationRule: { type: 'EXACT_STRING', expected: 'LASER' },
  },
  {
    id: 'M08',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Chamber 02 · Diagnostics Wing',
    orderIndex: 8,
    category: 'LOGIC',
    title: 'Diagnostics Interlock Matrix',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'Set Switches K1, K2, K3, and K4 ON or OFF so that all four safety interlock rules below are satisfied at the same time.',
    evidenceAssets: [
      {
        id: 'ev-m08-logic',
        title: 'Interlock Safety Rules',
        type: 'MANUAL',
        content:
          '1. Exactly TWO switches must be ON.\n2. Switch K2 MUST be ON.\n3. Switch K1 and Switch K3 must have the SAME state (both ON or both OFF).\n4. If Switch K1 is ON, then Switch K4 must be OFF.',
      },
    ],
    interactiveConfig: {
      mode: 'TOGGLE_SWITCHES',
      ruleDescription: 'Find the unique ON/OFF combination for K1–K4 that satisfies all four rules.',
      switches: [
        { id: 'K1', label: 'Switch K1' },
        { id: 'K2', label: 'Switch K2' },
        { id: 'K3', label: 'Switch K3' },
        { id: 'K4', label: 'Switch K4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Set switches K1 through K4 to satisfy the four interlock rules.',
    },
    environmentEffect: 'MOCK_INTERLOCKS_SYNCED',
    validationRule: {
      type: 'ANY_OF_MAPS',
      expectedList: [{ K1: false, K2: true, K3: false, K4: true }],
    },
  },
  {
    id: 'M09',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Chamber 02 · Diagnostics Wing',
    orderIndex: 9,
    category: 'MEMORY',
    title: 'Hex-Pulse Pattern Recall',
    difficulty: 'MEDIUM',
    estimatedSeconds: 40,
    instructions:
      'Observe the 6-symbol calibration flash carefully, then reproduce the exact sequence to lock the Diagnostics optical array.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 5.5,
      sequenceLength: 6,
      previewSequence: ['TRIANGLE', 'STAR', 'CIRCLE', 'SQUARE', 'STAR', 'TRIANGLE'],
      palette: [
        { id: 'CIRCLE', label: 'Circle' },
        { id: 'STAR', label: 'Star' },
        { id: 'SQUARE', label: 'Square' },
        { id: 'TRIANGLE', label: 'Triangle' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Memorize and repeat the 6-symbol optical sequence.',
    },
    environmentEffect: 'MOCK_SCANNER_VERIFIED',
    validationRule: {
      type: 'ORDERED_LIST',
      expected: ['TRIANGLE', 'STAR', 'CIRCLE', 'SQUARE', 'STAR', 'TRIANGLE'],
    },
  },
  {
    id: 'M10',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Chamber 02 · Diagnostics Wing',
    orderIndex: 10,
    category: 'PYTHON_DEBUG',
    title: 'Basic Python Loop Patch',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The Python `for` loop below subtracts instead of adding! Fix the single arithmetic operator so `total` sums `1 + 2 + 3 + 4` and prints `10`. Resolving this unlocks Bulkhead 02 and logs Mock Fragment II!',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Change `-` to `+` (or use `+=`) inside the loop so total adds `n`.',
      initialCode: 'total = 0\nfor n in range(1, 5):\n    total = total - n\nprint(total)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the subtraction operator inside the Python for loop so it adds n.',
    },
    environmentEffect: 'MOCK_BULKHEAD_02_OPENED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'total\\s*=\\s*total\\s*\\+\\s*n|total\\s*\\+=\\s*n',
      forbiddenSubstrings: ['total - n'],
      mustContainAll: ['for n in range(1, 5):', 'print(total)'],
    },
    evidenceReward: {
      itemKey: 'mock_frag_2',
      title: 'Mock Protocol Fragment II — Value: 43',
      category: 'FRAGMENT',
      content: 'Diagnostics Wing Key Fragment II = 43. Save this in your Evidence Journal for Station M20 (Mock Simulation Ring).',
    },
  },

  // ============================================================================
  // CHAMBER 03 — QUANTUM RELAY VAULT (Obstacle 3: M11–M15)
  // ============================================================================
  {
    id: 'M11',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Chamber 03 · Quantum Relay Vault',
    orderIndex: 11,
    category: 'MAZE',
    title: 'Relay Conduit 6×6 Maze',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Route the diagnostic probe from Start (S) to Goal (G) through the 6×6 relay conduit grid without colliding with sealed walls (#).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S.#...', '#.#.#.', '....#.', '.####.', '..#...', '#####G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Navigate the 6x6 relay conduit maze from S to G.',
    },
    environmentEffect: 'MOCK_DUCT_CLEARED',
    validationRule: {
      type: 'MAZE_GRID',
      grid: ['S.#...', '#.#.#.', '....#.', '.####.', '..#...', '#####G'],
    },
  },
  {
    id: 'M12',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Chamber 03 · Quantum Relay Vault',
    orderIndex: 12,
    category: 'DETECTIVE',
    title: 'Relay Vault Keycard Timeline',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Every technician must return their Relay Vault keycard within 15 minutes of checking it out. Calculate each operator’s elapsed time and identify the ONLY badge that broke the 15-minute rule.',
    evidenceAssets: [
      {
        id: 'ev-m12-log',
        title: 'Relay Vault Keycard Log',
        type: 'LOG',
        content:
          '11:00 · #R-08 (K. Nair) — Keycard Checkout\n11:06 · #R-14 (D. Mehta) — Keycard Checkout\n11:12 · #R-08 (K. Nair) — Keycard Returned\n11:15 · #R-19 (T. Roy) — Keycard Checkout\n11:20 · #R-25 (N. Rao) — Keycard Checkout\n11:24 · #R-14 (D. Mehta) — Keycard Returned\n11:28 · #R-19 (T. Roy) — Keycard Returned\n11:34 · #R-25 (N. Rao) — Keycard Returned',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which operator held their Relay Vault keycard LONGER than 15 minutes?',
      options: [
        { id: 'R08', label: 'Badge #R-08 — K. Nair' },
        { id: 'R14', label: 'Badge #R-14 — D. Mehta' },
        { id: 'R19', label: 'Badge #R-19 — T. Roy' },
        { id: 'R25', label: 'Badge #R-25 — N. Rao' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate checkout durations and pick the badge that exceeded 15 minutes.',
    },
    environmentEffect: 'MOCK_AUDIT_COMPLETE',
    validationRule: { type: 'EXACT_STRING', expected: 'R14' },
  },
  {
    id: 'M13',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Chamber 03 · Quantum Relay Vault',
    orderIndex: 13,
    category: 'RHYTHM',
    title: 'Quantum Pulse Sync',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Lock the relay frequency! Watch the 8-beat light pulse sequence, then press D, F, J, and K in rhythm to synchronize the quantum carrier.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 94,
      allowSimultaneous: false,
      pattern: [['D'], ['F'], ['K'], ['J'], ['D'], ['J'], ['F'], ['K']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat quantum pulse rhythm pattern.',
    },
    environmentEffect: 'MOCK_RHYTHM_LOCKED',
    validationRule: {
      type: 'RHYTHM_PATTERN',
      expectedBeats: [['D'], ['F'], ['K'], ['J'], ['D'], ['J'], ['F'], ['K']],
      minAccuracy: 0.7,
    },
  },
  {
    id: 'M14',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Chamber 03 · Quantum Relay Vault',
    orderIndex: 14,
    category: 'MATHEMATICS',
    title: 'Geometric Multiplier Series',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Every stage amplifies the previous relay signal by the same constant multiplier. Fill in BOTH missing readings in the geometric sequence.',
    evidenceAssets: [
      {
        id: 'ev-m14-seq',
        title: 'Amplifier Stage Readout',
        type: 'LOG',
        content: 'Stage 1: 2  |  Stage 2: 6  |  Stage 3: 18  |  Stage 4: ?  |  Stage 5: 162  |  Stage 6: ?',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_BLANK',
      blankCount: 2,
      sequence: ['2', '6', '18', '?', '162', '?'],
      unit: 'mV',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fill in the two missing numbers in the geometric sequence 2, 6, 18, ?, 162, ?.',
    },
    environmentEffect: 'MOCK_AMPLIFIER_TUNED',
    validationRule: { type: 'NUMBER_LIST', expected: [54, 486] },
  },
  {
    id: 'M15',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Chamber 03 · Quantum Relay Vault',
    orderIndex: 15,
    category: 'PYTHON_DEBUG',
    title: 'Python List Index & Length Trace',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Remember that Python lists start at index `0`! Trace the two lines below and enter the exact integer printed. Resolving this unlocks Bulkhead 03 and records Mock Fragment III!',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Enter the exact integer printed by `nums[1] + len(nums)`.',
      initialCode: 'nums = [5, 10, 15, 20]\nprint(nums[1] + len(nums))',
      inputLabel: 'Printed Output',
      placeholder: 'Enter integer output',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Evaluate nums[1] + len(nums) for [5, 10, 15, 20] and enter the output.',
    },
    environmentEffect: 'MOCK_BULKHEAD_03_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 14 },
    evidenceReward: {
      itemKey: 'mock_frag_3',
      title: 'Mock Protocol Fragment III — Value: 8',
      category: 'FRAGMENT',
      content: 'Quantum Relay Vault Key Fragment III = 8. Combine with Fragments I and II at Station M20!',
    },
  },

  // ============================================================================
  // CHAMBER 04 — SIMULATION CORE (Obstacle 4: M16–M20)
  // ============================================================================
  {
    id: 'M16',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Chamber 04 · Simulation Core',
    orderIndex: 16,
    category: 'WIRING',
    title: 'Core Phase Bus Re-Routing',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Re-route the four Simulation Core phase lines (P1–P4) into Channels C1–C4 using the deduction rules below.',
    evidenceAssets: [
      {
        id: 'ev-m16-wire',
        title: 'Core Phase Routing Spec',
        type: 'DIAGRAM',
        content:
          '• Phase P3 connects directly to Channel C1.\n• Phase P1 connects to an EVEN channel numbered higher than C2.\n• Phase P4 connects to the channel numbered 2 lower than Phase P1’s channel.\n• Phase P2 takes the remaining channel.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'P1', label: 'Phase P1 (Alpha)', symbol: 'circle' },
        { id: 'P2', label: 'Phase P2 (Beta)', symbol: 'triangle' },
        { id: 'P3', label: 'Phase P3 (Gamma)', symbol: 'square' },
        { id: 'P4', label: 'Phase P4 (Delta)', symbol: 'star' },
      ],
      targets: [
        { id: 'C1', label: 'Channel C1' },
        { id: 'C2', label: 'Channel C2' },
        { id: 'C3', label: 'Channel C3' },
        { id: 'C4', label: 'Channel C4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Wire Phases P1 through P4 to Channels C1 through C4.',
    },
    environmentEffect: 'MOCK_CORE_BUS_ROUTED',
    validationRule: { type: 'MAP_EXACT', expected: { P1: 'C4', P2: 'C3', P3: 'C1', P4: 'C2' } },
  },
  {
    id: 'M17',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Chamber 04 · Simulation Core',
    orderIndex: 17,
    category: 'PHYSICS',
    title: 'Core Electrical Energy Check',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'Compute the total electrical energy delivered to the Simulation Core coil during a 4-second ignition pulse.',
    evidenceAssets: [
      {
        id: 'ev-m17-formula',
        title: 'Electrical Energy Formula',
        type: 'FORMULA',
        content: 'Power P = V × I (Watts), and Energy E = P × t = V × I × t (Joules).',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'E = V × I × t',
      readings: [
        { label: 'Coil Voltage (V)', value: '12 V' },
        { label: 'Coil Current (I)', value: '2.5 A' },
        { label: 'Pulse Duration (t)', value: '4 s' },
      ],
      unit: 'Joules',
      inputLabel: 'Total Energy (J)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate total electrical energy E = 12 V * 2.5 A * 4 s.',
    },
    environmentEffect: 'MOCK_CORE_COIL_CHARGED',
    validationRule: { type: 'EXACT_NUMBER', expected: 120 },
  },
  {
    id: 'M18',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Chamber 04 · Simulation Core',
    orderIndex: 18,
    category: 'LOGIC',
    title: 'Five-Stage Reactor Boot Order',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Arrange all five Simulation Core startup stages from Step 1 to Step 5 so every safety ordering constraint holds.',
    evidenceAssets: [
      {
        id: 'ev-m18-order',
        title: 'Reactor Startup Sequence Rules',
        type: 'MANUAL',
        content:
          '• PURGE must run first (Step 1).\n• IGNITE must run last (Step 5).\n• COOL must run immediately BEFORE CHARGE.\n• ALIGN must run immediately AFTER CHARGE.',
      },
    ],
    interactiveConfig: {
      mode: 'SEQUENCE_ORDER',
      slotLabels: ['Step 1', 'Step 2', 'Step 3', 'Step 4', 'Step 5'],
      items: [
        { id: 'ALIGN', label: 'ALIGN — Ring Mirror Lock' },
        { id: 'PURGE', label: 'PURGE — Vent Chamber' },
        { id: 'IGNITE', label: 'IGNITE — Core Activation' },
        { id: 'CHARGE', label: 'CHARGE — Capacitor Fill' },
        { id: 'COOL', label: 'COOL — Cryo Loop Prime' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Order PURGE, COOL, CHARGE, ALIGN, and IGNITE from Step 1 to Step 5.',
    },
    environmentEffect: 'MOCK_BOOT_ORDERED',
    validationRule: { type: 'ORDERED_LIST', expected: ['PURGE', 'COOL', 'CHARGE', 'ALIGN', 'IGNITE'] },
  },
  {
    id: 'M19',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Chamber 04 · Simulation Core',
    orderIndex: 19,
    category: 'PYTHON_DEBUG',
    title: 'Python Even-Number Filter Sum',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Trace the basic Python loop below—it adds only the EVEN numbers (`x % 2 == 0`) from the list—and enter the final printed integer.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Enter the exact integer printed by the Python loop.',
      initialCode: 'ans = 0\nfor x in [2, 5, 8, 3, 6]:\n    if x % 2 == 0:\n        ans = ans + x\nprint(ans)',
      inputLabel: 'Printed Output',
      placeholder: 'Enter integer output',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Sum the even numbers in [2, 5, 8, 3, 6] and enter the printed result.',
    },
    environmentEffect: 'MOCK_FILTER_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 16 },
  },
  {
    id: 'M20',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Chamber 04 · Simulation Core',
    orderIndex: 20,
    category: 'LOCK_AND_KEY',
    title: 'Mock Simulation Ring — Round 2 Ignition',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'Final Round 2 Station! Open your Evidence Journal (top-right button or press J) and enter the three Mock Protocol Fragments you collected in Chambers 01, 02, and 03 to complete the 20-station Mock Arena.',
    evidenceAssets: [
      {
        id: 'ev-m20-ring',
        title: 'Mock Ring Ignition Console',
        type: 'MANUAL',
        content:
          'Enter your three collected Round 2 Mock Protocol Fragments:\n• Section 1: Mock Fragment I (Chamber 01)\n• Section 2: Mock Fragment II (Chamber 02)\n• Section 3: Mock Fragment III (Chamber 03)\n(Open your Evidence Journal in the top-right corner to view all saved fragments.)',
      },
    ],
    interactiveConfig: {
      mode: 'FINAL_PROTOCOL_RING',
      sections: [
        { id: 'section1', label: 'SECTION 01 · ORIENTATION', description: 'Single-digit Mock Fragment I (Chamber 01)' },
        { id: 'section2', label: 'SECTION 02 · DIAGNOSTICS', description: 'Two-digit Mock Fragment II (Chamber 02)' },
        { id: 'section3', label: 'SECTION 03 · RELAY VAULT', description: 'Single-digit Mock Fragment III (Chamber 03)' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Enter the three Round 2 Mock Protocol Fragments from your Evidence Journal.',
    },
    environmentEffect: 'MOCK_CHRONOSPHERE_ACTIVATED',
    validationRule: {
      type: 'FINAL_PROTOCOL_3_PART',
      part1: '7',
      part2: '43',
      part3: '8',
      combined: '7438',
    },
  },
];

export const MOCK_CHALLENGE_BY_ID: Record<string, ServerChallengeDef> = Object.fromEntries(
  MOCK_SERVER_CHALLENGES.map((c) => [c.id, c])
);

const MOCK_SHUFFLE_SALT = 'chronosphere-mock-arena-shuffle-v2';

function createMockRng(studentId: number, obstacleNumber: number): () => number {
  const hash = crypto
    .createHash('sha256')
    .update(`${MOCK_SHUFFLE_SALT}:mockStudent:${studentId}:obs:${obstacleNumber}`)
    .digest();
  let state = hash.readUInt32BE(0) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically shuffles M01..M19 within each of the 4 Mock Chambers per mock student,
 * keeping M20 pinned as the Final Mock Simulation Ring.
 */
export function getShuffledMockChallengeForStudent(
  studentId: number,
  slotId: string
): { effectiveDef: ServerChallengeDef; sourceChallengeId: string } | null {
  const normalizedSlot = slotId.trim().toUpperCase();
  const slotDef = MOCK_CHALLENGE_BY_ID[normalizedSlot];
  if (!slotDef) return null;

  if (normalizedSlot === 'M20') {
    return { effectiveDef: structuredClone(slotDef), sourceChallengeId: 'M20' };
  }

  const obs = slotDef.obstacleNumber;
  const obsSlots = MOCK_SERVER_CHALLENGES.filter((c) => c.obstacleNumber === obs && c.id !== 'M20').map(
    (c) => c.id
  );
  const shuffled = [...obsSlots];
  const rng = createMockRng(studentId, obs);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const idx = obsSlots.indexOf(normalizedSlot);
  const sourceId = idx >= 0 ? shuffled[idx] : normalizedSlot;
  const contentDef = MOCK_CHALLENGE_BY_ID[sourceId] || slotDef;

  const effectiveDef: ServerChallengeDef = {
    ...structuredClone(contentDef),
    id: slotDef.id,
    chapterNumber: slotDef.chapterNumber,
    obstacleNumber: slotDef.obstacleNumber,
    obstacleTitle: slotDef.obstacleTitle,
    orderIndex: slotDef.orderIndex,
    environmentEffect: slotDef.environmentEffect,
  };

  return { effectiveDef, sourceChallengeId: contentDef.id };
}

/**
 * Returns a Map<slotId, sourceChallengeId> for all 20 Mock stations (M01..M20)
 * so Admin Mock X-Ray can inspect the exact shuffled challenge assigned to each slot.
 */
export function getMockStudentSlotMapping(studentId: number): Map<string, string> {
  const map = new Map<string, string>();
  for (const def of MOCK_SERVER_CHALLENGES) {
    const resolved = getShuffledMockChallengeForStudent(studentId, def.id);
    map.set(def.id, resolved ? resolved.sourceChallengeId : def.id);
  }
  return map;
}

