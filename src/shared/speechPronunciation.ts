/**
 * Shared Speech Pronunciation Normalizer (Server Neural TTS + Client Web Speech Fallback)
 *
 * Keeps on-screen stylized UI captions intact (e.g. "TEMI", "ECHO", "SECTOR 01", "02:14"),
 * while transforming text right before speech synthesis so Indian English neural voices
 * (Edge en-IN-NeerjaExpressiveNeural / en-IN-PrabhatNeural, Gemini TTS, and browser TTS)
 * pronounce every character name, lab term, student name, and code naturally instead of
 * spelling them out letter-by-letter (e.g. "T-E-M-I", "E-C-H-O").
 */

const TRUE_INITIALISMS = new Set([
  'ID',
  'AI',
  'UI',
  'OK',
  'CPU',
  'RAM',
  'USB',
  'PDF',
  'BPM',
  'RPM',
  'LED',
  'IST',
  'EMP',
  'VIP',
  'CCTV',
  'HVAC',
  'PLL',
  'DAC',
  'LNA',
  'XOR',
  'SIM',
  'MVA',
]);

function toTitleCaseWord(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Normalizes a dialogue line for crisp, human-like Indian English TTS synthesis.
 */
export function prepareTextForSpeech(raw: string): string {
  let text = String(raw || '')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .trim();

  if (!text) return '';

  // 1. Clean bracketed stage / transmission prefixes so TTS does not pause awkwardly on brackets
  text = text
    .replace(/\[HOLO-ECHO\]/gi, 'Holo Echo.')
    .replace(/\[Encrypted Audio\]/gi, 'Encrypted audio.')
    .replace(/\[Live Video\s*[—–-]\s*Control Room\]/gi, 'Live video from Control Room.')
    .replace(/\[([^\]]+)\]/g, '$1.');

  // 2. Character names & signature Chronosphere terms (prevent letter-by-letter spelling)
  // "TEMI" -> "Temmy" guarantees natural "teh-mee" pronunciation across Edge Neural, Gemini & Browser TTS
  text = text
    .replace(/\bTEMI's\b/gi, "Temmy's")
    .replace(/\bTEMI\b/gi, 'Temmy')
    .replace(/\bECHO's\b/gi, "Echo's")
    .replace(/\bECHO\b/gi, 'Echo')
    .replace(/\bMIRA's\b/gi, "Mira's")
    .replace(/\bMIRA\b/gi, 'Mira')
    .replace(/\bCHRONOSPHERE\b/gi, 'Chronosphere')
    .replace(/\bGATE-BREAKER(S?)\b/gi, 'Gate Breaker$1')
    .replace(/\bCOMMS\b/gi, 'Coms')
    .replace(/\bExosuit\b/g, 'Exo-suit')
    .replace(/\bexosuit\b/g, 'exo-suit')
    .replace(/\bHolodeck\b/g, 'Holo-deck')
    .replace(/\bholodeck\b/g, 'holo-deck')
    .replace(/\bguide-bot\b/gi, 'guide bot')
    .replace(/\bgyro-rings\b/gi, 'gyro rings')
    .replace(/\bHolo-Index\b/gi, 'Holo Index')
    .replace(/\bRe-synced\b/g, 'Resynced')
    .replace(/\bre-synced\b/g, 'resynced')
    .replace(/\bCryo-coolant\b/gi, 'cryo coolant')
    .replace(/\bMVA\b/g, 'M V A');

  // 3. Honorifics & common abbreviations
  text = text
    .replace(/\bDr\.\s*/g, 'Doctor ')
    .replace(/\bMr\.\s*/g, 'Mister ')
    .replace(/\bMs\.\s*/g, 'Miss ')
    .replace(/\bMrs\.\s*/g, 'Missus ');

  // 4. Naturalize timestamps, leading-zero sector/chamber numbers, and station/file codes
  text = text
    // 02:14 -> 2:14 (spoken as "two fourteen" instead of "zero two fourteen")
    .replace(/\b0(\d):(\d{2})\b/g, '$1:$2')
    // Sector 01 / Chamber 02 / Unit 01 / Ring 01 / Bulkhead 01 -> Sector 1 / Chamber 2 ...
    .replace(
      /\b(Sector|Sectors|Chamber|Chambers|Unit|Ring|Bulkhead|Station|Door|Vault|Bay|Log|Level)\s+0(\d)\b/gi,
      '$1 $2',
    )
    // Ranges like 01–04 or 01-04 -> 1 to 4
    .replace(/\b0?(\d+)\s*[–—-]\s*0?(\d+)\b/g, '$1 to $2')
    // File & desk codes like M-04 -> M 4
    .replace(/\b([A-Z])-0?(\d+)\b/g, '$1 $2')
    // Station IDs like M20, Q01, Q100 -> M 20, Q 1, Q 100
    .replace(/\b([MQ])0?(\d{1,3})\b/g, '$1 $2')
    // Dimensions like 6×6 -> 6 by 6
    .replace(/(\d+)\s*[×x]\s*(\d+)/gi, '$1 by $2');

  // 5. Convert ALL-CAPS words (>= 3 letters, e.g. CHAPTER, OPERATOR, AARAV, OVERDRIVE) to Title Case
  //    except genuine acronyms (CPU, RPM, PDF, etc.) so TTS never spells regular words or student names!
  text = text.replace(/\b([A-Z]{3,})('S)?\b/g, (match, word: string, possessive?: string) => {
    if (TRUE_INITIALISMS.has(word)) {
      return match;
    }
    const normalized = toTitleCaseWord(word);
    return possessive ? `${normalized}'s` : normalized;
  });

  // 6. Clean typographic symbols & separators for smooth vocal phrasing
  text = text
    .replace(/\s*→\s*/g, ' to ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/(\d+)\s*%/g, '$1 percent')
    .replace(/\s*\+\s*/g, ' plus ')
    .replace(/&/g, ' and ')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}
