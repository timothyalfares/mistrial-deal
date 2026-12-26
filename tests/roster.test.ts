import { describe, expect, it } from 'vitest';
import { loadRosterData } from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import { dispatch } from '../src/engine/reducer';
import type { CombatState } from '../src/engine/state';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

function makeState(
  cardIds: string[],
  overrides: Partial<CombatState> = {},
): CombatState {
  const init = createCombatState(roster, {
    seed: 7,
    archetype: overrides.archetype ?? 'INVESTIGATOR',
    trialId: overrides.trialId ?? 'trial_01',
    deckCardIds: cardIds,
    relicIds: overrides.relicIds ?? [],
  });
  const hand = cardIds.map((cardId, i) => ({ instanceId: `r_${i + 1}`, cardId }));
  return {
    ...init.state,
    hand,
    drawPile: [],
    discardPile: [],
    exhaustPile: [],
    nextInstanceSeq: hand.length + 1,
    energy: 5,
    maxEnergy: 5,
    evidenceStacks: 0,
    drama: 0,
    contempt: 0,
    block: 0,
    sweat: 0,
    juryScore: 0,
    sanctionsCount: 0,
    relicIds: [],
    ...overrides,
  };
}

describe('Full roster coverage (36 cards + snc_01)', () => {
  it('resolves every single one of the 36 cards + snc_01 cleanly with valid invariants', () => {
    const allIds = [...roster.cards.map((c) => c.id), ...roster.sanctionCards.map((c) => c.id)];
    expect(allIds).toHaveLength(37);

    for (const cardId of allIds) {
      const state = makeState([cardId], {
        evidenceStacks: 2,
        sanctionsCount: 1,
        discardPile: [{ instanceId: 's_init', cardId: 'snc_01' }],
        drama: 20,
        sweat: 10,
        block: 6,
      });
      const res = dispatch(state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
      expect(res.events.some((e) => e.type === 'CARD_PLAYED' && e.cardId === cardId)).toBe(true);
      assertCombatInvariants(res.state, 1);
    }
  });
});

describe('Full relic coverage (all 20 relics)', () => {
  it('rel_01 Coffee-Stained Briefcase: +2 starting Evidence', () => {
    const init = createCombatState(roster, {
      seed: 1,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      relicIds: ['rel_01'],
    });
    expect(init.state.evidenceStacks).toBe(2);
  });

  it('rel_02 Cheap Polyester Suit: +1 Block on Stonewall card', () => {
    const sto01 = roster.cards.find((c) => c.id === 'sto_01');
    const baseBlock = sto01?.effects.block ?? 0;
    const res = dispatch(makeState(['sto_01'], { relicIds: ['rel_02'] }), { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.block).toBe(baseBlock + 1);
  });

  it('rel_03 Squeaky Gavel: +1 Energy first time Contempt hits 50+ per trial', () => {
    const start = makeState(['cha_09'], { relicIds: ['rel_03'], energy: 2, contempt: 0 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.energy).toBe(1); // 2 - 2 + 1
    expect(res.state.triggeredRelicsThisTrial).toContain('rel_03');
  });

  it('rel_04 Yellow Highlighter: +4 bonus Jury on GOTCHA!', () => {
    const start = makeState(['inv_06'], { relicIds: ['rel_04'], evidenceStacks: 1 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    // base 10 + (1*3) + 4 = 17
    expect(res.state.juryScore).toBe(17);
  });

  it('rel_05 Stress Ball: reduce end-of-turn Sweat taken by 1', () => {
    const start = makeState([], { relicIds: ['rel_05'], block: 0 });
    const res = dispatch(start, { type: 'END_TURN' }, roster);
    const baseSweat = roster.trials[0]?.intents[0]?.sweat ?? 0;
    expect(res.state.sweat).toBe(Math.max(0, baseSweat - 1));
  });

  it('rel_06 Pocket Statute Book: draw +1 card on Turn 1', () => {
    const init = createCombatState(roster, {
      seed: 1,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      relicIds: ['rel_06'],
    });
    expect(init.state.hand).toHaveLength(5); // base 4 + 1 from rel_06
  });

  it('rel_07 Megaphone: Showman cards grant +5 extra Drama', () => {
    const res = dispatch(makeState(['sho_01'], { relicIds: ['rel_07'] }), { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.drama).toBe(25); // 20 + 5
  });

  it('rel_08 Duct-Taped Glasses: first Evidence setup each turn adds +1 extra Evidence', () => {
    const start = makeState(['inv_01', 'inv_01'], { relicIds: ['rel_08'] });
    const r1 = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.evidenceStacks).toBe(3); // 2 + 1
    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.evidenceStacks).toBe(5); // 3 + 2 (no bonus second time)
  });

  it('rel_09 Shredded Receipt: +4 Jury whenever a Sanction triggers', () => {
    const start = makeState(['cha_01'], { relicIds: ['rel_09'], contempt: 80 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.sanctionsCount).toBe(1);
    expect(res.state.juryScore).toBe(4);
  });

  it('rel_10 Courtroom Sketch: start trial with +25 Drama', () => {
    const init = createCombatState(roster, {
      seed: 1,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      relicIds: ['rel_10'],
    });
    expect(init.state.drama).toBe(25);
  });

  it('rel_11 Energy Drink: +1 Energy once per turn at TOTAL CIRCUS', () => {
    const start = makeState(['sho_01'], { relicIds: ['rel_11'], drama: 85, energy: 2 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.drama).toBe(100);
    expect(res.state.energy).toBe(2); // 2 - 1 + 1
  });

  it('rel_12 Lucky Tie Pin: start trial with +4 Block', () => {
    const init = createCombatState(roster, {
      seed: 1,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      relicIds: ['rel_12'],
    });
    expect(init.state.block).toBe(4);
  });

  it('rel_13 Broken Watch: Motion to Delay (sto_03) costs 1 less Energy', () => {
    const sto03 = roster.cards.find((c) => c.id === 'sto_03');
    const baseBlock = sto03?.effects.block ?? 0;
    const start = makeState(['sto_03'], { relicIds: ['rel_13'], energy: 1 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.energy).toBe(0);
    expect(res.state.block).toBe(baseBlock);
  });

  it('rel_14 Red Marker: +2 extra Witness damage', () => {
    const start = makeState(['inv_05'], { relicIds: ['rel_14'], witnessCredibility: 20 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.witnessCredibility).toBe(13); // 20 - (5 + 2)
  });

  it("rel_15 Bailiff's Donut: reduce incoming Contempt by 3 on every card", () => {
    const sto05 = roster.cards.find((c) => c.id === 'sto_05');
    const baseContempt = sto05?.effects.contempt ?? 0;
    const start = makeState(['sto_05'], { relicIds: ['rel_15'], contempt: 0 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.contempt).toBe(Math.max(0, baseContempt - 3));
  });

  it('rel_16 Folded Note: keep up to 2 Block between turns', () => {
    const baseSweat = roster.trials[0]?.intents[0]?.sweat ?? 0;
    const start = makeState([], { relicIds: ['rel_16'], block: baseSweat + 5 });
    const res = dispatch(start, { type: 'END_TURN' }, roster);
    // (baseSweat + 5) - baseSweat = 5 remaining -> retained up to 2
    expect(res.state.block).toBe(2);
  });

  it('rel_17 Tape Recorder: +1 Evidence when triggering TOTAL CIRCUS', () => {
    const start = makeState(['sho_01'], { relicIds: ['rel_17'], drama: 85, evidenceStacks: 0 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.evidenceStacks).toBe(1);
  });

  it('rel_18 Burner Phone: Chaos Gremlin cards deal +3 bonus Jury', () => {
    const start = makeState(['cha_02'], { relicIds: ['rel_18'] });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.juryScore).toBe(10); // 7 + 3
  });

  it("rel_19 Judge's Cold Coffee: first Sanction heals 4 Sweat", () => {
    const start = makeState(['cha_01'], { relicIds: ['rel_19'], contempt: 80, sweat: 10 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.sanctionsCount).toBe(1);
    expect(res.state.sweat).toBe(6);
    expect(res.state.triggeredRelicsThisTrial).toContain('rel_19');
  });

  it('rel_20 Public Defender Badge: +5 Max Sweat capacity', () => {
    const init = createCombatState(roster, {
      seed: 1,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      relicIds: ['rel_20'],
    });
    expect(init.state.maxSweat).toBe(55);
  });
});
