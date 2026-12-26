import { describe, expect, it } from 'vitest';
import {
  createEmptyCareerRecord,
  MAX_RECENT_RUNS,
  parseCareerRecord,
  recordRunOutcome,
  serializeCareerRecord,
} from '../src/engine/career';
import { loadRosterData } from '../src/engine/dataLoader';
import { createRunState } from '../src/engine/run';
import type { Archetype } from '../src/types/cards';

const roster = loadRosterData();

function mockEndedRun(
  seed: number,
  archetype: Archetype,
  phase: 'RUN_VICTORY' | 'RUN_DEFEAT',
  totalTurns: number,
  trialsWon: number,
) {
  const base = createRunState(roster, { seed, archetype }).state;
  return {
    ...base,
    phase,
    totalTurns,
    trialsWon,
    totalSanctions: 2,
  };
}

describe('Batch 3A — Persistent Career Record', () => {
  it('initializes an empty career record cleanly', () => {
    const empty = createEmptyCareerRecord();
    expect(empty.version).toBe(1);
    expect(empty.totalRuns).toBe(0);
    expect(empty.totalWins).toBe(0);
    expect(empty.bestWinTurns).toBeNull();
    expect(empty.recentRuns).toEqual([]);
    expect(empty.byArchetype.INVESTIGATOR).toEqual({ runs: 0, wins: 0, bestTurns: null });
  });

  it('tracks wins, losses, streaks, and fastest victory turns accurately', () => {
    let rec = createEmptyCareerRecord();

    // First run: Victory in 24 turns
    const r1 = recordRunOutcome(rec, mockEndedRun(101, 'INVESTIGATOR', 'RUN_VICTORY', 24, 5), 1000);
    rec = r1.record;
    expect(r1.meta.isNewBestTurns).toBe(true);
    expect(r1.meta.isNewBestStreak).toBe(true);
    expect(rec.totalRuns).toBe(1);
    expect(rec.totalWins).toBe(1);
    expect(rec.currentStreak).toBe(1);
    expect(rec.bestStreak).toBe(1);
    expect(rec.bestWinTurns).toBe(24);
    expect(rec.byArchetype.INVESTIGATOR).toMatchObject({ runs: 1, wins: 1, bestTurns: 24 });

    // Second run: Faster Victory in 19 turns (Showman)
    const r2 = recordRunOutcome(rec, mockEndedRun(102, 'SHOWMAN', 'RUN_VICTORY', 19, 5), 2000);
    rec = r2.record;
    expect(r2.meta.isNewBestTurns).toBe(true);
    expect(r2.meta.isNewBestStreak).toBe(true);
    expect(rec.currentStreak).toBe(2);
    expect(rec.bestStreak).toBe(2);
    expect(rec.bestWinTurns).toBe(19);

    // Third run: Loss in 10 turns — must NOT replace bestWinTurns and resets currentStreak
    const r3 = recordRunOutcome(rec, mockEndedRun(103, 'STONEWALL', 'RUN_DEFEAT', 10, 2), 3000);
    rec = r3.record;
    expect(r3.meta.isNewBestTurns).toBe(false);
    expect(r3.meta.isNewBestStreak).toBe(false);
    expect(rec.totalRuns).toBe(3);
    expect(rec.totalWins).toBe(2);
    expect(rec.currentStreak).toBe(0);
    expect(rec.bestStreak).toBe(2);
    expect(rec.bestWinTurns).toBe(19);
    expect(rec.byArchetype.STONEWALL).toMatchObject({ runs: 1, wins: 0, bestTurns: null });
    expect(rec.recentRuns[0]?.seed).toBe(103); // newest first
  });

  it('ignores non-terminal run states', () => {
    const empty = createEmptyCareerRecord();
    const active = createRunState(roster, { seed: 999, archetype: 'CHAOS_GREMLIN' }).state;
    const res = recordRunOutcome(empty, active, 5000);
    expect(res.record).toBe(empty);
    expect(res.meta).toEqual({ isNewBestTurns: false, isNewBestStreak: false });
  });

  it('caps recentRuns at MAX_RECENT_RUNS (newest first)', () => {
    let rec = createEmptyCareerRecord();
    for (let i = 1; i <= 14; i++) {
      rec = recordRunOutcome(
        rec,
        mockEndedRun(i, 'CHAOS_GREMLIN', 'RUN_DEFEAT', 12, 2),
        1000 + i,
      ).record;
    }
    expect(rec.totalRuns).toBe(14);
    expect(rec.recentRuns).toHaveLength(MAX_RECENT_RUNS);
    expect(rec.recentRuns[0]?.seed).toBe(14);
    expect(rec.recentRuns[MAX_RECENT_RUNS - 1]?.seed).toBe(5);
  });

  it('round-trips JSON cleanly and falls back safely on corrupt or wrong-version data', () => {
    const rec = recordRunOutcome(
      createEmptyCareerRecord(),
      mockEndedRun(555, 'SHOWMAN', 'RUN_VICTORY', 21, 5),
      9999,
    ).record;
    const parsed = parseCareerRecord(serializeCareerRecord(rec));
    expect(parsed).toEqual(rec);

    expect(parseCareerRecord(null)).toEqual(createEmptyCareerRecord());
    expect(parseCareerRecord('{broken')).toEqual(createEmptyCareerRecord());
    expect(parseCareerRecord(JSON.stringify({ version: 99 }))).toEqual(createEmptyCareerRecord());
  });
});
