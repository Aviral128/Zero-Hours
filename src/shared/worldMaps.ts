import type { SectorId, SectorMapDef } from './types.ts';

export const SECTOR_BY_CHAPTER: Record<number, SectorId> = {
  1: 'SECTOR_1_ENGINEERING',
  2: 'SECTOR_2_COMMS',
  3: 'SECTOR_3_ARCHIVES',
  4: 'SECTOR_4_TEMPORAL',
  5: 'SECTOR_5_CHRONOSPHERE',
};

/**
 * Optional 2.5D extrusion height metadata (in world pixels).
 * Maps or individual walls/props may optionally specify a numeric `height` field;
 * when omitted, these sensible defaults ensure full backwards compatibility.
 */
export const DEFAULT_WALL_HEIGHT = 44;
export const DEFAULT_GLASS_WALL_HEIGHT = 40;
export const DEFAULT_DOOR_HEIGHT = 42;

export const PROP_DEFAULT_HEIGHTS = {
  DESK: 16,
  CRATE: 18,
  HOLO_TABLE: 22,
  RING_BASE: 24,
  SERVER: 38,
  TANK: 40,
  PILLAR: 48,
} as const;

export type WorldPropKind = keyof typeof PROP_DEFAULT_HEIGHTS;

export const STATION_DEFAULT_HEIGHTS = {
  DESK: 16,
  WIRING_BOX: 20,
  CONSOLE: 22,
  TERMINAL: 26,
  DOOR_PANEL: 28,
  CHRONOSPHERE_RING: 28,
  CABINET: 34,
  REACTOR: 36,
} as const;

export type WorldStationKind = keyof typeof STATION_DEFAULT_HEIGHTS;

export function getWallHeight(wall: { glass?: boolean; height?: number }): number {
  if (typeof wall.height === 'number' && Number.isFinite(wall.height) && wall.height > 0) {
    return wall.height;
  }
  return wall.glass ? DEFAULT_GLASS_WALL_HEIGHT : DEFAULT_WALL_HEIGHT;
}

export function getPropHeight(prop: { kind: WorldPropKind; height?: number }): number {
  if (typeof prop.height === 'number' && Number.isFinite(prop.height) && prop.height > 0) {
    return prop.height;
  }
  return PROP_DEFAULT_HEIGHTS[prop.kind] ?? 24;
}

export function getStationHeight(station: { kind: WorldStationKind; height?: number }): number {
  if (typeof station.height === 'number' && Number.isFinite(station.height) && station.height > 0) {
    return station.height;
  }
  return STATION_DEFAULT_HEIGHTS[station.kind] ?? 22;
}

