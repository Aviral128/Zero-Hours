/**
 * SERVER-ONLY MOCK EDITION ROUND 3 — BRAND-NEW 20-CHALLENGE CATALOG (M01–M20)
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
    title: 'Docking Passcard Inspection',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'Welcome to the refreshed Mock Arena! Inspect all four docking trays below and collect the ONLY valid operator passcard that satisfies all four security checks.',
    evidenceAssets: [
      {
        id: 'ev-m01-rules',
        title: 'Docking Passcard Rules',
        type: 'DIRECTORY',
        content:
          'A valid Mock passcard satisfies ALL FOUR conditions:\n1. Its serial number is divisible by 4.\n2. Its clearance timestamp is AFTER 09:15.\n3. Its upper tray holds a Sapphire lens.\n4. Its tag color is COBALT.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 'bay_1',
          label: 'Dock Tray 01',
          subtitle: 'North Bench',
          compartments: [
            { id: 'b1_top', label: 'Upper Tray', item: 'Sapphire lens' },
            { id: 'b1_bin', label: 'Card Slot', item: 'Passcard #S-28 · COBALT (Issued 09:05)', collectId: 'MOCK_R3_PASS_1' },
          ],
        },
        {
          id: 'bay_2',
          label: 'Dock Tray 02',
          subtitle: 'East Bench',
          compartments: [
            { id: 'b2_top', label: 'Upper Tray', item: 'Quartz lens' },
            { id: 'b2_bin', label: 'Card Slot', item: 'Passcard #S-32 · COBALT (Issued 09:30)', collectId: 'MOCK_R3_PASS_2' },
          ],
        },
        {
          id: 'bay_3',
          label: 'Dock Tray 03',
          subtitle: 'South Bench',
          compartments: [
            { id: 'b3_top', label: 'Upper Tray', item: 'Sapphire lens' },
            { id: 'b3_bin', label: 'Card Slot', item: 'Passcard #S-36 · COBALT (Issued 09:25)', collectId: 'MOCK_R3_PASS_3' },
          ],
        },
        {
          id: 'bay_4',
          label: 'Dock Tray 04',
          subtitle: 'West Bench',
          compartments: [
            { id: 'b4_top', label: 'Upper Tray', item: 'Sapphire lens' },
            { id: 'b4_bin', label: 'Card Slot', item: 'Passcard #S-34 · COBALT (Issued 09:40)', collectId: 'MOCK_R3_PASS_4' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Inspect Dock Trays 01 through 04 and collect the passcard matching all four rules.',
    },
    environmentEffect: 'MOCK_PASSCARD_COLLECTED',
    validationRule: { type: 'EXACT_STRING', expected: 'MOCK_R3_PASS_3' },
  },
  {
    id: 'M02',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Chamber 01 · Orientation Bay',
    orderIndex: 2,
    category: 'LOCK_AND_KEY',
    title: 'Bulkhead Emblem Receptor',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'Unseal the Orientation Bay receptor by inserting the ONLY geometric emblem that matches every specification below.',
    evidenceAssets: [
      {
        id: 'ev-m02-rules',
        title: 'Emblem Lock Specifications',
        type: 'MANUAL',
        content:
          '• Rule 1: The emblem must be a closed polygon with an ODD number of straight sides.\n• Rule 2: Its interior angles must sum to exactly 180°.\n• Rule 3: Curved rings, 4-sided squares, and star-pointed seals are rejected.',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_TOKEN',
      prompt: 'Select & Insert Bulkhead Emblem Token',
      tokens: [
        { id: 'CIRCLE', label: 'Orbital Ring', shape: 'circle' },
        { id: 'TRIANGLE', label: 'Tri-Apex Seal', shape: 'triangle' },
        { id: 'SQUARE', label: 'Quad Core Seal', shape: 'square' },
        { id: 'STAR', label: 'Nova Star', shape: 'star' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Select the triangle emblem matching all three geometric rules.',
    },
    environmentEffect: 'MOCK_SEAL_CALIBRATED',
    validationRule: { type: 'EXACT_STRING', expected: 'TRIANGLE' },
  },
  {
    id: 'M03',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Chamber 01 · Orientation Bay',
    orderIndex: 3,
    category: 'WIRING',
    title: 'Auxiliary Power Matrix',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Use the four wiring rules below to route each auxiliary line (L1–L4) into its exact matching port (P1–P4).',
    evidenceAssets: [
      {
        id: 'ev-m03-wire',
        title: 'Auxiliary Wiring Notes',
        type: 'DIAGRAM',
        content:
          '• Line L3 connects directly to Port P1.\n• Line L1 connects to the port whose number is 3× Line L3’s port number.\n• Line L4 does NOT connect to Port P2.\n• Line L2 takes the final remaining port.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'L1', label: 'Line L1 (Primary)', symbol: 'circle' },
        { id: 'L2', label: 'Line L2 (Telemetry)', symbol: 'triangle' },
        { id: 'L3', label: 'Line L3 (Ground)', symbol: 'square' },
        { id: 'L4', label: 'Line L4 (Reserve)', symbol: 'star' },
      ],
      targets: [
        { id: 'P1', label: 'Port P1' },
        { id: 'P2', label: 'Port P2' },
        { id: 'P3', label: 'Port P3' },
        { id: 'P4', label: 'Port P4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Wire Lines L1 through L4 to Ports P1 through P4 using the four clues.',
    },
    environmentEffect: 'MOCK_CONDUIT_ONLINE',
    validationRule: { type: 'MAP_EXACT', expected: { L1: 'P3', L2: 'P2', L3: 'P1', L4: 'P4' } },
  },
  {
    id: 'M04',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Chamber 01 · Orientation Bay',
    orderIndex: 4,
    category: 'MATHEMATICS',
    title: 'Pulse Frequency Escalation',
    difficulty: 'MEDIUM',
    estimatedSeconds: 40,
    instructions:
      'Check how much the jump between consecutive readings increases at each step, then enter the 6th reading in the log.',
    evidenceAssets: [
      {
        id: 'ev-m04-seq',
        title: 'Pulse Escalation Log',
        type: 'LOG',
        content: 'Step 1: 5  |  Step 2: 8  |  Step 3: 14  |  Step 4: 23  |  Step 5: 35  |  Step 6: ?',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['5', '8', '14', '23', '35', '?'],
      unit: 'kHz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the sequence 5, 8, 14, 23, 35.',
    },
    environmentEffect: 'MOCK_ROTOR_CALIBRATED',
    validationRule: { type: 'EXACT_NUMBER', expected: 50 },
  },
  {
    id: 'M05',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Chamber 01 · Orientation Bay',
    orderIndex: 5,
    category: 'PYTHON_DEBUG',
    title: 'Python Threshold Branch Trace',
    difficulty: 'EASY',
    estimatedSeconds: 40,
    instructions:
      'Trace the Python `if / else` snippet below and enter the exact integer printed. Resolving this station unlocks Bulkhead 01 and logs Mock Fragment I in your Evidence Journal!',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Enter the exact integer printed by this Python code.',
      initialCode: 'power = 15\nif power >= 15:\n    power = power - 4\nelse:\n    power = power + 6\nprint(power * 3)',
      inputLabel: 'Printed Output',
      placeholder: 'Enter integer output',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python if-else code and enter the printed integer.',
    },
    environmentEffect: 'MOCK_BULKHEAD_01_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 33 },
    evidenceReward: {
      itemKey: 'mock_frag_1',
      title: 'Mock Protocol Fragment I — Value: 9',
      category: 'FRAGMENT',
      content: 'Orientation Bay Key Fragment I = 9. Save this in your Evidence Journal for Station M20 (Mock Simulation Ring).',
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
    title: 'Gravitational Potential Lift Check',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Compute the exact gravitational potential energy gained when the Diagnostics crane raises a 6 kg core module by 7 meters.',
    evidenceAssets: [
      {
        id: 'ev-m06-formula',
        title: 'Mechanics Reference',
        type: 'FORMULA',
        content: 'Potential Energy PE = m × g × h, where m is mass (kg), g = 10 m/s², and h is height (m).',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'PE = m × g × h',
      readings: [
        { label: 'Module Mass (m)', value: '6 kg' },
        { label: 'Gravity (g) / Lift Height (h)', value: '10 m/s² · 7 m' },
      ],
      unit: 'Joules',
      inputLabel: 'Potential Energy (J)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate potential energy for a 6 kg mass lifted 7 meters with g = 10 m/s^2.',
    },
    environmentEffect: 'MOCK_CIRCUIT_BALANCED',
    validationRule: { type: 'EXACT_NUMBER', expected: 420 },
  },
  {
    id: 'M07',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Chamber 02 · Diagnostics Wing',
    orderIndex: 7,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Sensor Unit Drift Audit',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Convert the units carefully! Compare all four live Diagnostics readings against the safe limits below and isolate the ONLY module operating outside tolerance.',
    evidenceAssets: [
      {
        id: 'ev-m07-limits',
        title: 'Diagnostics Safe Limits',
        type: 'MANUAL',
        content:
          '• Battery Voltage: 11.5 – 12.5 V (1 V = 1,000 mV)\n• Coolant Flow: 1.5 – 2.5 L/s (1 min = 60 s)\n• Gyro Tilt Error: < 0.50° (1° = 60 arcmin)\n• Thermal Draw: 200 – 400 W (1 kW = 1,000 W)',
      },
    ],
    interactiveConfig: {
      telemetry: [
        { label: 'Battery Voltage', value: '12,100 mV' },
        { label: 'Coolant Flow Rate', value: '120 L/min' },
        { label: 'Gyro Tilt Error', value: '42 arcmin' },
        { label: 'Thermal Heater Draw', value: '0.32 kW' },
      ],
      modules: [
        { id: 'BATTERY', label: 'Battery Bus Module' },
        { id: 'COOLANT', label: 'Coolant Flow Pump' },
        { id: 'GYRO', label: 'Gyroscopic Stabilizer' },
        { id: 'HEATER', label: 'Thermal Heater Core' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Convert units and select the single module exceeding safe thresholds.',
    },
    environmentEffect: 'MOCK_FAULT_ISOLATED',
    validationRule: { type: 'EXACT_STRING', expected: 'GYRO' },
  },
  {
    id: 'M08',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Chamber 02 · Diagnostics Wing',
    orderIndex: 8,
    category: 'LOGIC',
    title: 'Diagnostics Relay Interlock',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'Set Switches S1, S2, S3, and S4 ON or OFF so that all four relay safety rules below are satisfied simultaneously.',
    evidenceAssets: [
      {
        id: 'ev-m08-logic',
        title: 'Relay Interlock Rules',
        type: 'MANUAL',
        content:
          '1. Exactly TWO switches must be ON.\n2. Switch S3 MUST be ON.\n3. Switch S2 and Switch S4 must have the SAME state (both ON or both OFF).\n4. If Switch S2 is OFF, then Switch S1 MUST be ON.',
      },
    ],
    interactiveConfig: {
      mode: 'TOGGLE_SWITCHES',
      ruleDescription: 'Find the unique ON/OFF combination for S1–S4 that satisfies all four rules.',
      switches: [
        { id: 'S1', label: 'Switch S1' },
        { id: 'S2', label: 'Switch S2' },
        { id: 'S3', label: 'Switch S3' },
        { id: 'S4', label: 'Switch S4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Set switches S1 through S4 to satisfy all four interlock rules.',
    },
    environmentEffect: 'MOCK_INTERLOCKS_SYNCED',
    validationRule: {
      type: 'ANY_OF_MAPS',
      expectedList: [{ S1: true, S2: false, S3: true, S4: false }],
    },
  },
  {
    id: 'M09',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Chamber 02 · Diagnostics Wing',
    orderIndex: 9,
    category: 'MEMORY',
    title: 'Optical Pulse Sequence Recall',
    difficulty: 'MEDIUM',
    estimatedSeconds: 40,
    instructions:
      'Watch the 6-symbol Diagnostics flash carefully for 5 seconds, then click the symbols in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 5.0,
      sequenceLength: 6,
      previewSequence: ['SQUARE', 'CIRCLE', 'TRIANGLE', 'STAR', 'CIRCLE', 'SQUARE'],
      palette: [
        { id: 'CIRCLE', label: 'Circle' },
        { id: 'STAR', label: 'Star' },
        { id: 'SQUARE', label: 'Square' },
        { id: 'TRIANGLE', label: 'Triangle' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Memorize and repeat the 6-symbol optical pulse sequence.',
    },
    environmentEffect: 'MOCK_SCANNER_VERIFIED',
    validationRule: {
      type: 'ORDERED_LIST',
      expected: ['SQUARE', 'CIRCLE', 'TRIANGLE', 'STAR', 'CIRCLE', 'SQUARE'],
    },
  },
  {
    id: 'M10',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Chamber 02 · Diagnostics Wing',
    orderIndex: 10,
    category: 'PYTHON_DEBUG',
    title: 'Python Accumulator Operator Fix',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The Python `for` loop below multiplies `total` by `k` (keeping it stuck at 0) instead of adding! Fix the operator so `total` sums `2 + 3 + 4 + 5 + 6` and prints `20`. Resolving this unlocks Bulkhead 02 and logs Mock Fragment II!',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Change `*` to `+` (or use `+=`) inside the loop so total adds `k`.',
      initialCode: 'total = 0\nfor k in range(2, 7):\n    total = total * k\nprint(total)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the multiplication operator inside the Python for loop so it adds k.',
    },
    environmentEffect: 'MOCK_BULKHEAD_02_OPENED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'total\\s*=\\s*total\\s*\\+\\s*k|total\\s*\\+=\\s*k',
      forbiddenSubstrings: ['total * k'],
      mustContainAll: ['for k in range(2, 7):', 'print(total)'],
    },
    evidenceReward: {
      itemKey: 'mock_frag_2',
      title: 'Mock Protocol Fragment II — Value: 58',
      category: 'FRAGMENT',
      content: 'Diagnostics Wing Key Fragment II = 58. Save this in your Evidence Journal for Station M20 (Mock Simulation Ring).',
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
    title: 'Quantum Conduit 6×6 Maze',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Navigate the relay probe from Start (S) to Goal (G) through the 6×6 shielded quantum duct without crossing any solid wall (#).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S..#..', '##.#.#', '...#..', '.###.#', '.....#', '####.G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Navigate the 6x6 quantum conduit maze from S to G.',
    },
    environmentEffect: 'MOCK_DUCT_CLEARED',
    validationRule: {
      type: 'MAZE_GRID',
      grid: ['S..#..', '##.#.#', '...#..', '.###.#', '.....#', '####.G'],
    },
  },
  {
    id: 'M12',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Chamber 03 · Quantum Relay Vault',
    orderIndex: 12,
    category: 'DETECTIVE',
    title: 'Vault Shift Checkout Audit',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Every engineer must return their Quantum Vault badge within 18 minutes of checkout. Compute each engineer’s elapsed time and identify the ONLY badge that broke the 18-minute cap.',
    evidenceAssets: [
      {
        id: 'ev-m12-log',
        title: 'Quantum Vault Badge Log',
        type: 'LOG',
        content:
          '13:04 · #V-11 (P. Verma) — Badge Checkout\n13:09 · #V-22 (S. Jain) — Badge Checkout\n13:12 · #V-33 (R. Bose) — Badge Checkout\n13:18 · #V-44 (M. Das) — Badge Checkout\n13:19 · #V-11 (P. Verma) — Badge Returned\n13:26 · #V-22 (S. Jain) — Badge Returned\n13:33 · #V-33 (R. Bose) — Badge Returned\n13:34 · #V-44 (M. Das) — Badge Returned',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which engineer kept their Quantum Vault badge LONGER than 18 minutes?',
      options: [
        { id: 'V11', label: 'Badge #V-11 — P. Verma' },
        { id: 'V22', label: 'Badge #V-22 — S. Jain' },
        { id: 'V33', label: 'Badge #V-33 — R. Bose' },
        { id: 'V44', label: 'Badge #V-44 — M. Das' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate checkout durations and select the badge exceeding 18 minutes.',
    },
    environmentEffect: 'MOCK_AUDIT_COMPLETE',
    validationRule: { type: 'EXACT_STRING', expected: 'V33' },
  },
  {
    id: 'M13',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Chamber 03 · Quantum Relay Vault',
    orderIndex: 13,
    category: 'RHYTHM',
    title: 'Harmonic Carrier Pulse Sync',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Synchronize the vault transmitter! Watch the 8-beat light sequence, then press D, F, J, and K in rhythm to lock the carrier wave.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 96,
      allowSimultaneous: false,
      pattern: [['F'], ['D'], ['J'], ['K'], ['J'], ['D'], ['K'], ['F']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat harmonic carrier rhythm pattern.',
    },
    environmentEffect: 'MOCK_RHYTHM_LOCKED',
    validationRule: {
      type: 'RHYTHM_PATTERN',
      expectedBeats: [['F'], ['D'], ['J'], ['K'], ['J'], ['D'], ['K'], ['F']],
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
    title: 'Relay Doubling + Offset Series',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Each relay stage doubles the previous reading and adds 1 (`2n + 1`). Fill in BOTH missing readings in the amplifier series.',
    evidenceAssets: [
      {
        id: 'ev-m14-seq',
        title: 'Relay Amplifier Readout',
        type: 'LOG',
        content: 'Stage 1: 3  |  Stage 2: 7  |  Stage 3: 15  |  Stage 4: ?  |  Stage 5: 63  |  Stage 6: ?',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_BLANK',
      blankCount: 2,
      sequence: ['3', '7', '15', '?', '63', '?'],
      unit: 'mV',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fill in the two missing numbers in the sequence 3, 7, 15, ?, 63, ?.',
    },
    environmentEffect: 'MOCK_AMPLIFIER_TUNED',
    validationRule: { type: 'NUMBER_LIST', expected: [31, 127] },
  },
  {
    id: 'M15',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Chamber 03 · Quantum Relay Vault',
    orderIndex: 15,
    category: 'PYTHON_DEBUG',
    title: 'Python List Index & Difference Trace',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Remember that Python lists are 0-indexed! Evaluate the two lines below and enter the exact integer printed. Resolving this unlocks Bulkhead 03 and records Mock Fragment III!',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Enter the exact integer printed by `vals[2] - vals[0] + len(vals)`.',
      initialCode: 'vals = [4, 9, 14, 19, 24]\nprint(vals[2] - vals[0] + len(vals))',
      inputLabel: 'Printed Output',
      placeholder: 'Enter integer output',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Evaluate vals[2] - vals[0] + len(vals) for [4, 9, 14, 19, 24].',
    },
    environmentEffect: 'MOCK_BULKHEAD_03_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 15 },
    evidenceReward: {
      itemKey: 'mock_frag_3',
      title: 'Mock Protocol Fragment III — Value: 4',
      category: 'FRAGMENT',
      content: 'Quantum Relay Vault Key Fragment III = 4. Combine with Fragments I and II at Station M20!',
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
    title: 'Core Conduit Phase Sync',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Deduce the exact Simulation Core routing map from the four clues below and wire Lines Q1–Q4 into Terminals T1–T4.',
    evidenceAssets: [
      {
        id: 'ev-m16-wire',
        title: 'Core Conduit Routing Spec',
        type: 'DIAGRAM',
        content:
          '• Line Q2 connects directly to Terminal T1.\n• Line Q4 connects to an ODD-numbered terminal higher than T1.\n• Line Q1 connects to the highest-numbered terminal.\n• Line Q3 takes the remaining terminal.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'Q1', label: 'Line Q1 (Alpha)', symbol: 'circle' },
        { id: 'Q2', label: 'Line Q2 (Beta)', symbol: 'triangle' },
        { id: 'Q3', label: 'Line Q3 (Gamma)', symbol: 'square' },
        { id: 'Q4', label: 'Line Q4 (Delta)', symbol: 'star' },
      ],
      targets: [
        { id: 'T1', label: 'Terminal T1' },
        { id: 'T2', label: 'Terminal T2' },
        { id: 'T3', label: 'Terminal T3' },
        { id: 'T4', label: 'Terminal T4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Wire Lines Q1 through Q4 to Terminals T1 through T4.',
    },
    environmentEffect: 'MOCK_CORE_BUS_ROUTED',
    validationRule: { type: 'MAP_EXACT', expected: { Q1: 'T4', Q2: 'T1', Q3: 'T2', Q4: 'T3' } },
  },
  {
    id: 'M17',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Chamber 04 · Simulation Core',
    orderIndex: 17,
    category: 'PHYSICS',
    title: 'Core Resistor Thermal Energy',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'Calculate the total thermal energy dissipated in the Simulation Core resistor during a 4-second charge pulse.',
    evidenceAssets: [
      {
        id: 'ev-m17-formula',
        title: 'Joule Heating Formula',
        type: 'FORMULA',
        content: 'Power P = I² × R (Watts), and Thermal Energy E = P × t = I² × R × t (Joules).',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'E = I² × R × t',
      readings: [
        { label: 'Core Current (I)', value: '3 A' },
        { label: 'Resistor Load (R) / Time (t)', value: '5 Ω · 4 s' },
      ],
      unit: 'Joules',
      inputLabel: 'Total Thermal Energy (J)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate thermal energy E = 3^2 * 5 * 4 Joules.',
    },
    environmentEffect: 'MOCK_CORE_COIL_CHARGED',
    validationRule: { type: 'EXACT_NUMBER', expected: 180 },
  },
  {
    id: 'M18',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Chamber 04 · Simulation Core',
    orderIndex: 18,
    category: 'LOGIC',
    title: 'Five-Step Core Ignition Sequence',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Place all five Simulation Core ignition steps in order from Step 1 to Step 5 so every safety constraint below holds.',
    evidenceAssets: [
      {
        id: 'ev-m18-order',
        title: 'Core Ignition Rules',
        type: 'MANUAL',
        content:
          '• VERIFY must run first (Step 1).\n• LAUNCH must run last (Step 5).\n• SYNC must run immediately AFTER PRIME.\n• LOCK must run immediately AFTER SYNC.',
      },
    ],
    interactiveConfig: {
      mode: 'SEQUENCE_ORDER',
      slotLabels: ['Step 1', 'Step 2', 'Step 3', 'Step 4', 'Step 5'],
      items: [
        { id: 'LOCK', label: 'LOCK — Ring Phase Seal' },
        { id: 'VERIFY', label: 'VERIFY — Safety Pre-Check' },
        { id: 'LAUNCH', label: 'LAUNCH — Core Ignition' },
        { id: 'SYNC', label: 'SYNC — Harmonic Lock' },
        { id: 'PRIME', label: 'PRIME — Coolant Charge' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Order VERIFY, PRIME, SYNC, LOCK, and LAUNCH from Step 1 to Step 5.',
    },
    environmentEffect: 'MOCK_BOOT_ORDERED',
    validationRule: { type: 'ORDERED_LIST', expected: ['VERIFY', 'PRIME', 'SYNC', 'LOCK', 'LAUNCH'] },
  },
  {
    id: 'M19',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Chamber 04 · Simulation Core',
    orderIndex: 19,
    category: 'PYTHON_DEBUG',
    title: 'Python Threshold Filter Sum',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Trace the Python loop below — it adds ONLY the values strictly greater than 5 (`x > 5`) — and enter the exact integer printed.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Enter the exact integer printed by the Python loop.',
      initialCode: 'total = 0\nfor x in [3, 8, 5, 10, 6]:\n    if x > 5:\n        total = total + x\nprint(total)',
      inputLabel: 'Printed Output',
      placeholder: 'Enter integer output',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Sum all numbers strictly greater than 5 in [3, 8, 5, 10, 6].',
    },
    environmentEffect: 'MOCK_FILTER_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 24 },
  },
  {
    id: 'M20',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Chamber 04 · Simulation Core',
    orderIndex: 20,
    category: 'LOCK_AND_KEY',
    title: 'Mock Simulation Ring — Final Ignition',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'Final Mock Station! Open your Evidence Journal (top-right button or press J) and enter the three Mock Protocol Fragments you collected in Chambers 01, 02, and 03 to complete the 20-station Mock Arena.',
    evidenceAssets: [
      {
        id: 'ev-m20-ring',
        title: 'Mock Ring Ignition Console',
        type: 'MANUAL',
        content:
          'Enter your three collected Mock Protocol Fragments:\n• Section 1: Mock Fragment I (Chamber 01)\n• Section 2: Mock Fragment II (Chamber 02)\n• Section 3: Mock Fragment III (Chamber 03)\n(Open your Evidence Journal in the top-right corner to view all saved fragments.)',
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
      screenReaderSummary: 'Enter the three Mock Protocol Fragments from your Evidence Journal.',
    },
    environmentEffect: 'MOCK_CHRONOSPHERE_ACTIVATED',
    validationRule: {
      type: 'FINAL_PROTOCOL_3_PART',
      part1: '9',
      part2: '58',
      part3: '4',
      combined: '9584',
    },
  },
];

export const MOCK_CHALLENGE_BY_ID: Record<string, ServerChallengeDef> = Object.fromEntries(
  MOCK_SERVER_CHALLENGES.map((c) => [c.id, c])
);

const MOCK_SHUFFLE_SALT = 'chronosphere-mock-arena-shuffle-v3';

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
