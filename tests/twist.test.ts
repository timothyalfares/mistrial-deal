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

    expect(res.state.juryScore).toBe(Math.floor(4 * 1.25));
    expect(preview.finalJury).toBe(res.state.juryScore);
    expect(res.events.some((e) => e.type === 'JUDGE_RULE_TRIGGERED' && e.ruleId === 'WAKE_UP_JURY')).toBe(true);
  });

  it('Judge Stickler (STRICT_PROCEDURE) adds +8 Contempt for repeating non-Defense card type in a turn', () => {
    const init = createCombatState(roster, {
      seed: 2,
      archetype: 'SHOWMAN',
      trialId: 'trial_02',
      deckCardIds: ['sho_01', 'sho_01'],
      relicIds: [],
    });
    const start = {
      ...init.state,
      hand: [
        { instanceId: 's1', cardId: 'sho_01' },
        { instanceId: 's2', cardId: 'sho_01' },
      ],
      contempt: 0,
    };
    const r1 = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.contempt).toBe(0);
    expect(r1.state.lastPlayedCardType).toBe('ATTACK');

    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.contempt).toBe(8);
    expect(
      r2.events.some((e) => e.type === 'JUDGE_RULE_TRIGGERED' && e.ruleId === 'STRICT_PROCEDURE'),
    ).toBe(true);
  });

  it('Justice Chaos (CIRCUS_BENCH) opens trial at 40 Drama and deals +3 Sweat on uncracked Sanction', () => {
    const init = createCombatState(roster, {
      seed: 3,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_03',
      deckCardIds: ['cha_01'],
      relicIds: [],
    });
    expect(init.state.drama).toBe(40);

    const armed = {
      ...init.state,
      contempt: 80,
      sweat: 5,
      witnessBroken: false,
      hand: [{ instanceId: 'c1', cardId: 'cha_01' }],
    };
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.sanctionsCount).toBe(1);
    expect(res.state.sweat).toBe(8); // 5 + 3 from Justice Chaos

    // When witness IS cracked, no +3 Sweat penalty from Justice Chaos
    const cracked = { ...armed, witnessBroken: true };
    const resCracked = dispatch(cracked, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resCracked.state.sanctionsCount).toBe(1);
    expect(resCracked.state.sweat).toBe(5);
  });

  it('MISTRIAL DEAL unlocks at >=50% Sweat + 2 Energy, halves Sweat, cools Drama, adds Sanction & +25% Target Jury', () => {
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
    const card = getCardById(roster, 'sto_01');
    const baseJury = card.effects.jury ?? 0;
    expect(dispatch(turn4, { type: 'PLAY_CARD', handIndex: 0 }, roster).state.juryScore).toBe(baseJury);

    const turn5 = { ...turn4, turn: 5 };
    expect(previewCardOutcome(turn5, card).finalJury).toBe(baseJury + 2);
    const res = dispatch(turn5, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.juryScore).toBe(baseJury + 2);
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

  it('Closing Arguments activates on Turn 8 with +25% Jury and +3 escalating Sweat per turn', () => {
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
      hand: [{ instanceId: 'ca2', cardId: 'sho_01' }], // base jury 5 -> floor(5 * 1.25) = 6
    };
    const sho01 = getCardById(roster, 'sho_01');
    expect(previewCardOutcome(turn8Show, sho01).finalJury).toBe(6);
    expect(dispatch(turn8Show, { type: 'PLAY_CARD', handIndex: 0 }, roster).state.juryScore).toBe(6);

    const endRes = dispatch({ ...turn8, hand: [] }, { type: 'END_TURN' }, roster);
    // trial_01 intent[0] base sweat 8 + (8 - 7) * 3 = 11
    expect(endRes.state.sweat).toBe(11);

    const turn9 = { ...turn8, turn: 9, sweat: 0, hand: [] };
    const endRes9 = dispatch(turn9, { type: 'END_TURN' }, roster);
    // trial_01 intent[0] base sweat 8 + (9 - 7) * 3 = 14
    expect(endRes9.state.sweat).toBe(14);
  });

  it('MISTRIAL DEAL routes through shared Sanction hooks (CIRCUS_BENCH, jury_chaos_lovers, rel_09, rel_19)', () => {
    const init = createCombatState(roster, {
      seed: 12,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_03',
      relicIds: ['rel_09', 'rel_19'],
      judgeName: 'Justice Chaos',
      judgeRuleId: 'CIRCUS_BENCH',
      judgeRuleSummary: 'Sanctions deal +5 Sweat.',
      juryProfileId: 'jury_chaos_lovers',
      juryProfileName: 'Hungover Night-Shift',
      juryProfileSummary: 'Sanctions deal +4 Jury.',
    });
    const panic = {
      ...init.state,
      sweat: 30,
      energy: 2,
      drama: 80,
      witnessBroken: false,
      targetJuryScore: 96,
    };
    const res = dispatch(panic, { type: 'CUT_MISTRIAL_DEAL' }, roster);
    expect(res.state.sanctionsCount).toBe(1);
    // Halved sweat: 15, rel_19 cools 2 -> 13 and grants +2 Block, CIRCUS_BENCH skips Mistrial Deal bailout!
    expect(res.state.sweat).toBe(13);
    expect(res.state.block).toBe(2);
    expect(res.state.juryScore).toBe(4); // Hungover Night-Shift only
    expect(res.events).not.toContainEqual(expect.objectContaining({ relicId: 'rel_09' }));
    expect(res.state.activeLog.at(-1)).toContain('Target +24 Jury.');
  });

  it('twist_media_leak routes through shared Sanction hooks (CIRCUS_BENCH, jury_chaos_lovers, rel_09, rel_19)', () => {
    const init = createCombatState(roster, {
      seed: 13,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_03',
      deckCardIds: ['inv_06'],
      relicIds: ['rel_09', 'rel_19'],
      judgeName: 'Justice Chaos',
      judgeRuleId: 'CIRCUS_BENCH',
      judgeRuleSummary: 'Sanctions deal +5 Sweat.',
      juryProfileId: 'jury_chaos_lovers',
      juryProfileName: 'Hungover Night-Shift',
      juryProfileSummary: 'Sanctions deal +4 Jury.',
    });
    const nearTwist = {
      ...init.state,
      targetJuryScore: 100,
      juryScore: 47,
      juryTippingPointTriggered: true,
      sweat: 10,
      drama: 0,
      witnessBroken: false,
      bossTwistId: 'twist_media_leak' as const,
      bossTwistName: 'Tabloid Leak',
      bossTwistSummary: '+1 Sanction & +35 Drama.',
      bossTwistTriggered: false,
      hand: [{ instanceId: 'l1', cardId: 'inv_06' }], // +4 Jury -> 51 >= 50% triggers twist
    };
    const res = dispatch(nearTwist, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.bossTwistTriggered).toBe(true);
    expect(res.state.sanctionsCount).toBe(1);
    // rel_19 (-2) + CIRCUS_BENCH (+3) = +1 net Sweat
    expect(res.state.sweat).toBe(11);
    expect(res.state.juryScore).toBe(55); // 47 + 4 from the card + 4 from the jury profile
    expect(res.events).not.toContainEqual(expect.objectContaining({ relicId: 'rel_09' }));
    expect(res.state.drama).toBe(35);
  });
});
