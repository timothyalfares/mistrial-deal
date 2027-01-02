import { describe, expect, it } from 'vitest';
import { loadRosterData } from '../src/engine/dataLoader';
import { createCombatState } from '../src/engine/state';
import {
  didTriggerArchetypePayoff,
  resolveInlineTutorialStep,
} from '../src/ui/components/hud/inlineTutorial';

const roster = loadRosterData();

describe('Inline Combat Tutorial — Core + Per-Archetype Steps', () => {
  it('walks a first-time player through Turn 1 basics: Play Card -> Block -> End Turn', () => {
    const base = createCombatState(roster, {
      seed: 1,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
    }).state;

    const turn1Start = {
      ...base,
      turn: 1,
      energy: 3,
      block: 0,
      cardsPlayedThisTurn: 0,
      hand: [
        { instanceId: 'h1', cardId: 'inv_03' }, // Block
        { instanceId: 'h2', cardId: 'inv_01' }, // Jury + Evidence
      ],
    };
    const intent = { name: 'Slam', sweat: 8 };

    // Step 1: 0 cards played -> highlights Jury card (inv_01 at index 1)
    const s1 = resolveInlineTutorialStep({
      state: turn1Start,
      roster,
      nextIntent: intent,
      showCoreTutorial: true,
      showArchetypeTip: true,
    });
    expect(s1?.id).toBe('CORE_PLAY_CARD');
    expect(s1?.target).toBe('JURY');
    expect(s1?.highlightCardIndex).toBe(1);
    expect(s1?.stepIndex).toBe(1);

    // Step 2: after playing 1 card with unblocked incoming Sweat -> highlights Block card (inv_03 at index 0)
    const afterFirstCard = {
      ...turn1Start,
      energy: 2,
      cardsPlayedThisTurn: 1,
    };
    const s2 = resolveInlineTutorialStep({
      state: afterFirstCard,
      roster,
      nextIntent: intent,
      showCoreTutorial: true,
      showArchetypeTip: true,
    });
    expect(s2?.id).toBe('CORE_BLOCK');
    expect(s2?.target).toBe('INTENT');
    expect(s2?.highlightCardIndex).toBe(0);
    expect(s2?.stepIndex).toBe(2);

    // Step 3: 0 Energy -> highlights End Turn
    const outOfEnergy = {
      ...afterFirstCard,
      energy: 0,
      block: 8,
    };
    const s3 = resolveInlineTutorialStep({
      state: outOfEnergy,
      roster,
      nextIntent: intent,
      showCoreTutorial: true,
      showArchetypeTip: true,
    });
    expect(s3?.id).toBe('CORE_END_TURN');
    expect(s3?.target).toBe('END_TURN');
    expect(s3?.highlightCardIndex).toBeNull();
    expect(s3?.stepIndex).toBe(3);
  });

  it('shows live Investigator Evidence -> GOTCHA! tip dynamically on Turn 2', () => {
    const base = createCombatState(roster, {
      seed: 2,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
    }).state;

    // With Evidence > 0 and GOTCHA in hand -> highlights GOTCHA card
    const armed = {
      ...base,
      turn: 2,
      energy: 3,
      evidenceStacks: 3,
      hand: [
        { instanceId: 'a1', cardId: 'inv_03' },
        { instanceId: 'a2', cardId: 'inv_06' }, // GOTCHA: Contradiction
      ],
    };
    const step = resolveInlineTutorialStep({
      state: armed,
      roster,
      nextIntent: { name: 'Poke', sweat: 8 },
      showCoreTutorial: false,
      showArchetypeTip: true,
    });
    expect(step?.id).toBe('ARCH_INVESTIGATOR');
    expect(step?.target).toBe('EVIDENCE');
    expect(step?.highlightCardIndex).toBe(1);
    expect(step?.body).toContain('3 Evidence');
  });

  it('shows per-archetype tips on Turn 1 when trying a new defender after core basics are complete', () => {
    // Showman at TOTAL CIRCUS -> highlights Take a Bow (sho_06)
    const showman = {
      ...createCombatState(roster, { seed: 3, archetype: 'SHOWMAN', trialId: 'trial_01' }).state,
      turn: 1,
      energy: 3,
      drama: 100,
      hand: [
        { instanceId: 's1', cardId: 'sho_01' },
        { instanceId: 's2', cardId: 'sho_06' },
      ],
    };
    const shoStep = resolveInlineTutorialStep({
      state: showman,
      roster,
      nextIntent: { name: 'Slam', sweat: 8 },
      showCoreTutorial: false,
      showArchetypeTip: true,
    });
    expect(shoStep?.id).toBe('ARCH_SHOWMAN');
    expect(shoStep?.target).toBe('DRAMA');
    expect(shoStep?.highlightCardIndex).toBe(1);
    expect(shoStep?.title).toContain('TOTAL CIRCUS');

    // Stonewall with Block > 0 and Stonewall Stare in hand -> highlights sto_09
    const stonewall = {
      ...createCombatState(roster, { seed: 4, archetype: 'STONEWALL', trialId: 'trial_01' }).state,
      turn: 1,
      energy: 3,
      block: 9,
      hand: [{ instanceId: 'st1', cardId: 'sto_09' }],
    };
    const stoStep = resolveInlineTutorialStep({
      state: stonewall,
      roster,
      nextIntent: { name: 'Slam', sweat: 8 },
      showCoreTutorial: false,
      showArchetypeTip: true,
    });
    expect(stoStep?.id).toBe('ARCH_STONEWALL');
    expect(stoStep?.target).toBe('BLOCK');
    expect(stoStep?.highlightCardIndex).toBe(0);

    // Chaos Gremlin with Sanction and Weaponize Sanction in hand -> highlights cha_03
    const chaos = {
      ...createCombatState(roster, { seed: 5, archetype: 'CHAOS_GREMLIN', trialId: 'trial_01' }).state,
      turn: 1,
      energy: 3,
      sanctionsCount: 1,
      hand: [{ instanceId: 'c1', cardId: 'cha_03' }],
    };
    const chaStep = resolveInlineTutorialStep({
      state: chaos,
      roster,
      nextIntent: { name: 'Slam', sweat: 8 },
      showCoreTutorial: false,
      showArchetypeTip: true,
    });
    expect(chaStep?.id).toBe('ARCH_CHAOS');
    expect(chaStep?.target).toBe('CONTEMPT');
    expect(chaStep?.highlightCardIndex).toBe(0);
  });

  it('hides tutorial outside PLAYER_TURN or when both layers are already seen, and detects payoffs', () => {
    const base = createCombatState(roster, {
      seed: 6,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
    }).state;

    expect(
      resolveInlineTutorialStep({
        state: { ...base, phase: 'VICTORY' },
        roster,
        nextIntent: undefined,
        showCoreTutorial: true,
        showArchetypeTip: true,
      }),
    ).toBeNull();

    expect(
      resolveInlineTutorialStep({
        state: base,
        roster,
        nextIntent: undefined,
        showCoreTutorial: false,
        showArchetypeTip: false,
      }),
    ).toBeNull();

    expect(
      didTriggerArchetypePayoff('INVESTIGATOR', [
        { type: 'GOTCHA_TRIGGERED', cardId: 'inv_06', consumedEvidence: 2, bonusJury: 4 },
      ]),
    ).toBe(true);
    expect(
      didTriggerArchetypePayoff('SHOWMAN', [{ type: 'TOTAL_CIRCUS_TRIGGERED', drama: 100 }]),
    ).toBe(true);
    expect(
      didTriggerArchetypePayoff('STONEWALL', [
        { type: 'CARD_PLAYED', cardId: 'sto_09', instanceId: 'c1', costPaid: 1 },
      ]),
    ).toBe(true);
    expect(
      didTriggerArchetypePayoff('CHAOS_GREMLIN', [
        { type: 'SANCTION_ISSUED', sanctionsCount: 1, sanctionInstanceId: 'c2' },
      ]),
    ).toBe(true);
  });
});
