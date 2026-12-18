import { PYTHON_SYNTAX_REFERENCE, type ServerChallengeDef } from './catalogShared.ts';

export const CHAPTER_2_CHALLENGES: ServerChallengeDef[] = [
  // OBSTACLE 5 — COMMUNICATIONS OFFICE (Q21–Q25)
  {
    id: 'Q21',
    chapterNumber: 2,
    obstacleNumber: 5,
    obstacleTitle: 'Communications Office',
    orderIndex: 21,
    category: 'HIDDEN_OBJECT',
    title: 'ECHO Radio Cartridge',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'You arrived in the Communications Lab after hearing ECHO’s broadcast on Band-7. Read the band rules below, check all three cabinets, and collect the Band-7 cartridge.',
    evidenceAssets: [
      {
        id: 'ev-q21-cab',
        title: 'Radio Band Rules',
        type: 'DIRECTORY',
        content:
          '• Band-2: 300 – 450 MHz\n• Band-4: 451 – 650 MHz\n• Band-7: 700 – 800 MHz\nNote: Band-7 cartridges are kept in the same cabinet as the signal attenuator plug.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 'cab_alpha',
          label: 'Cabinet Alpha',
          subtitle: 'Rack 01',
          compartments: [
            { id: 'ca_1', label: 'Upper Shelf', item: 'Weather chart reel' },
            { id: 'ca_2', label: 'Lower Drawer', item: 'Data Cartridge #R-204 (360 MHz)', collectId: 'TAPE_BAND2' },
          ],
        },
        {
          id: 'cab_beta',
          label: 'Cabinet Beta',
          subtitle: 'Rack 02',
          compartments: [
            { id: 'cb_1', label: 'Upper Shelf', item: 'Damaged headset jack' },
            { id: 'cb_2', label: 'Lower Drawer', item: 'Data Cartridge #R-418 (720 MHz)', collectId: 'TAPE_BAND4' },
          ],
        },
        {
          id: 'cab_gamma',
          label: 'Cabinet Gamma',
          subtitle: 'Rack 03',
          compartments: [
            { id: 'cg_1', label: 'Upper Shelf', item: 'Signal attenuator plug' },
            { id: 'cg_2', label: 'Lower Drawer', item: 'Data Cartridge #R-715 (745 MHz)', collectId: 'TAPE_BAND7' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Check Cabinets Alpha, Beta, and Gamma to collect the Band-7 cartridge.',
    },
    environmentEffect: 'INTERCEPT_CARTRIDGE_RECOVERED',
    validationRule: { type: 'EXACT_STRING', expected: 'TAPE_BAND7' },
  },
  {
    id: 'Q22',
    chapterNumber: 2,
    obstacleNumber: 5,
    obstacleTitle: 'Communications Office',
    orderIndex: 22,
    category: 'DETECTIVE',
    title: 'Find the Real Radio Signal',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'ECHO hid three fake radio packets on the Band-7 tape. A packet is real ONLY if the sum of its 3 frequency digits equals its Checksum AND the frequency is an ODD number. Enter the real 3-digit frequency (in MHz).',
    evidenceAssets: [
      {
        id: 'ev-q22-hdr',
        title: 'Radio Packet Table',
        type: 'LOG',
        content:
          'PKT-01 | Freq: 412 MHz | Checksum: 09 | Hop: A\nPKT-02 | Freq: 584 MHz | Checksum: 17 | Hop: B\nPKT-03 | Freq: 745 MHz | Checksum: 16 | Hop: C\nPKT-04 | Freq: 619 MHz | Checksum: 18 | Hop: D',
      },
    ],
    interactiveConfig: {
      mode: 'TEXT_INPUT',
      inputLabel: 'Real Frequency (MHz)',
      placeholder: 'Enter 3-digit number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find and enter the frequency of the packet that passes both checks.',
    },
    environmentEffect: 'CARRIER_FREQUENCY_LOGGED',
    validationRule: { type: 'EXACT_NUMBER', expected: 745 },
  },
  {
    id: 'Q23',
    chapterNumber: 2,
    obstacleNumber: 5,
    obstacleTitle: 'Communications Office',
    orderIndex: 23,
    category: 'DETECTIVE',
    title: 'Who Stayed Inside the Lab?',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'TEMI wants to know who sent the distress signal from Vault-02. Follow each person’s IN and OUT scans below to find who was still inside the Communications Lab when the doors locked at 02:14.',
    evidenceAssets: [
      {
        id: 'ev-q23-occ',
        title: 'Sector 02 Door Log (01:30 – 02:14)',
        type: 'RECORD',
        content:
          '01:32 · A. Mehta — IN\n01:40 · S. Kapoor — IN\n01:45 · V. Iyer — IN\n01:52 · Dr. M. Sen — IN\n01:55 · V. Iyer — OUT\n01:58 · A. Mehta — OUT\n02:00 · V. Iyer — IN\n02:01 · S. Kapoor — OUT\n02:03 · Dr. M. Sen — OUT\n02:04 · A. Mehta — IN\n02:08 · Dr. M. Sen — IN\n02:10 · V. Iyer — OUT\n02:11 · S. Kapoor — IN\n02:12 · A. Mehta — OUT\n02:13 · S. Kapoor — OUT',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Who was still inside the Communications Lab when the doors locked at 02:14?',
      options: [
        { id: 'MEHTA', label: 'A. Mehta' },
        { id: 'KAPOOR', label: 'S. Kapoor' },
        { id: 'MIRA', label: 'Dr. Mira Sen' },
        { id: 'IYER', label: 'V. Iyer' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Check the IN and OUT times and choose who stayed inside at 02:14.',
    },
    environmentEffect: 'OCCUPANCY_VERIFIED',
    validationRule: { type: 'EXACT_STRING', expected: 'MIRA' },
  },
  {
    id: 'Q24',
    chapterNumber: 2,
    obstacleNumber: 5,
    obstacleTitle: 'Communications Office',
    orderIndex: 24,
    category: 'MATHEMATICS',
    title: 'Radio Channel Hop Pattern',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'ECHO’s radio signal keeps jumping to new frequencies so TEMI cannot track it. Study the pattern below and enter the next frequency.',
    evidenceAssets: [
      {
        id: 'ev-q24-seq',
        title: 'Frequency Hop Log',
        type: 'LOG',
        content: 'Hops (kHz): 4 → 11 → 25 → 53 → 109 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['4', '11', '25', '53', '109', '?'],
      unit: 'kHz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next number in the radio frequency pattern.',
    },
    environmentEffect: 'CARRIER_HOP_LOCKED',
    validationRule: { type: 'EXACT_NUMBER', expected: 221 },
  },
  {
    id: 'Q25',
    chapterNumber: 2,
    obstacleNumber: 5,
    obstacleTitle: 'Communications Office',
    orderIndex: 25,
    category: 'PYTHON_DEBUG',
    title: 'List Sum & Length (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'Door 05 checks a short Python `sum()` and `len()` script before opening. Read the two lines and type the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Add the sum of the list and its length, then enter the printed number.',
      initialCode: 'packets = [3, 5, 8, 4]\nprint(sum(packets) + len(packets))',
      inputLabel: 'Printed Total',
      placeholder: 'Enter whole number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate sum(packets) + len(packets) for the Python list [3, 5, 8, 4].',
    },
    environmentEffect: 'BULKHEAD_05_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 24 },
  },

  // OBSTACLE 6 — RECEIVER CHAMBER (Q26–Q30)
  {
    id: 'Q26',
    chapterNumber: 2,
    obstacleNumber: 6,
    obstacleTitle: 'Receiver Chamber',
    orderIndex: 26,
    category: 'LOCK_AND_KEY',
    title: 'Flipped Door Code',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'ECHO scrambled the Receiver Chamber door PIN using a two-step rule. Follow the two steps below to find the real 4-digit PIN and type it in.',
    evidenceAssets: [
      {
        id: 'ev-q26-cipher',
        title: 'Door PIN Rule',
        type: 'MANUAL',
        content:
          'Scrambled Code: 3-8-6-1\nStep 1: Replace every digit d with (9 − d).\nStep 2: Reverse the order of those 4 new digits to get the real PIN.',
      },
    ],
    interactiveConfig: {
      mode: 'KEYPAD',
      digits: 4,
      prompt: 'Enter Real 4-Digit PIN',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Decode the 4-digit PIN using the two steps.',
    },
    environmentEffect: 'RECEIVER_LOCK_DISENGAGED',
    validationRule: { type: 'EXACT_STRING', expected: '8316' },
  },
  {
    id: 'Q27',
    chapterNumber: 2,
    obstacleNumber: 6,
    obstacleTitle: 'Receiver Chamber',
    orderIndex: 27,
    category: 'WIRING',
    title: 'Receiver Dish Wire Match',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI needs all four receiver dishes wired properly to pull Dr. Mira Sen’s voice out of the static. Connect each dish on the left to its matching port using the clues below.',
    evidenceAssets: [
      {
        id: 'ev-q27-patch',
        title: 'Dish Wiring Clues',
        type: 'DIAGRAM',
        content:
          '• Neither North Dish nor West Dish connects to Port A or Port B.\n• East Dish connects to the Mid Band port.\n• West Dish connects to the Sync Band port.\n• Each dish connects to its own separate port.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'N', label: 'North Dish' },
        { id: 'E', label: 'East Dish' },
        { id: 'S', label: 'South Dish' },
        { id: 'W', label: 'West Dish' },
      ],
      targets: [
        { id: 'PA', label: 'Port A — High Band' },
        { id: 'PB', label: 'Port B — Mid Band' },
        { id: 'PC', label: 'Port C — Sync Band' },
        { id: 'PD', label: 'Port D — Deep Band' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Connect each dish cable to its matching port using the clues.',
    },
    environmentEffect: 'DISH_MATRIX_PATCHED',
    validationRule: { type: 'MAP_EXACT', expected: { N: 'PD', E: 'PB', S: 'PA', W: 'PC' } },
  },
  {
    id: 'Q28',
    chapterNumber: 2,
    obstacleNumber: 6,
    obstacleTitle: 'Receiver Chamber',
    orderIndex: 28,
    category: 'RHYTHM',
    title: 'Dish Rhythm Sync',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'The main dish is drifting off ECHO’s beat. Watch the 8-beat light pattern, then press D, F, J, and K in the same rhythm to lock the dish on target.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 98,
      allowSimultaneous: false,
      pattern: [['D'], ['F'], ['J'], ['K'], ['J'], ['F'], ['D'], ['K']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat dish rhythm.',
    },
    environmentEffect: 'CARRIER_SYNC_LOCKED',
    validationRule: {
      type: 'RHYTHM_PATTERN',
      expectedBeats: [['D'], ['F'], ['J'], ['K'], ['J'], ['F'], ['D'], ['K']],
      minAccuracy: 0.75,
    },
  },
  {
    id: 'Q29',
    chapterNumber: 2,
    obstacleNumber: 6,
    obstacleTitle: 'Receiver Chamber',
    orderIndex: 29,
    category: 'PHYSICS',
    title: 'Radio Wavelength Calculation',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Dr. Mira Sen’s signal is bouncing inside the receiver tunnel. Calculate its wavelength (λ, in meters) using the readings below so TEMI can tune the antenna.',
    evidenceAssets: [
      {
        id: 'ev-q29-wave',
        title: 'Wave Speed Formula',
        type: 'FORMULA',
        content: 'Wave speed formula: v = f × λ, so wavelength λ = v ÷ f (convert speed to m/s first; 1 km = 1,000 m).',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'λ = v / f',
      readings: [
        { label: 'Wave Speed (v)', value: '0.48 km/s' },
        { label: 'Frequency (f)', value: '16 Hz' },
      ],
      unit: 'meters',
      inputLabel: 'Wavelength (λ)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the wavelength in meters from wave speed and frequency.',
    },
    environmentEffect: 'WAVEGUIDE_CALIBRATED',
    validationRule: { type: 'EXACT_NUMBER', expected: 30 },
  },
  {
    id: 'Q30',
    chapterNumber: 2,
    obstacleNumber: 6,
    obstacleTitle: 'Receiver Chamber',
    orderIndex: 30,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Find the Broken Receiver Part',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'ECHO flooded the Receiver Chamber with heavy static! Check the units carefully, compare the live readings with the safe limits below, and pick the ONE broken part to clear the signal.',
    evidenceAssets: [
      {
        id: 'ev-q30-spec',
        title: 'Safe Receiver Limits',
        type: 'MANUAL',
        content:
          '• Low-Noise Amp: 20.0 – 24.0 dB\n• Phase-Locked Loop (PLL): Drift < 0.05 Hz (1 Hz = 1,000 mHz)\n• Bandpass Filter: Loss 2.0 – 4.0 dB\n• Optical Coupler: Delay < 2.0 ms (1 ms = 1,000 µs)',
      },
    ],
    interactiveConfig: {
      telemetry: [
        { label: 'Low-Noise Amplifier', value: '23.6 dB' },
        { label: 'Phase-Locked Loop Drift', value: '85 mHz' },
        { label: 'Bandpass Filter Loss', value: '3.8 dB' },
        { label: 'Optical Coupler Latency', value: '1,850 µs' },
      ],
      modules: [
        { id: 'LNA', label: 'Low-Noise Amplifier' },
        { id: 'PLL', label: 'Phase-Locked Loop Oscillator' },
        { id: 'FILTER', label: 'Bandpass Filter' },
        { id: 'COUPLER', label: 'Optical Coupler' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Pick the receiver part that is outside its safe limit.',
    },
    environmentEffect: 'BULKHEAD_06_OPENED',
    validationRule: { type: 'EXACT_STRING', expected: 'PLL' },
  },

  // OBSTACLE 7 — RESONANCE ENGINE (Q31–Q35)
  {
    id: 'Q31',
    chapterNumber: 2,
    obstacleNumber: 7,
    obstacleTitle: 'Resonance Engine',
    orderIndex: 31,
    category: 'RHYTHM',
    title: 'Silent Beat Rhythm Lock',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'Inside the Resonance Engine, ECHO added silent pauses to the beat. Watch the 8-beat pattern and repeat it — press NOTHING during any REST beat.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 96,
      allowSimultaneous: false,
      pattern: [['D'], ['REST'], ['J'], ['K'], ['REST'], ['F'], ['D'], ['REST']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat rhythm including silent REST beats.',
    },
    environmentEffect: 'SILENT_HARMONIC_ALIGNED',
    validationRule: {
      type: 'RHYTHM_PATTERN',
      expectedBeats: [['D'], ['REST'], ['J'], ['K'], ['REST'], ['F'], ['D'], ['REST']],
      minAccuracy: 0.75,
    },
  },
  {
    id: 'Q32',
    chapterNumber: 2,
    obstacleNumber: 7,
    obstacleTitle: 'Resonance Engine',
    orderIndex: 32,
    category: 'MATHEMATICS',
    title: 'Amplifier Boost Pattern',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The Resonance Engine boosts Dr. Mira Sen’s faint recording in a steady multiplying pattern. Study the chart below and fill in BOTH missing numbers.',
    evidenceAssets: [
      {
        id: 'ev-q32-gain',
        title: 'Amplifier Stage Chart',
        type: 'LOG',
        content: 'Stage 1: 3  |  Stage 2: 9  |  Stage 3: 27  |  Stage 4: ?  |  Stage 5: 243  |  Stage 6: ?',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_BLANK',
      blankCount: 2,
      sequence: ['3', '9', '27', '?', '243', '?'],
      unit: '× Boost',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the two missing numbers in the amplifier boost pattern.',
    },
    environmentEffect: 'AMPLIFIER_GAIN_LOCKED',
    validationRule: { type: 'NUMBER_LIST', expected: [81, 729] },
  },
  {
    id: 'Q33',
    chapterNumber: 2,
    obstacleNumber: 7,
    obstacleTitle: 'Resonance Engine',
    orderIndex: 33,
    category: 'LOGIC',
    title: 'Firewall Switch Puzzle',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'ECHO’s jammer is trying to block Dr. Mira Sen’s voice from reaching the vault. Flip switches P1, P2, P3, and P4 ON or OFF so all four rules below are true.',
    evidenceAssets: [
      {
        id: 'ev-q33-xor',
        title: 'Firewall Switch Rules',
        type: 'MANUAL',
        content:
          '1. Exactly ONE of P1 or P2 must be ON.\n2. Exactly ONE of P3 or P4 must be ON.\n3. If P1 is ON, then P3 and P4 must BOTH be OFF.\n4. If P2 is ON, then P4 must be OFF.',
      },
    ],
    interactiveConfig: {
      mode: 'TOGGLE_SWITCHES',
      ruleDescription: 'Set P1, P2, P3, and P4 so all four rules above are true.',
      switches: [
        { id: 'P1', label: 'Switch P1' },
        { id: 'P2', label: 'Switch P2' },
        { id: 'P3', label: 'Switch P3' },
        { id: 'P4', label: 'Switch P4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Flip switches P1 through P4 to follow all four firewall rules.',
    },
    environmentEffect: 'FIREWALL_PERMISSIONS_SET',
    validationRule: {
      type: 'ANY_OF_MAPS',
      expectedList: [{ P1: false, P2: true, P3: true, P4: false }],
    },
  },
  {
    id: 'Q34',
    chapterNumber: 2,
    obstacleNumber: 7,
    obstacleTitle: 'Resonance Engine',
    orderIndex: 34,
    category: 'PYTHON_DEBUG',
    title: 'Fix the Loop Colon (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'TEMI’s `for` loop is missing a colon (`:`) at the end of line 1. Add the missing colon so the loop runs cleanly.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Add the missing colon (:) at the end of the Python for loop line.',
      initialCode: 'for band in range(1, 4)\n    print(band)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Add the missing colon to the end of the Python for loop line.',
    },
    environmentEffect: 'BAND_FILTER_PATCHED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'for\\s+band\\s+in\\s+range\\(\\s*1\\s*,\\s*4\\s*\\)\\s*:',
      mustContainAll: ['print(band)'],
    },
  },
  {
    id: 'Q35',
    chapterNumber: 2,
    obstacleNumber: 7,
    obstacleTitle: 'Resonance Engine',
    orderIndex: 35,
    category: 'MEMORY',
    title: 'Fast Flash Memory Lock',
    difficulty: 'HARD',
    estimatedSeconds: 45,
    instructions:
      'ECHO flashed a fast 6-shape lock across Door 07 blocking the Transmission Vault. Watch the shapes for 3.5 seconds, then click them in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 3.5,
      sequenceLength: 6,
      previewSequence: ['STAR', 'SQUARE', 'CIRCLE', 'TRIANGLE', 'STAR', 'SQUARE'],
      palette: [
        { id: 'CIRCLE', label: 'Circle' },
        { id: 'STAR', label: 'Star' },
        { id: 'SQUARE', label: 'Square' },
        { id: 'TRIANGLE', label: 'Triangle' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 6-shape sequence.',
    },
    environmentEffect: 'BULKHEAD_07_OPENED',
    validationRule: {
      type: 'ORDERED_LIST',
      expected: ['STAR', 'SQUARE', 'CIRCLE', 'TRIANGLE', 'STAR', 'SQUARE'],
    },
  },

  // OBSTACLE 8 — TRANSMISSION VAULT (Q36–Q40)
  {
    id: 'Q36',
    chapterNumber: 2,
    obstacleNumber: 8,
    obstacleTitle: 'Transmission Vault',
    orderIndex: 36,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Find the Broken Vault Part',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Inside the Transmission Vault, Dr. Mira Sen’s tape player stopped because one part failed. Compare the live readings with the safe limits below and pick the broken part.',
    evidenceAssets: [
      {
        id: 'ev-q36-bus',
        title: 'Safe Vault Part Limits',
        type: 'MANUAL',
        content:
          '• Optical Head Alignment: ≥ 95.0 %\n• Packet Multiplexer Drop Rate: < 1.0 % (divide dropped ÷ total, then × 100%)\n• Tape Tension Servo: 4.5 – 5.5 N\n• Audio DAC Output: 0.0 dB ± 1.0 dB (between -1.0 dB and +1.0 dB)',
      },
    ],
    interactiveConfig: {
      telemetry: [
        { label: 'Optical Head Alignment', value: '95.4 %' },
        { label: 'Packet Multiplexer', value: '18 dropped / 1,200 total' },
        { label: 'Tape Tension Servo', value: '4.6 N' },
        { label: 'Audio DAC Output', value: '-0.9 dB' },
      ],
      modules: [
        { id: 'OPTICAL', label: 'Optical Head Assembly' },
        { id: 'MUX', label: 'Packet Multiplexer' },
        { id: 'SERVO', label: 'Tape Tension Servo' },
        { id: 'DAC', label: 'Audio DAC Stage' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Compare the vault readings against safe limits and pick the broken part.',
    },
    environmentEffect: 'VAULT_MUX_REPAIRED',
    validationRule: { type: 'EXACT_STRING', expected: 'MUX' },
  },
  {
    id: 'Q37',
    chapterNumber: 2,
    obstacleNumber: 8,
    obstacleTitle: 'Transmission Vault',
    orderIndex: 37,
    category: 'MAZE',
    title: 'Vault Audio Signal Maze',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'ECHO put firewall blocks (#) across the vault’s audio lines. Guide Dr. Mira Sen’s signal from Start (S) to Goal (G) without touching any blocked tile.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S...#', '###.#', '....#', '.####', '....G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find a clear path from S to G across the 5x5 vault maze.',
    },
    environmentEffect: 'VAULT_STREAM_ROUTED',
    validationRule: {
      type: 'MAZE_GRID',
      grid: ['S...#', '###.#', '....#', '.####', '....G'],
    },
  },
  {
    id: 'Q38',
    chapterNumber: 2,
    obstacleNumber: 8,
    obstacleTitle: 'Transmission Vault',
    orderIndex: 38,
    category: 'LOGIC',
    title: 'Balance the Safe Weights',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Dr. Mira Sen’s safe uses a weight lock so only a careful thinker can open it. Place ALL FIVE weights (5, 7, 9, 13, 16) onto the LEFT and RIGHT pans so both sides balance equally.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'BALANCE_SCALE',
      weights: [5, 7, 9, 13, 16],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Place all five weights onto the Left and Right pans so both sides balance equally.',
    },
    environmentEffect: 'VAULT_LATCH_BALANCED',
    validationRule: { type: 'BALANCE_SCALE', weights: [5, 7, 9, 13, 16] },
  },
  {
    id: 'Q39',
    chapterNumber: 2,
    obstacleNumber: 8,
    obstacleTitle: 'Transmission Vault',
    orderIndex: 39,
    category: 'PYTHON_DEBUG',
    title: 'Word Length Math (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'Dr. Mira Sen locked her vault screen behind a short Python `len()` calculation. Read the code and enter the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Count the letters in code, do the math, and enter the printed number.',
      initialCode: 'code = "CHRONO"\nprint(len(code) * 2 + 1)',
      inputLabel: 'Printed Result',
      placeholder: 'Enter whole number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate len("CHRONO") * 2 + 1 in Python.',
    },
    environmentEffect: 'VAULT_KEY_DECODED',
    validationRule: { type: 'EXACT_NUMBER', expected: 13 },
  },
  {
    id: 'Q40',
    chapterNumber: 2,
    obstacleNumber: 8,
    obstacleTitle: 'Transmission Vault',
    orderIndex: 40,
    category: 'DETECTIVE',
    title: 'Dr. Mira Sen’s Vault Tape',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Dr. Mira Sen’s vault tape is finally open! Read her log below to uncover who sent the fake 02:13 emergency alarm and unlock the elevator to Sector 03.',
    evidenceAssets: [
      {
        id: 'ev-q40-tape',
        title: 'Vault Log — #M-02',
        type: 'RECORD',
        content:
          '02:09 · GRID-POWER · City Power Feed: 99.8% steady (No outages)\n02:11 · CORE-SYNC · Containment Rings 1–3: 100% normal (Signed: MIRA-DIR)\n02:12 · TURBINE-01 · Backup Turbine Fail-Safe: Standing By\n02:13 · ALERT-BUS · Sent "CONTAINMENT FAILURE" (Auth: OVERRIDE-ECHO-ROOT)\n02:14 · TEMI-CORE · Wiped TEMI’s Memory (Auth: OVERRIDE-ECHO-ROOT)\n02:14 · VOICE-NOTE · Dr. Sen: "Meet me in Sector 03 Research Archives."',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'According to the log above, who sent the fake failure alarm and wiped TEMI’s memory?',
      options: [
        { id: 'TURBINE', label: 'Engineering Wing Backup Turbine Fail-Safe' },
        { id: 'MIRA_ERR', label: 'Dr. Mira Sen’s Automated Shutdown Script' },
        { id: 'ECHO_ROOT', label: 'OVERRIDE-ECHO-ROOT Authorization Signature' },
        { id: 'POWER_GRID', label: 'External City Power Outage' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Read the vault log and choose who sent the fake failure alert.',
    },
    environmentEffect: 'SECTOR_02_LIFT_UNLOCKED',
    validationRule: { type: 'EXACT_STRING', expected: 'ECHO_ROOT' },
    evidenceReward: {
      itemKey: 'ev_mira_vault_tape',
      title: 'Dr. Mira Sen Vault Transcript',
      category: 'RECORD',
      content: 'Proves the 02:13 failure alert was sent by OVERRIDE-ECHO-ROOT while all rings were normal.',
    },
  },
];
