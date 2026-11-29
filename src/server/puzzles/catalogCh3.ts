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
    title: 'Dr. Mira Sen’s Workstation M-04',
    difficulty: 'EASY',
    estimatedSeconds: 30,
    instructions:
      'Dr. Mira Sen’s tape led you and TEMI to the Abandoned Office in Sector 03. Read the archive custody rules below, inspect all three desks, and collect the authentic Project Zero micro-drive.',
    evidenceAssets: [
      {
        id: 'ev-q41-note',
        title: 'Archive Custody Memo',
        type: 'DIRECTORY',
        content:
          'Dr. Mira Sen’s Project Zero micro-drive satisfies ALL THREE specs:\n1. Stored at an even-numbered workstation LESS than M-06.\n2. Storage capacity is 64 GB.\n3. Formatted with AES-256 encryption.',
      },
    ],
    interactiveConfig: {
      mode: 'INSPECT_CONTAINERS',
      containers: [
        {
          id: 'm02',
          label: 'Workstation M-02',
          subtitle: 'Bay West',
          compartments: [
            { id: 'm02_1', label: 'Top Folder', item: 'Published optics paper' },
            { id: 'm02_2', label: 'Side Drawer', item: 'Micro-Drive #PZ-12 (4 GB · FAT32)', collectId: 'DRIVE_M02' },
          ],
        },
        {
          id: 'm04',
          label: 'Workstation M-04',
          subtitle: 'Bay Center',
          compartments: [
            { id: 'm04_1', label: 'Desk Blotter', item: 'Handwritten formula napkin' },
            { id: 'm04_2', label: 'Lower Drawer', item: 'Micro-Drive #PZ-04 (64 GB · AES-256)', collectId: 'DRIVE_M04' },
          ],
        },
        {
          id: 'm06',
          label: 'Workstation M-06',
          subtitle: 'Bay East',
          compartments: [
            { id: 'm06_1', label: 'Reference Shelf', item: 'Safety orientation binder' },
            { id: 'm06_2', label: 'Keyboard Tray', item: 'Micro-Drive #PZ-18 (64 GB · FAT32)', collectId: 'DRIVE_M06' },
          ],
        },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Inspect the office desks and collect Dr. Mira Sen’s micro-drive.',
    },
    environmentEffect: 'MIRA_DRIVE_RECOVERED',
    validationRule: { type: 'EXACT_STRING', expected: 'DRIVE_M04' },
    evidenceReward: {
      itemKey: 'ev_mira_microdrive',
      title: 'Dr. Mira Sen Micro-Drive',
      category: 'ITEM',
      content: 'Recovered from Workstation M-04. Contains unredacted Project Zero archive keys.',
    },
  },
  {
    id: 'Q42',
    chapterNumber: 3,
    obstacleNumber: 9,
    obstacleTitle: 'Abandoned Office',
    orderIndex: 42,
    category: 'DETECTIVE',
    title: 'Badge Access Ledger Discrepancy',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI noticed a physically impossible transit between sectors right before the lockdown. Compare each swipe pair against the minimum lift travel times below and identify which entry proves a cloned badge was used.',
    evidenceAssets: [
      {
        id: 'ev-q42-ledger',
        title: 'Minimum Lift Times & Swipe Log',
        type: 'LOG',
        content:
          'Minimum Lift Transit: Sector 01 ↔ Sector 02 = 4 min | Sector 02 ↔ Sector 03 = 4 min | Sector 01 ↔ Sector 03 = 7 min\n\nEntry A · Dr. Sen: Sector 01 (01:54) → Sector 03 (02:02)\nEntry B · R. Nair: Sector 01 (01:57) → Sector 02 (02:02)\nEntry C · K. Rao: Sector 01 (01:58) → Sector 03 (02:03)\nEntry D · S. Kapoor: Sector 02 (01:59) → Sector 03 (02:04)',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Which entry violates the minimum physical lift travel time?',
      options: [
        { id: 'ENTRY_A', label: 'Entry A — Dr. Sen' },
        { id: 'ENTRY_B', label: 'Entry B — R. Nair' },
        { id: 'ENTRY_C', label: 'Entry C — K. Rao' },
        { id: 'ENTRY_D', label: 'Entry D — S. Kapoor' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Pick the badge log entry with an impossible travel time.',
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
    title: 'Witness Statement Contradiction',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Three technicians left frantic voice notes in Dr. Sen’s office about who locked the Archives. Exactly ONE person is lying and the other TWO are telling the truth — figure out who locked the Archives.',
    evidenceAssets: [
      {
        id: 'ev-q43-wit',
        title: 'Emergency Voice Transcripts (Exactly 1 Lie)',
        type: 'RECORD',
        content:
          '• Tech 1 (Arjun): "I did not seal the Archives."\n• Tech 2 (Meera): "Vikram sealed the Archives."\n• Tech 3 (Vikram): "Meera is lying."',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'If exactly ONE of the three technicians is lying and the other two speak the truth, who sealed the Archives?',
      options: [
        { id: 'ARJUN', label: 'Arjun sealed the Archives' },
        { id: 'MEERA', label: 'Meera sealed the Archives' },
        { id: 'VIKRAM', label: 'Vikram sealed the Archives' },
        { id: 'NONE', label: 'None of them — it was automated' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Use the three voice statements to deduce who sealed the Archives.',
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
    title: 'Archive Vault Dual-Token Receptor',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Dr. Mira Sen’s secret archive drawer needs TWO security keys at the same time. Read the key rules below and insert the exact pair required.',
    evidenceAssets: [
      {
        id: 'ev-q44-pol',
        title: 'Vault Dual-Lock Security Rules',
        type: 'MANUAL',
        content:
          'Token Registry:\n• MIRA — Clearance Level 5 · ID #05\n• MAINT — Clearance Level 3 · ID #03\n• CHRONO — Clearance Level 4 · ID #04\n• GUEST — Clearance Level 1 · ID #01\n\nRules: Insert exactly TWO tokens whose Clearance Levels add up to at least 9, with one ODD ID and one EVEN ID.',
      },
    ],
    interactiveConfig: {
      mode: 'MULTI_TOKEN',
      tokens: [
        { id: 'MIRA', label: 'Token MIRA (Lvl 5 · #05)' },
        { id: 'MAINT', label: 'Token MAINT (Lvl 3 · #03)' },
        { id: 'CHRONO', label: 'Token CHRONO (Lvl 4 · #04)' },
        { id: 'GUEST', label: 'Token GUEST (Lvl 1 · #01)' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Choose the two valid security tokens required by the archive key rules.',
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
    title: 'Archive Search Filter Fix (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'TEMI’s Python search script crashed while scanning Dr. Sen’s files, keeping Door 09 locked. Fix the mistake in the `if` line so the function counts every `"ARCHIVED"` record properly.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Fix the Python `if` line so records equal to "ARCHIVED" are counted without errors.',
      initialCode: 'def count_archived(records):\n    n = 0\n    for status in records:\n        if status = "ARCHIVED":\n            n += 1\n    return n',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the syntax error on the Python if line.',
    },
    environmentEffect: 'BULKHEAD_09_OPENED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+status\\s*==\\s*["\']ARCHIVED["\']\\s*:',
      forbiddenSubstrings: ['status = "ARCHIVED"'],
      mustContainAll: ['n += 1', 'return n'],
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
    title: 'Incident Chronology Reconstruction',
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
          '• Ring Calibration finished 8 minutes BEFORE the False Failure Alert.\n• Dr. Sen recorded her Vault Tape 3 minutes AFTER Ring Calibration.\n• TEMI Memory Wipe happened 1 minute AFTER the False Failure Alert.\n• Operator Awakening happened 7 hours AFTER TEMI Memory Wipe.',
      },
    ],
    interactiveConfig: {
      mode: 'ORDER_ITEMS',
      items: [
        { id: 'WIPE', label: 'TEMI Memory Partition Wipe' },
        { id: 'TAPE', label: 'Dr. Mira Sen Records Vault Tape' },
        { id: 'AWAKE', label: 'Operator Awakens in Engineering Wing' },
        { id: 'ALERT', label: 'ECHO Broadcasts False Failure Alert' },
        { id: 'CAL', label: 'Chronosphere Ring Calibration (100% Nominal)' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Arrange the five Chronosphere incident events from earliest to latest.',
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
    title: 'Archive Cabinet C Key Assignment',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Three locked cabinets hold Dr. Mira Sen’s Project Zero papers. Match the three keys (SILVER, COBALT, AMBER) to Chambers 1, 2, and 3 using the clues below.',
    evidenceAssets: [
      {
        id: 'ev-q47-clues',
        title: 'Key Matching Clues',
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
      screenReaderSummary: 'Assign SILVER, COBALT, and AMBER keys to the three archive chambers.',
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
    title: 'Microfilm Shelf Priority Rack',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'TEMI needs the five Project Zero film reels sorted on the scanner rack before it can read them. Place Reels R1–R5 into Slot 1 (top) through Slot 5 (bottom) using the rules below.',
    evidenceAssets: [
      {
        id: 'ev-q48-shelf',
        title: 'Shelf Order Rules',
        type: 'MANUAL',
        content:
          '• Reel R3 goes in the exact middle (Slot 3).\n• Reel R2 sits immediately above Reel R3.\n• Reel R5 sits immediately between Reel R3 and Reel R4.\n• Reel R4 is positioned below Reel R5.',
      },
    ],
    interactiveConfig: {
      mode: 'SEQUENCE_ORDER',
      slotLabels: ['Slot 1', 'Slot 2', 'Slot 3', 'Slot 4', 'Slot 5'],
      items: [
        { id: 'R4', label: 'Reel R4 — Reactor Blueprints' },
        { id: 'R2', label: 'Reel R2 — Comms Relays' },
        { id: 'R5', label: 'Reel R5 — Paradox Field Tests' },
        { id: 'R3', label: 'Reel R3 — TEMI Core Architecture' },
        { id: 'R1', label: 'Reel R1 — Facility Founding Charter' },
      ],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Arrange microfilm reels R1 through R5 into Slots 1 to 5.',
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
    title: 'Accession Index Progression',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Dr. Mira Sen numbered her secret archive folders in a pattern so only sharp thinkers could find the next drawer. Study the folder numbers below and enter the next ID.',
    evidenceAssets: [
      {
        id: 'ev-q49-seq',
        title: 'Accession Index Ledger',
        type: 'LOG',
        content: 'Dossier IDs: 1 → 4 → 10 → 22 → 46 → [?]',
      },
    ],
    interactiveConfig: {
      mode: 'SINGLE_BLANK',
      sequence: ['1', '4', '10', '22', '46', '?'],
      unit: 'ID',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Find the next folder ID in the archive sequence.',
    },
    environmentEffect: 'ACCESSION_INDEX_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 94 },
  },
  {
    id: 'Q50',
    chapterNumber: 3,
    obstacleNumber: 10,
    obstacleTitle: 'Research Archive',
    orderIndex: 50,
    category: 'WIRING',
    title: 'Archive Optical Bus Jumpers',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'The optical fiber readers controlling Door 10 were unplugged during the lockdown. Connect each colored fiber on the left to its matching reader using the guide below.',
    evidenceAssets: [
      {
        id: 'ev-q50-opt',
        title: 'Fiber-Optic Patch Rules',
        type: 'DIAGRAM',
        content:
          '• The shortest wavelength fiber connects to Reader 2.\n• The 530nm fiber connects to the highest-numbered reader.\n• The longest wavelength fiber connects to an odd-numbered reader higher than Reader 1.\n• Every reader receives one unique fiber.',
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
      screenReaderSummary: 'Connect each colored optical fiber to its matching reader.',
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
    title: 'Cryo-Sensor Linearity Fault',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'Inside the Diagnostic Lab, the cooling bay keeps TEMI’s backup memory banks cold. Compare the live readings with the safe limits below and select the broken sensor.',
    evidenceAssets: [
      {
        id: 'ev-q51-cryo',
        title: 'Cryo-Bay Calibration Tolerances',
        type: 'MANUAL',
        content:
          '• Liquid Nitrogen Valve: 90 – 110 kPa\n• Cryo-Chamber Vacuum: < 0.02 mbar\n• Platinum Thermal Probe: Drift < 100 mK\n• Compressor Draw: 12.0 – 16.0 A',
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
      screenReaderSummary: 'Compare the cryo readings against safe limits and pick the failing sensor.',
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
    title: 'Thermal Threshold Counter (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'TEMI is checking the cooling lab’s Python alarm script. Read the code carefully and type the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace the Python script and enter the exact number printed.',
      initialCode: 'temps = [18, 25, 31, 22, 35, 24]\nalerts = [t for t in temps if t > 24]\nprint(len(alerts))',
      inputLabel: 'Printed Alert Count',
      placeholder: 'Enter integer count',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python list comprehension and enter the printed integer.',
    },
    environmentEffect: 'THERMAL_SCRIPT_VERIFIED',
    validationRule: { type: 'EXACT_NUMBER', expected: 3 },
  },
  {
    id: 'Q53',
    chapterNumber: 3,
    obstacleNumber: 11,
    obstacleTitle: 'Diagnostic Laboratory',
    orderIndex: 53,
    category: 'PHYSICS',
    title: 'Kinetic Energy Platform Brake',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'A heavy memory-core sled is gliding toward the lab door. Find its kinetic energy (in Joules) using the readings below so TEMI can set the magnetic brake safely.',
    evidenceAssets: [
      {
        id: 'ev-q53-ke',
        title: 'Magnetic Brake Formula',
        type: 'FORMULA',
        content: 'Kinetic Energy KE = 0.5 × m × v² (convert speed to m/s first; 1 m/s = 3.6 km/h).',
      },
    ],
    interactiveConfig: {
      formulaDisplay: 'KE = ½ × m × v²',
      readings: [
        { label: 'Sled Mass (m)', value: '12 kg' },
        { label: 'Sled Speed (v)', value: '18 km/h' },
      ],
      unit: 'Joules',
      inputLabel: 'Kinetic Energy (KE)',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Calculate the sled’s kinetic energy from its mass and speed.',
    },
    environmentEffect: 'MAGNETIC_BRAKE_SET',
    validationRule: { type: 'EXACT_NUMBER', expected: 150 },
  },
  {
    id: 'Q54',
    chapterNumber: 3,
    obstacleNumber: 11,
    obstacleTitle: 'Diagnostic Laboratory',
    orderIndex: 54,
    category: 'WIRING',
    title: 'Archive Network Bridge Reroute',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'To link TEMI to its backup memory servers, connect each network cable on the left to its right bridge port using the table below.',
    evidenceAssets: [
      {
        id: 'ev-q54-net',
        title: 'Archive Network Trunk Rules',
        type: 'DIAGRAM',
        content:
          '• Trunk Backup connects to a port number exactly DOUBLE Trunk Mirror’s port number.\n• Trunk Mirror does NOT connect to Port 1.\n• Trunk Core connects to an odd-numbered port higher than Trunk Index’s port.\n• Every trunk uses a unique bridge port.',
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
      screenReaderSummary: 'Connect the four network trunks to their matching bridge ports.',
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
    title: 'Optical Gate Boolean Interlock',
    difficulty: 'HARD',
    estimatedSeconds: 55,
    instructions:
      'Door 11 guards the entrance to TEMI’s Memory Core. Set switches X, Y, Z, and W ON or OFF so both safety rules below are followed.',
    evidenceAssets: [
      {
        id: 'ev-q55-bool',
        title: 'Door 11 Switch Rules',
        type: 'MANUAL',
        content:
          '1. Exactly TWO switches must be ON.\n2. Gate X and Gate Y must have the SAME state (both ON or both OFF).\n3. Gate Z and Gate W must have the SAME state (both ON or both OFF).\n4. If Gate Z is ON, then Gate X must also be ON.',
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
      screenReaderSummary: 'Toggle switches X, Y, Z, and W to satisfy the Door 11 rules.',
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
    title: 'TEMI Memory Defragmenter Patch (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 55,
    instructions:
      'We are inside TEMI’s Memory Core! Its repair Python script crashes with a syntax error and also rejects a score of exactly 80. Fix the `if` line so 80 or higher returns `"RESTORED"`.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'PATCH',
      objective: 'Fix the Python `if` line so integrity of 80 or higher returns "RESTORED".',
      initialCode: 'def restore_sector(integrity):\n    if integrity > 80\n        return "RESTORED"\n    return "LOCKED"',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Fix the syntax and boundary check on the Python if line.',
    },
    environmentEffect: 'TEMI_DEFRAG_RESTORED',
    validationRule: {
      type: 'PYTHON_PATCH',
      requiredPattern: 'if\\s+integrity\\s*>=\\s*80\\s*:',
      forbiddenSubstrings: ['integrity > 80'],
      mustContainAll: ['def restore_sector(integrity):', 'return "RESTORED"'],
    },
  },
  {
    id: 'Q57',
    chapterNumber: 3,
    obstacleNumber: 12,
    obstacleTitle: "TEMI's Memory Core",
    orderIndex: 57,
    category: 'MEMORY',
    title: 'TEMI Fragmented Core Recall',
    difficulty: 'HARD',
    estimatedSeconds: 50,
    instructions:
      'TEMI’s memory bank needs a live handshake to reconnect. Watch the 7 symbols flash for 5 seconds, then click them in the exact same order.',
    evidenceAssets: [],
    interactiveConfig: {
      displayDurationSec: 5,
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
      screenReaderSummary: 'Watch and repeat the 7-symbol TEMI memory core handshake.',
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
    title: 'TEMI Dictionary Checksum Trace (Python)',
    difficulty: 'MEDIUM',
    estimatedSeconds: 45,
    instructions:
      'TEMI’s core checks its memory files with a short Python script. Read the code carefully and type the exact number it prints.',
    evidenceAssets: [PYTHON_SYNTAX_REFERENCE],
    interactiveConfig: {
      mode: 'OUTPUT',
      objective: 'Trace the Python dictionary calculation and enter the printed integer.',
      initialCode: 'weights = {"A": 4, "B": 9, "C": 5}\nresult = weights["A"] * weights["C"] + weights["B"]\nprint(result)',
      inputLabel: 'Printed Integer',
      placeholder: 'Enter integer result',
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Trace the Python dictionary code and enter the printed integer.',
    },
    environmentEffect: 'CORE_CHECKSUM_MATCHED',
    validationRule: { type: 'EXACT_NUMBER', expected: 29 },
  },
  {
    id: 'Q59',
    chapterNumber: 3,
    obstacleNumber: 12,
    obstacleTitle: "TEMI's Memory Core",
    orderIndex: 59,
    category: 'MAZE',
    title: 'Memory Core Neural Bus Grid',
    difficulty: 'MEDIUM',
    estimatedSeconds: 50,
    instructions:
      'One broken circuit still separates TEMI from its saved memories. Guide the signal from TEMI’s processor (S) to the Archive Memory Bank (G) around the blocked tiles (#).',
    evidenceAssets: [],
    interactiveConfig: {
      mode: 'GRID_PATH',
      grid: ['S.#..', '..#..', '#.##.', '#....', '...#G'],
    },
    accessibilityConfig: {
      keyboardSupported: true,
      screenReaderSummary: 'Plot an open path from S to G across TEMI’s 5x5 neural bus grid.',
    },
    environmentEffect: 'NEURAL_BUS_BRIDGED',
    validationRule: {
      type: 'MAZE_GRID',
      grid: ['S.#..', '..#..', '#.##.', '#....', '...#G'],
    },
  },
  {
    id: 'Q60',
    chapterNumber: 3,
    obstacleNumber: 12,
    obstacleTitle: "TEMI's Memory Core",
    orderIndex: 60,
    category: 'DETECTIVE',
    title: 'Sealed Project Zero Lab Dossier',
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
          'NOTE PZ-03 (02:14):\n"TEMI knows the answers to all 100 stations in this building. To keep Phase One 100% fair with zero hints, clear TEMI’s answer memory before opening Engineering Wing. Let ECHO watch without interfering."',
      },
    ],
    interactiveConfig: {
      mode: 'CHOICE',
      question: 'Why was TEMI’s memory cleared on purpose at 02:14?',
      options: [
        { id: 'VIRUS', label: 'A hostile external cyberattack corrupted the Archives' },
        { id: 'FAIRNESS', label: 'To preserve zero-hint fairness so candidates solve the facility independently' },
        { id: 'POWER', label: 'A sudden voltage surge fried TEMI’s storage drives' },
        { id: 'ACCIDENT', label: 'An intern accidentally formatted the wrong backup disk' },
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
      title: 'Classified Directive #PZ-03',
      category: 'RECORD',
      content: 'Confirms Dr. Mira Sen intentionally partitioned TEMI’s cache to guarantee an unassisted test.',
    },
  },
];
