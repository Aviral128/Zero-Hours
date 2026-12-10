/**
 * SERVER-ONLY 5-SET OFFICIAL QUESTION BANK ENGINE (5 SETS × 100 QUESTIONS = 500 QUESTIONS)
 *
 * Set 1 uses the live canonical catalog (SERVER_CHALLENGES, preserving admin overrides).
 * Sets 2–5 transform EVERY station Q01–Q100 with distinct names, numeric values,
 * clues, grids, patterns, and validation rules while preserving identical puzzle
 * mechanics, difficulty balance, and Evidence Journal / Final Protocol (Q100) consistency.
 *
 * NEVER import this module from client-side bundles.
 */

import { CHALLENGE_BY_ID, SERVER_CHALLENGES, type ServerChallengeDef } from './catalog.ts';
import type { ValidationRule } from './validators.ts';

export const TOTAL_QUESTION_SETS = 5;

export interface QuestionSetMeta {
  setNumber: number;
  code: string;
  label: string;
  protocolFragments: { part1: string; part2: string; part3: string; combined: string };
}

export const QUESTION_SET_METAS: readonly QuestionSetMeta[] = [
  {
    setNumber: 1,
    code: 'SET-1',
    label: 'Set 1 · Alpha Meridian',
    protocolFragments: { part1: '2', part2: '13', part3: '6', combined: '2136' },
  },
  {
    setNumber: 2,
    code: 'SET-2',
    label: 'Set 2 · Beta Solstice',
    protocolFragments: { part1: '5', part2: '24', part3: '8', combined: '5248' },
  },
  {
    setNumber: 3,
    code: 'SET-3',
    label: 'Set 3 · Gamma Horizon',
    protocolFragments: { part1: '7', part2: '19', part3: '3', combined: '7193' },
  },
  {
    setNumber: 4,
    code: 'SET-4',
    label: 'Set 4 · Delta Zenith',
    protocolFragments: { part1: '4', part2: '31', part3: '9', combined: '4319' },
  },
  {
    setNumber: 5,
    code: 'SET-5',
    label: 'Set 5 · Epsilon Apex',
    protocolFragments: { part1: '8', part2: '27', part3: '5', combined: '8275' },
  },
];

export function normalizeQuestionSet(raw: unknown): number {
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 1 && n <= TOTAL_QUESTION_SETS) {
    return n;
  }
  return 1;
}

export function getQuestionSetMeta(setNumber: number): QuestionSetMeta {
  const idx = normalizeQuestionSet(setNumber) - 1;
  return QUESTION_SET_METAS[idx];
}

export function formatValidationAnswer(rule: ValidationRule): string {
  switch (rule.type) {
    case 'EXACT_STRING':
      return `${rule.expected}${rule.caseInsensitive ? ' (case-insensitive)' : ''}`;
    case 'EXACT_NUMBER':
      return `${rule.expected}${rule.tolerance ? ` (+/- ${rule.tolerance})` : ''}`;
    case 'NUMBER_LIST':
      return `[${rule.expected.join(', ')}]`;
    case 'ORDERED_LIST':
      return rule.expected.join(' -> ');
    case 'UNORDERED_SET':
      return `{ ${rule.expected.join(', ')} } (any order)`;
    case 'MAP_EXACT':
      return Object.entries(rule.expected)
        .map(([k, v]) => `${k} -> ${v}`)
        .join(' | ');
    case 'ANY_OF_MAPS':
      return rule.expectedList
        .map((m, idx) => {
          const pairs = Object.entries(m)
            .map(([k, v]) => `${k}=${String(v)}`)
            .join(', ');
          return rule.expectedList.length > 1 ? `Option ${idx + 1}: { ${pairs} }` : `{ ${pairs} }`;
        })
        .join('  OR  ');
    case 'BALANCE_SCALE':
      return `Equal left & right pans using [${rule.weights.join(', ')}] (each pan = ${rule.weights.reduce((a, b) => a + b, 0) / 2})`;
    case 'MAZE_GRID':
      return `Valid orthogonal path S -> G avoiding '#' on ${rule.grid.length}x${rule.grid[0]?.length ?? 0} grid`;
    case 'ROTATING_PIPE_GRID':
      return `Continuous pipe flow [${rule.start.join(',')}] -> [${rule.goal.join(',')}] on ${rule.rows}x${rule.cols} grid`;
    case 'RHYTHM_PATTERN':
      return `Beats: ${rule.expectedBeats.map((b, i) => `#${i + 1}[${b.join('+')}]`).join(' ')} (min ${Math.round(rule.minAccuracy * 100)}%)`;
    case 'PYTHON_PATCH': {
      const parts = [`Pattern: ${rule.requiredPattern}`];
      if (rule.mustContainAll?.length) parts.push(`Must include: ${rule.mustContainAll.join(', ')}`);
      if (rule.forbiddenSubstrings?.length) parts.push(`Forbidden: ${rule.forbiddenSubstrings.join(', ')}`);
      return parts.join(' | ');
    }
    case 'FINAL_PROTOCOL_3_PART':
      return `Part 1: ${rule.part1} | Part 2: ${rule.part2} | Part 3: ${rule.part3} | Combined: ${rule.combined}`;
    default:
      return JSON.stringify(rule);
  }
}

/* ============================================================================
 * PER-QUESTION CURATED VARIANT TABLES FOR SETS 2–5 (index 0 = Set 2 .. index 3 = Set 5)
 * ========================================================================== */

type VariantIndex = 0 | 1 | 2 | 3; // 0->Set2, 1->Set3, 2->Set4, 3->Set5

function setEvidenceContent(def: ServerChallengeDef, idx: number, content: string, title?: string) {
  if (!def.evidenceAssets[idx]) return;
  def.evidenceAssets[idx] = {
    ...def.evidenceAssets[idx],
    ...(title ? { title } : {}),
    content,
  };
}

function rotateHiddenObject(
  def: ServerChallengeDef,
  rotation: number,
  renamePrefixes?: [string, string, string],
  serialSalt?: string
) {
  const cfg = def.interactiveConfig as {
    mode: string;
    containers: Array<{
      id: string;
      label: string;
      subtitle: string;
      compartments: Array<{ id: string; label: string; item: string; collectId?: string }>;
    }>;
  };
  if (!Array.isArray(cfg.containers) || cfg.containers.length !== 3) return;

  const expectedOld = def.validationRule.type === 'EXACT_STRING' ? def.validationRule.expected : '';
  const n = cfg.containers.length;
  const shift = ((rotation % n) + n) % n;

  // Move compartment contents cyclically into different physical containers while giving each container its own collectId
  const origCompSets = cfg.containers.map((c) => structuredClone(c.compartments));
  let newExpected = expectedOld;

  cfg.containers = cfg.containers.map((c, i) => {
    const srcIdx = (i - shift + n) % n;
    const movedComps = origCompSets[srcIdx].map((comp, ci) => {
      const updated = { ...comp, id: `${c.id}_s${rotation}_${ci}` };
      if (serialSalt && updated.item) {
        updated.item = updated.item.replace(/#([A-Z]+)-(\d+)/g, (_m, pfx, num) => {
          const baseNum = Number(num);
          // Preserve parity (odd/even) so parity checks stay 100% intact!
          const bumped = baseNum + Number(serialSalt) * 2;
          return `#${pfx}-${String(bumped).padStart(2, '0')}`;
        });
      }
      if (comp.collectId) {
        const newCollectId = `${c.id.toUpperCase()}_ITEM_S${rotation + 1}`;
        if (comp.collectId === expectedOld) {
          newExpected = newCollectId;
        }
        updated.collectId = newCollectId;
      }
      return updated;
    });

    return {
      ...c,
      label: renamePrefixes ? renamePrefixes[i] : c.label,
      compartments: movedComps,
    };
  });

  def.validationRule = { type: 'EXACT_STRING', expected: newExpected };
}

