import { describe, expect, it } from 'vitest';
import { getCardById, loadRosterData } from '../src/engine/dataLoader';
import { previewCardOutcome } from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

describe('Batch 2A — Jury Profiles', () => {
  it('True-Crime Addicts boosts GOTCHA! Jury by +4 and scales target Jury +10%', () => {
    const init = createCombatState(roster, {
      seed: 10,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_06'],
      relicIds: [],
      juryProfileId: 'jury_true_crime',
    });
    expect(init.state.targetJuryScore).toBe(Math.round(104 * 1.1));

    const armed = {
      ...init.state,
      evidenceStacks: 2,
      judgeRuleId: null,
      hand: [{ instanceId: 'g1', cardId: 'inv_06' }],
    };
    const card = getCardById(roster, 'inv_06');
    const preview = previewCardOutcome(armed, card);
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    // base 11 + (2 * 2) + 4 (True-Crime Addicts) = 19
    expect(res.state.juryScore).toBe(19);
    expect(preview.finalJury).toBe(19);
    expect(
      res.events.some(
        (e) => e.type === 'JURY_PROFILE_TRIGGERED' && e.profileId === 'jury_true_crime',
      ),
    ).toBe(true);
  });

  it('Tabloid Regulars doubles Showman Drama tier bonuses and matches preview', () => {
    const init = createCombatState(roster, {
      seed: 11,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      deckCardIds: ['sho_01'],
      relicIds: [],
      juryProfileId: 'jury_tabloid',
    });
    const armed = {
      ...init.state,
      drama: 50, // UNHINGED (+2 base -> +4 doubled)
      judgeRuleId: null,
      hand: [{ instanceId: 's1', cardId: 'sho_01' }],
    };
    const card = getCardById(roster, 'sho_01');
    const preview = previewCardOutcome(armed, card);
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    // Grandstanding: base 10, +20 drama -> 70 (UNHINGED: +2 * 2 = +4) -> 14
    expect(res.state.juryScore).toBe(14);
    expect(preview.finalJury).toBe(14);
    expect(
      res.events.some(
        (e) => e.type === 'JURY_PROFILE_TRIGGERED' && e.profileId === 'jury_tabloid',
      ),
    ).toBe(true);
  });

  it('Retired Paralegals adds +2 Jury on Stonewall cards and boosts Witness Crack to +15', () => {
    const init = createCombatState(roster, {
      seed: 12,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      deckCardIds: ['sto_04'],
      relicIds: [],
      juryProfileId: 'jury_paralegals',
    });
    const armed = {
      ...init.state,
      witnessCredibility: 5, // sto_04 deals -5 witness -> exact CRACK
      judgeRuleId: null,
      hand: [{ instanceId: 'st1', cardId: 'sto_04' }],
    };
    const card = getCardById(roster, 'sto_04');
    const preview = previewCardOutcome(armed, card);
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    // Crack +15, plus sto_04 base Jury 4 + Stonewall card bonus +2 = 21
    expect(res.state.witnessBroken).toBe(true);
    expect(res.state.juryScore).toBe(21);
    expect(preview.finalJury).toBe(6);
    expect(preview.willCrackWitness).toBe(true);
  });

  it('Hungover Night-Shift boosts Chaos Gremlin cards by +3 and awards +4 Jury on Sanction', () => {
    const init = createCombatState(roster, {
      seed: 13,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_01',
      deckCardIds: ['cha_02'],
      relicIds: [],
      juryProfileId: 'jury_chaos_lovers',
    });
    const armed = {
      ...init.state,
      contempt: 80, // cha_02 adds +35 contempt -> triggers Sanction
      judgeRuleId: null,
      hand: [{ instanceId: 'c1', cardId: 'cha_02' }],
    };
    const card = getCardById(roster, 'cha_02');
    const preview = previewCardOutcome(armed, card);
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);

    // Sanction +4, plus cha_02 base 7 + Chaos bonus 3 = 14 total
    expect(res.state.sanctionsCount).toBe(1);
    expect(res.state.juryScore).toBe(14);
    expect(preview.finalJury).toBe(10);
    expect(preview.willTriggerSanction).toBe(true);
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
    expect(init.state.targetJuryScore).toBe(Math.round(104 * 0.92));

    const start = {
      ...init.state,
      judgeRuleId: null,
      hand: [
        { instanceId: 'i1', cardId: 'inv_01' },
        { instanceId: 'i2', cardId: 'inv_01' },
      ],
    };
    const card = getCardById(roster, 'inv_01');
    expect(previewCardOutcome(start, card).finalJury).toBe(8); // 6 + 2
    const r1 = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.juryScore).toBe(8);
    expect(r1.state.cardsPlayedThisTurn).toBe(1);

    expect(previewCardOutcome(r1.state, card).finalJury).toBe(6); // no bonus on 2nd card
    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.juryScore).toBe(14);

    const nextTurn = dispatch(r2.state, { type: 'END_TURN' }, roster);
    expect(nextTurn.state.cardsPlayedThisTurn).toBe(0);
  });
});
