import { describe, expect, it } from 'vitest';
import { getCardById, getTrialById, loadRosterData } from '../src/engine/dataLoader';
import {
  getWitnessCrackBonus,
  previewCardOutcome,
  previewEnemyIntent,
  previewUnplayedFinesSweat,
} from '../src/engine/preview';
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

    // 2x Evidence GOTCHA (Smoking Gun inv_07) preview parity
    const gunInit = createCombatState(roster, {
      seed: 10,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_07'],
      relicIds: ['rel_04'],
    });
    const gunState = { ...gunInit.state, evidenceStacks: 4, hand: [{ instanceId: 'g1', cardId: 'inv_07' }] };
    const gunCard = getCardById(roster, 'inv_07');
    const gunPreview = previewCardOutcome(gunState, gunCard);
    const gunActual = dispatch(gunState, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(gunPreview.willTriggerGotcha).toBe(true);
    expect(gunPreview.finalJury).toBe(gunActual.state.juryScore);
    expect(gunActual.state.juryScore).toBe(30); // 10 + 4*4 + 4 Highlighter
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

  it('matches Bury in Paperwork (multiplyBlock) and Procedural Trap (witnessFromBlockRatio) previews', () => {
    const buryInit = createCombatState(roster, {
      seed: 14,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      deckCardIds: ['sto_07'],
      relicIds: [],
    });
    const buryState = {
      ...buryInit.state,
      block: 6,
      hand: [{ instanceId: 'b1', cardId: 'sto_07' }],
    };
    const buryCard = getCardById(roster, 'sto_07');
    const buryPreview = previewCardOutcome(buryState, buryCard);
    const buryActual = dispatch(buryState, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(buryPreview.finalBlock).toBe(buryActual.state.block - 6); // (6+3)*2 - 6 = 12

    const trapInit = createCombatState(roster, {
      seed: 15,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      deckCardIds: ['sto_08'],
      relicIds: [],
    });
    const trapState = {
      ...trapInit.state,
      block: 8,
      witnessCredibility: 30,
      hand: [{ instanceId: 't1', cardId: 'sto_08' }],
    };
    const trapCard = getCardById(roster, 'sto_08');
    const trapPreview = previewCardOutcome(trapState, trapCard);
    const trapActual = dispatch(trapState, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(trapPreview.witnessDelta).toBe(trapActual.state.witnessCredibility - 30);
    expect(trapActual.state.block).toBe(0);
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

  it('tracks Donut-adjusted Contempt Fine cost/Jury and firstCardBonusApplied', () => {
    const init = createCombatState(roster, {
      seed: 15,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_01',
      deckCardIds: ['snc_01'],
      relicIds: ['rel_15'],
      mediaHeadlineId: 'news_vip_watching',
    });
    const card = getCardById(roster, 'snc_01'); // +6 Donut + 2 Chaos Fine + 1 first-card bonus, 0E with rel_15
    const preview = previewCardOutcome(init.state, card);
    expect(preview.cost).toBe(0);
    expect(preview.firstCardBonusApplied).toBe(true);
    expect(preview.finalJury).toBe(9);
  });

  it('fires universal Jury Tipping Point (-3 Sweat) once at 55% Jury when jurorSeats is empty', () => {
    const init = createCombatState(roster, {
      seed: 16,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      deckCardIds: ['sho_01', 'sho_01'],
      relicIds: [],
    });
    const armed = {
      ...init.state,
      judgeRuleId: null,
      targetJuryScore: 100,
      juryScore: 51,
      sweat: 10,
      hand: [
        { instanceId: 'tp1', cardId: 'sho_01' },
        { instanceId: 'tp2', cardId: 'sho_01' },
      ],
    };
    const r1 = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.juryTippingPointTriggered).toBe(true);
    expect(r1.state.sweat).toBe(7); // 10 - 3
    expect(r1.events.some((e) => e.type === 'JURY_TIPPING_POINT')).toBe(true);

    // Second card must NOT fire Tipping Point again
    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.sweat).toBe(7);
    expect(r2.events.some((e) => e.type === 'JURY_TIPPING_POINT')).toBe(false);
  });

  it('previewUnplayedFinesSweat matches resolveEndTurn under TOTAL CIRCUS', () => {
    const base = createCombatState(roster, {
      seed: 9,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_01',
      relicIds: [],
    }).state;
    const fineHand = [{ instanceId: 'f1', cardId: 'snc_01' }];

    expect(previewUnplayedFinesSweat({ ...base, drama: 0, hand: fineHand }, roster)).toBe(3);

    const circusState = { ...base, drama: 100, hand: fineHand };
    expect(previewUnplayedFinesSweat(circusState, roster)).toBe(5);
    const endCircus = dispatch(circusState, { type: 'END_TURN' }, roster);
    const circusSting = endCircus.events
      .filter((e) => e.type === 'UNPLAYED_SANCTION_STING')
      .reduce((acc, e) => acc + e.sweatTaken, 0);
    expect(circusSting).toBe(5);
  });

  it('getWitnessCrackBonus reflects jury_true_crime, trait_smug, and TOTAL CIRCUS', () => {
    const base = createCombatState(roster, {
      seed: 14,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      relicIds: [],
    }).state;

    expect(getWitnessCrackBonus({ ...base, juryProfileId: null, witnessTraitId: null, drama: 0 })).toBe(8);
    expect(
      getWitnessCrackBonus({ ...base, juryProfileId: 'jury_true_crime', witnessTraitId: null, drama: 0 }),
    ).toBe(12);
    expect(
      getWitnessCrackBonus({ ...base, juryProfileId: 'jury_true_crime', witnessTraitId: 'trait_smug', drama: 0 }),
    ).toBe(17);
    expect(
      getWitnessCrackBonus({
        ...base,
        juryProfileId: 'jury_true_crime',
        witnessTraitId: 'trait_smug',
        drama: 100,
      }),
    ).toBe(25);
  });
});
