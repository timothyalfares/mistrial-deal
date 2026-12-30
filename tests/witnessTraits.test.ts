import { describe, expect, it } from 'vitest';
import { getCardById, getTrialById, loadRosterData } from '../src/engine/dataLoader';
import { previewCardOutcome, previewEnemyIntent } from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

describe('Batch 3 — Witness Traits', () => {
  it('Nervous cuts starting and max Witness poise by 25%', () => {
    const init = createCombatState(roster, {
      seed: 30,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      relicIds: [],
      witnessTraitId: 'trait_nervous',
    });
    expect(init.state.maxWitnessCredibility).toBe(Math.round(32 * 0.75));
    expect(init.state.witnessCredibility).toBe(Math.round(32 * 0.75));
  });

  it('Smug boosts max poise by 25% and grants +5 extra Jury when Cracked', () => {
    const init = createCombatState(roster, {
      seed: 31,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_05'],
      relicIds: [],
      witnessTraitId: 'trait_smug',
    });
    expect(init.state.maxWitnessCredibility).toBe(Math.round(32 * 1.25));

    const armed = {
      ...init.state,
      judgeRuleId: null,
      witnessCredibility: 7,
      hand: [{ instanceId: 'w1', cardId: 'inv_05' }],
    };
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.witnessBroken).toBe(true);
    expect(res.state.juryScore).toBe(18); // 10 base crack + 5 Smug bonus + 3 from inv_05
    expect(
      res.events.some(
        (e) => e.type === 'WITNESS_TRAIT_TRIGGERED' && e.traitId === 'trait_smug',
      ),
    ).toBe(true);
  });

  it('Well-Coached reduces only the first Witness hit each turn by 2 and matches preview', () => {
    const init = createCombatState(roster, {
      seed: 32,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_05', 'inv_05'],
      relicIds: [],
      witnessTraitId: 'trait_coached',
    });
    const start = {
      ...init.state,
      judgeRuleId: null,
      witnessCredibility: 20,
      hand: [
        { instanceId: 'c1', cardId: 'inv_05' }, // -7 witness -> reduced to -5
        { instanceId: 'c2', cardId: 'inv_05' }, // -7 full on 2nd hit
      ],
    };
    const card = getCardById(roster, 'inv_05');
    expect(previewCardOutcome(start, card).witnessDelta).toBe(-5);
    const r1 = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.witnessCredibility).toBe(15);
    expect(r1.state.witnessHitsThisTurn).toBe(1);

    expect(previewCardOutcome(r1.state, card).witnessDelta).toBe(-7);
    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.witnessCredibility).toBe(8);

    const nextTurn = dispatch(r2.state, { type: 'END_TURN' }, roster);
    expect(nextTurn.state.witnessHitsThisTurn).toBe(0);
  });

  it('Loose Lips drops Contempt by 15 when Cracked', () => {
    const init = createCombatState(roster, {
      seed: 33,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_05'],
      relicIds: [],
      witnessTraitId: 'trait_loose_lips',
    });
    const armed = {
      ...init.state,
      judgeRuleId: null,
      contempt: 30,
      witnessCredibility: 7,
      hand: [{ instanceId: 'l1', cardId: 'inv_05' }], // +4 contempt -> 34, then -15 -> 19
    };
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.witnessBroken).toBe(true);
    expect(res.state.contempt).toBe(19);
  });

  it('Hot-Headed shifts enemy intent by -1 Sweat and +10 Contempt and matches preview', () => {
    const init = createCombatState(roster, {
      seed: 34,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      deckCardIds: ['sto_01'],
      relicIds: [],
      witnessTraitId: 'trait_hot_headed',
    });
    const trial = getTrialById(roster, 'trial_01');
    const intent = trial.intents[0]!; // sweat: 13, contempt: undefined
    const preview = previewEnemyIntent(init.state, intent);
    expect(preview.baseSweat).toBe(12);
    expect(preview.contemptDelta).toBe(10);

    const res = dispatch({ ...init.state, hand: [] }, { type: 'END_TURN' }, roster);
    expect(res.state.sweat).toBe(12);
    expect(res.state.contempt).toBe(10);
  });

  it('Over-Actor adds +5 Drama on every Witness hit and matches preview', () => {
    const init = createCombatState(roster, {
      seed: 35,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_05'],
      relicIds: [],
      witnessTraitId: 'trait_over_actor',
    });
    const start = {
      ...init.state,
      judgeRuleId: null,
      drama: 10,
      hand: [{ instanceId: 'o1', cardId: 'inv_05' }],
    };
    const card = getCardById(roster, 'inv_05');
    expect(previewCardOutcome(start, card).dramaDelta).toBe(5);

    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.drama).toBe(15);
  });

  it('trait_coached clamping a -2 hit to 0 does not count as a hit or trigger Over-Actor', () => {
    const rosterWithCoached = {
      ...roster,
      cards: [
        ...roster.cards,
        {
          id: 'test_ping',
          name: 'Test Ping',
          archetype: 'INVESTIGATOR' as const,
          cost: 0,
          type: 'ATTACK' as const,
          rarity: 'COMMON' as const,
          effects: { witness: -2 },
        },
      ],
    };
    const init = createCombatState(rosterWithCoached, {
      seed: 36,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['test_ping'],
      relicIds: [],
      witnessTraitId: 'trait_coached',
    });
    const start = {
      ...init.state,
      judgeRuleId: null,
      witnessHitsThisTurn: 0,
      hand: [{ instanceId: 'tp', cardId: 'test_ping' }],
    };
    const card = getCardById(rosterWithCoached, 'test_ping');
    expect(previewCardOutcome(start, card).witnessDelta).toBe(0);

    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, rosterWithCoached);
    expect(res.state.witnessHitsThisTurn).toBe(0);
    expect(res.state.witnessCredibility).toBe(start.witnessCredibility);
  });
});
