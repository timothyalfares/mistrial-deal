import { describe, expect, it } from 'vitest';
import { getInstanceCardDef, loadRosterData } from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import { previewHandCardOutcome } from '../src/engine/preview';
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

describe('Full roster coverage (66 cards + 2 sanctions)', () => {
  it('resolves every single one of the 66 cards + 2 sanctions cleanly with valid invariants', () => {
    const allIds = [...roster.cards.map((c) => c.id), ...roster.sanctionCards.map((c) => c.id)];
    expect(allIds).toHaveLength(68);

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

  it('rel_02 Cheap Polyester Suit: +2 Jury on Defense card while holding Block', () => {
    const sto01 = roster.cards.find((c) => c.id === 'sto_01');
    const baseBlock = sto01?.effects.block ?? 0;
    const baseJury = sto01?.effects.jury ?? 0;
    const noBlockRes = dispatch(
      makeState(['sto_01'], { relicIds: ['rel_02'], block: 0 }),
      { type: 'PLAY_CARD', handIndex: 0 },
      roster,
    );
    expect(noBlockRes.state.block).toBe(baseBlock);
    expect(noBlockRes.state.juryScore).toBe(baseJury);

    const withBlockRes = dispatch(
      makeState(['sto_01'], { relicIds: ['rel_02'], block: 3 }),
      { type: 'PLAY_CARD', handIndex: 0 },
      roster,
    );
    expect(withBlockRes.state.block).toBe(3 + baseBlock);
    expect(withBlockRes.state.juryScore).toBe(
      baseJury + (sto01?.effects.juryIfHasBlock ?? 0) + 2,
    );
  });

  it('rel_03 Squeaky Gavel: +1 Energy first time Contempt hits 50+ per trial', () => {
    const start = makeState(['cha_09'], { relicIds: ['rel_03'], energy: 2, contempt: 10 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.energy).toBe(1); // 2 - 2 + 1
    expect(res.state.triggeredRelicsThisTrial).toContain('rel_03');
  });

  it('rel_04 Yellow Highlighter: +4 bonus Jury on GOTCHA!', () => {
    const start = makeState(['inv_06'], { relicIds: ['rel_04'], evidenceStacks: 1 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    // base 4 + (1*2) + 4 = 10
    expect(res.state.juryScore).toBe(10);
  });

  it('rel_05 Stress Ball: clears 5 Sweat at start of Turn 4 and Turn 7', () => {
    const start = makeState([], { relicIds: ['rel_05'], turn: 3, block: 100, sweat: 12 });
    const res = dispatch(start, { type: 'END_TURN' }, roster);
    expect(res.state.turn).toBe(4);
    expect(res.state.sweat).toBe(7); // 12 - 5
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
    expect(r1.state.evidenceStacks).toBe(2); // 1 + 1
    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.evidenceStacks).toBe(3); // 2 + 1 (no bonus second time)
  });

  it('Shredded Receipt repeats a Sanction-triggering card with no Energy left', () => {
    const start = makeState(['cha_02'], { relicIds: ['rel_09'], contempt: 85, energy: 1 });
    const instance = start.hand[0]!;
    const preview = previewHandCardOutcome(start, getInstanceCardDef(roster, instance), 0, roster);
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.sanctionsCount).toBe(1);
    expect(res.state.juryScore).toBe(10);
    expect(res.state.energy).toBe(0);
    expect(res.state.contempt).toBe(25);
    expect(res.state.cardsPlayedThisTurn).toBe(2);
    expect(res.state.discardPile.map((card) => card.cardId)).toEqual(['snc_01', 'cha_02']);
    expect(preview.repeat).toMatchObject({ jury: 10, contempt: 25 });
    expect(start.hand).toEqual([instance]);
    assertCombatInvariants(res.state, 1);
  });

  it('Shredded Receipt works once per turn, including when Strict Procedure causes the Sanction', () => {
    const start = makeState(['inv_01', 'cha_02'], {
      relicIds: ['rel_09'],
      contempt: 97,
      judgeRuleId: 'STRICT_PROCEDURE',
      lastPlayedCardType: 'SETUP',
    });
    const first = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster).state;
    expect(first.sanctionsCount).toBe(1);
    // Free Shredded Receipt replay does NOT self-trigger Judge Stickler (+8 Contempt)
    expect(first.contempt).toBe(0);
    expect(first.evidenceStacks).toBe(2);

    const second = dispatch({ ...first, contempt: 85 }, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(second.state.sanctionsCount).toBe(2);
    expect(second.state.juryScore - first.juryScore).toBe(5);
    expect(second.events).not.toContainEqual(expect.objectContaining({ relicId: 'rel_09' }));
    const next = dispatch(second.state, { type: 'END_TURN' }, roster).state;
    expect(next.triggeredRelicsThisTurn).not.toContain('rel_09');
  });

  it('Shredded Receipt repeats the upgraded effects and exhausts the physical card once', () => {
    const instance = { instanceId: 'r_1', cardId: 'neu_12', upgraded: true, redacted: true };
    const start = makeState(['neu_12'], { relicIds: ['rel_09'], hand: [instance], contempt: 90 });
    const effects = getInstanceCardDef(roster, instance).effects;
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.energy).toBe(start.energy - 1 + 2 * effects.energy!);
    expect(res.state.nextTurnEnergyPenalty).toBe(2 * (effects.nextTurnEnergyPenalty ?? 0));
    expect(res.state.contempt).toBe(effects.contempt);
    expect(res.state.exhaustPile).toEqual([{ ...instance, redacted: false }]);
    expect(res.state.hand.map((card) => card.cardId)).toEqual(['snc_01']);
    assertCombatInvariants(res.state, 1);
  });

  it('Shredded Receipt skips the repeat when the triggering play already won', () => {
    const start = makeState(['cha_02'], { relicIds: ['rel_09'], contempt: 85, targetJuryScore: 5 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.phase).toBe('VICTORY');
    expect(res.state.juryScore).toBe(5);
    expect(res.events).not.toContainEqual(expect.objectContaining({ relicId: 'rel_09' }));
    assertCombatInvariants(res.state, 1);
  });

  it('Cite Bird Law draws twice without drawing itself from a reshuffle', () => {
    const start = makeState(['cha_06'], {
      relicIds: ['rel_09'],
      contempt: 80,
      drawPile: [
        { instanceId: 'draw_1', cardId: 'cha_02' },
        { instanceId: 'draw_2', cardId: 'cha_07' },
      ],
      discardPile: [{ instanceId: 'discard_1', cardId: 'cha_03' }],
    });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.hand.map((card) => card.cardId).sort()).toEqual([
      'cha_02', 'cha_03', 'cha_07', 'snc_01',
    ]);
    expect(res.state.discardPile).toEqual(start.hand);
    assertCombatInvariants(res.state, 4);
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

  it('rel_12 Lucky Tie Pin: STONEWALL starter grants +3 starting Block and +4 Jury on first full block each trial', () => {
    const def = roster.relics.find((r) => r.id === 'rel_12');
    expect(def?.archetype).toBe('STONEWALL');

    const init = createCombatState(roster, {
      seed: 1,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      relicIds: ['rel_12'],
    });
    expect(init.state.block).toBe(3);

    const fullBlockStart = makeState([], {
      relicIds: ['rel_12'],
      block: 10,
      juryScore: 0,
      witnessIntents: [{ name: 'Attack', sweat: 8 }],
    });
    const fullBlockRes = dispatch(fullBlockStart, { type: 'END_TURN' }, roster);
    expect(fullBlockRes.state.juryScore).toBe(4);
    expect(
      fullBlockRes.events.some((e) => e.type === 'RELIC_TRIGGERED' && e.relicId === 'rel_12'),
    ).toBe(true);

    // Second full block in the same trial does not re-trigger
    const secondBlockRes = dispatch(
      { ...fullBlockRes.state, block: 10 },
      { type: 'END_TURN' },
      roster,
    );
    expect(secondBlockRes.state.juryScore).toBe(4);

    const partialBlockStart = makeState([], {
      relicIds: ['rel_12'],
      block: 5,
      juryScore: 0,
      witnessIntents: [{ name: 'Attack', sweat: 8 }],
    });
    const partialBlockRes = dispatch(partialBlockStart, { type: 'END_TURN' }, roster);
    expect(partialBlockRes.state.juryScore).toBe(0);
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
    expect(res.state.witnessCredibility).toBe(8); // 20 - (10 + 2)
  });

  it('CHAOS_GREMLIN starter deck has Weaponize Sanction and turns Contempt Fine into +2 Jury while keeping sanctionsCount', () => {
    const starterIds = roster.starterDecks.CHAOS_GREMLIN.cardIds;
    expect(starterIds).toContain('cha_03');
    expect(new Set(starterIds).size).toBe(3);

    const chaosInit = createCombatState(roster, {
      seed: 9,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_01',
      deckCardIds: ['snc_01'],
    });
    const chaosStart = { ...chaosInit.state, sanctionsCount: 1, energy: 1, juryScore: 0 };
    const chaosRes = dispatch(chaosStart, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(chaosRes.state.juryScore).toBe(2);
    expect(chaosRes.state.sanctionsCount).toBe(1);
    expect(chaosRes.state.exhaustPile.some((c) => c.cardId === 'snc_01')).toBe(true);

    const otherInit = createCombatState(roster, {
      seed: 9,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['snc_01'],
    });
    const otherStart = { ...otherInit.state, sanctionsCount: 1, energy: 1, juryScore: 0 };
    const otherRes = dispatch(otherStart, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(otherRes.state.juryScore).toBe(0);
    expect(otherRes.state.sanctionsCount).toBe(1);
  });

  it("rel_15 Bailiff's Donut: first Contempt Fine costs 0 Energy and grants +6 Jury", () => {
    const start = makeState(['snc_01'], { relicIds: ['rel_15'], energy: 1, juryScore: 0 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.energy).toBe(1); // cost 0E
    expect(res.state.juryScore).toBe(6);
    expect(res.state.triggeredRelicsThisTrial).toContain('rel_15');
  });

  it('rel_16 Folded Note: keep 50% of unused Block between turns (max 6)', () => {
    const baseSweat = roster.trials[0]?.intents[0]?.sweat ?? 0;
    const start = makeState([], { relicIds: ['rel_16'], block: baseSweat + 10 });
    const res = dispatch(start, { type: 'END_TURN' }, roster);
    // (baseSweat + 10) - baseSweat = 10 remaining -> retained 50% = 5
    expect(res.state.block).toBe(5);
  });

  it('rel_17 Tape Recorder: draw 1 card when triggering TOTAL CIRCUS on your turn', () => {
    const start = makeState(['sho_01'], {
      relicIds: ['rel_17'],
      drama: 85,
      drawPile: [{ instanceId: 'd_tape', cardId: 'sho_04' }],
    });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.drama).toBe(100);
    expect(res.state.hand.map((c) => c.cardId)).toEqual(['sho_04']);
    expect(res.events).toContainEqual(expect.objectContaining({ type: 'RELIC_TRIGGERED', relicId: 'rel_17' }));
  });

  it('rel_18 Burner Phone: Chaos Gremlin cards deal +2 bonus Jury', () => {
    const start = makeState(['cha_02'], { relicIds: ['rel_18'] });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.juryScore).toBe(7); // 5 + 2
  });

  it("rel_19 Judge's Cold Coffee: each Sanction cools 2 Sweat and grants +2 Block", () => {
    const start = makeState(['cha_02'], { relicIds: ['rel_19'], contempt: 80, sweat: 10, block: 0 });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.sanctionsCount).toBe(1);
    expect(res.state.sweat).toBe(8);
    expect(res.state.block).toBe(2);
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

  it('inv_13 Press the Advantage: deals +8 bonus Jury when Witness is Cracked (with preview parity)', () => {
    const uncracked = makeState(['inv_13'], { witnessBroken: false });
    const prevUncracked = previewHandCardOutcome(uncracked, getInstanceCardDef(roster, uncracked.hand[0]!), 0, roster);
    const resUncracked = dispatch(uncracked, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resUncracked.state.juryScore).toBe(6);
    expect(resUncracked.state.evidenceStacks).toBe(1);
    expect(prevUncracked.finalJury).toBe(6);

    const cracked = makeState(['inv_13'], { witnessBroken: true });
    const prevCracked = previewHandCardOutcome(cracked, getInstanceCardDef(roster, cracked.hand[0]!), 0, roster);
    const resCracked = dispatch(cracked, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resCracked.state.juryScore).toBe(14);
    expect(prevCracked.finalJury).toBe(14);
  });

  it('sto_12 Motion to Dismiss & sto_13 Summary Judgment: cash out Block for burst Jury/Nerve with preview parity', () => {
    const dismissStart = makeState(['sto_12'], { archetype: 'STONEWALL', block: 10 });
    const prevDismiss = previewHandCardOutcome(dismissStart, getInstanceCardDef(roster, dismissStart.hand[0]!), 0, roster);
    const resDismiss = dispatch(dismissStart, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resDismiss.state.juryScore).toBe(15); // floor(10 * 1.5)
    expect(resDismiss.state.block).toBe(0);
    expect(prevDismiss.finalJury).toBe(15);
    expect(prevDismiss.finalBlock).toBe(0);

    const summaryStart = makeState(['sto_13'], {
      archetype: 'STONEWALL',
      block: 10,
      energy: 2,
      witnessCredibility: 20,
    });
    const prevSummary = previewHandCardOutcome(summaryStart, getInstanceCardDef(roster, summaryStart.hand[0]!), 0, roster);
    const resSummary = dispatch(summaryStart, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resSummary.state.juryScore).toBe(20); // 10 * 2
    expect(resSummary.state.witnessCredibility).toBe(10); // 20 - 10
    expect(resSummary.state.block).toBe(0);
    expect(prevSummary.finalJury).toBe(20);
    expect(prevSummary.witnessDelta).toBe(-10);
    expect(prevSummary.finalBlock).toBe(0);
  });

  it('sho_13 Steal the Spotlight: grants +5 Block only when Drama is at least 50 (with preview parity)', () => {
    const lowDrama = makeState(['sho_13'], { archetype: 'SHOWMAN', drama: 45, block: 0 });
    const prevLow = previewHandCardOutcome(lowDrama, getInstanceCardDef(roster, lowDrama.hand[0]!), 0, roster);
    const resLow = dispatch(lowDrama, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resLow.state.block).toBe(0);
    expect(prevLow.finalBlock).toBe(0);

    const highDrama = makeState(['sho_13'], { archetype: 'SHOWMAN', drama: 50, block: 0 });
    const prevHigh = previewHandCardOutcome(highDrama, getInstanceCardDef(roster, highDrama.hand[0]!), 0, roster);
    const resHigh = dispatch(highDrama, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resHigh.state.block).toBe(5);
    expect(prevHigh.finalBlock).toBe(5);
  });

  it('cha_13 Paper Airplane: grants +5 Block only while holding a Sanction card in hand (with preview parity)', () => {
    const noFine = makeState(['cha_13', 'cha_02'], { archetype: 'CHAOS_GREMLIN', block: 0 });
    const prevNo = previewHandCardOutcome(noFine, getInstanceCardDef(roster, noFine.hand[0]!), 0, roster);
    const resNo = dispatch(noFine, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resNo.state.juryScore).toBe(7);
    expect(resNo.state.block).toBe(0);
    expect(prevNo.finalBlock).toBe(0);

    const withFine = makeState(['cha_13', 'snc_01'], { archetype: 'CHAOS_GREMLIN', block: 0 });
    const prevYes = previewHandCardOutcome(withFine, getInstanceCardDef(roster, withFine.hand[0]!), 0, roster);
    const resYes = dispatch(withFine, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resYes.state.juryScore).toBe(7);
    expect(resYes.state.block).toBe(5);
    expect(prevYes.finalBlock).toBe(5);
  });

  it('all relic, item, boss twist, and event descriptions use consistent plain-English terminology', () => {
    for (const relic of roster.relics) {
      expect(relic.effect, `${relic.id} stale Witness damage`).not.toMatch(/Witness damage/i);
      expect(relic.effect, `${relic.id} stale heal Sweat`).not.toMatch(/\bheal\b/i);
      expect(relic.effect, `${relic.id} stale Clear Sweat`).not.toMatch(/\bClear \d+ Sweat/i);
      expect(relic.effect, `${relic.id} stale Curse wording`).not.toMatch(/\bCurse\b/);
    }
    for (const item of roster.items) {
      expect(item.description, `${item.id} stale Heal Sweat`).not.toMatch(/\bHeal\b/);
    }
    for (const twist of roster.bossTwists) {
      expect(twist.summary, `${twist.id} stale Credibility`).not.toMatch(/Credibility/i);
      expect(twist.summary, `${twist.id} stale curse`).not.toMatch(/\bcurse\b/i);
    }
    for (const evt of roster.courthouseEvents) {
      for (const opt of evt.options) {
        expect(opt.description, `${evt.id}.${opt.id} stale clear Sweat`).not.toMatch(
          /\bclear (\d+|all) Sweat/i,
        );
      }
    }
  });
});