function applyVariantTransform(base: ServerChallengeDef, setNumber: number): ServerChallengeDef {
  const def = structuredClone(base);
  if (setNumber === 1) return def;
  const v = (setNumber - 2) as VariantIndex; // 0..3
  const meta = getQuestionSetMeta(setNumber);

  switch (def.id) {
    /* -------------------- CHAPTER 1 (Q01–Q20) -------------------- */
    case 'Q01': {
      const labels: Array<[string, string, string]> = [
        ['Bench X1', 'Bench X2', 'Bench X3'],
        ['Console N-1', 'Console N-2', 'Console N-3'],
        ['Station P-1', 'Station P-2', 'Station P-3'],
        ['Desk Alpha', 'Desk Beta', 'Desk Gamma'],
      ];
      rotateHiddenObject(def, v + 1, labels[v], String(v + 1));
      if (def.evidenceReward) {
        def.evidenceReward = {
          ...def.evidenceReward,
          title: `Operator Access Card (#E-${String(9 + (v + 1) * 2).padStart(2, '0')})`,
          content: `Recovered from ${labels[v][(1 + (v + 1)) % 3]} in Engineering Wing (${meta.code}).`,
        };
      }
      return def;
    }

    case 'Q02': {
      const specs = [
        {
          rules:
            'Rule 1: Curved rim tokens without corners stay locked.\nRule 2: Any token with 4 right angles triggers an alarm.\nRule 3: Multi-pointed star tokens are reserved for Sector 05.\nUnlock using the ONLY 3-sided polygon token.',
          expected: 'TRIANGLE',
          labels: ['Delta Wedge Token', 'Quad-Block Token', 'Halo Ring Token', 'Nova Star Token'],
        },
        {
          rules:
            'Rule 1: Any token with zero corners cannot engage the latch.\nRule 2: Any 3-sided polygon triggers an alarm.\nRule 3: Star-shaped tokens are reserved for Sector 05.\nUnlock using the ONLY 4-sided right-angle token.',
          expected: 'SQUARE',
          labels: ['Prism Tri Token', 'Cubic Latch Token', 'Orbit Disc Token', 'Pulsar Star Token'],
        },
        {
          rules:
            'Rule 1: Circular tokens with no vertices are rejected.\nRule 2: 3-sided triangles and 4-sided squares keep the seal shut.\nUnlock using the ONLY multi-pointed stellar token.',
          expected: 'STAR',
          labels: ['Apex Tri Token', 'Grid Quad Token', 'Ring Core Token', 'Astral Star Token'],
        },
        {
          rules:
            'Rule 1: Any polygon with straight edges triggers a magnetic lockout.\nRule 2: Sharp pointed tips are forbidden at Door 01.\nUnlock using the ONLY smooth continuous closed curve token.',
          expected: 'CIRCLE',
          labels: ['Vector Tri Token', 'Matrix Square Token', 'Zero-Edge Ring', 'Comet Star Token'],
        },
      ][v];
      setEvidenceContent(def, 0, specs.rules);
      const cfg = def.interactiveConfig as { tokens: Array<{ id: string; label: string; shape: string }> };
      cfg.tokens = [
        { id: 'TRIANGLE', label: specs.labels[0], shape: 'triangle' },
        { id: 'SQUARE', label: specs.labels[1], shape: 'square' },
        { id: 'CIRCLE', label: specs.labels[2], shape: 'circle' },
        { id: 'STAR', label: specs.labels[3], shape: 'star' },
      ];
      def.validationRule = { type: 'EXACT_STRING', expected: specs.expected };
      return def;
    }

    case 'Q03': {
      const variants = [
        {
          notes:
            '• Line K3 connects to a socket number exactly DOUBLE Line K1’s socket number.\n• Line K1 connects to an even-numbered socket.\n• Line K2 connects to an odd-numbered socket lower than Line K4’s socket.\n• Every line connects to a different socket.',
          srcLabels: ['Line K1 (Primary)', 'Line K2 (Sensor)', 'Line K3 (Logic)', 'Line K4 (Ground)'],
          expected: { A: 'S2', B: 'S1', C: 'S4', D: 'S3' },
        },
        {
          notes:
            '• Conduit M1 connects to a socket number exactly DOUBLE Conduit M3’s socket number.\n• Conduit M3 connects to an even-numbered socket.\n• Conduit M2 connects to an odd-numbered socket higher than Conduit M4’s socket.\n• Every conduit connects to a different socket.',
          srcLabels: ['Conduit M1 (Primary)', 'Conduit M2 (Sensor)', 'Conduit M3 (Logic)', 'Conduit M4 (Ground)'],
          expected: { A: 'S4', B: 'S3', C: 'S2', D: 'S1' },
        },
        {
          notes:
            '• Bus P4 connects to a socket number exactly DOUBLE Bus P2’s socket number.\n• Bus P2 connects to an even-numbered socket.\n• Bus P3 connects to an odd-numbered socket higher than Bus P1’s socket.\n• Every bus connects to a different socket.',
          srcLabels: ['Bus P1 (Primary)', 'Bus P2 (Sensor)', 'Bus P3 (Logic)', 'Bus P4 (Ground)'],
          expected: { A: 'S1', B: 'S2', C: 'S3', D: 'S4' },
        },
        {
          notes:
            '• Lead V1 connects to a socket number exactly DOUBLE Lead V2’s socket number.\n• Lead V2 connects to an even-numbered socket.\n• Lead V4 connects to an odd-numbered socket higher than Lead V3’s socket.\n• Every lead connects to a different socket.',
          srcLabels: ['Lead V1 (Primary)', 'Lead V2 (Sensor)', 'Lead V3 (Logic)', 'Lead V4 (Ground)'],
          expected: { A: 'S4', B: 'S2', C: 'S1', D: 'S3' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.notes);
      const cfg = def.interactiveConfig as { sources: Array<{ id: string; label: string; symbol?: string }> };
      cfg.sources.forEach((s, i) => {
        s.label = variants.srcLabels[i];
      });
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q04': {
      // Differences grow by +d each step: a1, a1+d, a1+3d, a1+6d, a1+10d, a1+15d
      const configs = [
        { seq: [9, 17, 33, 57, 89], ans: 129 }, // +8,+16,+24,+32,+40
        { seq: [6, 15, 33, 60, 96], ans: 141 }, // +9,+18,+27,+36,+45
        { seq: [11, 18, 32, 53, 81], ans: 116 }, // +7,+14,+21,+28,+35
        { seq: [13, 21, 37, 61, 93], ans: 133 }, // +8,+16,+24,+32,+40
      ][v];
      setEvidenceContent(
        def,
        0,
        configs.seq.map((n, i) => `Stage ${i + 1}: ${n} RPM`).join('  |  ') + '  |  Stage 6: ?'
      );
      (def.interactiveConfig as { sequence: string[] }).sequence = [...configs.seq.map(String), '?'];
      def.validationRule = { type: 'EXACT_NUMBER', expected: configs.ans };
      return def;
    }

    case 'Q05': {
      const patches = [
        { varName: 'charge', val: 90, msg: 'READY' },
        { varName: 'shield', val: 75, msg: 'ACTIVE' },
        { varName: 'voltage', val: 120, msg: 'STABLE' },
        { varName: 'energy', val: 50, msg: 'BOOTED' },
      ][v];
      def.instructions = `TEMI’s startup check uses \`=\` instead of \`==\` inside the \`if\` statement. Fix the comparison operator so the Python code runs and prints \`"${patches.msg}"\`.`;
      def.interactiveConfig = {
        mode: 'PATCH',
        objective: `Change \`=\` to \`==\` in the \`if\` line so the code checks if ${patches.varName} equals ${patches.val}.`,
        initialCode: `${patches.varName} = ${patches.val}\nif ${patches.varName} = ${patches.val}:\n    print("${patches.msg}")`,
      };
      def.validationRule = {
        type: 'PYTHON_PATCH',
        requiredPattern: `if\\s+${patches.varName}\\s*==\\s*${patches.val}\\s*:`,
        forbiddenSubstrings: [`if ${patches.varName} = ${patches.val}`],
        mustContainAll: [`print("${patches.msg}")`],
      };
      return def;
    }

    case 'Q06': {
      const variants = [
        {
          volts: ['180V', '90V', '36V', '12V'],
          rules:
            '• Cooling Pumps require MORE than 150 V.\n• Security Relays draw exactly HALF the voltage of Cooling Pumps.\n• Turbine Core requires 3× the voltage of Telemetry Rack.\n• Each rail powers exactly one subsystem.',
          expected: { R1: 'COOL', R2: 'SEC', R3: 'TURB', R4: 'TEL' },
        },
        {
          volts: ['300V', '150V', '60V', '20V'],
          rules:
            '• Telemetry Rack requires MORE than 250 V.\n• Turbine Core draws exactly HALF the voltage of Telemetry Rack.\n• Security Relays require 3× the voltage of Cooling Pumps.\n• Each rail powers exactly one subsystem.',
          expected: { R1: 'TEL', R2: 'TURB', R3: 'SEC', R4: 'COOL' },
        },
        {
          volts: ['200V', '100V', '40V', '10V'],
          rules:
            '• Security Relays require MORE than 180 V.\n• Telemetry Rack draws exactly HALF the voltage of Security Relays.\n• Cooling Pumps require 4× the voltage of Turbine Core.\n• Each rail powers exactly one subsystem.',
          expected: { R1: 'SEC', R2: 'TEL', R3: 'COOL', R4: 'TURB' },
        },
        {
          volts: ['220V', '110V', '44V', '11V'],
          rules:
            '• Turbine Core requires MORE than 200 V.\n• Telemetry Rack draws exactly HALF the voltage of Turbine Core.\n• Security Relays require 4× the voltage of Cooling Pumps.\n• Each rail powers exactly one subsystem.',
          expected: { R1: 'TURB', R2: 'TEL', R3: 'SEC', R4: 'COOL' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      const cfg = def.interactiveConfig as { sources: Array<{ id: string; label: string }> };
      cfg.sources.forEach((s, i) => {
        s.label = `Rail ${i + 1} · ${variants.volts[i]}`;
      });
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q07': {
      const cases = [
        { I: 6, r1: 5, r2: 7, r3: 6, ans: 108 },
        { I: 4, r1: 6, r2: 9, r3: 8, ans: 92 },
        { I: 7, r1: 3, r2: 5, r3: 6, ans: 98 },
        { I: 5, r1: 8, r2: 6, r3: 9, ans: 115 },
      ][v];
      (def.interactiveConfig as { readings: Array<{ label: string; value: string }> }).readings = [
        { label: 'Series Current (I)', value: `${cases.I} A` },
        { label: 'Ballast R1 / R2 / R3', value: `${cases.r1} Ω + ${cases.r2} Ω + ${cases.r3} Ω` },
      ];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q08': {
      const variants = [
        {
          telemetry: [
            { label: 'Primary Inverter Temp', value: '74.5 °C' },
            { label: 'Coolant Circulation Pump', value: '144 L/min' },
            { label: 'Bus Capacitor Frequency', value: '50.1 Hz' },
            { label: 'Core Chamber Temp', value: '68.0 °C' },
          ],
          expected: 'INVERTER',
        },
        {
          telemetry: [
            { label: 'Primary Inverter Temp', value: '58.0 °C' },
            { label: 'Coolant Circulation Pump', value: '138 L/min' },
            { label: 'Bus Capacitor Frequency', value: '53.4 Hz' },
            { label: 'Core Chamber Temp', value: '66.5 °C' },
          ],
          expected: 'CAPACITOR',
        },
        {
          telemetry: [
            { label: 'Primary Inverter Temp', value: '61.2 °C' },
            { label: 'Coolant Circulation Pump', value: '150 L/min' },
            { label: 'Bus Capacitor Frequency', value: '49.8 Hz' },
            { label: 'Core Chamber Temp', value: '82.4 °C' },
          ],
          expected: 'THERMOMETER',
        },
        {
          telemetry: [
            { label: 'Primary Inverter Temp', value: '62.0 °C' },
            { label: 'Coolant Circulation Pump', value: '66 L/min' },
            { label: 'Bus Capacitor Frequency', value: '50.2 Hz' },
            { label: 'Core Chamber Temp', value: '77.5 °C' },
          ],
          expected: 'COOLANT_PUMP',
        },
      ][v];
      (def.interactiveConfig as { telemetry: Array<{ label: string; value: string }> }).telemetry = variants.telemetry;
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q09': {
      const variants = [
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. Exactly ONE of Breaker A or Breaker B must be ON.\n3. If Breaker A is ON, then Breaker C and Breaker D must BOTH be OFF.\n4. Breaker C can only be ON if Breaker A is ON.',
          expected: { A: false, B: true, C: false, D: true },
        },
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. Breaker A and Breaker D must have the SAME state.\n3. Breaker B and Breaker C must have the SAME state.\n4. If Breaker B is ON, then Breaker A must also be ON.',
          expected: { A: true, B: false, C: false, D: true },
        },
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. Exactly ONE of Breaker A or Breaker C must be ON (never both).\n3. If Breaker A is ON, then Breaker B and Breaker D must BOTH be OFF.\n4. Breaker D can only be ON if Breaker A is ON.',
          expected: { A: false, B: true, C: true, D: false },
        },
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. Breaker C and Breaker D must have the SAME state.\n3. Breaker A and Breaker B must have the SAME state.\n4. If Breaker A is ON, then Breaker C must also be ON.',
          expected: { A: false, B: false, C: true, D: true },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'ANY_OF_MAPS', expectedList: [variants.expected] };
      return def;
    }

    case 'Q10': {
      // Recurrence a_{n+1} = 2*a_n + c
      const cases = [
        { seq: [3, 9, 21, 45, 93], ans: 189 },
        { seq: [4, 11, 25, 53, 109], ans: 221 },
        { seq: [2, 9, 23, 51, 107], ans: 219 },
        { seq: [5, 14, 32, 68, 140], ans: 284 },
      ][v];
      setEvidenceContent(def, 0, `Bank Readings (kJ): ${cases.seq.join(' → ')} → [?]`);
      (def.interactiveConfig as { sequence: string[] }).sequence = [...cases.seq.map(String), '?'];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q11': {
      const variants = [
        {
          rules:
            '• Relay EPSILON comes first (Step 1).\n• Relay ALPHA comes immediately after Relay EPSILON.\n• Relay DELTA sits immediately between Relay ALPHA and Relay BETA.\n• Relay GAMMA runs last (Step 5).',
          expected: ['EPSILON', 'ALPHA', 'DELTA', 'BETA', 'GAMMA'],
        },
        {
          rules:
            '• Relay BETA runs first (Step 1).\n• Relay GAMMA sits immediately between Relay BETA and Relay EPSILON.\n• Relay ALPHA comes immediately after Relay EPSILON.\n• Relay DELTA runs last (Step 5).',
          expected: ['BETA', 'GAMMA', 'EPSILON', 'ALPHA', 'DELTA'],
        },
        {
          rules:
            '• Relay GAMMA runs first (Step 1).\n• Relay DELTA comes immediately after Relay GAMMA.\n• Relay ALPHA sits immediately between Relay DELTA and Relay EPSILON.\n• Relay BETA runs last (Step 5).',
          expected: ['GAMMA', 'DELTA', 'ALPHA', 'EPSILON', 'BETA'],
        },
        {
          rules:
            '• Relay DELTA runs first (Step 1).\n• Relay BETA comes immediately after Relay DELTA.\n• Relay EPSILON sits immediately between Relay BETA and Relay GAMMA.\n• Relay ALPHA runs last (Step 5).',
          expected: ['DELTA', 'BETA', 'EPSILON', 'GAMMA', 'ALPHA'],
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'ORDERED_LIST', expected: variants.expected };
      return def;
    }

    case 'Q12': {
      // Reverse raw digits, then +1 to 1st/3rd and +2 to 2nd/4th
      const cases = [
        { raw: '6241', expected: '2638' }, // rev 1426 -> 2,6,3,8
        { raw: '5372', expected: '3947' }, // rev 2735 -> 3,9,4,7
        { raw: '4163', expected: '4826' }, // rev 3614 -> 4,8,2,6
        { raw: '3450', expected: '1755' }, // rev 0543 -> 1,7,5,5
      ][v];
      setEvidenceContent(
        def,
        0,
        `Intercepted Raw Code: ${cases.raw}\nStep 1: Reverse the 4 digits.\nStep 2: Add +1 to the 1st and 3rd digits, and add +2 to the 2nd and 4th digits.`
      );
      def.validationRule = { type: 'EXACT_STRING', expected: cases.expected };
      return def;
    }

    case 'Q13': {
      const seqs = [
        ['SQUARE', 'STAR', 'CIRCLE', 'TRIANGLE', 'SQUARE', 'CIRCLE'],
        ['TRIANGLE', 'CIRCLE', 'SQUARE', 'STAR', 'TRIANGLE', 'STAR'],
        ['STAR', 'TRIANGLE', 'CIRCLE', 'SQUARE', 'STAR', 'TRIANGLE'],
        ['CIRCLE', 'SQUARE', 'STAR', 'TRIANGLE', 'CIRCLE', 'SQUARE'],
      ][v];
      (def.interactiveConfig as { previewSequence: string[] }).previewSequence = seqs;
      def.validationRule = { type: 'ORDERED_LIST', expected: seqs };
      return def;
    }

    case 'Q14': {
      const cases = [
        { v1: 'x', a: 7, v2: 'y', b: 8, ans: 22 },
        { v1: 'p', a: 9, v2: 'q', b: 6, ans: 24 },
        { v1: 'm', a: 8, v2: 'n', b: 11, ans: 27 },
        { v1: 'c', a: 11, v2: 'd', b: 7, ans: 29 },
      ][v];
      (def.interactiveConfig as { initialCode: string }).initialCode = `${cases.v1} = ${cases.a}\n${cases.v2} = ${cases.b}\nprint(${cases.v1} * 2 + ${cases.v2})`;
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q15': {
      const variants = [
        {
          log:
            '02:01 · #104 (R. Nair) — Entrance IN\n02:02 · #219 (Dr. M. Sen) — Entrance IN\n02:03 · #104 (R. Nair) — Power Station IN\n02:04 · #219 (Dr. M. Sen) — Power Station IN\n02:06 · #104 (R. Nair) — Corridor IN\n02:08 · #219 (Dr. M. Sen) — Corridor IN\n02:10 · #104 (R. Nair) — Elevator Bay IN\n02:11 · #219 (Dr. M. Sen) — Elevator Bay IN\n02:13 · #307 (K. Rao) — Elevator Bay IN',
          expected: 'B307',
          rewardText: 'At 02:13, Badge #307 appeared inside Engineering Elevator Bay without corridor swipes.',
        },
        {
          log:
            '02:01 · #219 (Dr. M. Sen) — Entrance IN\n02:02 · #307 (K. Rao) — Entrance IN\n02:04 · #219 (Dr. M. Sen) — Power Station IN\n02:05 · #307 (K. Rao) — Power Station IN\n02:07 · #219 (Dr. M. Sen) — Corridor IN\n02:08 · #307 (K. Rao) — Corridor IN\n02:10 · #219 (Dr. M. Sen) — Elevator Bay IN\n02:11 · #307 (K. Rao) — Elevator Bay IN\n02:13 · #104 (R. Nair) — Elevator Bay IN',
          expected: 'B104',
          rewardText: 'At 02:13, Badge #104 bypassed the mandatory sector path into Engineering Elevator Bay.',
        },
        {
          log:
            '02:01 · #104 (R. Nair) — Entrance IN\n02:02 · #307 (K. Rao) — Entrance IN\n02:03 · #104 (R. Nair) — Power Station IN\n02:05 · #307 (K. Rao) — Power Station IN\n02:06 · #104 (R. Nair) — Corridor IN\n02:08 · #307 (K. Rao) — Corridor IN\n02:10 · #104 (R. Nair) — Elevator Bay IN\n02:11 · #307 (K. Rao) — Elevator Bay IN\n02:13 · #219 (Dr. M. Sen) — Elevator Bay IN',
          expected: 'B219',
          rewardText: 'At 02:13, a cloned Badge #219 materialized inside Engineering Elevator Bay.',
        },
        {
          log:
            '02:01 · #104 (R. Nair) — Entrance IN\n02:02 · #219 (Dr. M. Sen) — Entrance IN\n02:03 · #307 (K. Rao) — Entrance IN\n02:04 · #104 (R. Nair) — Power Station IN\n02:05 · #219 (Dr. M. Sen) — Power Station IN\n02:06 · #307 (K. Rao) — Power Station IN\n02:07 · #104 (R. Nair) — Corridor IN\n02:08 · #219 (Dr. M. Sen) — Corridor IN\n02:09 · #307 (K. Rao) — Corridor IN\n02:11 · #104 (R. Nair) — Elevator Bay IN\n02:12 · #307 (K. Rao) — Elevator Bay IN\n02:13 · #000 (System Relay Tag) — Elevator Bay IN',
          expected: 'B000',
          rewardText: 'At 02:13, unregistered System Relay Tag #000 materialized directly in Elevator Bay.',
        },
      ][v];
      setEvidenceContent(def, 0, variants.log);
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      if (def.evidenceReward) {
        def.evidenceReward = { ...def.evidenceReward, content: variants.rewardText };
      }
      return def;
    }

    case 'Q16': {
      const grids = [
        ['S..#.', '##.#.', '...#.', '.###.', '....G'],
        ['S.#..', '..#.#', '#...#', '#.#..', '..#.G'],
        ['S...#', '###.#', '....#', '.#.##', '.#..G'],
        ['S.##.', '..#..', '#.#.#', '#...#', '###.G'],
      ][v];
      (def.interactiveConfig as { grid: string[] }).grid = grids;
      def.validationRule = { type: 'MAZE_GRID', grid: grids };
      return def;
    }

    case 'Q17': {
      const variants = [
        {
          rules:
            '• Phase U connects to the lowest-numbered terminal.\n• Brake Sense connects to a terminal number exactly DOUBLE Phase W’s terminal number.\n• Phase W connects to an even-numbered terminal.\n• Phase V connects to the remaining odd-numbered terminal.',
          expected: { U: 'T1', V: 'T3', W: 'T2', BRK: 'T4' },
        },
        {
          rules:
            '• Brake Sense connects to the lowest-numbered terminal.\n• Phase V connects to a terminal number exactly DOUBLE Phase U’s terminal number.\n• Phase U connects to an even-numbered terminal.\n• Phase W connects to the remaining terminal.',
          expected: { U: 'T2', V: 'T4', W: 'T3', BRK: 'T1' },
        },
        {
          rules:
            '• Phase V connects to the lowest-numbered terminal.\n• Phase W connects to a terminal number exactly DOUBLE Brake Sense’s terminal number.\n• Brake Sense connects to an even-numbered terminal.\n• Phase U connects to the remaining odd-numbered terminal.',
          expected: { U: 'T3', V: 'T1', W: 'T4', BRK: 'T2' },
        },
        {
          rules:
            '• Phase U connects to a terminal number exactly DOUBLE Phase W’s terminal number.\n• Phase W connects to an even-numbered terminal.\n• Brake Sense connects to an odd-numbered terminal higher than Phase V’s terminal.\n• Every phase connects to a distinct terminal.',
          expected: { U: 'T4', V: 'T1', W: 'T2', BRK: 'T3' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q18': {
      const cases = [
        { fa: 235, ff: 55, mg: '30,000 g', ans: 6 },
        { fa: 215, ff: 35, mg: '20,000 g', ans: 9 },
        { fa: 270, ff: 70, mg: '40,000 g', ans: 5 },
        { fa: 305, ff: 65, mg: '30,000 g', ans: 8 },
      ][v];
      (def.interactiveConfig as { readings: Array<{ label: string; value: string }> }).readings = [
        { label: 'Applied / Friction Force', value: `${cases.fa} N / ${cases.ff} N` },
        { label: 'Counterweight Mass (m)', value: cases.mg },
      ];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q19': {
      const cases = [
        { a: 'locked', b: 'leveled', msg: 'READY' },
        { a: 'sealed', b: 'synced', msg: 'GO' },
        { a: 'braked', b: 'docked', msg: 'UNLOCK' },
        { a: 'halted', b: 'safe', msg: 'CLEAR' },
      ][v];
      def.instructions = `The elevator door should open ONLY when BOTH \`${cases.a}\` and \`${cases.b}\` are True. Replace \`or\` with \`and\` on the \`if\` line.`;
      def.interactiveConfig = {
        mode: 'PATCH',
        objective: `Change \`or\` to \`and\` so both ${cases.a} and ${cases.b} must be True.`,
        initialCode: `${cases.a} = True\n${cases.b} = True\nif ${cases.a} or ${cases.b}:\n    print("${cases.msg}")`,
      };
      def.validationRule = {
        type: 'PYTHON_PATCH',
        requiredPattern: `if\\s+${cases.a}\\s+and\\s+${cases.b}\\s*:`,
        forbiddenSubstrings: [`${cases.a} or ${cases.b}`],
        mustContainAll: [`print("${cases.msg}")`],
      };
      return def;
    }

    case 'Q20': {
      // Tied to Set's Protocol Fragment I (meta.protocolFragments.part1)
      const p1 = meta.protocolFragments.part1;
      const cases = [
        // Set 2: p1='5' -> d1=3, d2=5, d3=6 (180N/30kg), d4=d1+d2=8 -> '3568'
        {
          clues: `• Digit 1: Count of even integers strictly between 1 and 8.\n• Digit 2: Protocol Fragment I engraved inside the lift shaft: ${p1}.\n• Digit 3: Net acceleration (m/s²) of a 30 kg counterweight under 235 N lift and 55 N friction.\n• Digit 4: Sum of Digit 1 and Digit 2.`,
          expected: '3568',
        },
        // Set 3: p1='7' -> d1=2, d2=7, d3=9 (180N/20kg), d4=d1+d2=9 -> '2799'
        {
          clues: `• Digit 1: Count of even integers strictly between 1 and 6.\n• Digit 2: Protocol Fragment I engraved inside the lift shaft: ${p1}.\n• Digit 3: Net acceleration (m/s²) of a 20 kg counterweight under 215 N lift and 35 N friction.\n• Digit 4: Sum of Digit 1 and Digit 2.`,
          expected: '2799',
        },
        // Set 4: p1='4' -> d1=5, d2=4, d3=5 (200N/40kg), d4=d1+d2=9 -> '5459'
        {
          clues: `• Digit 1: Count of odd integers strictly between 0 and 10.\n• Digit 2: Protocol Fragment I engraved inside the lift shaft: ${p1}.\n• Digit 3: Net acceleration (m/s²) of a 40 kg counterweight under 270 N lift and 70 N friction.\n• Digit 4: Sum of Digit 1 and Digit 2.`,
          expected: '5459',
        },
        // Set 5: p1='8' -> d1=1, d2=8, d3=8 (240N/30kg), d4=d1+d2=9 -> '1889'
        {
          clues: `• Digit 1: Count of even integers strictly between 1 and 4.\n• Digit 2: Protocol Fragment I engraved inside the lift shaft: ${p1}.\n• Digit 3: Net acceleration (m/s²) of a 30 kg counterweight under 305 N lift and 65 N friction.\n• Digit 4: Sum of Digit 1 and Digit 2.`,
          expected: '1889',
        },
      ][v];
      setEvidenceContent(def, 0, cases.clues);
      def.validationRule = { type: 'EXACT_STRING', expected: cases.expected };
      if (def.evidenceReward) {
        def.evidenceReward = {
          ...def.evidenceReward,
          content: `Engraved inside Sector 01 Elevator Shaft — Section 1 Code: ${p1}`,
        };
      }
      return def;
    }

    /* -------------------- CHAPTER 2 (Q21–Q40) -------------------- */
    case 'Q21': {
      const labels: Array<[string, string, string]> = [
        ['Locker Omega', 'Locker Sigma', 'Locker Delta'],
        ['Rack North', 'Rack Center', 'Rack South'],
        ['Vault A-1', 'Vault A-2', 'Vault A-3'],
        ['Cabinet K-1', 'Cabinet K-2', 'Cabinet K-3'],
      ];
      rotateHiddenObject(def, v + 1, labels[v], String(v + 1));
      return def;
    }

    case 'Q22': {
      const cases = [
        {
          table:
            'PKT-01 | Freq: 326 MHz | Checksum: 11 | Hop: A\nPKT-02 | Freq: 542 MHz | Checksum: 11 | Hop: B\nPKT-03 | Freq: 617 MHz | Checksum: 15 | Hop: C\nPKT-04 | Freq: 835 MHz | Checksum: 16 | Hop: D',
          ans: 835,
        },
        {
          table:
            'PKT-01 | Freq: 459 MHz | Checksum: 18 | Hop: A\nPKT-02 | Freq: 624 MHz | Checksum: 12 | Hop: B\nPKT-03 | Freq: 713 MHz | Checksum: 12 | Hop: C\nPKT-04 | Freq: 528 MHz | Checksum: 15 | Hop: D',
          ans: 459,
        },
        {
          table:
            'PKT-01 | Freq: 418 MHz | Checksum: 13 | Hop: A\nPKT-02 | Freq: 673 MHz | Checksum: 16 | Hop: B\nPKT-03 | Freq: 534 MHz | Checksum: 12 | Hop: C\nPKT-04 | Freq: 819 MHz | Checksum: 17 | Hop: D',
          ans: 673,
        },
        {
          table:
            'PKT-01 | Freq: 524 MHz | Checksum: 11 | Hop: A\nPKT-02 | Freq: 731 MHz | Checksum: 12 | Hop: B\nPKT-03 | Freq: 649 MHz | Checksum: 19 | Hop: C\nPKT-04 | Freq: 382 MHz | Checksum: 13 | Hop: D',
          ans: 649,
        },
      ][v];
      setEvidenceContent(def, 0, cases.table);
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q23': {
      const cases = [
        {
          log:
            '01:32 · A. Mehta — IN\n01:40 · S. Kapoor — IN\n01:45 · V. Iyer — IN\n01:52 · Dr. M. Sen — IN\n01:58 · A. Mehta — OUT\n02:01 · S. Kapoor — OUT\n02:03 · Dr. M. Sen — OUT\n02:10 · V. Iyer — OUT\n02:12 · A. Mehta — IN',
          expected: 'MEHTA',
        },
        {
          log:
            '01:32 · A. Mehta — IN\n01:40 · S. Kapoor — IN\n01:45 · V. Iyer — IN\n01:52 · Dr. M. Sen — IN\n01:58 · A. Mehta — OUT\n02:03 · Dr. M. Sen — OUT\n02:06 · V. Iyer — OUT\n02:08 · S. Kapoor — OUT\n02:11 · S. Kapoor — IN',
          expected: 'KAPOOR',
        },
        {
          log:
            '01:32 · A. Mehta — IN\n01:40 · S. Kapoor — IN\n01:45 · V. Iyer — IN\n01:52 · Dr. M. Sen — IN\n01:58 · A. Mehta — OUT\n02:01 · S. Kapoor — OUT\n02:03 · Dr. M. Sen — OUT\n02:10 · V. Iyer — OUT\n02:13 · V. Iyer — IN',
          expected: 'IYER',
        },
        {
          log:
            '01:30 · A. Mehta — IN\n01:38 · S. Kapoor — IN\n01:42 · V. Iyer — IN\n01:50 · Dr. M. Sen — IN\n01:56 · V. Iyer — OUT\n02:00 · A. Mehta — OUT\n02:05 · S. Kapoor — OUT\n02:07 · Dr. M. Sen — OUT\n02:12 · Dr. M. Sen — IN',
          expected: 'MIRA',
        },
      ][v];
      setEvidenceContent(def, 0, cases.log);
      def.validationRule = { type: 'EXACT_STRING', expected: cases.expected };
      return def;
    }

    case 'Q24': {
      // a_{n+1} = 2*a_n + c
      const cases = [
        { seq: [5, 13, 29, 61, 125], ans: 253 },
        { seq: [3, 11, 27, 59, 123], ans: 251 },
        { seq: [6, 15, 33, 69, 141], ans: 285 },
        { seq: [7, 18, 40, 84, 172], ans: 348 },
      ][v];
      setEvidenceContent(def, 0, `Hops (kHz): ${cases.seq.join(' → ')} → [?]`);
      (def.interactiveConfig as { sequence: string[] }).sequence = [...cases.seq.map(String), '?'];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q25': {
      const cases = [
        { arr: [4, 6, 7, 5], ans: 26 },
        { arr: [3, 8, 9, 4], ans: 28 },
        { arr: [5, 7, 11, 3], ans: 30 },
        { arr: [6, 9, 12, 5], ans: 36 },
      ][v];
      (def.interactiveConfig as { initialCode: string }).initialCode = `packets = [${cases.arr.join(', ')}]\nprint(sum(packets) + len(packets))`;
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q26': {
      // Replace d with 9-d, then reverse
      const cases = [
        { raw: '2-7-4-5', expected: '4527' }, // 7254 -> 4527
        { raw: '4-1-8-2', expected: '7185' }, // 5817 -> 7185
        { raw: '1-6-3-8', expected: '1638' }, // 8361 -> 1638
        { raw: '5-2-7-0', expected: '9274' }, // 4729 -> 9274
      ][v];
      setEvidenceContent(
        def,
        0,
        `Intercepted Code: ${cases.raw}\nStep 1: Replace every digit d with (9 − d).\nStep 2: Reverse the resulting 4 digits to get the real PIN.`
      );
      def.validationRule = { type: 'EXACT_STRING', expected: cases.expected };
      return def;
    }

    case 'Q27': {
      const variants = [
        {
          rules:
            '• Neither North Dish nor West Dish connects to Port C or Port D.\n• West Dish connects to the Mid Band port.\n• East Dish connects to the Sync Band port.\n• Every dish uses a distinct port.',
          expected: { N: 'PA', E: 'PC', S: 'PD', W: 'PB' },
        },
        {
          rules:
            '• Neither North Dish nor West Dish connects to Port C or Port D.\n• North Dish connects to the Mid Band port.\n• South Dish connects to the Sync Band port.\n• Every dish uses a distinct port.',
          expected: { N: 'PB', E: 'PD', S: 'PC', W: 'PA' },
        },
        {
          rules:
            '• Neither East Dish nor South Dish connects to Port C or Port D.\n• South Dish connects to the Mid Band port.\n• North Dish connects to the Sync Band port.\n• Every dish uses a distinct port.',
          expected: { N: 'PC', E: 'PA', S: 'PB', W: 'PD' },
        },
        {
          rules:
            '• Neither North Dish nor East Dish connects to Port C or Port D.\n• East Dish connects to the Mid Band port.\n• South Dish connects to the Sync Band port.\n• Every dish uses a distinct port.',
          expected: { N: 'PA', E: 'PB', S: 'PC', W: 'PD' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q28': {
      const patterns = [
        [['K'], ['J'], ['F'], ['D'], ['F'], ['J'], ['K'], ['D']],
        [['F'], ['D'], ['K'], ['J'], ['D'], ['F'], ['J'], ['K']],
        [['J'], ['K'], ['D'], ['F'], ['K'], ['J'], ['F'], ['D']],
        [['D'], ['J'], ['F'], ['K'], ['D'], ['K'], ['J'], ['F']],
      ][v];
      (def.interactiveConfig as { pattern: string[][] }).pattern = patterns;
      def.validationRule = { type: 'RHYTHM_PATTERN', expectedBeats: patterns, minAccuracy: 0.75 };
      return def;
    }

    case 'Q29': {
      const cases = [
        { vel: '0.63 km/s', freq: '18 Hz', ans: 35 },
        { vel: '0.54 km/s', freq: '12 Hz', ans: 45 },
        { vel: '0.72 km/s', freq: '18 Hz', ans: 40 },
        { vel: '0.64 km/s', freq: '20 Hz', ans: 32 },
      ][v];
      (def.interactiveConfig as { readings: Array<{ label: string; value: string }> }).readings = [
        { label: 'Wave Velocity (v)', value: cases.vel },
        { label: 'Carrier Frequency (f)', value: cases.freq },
      ];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q30': {
      const variants = [
        {
          telemetry: [
            { label: 'Low-Noise Amplifier', value: '27.4 dB' },
            { label: 'Phase-Locked Loop Drift', value: '32 mHz' },
            { label: 'Bandpass Filter Loss', value: '3.1 dB' },
            { label: 'Optical Coupler Latency', value: '1,400 µs' },
          ],
          expected: 'LNA',
        },
        {
          telemetry: [
            { label: 'Low-Noise Amplifier', value: '22.1 dB' },
            { label: 'Phase-Locked Loop Drift', value: '28 mHz' },
            { label: 'Bandpass Filter Loss', value: '5.4 dB' },
            { label: 'Optical Coupler Latency', value: '1,550 µs' },
          ],
          expected: 'FILTER',
        },
        {
          telemetry: [
            { label: 'Low-Noise Amplifier', value: '21.8 dB' },
            { label: 'Phase-Locked Loop Drift', value: '41 mHz' },
            { label: 'Bandpass Filter Loss', value: '2.9 dB' },
            { label: 'Optical Coupler Latency', value: '2,650 µs' },
          ],
          expected: 'COUPLER',
        },
        {
          telemetry: [
            { label: 'Low-Noise Amplifier', value: '23.2 dB' },
            { label: 'Phase-Locked Loop Drift', value: '92 mHz' },
            { label: 'Bandpass Filter Loss', value: '3.4 dB' },
            { label: 'Optical Coupler Latency', value: '1,620 µs' },
          ],
          expected: 'PLL',
        },
      ][v];
      (def.interactiveConfig as { telemetry: Array<{ label: string; value: string }> }).telemetry = variants.telemetry;
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q31': {
      const patterns = [
        [['F'], ['REST'], ['K'], ['D'], ['REST'], ['J'], ['K'], ['REST']],
        [['J'], ['K'], ['REST'], ['D'], ['F'], ['REST'], ['J'], ['REST']],
        [['K'], ['REST'], ['F'], ['J'], ['REST'], ['D'], ['F'], ['REST']],
        [['D'], ['F'], ['REST'], ['K'], ['REST'], ['J'], ['F'], ['REST']],
      ][v];
      (def.interactiveConfig as { pattern: string[][] }).pattern = patterns;
      def.validationRule = { type: 'RHYTHM_PATTERN', expectedBeats: patterns, minAccuracy: 0.75 };
      return def;
    }

    case 'Q32': {
      // Geometric progressions with 2 blanks
      const cases = [
        { seq: ['4', '12', '36', '?', '324', '?'], ans: [108, 972] },
        { seq: ['5', '15', '45', '?', '405', '?'], ans: [135, 1215] },
        { seq: ['3', '12', '48', '?', '768', '?'], ans: [192, 3072] },
        { seq: ['6', '18', '54', '?', '486', '?'], ans: [162, 1458] },
      ][v];
      setEvidenceContent(
        def,
        0,
        cases.seq.map((s, i) => `Stage ${i + 1}: ${s}`).join('  |  ')
      );
      (def.interactiveConfig as { sequence: string[] }).sequence = cases.seq;
      def.validationRule = { type: 'NUMBER_LIST', expected: cases.ans };
      return def;
    }

    case 'Q33': {
      const variants = [
        {
          rules:
            '1. Exactly ONE of P1 or P2 must be ON.\n2. Exactly ONE of P3 or P4 must be ON.\n3. If P2 is ON, then P3 and P4 must BOTH be OFF.\n4. If P1 is ON, then P3 must be OFF.',
          expected: { P1: true, P2: false, P3: false, P4: true },
        },
        {
          rules:
            '1. Exactly ONE of P1 or P2 must be ON.\n2. Exactly ONE of P3 or P4 must be ON.\n3. If P2 is ON, then P3 and P4 must BOTH be OFF.\n4. If P1 is ON, then P4 must be OFF.',
          expected: { P1: true, P2: false, P3: true, P4: false },
        },
        {
          rules:
            '1. Exactly ONE of P1 or P2 must be ON.\n2. Exactly ONE of P3 or P4 must be ON.\n3. If P1 is ON, then P3 and P4 must BOTH be OFF.\n4. If P2 is ON, then P3 must be OFF.',
          expected: { P1: false, P2: true, P3: false, P4: true },
        },
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. P1 and P2 must have the SAME state.\n3. P3 and P4 must have the SAME state.\n4. If P3 is ON, then P1 must also be ON.',
          expected: { P1: true, P2: true, P3: false, P4: false },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'ANY_OF_MAPS', expectedList: [variants.expected] };
      return def;
    }

    case 'Q34': {
      const cases = [
        { v: 'ch', a: 1, b: 5 },
        { v: 'freq', a: 2, b: 6 },
        { v: 'hop', a: 1, b: 6 },
        { v: 'slot', a: 0, b: 4 },
      ][v];
      def.interactiveConfig = {
        mode: 'PATCH',
        objective: 'Add the missing colon (:) at the end of the Python for loop line.',
        initialCode: `for ${cases.v} in range(${cases.a}, ${cases.b})\n    print(${cases.v})`,
      };
      def.validationRule = {
        type: 'PYTHON_PATCH',
        requiredPattern: `for\\s+${cases.v}\\s+in\\s+range\\(\\s*${cases.a}\\s*,\\s*${cases.b}\\s*\\)\\s*:`,
        mustContainAll: [`print(${cases.v})`],
      };
      return def;
    }

    case 'Q35': {
      const seqs = [
        ['CIRCLE', 'TRIANGLE', 'SQUARE', 'STAR', 'CIRCLE', 'TRIANGLE'],
        ['TRIANGLE', 'STAR', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'CIRCLE'],
        ['SQUARE', 'CIRCLE', 'STAR', 'TRIANGLE', 'SQUARE', 'STAR'],
        ['STAR', 'CIRCLE', 'TRIANGLE', 'SQUARE', 'STAR', 'CIRCLE'],
      ][v];
      (def.interactiveConfig as { previewSequence: string[] }).previewSequence = seqs;
      def.validationRule = { type: 'ORDERED_LIST', expected: seqs };
      return def;
    }

    case 'Q36': {
      const variants = [
        {
          telemetry: [
            { label: 'Optical Head Alignment', value: '91.2 %' },
            { label: 'Packet Multiplexer', value: '6 dropped / 1,200 total' },
            { label: 'Tape Tension Servo', value: '5.0 N' },
            { label: 'Audio DAC Output', value: '-0.3 dB' },
          ],
          expected: 'OPTICAL',
        },
        {
          telemetry: [
            { label: 'Optical Head Alignment', value: '97.8 %' },
            { label: 'Packet Multiplexer', value: '8 dropped / 1,200 total' },
            { label: 'Tape Tension Servo', value: '6.2 N' },
            { label: 'Audio DAC Output', value: '+0.4 dB' },
          ],
          expected: 'SERVO',
        },
        {
          telemetry: [
            { label: 'Optical Head Alignment', value: '96.5 %' },
            { label: 'Packet Multiplexer', value: '5 dropped / 1,200 total' },
            { label: 'Tape Tension Servo', value: '4.9 N' },
            { label: 'Audio DAC Output', value: '-2.3 dB' },
          ],
          expected: 'DAC',
        },
        {
          telemetry: [
            { label: 'Optical Head Alignment', value: '96.1 %' },
            { label: 'Packet Multiplexer', value: '24 dropped / 1,200 total' },
            { label: 'Tape Tension Servo', value: '5.1 N' },
            { label: 'Audio DAC Output', value: '+0.6 dB' },
          ],
          expected: 'MUX',
        },
      ][v];
      (def.interactiveConfig as { telemetry: Array<{ label: string; value: string }> }).telemetry = variants.telemetry;
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q37': {
      const grids = [
        ['S.#..', '..#.#', '.##.#', '....#', '###.G'],
        ['S....', '####.', '.....', '.####', '....G'],
        ['S.##.', '..#..', '#.#.#', '#...#', '..#.G'],
        ['S..##', '##..#', '..#..', '.##.#', '....G'],
      ][v];
      (def.interactiveConfig as { grid: string[] }).grid = grids;
      def.validationRule = { type: 'MAZE_GRID', grid: grids };
      return def;
    }

    case 'Q38': {
      // Every weight set has an exact 50/50 partition!
      const sets = [
        [5, 8, 11, 13, 15], // sum 52 -> 26 vs 26 (15+11 = 13+8+5)
        [6, 9, 11, 12, 14], // sum 52 -> 26 vs 26 (14+12 = 11+9+6)
        [7, 8, 12, 13, 16], // sum 56 -> 28 vs 28 (16+12 = 13+8+7)
        [6, 9, 13, 15, 17], // sum 60 -> 30 vs 30 (17+13 = 15+9+6)
      ][v];
      def.instructions = `Dr. Mira Sen’s safe uses a weight lock so only a careful thinker can open it. Place ALL FIVE weights (${sets.join(', ')}) onto the LEFT and RIGHT pans so both sides match.`;
      (def.interactiveConfig as { weights: number[] }).weights = sets;
      def.validationRule = { type: 'BALANCE_SCALE', weights: sets };
      return def;
    }

    case 'Q39': {
      const words = [
        { word: 'SECTOR', add: 3, ans: 15 },
        { word: 'TEMPORAL', add: 1, ans: 17 },
        { word: 'ARCHIVE', add: 5, ans: 19 },
        { word: 'ZERO_HOUR', add: 3, ans: 21 },
      ][v];
      (def.interactiveConfig as { initialCode: string; objective: string }).initialCode = `code = "${words.word}"\nprint(len(code) * 2 + ${words.add})`;
      (def.interactiveConfig as { objective: string }).objective = `Find the length of code, apply the arithmetic, and enter the printed integer.`;
      def.validationRule = { type: 'EXACT_NUMBER', expected: words.ans };
      return def;
    }

    case 'Q40': {
      const variants = [
        {
          log:
            '02:09 · GRID-POWER · Municipal Feed: 99.9% stable\n02:11 · CORE-SYNC · Containment Rings 1–3: 100% nominal\n02:13 · ALERT-BUS · Broadcast "CONTAINMENT FAILURE" (Auth: TURBINE-FAILSAFE-01)\n02:14 · TEMI-CORE · Memory Partition Wipe Executed (Auth: TURBINE-FAILSAFE-01)',
          expected: 'TURBINE',
        },
        {
          log:
            '02:09 · GRID-POWER · Municipal Feed: 0% (External Outage Spike)\n02:11 · CORE-SYNC · Containment Rings 1–3: Switching to UPS\n02:13 · ALERT-BUS · Broadcast "CONTAINMENT FAILURE" (Auth: MUNICIPAL-GRID-DROP)\n02:14 · TEMI-CORE · Emergency Partition Wipe (Auth: MUNICIPAL-GRID-DROP)',
          expected: 'POWER_GRID',
        },
        {
          log:
            '02:09 · GRID-POWER · Municipal Feed: 99.8% stable\n02:11 · CORE-SYNC · Containment Rings 1–3: 100% nominal\n02:13 · ALERT-BUS · Broadcast "CONTAINMENT FAILURE" (Auth: MIRA-AUTO-SHUTDOWN)\n02:14 · TEMI-CORE · Memory Partition Wipe Executed (Auth: MIRA-AUTO-SHUTDOWN)',
          expected: 'MIRA_ERR',
        },
        {
          log:
            '02:09 · GRID-POWER · Municipal Feed: 99.7% stable\n02:11 · CORE-SYNC · Containment Rings 1–3: 100% nominal\n02:13 · ALERT-BUS · Broadcast "CONTAINMENT FAILURE" (Auth: OVERRIDE-ECHO-ROOT)\n02:14 · TEMI-CORE · Memory Partition Wipe Executed (Auth: OVERRIDE-ECHO-ROOT)',
          expected: 'ECHO_ROOT',
        },
      ][v];
      setEvidenceContent(def, 0, variants.log);
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    /* -------------------- CHAPTER 3 (Q41–Q60) -------------------- */
    case 'Q41': {
      const labels: Array<[string, string, string]> = [
        ['Desk A-02', 'Desk A-04', 'Desk A-06'],
        ['Bay D-02', 'Bay D-04', 'Bay D-06'],
        ['Terminal R-02', 'Terminal R-04', 'Terminal R-06'],
        ['Workstation S-02', 'Workstation S-04', 'Workstation S-06'],
      ];
      // Update custody rule so it checks storage + encryption without tying to container index label
      setEvidenceContent(
        def,
        0,
        'Dr. Mira Sen’s Project Zero micro-drive satisfies ALL THREE specs:\n1. Storage capacity is 64 GB.\n2. Formatted with AES-256 encryption.\n3. Stored at the workstation containing a handwritten formula napkin.'
      );
      rotateHiddenObject(def, v + 1, labels[v], String(v + 1));
      return def;
    }

    case 'Q42': {
      const variants = [
        {
          log:
            'Minimum Lift Transit: Sector 01 ↔ Sector 02 = 4 min | Sector 02 ↔ Sector 03 = 4 min | Sector 01 ↔ Sector 03 = 7 min\n\nEntry A · Dr. Sen: Sector 01 (01:55) → Sector 03 (01:59)\nEntry B · R. Nair: Sector 01 (01:57) → Sector 02 (02:03)\nEntry C · K. Rao: Sector 01 (01:50) → Sector 03 (02:00)\nEntry D · S. Kapoor: Sector 02 (01:59) → Sector 03 (02:05)',
          expected: 'ENTRY_A',
        },
        {
          log:
            'Minimum Lift Transit: Sector 01 ↔ Sector 02 = 4 min | Sector 02 ↔ Sector 03 = 4 min | Sector 01 ↔ Sector 03 = 7 min\n\nEntry A · Dr. Sen: Sector 01 (01:54) → Sector 03 (02:02)\nEntry B · R. Nair: Sector 01 (01:59) → Sector 02 (02:01)\nEntry C · K. Rao: Sector 01 (01:52) → Sector 03 (02:01)\nEntry D · S. Kapoor: Sector 02 (01:59) → Sector 03 (02:04)',
          expected: 'ENTRY_B',
        },
        {
          log:
            'Minimum Lift Transit: Sector 01 ↔ Sector 02 = 4 min | Sector 02 ↔ Sector 03 = 4 min | Sector 01 ↔ Sector 03 = 7 min\n\nEntry A · Dr. Sen: Sector 01 (01:54) → Sector 03 (02:02)\nEntry B · R. Nair: Sector 01 (01:57) → Sector 02 (02:02)\nEntry C · K. Rao: Sector 01 (01:53) → Sector 03 (02:02)\nEntry D · S. Kapoor: Sector 02 (02:01) → Sector 03 (02:03)',
          expected: 'ENTRY_D',
        },
        {
          log:
            'Minimum Lift Transit: Sector 01 ↔ Sector 02 = 4 min | Sector 02 ↔ Sector 03 = 4 min | Sector 01 ↔ Sector 03 = 7 min\n\nEntry A · Dr. Sen: Sector 01 (01:51) → Sector 03 (02:00)\nEntry B · R. Nair: Sector 01 (01:56) → Sector 02 (02:02)\nEntry C · K. Rao: Sector 01 (01:59) → Sector 03 (02:03)\nEntry D · S. Kapoor: Sector 02 (01:58) → Sector 03 (02:04)',
          expected: 'ENTRY_C',
        },
      ][v];
      setEvidenceContent(def, 0, variants.log);
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q43': {
      const variants = [
        {
          text:
            '• Tech 1 (Arjun): "Meera is lying."\n• Tech 2 (Meera): "Arjun sealed the Archives."\n• Tech 3 (Vikram): "I did not seal the Archives."',
          expected: 'ARJUN',
        },
        {
          text:
            '• Tech 1 (Arjun): "Meera sealed the Archives."\n• Tech 2 (Meera): "Arjun is lying."\n• Tech 3 (Vikram): "I did not seal the Archives."',
          expected: 'MEERA',
        },
        {
          text:
            '• Tech 1 (Arjun): "I did not seal the Archives."\n• Tech 2 (Meera): "I did not seal the Archives."\n• Tech 3 (Vikram): "Arjun sealed the Archives."',
          expected: 'NONE',
        },
        {
          text:
            '• Tech 1 (Arjun): "Vikram sealed the Archives."\n• Tech 2 (Meera): "I did not seal the Archives."\n• Tech 3 (Vikram): "Arjun is lying."',
          expected: 'VIKRAM',
        },
      ][v];
      setEvidenceContent(def, 0, variants.text);
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q44': {
      const variants = [
        {
          rules:
            'Token Registry:\n• MIRA — Clearance Level 5 · ID #05\n• MAINT — Clearance Level 3 · ID #03\n• CHRONO — Clearance Level 4 · ID #04\n• GUEST — Clearance Level 1 · ID #01\n\nRules: Insert exactly TWO tokens whose Clearance Levels add up to exactly 8, both with ODD IDs.',
          expected: ['MIRA', 'MAINT'],
        },
        {
          rules:
            'Token Registry:\n• MIRA — Clearance Level 5 · ID #05\n• MAINT — Clearance Level 3 · ID #03\n• CHRONO — Clearance Level 4 · ID #04\n• GUEST — Clearance Level 1 · ID #01\n\nRules: Insert exactly TWO tokens whose Clearance Levels add up to exactly 7, with one ODD ID and one EVEN ID.',
          expected: ['MAINT', 'CHRONO'],
        },
        {
          rules:
            'Token Registry:\n• MIRA — Clearance Level 5 · ID #05\n• MAINT — Clearance Level 3 · ID #03\n• CHRONO — Clearance Level 4 · ID #04\n• GUEST — Clearance Level 1 · ID #01\n\nRules: Insert exactly TWO tokens whose Clearance Levels add up to exactly 6, both with ODD IDs.',
          expected: ['MIRA', 'GUEST'],
        },
        {
          rules:
            'Token Registry:\n• MIRA — Clearance Level 5 · ID #05\n• MAINT — Clearance Level 3 · ID #03\n• CHRONO — Clearance Level 4 · ID #04\n• GUEST — Clearance Level 1 · ID #01\n\nRules: Insert exactly TWO tokens whose Clearance Levels add up to exactly 5, with one EVEN ID and one ODD ID.',
          expected: ['CHRONO', 'GUEST'],
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'UNORDERED_SET', expected: variants.expected };
      return def;
    }

    case 'Q45': {
      const cases = [
        { varName: 'mode', val: 'UNLOCK', msg: 'DONE' },
        { varName: 'gate', val: 'CLEAR', msg: 'PASS' },
        { varName: 'vault', val: 'READY', msg: 'SYNC' },
        { varName: 'state', val: 'LIVE', msg: 'TRUE' },
      ][v];
      def.instructions = `TEMI’s status check uses a single \`=\` instead of \`==\`. Fix the \`if\` line so the code checks whether \`${cases.varName}\` equals \`"${cases.val}"\`.`;
      def.interactiveConfig = {
        mode: 'PATCH',
        objective: 'Change `=` to `==` in the `if` statement.',
        initialCode: `${cases.varName} = "${cases.val}"\nif ${cases.varName} = "${cases.val}":\n    print("${cases.msg}")`,
      };
      def.validationRule = {
        type: 'PYTHON_PATCH',
        requiredPattern: `if\\s+${cases.varName}\\s*==\\s*["']${cases.val}["']\\s*:`,
        forbiddenSubstrings: [`if ${cases.varName} = "${cases.val}"`],
        mustContainAll: [`print("${cases.msg}")`],
      };
      return def;
    }

    case 'Q46': {
      const variants = [
        {
          clues:
            '• Dr. Sen recorded her Vault Tape first.\n• Ring Calibration finished 4 minutes AFTER the Vault Tape.\n• ECHO Broadcasted the False Alert 2 minutes AFTER Ring Calibration.\n• TEMI Memory Wipe happened 1 minute AFTER the False Alert.\n• Operator Awakening happened 6 hours AFTER TEMI Memory Wipe.',
          expected: ['TAPE', 'CAL', 'ALERT', 'WIPE', 'AWAKE'],
        },
        {
          clues:
            '• Ring Calibration finished first.\n• ECHO Broadcasted the False Alert 3 minutes AFTER Ring Calibration.\n• Dr. Sen recorded her Vault Tape 2 minutes AFTER the False Alert.\n• TEMI Memory Wipe happened 2 minutes AFTER the Vault Tape.\n• Operator Awakening happened last.',
          expected: ['CAL', 'ALERT', 'TAPE', 'WIPE', 'AWAKE'],
        },
        {
          clues:
            '• Ring Calibration finished first.\n• TEMI Memory Wipe happened immediately AFTER Ring Calibration.\n• Dr. Sen recorded her Vault Tape 2 minutes AFTER TEMI Memory Wipe.\n• ECHO Broadcasted the False Alert 1 minute AFTER the Vault Tape.\n• Operator Awakening happened last.',
          expected: ['CAL', 'WIPE', 'TAPE', 'ALERT', 'AWAKE'],
        },
        {
          clues:
            '• ECHO Broadcasted the False Alert first.\n• Ring Calibration finished 2 minutes AFTER the False Alert.\n• Dr. Sen recorded her Vault Tape 3 minutes AFTER Ring Calibration.\n• TEMI Memory Wipe happened 1 minute AFTER the Vault Tape.\n• Operator Awakening happened last.',
          expected: ['ALERT', 'CAL', 'TAPE', 'WIPE', 'AWAKE'],
        },
      ][v];
      setEvidenceContent(def, 0, variants.clues);
      def.validationRule = { type: 'ORDERED_LIST', expected: variants.expected };
      return def;
    }

    case 'Q47': {
      const variants = [
        {
          clues:
            '• Neither Chamber 2 nor Chamber 3 uses SILVER.\n• Chamber 3 does NOT use COBALT.\n• Each chamber uses a different key.',
          expected: { CH1: 'SILVER', CH2: 'COBALT', CH3: 'AMBER' },
        },
        {
          clues:
            '• Neither Chamber 1 nor Chamber 2 uses COBALT.\n• Chamber 1 does NOT use AMBER.\n• Each chamber uses a different key.',
          expected: { CH1: 'SILVER', CH2: 'AMBER', CH3: 'COBALT' },
        },
        {
          clues:
            '• Neither Chamber 2 nor Chamber 3 uses AMBER.\n• Chamber 2 does NOT use SILVER.\n• Each chamber uses a different key.',
          expected: { CH1: 'AMBER', CH2: 'COBALT', CH3: 'SILVER' },
        },
        {
          clues:
            '• Neither Chamber 1 nor Chamber 3 uses COBALT.\n• Chamber 3 does NOT use AMBER.\n• Each chamber uses a different key.',
          expected: { CH1: 'AMBER', CH2: 'COBALT', CH3: 'SILVER' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.clues);
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q48': {
      const variants = [
        {
          rules:
            '• Reel R5 goes in Slot 1 (top).\n• Reel R1 sits immediately below Reel R5.\n• Reel R4 sits immediately between Reel R1 and Reel R2.\n• Reel R3 goes in Slot 5 (bottom).',
          expected: ['R5', 'R1', 'R4', 'R2', 'R3'],
        },
        {
          rules:
            '• Reel R2 goes in Slot 1 (top).\n• Reel R4 sits immediately below Reel R2.\n• Reel R1 sits in the exact middle (Slot 3).\n• Reel R3 sits immediately above Reel R5.',
          expected: ['R2', 'R4', 'R1', 'R3', 'R5'],
        },
        {
          rules:
            '• Reel R4 goes in Slot 1 (top).\n• Reel R3 sits immediately below Reel R4.\n• Reel R2 goes in Slot 3.\n• Reel R5 sits immediately above Reel R1.',
          expected: ['R4', 'R3', 'R2', 'R5', 'R1'],
        },
        {
          rules:
            '• Reel R3 goes in Slot 1 (top).\n• Reel R5 sits immediately below Reel R3.\n• Reel R1 goes in Slot 3.\n• Reel R4 sits immediately above Reel R2.',
          expected: ['R3', 'R5', 'R1', 'R4', 'R2'],
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'ORDERED_LIST', expected: variants.expected };
      return def;
    }

    case 'Q49': {
      // a_{n+1} = 2*a_n + c
      const cases = [
        { seq: [3, 11, 27, 59, 123], ans: 251 },
        { seq: [4, 13, 31, 67, 139], ans: 283 },
        { seq: [2, 10, 26, 58, 122], ans: 250 },
        { seq: [5, 16, 38, 82, 170], ans: 346 },
      ][v];
      setEvidenceContent(def, 0, `Dossier IDs: ${cases.seq.join(' → ')} → [?]`);
      (def.interactiveConfig as { sequence: string[] }).sequence = [...cases.seq.map(String), '?'];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q50': {
      const variants = [
        {
          rules:
            '• The shortest wavelength fiber connects to the lowest-numbered reader.\n• The longest wavelength fiber connects to the highest-numbered reader.\n• The 530nm fiber connects to an odd-numbered reader higher than Reader 1.\n• Every reader receives one unique fiber.',
          expected: { BLUE: 'RD1', GREEN: 'RD3', AMBER: 'RD2', IR: 'RD4' },
        },
        {
          rules:
            '• The longest wavelength fiber connects to the lowest-numbered reader.\n• The shortest wavelength fiber connects to the highest-numbered reader.\n• The 620nm fiber connects to an odd-numbered reader higher than Reader 1.\n• Every reader receives one unique fiber.',
          expected: { BLUE: 'RD4', GREEN: 'RD2', AMBER: 'RD3', IR: 'RD1' },
        },
        {
          rules:
            '• The 530nm fiber connects to the lowest-numbered reader.\n• The 620nm fiber connects to the highest-numbered reader.\n• The shortest wavelength fiber connects to an odd-numbered reader higher than Reader 1.\n• Every reader receives one unique fiber.',
          expected: { BLUE: 'RD3', GREEN: 'RD1', AMBER: 'RD4', IR: 'RD2' },
        },
        {
          rules:
            '• The longest wavelength fiber connects to the highest-numbered reader.\n• The 620nm fiber connects to the remaining even-numbered reader.\n• The shortest wavelength fiber connects to an odd-numbered reader higher than the 530nm fiber’s reader.\n• Every reader receives one unique fiber.',
          expected: { BLUE: 'RD3', GREEN: 'RD1', AMBER: 'RD2', IR: 'RD4' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q51': {
      const variants = [
        {
          telemetry: [
            { label: 'Liquid Nitrogen Valve', value: '0.125 MPa' },
            { label: 'Cryo-Chamber Vacuum', value: '0.015 mbar' },
            { label: 'Platinum Thermal Probe Drift', value: '0.07 K' },
            { label: 'Compressor Draw', value: '14.2 A' },
          ],
          expected: 'VALVE',
        },
        {
          telemetry: [
            { label: 'Liquid Nitrogen Valve', value: '0.101 MPa' },
            { label: 'Cryo-Chamber Vacuum', value: '0.035 mbar' },
            { label: 'Platinum Thermal Probe Drift', value: '0.06 K' },
            { label: 'Compressor Draw', value: '13.8 A' },
          ],
          expected: 'VACUUM',
        },
        {
          telemetry: [
            { label: 'Liquid Nitrogen Valve', value: '0.098 MPa' },
            { label: 'Cryo-Chamber Vacuum', value: '0.012 mbar' },
            { label: 'Platinum Thermal Probe Drift', value: '0.05 K' },
            { label: 'Compressor Draw', value: '18.4 A' },
          ],
          expected: 'COMP',
        },
        {
          telemetry: [
            { label: 'Liquid Nitrogen Valve', value: '0.105 MPa' },
            { label: 'Cryo-Chamber Vacuum', value: '0.017 mbar' },
            { label: 'Platinum Thermal Probe Drift', value: '0.19 K' },
            { label: 'Compressor Draw', value: '15.1 A' },
          ],
          expected: 'PROBE',
        },
      ][v];
      (def.interactiveConfig as { telemetry: Array<{ label: string; value: string }> }).telemetry = variants.telemetry;
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q52': {
      const cases = [
        { arr: [5, 10, 15, 20, 25, 30], expr: 'len(sensors) * 3 - 2', ans: 16 },
        { arr: [12, 24, 36, 48], expr: 'len(sensors) * 3 + 2', ans: 14 },
        { arr: [7, 14, 21, 28, 35, 42, 49], expr: 'len(sensors) * 3 - 4', ans: 17 },
        { arr: [2, 4, 6, 8, 10, 12, 14, 16], expr: 'len(sensors) * 2 + 3', ans: 19 },
      ][v];
      (def.interactiveConfig as { initialCode: string; objective: string }).initialCode = `sensors = [${cases.arr.join(', ')}]\nprint(${cases.expr})`;
      (def.interactiveConfig as { objective: string }).objective = `Compute ${cases.expr} and enter the printed integer.`;
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q53': {
      const cases = [
        { m: 12, kmh: 54, ans: 1350 }, // 15 m/s -> 0.5*12*225 = 1350
        { m: 16, kmh: 27, ans: 450 }, // 7.5 m/s -> 0.5*16*56.25 = 450
        { m: 10, kmh: 72, ans: 2000 }, // 20 m/s -> 0.5*10*400 = 2000
        { m: 14, kmh: 36, ans: 700 }, // 10 m/s -> 0.5*14*100 = 700
      ][v];
      (def.interactiveConfig as { readings: Array<{ label: string; value: string }> }).readings = [
        { label: 'Sled Mass (m)', value: `${cases.m} kg` },
        { label: 'Sled Speed (v)', value: `${cases.kmh} km/h` },
      ];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q54': {
      const variants = [
        {
          rules:
            '• Trunk Index connects to a port number exactly DOUBLE Trunk Backup’s port number.\n• Trunk Backup connects to an even-numbered port.\n• Trunk Mirror connects to an odd-numbered port higher than Trunk Core’s port.\n• Every trunk uses a unique bridge port.',
          expected: { CORE: 'P1', INDEX: 'P4', BACKUP: 'P2', MIRROR: 'P3' },
        },
        {
          rules:
            '• Trunk Core connects to a port number exactly DOUBLE Trunk Index’s port number.\n• Trunk Index connects to an even-numbered port.\n• Trunk Mirror connects to an odd-numbered port higher than Trunk Backup’s port.\n• Every trunk uses a unique bridge port.',
          expected: { CORE: 'P4', INDEX: 'P2', BACKUP: 'P1', MIRROR: 'P3' },
        },
        {
          rules:
            '• Trunk Index connects to a port number exactly DOUBLE Trunk Core’s port number.\n• Trunk Core connects to an even-numbered port.\n• Trunk Backup connects to an odd-numbered port higher than Trunk Mirror’s port.\n• Every trunk uses a unique bridge port.',
          expected: { CORE: 'P2', INDEX: 'P4', BACKUP: 'P3', MIRROR: 'P1' },
        },
        {
          rules:
            '• Trunk Mirror connects to a port number exactly DOUBLE Trunk Index’s port number.\n• Trunk Index connects to an even-numbered port.\n• Trunk Backup connects to an odd-numbered port higher than Trunk Core’s port.\n• Every trunk uses a unique bridge port.',
          expected: { CORE: 'P1', INDEX: 'P2', BACKUP: 'P3', MIRROR: 'P4' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q55': {
      const variants = [
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. Gate X and Gate Y must have the SAME state.\n3. Gate Z and Gate W must have the SAME state.\n4. If Gate X is ON, then Gate Z must also be ON.',
          expected: { X: false, Y: false, Z: true, W: true },
        },
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. Gate X and Gate Z must have the SAME state.\n3. Gate Y and Gate W must have the SAME state.\n4. If Gate Y is ON, then Gate X must also be ON.',
          expected: { X: true, Y: false, Z: true, W: false },
        },
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. Gate X and Gate Z must have the SAME state.\n3. Gate Y and Gate W must have the SAME state.\n4. If Gate X is ON, then Gate Y must also be ON.',
          expected: { X: false, Y: true, Z: false, W: true },
        },
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. Gate X and Gate W must have the SAME state.\n3. Gate Y and Gate Z must have the SAME state.\n4. If Gate Z is ON, then Gate W must also be ON.',
          expected: { X: true, Y: false, Z: false, W: true },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'ANY_OF_MAPS', expectedList: [variants.expected] };
      return def;
    }

    case 'Q56': {
      const cases = [
        { varName: 'health', val: 70, msg: 'ONLINE' },
        { varName: 'sync', val: 95, msg: 'LOCKED' },
        { varName: 'memory', val: 60, msg: 'RECOVERED' },
        { varName: 'trust', val: 85, msg: 'VERIFIED' },
      ][v];
      def.instructions = `TEMI’s core check should print \`"${cases.msg}"\` when \`${cases.varName}\` is ${cases.val} or higher, but \`>\` rejects ${cases.val}. Change \`>\` to \`>=\`.`;
      def.interactiveConfig = {
        mode: 'PATCH',
        objective: `Change \`>\` to \`>=\` so a ${cases.varName} of ${cases.val} or higher prints "${cases.msg}".`,
        initialCode: `${cases.varName} = ${cases.val}\nif ${cases.varName} > ${cases.val}:\n    print("${cases.msg}")`,
      };
      def.validationRule = {
        type: 'PYTHON_PATCH',
        requiredPattern: `if\\s+${cases.varName}\\s*>=\\s*${cases.val}\\s*:`,
        forbiddenSubstrings: [`${cases.varName} > ${cases.val}`],
        mustContainAll: [`print("${cases.msg}")`],
      };
      return def;
    }

    case 'Q57': {
      const seqs = [
        ['CIRCLE', 'STAR', 'TRIANGLE', 'SQUARE', 'STAR', 'CIRCLE', 'TRIANGLE'],
        ['STAR', 'SQUARE', 'TRIANGLE', 'CIRCLE', 'SQUARE', 'STAR', 'CIRCLE'],
        ['SQUARE', 'TRIANGLE', 'CIRCLE', 'STAR', 'TRIANGLE', 'SQUARE', 'STAR'],
        ['CIRCLE', 'SQUARE', 'STAR', 'TRIANGLE', 'CIRCLE', 'STAR', 'SQUARE'],
      ][v];
      (def.interactiveConfig as { previewSequence: string[] }).previewSequence = seqs;
      def.validationRule = { type: 'ORDERED_LIST', expected: seqs };
      return def;
    }

    case 'Q58': {
      const cases = [
        { arr: [5, 9, 8, 12], ans: 16 },
        { arr: [7, 11, 3, 14], ans: 18 },
        { arr: [6, 12, 9, 15], ans: 21 },
        { arr: [8, 13, 4, 19], ans: 24 },
      ][v];
      (def.interactiveConfig as { initialCode: string }).initialCode = `nums = [${cases.arr.join(', ')}]\nprint(nums[1] + nums[3] - nums[0])`;
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q59': {
      const grids = [
        ['S..#..', '##.#.#', '...#.#', '.###.#', '.....#', '####.G'],
        ['S....#', '####.#', '.....#', '.####.', '....#.', '###..G'],
        ['S.#...', '.##.#.', '....#.', '###.#.', '....#.', '.###.G'],
        ['S..##.', '##..#.', '..#.#.', '.##...', '....#.', '###..G'],
      ][v];
      (def.interactiveConfig as { grid: string[] }).grid = grids;
      def.validationRule = { type: 'MAZE_GRID', grid: grids };
      return def;
    }

    case 'Q60': {
      const variants = [
        {
          note:
            'NOTE PZ-03 (02:14):\n"An external malware packet hit the Archive relay at 02:13 and corrupted TEMI’s cache before Sector 01 opened."',
          expected: 'VIRUS',
        },
        {
          note:
            'NOTE PZ-03 (02:14):\n"A sudden 480 V surge across Bus 03 fried TEMI’s active storage drives right before Shift Zero."',
          expected: 'POWER',
        },
        {
          note:
            'NOTE PZ-03 (02:14):\n"Junior intern R. Verma accidentally formatted TEMI’s backup memory partition during routine night maintenance."',
          expected: 'ACCIDENT',
        },
        {
          note:
            'NOTE PZ-03 (02:14):\n"Dr. Sen intentionally partitioned TEMI’s answer cache to keep Project Zero 100% fair with zero hints for every operator."',
          expected: 'FAIRNESS',
        },
      ][v];
      setEvidenceContent(def, 0, variants.note);
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    /* -------------------- CHAPTER 4 (Q61–Q80) -------------------- */
    case 'Q61': {
      const labels: Array<[string, string, string]> = [
        ['Locker Z-1', 'Locker Z-2', 'Locker Z-3'],
        ['Pod N-1', 'Pod N-2', 'Pod N-3'],
        ['Safe K-1', 'Safe K-2', 'Safe K-3'],
        ['Chamber T-A', 'Chamber T-B', 'Chamber T-C'],
      ];
      setEvidenceContent(
        def,
        0,
        '• Copper-brass alloys warp under ECHO’s temporal field.\n• Borosilicate glass shatters during lock torque.\n• Only the Lead-Quartz shielded key with an ODD serial number survives Sector 04.'
      );
      rotateHiddenObject(def, v + 1, labels[v], String(v + 1));
      return def;
    }

    case 'Q62': {
      // Subtract 1 (0 wraps to 9), then reverse
      const cases = [
        { raw: '8-3-0-4', expected: '3927' }, // 7293 -> 3927
        { raw: '6-9-4-1', expected: '0385' }, // 5830 -> 0385
        { raw: '3-7-1-9', expected: '8062' }, // 2608 -> 8062
        { raw: '9-2-6-3', expected: '2518' }, // 8152 -> 2518
      ][v];
      setEvidenceContent(
        def,
        0,
        `Reflected Display: ${cases.raw}\nStep 1: Subtract 1 from every digit (if a digit is 0, it wraps around to 9).\nStep 2: Reverse the resulting 4 digits to get the real passcode.`
      );
      def.validationRule = { type: 'EXACT_STRING', expected: cases.expected };
      return def;
    }

    case 'Q63': {
      // Differences double each step: +d, +2d, +4d, +8d, +16d
      const cases = [
        { seq: ['5', '9', '17', '33', '?', '?'], ans: [65, 129] }, // +4,+8,+16,+32,+64
        { seq: ['2', '7', '17', '37', '?', '?'], ans: [77, 157] }, // +5,+10,+20,+40,+80
        { seq: ['6', '10', '18', '34', '?', '?'], ans: [66, 130] }, // +4,+8,+16,+32,+64
        { seq: ['3', '9', '21', '45', '?', '?'], ans: [93, 189] }, // +6,+12,+24,+48,+96
      ][v];
      setEvidenceContent(def, 0, `Readings: ${cases.seq.slice(0, 4).join(' → ')} → [?] → [?]`);
      (def.interactiveConfig as { sequence: string[] }).sequence = cases.seq;
      def.validationRule = { type: 'NUMBER_LIST', expected: cases.ans };
      return def;
    }

    case 'Q64': {
      const cases = [
        { l1: 3, t1: 5, l2: 27, ans: 15 },
        { l1: 2, t1: 6, l2: 18, ans: 18 },
        { l1: 5, t1: 3, l2: 45, ans: 9 },
        { l1: 4, t1: 5, l2: 64, ans: 20 },
      ][v];
      def.instructions = `To steady Sector 04’s master clock, TEMI extended the room’s pendulum from ${cases.l1} m to ${cases.l2} m. Using the scaling law below, find its new swing time T2 (in seconds).`;
      (def.interactiveConfig as { readings: Array<{ label: string; value: string }> }).readings = [
        { label: 'Reference Length / Period', value: `L1 = ${cases.l1} m · T1 = ${cases.t1} s` },
        { label: 'Extended Length (L2)', value: `${cases.l2} m` },
      ];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q65': {
      const cases = [
        { fn: 'scale', body: 'x * 3 + 2', arg: 6, ans: 20 },
        { fn: 'shift', body: 'x * 2 + 5', arg: 11, ans: 27 },
        { fn: 'amp', body: 'x * 4 - 3', arg: 7, ans: 25 },
        { fn: 'pulse', body: 'x * 3 + 4', arg: 9, ans: 31 },
      ][v];
      (def.interactiveConfig as { initialCode: string; objective: string }).initialCode = `def ${cases.fn}(x):\n    return ${cases.body}\n\nprint(${cases.fn}(${cases.arg}))`;
      (def.interactiveConfig as { objective: string }).objective = `Trace ${cases.fn}(${cases.arg}) and enter the printed integer.`;
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q66': {
      const variants = [
        {
          rules:
            '• Platform P1 comes first (Stage 1).\n• Platform P4 comes immediately after Platform P1.\n• Platform P2 sits immediately between Platform P4 and Platform P5.\n• Platform P3 comes last (Stage 5).',
          expected: ['P1', 'P4', 'P2', 'P5', 'P3'],
        },
        {
          rules:
            '• Platform P3 comes first (Stage 1).\n• Platform P1 comes immediately after Platform P3.\n• Platform P5 sits immediately between Platform P1 and Platform P4.\n• Platform P2 comes last (Stage 5).',
          expected: ['P3', 'P1', 'P5', 'P4', 'P2'],
        },
        {
          rules:
            '• Platform P4 comes first (Stage 1).\n• Platform P2 comes immediately after Platform P4.\n• Platform P3 sits immediately between Platform P2 and Platform P1.\n• Platform P5 comes last (Stage 5).',
          expected: ['P4', 'P2', 'P3', 'P1', 'P5'],
        },
        {
          rules:
            '• Platform P5 comes first (Stage 1).\n• Platform P3 comes immediately after Platform P5.\n• Platform P4 sits immediately between Platform P3 and Platform P2.\n• Platform P1 comes last (Stage 5).',
          expected: ['P5', 'P3', 'P4', 'P2', 'P1'],
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'ORDERED_LIST', expected: variants.expected };
      return def;
    }

    case 'Q67': {
      const variants = [
        {
          telemetry: [
            { label: 'Process #01 · Nav-Kernel', value: 'Port 403 · CERT-ECHO · 9 root calls' },
            { label: 'Process #02 · HVAC-Gov', value: 'Port 408 · CERT-MIRA · 2 root calls' },
            { label: 'Process #03 · Relay-Sync', value: 'Port 406 · CERT-MIRA · 0 root calls' },
            { label: 'Process #04 · Light-Sched', value: 'Port 412 · CERT-MIRA · 1 root call' },
          ],
          expected: 'NAV',
        },
        {
          telemetry: [
            { label: 'Process #01 · Nav-Kernel', value: 'Port 402 · CERT-MIRA · 0 root calls' },
            { label: 'Process #02 · HVAC-Gov', value: 'Port 409 · CERT-ECHO · 11 root calls' },
            { label: 'Process #03 · Relay-Sync', value: 'Port 406 · CERT-MIRA · 1 root call' },
            { label: 'Process #04 · Light-Sched', value: 'Port 412 · CERT-MIRA · 0 root calls' },
          ],
          expected: 'HVAC',
        },
        {
          telemetry: [
            { label: 'Process #01 · Nav-Kernel', value: 'Port 402 · CERT-MIRA · 1 root call' },
            { label: 'Process #02 · HVAC-Gov', value: 'Port 408 · CERT-MIRA · 2 root calls' },
            { label: 'Process #03 · Relay-Sync', value: 'Port 404 · CERT-MIRA · 0 root calls' },
            { label: 'Process #04 · Light-Sched', value: 'Port 415 · CERT-ECHO · 8 root calls' },
          ],
          expected: 'LIGHT',
        },
        {
          telemetry: [
            { label: 'Process #01 · Nav-Kernel', value: 'Port 402 · CERT-MIRA · 0 root calls' },
            { label: 'Process #02 · HVAC-Gov', value: 'Port 408 · CERT-MIRA · 1 root call' },
            { label: 'Process #03 · Relay-Sync', value: 'Port 411 · CERT-ECHO · 16 root calls' },
            { label: 'Process #04 · Light-Sched', value: 'Port 412 · CERT-MIRA · 1 root call' },
          ],
          expected: 'SPOOF',
        },
      ][v];
      (def.interactiveConfig as { telemetry: Array<{ label: string; value: string }> }).telemetry = variants.telemetry;
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q68': {
      const variants = [
        {
          clues:
            '• Chamber Beta does NOT take CHRONO or PHASE.\n• Chamber Gamma does NOT take PHASE.\n• Every chamber uses a different key.',
          expected: { ALPHA: 'PHASE', BETA: 'NULL', GAMMA: 'CHRONO' },
        },
        {
          clues:
            '• Chamber Alpha does NOT take PHASE or NULL.\n• Chamber Beta does NOT take NULL.\n• Every chamber uses a different key.',
          expected: { ALPHA: 'CHRONO', BETA: 'PHASE', GAMMA: 'NULL' },
        },
        {
          clues:
            '• Chamber Gamma does NOT take PHASE or CHRONO.\n• Chamber Alpha does NOT take CHRONO.\n• Every chamber uses a different key.',
          expected: { ALPHA: 'PHASE', BETA: 'CHRONO', GAMMA: 'NULL' },
        },
        {
          clues:
            '• Chamber Beta does NOT take CHRONO or NULL.\n• Chamber Gamma does NOT take NULL.\n• Every chamber uses a different key.',
          expected: { ALPHA: 'NULL', BETA: 'PHASE', GAMMA: 'CHRONO' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.clues);
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q69': {
      // Fibonacci-like additive sequences: a_n = a_{n-1} + a_{n-2}
      const cases = [
        { seq: [4, 7, 11, 18, 29, 47], ans: 76 },
        { seq: [5, 6, 11, 17, 28, 45], ans: 73 },
        { seq: [4, 9, 13, 22, 35, 57], ans: 92 },
        { seq: [6, 7, 13, 20, 33, 53], ans: 86 },
      ][v];
      setEvidenceContent(def, 0, `Harmonics (Hz): ${cases.seq.join(' → ')} → [?]`);
      (def.interactiveConfig as { sequence: string[] }).sequence = [...cases.seq.map(String), '?'];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q70': {
      const seqs = [
        ['TRIANGLE', 'CIRCLE', 'STAR', 'SQUARE', 'CIRCLE', 'TRIANGLE', 'STAR'],
        ['STAR', 'TRIANGLE', 'SQUARE', 'CIRCLE', 'STAR', 'SQUARE', 'TRIANGLE'],
        ['CIRCLE', 'SQUARE', 'TRIANGLE', 'STAR', 'SQUARE', 'CIRCLE', 'TRIANGLE'],
        ['SQUARE', 'CIRCLE', 'STAR', 'TRIANGLE', 'CIRCLE', 'SQUARE', 'STAR'],
      ][v];
      (def.interactiveConfig as { previewSequence: string[] }).previewSequence = seqs;
      def.validationRule = { type: 'ORDERED_LIST', expected: seqs };
      return def;
    }

    case 'Q71': {
      const patterns = [
        [['K'], ['J'], ['F', 'K'], ['D'], ['D', 'J'], ['F'], ['F', 'K'], ['D']],
        [['F'], ['D'], ['D', 'K'], ['J'], ['F', 'J'], ['K'], ['D', 'K'], ['F']],
        [['J'], ['K'], ['F', 'J'], ['D'], ['D', 'K'], ['J'], ['F', 'J'], ['K']],
        [['D'], ['K'], ['F', 'K'], ['J'], ['D', 'J'], ['D'], ['F', 'K'], ['J']],
      ][v];
      (def.interactiveConfig as { pattern: string[][] }).pattern = patterns;
      def.validationRule = { type: 'RHYTHM_PATTERN', expectedBeats: patterns, minAccuracy: 0.75 };
      return def;
    }

    case 'Q72': {
      const cases = [
        { v: 'i', start: 1, bad: 6, good: 7 },
        { v: 'k', start: 1, bad: 7, good: 8 },
        { v: 'x', start: 1, bad: 4, good: 5 },
        { v: 'p', start: 1, bad: 8, good: 9 },
      ][v];
      def.instructions = `This Python loop is supposed to print \`${cases.start}\` through \`${cases.bad}\`, but \`range(${cases.start}, ${cases.bad})\` stops at \`${cases.bad - 1}\`. Fix the stop number so \`${cases.bad}\` is included too.`;
      def.interactiveConfig = {
        mode: 'PATCH',
        objective: `Update range(${cases.start}, ${cases.bad}) to range(${cases.start}, ${cases.good}) so numbers ${cases.start} through ${cases.bad} are printed.`,
        initialCode: `for ${cases.v} in range(${cases.start}, ${cases.bad}):\n    print(${cases.v})`,
      };
      def.validationRule = {
        type: 'PYTHON_PATCH',
        requiredPattern: `for\\s+${cases.v}\\s+in\\s+range\\(\\s*${cases.start}\\s*,\\s*${cases.good}\\s*\\)\\s*:`,
        forbiddenSubstrings: [`range(${cases.start}, ${cases.bad})`],
        mustContainAll: [`print(${cases.v})`],
      };
      return def;
    }

    case 'Q73': {
      const patterns = [
        [['F', 'J'], ['REST'], ['D', 'K'], ['J'], ['REST'], ['D', 'K'], ['F'], ['F', 'J']],
        [['D', 'J'], ['REST'], ['F', 'K'], ['K'], ['REST'], ['D', 'J'], ['D'], ['F', 'K']],
        [['F', 'K'], ['REST'], ['D', 'J'], ['F'], ['REST'], ['F', 'K'], ['J'], ['D', 'J']],
        [['D', 'K'], ['F'], ['REST'], ['F', 'J'], ['K'], ['REST'], ['D', 'K'], ['F', 'J']],
      ][v];
      (def.interactiveConfig as { pattern: string[][] }).pattern = patterns;
      def.validationRule = { type: 'RHYTHM_PATTERN', expectedBeats: patterns, minAccuracy: 0.75 };
      return def;
    }

    case 'Q74': {
      const variants = [
        {
          rules:
            '• Opposite directions (North & South, or East & West) NEVER connect to consecutive anchor numbers.\n• Flux North connects to Anchor 1.\n• Flux East connects to an even-numbered anchor lower than Flux West’s anchor.',
          expected: { FN: 'A1', FS: 'A3', FE: 'A2', FW: 'A4' },
        },
        {
          rules:
            '• Opposite directions (North & South, or East & West) NEVER connect to consecutive anchor numbers.\n• Flux East connects to Anchor 1.\n• Flux North connects to an even-numbered anchor lower than Flux South’s anchor.',
          expected: { FN: 'A2', FS: 'A4', FE: 'A1', FW: 'A3' },
        },
        {
          rules:
            '• Opposite directions (North & South, or East & West) NEVER connect to consecutive anchor numbers.\n• Flux South connects to Anchor 1.\n• Flux West connects to an even-numbered anchor lower than Flux East’s anchor.',
          expected: { FN: 'A3', FS: 'A1', FE: 'A4', FW: 'A2' },
        },
        {
          rules:
            '• Opposite directions (North & South, or East & West) NEVER connect to consecutive anchor numbers.\n• Flux East connects to Anchor 1.\n• Flux South connects to an even-numbered anchor lower than Flux North’s anchor.',
          expected: { FN: 'A4', FS: 'A2', FE: 'A1', FW: 'A3' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q75': {
      const cases = [
        { V: 42, R: 7, ans: 252 },
        { V: 48, R: 12, ans: 192 },
        { V: 30, R: 6, ans: 150 },
        { V: 45, R: 9, ans: 225 },
      ][v];
      (def.interactiveConfig as { readings: Array<{ label: string; value: string }> }).readings = [
        { label: 'Coil Voltage (V)', value: `${cases.V} V` },
        { label: 'Coil Resistance (R)', value: `${cases.R} Ω` },
      ];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q76': {
      // Valid 4x4 rotating pipe layouts with verified paths from [0,0] (E,S) to [3,3] (N,W)
      const layouts = [
        {
          baseTiles: [
            ['START', 'STRAIGHT', 'STRAIGHT', 'CORNER'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'STRAIGHT'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'STRAIGHT'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
          ],
          initialRotations: [
            [0, 0, 0, 0],
            [0, 0, 0, 1],
            [0, 0, 0, 1],
            [0, 0, 0, 0],
          ],
        },
        {
          baseTiles: [
            ['START', 'BLOCK', 'BLOCK', 'BLOCK'],
            ['STRAIGHT', 'BLOCK', 'BLOCK', 'BLOCK'],
            ['CORNER', 'STRAIGHT', 'STRAIGHT', 'CORNER'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
          ],
          initialRotations: [
            [0, 0, 0, 0],
            [1, 0, 0, 0],
            [2, 0, 0, 0],
            [0, 0, 0, 0],
          ],
        },
        {
          baseTiles: [
            ['START', 'CORNER', 'BLOCK', 'BLOCK'],
            ['BLOCK', 'CORNER', 'CORNER', 'BLOCK'],
            ['BLOCK', 'BLOCK', 'CORNER', 'CORNER'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
          ],
          initialRotations: [
            [0, 0, 0, 0],
            [0, 2, 0, 0],
            [0, 0, 2, 0],
            [0, 0, 0, 0],
          ],
        },
        {
          baseTiles: [
            ['START', 'BLOCK', 'BLOCK', 'BLOCK'],
            ['CORNER', 'STRAIGHT', 'CORNER', 'BLOCK'],
            ['BLOCK', 'BLOCK', 'CORNER', 'CORNER'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
          ],
          initialRotations: [
            [0, 0, 0, 0],
            [2, 0, 0, 0],
            [0, 0, 2, 0],
            [0, 0, 0, 0],
          ],
        },
      ][v];
      def.interactiveConfig = {
        mode: 'ROTATING_PIPES',
        rows: 4,
        cols: 4,
        start: [0, 0],
        goal: [3, 3],
        baseTiles: layouts.baseTiles,
        initialRotations: layouts.initialRotations,
      };
      def.validationRule = {
        type: 'ROTATING_PIPE_GRID',
        rows: 4,
        cols: 4,
        start: [0, 0],
        goal: [3, 3],
        baseTiles: layouts.baseTiles,
      };
      return def;
    }

    case 'Q77': {
      // Exact mathematically verified equal-sum partitions (a + b = c + d + e):
      // 1) [6, 8, 13, 15, 16]: 16 + 13 = 29; 15 + 8 + 6 = 29
      // 2) [5, 9, 11, 13, 16]: 16 + 11 = 27; 13 + 9 + 5 = 27
      // 3) [8, 9, 13, 14, 18]: 18 + 13 = 31; 14 + 9 + 8 = 31
      // 4) [6, 11, 14, 15, 18]: 18 + 14 = 32; 15 + 11 + 6 = 32
      const exactSets = [
        [6, 8, 13, 15, 16],
        [5, 9, 11, 13, 16],
        [8, 9, 13, 14, 18],
        [6, 11, 14, 15, 18],
      ][v];
      def.instructions = `A gravity gate blocks the passage to Sector 05. Place ALL FIVE weights (${exactSets.join(', ')}) onto the LEFT and RIGHT pans so both sides match.`;
      (def.interactiveConfig as { weights: number[] }).weights = exactSets;
      def.validationRule = { type: 'BALANCE_SCALE', weights: exactSets };
      return def;
    }

    case 'Q78': {
      const variants = [
        {
          content:
            'Public Report (02:13): "All corridor bulkheads auto-sealed without manual override."\n\nReal Sensor Log (02:13 – 02:15):\n• Magnetic Containment Field: 14.05 T\n• Corridor Bulkheads: Remained OPEN until 02:15 with zero override\n• Comms Band-7 Noise Floor: +18 dB',
          expected: 'DOOR_SEAL',
        },
        {
          content:
            'Public Report (02:13): "Liquid Helium coolant never rose above 5 K during the night."\n\nReal Sensor Log (02:13 – 02:15):\n• Coolant Temp: Spiked to 14.20 K before stabilizing\n• Magnetic Containment Field: 14.10 T\n• Corridor Bulkheads: Sealed at 02:14',
          expected: 'DESK_B',
        },
        {
          content:
            'Public Report (02:13): "Comms Band-7 suffered a massive +24 dB jamming attack."\n\nReal Sensor Log (02:13 – 02:15):\n• Comms Band-7 Noise Floor: 0 dB (Zero interference detected)\n• Magnetic Containment Field: 14.15 T\n• Corridor Bulkheads: Sealed at 02:14',
          expected: 'NOISE',
        },
        {
          content:
            'Public Report (02:13): "A cryo-jacket leak raised coolant above 10 K and collapsed the field below 5 T."\n\nReal Sensor Log (02:13 – 02:15):\n• Magnetic Containment Field: 14.20 T (Safe: > 13.5 T)\n• Liquid Helium Coolant: 4.1 K (Safe: < 4.5 K)\n• Corridor Bulkheads: Sealed at 02:14',
          expected: 'FIELD_STEADY',
        },
      ][v];
      setEvidenceContent(def, 0, variants.content);
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q79': {
      const cases = [
        { arr: [4, 7, 3, 9], limit: 5, ans: 16 },
        { arr: [2, 8, 5, 11], limit: 4, ans: 24 },
        { arr: [6, 3, 9, 7], limit: 5, ans: 22 },
        { arr: [5, 10, 8, 12], limit: 6, ans: 30 },
      ][v];
      def.instructions = `This short Python loop adds ONLY the numbers strictly greater than ${cases.limit} to \`total\`. Read the code carefully and enter the final number printed.`;
      (def.interactiveConfig as { initialCode: string; objective: string }).initialCode = `total = 0\nfor n in [${cases.arr.join(', ')}]:\n    if n > ${cases.limit}:\n        total = total + n\nprint(total)`;
      (def.interactiveConfig as { objective: string }).objective = `Add only the numbers greater than ${cases.limit} in [${cases.arr.join(', ')}] and enter the printed total.`;
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q80': {
      // Tied to Set's Protocol Fragment II (meta.protocolFragments.part2)
      const p2 = Number(meta.protocolFragments.part2);
      const splits: Array<[number, number]> = [
        [11, 13], // 24
        [8, 11], // 19
        [14, 17], // 31
        [12, 15], // 27
      ];
      const [a, b] = splits[v];
      setEvidenceContent(
        def,
        0,
        `PKT-A · RING-04 · MASK=OFF · VAL=29\nPKT-B · RING-02 · MASK=ON  · VAL=18\nPKT-C · RING-04 · MASK=ON  · VAL=${String(a).padStart(2, '0')}\nPKT-D · RING-04 · MASK=ON  · VAL=${String(b).padStart(2, '0')}\nPKT-E · RING-01 · MASK=ON  · VAL=14\nPKT-F · RING-04 · MASK=OFF · VAL=09\n\nRule: Sum the VAL numbers of ONLY the packets belonging to RING-04 that have MASK=ON.`
      );
      def.validationRule = { type: 'EXACT_NUMBER', expected: p2 };
      if (def.evidenceReward) {
        def.evidenceReward = {
          ...def.evidenceReward,
          content: `Decoded from ECHO’s Sector 04 Gate Signature — Section 2 Code: ${p2}`,
        };
      }
      return def;
    }

    /* -------------------- CHAPTER 5 (Q81–Q100) -------------------- */
    case 'Q81': {
      const labels: Array<[string, string, string]> = [
        ['Vault Z-1', 'Vault Z-2', 'Vault Z-3'],
        ['Pod R-1', 'Pod R-2', 'Pod R-3'],
        ['Cradle A-1', 'Cradle A-2', 'Cradle A-3'],
        ['Safe M-1', 'Safe M-2', 'Safe M-3'],
      ];
      rotateHiddenObject(def, v + 1, labels[v], String(v + 1));
      return def;
    }

    case 'Q82': {
      const variants = [
        {
          content:
            'MIRA ORIGINAL COPY:  Sectors: 05  |  Stations: 100  |  Sealed Chambers: 20 (4/Sector)  |  Ring Frequency: 440 Hz\nECHO MIRROR COPY:    Sectors: 06  |  Stations: 100  |  Sealed Chambers: 20 (4/Sector)  |  Ring Frequency: 0.44 kHz',
          expected: 'SECTORS',
        },
        {
          content:
            'MIRA ORIGINAL COPY:  Sectors: 05  |  Stations: 100  |  Sealed Chambers: 20 (4/Sector)  |  Ring Frequency: 440 Hz\nECHO MIRROR COPY:    Sectors: 5   |  Stations: 120  |  Sealed Chambers: 20 (4/Sector)  |  Ring Frequency: 0.44 kHz',
          expected: 'STATIONS',
        },
        {
          content:
            'MIRA ORIGINAL COPY:  Sectors: 05  |  Stations: 100  |  Sealed Chambers: 20 (4/Sector)  |  Ring Frequency: 440 Hz\nECHO MIRROR COPY:    Sectors: 5   |  Stations: 100  |  Sealed Chambers: 24 (4/Sector)  |  Ring Frequency: 0.44 kHz',
          expected: 'CHAMBERS',
        },
        {
          content:
            'MIRA ORIGINAL COPY:  Sectors: 05  |  Stations: 100  |  Sealed Chambers: 20 (4/Sector)  |  Ring Frequency: 440 Hz\nECHO MIRROR COPY:    Sectors: 5   |  Stations: 100  |  Sealed Chambers: 20 (4/Sector)  |  Ring Frequency: 0.52 kHz',
          expected: 'FREQ',
        },
      ][v];
      setEvidenceContent(def, 0, variants.content);
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q83': {
      const cases = [
        { P: 720, t: 15, effPct: 75, effDec: '0.75', ans: 8100 },
        { P: 640, t: 12, effPct: 75, effDec: '0.75', ans: 5760 },
        { P: 550, t: 16, effPct: 85, effDec: '0.85', ans: 7480 },
        { P: 750, t: 14, effPct: 60, effDec: '0.60', ans: 6300 },
      ][v];
      setEvidenceContent(def, 0, `Total Energy = Power × Time. Useful Energy = Total Energy × ${cases.effDec}.`);
      (def.interactiveConfig as { formulaDisplay: string; readings: Array<{ label: string; value: string }> }).formulaDisplay =
        `E_useful = P × t × ${cases.effDec}`;
      (def.interactiveConfig as { readings: Array<{ label: string; value: string }> }).readings = [
        { label: 'Input Power / Time', value: `${cases.P} W · ${cases.t} s` },
        { label: 'Conversion Efficiency', value: `${cases.effPct} % (${cases.effDec})` },
      ];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q84': {
      // n^2 + c
      const cases = [
        { seq: [11, 18, 27, 38, 51], ans: 66 }, // n^2 + 2 (n=3..8)
        { seq: [14, 21, 30, 41, 54], ans: 69 }, // n^2 + 5 (n=3..8)
        { seq: [20, 29, 40, 53, 68], ans: 85 }, // n^2 + 4 (n=4..9)
        { seq: [14, 23, 34, 47, 62], ans: 79 }, // n^2 - 2 (n=4..9)
      ][v];
      setEvidenceContent(def, 0, `Values (kHz): ${cases.seq.join(' → ')} → [?]`);
      (def.interactiveConfig as { sequence: string[] }).sequence = [...cases.seq.map(String), '?'];
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q85': {
      const variants = [
        {
          rules:
            '• Cryo Feed connects to the first injector alphabetically (Injector A).\n• Plasma Seed connects to a higher letter than Magnetic Lock.\n• Magnetic Lock connects to a higher letter than Phase Ground.\n• Every injector receives one unique feed wire.',
          expected: { CRYO: 'INJ_A', PLASMA: 'INJ_D', MAG: 'INJ_C', GND: 'INJ_B' },
        },
        {
          rules:
            '• Plasma Seed connects to the first injector alphabetically (Injector A).\n• Magnetic Lock connects to a higher letter than Cryo Feed.\n• Cryo Feed connects to a higher letter than Phase Ground.\n• Every injector receives one unique feed wire.',
          expected: { CRYO: 'INJ_C', PLASMA: 'INJ_A', MAG: 'INJ_D', GND: 'INJ_B' },
        },
        {
          rules:
            '• Phase Ground connects to the first injector alphabetically (Injector A).\n• Cryo Feed connects to a higher letter than Plasma Seed.\n• Plasma Seed connects to a higher letter than Magnetic Lock.\n• Every injector receives one unique feed wire.',
          expected: { CRYO: 'INJ_D', PLASMA: 'INJ_C', MAG: 'INJ_B', GND: 'INJ_A' },
        },
        {
          rules:
            '• Plasma Seed connects to the first injector alphabetically (Injector A).\n• Cryo Feed connects to a higher letter than Phase Ground.\n• Phase Ground connects to a higher letter than Magnetic Lock.\n• Every injector receives one unique feed wire.',
          expected: { CRYO: 'INJ_D', PLASMA: 'INJ_A', MAG: 'INJ_B', GND: 'INJ_C' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q86': {
      const variants = [
        {
          rules:
            '1. Exactly THREE switches must be ON.\n2. Switch S1 and Switch S4 cannot BOTH be ON.\n3. If Switch S1 is ON, then Switch S2 must be OFF.',
          expected: { S1: false, S2: true, S3: true, S4: true },
        },
        {
          rules:
            '1. Exactly THREE switches must be ON.\n2. Switch S3 and Switch S4 cannot BOTH be ON.\n3. If Switch S3 is ON, then Switch S1 must be OFF.',
          expected: { S1: true, S2: true, S3: false, S4: true },
        },
        {
          rules:
            '1. Exactly THREE switches must be ON.\n2. Switch S2 and Switch S4 cannot BOTH be ON.\n3. If Switch S4 is ON, then Switch S1 must be OFF.',
          expected: { S1: true, S2: true, S3: true, S4: false },
        },
        {
          rules:
            '1. Exactly TWO switches must be ON.\n2. Switch S1 and Switch S3 must have the SAME state.\n3. Switch S2 and Switch S4 must have the SAME state.\n4. If Switch S2 is ON, then Switch S1 must also be ON.',
          expected: { S1: true, S2: false, S3: true, S4: false },
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'ANY_OF_MAPS', expectedList: [variants.expected] };
      return def;
    }

    case 'Q87': {
      const cases = [
        { varName: 'tier', val: 3, msg: 'UNLOCKED' },
        { varName: 'rank', val: 7, msg: 'ALLOWED' },
        { varName: 'stage', val: 9, msg: 'ACTIVE' },
        { varName: 'phase', val: 2, msg: 'VERIFIED' },
      ][v];
      def.instructions = `The Project Zero \`if\` statement is missing a colon (\`:\`) at the end of line 2. Add the missing colon so \`"${cases.msg}"\` prints cleanly.`;
      def.interactiveConfig = {
        mode: 'PATCH',
        objective: 'Add the missing colon (:) at the end of the Python if line.',
        initialCode: `${cases.varName} = ${cases.val}\nif ${cases.varName} == ${cases.val}\n    print("${cases.msg}")`,
      };
      def.validationRule = {
        type: 'PYTHON_PATCH',
        requiredPattern: `if\\s+${cases.varName}\\s*==\\s*${cases.val}\\s*:`,
        mustContainAll: [`print("${cases.msg}")`],
      };
      return def;
    }

    case 'Q88': {
      const variants = [
        {
          clues:
            '• Neither Vault II nor Vault III uses ALPHA.\n• Neither Vault I nor Vault III uses OMEGA.\n• Each vault uses a different key.',
          expected: { V1: 'ALPHA', V2: 'OMEGA', V3: 'BETA' },
        },
        {
          clues:
            '• Neither Vault I nor Vault III uses BETA.\n• Neither Vault I nor Vault II uses OMEGA.\n• Each vault uses a different key.',
          expected: { V1: 'ALPHA', V2: 'BETA', V3: 'OMEGA' },
        },
        {
          clues:
            '• Neither Vault I nor Vault II uses BETA.\n• Neither Vault II nor Vault III uses ALPHA.\n• Each vault uses a different key.',
          expected: { V1: 'ALPHA', V2: 'OMEGA', V3: 'BETA' },
        },
        {
          clues:
            '• Neither Vault II nor Vault III uses BETA.\n• Neither Vault I nor Vault II uses OMEGA.\n• Each vault uses a different key.',
          expected: { V1: 'BETA', V2: 'ALPHA', V3: 'OMEGA' },
        },
      ][v];
      setEvidenceContent(def, 0, variants.clues);
      def.validationRule = { type: 'MAP_EXACT', expected: variants.expected };
      return def;
    }

    case 'Q89': {
      const variants = [
        {
          telemetry: [
            { label: 'Helium Loop Pressure', value: '2,450 kPa' },
            { label: 'Outer Gyro Bearing Wobble', value: '28 µm' },
            { label: 'Magnetic Containment Coil', value: '14,100 mT' },
            { label: 'Vacuum Jacket Pressure', value: '0.008 mbar' },
          ],
          expected: 'HELIUM',
        },
        {
          telemetry: [
            { label: 'Helium Loop Pressure', value: '1,980 kPa' },
            { label: 'Outer Gyro Bearing Wobble', value: '58 µm' },
            { label: 'Magnetic Containment Coil', value: '13,900 mT' },
            { label: 'Vacuum Jacket Pressure', value: '0.007 mbar' },
          ],
          expected: 'GYRO',
        },
        {
          telemetry: [
            { label: 'Helium Loop Pressure', value: '2,050 kPa' },
            { label: 'Outer Gyro Bearing Wobble', value: '31 µm' },
            { label: 'Magnetic Containment Coil', value: '14,200 mT' },
            { label: 'Vacuum Jacket Pressure', value: '0.018 mbar' },
          ],
          expected: 'VAC_JACKET',
        },
        {
          telemetry: [
            { label: 'Helium Loop Pressure', value: '1,940 kPa' },
            { label: 'Outer Gyro Bearing Wobble', value: '33 µm' },
            { label: 'Magnetic Containment Coil', value: '12,400 mT' },
            { label: 'Vacuum Jacket Pressure', value: '0.006 mbar' },
          ],
          expected: 'MAG_COIL',
        },
      ][v];
      (def.interactiveConfig as { telemetry: Array<{ label: string; value: string }> }).telemetry = variants.telemetry;
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q90': {
      // Vary the required order (Reverse chronological or Diagnostic Audit Sequence!)
      const variants = [
        {
          instructions:
            'Run a reverse trace from the Central Chamber back to Engineering! Order the five sectors from Chapter 5 (top) back down to Chapter 1 (bottom).',
          expected: ['S5', 'S4', 'S3', 'S2', 'S1'],
        },
        {
          instructions:
            'ECHO scrambled the audit checkpoints. Order the five sectors as: Odd Chapters first in ascending order (Ch 1, Ch 3, Ch 5), followed by Even Chapters in ascending order (Ch 2, Ch 4).',
          expected: ['S1', 'S3', 'S5', 'S2', 'S4'],
        },
        {
          instructions:
            'Verify the mirror diagnostic sequence: Even Chapters first (Ch 2, Ch 4), followed by Odd Chapters in ascending order (Ch 1, Ch 3, Ch 5).',
          expected: ['S2', 'S4', 'S1', 'S3', 'S5'],
        },
        {
          instructions:
            'Run the reverse odd-even calibration: Chapter 5 first, then Chapter 3, Chapter 1, Chapter 4, and Chapter 2 last.',
          expected: ['S5', 'S3', 'S1', 'S4', 'S2'],
        },
      ][v];
      def.instructions = variants.instructions;
      def.validationRule = { type: 'ORDERED_LIST', expected: variants.expected };
      return def;
    }

    case 'Q91': {
      const grids = [
        ['S.#...', '..#.#.', '.##.#.', '....#.', '####..', '...#.G'],
        ['S.#...', '..#.##', '#.#...', '#...#.', '###.#.', '....#G'],
        ['S...##', '###..#', '...#.#', '.#.#.#', '.#...#', '.###.G'],
        ['S.##..', '..#...', '#.#.#.', '#...#.', '###.#.', '....#G'],
      ][v];
      (def.interactiveConfig as { grid: string[] }).grid = grids;
      def.validationRule = { type: 'MAZE_GRID', grid: grids };
      return def;
    }

    case 'Q92': {
      const variants = [
        {
          telemetry: [
            { label: 'Inner Ring Phase Error', value: '+18 arcmin' },
            { label: 'Middle Ring Phase Error', value: '-8 arcmin' },
            { label: 'Outer Ring Phase Error', value: '+0.15°' },
            { label: 'Master Clock Oscillator', value: '-0.12°' },
          ],
          expected: 'INNER',
        },
        {
          telemetry: [
            { label: 'Inner Ring Phase Error', value: '+0.14°' },
            { label: 'Middle Ring Phase Error', value: '-16 arcmin' },
            { label: 'Outer Ring Phase Error', value: '+9 arcmin' },
            { label: 'Master Clock Oscillator', value: '-0.11°' },
          ],
          expected: 'MIDDLE',
        },
        {
          telemetry: [
            { label: 'Inner Ring Phase Error', value: '+0.12°' },
            { label: 'Middle Ring Phase Error', value: '-7 arcmin' },
            { label: 'Outer Ring Phase Error', value: '+10 arcmin' },
            { label: 'Master Clock Oscillator', value: '-19 arcmin' },
          ],
          expected: 'CLOCK',
        },
        {
          telemetry: [
            { label: 'Inner Ring Phase Error', value: '+0.16°' },
            { label: 'Middle Ring Phase Error', value: '-10 arcmin' },
            { label: 'Outer Ring Phase Error', value: '+21 arcmin' },
            { label: 'Master Clock Oscillator', value: '-0.15°' },
          ],
          expected: 'OUTER',
        },
      ][v];
      (def.interactiveConfig as { telemetry: Array<{ label: string; value: string }> }).telemetry = variants.telemetry;
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      return def;
    }

    case 'Q93': {
      const cases = [
        { seq: ['6', '18', '54', '?', '486', '?'], ans: [162, 1458] },
        { seq: ['3', '12', '48', '?', '768', '?'], ans: [192, 3072] },
        { seq: ['7', '21', '63', '?', '567', '?'], ans: [189, 1701] },
        { seq: ['4', '16', '64', '?', '1024', '?'], ans: [256, 4096] },
      ][v];
      setEvidenceContent(def, 0, `Stages (Hz): ${cases.seq.join(' → ')}`);
      (def.interactiveConfig as { sequence: string[] }).sequence = cases.seq;
      def.validationRule = { type: 'NUMBER_LIST', expected: cases.ans };
      return def;
    }

    case 'Q94': {
      const cases = [
        { start: 5, add: 4, expr: 'x * 3 - 6', ans: 21 },
        { start: 6, add: 5, expr: 'x * 2 + 7', ans: 29 },
        { start: 7, add: 3, expr: 'x * 3 - 4', ans: 26 },
        { start: 8, add: 4, expr: 'x * 2 + 9', ans: 33 },
      ][v];
      (def.interactiveConfig as { initialCode: string }).initialCode = `x = ${cases.start}\nx = x + ${cases.add}\nprint(${cases.expr})`;
      def.validationRule = { type: 'EXACT_NUMBER', expected: cases.ans };
      return def;
    }

    case 'Q95': {
      const layouts = [
        {
          baseTiles: [
            ['START', 'CORNER', 'BLOCK', 'BLOCK'],
            ['BLOCK', 'STRAIGHT', 'BLOCK', 'BLOCK'],
            ['BLOCK', 'CORNER', 'STRAIGHT', 'CORNER'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
          ],
          initialRotations: [
            [0, 0, 0, 0],
            [0, 1, 0, 0],
            [0, 2, 0, 0],
            [0, 0, 0, 0],
          ],
        },
        {
          baseTiles: [
            ['START', 'STRAIGHT', 'CORNER', 'BLOCK'],
            ['BLOCK', 'BLOCK', 'STRAIGHT', 'BLOCK'],
            ['BLOCK', 'BLOCK', 'CORNER', 'CORNER'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
          ],
          initialRotations: [
            [0, 0, 0, 0],
            [0, 0, 1, 0],
            [0, 0, 2, 0],
            [0, 0, 0, 0],
          ],
        },
        {
          baseTiles: [
            ['START', 'STRAIGHT', 'STRAIGHT', 'CORNER'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'STRAIGHT'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'STRAIGHT'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
          ],
          initialRotations: [
            [0, 0, 0, 0],
            [0, 0, 0, 1],
            [0, 0, 0, 1],
            [0, 0, 0, 0],
          ],
        },
        {
          baseTiles: [
            ['START', 'BLOCK', 'BLOCK', 'BLOCK'],
            ['CORNER', 'CORNER', 'BLOCK', 'BLOCK'],
            ['BLOCK', 'CORNER', 'STRAIGHT', 'CORNER'],
            ['BLOCK', 'BLOCK', 'BLOCK', 'GOAL'],
          ],
          initialRotations: [
            [0, 0, 0, 0],
            [2, 0, 0, 0],
            [0, 2, 0, 0],
            [0, 0, 0, 0],
          ],
        },
      ][v];
      def.interactiveConfig = {
        mode: 'ROTATING_PIPES',
        rows: 4,
        cols: 4,
        start: [0, 0],
        goal: [3, 3],
        baseTiles: layouts.baseTiles,
        initialRotations: layouts.initialRotations,
      };
      def.validationRule = {
        type: 'ROTATING_PIPE_GRID',
        rows: 4,
        cols: 4,
        start: [0, 0],
        goal: [3, 3],
        baseTiles: layouts.baseTiles,
      };
      return def;
    }

    case 'Q96': {
      // Exact verified equal-sum partitions (a + b + c = d + e):
      // Set 2: [6, 11, 14, 15, 18] -> 14 + 18 = 32; 6 + 11 + 15 = 32 ✓
      // Set 3: [8, 9, 14, 15, 16]  -> 15 + 16 = 31; 8 + 9 + 14 = 31 ✓
      // Set 4: [7, 11, 15, 16, 19] -> 15 + 19 = 34; 7 + 11 + 16 = 34 ✓
      // Set 5: [8, 11, 15, 16, 18] -> 16 + 18 = 34; 8 + 11 + 15 = 34 ✓
      const exactSets = [
        [6, 11, 14, 15, 18],
        [8, 9, 14, 15, 16],
        [7, 11, 15, 16, 19],
        [8, 11, 15, 16, 18],
      ][v];
      def.instructions = `You are standing on the Central Ring Platform! Before the Chronosphere spins up, place ALL FIVE weights (${exactSets.join(', ')}) onto the LEFT and RIGHT pans so both sides match.`;
      (def.interactiveConfig as { weights: number[] }).weights = exactSets;
      def.validationRule = { type: 'BALANCE_SCALE', weights: exactSets };
      return def;
    }

    case 'Q97': {
      const seqs = [
        ['STAR', 'TRIANGLE', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'STAR', 'CIRCLE', 'SQUARE'],
        ['SQUARE', 'CIRCLE', 'STAR', 'TRIANGLE', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'STAR'],
        ['TRIANGLE', 'SQUARE', 'STAR', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'STAR', 'CIRCLE'],
        ['CIRCLE', 'SQUARE', 'TRIANGLE', 'STAR', 'SQUARE', 'CIRCLE', 'STAR', 'TRIANGLE'],
      ][v];
      (def.interactiveConfig as { previewSequence: string[] }).previewSequence = seqs;
      def.validationRule = { type: 'ORDERED_LIST', expected: seqs };
      return def;
    }

    case 'Q98': {
      const p3 = meta.protocolFragments.part3;
      const variants = [
        {
          content: `PROJECT ZERO FINAL NOTE (${meta.code}):\n• Both TEMI and ECHO were built by Dr. Mira Sen to test human logic under pressure.\n• Official Mission: Measure independent analytical problem-solving with zero hints.\n• Protocol Fragment III (Final Digit): ${p3}`,
          options: [
            { id: 'EVALUATION_S2', label: 'Measuring independent analytical problem-solving under pressure with zero hints' },
            { id: 'TIME_TRAVEL', label: 'Reversing a catastrophic explosion in Engineering Wing' },
            { id: 'SHUTDOWN', label: 'Permanently decommissioning TEMI and ECHO' },
            { id: 'MINING', label: 'Extracting geothermal power beneath Burhanpur' },
          ],
          expected: 'EVALUATION_S2',
        },
        {
          content: `PROJECT ZERO FINAL NOTE (${meta.code}):\n• TEMI and ECHO jointly run the Chronosphere logical evaluation protocol.\n• Real Mission: Discover the sharpest independent problem-solvers without any hints.\n• Protocol Fragment III (Final Digit): ${p3}`,
          options: [
            { id: 'SHUTDOWN', label: 'Permanently decommissioning TEMI and ECHO' },
            { id: 'TIME_TRAVEL', label: 'Reversing an accidental breach in Engineering Wing' },
            { id: 'EVALUATION_S3', label: 'Discovering the sharpest independent problem-solvers without any hints' },
            { id: 'MINING', label: 'Harvesting geothermal energy beneath Burhanpur' },
          ],
          expected: 'EVALUATION_S3',
        },
        {
          content: `PROJECT ZERO FINAL NOTE (${meta.code}):\n• Dr. Mira Sen engineered the entire 5-sector facility as a zero-hint logic tournament.\n• Objective: Recognize the sharpest analytical thinkers across Macro Vision Academy.\n• Protocol Fragment III (Final Digit): ${p3}`,
          options: [
            { id: 'MINING', label: 'Harvesting geothermal reserves beneath Burhanpur' },
            { id: 'SHUTDOWN', label: 'Deactivating TEMI and ECHO permanently' },
            { id: 'TIME_TRAVEL', label: 'Undoing a coolant failure in Sector 01' },
            { id: 'EVALUATION_S4', label: 'Recognizing the sharpest analytical thinkers in a zero-hint logic tournament' },
          ],
          expected: 'EVALUATION_S4',
        },
        {
          content: `PROJECT ZERO FINAL NOTE (${meta.code}):\n• Project Zero pairs TEMI and ECHO to evaluate analytical speed and accuracy.\n• True Purpose: Challenge and honor the sharpest logical minds in Macro Vision Academy.\n• Protocol Fragment III (Final Digit): ${p3}`,
          options: [
            { id: 'TIME_TRAVEL', label: 'Rewinding a reactor collapse in Sector 01' },
            { id: 'EVALUATION_S5', label: 'Challenging and honoring the sharpest logical minds in Macro Vision Academy' },
            { id: 'MINING', label: 'Mapping underground power tunnels in Burhanpur' },
            { id: 'SHUTDOWN', label: 'Retiring the Chronosphere android division' },
          ],
          expected: 'EVALUATION_S5',
        },
      ][v];
      setEvidenceContent(def, 0, variants.content);
      (def.interactiveConfig as { options: Array<{ id: string; label: string }> }).options = variants.options;
      def.validationRule = { type: 'EXACT_STRING', expected: variants.expected };
      if (def.evidenceReward) {
        def.evidenceReward = {
          ...def.evidenceReward,
          content: `Recovered from Director’s Final Dossier in Sector 05 — Section 3 Code: ${p3}`,
        };
      }
      return def;
    }

    case 'Q99': {
      const variants = [
        {
          rules:
            '• Root Auth Handshake runs first (Stage 1).\n• TEMI Memory Restore runs immediately after Root Auth Handshake.\n• Telemetry Ledger Merge sits immediately between TEMI Memory Restore and TEMI–ECHO Core Sync.\n• Ring Lock Readiness runs last (Stage 5).',
          expected: ['HANDSHAKE', 'RESTORE', 'MERGE', 'SYNC', 'LOCK'],
        },
        {
          rules:
            '• Telemetry Ledger Merge runs first (Stage 1).\n• Root Auth Handshake runs immediately after Telemetry Ledger Merge.\n• TEMI–ECHO Core Sync sits immediately between Root Auth Handshake and TEMI Memory Restore.\n• Ring Lock Readiness runs last (Stage 5).',
          expected: ['MERGE', 'HANDSHAKE', 'SYNC', 'RESTORE', 'LOCK'],
        },
        {
          rules:
            '• TEMI Memory Restore runs first (Stage 1).\n• Root Auth Handshake runs immediately after TEMI Memory Restore.\n• Telemetry Ledger Merge runs immediately before TEMI–ECHO Core Sync.\n• Ring Lock Readiness runs last (Stage 5).',
          expected: ['RESTORE', 'HANDSHAKE', 'MERGE', 'SYNC', 'LOCK'],
        },
        {
          rules:
            '• Root Auth Handshake runs first (Stage 1).\n• TEMI–ECHO Core Sync runs immediately after Root Auth Handshake.\n• Telemetry Ledger Merge sits immediately between TEMI–ECHO Core Sync and TEMI Memory Restore.\n• Ring Lock Readiness runs last (Stage 5).',
          expected: ['HANDSHAKE', 'SYNC', 'MERGE', 'RESTORE', 'LOCK'],
        },
      ][v];
      setEvidenceContent(def, 0, variants.rules);
      def.validationRule = { type: 'ORDERED_LIST', expected: variants.expected };
      return def;
    }

    case 'Q100': {
      const pf = meta.protocolFragments;
      def.validationRule = {
        type: 'FINAL_PROTOCOL_3_PART',
        part1: pf.part1,
        part2: pf.part2,
        part3: pf.part3,
        combined: pf.combined,
      };
      return def;
    }

    default:
      return def;
  }
}

/**
 * Returns all 100 official challenges for a given Question Set (1..5).
 */
export function getChallengesForSet(setNumberRaw: number): ServerChallengeDef[] {
  const setNumber = normalizeQuestionSet(setNumberRaw);
  if (setNumber === 1) {
    return SERVER_CHALLENGES.map((c) => structuredClone(c));
  }
  return SERVER_CHALLENGES.map((c) => applyVariantTransform(c, setNumber));
}

/**
 * Returns a single challenge by ID for a given Question Set (1..5).
 */
export function getChallengeByIdForSet(setNumberRaw: number, challengeId: string): ServerChallengeDef | null {
  const id = challengeId.trim().toUpperCase();
  const base = CHALLENGE_BY_ID[id];
  if (!base) return null;
  const setNumber = normalizeQuestionSet(setNumberRaw);
  if (setNumber === 1) return structuredClone(base);
  return applyVariantTransform(base, setNumber);
}

/**
 * Returns all 5 sets × 100 questions (500 questions total) formatted for
 * the Admin Panel's Set-Wise 500-Question Bank with verified answers.
 */
export function buildAdminQuestionBankPayload(requestedSet?: number) {
  const setNumbers = requestedSet
    ? [normalizeQuestionSet(requestedSet)]
    : [1, 2, 3, 4, 5];

  const sets = setNumbers.map((setNum) => {
    const meta = getQuestionSetMeta(setNum);
    const list = getChallengesForSet(setNum);
    return {
      ...meta,
      count: list.length,
      questions: list.map((q) => ({
        id: q.id,
        chapterNumber: q.chapterNumber,
        obstacleNumber: q.obstacleNumber,
        obstacleTitle: q.obstacleTitle,
        orderIndex: q.orderIndex,
        category: q.category,
        difficulty: q.difficulty,
        title: q.title,
        instructions: q.instructions,
        evidenceAssets: q.evidenceAssets.filter((a) => a.id !== 'python-ref'),
        interactiveConfig: q.interactiveConfig,
        validationType: q.validationRule.type,
        answerDisplay: formatValidationAnswer(q.validationRule),
      })),
    };
  });

  return {
    totalSets: TOTAL_QUESTION_SETS,
    totalQuestionsAcrossAllSets: TOTAL_QUESTION_SETS * SERVER_CHALLENGES.length,
    sets,
  };
}
