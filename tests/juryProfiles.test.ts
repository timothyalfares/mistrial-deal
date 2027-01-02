import { describe, expect, it } from 'vitest';
import { getCardById, loadRosterData } from '../src/engine/dataLoader';
import { FEATURES } from '../src/engine/features';
import { previewCardOutcome } from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import { createRunState } from '../src/engine/run';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

describe('Batch 2A — Universal Jury Profiles & Feature Flag', () => {
  it('feature flag keeps Jury Profiles off on new runs by default', () => {
    expect(FEATURES.juryProfiles).toBe(false);
    const { state } = createRunState(roster, { seed: 42, archetype: 'INVESTIGATOR' });
    const trialNodes = state.mapNodes.filter((n) => n.kind === 'TRIAL');
    expect(trialNodes.length).toBeGreaterThan(0);
    for (const node of trialNodes) {
      expect(node.juryProfileId).toBeUndefined();
      expect(node.juryProfileName).toBeUndefined();
      expect(node.juryProfileSummary).toBeUndefined();
    }
  });

  it('True-Crime Addicts boosts Witness Crack to +12 Jury for any archetype and scales target +8%', () => {
    const init = createCombatState(roster, {
      seed: 10,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      deckCardIds: ['neu_03'],
      relicIds: [],
      juryProfileId: 'jury_true_crime',
    });
    expect(init.state.targetJuryScore).toBe(Math.round(58 * 1.08));

    const armed = {
      ...init.state,
      witnessCredibility: 9, // neu_03 Sharp Question breaks 9 Nerve -> exact CRACK
      judgeRuleId: null,
      hand: [{ instanceId: 'g1', cardId: 'neu_03' }],
    };
    const card = getCardById(roster, 'neu_03');
    const preview = previewCardOutcome(armed, card);
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    expect(res.state.witnessBroken).toBe(true);
    expect(res.state.juryScore).toBe(12);
    expect(preview.willCrackWitness).toBe(true);
    expect(
      res.events.some(
        (e) => e.type === 'JURY_PROFILE_TRIGGERED' && e.profileId === 'jury_true_crime',
      ),
    ).toBe(true);
  });

  it('Tabloid Regulars grants +1 Jury at 50+ Drama (+2 at 100 Drama) for any archetype and matches preview', () => {
    const init = createCombatState(roster, {
      seed: 11,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_01'],
      relicIds: [],
      juryProfileId: 'jury_tabloid',
    });
    const armed50 = {
      ...init.state,
      drama: 55,
      judgeRuleId: null,
      hand: [{ instanceId: 's1', cardId: 'inv_01' }],
    };
    const card = getCardById(roster, 'inv_01');
    expect(previewCardOutcome(armed50, card).finalJury).toBe(6); // 5 + 1
    const res50 = dispatch(armed50, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res50.state.juryScore).toBe(6);
    expect(
      res50.events.some(
        (e) => e.type === 'JURY_PROFILE_TRIGGERED' && e.profileId === 'jury_tabloid',
      ),
    ).toBe(true);

    const armed100 = {
      ...init.state,
      drama: 100,
      judgeRuleId: null,
      hand: [{ instanceId: 's2', cardId: 'inv_01' }],
    };
    // TOTAL CIRCUS amplifies (5 + 2) * 1.5 = floor(10.5) = 10
    expect(previewCardOutcome(armed100, card).finalJury).toBe(10);
    const res100 = dispatch(armed100, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res100.state.juryScore).toBe(10);
  });

  it('Retired Paralegals grants +2 Jury on any Defense card and matches preview', () => {
    const init = createCombatState(roster, {
      seed: 12,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_03'],
      relicIds: [],
      juryProfileId: 'jury_paralegals',
    });
    const armed = {
      ...init.state,
      judgeRuleId: null,
      hand: [{ instanceId: 'st1', cardId: 'inv_03' }],
    };
    const card = getCardById(roster, 'inv_03');
    const preview = previewCardOutcome(armed, card);
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    expect(preview.finalJury).toBe(2);
    expect(res.state.juryScore).toBe(2);
    expect(
      res.events.some(
        (e) => e.type === 'JURY_PROFILE_TRIGGERED' && e.profileId === 'jury_paralegals',
      ),
    ).toBe(true);
  });

  it('Hungover Night-Shift grants +3 Jury on any 2+ Energy card and matches preview', () => {
    const init = createCombatState(roster, {
      seed: 13,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['neu_09'],
      relicIds: [],
      juryProfileId: 'jury_chaos_lovers',
    });
    expect(init.state.targetJuryScore).toBe(Math.round(58 * 1.06));
    const armed = {
      ...init.state,
      judgeRuleId: null,
      hand: [{ instanceId: 'c1', cardId: 'neu_09' }],
    };
    const card = getCardById(roster, 'neu_09');
    const preview = previewCardOutcome(armed, card);
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    // neu_09 base 14 + 3 (2+ Energy bonus) = 17
    expect(preview.finalJury).toBe(17);
    expect(res.state.juryScore).toBe(17);
    expect(
      res.events.some(
        (e) => e.type === 'JURY_PROFILE_TRIGGERED' && e.profileId === 'jury_chaos_lovers',
      ),
    ).toBe(true);
  });

  it('Impatient Commuters boosts only the first card each turn by +2 and trims target Jury -8%', () => {
    const init = createCombatState(roster, {
      seed: 14,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_01', 'inv_01'],
      relicIds: [],
      juryProfileId: 'jury_impatient',
    });
    expect(init.state.targetJuryScore).toBe(Math.round(58 * 0.92));

    const start = {
      ...init.state,
      judgeRuleId: null,
      hand: [
        { instanceId: 'i1', cardId: 'inv_01' },
        { instanceId: 'i2', cardId: 'inv_01' },
      ],
    };
    const card = getCardById(roster, 'inv_01');
    expect(previewCardOutcome(start, card).finalJury).toBe(7); // 5 + 2
    const r1 = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.juryScore).toBe(7);
    expect(r1.state.cardsPlayedThisTurn).toBe(1);

    expect(previewCardOutcome(r1.state, card).finalJury).toBe(5); // no bonus on 2nd card
    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.juryScore).toBe(12);

    const nextTurn = dispatch(r2.state, { type: 'END_TURN' }, roster);
    expect(nextTurn.state.cardsPlayedThisTurn).toBe(0);
  });
});
