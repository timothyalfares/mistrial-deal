import { describe, expect, it } from 'vitest';
import { GOTCHA_JURY_PER_EVIDENCE } from '../src/engine/combatMath';
import { getCardById, loadRosterData } from '../src/engine/dataLoader';
import { dispatch } from '../src/engine/reducer';
import { createRunState, dispatchRun } from '../src/engine/run';
import { createCombatState, drawCardsPure } from '../src/engine/state';
import { formatCardEffects } from '../src/ui/formatCard';

const roster = loadRosterData();

describe('Playtest rebalance rules', () => {
  it('gives every archetype a simple 10-card COMMON starter deck with strictly 3 unique cards and 0 random Neutrals', () => {
    for (const arch of roster.archetypes) {
      const starter = roster.starterDecks[arch];
      expect(starter.cardIds).toHaveLength(10);
      expect(starter.randomNeutralCommons ?? 0).toBe(0);
      expect(new Set(starter.cardIds).size).toBe(3);
      expect(starter.cardIds).not.toContain('neu_07');
      for (const id of starter.cardIds) {
        const card = getCardById(roster, id);
        expect('rarity' in card && card.rarity === 'COMMON').toBe(true);
        expect(card.cost).toBe(1);
      }

      const run = createRunState(roster, { seed: 7, archetype: arch }).state;
      expect(run.deckCardIds).toEqual(starter.cardIds);
    }
  });

  it('keeps all 0-cost cards at UNCOMMON rarity or higher', () => {
    const zeroCost = roster.cards.filter((c) => c.cost === 0);
    expect(zeroCost.length).toBeGreaterThan(0);
    for (const card of zeroCost) {
      expect(card.rarity).not.toBe('COMMON');
    }
  });

  it('keeps card wording friendly across all 58 cards and sanctions (no programmer math symbols)', () => {
    for (const card of [...roster.cards, ...roster.sanctionCards]) {
      const lines = formatCardEffects(card);
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect(line).not.toMatch(/≤|→|-=|\bBlk\b|\bEv\.|\bWall:|\bHold:/);
      }
    }
  });

  it('prices GOTCHA: Contradiction (inv_06) at 1 Energy with no energy refund', () => {
    const inv06 = getCardById(roster, 'inv_06');
    expect(inv06.cost).toBe(1);
    expect(inv06.effects.refundEnergyOnGotcha).toBeUndefined();
  });

  it('keeps GOTCHA! scaling at +2 Jury/Evidence while starter Exhibit A deals standalone Jury', () => {
    expect(GOTCHA_JURY_PER_EVIDENCE).toBe(2);
    expect(getCardById(roster, 'inv_01').effects.jury).toBeGreaterThanOrEqual(5);
    expect(getCardById(roster, 'inv_03').effects.block).toBeGreaterThanOrEqual(6);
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

    // Encore! at TOTAL CIRCUS refunds 1 Energy and grants +8 bonus Jury (x1.5)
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
    // base 4 + 8 (Circus bonus) + 3 (Showman tier bonus) = 15 * 1.5 = 22
    expect(encoreRes.state.juryScore).toBe(22);

    // Take a Bow at 100 Drama: flat +7 Block, resets Drama to 0
    const bowState = {
      ...init.state,
      drama: 100,
      energy: 2,
      block: 0,
      hand: [{ instanceId: 'b1', cardId: 'sho_06' }],
      judgeRuleId: null,
    };
    const bowRes = dispatch(bowState, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(bowRes.state.block).toBe(7);
    expect(bowRes.state.drama).toBe(0);

    // Closing Fireworks at 100 Drama: (7 + 20 + 3 Showman tier) * 1.5 = 45 Jury, then resets Drama to 0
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

    // Commercial Break at 100 Drama: cools floor(100 * 0.1) = 10 Sweat, draws 1, resets Drama to 0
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
    expect(cbRes.state.sweat).toBe(2);
    expect(cbRes.state.hand).toHaveLength(1);
    expect(cbRes.state.drama).toBe(0);
  });

  it('caps GOTCHA! payoff cards at max 4 per run in draft offers', () => {
    for (let seed = 100; seed < 140; seed++) {
      const init = createRunState(roster, { seed, archetype: 'INVESTIGATOR' });
      const withFourGotchas = {
        ...init.state,
        deckCardIds: [...init.state.deckCardIds, 'inv_07', 'inv_09'],
      };
      const entered = dispatchRun(withFourGotchas, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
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
