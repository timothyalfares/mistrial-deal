import { describe, expect, it } from 'vitest';
import { getCardById, loadRosterData } from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import { previewCardOutcome } from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import { canCutMistrialDeal } from '../src/engine/resolver';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

describe('Slice 5B — Presiding Judge Rules & MISTRIAL DEAL', () => {
  it('Judge Snooze (WAKE_UP_JURY) boosts Jury gains +25% on Turn 3', () => {
    const init = createCombatState(roster, {
      seed: 1,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_06'],
      relicIds: [],
    });
    const state = {
      ...init.state,
      turn: 3,
      hand: [{ instanceId: 'j1', cardId: 'inv_06' }],
    };
    const card = getCardById(roster, 'inv_06');
    const preview = previewCardOutcome(state, card);
    const res = dispatch(state, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    expect(res.state.juryScore).toBe(Math.floor(12 * 1.25));
    expect(preview.finalJury).toBe(res.state.juryScore);
    expect(res.events.some((e) => e.type === 'JUDGE_RULE_TRIGGERED' && e.ruleId === 'WAKE_UP_JURY')).toBe(true);
  });

  it('Judge Stickler (STRICT_PROCEDURE) adds +8 Contempt for repeating card type in a turn', () => {
    const init = createCombatState(roster, {
      seed: 2,
      archetype: 'STONEWALL',
      trialId: 'trial_02',
      deckCardIds: ['sto_01', 'sto_01'],
      relicIds: [],
    });
    const start = {
      ...init.state,
      hand: [
        { instanceId: 's1', cardId: 'sto_01' },
        { instanceId: 's2', cardId: 'sto_01' },
      ],
      contempt: 0,
    };
    const r1 = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.contempt).toBe(0);
    expect(r1.state.lastPlayedCardType).toBe('DEFENSE');

    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.contempt).toBe(8);
    expect(
      r2.events.some((e) => e.type === 'JUDGE_RULE_TRIGGERED' && e.ruleId === 'STRICT_PROCEDURE'),
    ).toBe(true);
  });

  it('Justice Chaos (CIRCUS_BENCH) opens trial at 50 Drama and deals +5 Sweat on uncracked Sanction', () => {
    const init = createCombatState(roster, {
      seed: 3,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_03',
      deckCardIds: ['cha_01'],
      relicIds: [],
    });
    expect(init.state.drama).toBe(50);

    const armed = {
      ...init.state,
      contempt: 80,
      sweat: 5,
      witnessBroken: false,
      hand: [{ instanceId: 'c1', cardId: 'cha_01' }],
    };
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.sanctionsCount).toBe(1);
    expect(res.state.sweat).toBe(10); // 5 + 5 from Justice Chaos

    // When witness IS cracked, no +5 Sweat penalty from Justice Chaos
    const cracked = { ...armed, witnessBroken: true };
    const resCracked = dispatch(cracked, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resCracked.state.sanctionsCount).toBe(1);
    expect(resCracked.state.sweat).toBe(5);
  });

  it('MISTRIAL DEAL unlocks at >=60% Sweat + 2 Energy, halves Sweat, cools Drama, adds Sanction & +15 Target Jury', () => {
    const init = createCombatState(roster, {
      seed: 4,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      relicIds: [],
    });
    expect(canCutMistrialDeal(init.state)).toBe(false);

    const panicState = {
      ...init.state,
      sweat: 25, // >= 50% of 50 (25)
      drama: 90,
      contempt: 45,
      energy: 2,
      targetJuryScore: 96,
    };
    expect(canCutMistrialDeal(panicState)).toBe(true);

    const initialDeckSize =
      panicState.drawPile.length +
      panicState.hand.length +
      panicState.discardPile.length +
      panicState.exhaustPile.length;

    const dealt = dispatch(panicState, { type: 'CUT_MISTRIAL_DEAL' }, roster);
    expect(dealt.state.energy).toBe(0);
    expect(dealt.state.sweat).toBe(12);
    expect(dealt.state.drama).toBe(0);
    expect(dealt.state.contempt).toBe(0);
    expect(dealt.state.sanctionsCount).toBe(1);
    expect(dealt.state.targetJuryScore).toBe(120); // 96 + Math.round(96 * 0.25)
    expect(dealt.state.mistrialDealUsed).toBe(true);
    expect(dealt.events.some((e) => e.type === 'MISTRIAL_DEAL_CUT')).toBe(true);
    assertCombatInvariants(dealt.state, initialDeckSize);

    // Cannot be used twice in the same trial
    expect(canCutMistrialDeal({ ...dealt.state, sweat: 35, energy: 3 })).toBe(false);
  });

  it('Judge Rush (FAST_DOCKET) grants +2 Jury on every card played after Turn 4', () => {
    const init = createCombatState(roster, {
      seed: 5,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      deckCardIds: ['sto_01'],
      relicIds: [],
      judgeName: 'Judge Rush',
      judgeRuleId: 'FAST_DOCKET',
      judgeRuleSummary: 'After Turn 4, every card you play grants +2 Jury.',
    });
    const turn4 = {
      ...init.state,
      turn: 4,
      hand: [{ instanceId: 's1', cardId: 'sto_01' }],
    };
    expect(dispatch(turn4, { type: 'PLAY_CARD', handIndex: 0 }, roster).state.juryScore).toBe(0);

    const turn5 = { ...turn4, turn: 5 };
    const card = getCardById(roster, 'sto_01');
    expect(previewCardOutcome(turn5, card).finalJury).toBe(2);
    const res = dispatch(turn5, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.juryScore).toBe(2);
    expect(
      res.events.some((e) => e.type === 'JUDGE_RULE_TRIGGERED' && e.ruleId === 'FAST_DOCKET'),
    ).toBe(true);
  });

  it('Judge Velvet (NO_COOLING) prevents Drama from cooling at end of turn', () => {
    const init = createCombatState(roster, {
      seed: 6,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      deckCardIds: ['sto_01'],
      relicIds: [],
      judgeName: 'Judge Velvet',
      judgeRuleId: 'NO_COOLING',
      judgeRuleSummary: 'Drama never cools down at the end of enemy turns.',
    });
    const hot = { ...init.state, drama: 60, hand: [] };
    const res = dispatch(hot, { type: 'END_TURN' }, roster);
    expect(res.state.drama).toBe(60);
    expect(
      res.events.some((e) => e.type === 'JUDGE_RULE_TRIGGERED' && e.ruleId === 'NO_COOLING'),
    ).toBe(true);
  });

  it('Closing Arguments activates on Turn 8 with +25% Jury and +2 escalating Sweat per turn', () => {
    const init = createCombatState(roster, {
      seed: 7,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_01'],
      relicIds: [],
    });
    const turn8 = {
      ...init.state,
      judgeRuleId: null,
      turn: 8,
      hand: [{ instanceId: 'ca1', cardId: 'inv_01' }], // base jury 3 -> floor(3 * 1.25) = 3; use sho_01 below
    };
    const turn8Show = {
      ...turn8,
      hand: [{ instanceId: 'ca2', cardId: 'sho_01' }], // base jury 10 -> floor(10 * 1.25) = 12
    };
    const sho01 = getCardById(roster, 'sho_01');
    expect(previewCardOutcome(turn8Show, sho01).finalJury).toBe(12);
    expect(dispatch(turn8Show, { type: 'PLAY_CARD', handIndex: 0 }, roster).state.juryScore).toBe(12);

    const endRes = dispatch({ ...turn8, hand: [] }, { type: 'END_TURN' }, roster);
    // trial_01 intent[0] base sweat 15 + (8 - 7) * 2 = 17
    expect(endRes.state.sweat).toBe(17);
  });
});
