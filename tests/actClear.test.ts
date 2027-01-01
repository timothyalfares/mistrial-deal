import { describe, expect, it } from 'vitest';
import { computeActClearStats, shouldShowActClear } from '../src/ui/combatViewHelpers';

describe('Act I clear hold', () => {
  it('shows on INTER_ACT until acknowledged, including after resume', () => {
    expect(shouldShowActClear('INTER_ACT', false)).toBe(true);
    expect(shouldShowActClear('INTER_ACT', true)).toBe(false);
    expect(shouldShowActClear('COMBAT', false)).toBe(false);
  });

  it('summarizes Act I run stats', () => {
    const stats = computeActClearStats({
      trialsWon: 4,
      totalTurns: 21,
      totalSanctions: 2,
      deckCardIds: ['a', 'b', 'c'],
      upgradedDeckIndices: [1],
      relicIds: ['rel_01'],
      activeCombat: null,
    });
    expect(stats).toMatchObject({ trialsWon: 4, totalTurns: 21, deckSize: 3, upgradedCards: 1, relicCount: 1, sweatCleared: 0 });
  });
});
