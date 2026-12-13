import { describe, expect, it } from 'vitest';
import { buildCsv, formatElapsedHms, getTimerStatusLabel } from '../competition.ts';

describe('Leaderboard & Timing CSV Export Utilities', () => {
  it('formats elapsed milliseconds as HH:MM:SS including sub-minute, multi-minute, and multi-hour runs', () => {
    expect(formatElapsedHms(0)).toBe('00:00:00');
    expect(formatElapsedHms(-5000)).toBe('00:00:00');
    expect(formatElapsedHms(Number.NaN)).toBe('00:00:00');
    expect(formatElapsedHms(45_999)).toBe('00:00:45');
    expect(formatElapsedHms(12 * 60 * 1000 + 8 * 1000)).toBe('00:12:08');
    expect(formatElapsedHms(1 * 3600 * 1000 + 5 * 60 * 1000 + 9 * 1000)).toBe('01:05:09');
  });

  it('derives accurate timer status labels for FINAL, LIVE, PAUSED, and IDLE states', () => {
    const now = new Date();
    expect(getTimerStatusLabel(undefined, false)).toBe('IDLE');
    expect(getTimerStatusLabel({}, false)).toBe('IDLE');
    expect(getTimerStatusLabel({ startedPlayingAt: now }, false)).toBe('PAUSED');
    expect(getTimerStatusLabel({ startedPlayingAt: now, activeTimerStartedAt: now }, false)).toBe('LIVE');
    expect(getTimerStatusLabel({ startedPlayingAt: now, activeTimerStartedAt: now, completedGameAt: now }, false)).toBe('FINAL');
    expect(getTimerStatusLabel({ startedPlayingAt: now }, true)).toBe('FINAL');
  });

  it('escapes RFC-4180 delimiters and neutralizes spreadsheet formula injection in CSV cells', () => {
    const csv = buildCsv(
      ['Rank', 'Student Name', 'Elapsed Time (HH:MM:SS)', 'Notes'],
      [
        [1, 'Aarav, Sharma', formatElapsedHms(185_000), 'Clean "perfect" run'],
        [2, '=HYPERLINK("http://evil.example","Click")', formatElapsedHms(240_000), '+cmd|calc'],
        [3, '-5', formatElapsedHms(0), '@SUM(A1:A2)'],
      ]
    );

    const lines = csv.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe('Rank,Student Name,Elapsed Time (HH:MM:SS),Notes');
    expect(lines[1]).toBe('1,"Aarav, Sharma",00:03:05,"Clean ""perfect"" run"');
    expect(lines[2]).toBe('2,"\'=HYPERLINK(""http://evil.example"",""Click"")",00:04:00,\'+cmd|calc');
    expect(lines[3]).toBe("3,-5,00:00:00,'@SUM(A1:A2)");
  });
});
