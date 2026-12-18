import { PYTHON_SYNTAX_REFERENCE, type ServerChallengeDef } from './catalogShared.ts';

export const CHAPTER_3_CHALLENGES: ServerChallengeDef[] = [
  // OBSTACLE 9 — ABANDONED OFFICE (Q41–Q45)
  {
    id: 'Q41',
    chapterNumber: 3,
    obstacleNumber: 9,
    obstacleTitle: 'Abandoned Office',
    orderIndex: 41,
    category: 'HIDDEN_OBJECT',
    title: 'Dr. Mira Sen’s Desk M-04',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'Dr. Mira Sen’s tape led you and TEMI to the Abandoned Office in Sector 03. Read the rules below, check all three desks, and collect her real Project Zero micro-drive.',
    evidenceAssets: [
      {
        id: 'ev-q41-note',
        title: 'Micro-Drive Rules',
        type: 'DIRECTORY',
        content:
          'Dr. Mira Sen’s Project Zero micro-drive passes ALL THREE checks:\n1. Stored at an even-numbered desk LESS than M-06.\n2. Storage size is 64 GB.\n3. Uses AES-256 encryption.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 'm02',
          label: 'Workstation M-02',
          subtitle: 'West Side',
          compartments: [
            { id: 'm02_1', label: 'Top Folder', item: 'Printed science report' },
            { id: 'm02_2', label: 'Side Drawer', item: 'Micro-Drive #PZ-12 (4 GB · FAT32)', collectId: 'DRIVE_M02' },
          ],
        },
        {
          id: 'm04',
          label: 'Workstation M-04',
          subtitle: 'Center Desk',
          compartments: [
            { id: 'm04_1', label: 'Desk Pad', item: 'Handwritten formula napkin' },
            { id: 'm04_2', label: 'Bottom Drawer', item: 'Micro-Drive #PZ-04 (64 GB · AES-256)', collectId: 'DRIVE_M04' },
          ],
        },
        {
          id: 'm06',
          label: 'Workstation M-06',
          subtitle: 'East Side',
          compartments: [
            { id: 'm06_1', label: 'Book Shelf', item: 'Safety handbook binder' },
            { id: 'm06_2', label: 'Keyboard Tray', item: 'Micro-Drive #PZ-18 (64 GB · FAT32)', collectId: 'DRIVE_M06' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Check the office desks and collect Dr. Mira Sen’s micro-drive.',
    },
    environmentEffect: 'MIRA_DRIVE_RECOVERED',
    validationRule: { type: 'EXACT_STRING', expected: 'DRIVE_M04' },
    evidenceReward: {
      itemKey: 'ev_mira_microdrive',
      title: 'Dr. Mira Sen Micro-Drive',
      category: 'ITEM',
      content: 'Found at Workstation M-04. Holds unredacted Project Zero archive keys.',
    },
  },
  {
    id: 'Q42',
    chapterNumber: 3,
    obstacleNumber: 9,
    obstacleTitle: 'Abandoned Office',
    orderIndex: 42,
    category: 'DETECTIVE',
    title: 'Impossible Elevator Trip',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI spotted an impossible trip between floors right before the lockdown! Compare each person’s travel time against the fastest possible elevator times below and pick the entry that proves someone used a fake cloned badge.',
    evidenceAssets: [
      {
        id: 'ev-q42-ledger',
        title: 'Fastest Elevator Times & Door Log',
        type: 'LOG',
        content:
          'Fastest Elevator Trip: Sector 01 ↔ Sector 02 = 4 min | Sector 02 ↔ Sector 03 = 4 min | Sector 01 ↔ Sector 03 = 7 min\n\nEntry A · Dr. Sen: Sector 01 (01:54) → Sector 03 (02:02)\nEntry B · R. Nair: Sector 01 (01:57) → Sector 02 (02:02)\nEntry C · K. Rao: Sector 01 (01:58) → Sector 03 (02:03)\nEntry D · S. Kapoor: Sector 02 (01:59) → Sector 03 (02:04)',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which entry took less time than the fastest possible elevator trip?',
      options: [
        { id: 'ENTRY_A', label: 'Entry A — Dr. Sen' },
        { id: 'ENTRY_B', label: 'Entry B — R. Nair' },
        { id: 'ENTRY_C', label: 'Entry C — K. Rao' },
        { id: 'ENTRY_D', label: 'Entry D — S. Kapoor' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Pick the log entry with an impossible elevator travel time.',
    },
    environmentEffect: 'CLONED_BADGE_EXPOSED',
    validationRule: { type: 'EXACT_STRING', expected: 'ENTRY_C' },
  },
  {
    id: 'Q43',
    chapterNumber: 3,
    obstacleNumber: 9,
    obstacleTitle: 'Abandoned Office',
    orderIndex: 43,
    category: 'DETECTIVE',
    title: 'Who Locked the Archives? (1 Liar)',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Three technicians left quick voice notes in Dr. Sen’s office about who locked the Archives. Exactly ONE person is lying and the other TWO are telling the truth — figure out who locked the Archives.',
    evidenceAssets: [
      {
        id: 'ev-q43-wit',
        title: 'Voice Notes (Exactly 1 Liar)',
        type: 'RECORD',
        content:
          '• Tech 1 (Arjun): "I did not seal the Archives."\n• Tech 2 (Meera): "Vikram sealed the Archives."\n• Tech 3 (Vikram): "Meera is lying."',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'If exactly ONE person is lying and the other two tell the truth, who sealed the Archives?',
      options: [
        { id: 'ARJUN', label: 'Arjun sealed the Archives' },
        { id: 'MEERA', label: 'Meera sealed the Archives' },
        { id: 'VIKRAM', label: 'Vikram sealed the Archives' },
        { id: 'NONE', label: 'None of them — it locked by itself' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Use the three voice notes to figure out who sealed the Archives.',
    },
    environmentEffect: 'TESTIMONY_RESOLVED',
    validationRule: { type: 'EXACT_STRING', expected: 'VIKRAM' },
  },
  {
    id: 'Q44',
    chapterNumber: 3,
    obstacleNumber: 9,
    obstacleTitle: 'Abandoned Office',
    orderIndex: 44,
    category: 'LOCK_AND_KEY',
    title: 'Two-Key Archive Drawer Lock',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Dr. Mira Sen’s secret drawer needs TWO keys inserted at the same time. Read the rules below and pick the exact pair required.',
    evidenceAssets: [
      {
        id: 'ev-q44-pol',
        title: 'Two-Key Lock Rules',
        type: 'MANUAL',
        content:
          'Key List:\n• MIRA — Level 5 · ID #05\n• MAINT — Level 3 · ID #03\n• CHRONO — Level 4 · ID #04\n• GUEST — Level 1 · ID #01\n\nRules: Pick exactly TWO keys whose Levels add up to at least 9, with one ODD ID and one EVEN ID.',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_TOKEN',
      tokens: [
        { id: 'MIRA', label: 'Key MIRA (Lvl 5 · #05)' },
        { id: 'MAINT', label: 'Key MAINT (Lvl 3 · #03)' },
        { id: 'CHRONO', label: 'Key CHRONO (Lvl 4 · #04)' },
        { id: 'GUEST', label: 'Key GUEST (Lvl 1 · #01)' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Pick the two keys that match the drawer lock rules.',
    },
    environmentEffect: 'ARCHIVE_DRAWER_OPENED',
    validationRule: { type: 'UNORDERED_SET', expected: ['MIRA', 'CHRONO'] },
  },
  {
    id: 'Q45',
    chapterNumber: 3,
    obstacleNumber: 9,
    obstacleTitle: 'Abandoned Office',
    orderIndex: 45,
    category: 'PYTHON_DEBUG',
    title: 'Fix the Equals Check (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'TEMI’s status check uses one `=` instead of `==`. Fix line 2 so Python checks whether `status` equals `"OPEN"`.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Change `=` to `==` in the `if` line.',
      initialCode: 'status = "OPEN"\nif status = "OPEN":\n    print("OK")',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the equals check on the Python if line.',
    },
    environmentEffect: 'BULKHEAD_09_OPENED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+status\\s*==\\s*["\']OPEN["\']\\s*:',
      forbiddenSubstrings: ['if status = "OPEN"'],
      mustContainAll: ['print("OK")'],
    },
  },

  // OBSTACLE 10 — RESEARCH ARCHIVE STACKS (Q46–Q50)
  {
    id: 'Q46',
    chapterNumber: 3,
    obstacleNumber: 10,
    obstacleTitle: 'Research Archive',
    orderIndex: 46,
    category: 'DETECTIVE',
    title: 'Put the Night’s Events in Order',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'ECHO scrambled the Research Archive logs to hide what happened on the night of the lockdown. Put the five events in order from EARLIEST (1) to LATEST (5) using the time clues below.',
    evidenceAssets: [
      {
        id: 'ev-q46-time',
        title: 'Time Order Clues',
        type: 'LOG',
        content:
          '• Ring Calibration finished 8 minutes BEFORE the False Failure Alert.\n• Dr. Sen recorded her Vault Tape 3 minutes AFTER Ring Calibration.\n• TEMI Memory Wipe happened 1 minute AFTER the False Failure Alert.\n• Player Awakening happened 7 hours AFTER TEMI Memory Wipe.',
      },
    ],
    interactiveConfig: {
      mode: 'ORDER_ITEMS',
      items: [
        { id: 'WIPE', label: 'TEMI Memory Wipe' },
        { id: 'TAPE', label: 'Dr. Mira Sen Records Vault Tape' },
        { id: 'AWAKE', label: 'Player Wakes Up in Engineering Wing' },
        { id: 'ALERT', label: 'ECHO Sends False Failure Alert' },
        { id: 'CAL', label: 'Chronosphere Ring Calibration (100% Normal)' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Put the five events in time order from earliest to latest.',
    },
    environmentEffect: 'TIMELINE_RECONSTRUCTED',
    validationRule: { type: 'ORDERED_LIST', expected: ['CAL', 'TAPE', 'ALERT', 'WIPE', 'AWAKE'] },
  },
  {
    id: 'Q47',
    chapterNumber: 3,
    obstacleNumber: 10,
    obstacleTitle: 'Research Archive',
    orderIndex: 47,
    category: 'LOCK_AND_KEY',
    title: 'Match Keys to Archive Chambers',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Three locked chambers hold Dr. Mira Sen’s Project Zero papers. Match the three keys (SILVER, COBALT, AMBER) to Chambers 1, 2, and 3 using the clues below.',
    evidenceAssets: [
      {
        id: 'ev-q47-clues',
        title: 'Key Clues',
        type: 'RECORD',
        content:
          '• Neither Chamber 1 nor Chamber 3 uses AMBER.\n• Chamber 1 does NOT use SILVER.\n• Each chamber uses a different key.',
      },
    ],
    interactiveConfig: {
      mode: 'KEY_ASSIGNMENT',
      keys: ['SILVER', 'COBALT', 'AMBER'],
      chambers: [
        { id: 'CH1', label: 'Archive Chamber 1' },
        { id: 'CH2', label: 'Archive Chamber 2' },
        { id: 'CH3', label: 'Archive Chamber 3' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Match SILVER, COBALT, and AMBER keys to the three archive chambers.',
    },
    environmentEffect: 'ARCHIVE_CABINET_UNLOCKED',
    validationRule: { type: 'MAP_EXACT', expected: { CH1: 'COBALT', CH2: 'AMBER', CH3: 'SILVER' } },
  },
  {
    id: 'Q48',
    chapterNumber: 3,
    obstacleNumber: 10,
    obstacleTitle: 'Research Archive',
    orderIndex: 48,
    category: 'LOGIC',
    title: 'Sort the Five Film Reels',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'TEMI needs the five Project Zero film reels sorted on the scanner rack before reading them. Place Reels R1–R5 into Slot 1 (top) through Slot 5 (bottom) using the clues below.',
    evidenceAssets: [
      {
        id: 'ev-q48-shelf',
        title: 'Shelf Order Clues',
        type: 'MANUAL',
        content:
          '• Reel R3 goes in the exact middle (Slot 3).\n• Reel R2 sits right above Reel R3.\n• Reel R5 sits right between Reel R3 and Reel R4.\n• Reel R4 goes below Reel R5.',
      },
    ],
    interactiveConfig: {
      mode: 'SEQUENCE_ORDER',
      slotLabels: ['Slot 1', 'Slot 2', 'Slot 3', 'Slot 4', 'Slot 5'],
      items: [
        { id: 'R4', label: 'Reel R4 — Reactor Blueprints' },
        { id: 'R2', label: 'Reel R2 — Comms Relays' },
        { id: 'R5', label: 'Reel R5 — Field Tests' },
        { id: 'R3', label: 'Reel R3 — TEMI Core Plan' },
        { id: 'R1', label: 'Reel R1 — Founding Notes' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Put reels R1 through R5 into Slots 1 to 5.',
    },
    environmentEffect: 'MICROFILM_RACK_SORTED',
    validationRule: { type: 'ORDERED_LIST', expected: ['R1', 'R2', 'R3', 'R5', 'R4'] },
  },
  {
    id: 'Q49',
    chapterNumber: 3,
    obstacleNumber: 10,
    obstacleTitle: 'Research Archive',
    orderIndex: 49,
    category: 'MATHEMATICS',
    title: 'Secret Folder ID Pattern',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Dr. Mira Sen numbered her secret archive folders in a pattern so only sharp thinkers could find the next one. Study the folder IDs below and type the next ID.',
    evidenceAssets: [
      {
        id: 'ev-q49-seq',
        title: 'Folder ID List',
        type: 'LOG',
        content: 'Dossier IDs: 1 → 7 → 19 → 43 → 91 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['1', '7', '19', '43', '91', '?'],
      unit: 'ID',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next folder ID in the pattern.',
    },
    environmentEffect: 'ACCESSION_INDEX_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 187 },
  },
  {
    id: 'Q50',
    chapterNumber: 3,
    obstacleNumber: 10,
    obstacleTitle: 'Research Archive',
    orderIndex: 50,
    category: 'WIRING',
    title: 'Match the Colored Fiber Cables',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The fiber-optic readers controlling Door 10 were unplugged during the lockdown. Connect each colored cable on the left to its matching reader using the clues below.',
    evidenceAssets: [
      {
        id: 'ev-q50-opt',
        title: 'Fiber Cable Clues',
        type: 'DIAGRAM',
        content:
          '• The shortest wavelength fiber connects to Reader 2.\n• The 530nm fiber connects to the highest-numbered reader.\n• The longest wavelength fiber connects to an odd-numbered reader higher than Reader 1.\n• Every reader gets one unique fiber.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'BLUE', label: '450nm Blue Fiber' },
        { id: 'GREEN', label: '530nm Green Fiber' },
        { id: 'AMBER', label: '620nm Amber Fiber' },
        { id: 'IR', label: '780nm IR Fiber' },
      ],
      targets: [
        { id: 'RD1', label: 'Reader 1' },
        { id: 'RD2', label: 'Reader 2' },
        { id: 'RD3', label: 'Reader 3' },
        { id: 'RD4', label: 'Reader 4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Connect each colored fiber cable to its matching reader.',
    },
    environmentEffect: 'BULKHEAD_10_OPENED',
    validationRule: { type: 'MAP_EXACT', expected: { BLUE: 'RD2', GREEN: 'RD4', AMBER: 'RD1', IR: 'RD3' } },
  },

  // OBSTACLE 11 — DIAGNOSTIC LABORATORY (Q51–Q55)
  {
    id: 'Q51',
    chapterNumber: 3,
    obstacleNumber: 11,
    obstacleTitle: 'Diagnostic Laboratory',
    orderIndex: 51,
    category: 'TECHNICAL_DIAGNOSIS',
    title: 'Find the Broken Cooling Sensor',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Inside the Diagnostic Lab, the cooling bay keeps TEMI’s backup memory cold. Watch the units carefully, compare the live readings with the safe limits below, and pick the broken sensor.',
    evidenceAssets: [
      {
        id: 'ev-q51-cryo',
        title: 'Safe Cooling Limits',
        type: 'MANUAL',
        content:
          '• Liquid Nitrogen Valve: 90 – 110 kPa (1 MPa = 1,000 kPa)\n• Cryo-Chamber Vacuum: < 0.02 mbar\n• Platinum Thermal Probe: Drift < 100 mK (1 K = 1,000 mK)\n• Compressor Draw: 12.0 – 16.0 A',
      },
    ],
    interactiveConfig: {
      telemetry: [
        { label: 'Liquid Nitrogen Valve', value: '0.104 MPa' },
        { label: 'Cryo-Chamber Vacuum', value: '0.018 mbar' },
        { label: 'Platinum Thermal Probe Drift', value: '0.24 K' },
        { label: 'Compressor Draw', value: '15.8 A' },
      ],
      modules: [
        { id: 'VALVE', label: 'Liquid Nitrogen Valve' },
        { id: 'VACUUM', label: 'Cryo-Chamber Vacuum Seal' },
        { id: 'PROBE', label: 'Platinum Thermal Probe' },
        { id: 'COMP', label: 'Cryo Compressor Unit' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Compare the cooling readings against safe limits and pick the broken part.',
    },
    environmentEffect: 'CRYO_PROBE_ISOLATED',
    validationRule: { type: 'EXACT_STRING', expected: 'PROBE' },
  },
  {
    id: 'Q52',
    chapterNumber: 3,
    obstacleNumber: 11,
    obstacleTitle: 'Diagnostic Laboratory',
    orderIndex: 52,
    category: 'PYTHON_DEBUG',
    title: 'Count & Multiply List (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'TEMI is checking how many sensors are active in the lab. Read the two lines of Python and type the exact number printed.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Find len(sensors) * 3 - 2 and enter the printed whole number.',
      initialCode: 'sensors = [10, 20, 30, 40, 50]\nprint(len(sensors) * 3 - 2)',
      inputLabel: 'Printed Value',
      placeholder: 'Enter whole number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate len(sensors) * 3 - 2 for the Python list sensors.',
    },
    environmentEffect: 'THERMAL_SCRIPT_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 13 },
  },
  {
    id: 'Q53',
    chapterNumber: 3,
    obstacleNumber: 11,
    obstacleTitle: 'Diagnostic Laboratory',
    orderIndex: 53,
    category: 'PHYSICS',
    title: 'Moving Sled Kinetic Energy',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'A heavy memory-core sled is sliding toward the lab door! Find its kinetic energy (in Joules) using the readings below so TEMI can set the magnetic brake.',
    evidenceAssets: [
      {
        id: 'ev-q53-ke',
        title: 'Kinetic Energy Formula',
        type: 'FORMULA',
        content: 'Kinetic Energy KE = 0.5 × m × v² (convert speed to m/s first; 1 m/s = 3.6 km/h).',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'KE = ½ × m × v²',
      readings: [
        { label: 'Sled Mass (m)', value: '16 kg' },
        { label: 'Sled Speed (v)', value: '36 km/h' },
      ],
      unit: 'Joules',
      inputLabel: 'Kinetic Energy (KE)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the sled’s kinetic energy from its mass and speed.',
    },
    environmentEffect: 'MAGNETIC_BRAKE_SET',
    validationRule: { type: 'EXACT_NUMBER', expected: 800 },
  },
  {
    id: 'Q54',
    chapterNumber: 3,
    obstacleNumber: 11,
    obstacleTitle: 'Diagnostic Laboratory',
    orderIndex: 54,
    category: 'WIRING',
    title: 'Connect the Network Cables',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'To link TEMI to its backup memory servers, connect each cable on the left to its matching bridge port using the clues below.',
    evidenceAssets: [
      {
        id: 'ev-q54-net',
        title: 'Network Cable Clues',
        type: 'DIAGRAM',
        content:
          '• Trunk Backup connects to a port number that is DOUBLE Trunk Mirror’s port number.\n• Trunk Mirror does NOT connect to Port 1.\n• Trunk Core connects to an odd-numbered port higher than Trunk Index’s port.\n• Every cable uses its own separate bridge port.',
      },
    ],
    interactiveConfig: {
      sources: [
        { id: 'CORE', label: 'Trunk Core' },
        { id: 'INDEX', label: 'Trunk Index' },
        { id: 'BACKUP', label: 'Trunk Backup' },
        { id: 'MIRROR', label: 'Trunk Mirror' },
      ],
      targets: [
        { id: 'P1', label: 'Bridge Port 1' },
        { id: 'P2', label: 'Bridge Port 2' },
        { id: 'P3', label: 'Bridge Port 3' },
        { id: 'P4', label: 'Bridge Port 4' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Connect the four network cables to their matching bridge ports.',
    },
    environmentEffect: 'ARCHIVE_BRIDGE_ONLINE',
    validationRule: { type: 'MAP_EXACT', expected: { CORE: 'P3', INDEX: 'P1', BACKUP: 'P4', MIRROR: 'P2' } },
  },
  {
    id: 'Q55',
    chapterNumber: 3,
    obstacleNumber: 11,
    obstacleTitle: 'Diagnostic Laboratory',
    orderIndex: 55,
    category: 'LOGIC',
    title: 'Door 11 Switch Puzzle',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Door 11 leads into TEMI’s Memory Core. Flip switches X, Y, Z, and W ON or OFF so all four rules below are true.',
    evidenceAssets: [
      {
        id: 'ev-q55-bool',
        title: 'Door 11 Switch Rules',
        type: 'MANUAL',
        content:
          '1. Exactly TWO switches must be ON.\n2. Gate X and Gate Y must match (both ON or both OFF).\n3. Gate Z and Gate W must match (both ON or both OFF).\n4. If Gate Z is ON, then Gate X must also be ON.',
      },
    ],
    interactiveConfig: {
      mode: 'TOGGLE_SWITCHES',
      ruleDescription: 'Set X, Y, Z, and W so all four rules above are true.',
      switches: [
        { id: 'X', label: 'Gate X' },
        { id: 'Y', label: 'Gate Y' },
        { id: 'Z', label: 'Gate Z' },
        { id: 'W', label: 'Gate W' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Flip switches X, Y, Z, and W to follow all four Door 11 rules.',
    },
    environmentEffect: 'BULKHEAD_11_OPENED',
    validationRule: {
      type: 'ANY_OF_MAPS',
      expectedList: [{ X: true, Y: true, Z: false, W: false }],
    },
  },

  // OBSTACLE 12 — TEMI'S MEMORY CORE (Q56–Q60)
  {
    id: 'Q56',
    chapterNumber: 3,
    obstacleNumber: 12,
    obstacleTitle: "TEMI's Memory Core",
    orderIndex: 56,
    category: 'PYTHON_DEBUG',
    title: 'Score Check Fix (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 35,
    instructions:
      'TEMI’s score check should print `"RESTORED"` when `score` is 80 or higher, but `>` leaves out 80. Change `>` to `>=`.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Change `>` to `>=` so a score of 80 or higher prints "RESTORED".',
      initialCode: 'score = 80\nif score > 80:\n    print("RESTORED")',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Change greater-than to greater-than-or-equal in the Python if line.',
    },
    environmentEffect: 'TEMI_DEFRAG_RESTORED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+score\\s*>=\\s*80\\s*:',
      forbiddenSubstrings: ['score > 80'],
      mustContainAll: ['print("RESTORED")'],
    },
  },
  {
    id: 'Q57',
    chapterNumber: 3,
    obstacleNumber: 12,
    obstacleTitle: "TEMI's Memory Core",
    orderIndex: 57,
    category: 'MEMORY',
    title: 'TEMI 7-Shape Memory Lock',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'TEMI’s memory bank needs a live shape check to reconnect. Watch the 7 shapes flash for 4.5 seconds, then click them in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 4.5,
      sequenceLength: 7,
      previewSequence: ['TRIANGLE', 'CIRCLE', 'SQUARE', 'STAR', 'CIRCLE', 'TRIANGLE', 'SQUARE'],
      palette: [
        { id: 'CIRCLE', label: 'Circle' },
        { id: 'STAR', label: 'Star' },
        { id: 'SQUARE', label: 'Square' },
        { id: 'TRIANGLE', label: 'Triangle' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Watch and repeat the 7-shape memory lock sequence.',
    },
    environmentEffect: 'MEMORY_BANK_DECRYPTED',
    validationRule: {
      type: 'ORDERED_LIST',
      expected: ['TRIANGLE', 'CIRCLE', 'SQUARE', 'STAR', 'CIRCLE', 'TRIANGLE', 'SQUARE'],
    },
  },
  {
    id: 'Q58',
    chapterNumber: 3,
    obstacleNumber: 12,
    obstacleTitle: "TEMI's Memory Core",
    orderIndex: 58,
    category: 'PYTHON_DEBUG',
    title: 'List Position Math (Python)',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'Remember that Python lists start counting positions at `0`! Read the two lines below and type the exact number printed.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Find nums[1] + nums[3] - nums[0] and enter the printed whole number.',
      initialCode: 'nums = [4, 7, 6, 9]\nprint(nums[1] + nums[3] - nums[0])',
      inputLabel: 'Printed Number',
      placeholder: 'Enter whole number',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Compute nums[1] + nums[3] - nums[0] from the Python list [4, 7, 6, 9].',
    },
    environmentEffect: 'CORE_CHECKSUM_MATCHED',
    validationRule: { type: 'EXACT_NUMBER', expected: 12 },
  },
  {
    id: 'Q59',
    chapterNumber: 3,
    obstacleNumber: 12,
    obstacleTitle: "TEMI's Memory Core",
    orderIndex: 59,
    category: 'MAZE',
    title: 'Memory Core Circuit Maze',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'One broken circuit still separates TEMI from its saved memories. Guide the signal from TEMI’s chip (S) to the Memory Bank (G) around the blocked tiles (#).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S.#...', '..#.#.', '#.#.#.', '#...#.', '###.#.', '....#G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find an open path from S to G across the 6x6 maze.',
    },
    environmentEffect: 'NEURAL_BUS_BRIDGED',
    validationRule: {
      type: 'MAZE_GRID',
      grid: ['S.#...', '..#.#.', '#.#.#.', '#...#.', '###.#.', '....#G'],
    },
  },
  {
    id: 'Q60',
    chapterNumber: 3,
    obstacleNumber: 12,
    obstacleTitle: "TEMI's Memory Core",
    orderIndex: 60,
    category: 'DETECTIVE',
    title: 'Why Was TEMI’s Memory Wiped?',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI’s memory is back! Read Dr. Mira Sen’s secret note below to discover WHY TEMI’s memory was cleared at 02:14, and open the airlock to Sector 04.',
    evidenceAssets: [
      {
        id: 'ev-q60-memo',
        title: 'Dr. Mira Sen — Secret Note #PZ-03',
        type: 'RECORD',
        content:
          'NOTE PZ-03 (02:14):\n"TEMI knows the answers to all 100 stations in this building. To keep Project Zero 100% fair with zero hints, clear TEMI’s answer memory before opening Engineering Wing. Let ECHO watch without helping."',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Why was TEMI’s memory cleared on purpose at 02:14?',
      options: [
        { id: 'VIRUS', label: 'A computer virus broke the Archives' },
        { id: 'FAIRNESS', label: 'To keep the test 100% fair with zero hints so players solve every station on their own' },
        { id: 'POWER', label: 'A sudden power surge fried TEMI’s storage drives' },
        { id: 'ACCIDENT', label: 'An intern accidentally deleted the wrong backup disk' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Read Secret Note PZ-03 and select why TEMI’s memory was cleared.',
    },
    environmentEffect: 'SECTOR_03_AIRLOCK_UNLOCKED',
    validationRule: { type: 'EXACT_STRING', expected: 'FAIRNESS' },
    evidenceReward: {
      itemKey: 'ev_directive_pz03',
      title: 'Secret Note #PZ-03',
      category: 'RECORD',
      content: 'Shows Dr. Mira Sen cleared TEMI’s answer memory on purpose so every student gets a fair, zero-hint test.',
    },
  },
];
