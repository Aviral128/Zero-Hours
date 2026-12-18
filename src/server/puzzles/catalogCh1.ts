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
    title: 'Missing Player Access Card',
    difficulty: 'EASY',
    estimatedSeconds: 25,
    instructions:
      'You and TEMI woke up in the locked Engineering Wing after the 02:14 alarm. Check all three desks below and collect the ONLY valid access card that passes every rule.',
    evidenceAssets: [
      {
        id: 'ev-q01-dir',
        title: 'Access Card Rules',
        type: 'DIRECTORY',
        content:
          'To work on the main console, the player card must pass ALL THREE checks:\n1. Its card number must be an ODD number.\n2. It must have been issued AFTER 01:30.\n3. The desk must also have an optical tool (like a lens or stylus) on it.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 'desk_a',
          label: 'Desk A',
          subtitle: 'North Corner',
          compartments: [
            { id: 'desk_a_top', label: 'Top Tray', item: 'Thermal grease tube' },
            { id: 'desk_a_tray', label: 'Bottom Drawer', item: 'Player Card #E-15 (Issued 01:45)', collectId: 'CARD_DESK_A' },
          ],
        },
        {
          id: 'desk_b',
          label: 'Desk B',
          subtitle: 'Center Spot',
          compartments: [
            { id: 'desk_b_top', label: 'Screen Stand', item: 'Damaged optical stylus' },
            { id: 'desk_b_tray', label: 'Side Tray', item: 'Player Card #E-09 (Issued 01:55)', collectId: 'CARD_DESK_B' },
          ],
        },
        {
          id: 'desk_c',
          label: 'Desk C',
          subtitle: 'South Corner',
          compartments: [
            { id: 'desk_c_top', label: 'Tool Rack', item: 'Optical alignment lens' },
            { id: 'desk_c_tray', label: 'Spare Drawer', item: 'Player Card #E-12 (Issued 02:05)', collectId: 'CARD_DESK_C' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Check Desk A, Desk B, and Desk C and collect the valid player access card.',
    },
    environmentEffect: 'OPERATOR_CARD_RECOVERED',
    validationRule: { type: 'EXACT_STRING', expected: 'CARD_DESK_B' },
    evidenceReward: {
      itemKey: 'ev_card_desk_b',
      title: 'Player Access Card (#E-09)',
      category: 'ITEM',
      content: 'Found at Desk B in Engineering Wing. Opens Sector 01 diagnostic consoles.',
    },
  },
  {
    id: 'Q02',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Sealed Entrance',
    orderIndex: 2,
    category: 'LOCK_AND_KEY',
    title: 'Door 01 Shape Lock',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'The 02:14 lockdown jammed Door 01, so normal keys will not open it. Read Door 01’s shape rules below and pick the ONLY shape token that unlocks the door.',
    evidenceAssets: [
      {
        id: 'ev-q02-spec',
        title: 'Door 01 Shape Rules',
        type: 'MANUAL',
        content:
          'Rule 1: Any shape with a 90° right angle keeps the door locked.\nRule 2: Any triangle (a 3-sided shape whose angles add up to 180°) sets off an alarm.\nRule 3: Shapes with sharp pointed tips (stars) only work in Sector 05.',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_TOKEN',
      prompt: 'Pick & Insert Door 01 Shape Token',
      tokens: [
        { id: 'TRIANGLE', label: 'Triangle Token', shape: 'triangle' },
        { id: 'SQUARE', label: 'Square Token', shape: 'square' },
        { id: 'CIRCLE', label: 'Circle Ring Token', shape: 'circle' },
        { id: 'STAR', label: 'Star Token', shape: 'star' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Read the Door 01 shape rules and pick the matching shape.',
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
    title: 'Entrance Wire Repair',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The power surge knocked out the entrance lights and TEMI’s charger. Use the clues below to connect each wire on the left to its matching socket on the right.',
    evidenceAssets: [
      {
        id: 'ev-q03-wire',
        title: 'Wiring Clues',
        type: 'DIAGRAM',
        content:
          '• Wire A connects to Socket 3.\n• Wire C connects to an odd-numbered socket lower than Wire A’s socket.\n• Wire B connects to a socket number that is DOUBLE Wire D’s socket number.\n• Every wire connects to a different socket.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'A', label: 'Wire A (Main)', symbol: 'circle' },
        { id: 'B', label: 'Wire B (Sensor)', symbol: 'triangle' },
        { id: 'C', label: 'Wire C (Control)', symbol: 'square' },
        { id: 'D', label: 'Wire D (Ground)', symbol: 'star' },
      ],
      targets: [
        { id: 'S1', label: 'Socket 1' },
        { id: 'S2', label: 'Socket 2' },
        { id: 'S3', label: 'Socket 3' },
        { id: 'S4', label: 'Socket 4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Connect Wires A, B, C, and D to their matching sockets using the clues.',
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
    title: 'Air Fan Speed Pattern',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The air in the Sealed Entrance is getting stuffy. TEMI restarted the backup air fan, and its speed rises in a pattern — find the next RPM number to bring back fresh air.',
    evidenceAssets: [
      {
        id: 'ev-q04-log',
        title: 'Fan Speed Log',
        type: 'LOG',
        content:
          'Step 1: 7 RPM  |  Step 2: 14 RPM  |  Step 3: 28 RPM  |  Step 4: 49 RPM  |  Step 5: 77 RPM  |  Step 6: ?',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['7', '14', '28', '49', '77', '?'],
      unit: 'RPM',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the fan speed sequence.',
    },
    environmentEffect: 'TURBINE_STABILIZED',
    validationRule: { type: 'EXACT_NUMBER', expected: 112 },
  },
  {
    id: 'Q05',
    chapterNumber: 1,
    obstacleNumber: 1,
    obstacleTitle: 'Sealed Entrance',
    orderIndex: 5,
    category: 'PYTHON_DEBUG',
    title: 'TEMI Wakeup Check (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'TEMI’s startup script uses a single `=` instead of `==` inside the `if` check. Fix it so Python checks whether `power` equals `100` and prints `"ONLINE"`.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Change `=` to `==` on the `if` line so the code checks if power equals 100.',
      initialCode: 'power = 100\nif power = 100:\n    print("ONLINE")',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the equals check in the Python if statement.',
    },
    environmentEffect: 'BULKHEAD_01_OPENED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+power\\s*==\\s*100\\s*:',
      forbiddenSubstrings: ['if power = 100'],
      mustContainAll: ['print("ONLINE")'],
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
    title: 'Power Line Matching',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Half the machines in the Power Station went dark during the 02:14 shutdown. Follow TEMI’s voltage clues below to connect each power line on the left to the right machine.',
    evidenceAssets: [
      {
        id: 'ev-q06-bus',
        title: 'Power Line Clues',
        type: 'MANUAL',
        content:
          '• Turbine Core needs MORE than 200 V.\n• Cooling Pumps use HALF the voltage of the Turbine Core.\n• Telemetry Rack needs 4× (four times) the voltage of the Security Relays.\n• Each power line connects to one machine.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'R1', label: 'Line 1 · 240V' },
        { id: 'R2', label: 'Line 2 · 120V' },
        { id: 'R3', label: 'Line 3 · 48V' },
        { id: 'R4', label: 'Line 4 · 12V' },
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
      screenReaderSummary: 'Match each power line to its correct machine.',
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
    title: 'Total Circuit Voltage',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Before TEMI can turn the Power Station back on, it needs the right supply voltage. Three resistors are wired one after another in a row (in series) — calculate the total voltage V needed.',
    evidenceAssets: [
      {
        id: 'ev-q07-ohm',
        title: 'Voltage Formula',
        type: 'FORMULA',
        content: 'For resistors in one line (series): R_total = R1 + R2 + R3, and Voltage V = I × R_total.',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'V = I × (R1 + R2 + R3)',
      readings: [
        { label: 'Current (I)', value: '5 A' },
        { label: 'Resistors R1 / R2 / R3', value: '4 Ω + 7 Ω + 8 Ω' },
      ],
      unit: 'Volts',
      inputLabel: 'Required Voltage (V)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the required voltage from the given current and resistors.',
    },
    environmentEffect: 'VOLTAGE_CALIBRATED',
    validationRule: { type: 'EXACT_NUMBER', expected: 95 },
  },
  {
    id: 'Q08',
    chapterNumber: 1,
    obstacleNumber: 2,
    obstacleTitle: 'Power Station',
    orderIndex: 8,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Find the Broken Part',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Alarms are blaring near Door 02 because temperatures are climbing! Watch the units carefully (remember 1 min = 60 s), compare every live reading with the safe limits below, and pick the ONE broken part causing the problem.',
    evidenceAssets: [
      {
        id: 'ev-q08-limits',
        title: 'Safe Limits & Cooling Design',
        type: 'MANUAL',
        content:
          '• Primary Inverter: 35°C – 65°C\n• Coolant Circulation Pump: 2.0 – 2.7 L/s (1 min = 60 s; pumps cold liquid into the Core Chamber)\n• Bus Capacitor Bank: 49.0 – 51.0 Hz\n• Core Chamber Temp: ≤ 72°C (cooled only by the Circulation Pump)',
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
      screenReaderSummary: 'Find the single broken part causing the Power Station overheat.',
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
    title: 'Generator Switch Puzzle',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'To send safe power toward the Security Corridor, flip the four switches (A, B, C, D) ON or OFF so every rule below is true at the same time.',
    evidenceAssets: [
      {
        id: 'ev-q09-rules',
        title: 'Generator Switch Rules',
        type: 'MANUAL',
        content:
          '1. Exactly TWO switches must be ON.\n2. Exactly ONE of Switch A or Switch B must be ON (never both).\n3. If Switch B is ON, then Switch C and Switch D must BOTH be OFF.\n4. Switch D can ONLY be ON if Switch B is ON.',
      },
    ],
    interactiveConfig: {
      mode: 'TOGGLE_SWITCHES',
      ruleDescription: 'Set A, B, C, and D so all four rules above are true at the same time.',
      switches: [
        { id: 'A', label: 'Switch A' },
        { id: 'B', label: 'Switch B' },
        { id: 'C', label: 'Switch C' },
        { id: 'D', label: 'Switch D' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Flip Switches A, B, C, and D to follow all four generator rules.',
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
    title: 'Battery Charge Pattern',
    difficulty: 'MEDIUM',
    estimatedSeconds: 40,
    instructions:
      'Door 02 needs one more reading from the battery bank before it opens. Study the number pattern in TEMI’s log below and type the next number.',
    evidenceAssets: [
      {
        id: 'ev-q10-cap',
        title: 'Battery Charge Strip',
        type: 'LOG',
        content: 'Bank Readings (kJ): 2 → 7 → 17 → 37 → 77 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['2', '7', '17', '37', '77', '?'],
      unit: 'kJ',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the battery charge pattern.',
    },
    environmentEffect: 'BULKHEAD_02_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 157 },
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
      'Laser beams are blocking the Security Corridor. Put the five relays in order from Step 1 (first) to Step 5 (last) using the clues below so TEMI can safely power them down.',
    evidenceAssets: [
      {
        id: 'ev-q11-deps',
        title: 'Relay Order Clues',
        type: 'MANUAL',
        content:
          '• Relay BETA comes right before Relay DELTA.\n• Relay GAMMA sits right between Relay ALPHA and Relay BETA.\n• Relay ALPHA runs before Relay GAMMA.\n• Relay EPSILON runs after Relay DELTA.',
      },
    ],
    interactiveConfig: {
      mode: 'SEQUENCE_ORDER',
      slotLabels: ['Step 1', 'Step 2', 'Step 3', 'Step 4', 'Step 5'],
      items: [
        { id: 'DELTA', label: 'Relay DELTA — Laser Grid' },
        { id: 'EPSILON', label: 'Relay EPSILON — Door Release' },
        { id: 'GAMMA', label: 'Relay GAMMA — Surge Filter' },
        { id: 'ALPHA', label: 'Relay ALPHA — Main Line' },
        { id: 'BETA', label: 'Relay BETA — Phase Driver' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Put the five corridor relays in the right order from Step 1 to Step 5.',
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
    title: 'Scrambled Door Keypad',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'The Security Corridor keypad scrambled its PIN during the lockdown. Follow the two steps on TEMI’s note below to decode the 4-digit PIN and type it in.',
    evidenceAssets: [
      {
        id: 'ev-q12-cipher',
        title: 'Door PIN Rule Card',
        type: 'RECORD',
        content:
          'Scrambled Code: 7153\nStep 1: Reverse the order of the 4 digits.\nStep 2: Add +1 to the 1st and 3rd digits, and add +2 to the 2nd and 4th digits.',
      },
    ],
    interactiveConfig: {
      mode: 'KEYPAD',
      digits: 4,
      prompt: 'Enter 4-Digit Door PIN',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Decode the 4-digit corridor PIN using the two-step rule.',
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
    title: 'Shape Scanner Memory Test',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The corridor’s scanner checks if a real player is standing here. Watch the 6 shapes flash for 4.5 seconds, then click them in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 4.5,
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
      screenReaderSummary: 'Watch and repeat the 6-shape memory sequence.',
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
    title: 'Corridor Math Script (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'TEMI found a short Python script guarding the corridor sensor. Read the three lines carefully and type the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Work out the math in Python and enter the exact number printed.',
      initialCode: 'a = 6\nb = 9\nprint(a * 2 + b)',
      inputLabel: 'Printed Output',
      placeholder: 'Enter whole number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Read the Python math code and enter the printed number.',
    },
    environmentEffect: 'SENSOR_LOOP_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 21 },
  },
  {
    id: 'Q15',
    chapterNumber: 1,
    obstacleNumber: 3,
    obstacleTitle: 'Security Corridor',
    orderIndex: 15,
    category: 'DETECTIVE',
    title: 'Find the Sneaky Badge',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The ONLY walking path to the Elevator Bay is: Entrance → Power Station → Corridor → Elevator Bay. Check the door log in time order below and find which badge entered the Elevator Bay without scanning through the rooms before it.',
    evidenceAssets: [
      {
        id: 'ev-q15-log',
        title: 'Sector 01 Door Log (02:01 – 02:13)',
        type: 'LOG',
        content:
          '02:01 · #104 (R. Nair) — Entrance IN\n02:02 · #219 (Dr. M. Sen) — Entrance IN\n02:03 · #104 (R. Nair) — Power Station IN\n02:04 · #219 (Dr. M. Sen) — Power Station IN\n02:05 · #307 (K. Rao) — Entrance IN\n02:06 · #104 (R. Nair) — Corridor IN\n02:07 · #307 (K. Rao) — Power Station IN\n02:08 · #219 (Dr. M. Sen) — Corridor IN\n02:09 · #307 (K. Rao) — Corridor IN\n02:10 · #104 (R. Nair) — Elevator Bay IN\n02:11 · #219 (Dr. M. Sen) — Elevator Bay IN\n02:12 · #307 (K. Rao) — Corridor OUT\n02:13 · #000 (System Relay Tag) — Elevator Bay IN',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which badge entered the Elevator Bay without scanning through the rooms before it?',
      options: [
        { id: 'B104', label: 'Badge #104 — R. Nair' },
        { id: 'B219', label: 'Badge #219 — Dr. M. Sen' },
        { id: 'B307', label: 'Badge #307 — K. Rao' },
        { id: 'B000', label: 'Badge #000 — System Relay Tag' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Pick the badge that entered Elevator Bay without scanning through the earlier rooms.',
    },
    environmentEffect: 'BULKHEAD_03_OPENED',
    validationRule: { type: 'EXACT_STRING', expected: 'B000' },
    evidenceReward: {
      itemKey: 'ev_ghost_badge_000',
      title: 'Ghost Badge #000 Clue',
      category: 'LOG',
      content: 'At 02:13, an unregistered Badge #000 appeared straight inside the Engineering Elevator Bay.',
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
    title: 'Air Duct Repair Maze',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The elevator hatch is stuck from inside the air duct. Guide TEMI’s tiny repair robot from Start (S) to Goal (G) without hitting any blocked walls (#).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S.#..', '.#..#', '....#', '###..', '...#G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Guide the repair robot from S to G across the 5x5 maze.',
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
    title: 'Elevator Motor Wire Match',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The Sector 01 elevator motor was unplugged when the lockdown began. Connect each wire on the left to its matching terminal on the right using TEMI’s guide below.',
    evidenceAssets: [
      {
        id: 'ev-q17-spec',
        title: 'Motor Wiring Rules',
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
      screenReaderSummary: 'Connect each elevator wire to its matching terminal using the rules.',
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
    title: 'Elevator Weight Acceleration',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'TEMI needs to check the elevator counterweight before riding down to Sector 02. Calculate its acceleration (in m/s²) using the readings below.',
    evidenceAssets: [
      {
        id: 'ev-q18-newton',
        title: 'Force & Motion Formula',
        type: 'FORMULA',
        content: 'Net Force F_net = F_applied − F_friction, and Acceleration a = F_net / m (in kg; 1 kg = 1,000 g).',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'a = (F_applied − F_friction) / m',
      readings: [
        { label: 'Push / Friction Force', value: '220 N / 40 N' },
        { label: 'Weight Mass (m)', value: '30,000 g' },
      ],
      unit: 'm/s²',
      inputLabel: 'Acceleration (a)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the elevator weight acceleration from the given force and mass.',
    },
    environmentEffect: 'COUNTERWEIGHT_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 6 },
  },
  {
    id: 'Q19',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Elevator Bay',
    orderIndex: 19,
    category: 'PYTHON_DEBUG',
    title: 'Elevator Door Logic Fix (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'The elevator door should open ONLY when BOTH `stopped` and `aligned` are True. Change `or` to `and` on the `if` line.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Change `or` to `and` so both stopped and aligned must be True.',
      initialCode: 'stopped = True\naligned = True\nif stopped or aligned:\n    print("OPEN")',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Replace or with and in the Python if statement.',
    },
    environmentEffect: 'BRAKE_SCRIPT_PATCHED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+stopped\\s+and\\s+aligned\\s*:',
      forbiddenSubstrings: ['stopped or aligned'],
      mustContainAll: ['print("OPEN")'],
    },
  },
  {
    id: 'Q20',
    chapterNumber: 1,
    obstacleNumber: 4,
    obstacleTitle: 'Elevator Bay',
    orderIndex: 20,
    category: 'LOCK_AND_KEY',
    title: 'Sector 01 Elevator Keypad',
    difficulty: 'HARD',
    estimatedSeconds: 60,
    instructions:
      'This is the last lock blocking your way out of Sector 01. Solve the four clues below to get the 4-digit code, unlock the elevator to Sector 02, and save Protocol Fragment I.',
    evidenceAssets: [
      {
        id: 'ev-q20-placard',
        title: 'Elevator Code Clues',
        type: 'RECORD',
        content:
          '• Digit 1: How many even whole numbers are strictly between 1 and 10 (do not count 1 or 10)?\n• Digit 2: Protocol Fragment I carved inside the elevator shaft: 2.\n• Digit 3: Acceleration (in m/s²) of a 30 kg weight with 220 N push force and 40 N friction.\n• Digit 4: Multiply Digit 1 and Digit 2.',
      },
    ],
    interactiveConfig: {
      mode: 'KEYPAD',
      digits: 4,
      prompt: 'Enter Sector 01 Elevator Code',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Solve the four clues to build the 4-digit elevator code.',
    },
    environmentEffect: 'SECTOR_01_ELEVATOR_UNLOCKED',
    validationRule: { type: 'EXACT_STRING', expected: '4268' },
    evidenceReward: {
      itemKey: 'ev_protocol_clue_1',
      title: 'Project Zero Protocol Fragment I',
      category: 'PROTOCOL_CLUE',
      content: 'Found inside Sector 01 Elevator Shaft — Section 1 Code: 2',
    },
  },
];
