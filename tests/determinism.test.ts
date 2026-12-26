import { describe, expect, it } from 'vitest';
import { getCardById, loadRosterData } from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import { dispatch } from '../src/engine/reducer';
import type { CombatAction, CombatEvent, CombatState } from '../src/engine/state';
import { createCombatState } from '../src/engine/state';
import type { Archetype } from '../src/types/cards';

const roster = loadRosterData();

function runScriptedCombat(
  seed: number,
  archetype: Archetype,
  trialId: string,
  maxTurns = 20,
): { finalState: CombatState; allEvents: CombatEvent[]; actions: CombatAction[] } {
  const init = createCombatState(roster, { seed, archetype, trialId });
  let state = init.state;
  const initialDeckSize =
    state.drawPile.length + state.hand.length + state.discardPile.length + state.exhaustPile.length;
  const allEvents: CombatEvent[] = [...init.events];
  const actions: CombatAction[] = [];

  assertCombatInvariants(state, initialDeckSize);

  while (state.phase === 'PLAYER_TURN' && state.turn <= maxTurns) {
    const playableIndex = state.hand.findIndex((inst) => {
      const card = getCardById(roster, inst.cardId);
      return card.cost <= state.energy;
    });

    const action: CombatAction =
      playableIndex >= 0 ? { type: 'PLAY_CARD', handIndex: playableIndex } : { type: 'END_TURN' };
    actions.push(action);

    const next = dispatch(state, action, roster);
    state = next.state;
    allEvents.push(...next.events);
    assertCombatInvariants(state, initialDeckSize);
  }

  return { finalState: state, allEvents, actions };
}

describe('Determinism & state invariants', () => {
  const archetypes: Archetype[] = ['INVESTIGATOR', 'SHOWMAN', 'STONEWALL', 'CHAOS_GREMLIN'];

  it('produces byte-identical CombatState and CombatEvent[] for identical seed + actions', () => {
    for (const archetype of archetypes) {
      const runA = runScriptedCombat(42069, archetype, 'trial_01');
      const runB = runScriptedCombat(42069, archetype, 'trial_01');

      expect(JSON.stringify(runA.finalState)).toBe(JSON.stringify(runB.finalState));
      expect(JSON.stringify(runA.allEvents)).toBe(JSON.stringify(runB.allEvents));
      expect(JSON.stringify(runA.actions)).toBe(JSON.stringify(runB.actions));
    }
  });

  it('produces different shuffles/states across different seeds', () => {
    const a = createCombatState(roster, { seed: 1, archetype: 'INVESTIGATOR', trialId: 'trial_01' });
    const b = createCombatState(roster, { seed: 2, archetype: 'INVESTIGATOR', trialId: 'trial_01' });
    expect(a.state.hand.map((c) => c.cardId)).not.toEqual(b.state.hand.map((c) => c.cardId));
  });

  it('preserves input state immutability on dispatch', () => {
    const init = createCombatState(roster, {
      seed: 123,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
    });
    const snapshot = JSON.stringify(init.state);
    dispatch(init.state, { type: 'END_TURN' }, roster);
    expect(JSON.stringify(init.state)).toBe(snapshot);
  });
});