function buildFourRoomSector(params: {
  sectorId: SectorId;
  chapterNumber: number;
  title: string;
  subtitle: string;
  accentHex: string;
  ambientHex: string;
  roomNames: [string, string, string, string];
  roomIds: [string, string, string, string];
  floorTones: [
    'STEEL' | 'LAB' | 'GLASS' | 'CORRIDOR' | 'REACTOR',
    'STEEL' | 'LAB' | 'GLASS' | 'CORRIDOR' | 'REACTOR',
    'STEEL' | 'LAB' | 'GLASS' | 'CORRIDOR' | 'REACTOR',
    'STEEL' | 'LAB' | 'GLASS' | 'CORRIDOR' | 'REACTOR'
  ];
  baseObstacle: number;
  interactables: Array<{
    challengeId: string;
    obstacleOffset: 0 | 1 | 2 | 3;
    slotInRoom: 0 | 1 | 2 | 3 | 4;
    label: string;
    kind:
      | 'DESK'
      | 'DOOR_PANEL'
      | 'WIRING_BOX'
      | 'TERMINAL'
      | 'CABINET'
      | 'CONSOLE'
      | 'REACTOR'
      | 'CHRONOSPHERE_RING';
  }>;
  exitLabel?: string;
}): SectorMapDef {
  // 1600 x 960 interconnected 4-chamber facility layout with 5 well-spaced stations per room (20 per sector = 100 total):
  const roomCoords: Record<number, { cx: number; cy: number; slots: Array<[number, number]> }> = {
    0: {
      cx: 410,
      cy: 250,
      slots: [
        [245, 145],
        [435, 145],
        [670, 155],
        [565, 360],
        [665, 275],
      ],
    },
    1: {
      cx: 1190,
      cy: 250,
      slots: [
        [960, 150],
        [1185, 145],
        [1460, 185],
        [1415, 345],
        [1070, 360],
      ],
    },
    2: {
      cx: 1190,
      cy: 710,
      slots: [
        [1360, 595],
        [1465, 695],
        [1270, 815],
        [1050, 815],
        [935, 710],
      ],
    },
    3: {
      cx: 410,
      cy: 710,
      slots: [
        [650, 605],
        [645, 805],
        [440, 815],
        [320, 605],
        [285, 760],
      ],
    },
  };

  return {
    sectorId: params.sectorId,
    chapterNumber: params.chapterNumber,
    title: params.title,
    subtitle: params.subtitle,
    width: 1600,
    height: 960,
    spawnX: 170,
    spawnY: 310,
    accentHex: params.accentHex,
    ambientHex: params.ambientHex,
    rooms: [
      { id: params.roomIds[0], name: params.roomNames[0], x: 60, y: 60, width: 700, height: 380, floorTone: params.floorTones[0] },
      { id: params.roomIds[1], name: params.roomNames[1], x: 840, y: 60, width: 700, height: 380, floorTone: params.floorTones[1] },
      { id: params.roomIds[2], name: params.roomNames[2], x: 840, y: 520, width: 700, height: 380, floorTone: params.floorTones[2] },
      { id: params.roomIds[3], name: params.roomNames[3], x: 60, y: 520, width: 700, height: 380, floorTone: params.floorTones[3] },
    ],
    walls: [
      { x: 0, y: 0, w: 1600, h: 60 },
      { x: 0, y: 900, w: 1600, h: 60 },
      { x: 0, y: 0, w: 60, h: 960 },
      { x: 1540, y: 0, w: 60, h: 960 },
      { x: 760, y: 60, w: 80, h: 140 },
      { x: 760, y: 300, w: 80, h: 140, glass: true },
      { x: 60, y: 440, w: 780, h: 80, glass: true },
      { x: 840, y: 440, w: 300, h: 80 },
      { x: 1240, y: 440, w: 300, h: 80, glass: true },
      { x: 760, y: 520, w: 80, h: 140, glass: true },
      { x: 760, y: 760, w: 80, h: 140 },
    ],
    props: [
      { x: 110, y: 110, w: 72, h: 42, kind: 'SERVER' },
      { x: 335, y: 340, w: 130, h: 56, kind: 'HOLO_TABLE' },
      { x: 565, y: 95, w: 54, h: 54, kind: 'TANK' },
      { x: 910, y: 335, w: 100, h: 46, kind: 'DESK' },
      { x: 1335, y: 95, w: 90, h: 46, kind: 'SERVER' },
      { x: 1160, y: 245, w: 60, h: 60, kind: 'PILLAR' },
      { x: 1430, y: 785, w: 68, h: 62, kind: 'TANK' },
      { x: 1120, y: 625, w: 120, h: 52, kind: 'HOLO_TABLE' },
      { x: 905, y: 555, w: 64, h: 44, kind: 'CRATE' },
      { x: 475, y: 610, w: 70, h: 70, kind: params.chapterNumber === 5 ? 'RING_BASE' : 'PILLAR' },
      { x: 105, y: 810, w: 95, h: 48, kind: 'SERVER' },
    ],
    doors: [
      {
        id: `${params.sectorId}_door_1`,
        unlockAfterObstacle: params.baseObstacle,
        x: 760,
        y: 200,
        width: 80,
        height: 100,
        orientation: 'V',
        label: `Bulkhead ${params.baseObstacle}`,
      },
      {
        id: `${params.sectorId}_door_2`,
        unlockAfterObstacle: params.baseObstacle + 1,
        x: 1140,
        y: 440,
        width: 100,
        height: 80,
        orientation: 'H',
        label: `Bulkhead ${params.baseObstacle + 1}`,
      },
      {
        id: `${params.sectorId}_door_3`,
        unlockAfterObstacle: params.baseObstacle + 2,
        x: 760,
        y: 660,
        width: 80,
        height: 100,
        orientation: 'V',
        label: `Bulkhead ${params.baseObstacle + 2}`,
      },
    ],
    interactables: params.interactables.map((item) => {
      const coords = roomCoords[item.obstacleOffset].slots[item.slotInRoom];
      return {
        id: `node_${item.challengeId}`,
        challengeId: item.challengeId,
        obstacleNumber: params.baseObstacle + item.obstacleOffset,
        label: item.label,
        kind: item.kind,
        x: coords[0],
        y: coords[1],
        roomId: params.roomIds[item.obstacleOffset],
      };
    }),
    exitElevator: params.exitLabel
      ? {
          x: 150,
          y: 700,
          unlockAfterObstacle: params.baseObstacle + 3,
          targetChapter: params.chapterNumber + 1,
          label: params.exitLabel,
        }
      : undefined,
  };
}

