import { PYTHON_SYNTAX_REFERENCE, type ServerChallengeDef } from './catalogShared.ts';

export const CHAPTER_1_CHALLENGES: ServerChallengeDef[] = [
  // OBSTACLE 1 — SEALED ENTRANCE (Q01–Q05)
  {
    id: 'Q01',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Sealed Entrance',
    orderIndex: 1,
    category: 'HIDDEN_OBJECT',
    title: 'Missing Operator Access Card',
    difficulty: 'EASY',
    estimatedSeconds: 25,
    instructions:
      'You and TEMI just woke up in the locked Engineering Wing after the 02:14 alarm. Read the card verification policy below, inspect the three workstations, and collect the ONLY valid Shift-Zero access card.',
    evidenceAssets: [
      {
        id: 'ev-q01-dir',
        title: 'Shift-Zero Card Verification Policy',
        type: 'DIRECTORY',
        content:
          'To be valid for the main console, an operator card must satisfy ALL THREE checks:\n1. Its serial number must be an ODD number.\n2. It must have been issued AFTER 01:30.\n3. It must be stored at a desk holding an optical tool on its surface.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 'desk_a',
          label: 'Desk A',
          subtitle: 'Bay North',
          compartments: [
            { id: 'desk_a_top', label: 'Surface Tray', item: 'Thermal grease syringe' },
            { id: 'desk_a_tray', label: 'Under-Desk Drawer', item: 'Operator Card #E-14 (Issued 00:40)', collectId: 'CARD_DESK_A' },
          ],
        },
        {
          id: 'desk_b',
          label: 'Desk B',
          subtitle: 'Bay Center',
          compartments: [
            { id: 'desk_b_top', label: 'Monitor Dock', item: 'Damaged optical stylus' },
            { id: 'desk_b_tray', label: 'Side Tray', item: 'Operator Card #E-09 (Issued 01:55)', collectId: 'CARD_DESK_B' },
          ],
        },
        {
          id: 'desk_c',
          label: 'Desk C',
          subtitle: 'Bay South',
          compartments: [
            { id: 'desk_c_top', label: 'Tool Rack', item: 'Torque calibration wrench' },
            { id: 'desk_c_tray', label: 'Spare Drawer', item: 'Operator Card #E-08 (Issued 02:05)', collectId: 'CARD_DESK_C' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Inspect Desk A, Desk B, and Desk C and collect the active operator access card.',
    },
    environmentEffect: 'OPERATOR_CARD_RECOVERED',
    validationRule: { type: 'EXACT_STRING', expected: 'CARD_DESK_B' },
    evidenceReward: {
      itemKey: 'ev_card_desk_b',
      title: 'Operator Access Card (#E-09)',
      category: 'ITEM',
      content: 'Recovered from Desk B in Engineering Wing. Grants access to Sector 01 diagnostic consoles.',
    },
  },
  {
    id: 'Q02',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Sealed Entrance',
    orderIndex: 2,
    category: 'LOCK_AND_KEY',
    title: 'Harmonic Seal Receptor',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'The 02:14 lockdown jammed Door 01 so normal keys do not work. TEMI scanned the door rules below — pick the ONLY shape token that unlocks the entrance.',
    evidenceAssets: [
      {
        id: 'ev-q02-spec',
        title: 'Door 01 Geometric Lock Rules',
        type: 'MANUAL',
        content:
          'Rule 1: Any token containing a 90° right angle keeps the door sealed.\nRule 2: Any polygon whose interior angles sum to 180° triggers an alarm.\nRule 3: Tokens with sharp pointed vertices are reserved exclusively for Sector 05.',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_TOKEN',
      prompt: 'Select & Insert Sector 01 Entrance Token',
      tokens: [
        { id: 'TRIANGLE', label: 'Tri-Edge Token', shape: 'triangle' },
        { id: 'SQUARE', label: 'Quad-Core Token', shape: 'square' },
        { id: 'CIRCLE', label: 'Orbital Ring Token', shape: 'circle' },
        { id: 'STAR', label: 'Nova Star Token', shape: 'star' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Read the Door 01 shape rules and pick the matching token.',
    },
    environmentEffect: 'ENTRANCE_SEAL_UNLOCKED',
    validationRule: { type: 'EXACT_STRING', expected: 'CIRCLE' },
  },
  {
    id: 'Q03',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Sealed Entrance',
    orderIndex: 3,
    category: 'WIRING',
    title: 'Emergency Conduit Restoration',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The lockdown power surge knocked out the entrance lights and TEMI’s charging dock. Follow the guide below to plug each wire on the left into its right socket.',
    evidenceAssets: [
      {
        id: 'ev-q03-wire',
        title: 'Conduit Deduction Notes',
        type: 'DIAGRAM',
        content:
          '• Feeder A connects to Socket 3.\n• Feeder C connects to an odd-numbered socket lower than Feeder A’s socket.\n• Feeder B connects to a socket whose number is exactly DOUBLE Feeder D’s socket number.\n• Every feeder connects to a different socket.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'A', label: 'Feeder A (Primary)', symbol: 'circle' },
        { id: 'B', label: 'Feeder B (Sensor)', symbol: 'triangle' },
        { id: 'C', label: 'Feeder C (Logic)', symbol: 'square' },
        { id: 'D', label: 'Feeder D (Ground)', symbol: 'star' },
      ],
      targets: [
        { id: 'S1', label: 'Socket 1 — Bus α' },
        { id: 'S2', label: 'Socket 2 — Bus β' },
        { id: 'S3', label: 'Socket 3 — Bus γ' },
        { id: 'S4', label: 'Socket 4 — Bus δ' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Connect Feeders A, B, C, and D to their matching sockets using the guide.',
    },
    environmentEffect: 'ENTRANCE_LIGHTS_RESTORED',
    validationRule: { type: 'MAP_EXACT', expected: { A: 'S3', B: 'S4', C: 'S1', D: 'S2' } },
  },
  {
    id: 'Q04',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Sealed Entrance',
    orderIndex: 4,
    category: 'MATHEMATICS',
    title: 'Turbine Spin-Up Sequence',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The air inside the Sealed Entrance is getting thin. TEMI restarted the backup air fan, and its speed rises in a pattern — find the next RPM value to restore fresh air.',
    evidenceAssets: [
      {
        id: 'ev-q04-log',
        title: 'Fan Speed Log',
        type: 'LOG',
        content:
          'Stage 1: 4 RPM  |  Stage 2: 9 RPM  |  Stage 3: 19 RPM  |  Stage 4: 34 RPM  |  Stage 5: 54 RPM  |  Stage 6: ?',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['4', '9', '19', '34', '54', '?'],
      unit: 'RPM',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the fan speed sequence.',
    },
    environmentEffect: 'TURBINE_STABILIZED',
    validationRule: { type: 'EXACT_NUMBER', expected: 79 },
  },
  {
    id: 'Q05',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Sealed Entrance',
    orderIndex: 5,
    category: 'PYTHON_DEBUG',
    title: 'TEMI Wakeup Script Fix (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'TEMI needs its startup Python script working before Door 01 will open, but the `if` line has errors. Fix the code so `boot_temi(100)` returns `"ONLINE"`.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Fix the Python code so boot_temi(100) runs without errors and returns "ONLINE".',
      initialCode: 'def boot_temi(power):\n    if power = 100\n        return "ONLINE"\n    return "STANDBY"',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the errors in the Python boot_temi function.',
    },
    environmentEffect: 'BULKHEAD_01_OPENED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+power\\s*==\\s*100\\s*:',
      forbiddenSubstrings: ['power = 100'],
      mustContainAll: ['def boot_temi(power):', 'return "ONLINE"'],
    },
  },

  // OBSTACLE 2 — POWER STATION (Q06–Q10)
  {
    id: 'Q06',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Power Station',
    orderIndex: 6,
    category: 'WIRING',
    title: 'High-Voltage Bus Rebalance',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Inside the Power Station, half the machines went dark during the 02:14 shutdown. Connect each power line on the left to the right machine using TEMI’s voltage chart.',
    evidenceAssets: [
      {
        id: 'ev-q06-bus',
        title: 'Power Load Ratios',
        type: 'MANUAL',
        content:
          '• Turbine Core requires MORE than 200 V.\n• Cooling Pumps draw exactly HALF the voltage of the Turbine Core.\n• Telemetry Rack requires 4× the voltage of the Security Relays.\n• Each rail powers exactly one subsystem.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'R1', label: 'Rail 1 · 240V' },
        { id: 'R2', label: 'Rail 2 · 120V' },
        { id: 'R3', label: 'Rail 3 · 48V' },
        { id: 'R4', label: 'Rail 4 · 12V' },
      ],
      targets: [
        { id: 'SEC', label: 'Security Relays' },
        { id: 'TURB', label: 'Turbine Core' },
        { id: 'TEL', label: 'Telemetry Rack' },
        { id: 'COOL', label: 'Cooling Pumps' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Match each power rail to its correct subsystem.',
    },
    environmentEffect: 'HIGH_VOLTAGE_BALANCED',
    validationRule: { type: 'MAP_EXACT', expected: { R1: 'TURB', R2: 'COOL', R3: 'TEL', R4: 'SEC' } },
  },
  {
    id: 'Q07',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Power Station',
    orderIndex: 7,
    category: 'PHYSICS',
    title: 'Series Transformer Voltage Drop',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Before TEMI can restart the Power Station transformer, you must set the safe supply voltage. Two resistors sit in series on the power line — find the total voltage V needed.',
    evidenceAssets: [
      {
        id: 'ev-q07-ohm',
        title: 'Power Formula Card',
        type: 'FORMULA',
        content: 'For resistors in series: R_total = R1 + R2, and Voltage V = I × R_total.',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'V = I × (R1 + R2)',
      readings: [
        { label: 'Series Current (I)', value: '4 A' },
        { label: 'Ballast R1 / R2', value: '6 Ω + 9 Ω' },
      ],
      unit: 'Volts',
      inputLabel: 'Required Supply Voltage (V)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the required supply voltage from the given readings.',
    },
    environmentEffect: 'VOLTAGE_CALIBRATED',
    validationRule: { type: 'EXACT_NUMBER', expected: 60 },
  },
  {
    id: 'Q08',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Power Station',
    orderIndex: 8,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Thermal Overload Isolation',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Alarms are blaring in the Power Station near Door 02 because temperatures are climbing. Carefully check units, compare every live sensor against the safe limits and cooling loop architecture below, and isolate the ROOT failing component.',
    evidenceAssets: [
      {
        id: 'ev-q08-limits',
        title: 'Safe Limits & Thermal Loop Spec',
        type: 'MANUAL',
        content:
          '• Primary Inverter: 35°C – 65°C\n• Coolant Circulation Pump: 2.0 – 2.7 L/s (feeds chilled fluid directly into the Core Chamber)\n• Bus Capacitor Bank: 49.0 – 51.0 Hz\n• Core Chamber Temp: ≤ 72°C (cooled exclusively by the Circulation Pump loop)',
      },
    ],
    interactiveConfig: {
      telemetry: [
        { label: 'Primary Inverter Temp', value: '63.5 °C' },
        { label: 'Coolant Circulation Pump', value: '72 L/min' },
        { label: 'Bus Capacitor Frequency', value: '50.4 Hz' },
        { label: 'Core Chamber Temp', value: '79.0 °C' },
      ],
      modules: [
        { id: 'INVERTER', label: 'Primary Inverter' },
        { id: 'COOLANT_PUMP', label: 'Coolant Circulation Pump' },
        { id: 'CAPACITOR', label: 'Bus Capacitor Bank' },
        { id: 'THERMOMETER', label: 'Core Chamber Sensor' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Identify the root failing module causing the Power Station overheat.',
    },
    environmentEffect: 'COOLANT_PUMP_ISOLATED',
    validationRule: { type: 'EXACT_STRING', expected: 'COOLANT_PUMP' },
  },
  {
    id: 'Q09',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Power Station',
    orderIndex: 9,
    category: 'LOGIC',
    title: 'Generator Interlock Switches',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'To send safe power toward the Security Corridor, set the four generator switches (A, B, C, D) ON or OFF so every safety rule below is true at the same time.',
    evidenceAssets: [
      {
        id: 'ev-q09-rules',
        title: 'Generator Switch Rules',
        type: 'MANUAL',
        content:
          '1. Exactly TWO switches must be ON.\n2. Exactly ONE of Breaker A or Breaker B must be ON (never both).\n3. If Breaker B is ON, then Breaker C and Breaker D must BOTH be OFF.\n4. Breaker D can only be ON if Breaker B is ON.',
      },
    ],
    interactiveConfig: {
      mode: 'TOGGLE_SWITCHES',
      ruleDescription: 'Set A, B, C, and D so every rule above is true at the same time.',
      switches: [
        { id: 'A', label: 'Breaker A' },
        { id: 'B', label: 'Breaker B' },
        { id: 'C', label: 'Breaker C' },
        { id: 'D', label: 'Breaker D' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Toggle Breakers A, B, C, and D to satisfy all four generator safety rules.',
    },
    environmentEffect: 'GENERATOR_INTERLOCKS_SET',
    validationRule: {
      type: 'ANY_OF_MAPS',
      expectedList: [{ A: true, B: false, C: true, D: false }],
    },
  },
  {
    id: 'Q10',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Power Station',
    orderIndex: 10,
    category: 'MATHEMATICS',
    title: 'Capacitor Harmonic Charge',
    difficulty: 'MEDIUM',
    estimatedSeconds: 40,
    instructions:
      'Door 02 needs one final charge reading from the battery banks before it will unlock. Study the pattern in TEMI’s log below and enter the next number.',
    evidenceAssets: [
      {
        id: 'ev-q10-cap',
        title: 'Capacitor Telemetry Strip',
        type: 'LOG',
        content: 'Bank Readings (kJ): 3 → 7 → 15 → 31 → 63 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['3', '7', '15', '31', '63', '?'],
      unit: 'kJ',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the capacitor charge pattern.',
    },
    environmentEffect: 'BULKHEAD_02_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 127 },
  },

  // OBSTACLE 3 — SECURITY CORRIDOR (Q11–Q15)
  {
    id: 'Q11',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Security Corridor',
    orderIndex: 11,
    category: 'LOGIC',
    title: 'Corridor Relay Startup Order',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'You reached the Security Corridor, where red laser gates block the hall. Put the five relays in order from Step 1 (first) to Step 5 (last) using the rules below so TEMI can safely power them down.',
    evidenceAssets: [
      {
        id: 'ev-q11-deps',
        title: 'Relay Order Rules',
        type: 'MANUAL',
        content:
          '• Relay BETA comes immediately before Relay DELTA.\n• Relay GAMMA is positioned immediately between Relay ALPHA and Relay BETA.\n• Relay ALPHA runs before Relay GAMMA.\n• Relay EPSILON runs after Relay DELTA.',
      },
    ],
    interactiveConfig: {
      mode: 'SEQUENCE_ORDER',
      slotLabels: ['Step 1', 'Step 2', 'Step 3', 'Step 4', 'Step 5'],
      items: [
        { id: 'DELTA', label: 'Relay DELTA — Optical Grid' },
        { id: 'EPSILON', label: 'Relay EPSILON — Lock Release' },
        { id: 'GAMMA', label: 'Relay GAMMA — Surge Filter' },
        { id: 'ALPHA', label: 'Relay ALPHA — Master Bus' },
        { id: 'BETA', label: 'Relay BETA — Phase Driver' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Place the five corridor relays in the right startup order.',
    },
    environmentEffect: 'CORRIDOR_RELAYS_SYNCHRONIZED',
    validationRule: { type: 'ORDERED_LIST', expected: ['ALPHA', 'GAMMA', 'BETA', 'DELTA', 'EPSILON'] },
  },
  {
    id: 'Q12',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Security Corridor',
    orderIndex: 12,
    category: 'LOCK_AND_KEY',
    title: 'Dual-Cipher Bulkhead Keypad',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'The Security Corridor keypad scrambled its PIN during the lockdown. Use the shift card TEMI found on the wall to decode the 4-digit PIN and type it in.',
    evidenceAssets: [
      {
        id: 'ev-q12-cipher',
        title: 'Door PIN Rule Card',
        type: 'RECORD',
        content:
          'Intercepted Raw Code: 7153\nStep 1: Reverse the 4 digits.\nStep 2: Add +1 to the 1st and 3rd digits, and add +2 to the 2nd and 4th digits.',
      },
    ],
    interactiveConfig: {
      mode: 'KEYPAD',
      digits: 4,
      prompt: 'Enter 4-Digit Shifted Override PIN',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Decode the 4-digit corridor override PIN using the shift card.',
    },
    environmentEffect: 'SECURITY_KEYPAD_CLEARED',
    validationRule: { type: 'EXACT_STRING', expected: '4729' },
  },
  {
    id: 'Q13',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Security Corridor',
    orderIndex: 13,
    category: 'MEMORY',
    title: 'Optical Security Glyph Matrix',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The corridor’s optical scanner checks if a real human operator is present. Watch the 6 symbols flash for 5 seconds, then click them in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 5,
      sequenceLength: 6,
      previewSequence: ['CIRCLE', 'TRIANGLE', 'STAR', 'SQUARE', 'CIRCLE', 'STAR'],
      palette: [
        { id: 'CIRCLE', label: 'Circle' },
        { id: 'STAR', label: 'Star' },
        { id: 'SQUARE', label: 'Square' },
        { id: 'TRIANGLE', label: 'Triangle' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 6-symbol security glyph sequence.',
    },
    environmentEffect: 'OPTICAL_SCANNER_BYPASSED',
    validationRule: {
      type: 'ORDERED_LIST',
      expected: ['CIRCLE', 'TRIANGLE', 'STAR', 'SQUARE', 'CIRCLE', 'STAR'],
    },
  },
  {
    id: 'Q14',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Security Corridor',
    orderIndex: 14,
    category: 'PYTHON_DEBUG',
    title: 'Corridor Sensor Loop Trace (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'TEMI found a small Python script guarding the corridor sensor gate. Read the code carefully and type the exact number it prints to pass the check.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace the Python code and enter the exact number printed at the end.',
      initialCode: 'total = 0\nfor i in range(1, 7):\n    if i % 2 == 0:\n        total += i\nprint(total)',
      inputLabel: 'Printed Output',
      placeholder: 'Enter integer output',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python loop and enter the printed integer.',
    },
    environmentEffect: 'SENSOR_LOOP_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 12 },
  },
  {
    id: 'Q15',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Security Corridor',
    orderIndex: 15,
    category: 'DETECTIVE',
    title: 'Security Shift Breach Audit',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The only physical route to reach the Elevator Bay is: Entrance → Power Station → Corridor → Elevator Bay. Trace every badge through the chronological swipe log below and identify which badge entered the Elevator Bay without completing that route.',
    evidenceAssets: [
      {
        id: 'ev-q15-log',
        title: 'Sector 01 Door Swipe Log (02:01 – 02:13)',
        type: 'LOG',
        content:
          '02:01 · #104 (R. Nair) — Entrance IN\n02:02 · #219 (Dr. M. Sen) — Entrance IN\n02:03 · #104 (R. Nair) — Power Station IN\n02:04 · #219 (Dr. M. Sen) — Power Station IN\n02:05 · #307 (K. Rao) — Entrance IN\n02:06 · #104 (R. Nair) — Corridor IN\n02:07 · #307 (K. Rao) — Power Station IN\n02:08 · #219 (Dr. M. Sen) — Corridor IN\n02:09 · #307 (K. Rao) — Corridor IN\n02:10 · #104 (R. Nair) — Elevator Bay IN\n02:11 · #219 (Dr. M. Sen) — Elevator Bay IN\n02:12 · #307 (K. Rao) — Corridor OUT\n02:13 · #000 (System Relay Tag) — Elevator Bay IN',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which badge entered the Elevator Bay without passing through the mandatory prior rooms?',
      options: [
        { id: 'B104', label: 'Badge #104 — R. Nair' },
        { id: 'B219', label: 'Badge #219 — Dr. M. Sen' },
        { id: 'B307', label: 'Badge #307 — K. Rao' },
        { id: 'B000', label: 'Badge #000 — System Relay Tag' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Select the badge that entered Elevator Bay without prior corridor swipes.',
    },
    environmentEffect: 'BULKHEAD_03_OPENED',
    validationRule: { type: 'EXACT_STRING', expected: 'B000' },
    evidenceReward: {
      itemKey: 'ev_ghost_badge_000',
      title: 'Ghost Badge #000 Anomaly',
      category: 'LOG',
      content: 'At 02:13, an unregistered Badge #000 materialized directly inside Engineering Elevator Bay.',
    },
  },

  // OBSTACLE 4 — ELEVATOR BAY (Q16–Q20)
  {
    id: 'Q16',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Elevator Bay',
    orderIndex: 16,
    category: 'MAZE',
    title: 'Maintenance Duct Telemetry Route',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The elevator hatch is jammed from inside the air duct. Guide TEMI’s tiny repair probe from Start (S) to Goal (G) without touching blocked tiles (#).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S.#..', '.#..#', '....#', '###..', '...#G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Guide the repair probe from S to G across the 5x5 duct grid.',
    },
    environmentEffect: 'DUCT_ROUTE_CLEARED',
    validationRule: {
      type: 'MAZE_GRID',
      grid: ['S.#..', '.#..#', '....#', '###..', '...#G'],
    },
  },
  {
    id: 'Q17',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Elevator Bay',
    orderIndex: 17,
    category: 'WIRING',
    title: 'Elevator Drive Phase Coupling',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The Sector 01 lift motor was unplugged when the lockdown began. Connect each wire on the left to its matching terminal using TEMI’s hoist chart.',
    evidenceAssets: [
      {
        id: 'ev-q17-spec',
        title: 'Hoist Motor Coupling Rules',
        type: 'MANUAL',
        content:
          '• Phase W connects to the lowest-numbered terminal.\n• Phase V connects to an even-numbered terminal, but NOT Terminal 4.\n• Brake Sense connects to an odd-numbered terminal.\n• Phase U connects to a terminal higher than Brake Sense.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'U', label: 'Phase U' },
        { id: 'V', label: 'Phase V' },
        { id: 'W', label: 'Phase W' },
        { id: 'BRK', label: 'Brake Sense' },
      ],
      targets: [
        { id: 'T1', label: 'Terminal 1' },
        { id: 'T2', label: 'Terminal 2' },
        { id: 'T3', label: 'Terminal 3' },
        { id: 'T4', label: 'Terminal 4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Match each elevator motor phase to its terminal using the spec.',
    },
    environmentEffect: 'ELEVATOR_MOTOR_COUPLED',
    validationRule: { type: 'MAP_EXACT', expected: { U: 'T4', V: 'T2', W: 'T1', BRK: 'T3' } },
  },
  {
    id: 'Q18',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Elevator Bay',
    orderIndex: 18,
    category: 'PHYSICS',
    title: 'Counterweight Net Acceleration',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'TEMI must verify the elevator counterweight before we ride down to Sector 02. Calculate the counterweight’s net acceleration (in m/s²) using the readings below.',
    evidenceAssets: [
      {
        id: 'ev-q18-newton',
        title: 'Elevator Mechanics Sheet',
        type: 'FORMULA',
        content: 'Net Force F_net = F_applied − F_friction, and Acceleration a = F_net / m.',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'a = (F_applied − F_friction) / m',
      readings: [
        { label: 'Applied / Friction Force', value: '140 N / 40 N' },
        { label: 'Counterweight Mass (m)', value: '25,000 g' },
      ],
      unit: 'm/s²',
      inputLabel: 'Net Acceleration (a)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the counterweight net acceleration from the given force and mass.',
    },
    environmentEffect: 'COUNTERWEIGHT_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 4 },
  },
  {
    id: 'Q19',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Elevator Bay',
    orderIndex: 19,
    category: 'PYTHON_DEBUG',
    title: 'Elevator Brake Safety Logic (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI warns that the elevator’s Python brake script is unsafe because it opens the door when only one check is True. Fix the condition so the door opens ONLY when BOTH `stopped` and `aligned` are True.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Update the Python condition so both stopped and aligned must be True.',
      initialCode: 'def can_open_door(stopped, aligned):\n    if stopped or aligned:\n        return True\n    return False',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the Python safety condition in can_open_door.',
    },
    environmentEffect: 'BRAKE_SCRIPT_PATCHED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+stopped\\s+and\\s+aligned\\s*:',
      forbiddenSubstrings: ['stopped or aligned'],
      mustContainAll: ['def can_open_door(stopped, aligned):', 'return True'],
    },
  },
  {
    id: 'Q20',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Elevator Bay',
    orderIndex: 20,
    category: 'LOCK_AND_KEY',
    title: 'Sector 01 Elevator Override Keypad',
    difficulty: 'HARD',
    estimatedSeconds: 60,
    instructions:
      'This is the final lock blocking our escape from Sector 01. Use the four facility clues below to build the 4-digit lift code, unlock the elevator to Sector 02, and collect Protocol Fragment I.',
    evidenceAssets: [
      {
        id: 'ev-q20-placard',
        title: 'Elevator Code Clues',
        type: 'RECORD',
        content:
          '• Digit 1: Count of even integers strictly between 1 and 10.\n• Digit 2: Protocol Fragment I engraved inside the lift shaft: 2.\n• Digit 3: Net acceleration (m/s²) of a 25 kg counterweight under 140 N lift and 40 N friction.\n• Digit 4: Product of Digit 1 and Digit 2.',
      },
    ],
    interactiveConfig: {
      mode: 'KEYPAD',
      digits: 4,
      prompt: 'Enter Sector 01 Descent Override Code',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Build the 4-digit Sector 01 elevator code from the four clues.',
    },
    environmentEffect: 'SECTOR_01_ELEVATOR_UNLOCKED',
    validationRule: { type: 'EXACT_STRING', expected: '4248' },
    evidenceReward: {
      itemKey: 'ev_protocol_clue_1',
      title: 'Project Zero Protocol Fragment I',
      category: 'PROTOCOL_CLUE',
      content: 'Engraved inside Sector 01 Elevator Shaft — Section 1 Code: 2',
    },
  },
];
