import { describe, expect, it } from 'vitest';
import { getCardById, getTrialById, loadRosterData } from '../src/engine/dataLoader';
import { previewCardOutcome, previewEnemyIntent } from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

describe('Live combat preview parity (src/engine/preview.ts)', () => {
  it('matches actual GOTCHA! jury payout when Evidence and Yellow Highlighter are active', () => {
    const init = createCombatState(roster, {
      seed: 10,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_06'],
      relicIds: ['rel_04'],
    });
    const state = { ...init.state, evidenceStacks: 3, hand: [{ instanceId: 'p1', cardId: 'inv_06' }] };
    const card = getCardById(roster, 'inv_06');
    const preview = previewCardOutcome(state, card);
    const actual = dispatch(state, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    expect(preview.willTriggerGotcha).toBe(true);
    expect(preview.finalJury).toBe(actual.state.juryScore);
  });

  it('matches TOTAL CIRCUS x1.5 Jury amplification and Showman tier bonus', () => {
    const init = createCombatState(roster, {
      seed: 11,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      deckCardIds: ['sho_01'],
      relicIds: ['rel_07'],
    });
    const state = { ...init.state, drama: 80, hand: [{ instanceId: 'p2', cardId: 'sho_01' }] };
    const card = getCardById(roster, 'sho_01');
    const preview = previewCardOutcome(state, card);
    const actual = dispatch(state, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    expect(preview.willTriggerTotalCircus).toBe(true);
    expect(preview.finalJury).toBe(actual.state.juryScore);
  });

  it('matches Stonewall Stare Block-to-Jury conversion with Cheap Polyester Suit', () => {
    const init = createCombatState(roster, {
      seed: 12,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      deckCardIds: ['sto_09'],
      relicIds: ['rel_02'],
    });
    const state = { ...init.state, block: 4, hand: [{ instanceId: 'p3', cardId: 'sto_09' }] };
    const card = getCardById(roster, 'sto_09');
    const preview = previewCardOutcome(state, card);
    const actual = dispatch(state, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    expect(preview.finalBlock).toBe(actual.state.block - 4);
    expect(preview.finalJury).toBe(actual.state.juryScore);
  });

  it('matches enemy intent preview under CRACKED and TOTAL CIRCUS modifiers', () => {
    const trial = getTrialById(roster, 'trial_01');
    const intent = trial.intents[0];
    if (!intent) throw new Error('Missing intent');

    const init = createCombatState(roster, {
      seed: 13,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      relicIds: ['rel_05'],
    });
    const state = { ...init.state, drama: 100, block: 6, hand: [] };
    const preview = previewEnemyIntent(state, intent);
    const actual = dispatch(state, { type: 'END_TURN' }, roster);

    expect(preview.amplifiedByCircus).toBe(true);
    expect(preview.unblocked).toBe(actual.state.sweat);
    expect(preview.dramaDelta).toBe(intent.drama ?? 0);
    expect(preview.contemptDelta).toBe(intent.contempt ?? 0);
  });

  it('surfaces Drama and Contempt pressure from enemy intents', () => {
    const trial = getTrialById(roster, 'trial_02');
    const pressureIntent = trial.intents.find(
      (intent) => (intent.drama ?? 0) > 0 || (intent.contempt ?? 0) > 0,
    );
    if (!pressureIntent) throw new Error('Missing pressure intent');

    const init = createCombatState(roster, {
      seed: 14,
      archetype: 'STONEWALL',
      trialId: 'trial_02',
    });
    const preview = previewEnemyIntent(init.state, pressureIntent);
    expect(preview.dramaDelta).toBe(pressureIntent.drama ?? 0);
    expect(preview.contemptDelta).toBe(pressureIntent.contempt ?? 0);
  });
});