export const WORLD_MAPS: Record<SectorId, SectorMapDef> = {
  SECTOR_1_ENGINEERING: buildFourRoomSector({
    sectorId: 'SECTOR_1_ENGINEERING',
    chapterNumber: 1,
    title: 'Engineering Wing',
    subtitle: 'Chapter One — The Awakening',
    accentHex: '#35D9FF',
    ambientHex: '#0F1826',
    roomIds: [
      'engineering_entrance',
      'engineering_power_station',
      'engineering_security_corridor',
      'engineering_elevator_bay',
    ],
    roomNames: ['Sealed Entrance', 'Power Station', 'Security Corridor', 'Elevator Bay'],
    floorTones: ['LAB', 'STEEL', 'CORRIDOR', 'STEEL'],
    baseObstacle: 1,
    exitLabel: 'Sector 02 Elevator',
    interactables: [
      { challengeId: 'Q01', obstacleOffset: 0, slotInRoom: 0, label: 'Workstation Desks A–C', kind: 'DESK' },
      { challengeId: 'Q02', obstacleOffset: 0, slotInRoom: 1, label: 'Entrance Seal Receptor', kind: 'DOOR_PANEL' },
      { challengeId: 'Q03', obstacleOffset: 0, slotInRoom: 2, label: 'Emergency Conduit Box', kind: 'WIRING_BOX' },
      { challengeId: 'Q04', obstacleOffset: 0, slotInRoom: 3, label: 'Turbine Spin-Up Gauge', kind: 'CONSOLE' },
      { challengeId: 'Q05', obstacleOffset: 0, slotInRoom: 4, label: 'TEMI Boot Script Deck', kind: 'TERMINAL' },

      { challengeId: 'Q06', obstacleOffset: 1, slotInRoom: 0, label: 'High-Voltage Power Bus', kind: 'WIRING_BOX' },
      { challengeId: 'Q07', obstacleOffset: 1, slotInRoom: 1, label: 'Transformer Load Rig', kind: 'CONSOLE' },
      { challengeId: 'Q08', obstacleOffset: 1, slotInRoom: 2, label: 'Thermal Diagnostic Bay', kind: 'TERMINAL' },
      { challengeId: 'Q09', obstacleOffset: 1, slotInRoom: 3, label: 'Generator Interlocks', kind: 'CONSOLE' },
      { challengeId: 'Q10', obstacleOffset: 1, slotInRoom: 4, label: 'Capacitor Charge Meter', kind: 'TERMINAL' },

      { challengeId: 'Q11', obstacleOffset: 2, slotInRoom: 0, label: 'Relay Sequence Panel', kind: 'CONSOLE' },
      { challengeId: 'Q12', obstacleOffset: 2, slotInRoom: 1, label: 'Bulkhead Cipher Keypad', kind: 'DOOR_PANEL' },
      { challengeId: 'Q13', obstacleOffset: 2, slotInRoom: 2, label: 'Optical Glyph Scanner', kind: 'TERMINAL' },
      { challengeId: 'Q14', obstacleOffset: 2, slotInRoom: 3, label: 'Sensor Loop Debugger', kind: 'TERMINAL' },
      { challengeId: 'Q15', obstacleOffset: 2, slotInRoom: 4, label: 'Shift Breach Ledger', kind: 'DESK' },

      { challengeId: 'Q16', obstacleOffset: 3, slotInRoom: 0, label: 'Maintenance Duct Grid', kind: 'CONSOLE' },
      { challengeId: 'Q17', obstacleOffset: 3, slotInRoom: 1, label: 'Elevator Drive Junction', kind: 'WIRING_BOX' },
      { challengeId: 'Q18', obstacleOffset: 3, slotInRoom: 2, label: 'Counterweight Physics Rig', kind: 'CONSOLE' },
      { challengeId: 'Q19', obstacleOffset: 3, slotInRoom: 3, label: 'Brake Logic Terminal', kind: 'TERMINAL' },
      { challengeId: 'Q20', obstacleOffset: 3, slotInRoom: 4, label: 'Elevator Override Keypad', kind: 'DOOR_PANEL' },
    ],
  }),

  SECTOR_2_COMMS: buildFourRoomSector({
    sectorId: 'SECTOR_2_COMMS',
    chapterNumber: 2,
    title: 'Communications Laboratory',
    subtitle: 'Chapter Two — The Lost Signal',
    accentHex: '#35D9FF',
    ambientHex: '#0E1B2D',
    roomIds: [
      'comms_office',
      'comms_receiver_chamber',
      'comms_resonance_engine',
      'comms_transmission_vault',
    ],
    roomNames: ['Communications Office', 'Receiver Chamber', 'Resonance Engine', 'Transmission Vault'],
    floorTones: ['LAB', 'GLASS', 'REACTOR', 'STEEL'],
    baseObstacle: 5,
    exitLabel: 'Archives Access Lift',
    interactables: [
      { challengeId: 'Q21', obstacleOffset: 0, slotInRoom: 0, label: 'Signal Intercept Cabinet', kind: 'CABINET' },
      { challengeId: 'Q22', obstacleOffset: 0, slotInRoom: 1, label: 'Audio Log Indexer', kind: 'TERMINAL' },
      { challengeId: 'Q23', obstacleOffset: 0, slotInRoom: 2, label: 'Comms Occupancy Audit', kind: 'DESK' },
      { challengeId: 'Q24', obstacleOffset: 0, slotInRoom: 3, label: 'Carrier Wave Analyzer', kind: 'CONSOLE' },
      { challengeId: 'Q25', obstacleOffset: 0, slotInRoom: 4, label: 'Packet Checksum Console', kind: 'TERMINAL' },

      { challengeId: 'Q26', obstacleOffset: 1, slotInRoom: 0, label: 'Cipher Transmission Lock', kind: 'DOOR_PANEL' },
      { challengeId: 'Q27', obstacleOffset: 1, slotInRoom: 1, label: 'Dish Patch Matrix', kind: 'WIRING_BOX' },
      { challengeId: 'Q28', obstacleOffset: 1, slotInRoom: 2, label: 'Primary Carrier Sync', kind: 'CONSOLE' },
      { challengeId: 'Q29', obstacleOffset: 1, slotInRoom: 3, label: 'Wavelength Calibrator', kind: 'CONSOLE' },
      { challengeId: 'Q30', obstacleOffset: 1, slotInRoom: 4, label: 'Noise Floor Diagnostics', kind: 'TERMINAL' },

      { challengeId: 'Q31', obstacleOffset: 2, slotInRoom: 0, label: 'Silent Carrier Array', kind: 'CONSOLE' },
      { challengeId: 'Q32', obstacleOffset: 2, slotInRoom: 1, label: 'Amplifier Gain Meter', kind: 'TERMINAL' },
      { challengeId: 'Q33', obstacleOffset: 2, slotInRoom: 2, label: 'XOR Firewall Switches', kind: 'CONSOLE' },
      { challengeId: 'Q34', obstacleOffset: 2, slotInRoom: 3, label: 'Band Filter Python Deck', kind: 'TERMINAL' },
      { challengeId: 'Q35', obstacleOffset: 2, slotInRoom: 4, label: 'ECHO Pulse Recall Pad', kind: 'TERMINAL' },

      { challengeId: 'Q36', obstacleOffset: 3, slotInRoom: 0, label: 'Vault Bus Analyzer', kind: 'TERMINAL' },
      { challengeId: 'Q37', obstacleOffset: 3, slotInRoom: 1, label: 'Quarantine Routing Grid', kind: 'CONSOLE' },
      { challengeId: 'Q38', obstacleOffset: 3, slotInRoom: 2, label: 'Harmonic Counterbalance', kind: 'CONSOLE' },
      { challengeId: 'Q39', obstacleOffset: 3, slotInRoom: 3, label: 'Vault String Decoder', kind: 'TERMINAL' },
      { challengeId: 'Q40', obstacleOffset: 3, slotInRoom: 4, label: 'Encrypted Vault Tape Deck', kind: 'DESK' },
    ],
  }),

  SECTOR_3_ARCHIVES: buildFourRoomSector({
    sectorId: 'SECTOR_3_ARCHIVES',
    chapterNumber: 3,
    title: 'Research Archives',
    subtitle: 'Chapter Three — The Missing Scientist',
    accentHex: '#8B5CF6',
    ambientHex: '#13162A',
    roomIds: [
      'archives_abandoned_office',
      'archives_main_stacks',
      'archives_diagnostic_lab',
      'archives_temi_memory_core',
    ],
    roomNames: ['Abandoned Office', 'Research Archive', 'Diagnostic Laboratory', "TEMI's Memory Core"],
    floorTones: ['LAB', 'STEEL', 'GLASS', 'REACTOR'],
    baseObstacle: 9,
    exitLabel: 'Temporal Sector Airlock',
    interactables: [
      { challengeId: 'Q41', obstacleOffset: 0, slotInRoom: 0, label: 'Workstation M-04', kind: 'DESK' },
      { challengeId: 'Q42', obstacleOffset: 0, slotInRoom: 1, label: 'Badge Access Ledger', kind: 'TERMINAL' },
      { challengeId: 'Q43', obstacleOffset: 0, slotInRoom: 2, label: 'Testimony Audit Desk', kind: 'DESK' },
      { challengeId: 'Q44', obstacleOffset: 0, slotInRoom: 3, label: 'Archive Vault Receptor', kind: 'DOOR_PANEL' },
      { challengeId: 'Q45', obstacleOffset: 0, slotInRoom: 4, label: 'Search Indexer Script', kind: 'TERMINAL' },

      { challengeId: 'Q46', obstacleOffset: 1, slotInRoom: 0, label: 'Incident Timeline Board', kind: 'TERMINAL' },
      { challengeId: 'Q47', obstacleOffset: 1, slotInRoom: 1, label: 'Archive Cabinet C', kind: 'CABINET' },
      { challengeId: 'Q48', obstacleOffset: 1, slotInRoom: 2, label: 'Microfilm Priority Rack', kind: 'CONSOLE' },
      { challengeId: 'Q49', obstacleOffset: 1, slotInRoom: 3, label: 'Accession Index Counter', kind: 'TERMINAL' },
      { challengeId: 'Q50', obstacleOffset: 1, slotInRoom: 4, label: 'Optical Bus Jumpers', kind: 'WIRING_BOX' },

      { challengeId: 'Q51', obstacleOffset: 2, slotInRoom: 0, label: 'Cryo-Sensor Rig', kind: 'TERMINAL' },
      { challengeId: 'Q52', obstacleOffset: 2, slotInRoom: 1, label: 'Threshold Python Script', kind: 'TERMINAL' },
      { challengeId: 'Q53', obstacleOffset: 2, slotInRoom: 2, label: 'Kinetic Brake Gauge', kind: 'CONSOLE' },
      { challengeId: 'Q54', obstacleOffset: 2, slotInRoom: 3, label: 'Archive Network Bridge', kind: 'WIRING_BOX' },
      { challengeId: 'Q55', obstacleOffset: 2, slotInRoom: 4, label: 'Optical Gate Switches', kind: 'CONSOLE' },

      { challengeId: 'Q56', obstacleOffset: 3, slotInRoom: 0, label: 'TEMI Defrag Script Deck', kind: 'TERMINAL' },
      { challengeId: 'Q57', obstacleOffset: 3, slotInRoom: 1, label: 'Fragmented Memory Bank', kind: 'CONSOLE' },
      { challengeId: 'Q58', obstacleOffset: 3, slotInRoom: 2, label: 'Checksum Dict Terminal', kind: 'TERMINAL' },
      { challengeId: 'Q59', obstacleOffset: 3, slotInRoom: 3, label: 'Neural Bus Maze Core', kind: 'CONSOLE' },
      { challengeId: 'Q60', obstacleOffset: 3, slotInRoom: 4, label: 'Sealed Lab Dossier', kind: 'DESK' },
    ],
  }),

  SECTOR_4_TEMPORAL: buildFourRoomSector({
    sectorId: 'SECTOR_4_TEMPORAL',
    chapterNumber: 4,
    title: 'Temporal Sector',
    subtitle: 'Chapter Four — The Paradox',
    accentHex: '#8B5CF6',
    ambientHex: '#15122B',
    roomIds: [
      'temporal_storage',
      'temporal_logic_chamber',
      'temporal_resonance_bridge',
      'temporal_distorted_passage',
    ],
    roomNames: ['Temporal Storage', 'Logic Chamber', 'Resonance Bridge', 'Distorted Passage'],
    floorTones: ['GLASS', 'LAB', 'CORRIDOR', 'REACTOR'],
    baseObstacle: 13,
    exitLabel: 'Central Chamber Blast Door',
    interactables: [
      { challengeId: 'Q61', obstacleOffset: 0, slotInRoom: 0, label: 'Containment Lockers', kind: 'CABINET' },
      { challengeId: 'Q62', obstacleOffset: 0, slotInRoom: 1, label: 'Mirror Optical Lock', kind: 'DOOR_PANEL' },
      { challengeId: 'Q63', obstacleOffset: 0, slotInRoom: 2, label: 'Drift Interval Array', kind: 'TERMINAL' },
      { challengeId: 'Q64', obstacleOffset: 0, slotInRoom: 3, label: 'Pendulum Ratio Rig', kind: 'CONSOLE' },
      { challengeId: 'Q65', obstacleOffset: 0, slotInRoom: 4, label: 'Time-Shift Python Deck', kind: 'TERMINAL' },

      { challengeId: 'Q66', obstacleOffset: 1, slotInRoom: 0, label: 'Platform Sync Deck', kind: 'CONSOLE' },
      { challengeId: 'Q67', obstacleOffset: 1, slotInRoom: 1, label: 'ECHO Telemetry Audit', kind: 'TERMINAL' },
      { challengeId: 'Q68', obstacleOffset: 1, slotInRoom: 2, label: 'Tri-Chamber Key Lock', kind: 'DOOR_PANEL' },
      { challengeId: 'Q69', obstacleOffset: 1, slotInRoom: 3, label: 'Resonance Matrix Dial', kind: 'TERMINAL' },
      { challengeId: 'Q70', obstacleOffset: 1, slotInRoom: 4, label: 'Temporal Flash Memory', kind: 'CONSOLE' },

      { challengeId: 'Q71', obstacleOffset: 2, slotInRoom: 0, label: 'Dual-Channel Harmonics', kind: 'CONSOLE' },
      { challengeId: 'Q72', obstacleOffset: 2, slotInRoom: 1, label: 'Phase Accumulator Code', kind: 'TERMINAL' },
      { challengeId: 'Q73', obstacleOffset: 2, slotInRoom: 2, label: 'Paradox Rhythm Console', kind: 'CONSOLE' },
      { challengeId: 'Q74', obstacleOffset: 2, slotInRoom: 3, label: 'Bridge Conduit Panel', kind: 'WIRING_BOX' },
      { challengeId: 'Q75', obstacleOffset: 2, slotInRoom: 4, label: 'Power Dissipation Rig', kind: 'CONSOLE' },

      { challengeId: 'Q76', obstacleOffset: 3, slotInRoom: 0, label: 'Rotating Conduit Matrix', kind: 'CONSOLE' },
      { challengeId: 'Q77', obstacleOffset: 3, slotInRoom: 1, label: 'Paradox Balance Scales', kind: 'CONSOLE' },
      { challengeId: 'Q78', obstacleOffset: 3, slotInRoom: 2, label: 'Archive Discrepancy Log', kind: 'TERMINAL' },
      { challengeId: 'Q79', obstacleOffset: 3, slotInRoom: 3, label: 'Event Filter Script', kind: 'TERMINAL' },
      { challengeId: 'Q80', obstacleOffset: 3, slotInRoom: 4, label: 'ECHO Signature Terminal', kind: 'DESK' },
    ],
  }),

  SECTOR_5_CHRONOSPHERE: buildFourRoomSector({
    sectorId: 'SECTOR_5_CHRONOSPHERE',
    chapterNumber: 5,
    title: 'Central Chronosphere Chamber',
    subtitle: 'Chapter Five — Zero Hour',
    accentHex: '#35D9FF',
    ambientHex: '#0A1224',
    roomIds: [
      'central_final_lab',
      'central_project_zero_terminal',
      'central_temporal_reactor',
      'central_final_protocol',
    ],
    roomNames: ['Final Laboratory', 'Project Zero Terminal', 'Temporal Reactor', 'Central Ring Platform'],
    floorTones: ['LAB', 'GLASS', 'REACTOR', 'REACTOR'],
    baseObstacle: 17,
    interactables: [
      { challengeId: 'Q81', obstacleOffset: 0, slotInRoom: 0, label: 'Central Vault Lockers', kind: 'CABINET' },
      { challengeId: 'Q82', obstacleOffset: 0, slotInRoom: 1, label: 'Research Log Comparator', kind: 'DESK' },
      { challengeId: 'Q83', obstacleOffset: 0, slotInRoom: 2, label: 'Reactor Energy Core', kind: 'CONSOLE' },
      { challengeId: 'Q84', obstacleOffset: 0, slotInRoom: 3, label: 'Containment Ring Counter', kind: 'TERMINAL' },
      { challengeId: 'Q85', obstacleOffset: 0, slotInRoom: 4, label: 'Ignition Bus Matrix', kind: 'WIRING_BOX' },

      { challengeId: 'Q86', obstacleOffset: 1, slotInRoom: 0, label: 'Reactor Permission Deck', kind: 'CONSOLE' },
      { challengeId: 'Q87', obstacleOffset: 1, slotInRoom: 1, label: 'Project Zero Auth Code', kind: 'TERMINAL' },
      { challengeId: 'Q88', obstacleOffset: 1, slotInRoom: 2, label: 'Triple Archive Lock', kind: 'DOOR_PANEL' },
      { challengeId: 'Q89', obstacleOffset: 1, slotInRoom: 3, label: 'Coolant Loop Telemetry', kind: 'TERMINAL' },
      { challengeId: 'Q90', obstacleOffset: 1, slotInRoom: 4, label: 'Project Zero Timeline', kind: 'DESK' },

      { challengeId: 'Q91', obstacleOffset: 2, slotInRoom: 0, label: 'Plasma Routing Maze', kind: 'REACTOR' },
      { challengeId: 'Q92', obstacleOffset: 2, slotInRoom: 1, label: 'Ring Display Telemetry', kind: 'TERMINAL' },
      { challengeId: 'Q93', obstacleOffset: 2, slotInRoom: 2, label: 'Harmonic Ratio Dial', kind: 'CONSOLE' },
      { challengeId: 'Q94', obstacleOffset: 2, slotInRoom: 3, label: 'Resonance Python Sim', kind: 'TERMINAL' },
      { challengeId: 'Q95', obstacleOffset: 2, slotInRoom: 4, label: 'Central Energy Conduits', kind: 'CONSOLE' },

      { challengeId: 'Q96', obstacleOffset: 3, slotInRoom: 0, label: 'Temporal Mass Scales', kind: 'CONSOLE' },
      { challengeId: 'Q97', obstacleOffset: 3, slotInRoom: 1, label: 'Zero Hour Glyph Core', kind: 'CONSOLE' },
      { challengeId: 'Q98', obstacleOffset: 3, slotInRoom: 2, label: 'Director Sealed Dossier', kind: 'DESK' },
      { challengeId: 'Q99', obstacleOffset: 3, slotInRoom: 3, label: 'Memory Synthesis Deck', kind: 'CONSOLE' },
      { challengeId: 'Q100', obstacleOffset: 3, slotInRoom: 4, label: 'Central Temporal Ring', kind: 'CHRONOSPHERE_RING' },
    ],
  }),

  MOCK_TRAINING_SECTOR: {
    sectorId: 'MOCK_TRAINING_SECTOR',
    chapterNumber: 1,
    title: 'Mock Simulation Arena',
    subtitle: 'Practice Edition — 20 Interactive Stations',
    width: 1600,
    height: 960,
    spawnX: 170,
    spawnY: 310,
    accentHex: '#F59E0B',
    ambientHex: '#19140A',
    rooms: [
      { id: 'mock_orientation_bay', name: 'Chamber 01 · Orientation Bay', x: 60, y: 60, width: 700, height: 380, floorTone: 'LAB' },
      { id: 'mock_diagnostics_wing', name: 'Chamber 02 · Diagnostics Wing', x: 840, y: 60, width: 700, height: 380, floorTone: 'GLASS' },
      { id: 'mock_relay_vault', name: 'Chamber 03 · Quantum Relay Vault', x: 840, y: 520, width: 700, height: 380, floorTone: 'CORRIDOR' },
      { id: 'mock_simulation_core', name: 'Chamber 04 · Simulation Core', x: 60, y: 520, width: 700, height: 380, floorTone: 'REACTOR' },
    ],
    walls: [
      { x: 0, y: 0, w: 1600, h: 60 },
      { x: 0, y: 900, w: 1600, h: 60 },
      { x: 0, y: 0, w: 60, h: 960 },
      { x: 1540, y: 0, w: 60, h: 960 },
      { x: 760, y: 60, w: 80, h: 140 },
      { x: 760, y: 300, w: 80, h: 140, glass: true },
      { x: 60, y: 440, w: 780, h: 80, glass: true },
      { x: 840, y: 440, w: 300, h: 80 },
      { x: 1240, y: 440, w: 300, h: 80, glass: true },
      { x: 760, y: 520, w: 80, h: 140, glass: true },
      { x: 760, y: 760, w: 80, h: 140 },
    ],
    props: [
      { x: 110, y: 110, w: 72, h: 42, kind: 'SERVER' },
      { x: 335, y: 340, w: 130, h: 56, kind: 'HOLO_TABLE' },
      { x: 565, y: 95, w: 54, h: 54, kind: 'TANK' },
      { x: 910, y: 335, w: 100, h: 46, kind: 'DESK' },
      { x: 1335, y: 95, w: 90, h: 46, kind: 'SERVER' },
      { x: 1160, y: 245, w: 60, h: 60, kind: 'PILLAR' },
      { x: 1430, y: 785, w: 68, h: 62, kind: 'TANK' },
      { x: 1120, y: 625, w: 120, h: 52, kind: 'HOLO_TABLE' },
      { x: 905, y: 555, w: 64, h: 44, kind: 'CRATE' },
      { x: 475, y: 610, w: 70, h: 70, kind: 'RING_BASE' },
      { x: 105, y: 810, w: 95, h: 48, kind: 'SERVER' },
    ],
    doors: [
      {
        id: 'MOCK_TRAINING_SECTOR_door_1',
        unlockAfterObstacle: 1,
        x: 760,
        y: 200,
        width: 80,
        height: 100,
        orientation: 'V',
        label: 'Training Bulkhead 01',
      },
      {
        id: 'MOCK_TRAINING_SECTOR_door_2',
        unlockAfterObstacle: 2,
        x: 1140,
        y: 440,
        width: 100,
        height: 80,
        orientation: 'H',
        label: 'Training Bulkhead 02',
      },
      {
        id: 'MOCK_TRAINING_SECTOR_door_3',
        unlockAfterObstacle: 3,
        x: 760,
        y: 660,
        width: 80,
        height: 100,
        orientation: 'V',
        label: 'Training Bulkhead 03',
      },
    ],
    interactables: [
      // Chamber 1: Orientation Bay (Obstacle 1 — M01..M05)
      { id: 'node_M01', challengeId: 'M01', obstacleNumber: 1, label: 'Keyfob Audit Lockers', kind: 'DESK', x: 245, y: 145, roomId: 'mock_orientation_bay' },
      { id: 'node_M02', challengeId: 'M02', obstacleNumber: 1, label: 'Receptor Seal Panel', kind: 'DOOR_PANEL', x: 435, y: 145, roomId: 'mock_orientation_bay' },
      { id: 'node_M03', challengeId: 'M03', obstacleNumber: 1, label: 'Cross-Bus Wiring Box', kind: 'WIRING_BOX', x: 670, y: 155, roomId: 'mock_orientation_bay' },
      { id: 'node_M04', challengeId: 'M04', obstacleNumber: 1, label: 'Harmonic Drift Deck', kind: 'CONSOLE', x: 565, y: 360, roomId: 'mock_orientation_bay' },
      { id: 'node_M05', challengeId: 'M05', obstacleNumber: 1, label: 'Python Condition Console', kind: 'TERMINAL', x: 665, y: 275, roomId: 'mock_orientation_bay' },

      // Chamber 2: Diagnostics Wing (Obstacle 2 — M06..M10)
      { id: 'node_M06', challengeId: 'M06', obstacleNumber: 2, label: 'Kinetic Energy Rig', kind: 'CONSOLE', x: 960, y: 150, roomId: 'mock_diagnostics_wing' },
      { id: 'node_M07', challengeId: 'M07', obstacleNumber: 2, label: 'Telemetry Fault Scanner', kind: 'TERMINAL', x: 1185, y: 145, roomId: 'mock_diagnostics_wing' },
      { id: 'node_M08', challengeId: 'M08', obstacleNumber: 2, label: 'Safety Interlock Matrix', kind: 'CONSOLE', x: 1460, y: 185, roomId: 'mock_diagnostics_wing' },
      { id: 'node_M09', challengeId: 'M09', obstacleNumber: 2, label: 'Hex-Pulse Flash Array', kind: 'TERMINAL', x: 1415, y: 345, roomId: 'mock_diagnostics_wing' },
      { id: 'node_M10', challengeId: 'M10', obstacleNumber: 2, label: 'Python Loop Patch Desk', kind: 'TERMINAL', x: 1070, y: 360, roomId: 'mock_diagnostics_wing' },

      // Chamber 3: Quantum Relay Vault (Obstacle 3 — M11..M15)
      { id: 'node_M11', challengeId: 'M11', obstacleNumber: 3, label: 'Relay Conduit Maze', kind: 'CONSOLE', x: 1360, y: 595, roomId: 'mock_relay_vault' },
      { id: 'node_M12', challengeId: 'M12', obstacleNumber: 3, label: 'Keycard Audit Ledger', kind: 'DESK', x: 1465, y: 695, roomId: 'mock_relay_vault' },
      { id: 'node_M13', challengeId: 'M13', obstacleNumber: 3, label: 'Quantum Pulse Sync', kind: 'CONSOLE', x: 1270, y: 815, roomId: 'mock_relay_vault' },
      { id: 'node_M14', challengeId: 'M14', obstacleNumber: 3, label: 'Multiplier Sequence Rig', kind: 'TERMINAL', x: 1050, y: 815, roomId: 'mock_relay_vault' },
      { id: 'node_M15', challengeId: 'M15', obstacleNumber: 3, label: 'Python List Trace Deck', kind: 'TERMINAL', x: 935, y: 710, roomId: 'mock_relay_vault' },

      // Chamber 4: Simulation Core (Obstacle 4 — M16..M20)
      { id: 'node_M16', challengeId: 'M16', obstacleNumber: 4, label: 'Core Phase Bus Panel', kind: 'WIRING_BOX', x: 650, y: 605, roomId: 'mock_simulation_core' },
      { id: 'node_M17', challengeId: 'M17', obstacleNumber: 4, label: 'Power Dissipation Rig', kind: 'CONSOLE', x: 645, y: 805, roomId: 'mock_simulation_core' },
      { id: 'node_M18', challengeId: 'M18', obstacleNumber: 4, label: 'Reactor Boot Sequencer', kind: 'TERMINAL', x: 440, y: 815, roomId: 'mock_simulation_core' },
      { id: 'node_M19', challengeId: 'M19', obstacleNumber: 4, label: 'Python Filter Terminal', kind: 'TERMINAL', x: 320, y: 605, roomId: 'mock_simulation_core' },
      { id: 'node_M20', challengeId: 'M20', obstacleNumber: 4, label: 'Mock Simulation Ring', kind: 'CHRONOSPHERE_RING', x: 285, y: 760, roomId: 'mock_simulation_core' },
    ],
  },
};
