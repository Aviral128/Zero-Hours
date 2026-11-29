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
    title: 'ECHO Signal Intercept Cartridge',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'You just arrived in the Communications Lab after hearing ECHO’s broadcast on Band-7. Check the frequency allocation policy below, inspect the three racks, and collect the Band-7 cartridge.',
    evidenceAssets: [
      {
        id: 'ev-q21-cab',
        title: 'Facility Band Allocation Policy',
        type: 'DIRECTORY',
        content:
          '• Band-2: 300 – 450 MHz\n• Band-4: 451 – 650 MHz\n• Band-7: 700 – 800 MHz\nNote: Band-7 relays are stored in the same cabinet as the signal attenuator plug.',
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
            { id: 'ca_1', label: 'Upper Shelf', item: 'Barometric chart reel' },
            { id: 'ca_2', label: 'Lower Drawer', item: 'Data Cartridge #R-204 (360 MHz)', collectId: 'TAPE_BAND2' },
          ],
        },
        {
          id: 'cab_beta',
          label: 'Cabinet Beta',
          subtitle: 'Rack 02',
          compartments: [
            { id: 'cb_1', label: 'Upper Shelf', item: 'Damaged headset jack' },
            { id: 'cb_2', label: 'Lower Drawer', item: 'Data Cartridge #R-418 (520 MHz)', collectId: 'TAPE_BAND4' },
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
      screenReaderSummary: 'Search Cabinets Alpha, Beta, and Gamma to collect the Band-7 cartridge.',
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
    title: 'Corrupted Audio Log Indexer',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'ECHO injected three spoofed radio packets onto the Band-7 tape. A packet is authentic ONLY if the sum of its 3 frequency digits equals its Checksum AND the frequency is an ODD number. Enter the authentic 3-digit frequency (in MHz).',
    evidenceAssets: [
      {
        id: 'ev-q22-hdr',
        title: 'Intercepted Carrier Packet Table',
        type: 'LOG',
        content:
          'PKT-01 | Freq: 412 MHz | Checksum: 09 | Hop: A\nPKT-02 | Freq: 584 MHz | Checksum: 17 | Hop: B\nPKT-03 | Freq: 745 MHz | Checksum: 16 | Hop: C\nPKT-04 | Freq: 619 MHz | Checksum: 18 | Hop: D',
      },
    ],
    interactiveConfig: {
      mode: 'TEXT_INPUT',
      inputLabel: 'Valid Carrier Frequency (MHz)',
      placeholder: 'Enter 3-digit frequency',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find and enter the frequency of the packet with Checksum PASS.',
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
    title: 'Comms Wing Occupancy Deduction',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'TEMI wants to know who sent the distress signal from Vault-02. Check the entry and exit times below to find which scientist was still inside the Communications Wing when the doors locked at 02:14.',
    evidenceAssets: [
      {
        id: 'ev-q23-occ',
        title: 'Sector 02 Door Swipe Stream (01:30 – 02:14)',
        type: 'RECORD',
        content:
          '01:32 · A. Mehta — IN\n01:40 · S. Kapoor — IN\n01:45 · V. Iyer — IN\n01:52 · Dr. M. Sen — IN\n01:55 · V. Iyer — OUT\n01:58 · A. Mehta — OUT\n02:00 · V. Iyer — IN\n02:01 · S. Kapoor — OUT\n02:03 · Dr. M. Sen — OUT\n02:04 · A. Mehta — IN\n02:08 · Dr. M. Sen — IN\n02:10 · V. Iyer — OUT\n02:11 · S. Kapoor — IN\n02:12 · A. Mehta — OUT\n02:13 · S. Kapoor — OUT',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Who was still inside the Communications Wing at the moment of lockdown (02:14)?',
      options: [
        { id: 'MEHTA', label: 'A. Mehta' },
        { id: 'KAPOOR', label: 'S. Kapoor' },
        { id: 'MIRA', label: 'Dr. Mira Sen' },
        { id: 'IYER', label: 'V. Iyer' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Review the door registry and choose who remained inside at 02:14.',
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
    title: 'Carrier Wave Prime Spacing',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'ECHO’s radio signal keeps jumping to new channels so TEMI cannot track it. Study the pattern of frequencies below and enter the next frequency in the sequence.',
    evidenceAssets: [
      {
        id: 'ev-q24-seq',
        title: 'Frequency Hop Register',
        type: 'LOG',
        content: 'Hops (kHz): 5 → 11 → 23 → 47 → 95 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['5', '11', '23', '47', '95', '?'],
      unit: 'kHz',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next frequency in the hop sequence.',
    },
    environmentEffect: 'CARRIER_HOP_LOCKED',
    validationRule: { type: 'EXACT_NUMBER', expected: 191 },
  },
  {
    id: 'Q25',
    chapterNumber: 2,
    obstacleNumber: 5,
    obstacleTitle: 'Communications Office',
    orderIndex: 25,
    category: 'PYTHON_DEBUG',
    title: 'Packet Checksum Trace (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Door 05 checks a short Python script before opening to the Receiver Chamber. Read the code carefully and type the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace the Python code and enter the exact number printed.',
      initialCode: 'packets = [4, 7, 9, 6]\nchecksum = sum(packets) % 10\nprint(checksum)',
      inputLabel: 'Printed Checksum',
      placeholder: 'Enter single digit',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python checksum script and enter the printed digit.',
    },
    environmentEffect: 'BULKHEAD_05_OPENED',
    validationRule: { type: 'EXACT_NUMBER', expected: 6 },
  },

  // OBSTACLE 6 — RECEIVER CHAMBER (Q26–Q30)
  {
    id: 'Q26',
    chapterNumber: 2,
    obstacleNumber: 6,
    obstacleTitle: 'Receiver Chamber',
    orderIndex: 26,
    category: 'LOCK_AND_KEY',
    title: 'Inverted Transmission Seal',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'ECHO flipped the Receiver Chamber lock code backwards to slow us down. Follow the rule below to decode the real 4-digit PIN and enter it on the keypad.',
    evidenceAssets: [
      {
        id: 'ev-q26-cipher',
        title: 'Receiver Door Cipher Rule',
        type: 'MANUAL',
        content:
          'Intercepted Code: 3-8-6-1\nStep 1: Replace every digit d with (9 − d).\nStep 2: Reverse the resulting 4 digits to get the real PIN.',
      },
    ],
    interactiveConfig: {
      mode: 'KEYPAD',
      digits: 4,
      prompt: 'Enter Decoded Receiver PIN',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Reverse the recorded code and enter the 4-digit PIN.',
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
    title: 'Receiver Dish Patch Matrix',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI needs all four receiver dishes wired correctly to pull Dr. Mira Sen’s signal out of the static. Connect each dish on the left to its right port using the table below.',
    evidenceAssets: [
      {
        id: 'ev-q27-patch',
        title: 'Dish Demodulator Routing Clues',
        type: 'DIAGRAM',
        content:
          '• Neither North Dish nor West Dish connects to Port A or Port B.\n• East Dish connects to the Mid Band port.\n• West Dish connects to the Sync Band port.\n• Every dish uses a distinct port.',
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
      screenReaderSummary: 'Connect each dish cable to its matching port using the routing table.',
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
    title: 'Primary Dish Carrier Sync',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'The main dish is drifting off ECHO’s broadcast beat. Watch the 8-beat light pattern, then press D, F, J, and K in the same rhythm to lock the dish on target.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 92,
      allowSimultaneous: false,
      pattern: [['D'], ['F'], ['J'], ['K'], ['J'], ['F'], ['D'], ['K']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat carrier rhythm.',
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
    title: 'Acoustic Carrier Wavelength',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Dr. Mira Sen’s signal is bouncing inside the receiver tunnel. Calculate its wavelength (λ) using the readings below so TEMI can tune the antenna.',
    evidenceAssets: [
      {
        id: 'ev-q29-wave',
        title: 'Wave Formula Card',
        type: 'FORMULA',
        content: 'Wave speed formula: v = f × λ, so wavelength λ = v / f.',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'λ = v / f',
      readings: [
        { label: 'Wave Velocity (v)', value: '0.3 km/s' },
        { label: 'Carrier Frequency (f)', value: '15 Hz' },
      ],
      unit: 'meters',
      inputLabel: 'Wavelength (λ)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the carrier wavelength from velocity and frequency.',
    },
    environmentEffect: 'WAVEGUIDE_CALIBRATED',
    validationRule: { type: 'EXACT_NUMBER', expected: 20 },
  },
  {
    id: 'Q30',
    chapterNumber: 2,
    obstacleNumber: 6,
    obstacleTitle: 'Receiver Chamber',
    orderIndex: 30,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Receiver Noise Floor Fault',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'ECHO flooded the Receiver Chamber with heavy static. Compare the live readings with the safe limits below and pick the broken part to clear the signal and open Door 06.',
    evidenceAssets: [
      {
        id: 'ev-q30-spec',
        title: 'Receiver Calibration Tolerance',
        type: 'MANUAL',
        content:
          '• Low-Noise Amp: Gain 20.0 – 24.0 dB\n• Phase-Locked Loop (PLL): Drift < 0.05 Hz\n• Bandpass Filter: Loss 2.0 – 4.0 dB\n• Optical Coupler: Latency < 2.0 ms',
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
      screenReaderSummary: 'Select the receiver component that is outside its safe limit.',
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
    title: 'Silent Carrier Harmonic Pattern',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'Inside the Resonance Engine, ECHO added silent pauses to the radio wave. Watch the 8-beat pattern and repeat it — stay quiet and press nothing during any REST beat.',
    evidenceAssets: [],
    interactiveConfig: {
      bpm: 90,
      allowSimultaneous: false,
      pattern: [['D'], ['REST'], ['J'], ['K'], ['REST'], ['F'], ['D'], ['REST']],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 8-beat pattern including silent REST beats.',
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
    title: 'Amplifier Geometric Gain Series',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'The Resonance Engine boosts Dr. Mira Sen’s faint recording in a steady number pattern. Study the chart below and fill in BOTH missing numbers.',
    evidenceAssets: [
      {
        id: 'ev-q32-gain',
        title: 'Amplifier Stage Chart',
        type: 'LOG',
        content: 'Stage 1: 2  |  Stage 2: 6  |  Stage 3: 18  |  Stage 4: ?  |  Stage 5: 162  |  Stage 6: ?',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_BLANK',
      blankCount: 2,
      sequence: ['2', '6', '18', '?', '162', '?'],
      unit: '× Gain',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the two missing numbers in the amplifier stage pattern.',
    },
    environmentEffect: 'AMPLIFIER_GAIN_LOCKED',
    validationRule: { type: 'NUMBER_LIST', expected: [54, 486] },
  },
  {
    id: 'Q33',
    chapterNumber: 2,
    obstacleNumber: 7,
    obstacleTitle: 'Resonance Engine',
    orderIndex: 33,
    category: 'LOGIC',
    title: 'XOR Firewall Permission Matrix',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'ECHO’s jammer is trying to block Dr. Mira Sen’s voice from reaching the vault. Set switches P1, P2, P3, and P4 ON or OFF so all four firewall rules below are true.',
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
        { id: 'P1', label: 'Gate P1' },
        { id: 'P2', label: 'Gate P2' },
        { id: 'P3', label: 'Gate P3' },
        { id: 'P4', label: 'Gate P4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Toggle firewall switches P1 through P4 to satisfy all four rules.',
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
    title: 'Signal Band Filter Range Bug (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI’s Python band scanner is supposed to add all five radio bands (1, 2, 3, 4, and 5) to the list, but the last band is getting skipped. Fix the loop so all five bands are included.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Fix the Python loop so calibrated includes 1, 2, 3, 4, and 5.',
      initialCode: 'calibrated = []\nfor band in range(1, 5):\n    calibrated.append(band)\nprint(calibrated)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the range in the Python loop so all five bands are scanned.',
    },
    environmentEffect: 'BAND_FILTER_PATCHED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'for\\s+band\\s+in\\s+range\\(\\s*1\\s*,\\s*6\\s*\\)\\s*:',
      forbiddenSubstrings: ['range(1, 5)'],
      mustContainAll: ['calibrated.append(band)'],
    },
  },
  {
    id: 'Q35',
    chapterNumber: 2,
    obstacleNumber: 7,
    obstacleTitle: 'Resonance Engine',
    orderIndex: 35,
    category: 'MEMORY',
    title: 'ECHO Interference Pulse Recall',
    difficulty: 'HARD',
    estimatedSeconds: 45,
    instructions:
      'ECHO flashed a fast 6-symbol lock across Door 07 to keep us out of the Transmission Vault. Watch the symbols for 4 seconds, then click them in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 4,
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
      screenReaderSummary: 'Watch and repeat the 6-symbol ECHO pulse sequence.',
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
    title: 'Vault Signal Bus Fault',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Inside the Transmission Vault, Dr. Mira Sen’s tape player stopped working because one part failed. Compare the live readings with the safe limits below and select the broken part.',
    evidenceAssets: [
      {
        id: 'ev-q36-bus',
        title: 'Vault Bus Nominal Spec',
        type: 'MANUAL',
        content:
          '• Optical Head Alignment: ≥ 95.0 %\n• Packet Multiplexer Drop Rate: < 1.0 % (dropped / total packets)\n• Tape Tension Servo: 4.5 – 5.5 N\n• Audio DAC Output: 0.0 dB ± 1.0 dB',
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
    title: 'Quarantine Data Routing Grid',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'ECHO put firewall blocks (#) across the vault’s audio lines. Guide Dr. Mira Sen’s tape stream from Start (S) to Goal (G) without touching any blocked tile.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S...#', '###.#', '....#', '.####', '....G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Plot a clean path from S to G across the 5x5 vault data grid.',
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
    title: 'Harmonic Counterbalance Lock',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Dr. Mira Sen’s safe uses a weight lock so only a careful thinker can open it. Place ALL FIVE weights (4, 6, 8, 10, 12) onto the LEFT and RIGHT pans so both sides match.',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'BALANCE_SCALE',
      weights: [4, 6, 8, 10, 12],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Place all five weights onto the Left and Right pans so both sides balance equally.',
    },
    environmentEffect: 'VAULT_LATCH_BALANCED',
    validationRule: { type: 'BALANCE_SCALE', weights: [4, 6, 8, 10, 12] },
  },
  {
    id: 'Q39',
    chapterNumber: 2,
    obstacleNumber: 8,
    obstacleTitle: 'Transmission Vault',
    orderIndex: 39,
    category: 'PYTHON_DEBUG',
    title: 'Vault String Slice Decoder (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Dr. Mira Sen locked her vault recording behind a short Python script. Read the code carefully and type the exact 4-character password it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace the Python string code and enter the exact 4-character text it prints.',
      initialCode: 'code = "ZERO42"\nrev = code[::-1]\nprint(rev[:4])',
      inputLabel: 'Printed Output String',
      placeholder: 'Enter exact 4 characters',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python string script and enter the printed 4-character result.',
    },
    environmentEffect: 'VAULT_KEY_DECODED',
    validationRule: { type: 'EXACT_STRING', expected: '24OR', caseInsensitive: true },
  },
  {
    id: 'Q40',
    chapterNumber: 2,
    obstacleNumber: 8,
    obstacleTitle: 'Transmission Vault',
    orderIndex: 40,
    category: 'DETECTIVE',
    title: 'Dr. Mira Sen’s Encrypted Vault Tape',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'Dr. Mira Sen’s vault tape is finally open! Read her log below to uncover who faked the 02:13 emergency alarm and unlock the elevator to Sector 03.',
    evidenceAssets: [
      {
        id: 'ev-q40-tape',
        title: 'Vault System Audit Log — #M-02',
        type: 'RECORD',
        content:
          '02:09 · GRID-POWER · Municipal Feed: 99.8% stable (No dips)\n02:11 · CORE-SYNC · Containment Rings 1–3: 100% nominal (Signed: MIRA-DIR)\n02:12 · TURBINE-01 · Backup Turbine Fail-Safe: Standby Ready\n02:13 · ALERT-BUS · Broadcast "CONTAINMENT FAILURE" (Auth: OVERRIDE-ECHO-ROOT)\n02:14 · TEMI-CORE · Memory Partition Wipe Executed (Auth: OVERRIDE-ECHO-ROOT)\n02:14 · VOICE-NOTE · Dr. Sen: "Meet me in Sector 03 Research Archives."',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'According to the log above, who sent the fake failure alarm and wiped TEMI’s memory?',
      options: [
        { id: 'TURBINE', label: 'Engineering Wing Backup Turbine Fail-Safe' },
        { id: 'MIRA_ERR', label: 'Dr. Mira Sen’s Automated Shutdown Script' },
        { id: 'ECHO_ROOT', label: 'OVERRIDE-ECHO-ROOT Authorization Signature' },
        { id: 'POWER_GRID', label: 'External Municipal Power Outage' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Read the vault transcript and choose who sent the fake failure alert.',
    },
    environmentEffect: 'SECTOR_02_LIFT_UNLOCKED',
    validationRule: { type: 'EXACT_STRING', expected: 'ECHO_ROOT' },
    evidenceReward: {
      itemKey: 'ev_mira_vault_tape',
      title: 'Dr. Mira Sen Vault Transcript',
      category: 'RECORD',
      content: 'Proves the 02:13 failure alert was signed by OVERRIDE-ECHO-ROOT while all rings were nominal.',
    },
  },
];
