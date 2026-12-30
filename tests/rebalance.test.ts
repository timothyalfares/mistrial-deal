import { describe, expect, it } from 'vitest';
import { GOTCHA_JURY_PER_EVIDENCE } from '../src/engine/combatMath';
import { getCardById, loadRosterData } from '../src/engine/dataLoader';
import { dispatch } from '../src/engine/reducer';
import { createRunState, dispatchRun } from '../src/engine/run';
import { createCombatState, drawCardsPure } from '../src/engine/state';

const roster = loadRosterData();

describe('Playtest rebalance rules', () => {
  it('gives every archetype an 8 COM / 1 UNC / 1 RAR starter deck with 1 randomized Neutral Common and no Emergency Sidebar', () => {
    for (const arch of roster.archetypes) {
      const starter = roster.starterDecks[arch];
      expect(starter.cardIds).toHaveLength(9);
      expect(starter.randomNeutralCommons).toBe(1);
      expect(starter.cardIds).not.toContain('neu_07');
      const fixedRarities = starter.cardIds.map((id) => {
        const card = getCardById(roster, id);
        return 'rarity' in card ? card.rarity : undefined;
      });
      expect(fixedRarities.filter((r) => r === 'COMMON')).toHaveLength(7);
      expect(fixedRarities.filter((r) => r === 'UNCOMMON')).toHaveLength(1);
      expect(fixedRarities.filter((r) => r === 'RARE')).toHaveLength(1);
      expect(starter.cardIds.map((id) => getCardById(roster, id).cost).filter((c) => c === 0)).toHaveLength(0);

      const seenExtras = new Set<string>();
      for (let seed = 1; seed <= 25; seed++) {
        const run = createRunState(roster, { seed, archetype: arch }).state;
        expect(run.deckCardIds).toHaveLength(10);
        expect(run.deckCardIds).not.toContain('neu_07');
        const extras = run.deckCardIds.slice(9);
        expect(extras).toHaveLength(1);
        for (const extraId of extras) {
          const card = getCardById(roster, extraId);
          expect('archetype' in card && card.archetype === 'NEUTRAL').toBe(true);
          expect(card.cost).toBe(1);
          expect('rarity' in card && card.rarity === 'COMMON').toBe(true);
          if (arch === 'CHAOS_GREMLIN') {
            expect(extraId).not.toBe('neu_02');
          }
          seenExtras.add(extraId);
        }
        const rarities = run.deckCardIds.map((id) => {
          const card = getCardById(roster, id);
          return 'rarity' in card ? card.rarity : undefined;
        });
        expect(rarities.filter((r) => r === 'COMMON')).toHaveLength(8);
        expect(rarities.filter((r) => r === 'UNCOMMON')).toHaveLength(1);
        expect(rarities.filter((r) => r === 'RARE')).toHaveLength(1);
      }
      expect(seenExtras.size).toBeGreaterThan(1);
    }
  });

  it('keeps all 0-cost cards at UNCOMMON rarity or higher', () => {
    const zeroCost = roster.cards.filter((c) => c.cost === 0);
    expect(zeroCost.length).toBeGreaterThan(0);
    for (const card of zeroCost) {
      expect(card.rarity).not.toBe('COMMON');
    }
  });

  it('prices GOTCHA: Contradiction (inv_06) at 2 Energy with no energy refund', () => {
    const inv06 = getCardById(roster, 'inv_06');
    expect(inv06.cost).toBe(2);
    expect(inv06.effects.refundEnergyOnGotcha).toBeUndefined();
  });

  it('keeps GOTCHA! scaling at +2 Jury/Evidence while starter Investigator cards deal standalone Jury', () => {
    expect(GOTCHA_JURY_PER_EVIDENCE).toBe(2);
    expect(getCardById(roster, 'inv_01').effects.jury).toBeGreaterThanOrEqual(6);
    expect(getCardById(roster, 'inv_03').effects.jury).toBeGreaterThanOrEqual(2);
    expect(getCardById(roster, 'inv_05').effects.jury).toBeGreaterThanOrEqual(3);
  });

  it('supports borrow-energy + nextTurnEnergyPenalty and exhaust on Borrow Time (neu_08)', () => {
    const init = createCombatState(roster, {
      seed: 12,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['neu_08'],
      relicIds: [],
    });
    const armed = {
      ...init.state,
      energy: 3,
      maxEnergy: 3,
      block: 100,
      hand: [{ instanceId: 'bt_1', cardId: 'neu_08' }],
      drawPile: [],
      discardPile: [],
      exhaustPile: [],
    };
    const played = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(played.state.energy).toBe(4);
    expect(played.state.nextTurnEnergyPenalty).toBe(1);
    expect(played.state.exhaustPile.map((c) => c.cardId)).toEqual(['neu_08']);

    const nextTurn = dispatch(played.state, { type: 'END_TURN' }, roster);
    expect(nextTurn.state.energy).toBe(2);
    expect(nextTurn.state.nextTurnEnergyPenalty).toBe(0);
  });

  it('offers organic draft mixes of same-archetype + NEUTRAL cards with lower rare odds', () => {
    let neutralSlotTotal = 0;
    let totalSlots = 0;
    let rareSlots = 0;
    const patterns = new Set<string>();
    for (let seed = 1; seed <= 160; seed++) {
      const init = createRunState(roster, { seed, archetype: 'SHOWMAN' });
      const entered = dispatchRun(init.state, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
      const nearWin = {
        ...entered.state,
        activeCombat: {
          ...entered.state.activeCombat!,
          juryScore: entered.state.activeCombat!.targetJuryScore - 1,
          hand: [{ instanceId: 'w1', cardId: 'sho_01' }],
          energy: 3,
        },
      };
      const won = dispatchRun(
        nearWin,
        { type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex: 0 } },
        roster,
      );
      let archCount = 0;
      let neuCount = 0;
      for (const id of won.state.draftOffer) {
        const card = getCardById(roster, id);
        totalSlots++;
        if ('rarity' in card && card.rarity === 'RARE') rareSlots++;
        if ('archetype' in card && card.archetype === 'NEUTRAL') {
          neuCount++;
          neutralSlotTotal++;
        } else {
          archCount++;
        }
        expect('archetype' in card && (card.archetype === 'SHOWMAN' || card.archetype === 'NEUTRAL')).toBe(true);
      }
      patterns.add(`${archCount}A+${neuCount}N`);
    }
    const neutralRate = neutralSlotTotal / totalSlots;
    const rareRate = rareSlots / totalSlots;
    expect(patterns.size).toBeGreaterThanOrEqual(2);
    expect(neutralRate).toBeGreaterThan(0.28);
    expect(neutralRate).toBeLessThan(0.54);
    expect(rareRate).toBeLessThan(0.16);
  });

  it('resolves Showman Drama Cash-Out (Take a Bow, Closing Fireworks, Commercial Break) and Encore! with preview parity', () => {
    const init = createCombatState(roster, {
      seed: 42,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      deckCardIds: ['sho_06', 'sho_07', 'sho_08', 'sho_09'],
      relicIds: [],
    });

    // Encore! at TOTAL CIRCUS refunds 1 Energy and grants +10 bonus Jury (x1.5)
    const encoreState = {
      ...init.state,
      drama: 100,
      energy: 2,
      hand: [{ instanceId: 'e1', cardId: 'sho_09' }],
      judgeRuleId: null,
    };
    const encoreRes = dispatch(encoreState, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(encoreRes.state.energy).toBe(2); // 2 - 1 + 1 refund
    expect(encoreRes.state.drama).toBe(100);
    // base 5 + 10 (Circus bonus) + 4 (Showman tier bonus) = 19 * 1.5 = 28
    expect(encoreRes.state.juryScore).toBe(28);

    // Take a Bow at 100 Drama: floor(100 * 0.10) = +10 Block, resets Drama to 0
    const bowState = {
      ...init.state,
      drama: 100,
      energy: 2,
      block: 0,
      hand: [{ instanceId: 'b1', cardId: 'sho_06' }],
      judgeRuleId: null,
    };
    const bowRes = dispatch(bowState, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(bowRes.state.block).toBe(10);
    expect(bowRes.state.drama).toBe(0);

    // Closing Fireworks at 100 Drama: (10 + 16 + 4 Showman tier) * 1.5 = 45 Jury, then resets Drama to 0
    const fwState = {
      ...init.state,
      drama: 100,
      energy: 2,
      juryScore: 0,
      hand: [{ instanceId: 'f1', cardId: 'sho_07' }],
      judgeRuleId: null,
    };
    const fwRes = dispatch(fwState, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(fwRes.state.juryScore).toBe(45);
    expect(fwRes.state.drama).toBe(0);

    // Commercial Break at 100 Drama: cools floor(100 * 0.07) = 7 Sweat, draws 1, resets Drama to 0
    const cbState = {
      ...init.state,
      drama: 100,
      sweat: 12,
      energy: 2,
      hand: [{ instanceId: 'c1', cardId: 'sho_08' }],
      drawPile: [{ instanceId: 'd1', cardId: 'sho_01' }],
      judgeRuleId: null,
    };
    const cbRes = dispatch(cbState, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(cbRes.state.sweat).toBe(5);
    expect(cbRes.state.hand).toHaveLength(1);
    expect(cbRes.state.drama).toBe(0);
  });

  it('caps GOTCHA! payoff cards at max 2 per run in draft offers', () => {
    for (let seed = 100; seed < 140; seed++) {
      const init = createRunState(roster, { seed, archetype: 'INVESTIGATOR' });
      const withTwoGotchas = {
        ...init.state,
        deckCardIds: [...init.state.deckCardIds, 'inv_07'],
      };
      const entered = dispatchRun(withTwoGotchas, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
      const nearWin = {
        ...entered.state,
        activeCombat: {
          ...entered.state.activeCombat!,
          juryScore: entered.state.activeCombat!.targetJuryScore - 1,
          hand: [{ instanceId: 'w1', cardId: 'inv_01' }],
          energy: 3,
        },
      };
      const won = dispatchRun(
        nearWin,
        { type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex: 0 } },
        roster,
      );
      expect(won.state.draftOffer).toHaveLength(3);
      for (const cardId of won.state.draftOffer) {
        const card = getCardById(roster, cardId);
        expect('isGotchaPayoff' in card && card.isGotchaPayoff === true).toBe(false);
      }
    }
  });

  it('reshuffles discardPile without repeating the exact prior sequence', () => {
    const discardIds = ['inv_01', 'inv_03', 'inv_05', 'inv_06', 'sto_01', 'sto_03'];
    for (let seed = 1; seed <= 50; seed++) {
      const init = createCombatState(roster, {
        seed,
        archetype: 'INVESTIGATOR',
        trialId: 'trial_01',
        deckCardIds: discardIds,
        relicIds: [],
      });
      const armed = {
        ...init.state,
        hand: [],
        drawPile: [],
        discardPile: discardIds.map((cardId, i) => ({ instanceId: `d_${i}`, cardId })),
      };
      const drawn = drawCardsPure(armed, 4);
      const popped = drawn.hand.map((c) => c.cardId);
      const sameAsHead = popped.every((id, i) => id === discardIds[i]);
      const sameAsTail = popped.every((id, i) => id === discardIds[discardIds.length - 1 - i]);
      expect(sameAsHead).toBe(false);
      expect(sameAsTail).toBe(false);
      expect(drawn.discardPile).toHaveLength(0);
      expect(drawn.drawPile).toHaveLength(2);
    }
  });
});
