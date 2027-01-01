import { describe, expect, it } from 'vitest';
import { loadRosterData } from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import { dispatch } from '../src/engine/reducer';
import type { CombatState } from '../src/engine/state';
import { createCombatState, getDramaTier } from '../src/engine/state';

const roster = loadRosterData();

function setupCombat(overrides: Partial<CombatState> & { handIds?: string[] } = {}): CombatState {
  const { handIds, ...stateOverrides } = overrides;
  const init = createCombatState(roster, {
    seed: 1,
    archetype: stateOverrides.archetype ?? 'INVESTIGATOR',
    trialId: stateOverrides.trialId ?? 'trial_01',
    deckCardIds: handIds ?? ['inv_01'],
    relicIds: stateOverrides.relicIds ?? [],
  });

  const hand = (handIds ?? ['inv_01']).map((cardId, idx) => ({
    instanceId: `t_${idx + 1}`,
    cardId,
  }));

  return {
    ...init.state,
    hand,
    drawPile: [],
    discardPile: [],
    exhaustPile: [],
    nextInstanceSeq: hand.length + 1,
    evidenceStacks: 0,
    drama: 0,
    contempt: 0,
    block: 0,
    sweat: 0,
    juryScore: 0,
    energy: 5,
    maxEnergy: 5,
    sanctionsCount: 0,
    relicIds: [],
    ...stateOverrides,
  };
}

describe('Core combat mechanics', () => {
  it('draws 4 cards per turn by default (Turn 1 and Turn 2)', () => {
    const init = createCombatState(roster, {
      seed: 55,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      relicIds: [],
    });
    expect(init.state.hand).toHaveLength(4);
    const turn2 = dispatch(init.state, { type: 'END_TURN' }, roster);
    expect(turn2.state.hand).toHaveLength(4);
  });

  it('computes all 5 Drama tiers accurately', () => {
    expect(getDramaTier(0)).toBe('ORDERLY');
    expect(getDramaTier(24)).toBe('ORDERLY');
    expect(getDramaTier(25)).toBe('HEATED');
    expect(getDramaTier(49)).toBe('HEATED');
    expect(getDramaTier(50)).toBe('UNHINGED');
    expect(getDramaTier(74)).toBe('UNHINGED');
    expect(getDramaTier(75)).toBe('EXPLOSIVE');
    expect(getDramaTier(99)).toBe('EXPLOSIVE');
    expect(getDramaTier(100)).toBe('TOTAL_CIRCUS');
  });

  it('triggers TOTAL_CIRCUS at Drama 100, amplifies Jury & Sweat by +50%, and cools -5 at end of turn', () => {
    const start = setupCombat({
      archetype: 'SHOWMAN',
      drama: 80,
      handIds: ['sho_01'], // jury 6, drama 20 -> hits 100 TOTAL_CIRCUS
    });
    const played = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(played.state.drama).toBe(100);
    const sho01 = roster.cards.find((c) => c.id === 'sho_01');
    const baseJury = sho01?.effects.jury ?? 0;
    // Showman tier bonus at 100 is +3 -> rawJury = baseJury + 3 -> floor(rawJury * 1.5)
    expect(played.state.juryScore).toBe(Math.floor((baseJury + 3) * 1.5));
    expect(played.events.some((e) => e.type === 'TOTAL_CIRCUS_TRIGGERED')).toBe(true);

    const ended = dispatch(played.state, { type: 'END_TURN' }, roster);
    const baseSweat = roster.trials[0]?.intents[0]?.sweat ?? 0;
    expect(ended.state.sweat).toBe(Math.ceil(baseSweat * 1.5));
    // Natural cooldown: 100 - 5 = 95
    expect(ended.state.drama).toBe(95);
  });

  it('cracks Witness at 0 Nerve (+8 Jury, halves next Sweat attack, then recovers)', () => {
    const start = setupCombat({
      witnessCredibility: 10,
      maxWitnessCredibility: 18,
      handIds: ['inv_05'], // witness -10, evidence 2
    });
    const played = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(played.state.witnessCredibility).toBe(0);
    expect(played.state.witnessBroken).toBe(true);
    expect(played.state.juryScore).toBe(8); // +8 crack bonus
    expect(played.events.some((e) => e.type === 'WITNESS_CRACKED')).toBe(true);

    const ended = dispatch(played.state, { type: 'END_TURN' }, roster);
    const baseSweat = roster.trials[0]?.intents[0]?.sweat ?? 0;
    expect(ended.state.sweat).toBe(Math.floor(baseSweat * 0.5));
    expect(ended.state.witnessBroken).toBe(false);
    expect(ended.state.witnessCredibility).toBe(18);
    expect(ended.events.some((e) => e.type === 'WITNESS_RECOVERED')).toBe(true);
  });

  it('GOTCHA! consumes all Evidence stacks only when preEvidence > 0', () => {
    // Without evidence: no GOTCHA!
    const noEv = setupCombat({
      evidenceStacks: 0,
      energy: 2,
      handIds: ['inv_06'], // cost 1, jury 4, isGotchaPayoff
    });
    const resNoEv = dispatch(noEv, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resNoEv.state.juryScore).toBe(4);
    expect(resNoEv.state.energy).toBe(1);
    expect(resNoEv.events.some((e) => e.type === 'GOTCHA_TRIGGERED')).toBe(false);

    // With 3 evidence: consumes all 3 -> +6 bonus Jury (no energy refund)
    const withEv = setupCombat({
      evidenceStacks: 3,
      energy: 2,
      handIds: ['inv_06'],
    });
    const resWithEv = dispatch(withEv, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resWithEv.state.evidenceStacks).toBe(0);
    expect(resWithEv.state.juryScore).toBe(10); // 4 + 3*2
    expect(resWithEv.state.energy).toBe(1); // 2 - 1
    expect(resWithEv.events.some((e) => e.type === 'GOTCHA_TRIGGERED')).toBe(true);
  });

  it('Subpoena Surprise (inv_09) does NOT trigger GOTCHA! from 0 Evidence, and grants Block + draws 2 on GOTCHA!', () => {
    const start = setupCombat({
      evidenceStacks: 0,
      handIds: ['inv_09'], // cost 1, block 5, drawOnGotcha 2
    });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.events.some((e) => e.type === 'GOTCHA_TRIGGERED')).toBe(false);
    expect(res.state.evidenceStacks).toBe(0);
    expect(res.state.block).toBe(5);
    expect(res.state.juryScore).toBe(0);

    const withEv = setupCombat({
      evidenceStacks: 2,
      handIds: ['inv_09'],
      drawPile: [
        { instanceId: 'd1', cardId: 'inv_01' },
        { instanceId: 'd2', cardId: 'inv_03' },
      ],
    });
    const resEv = dispatch(withEv, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(resEv.events.some((e) => e.type === 'GOTCHA_TRIGGERED')).toBe(true);
    expect(resEv.state.block).toBe(5);
    expect(resEv.state.juryScore).toBe(4); // 2*2
    expect(resEv.state.hand).toHaveLength(2);
  });

  it('GOTCHA: Smoking Gun (inv_07) pays +4 Jury per Evidence (2x multiplier)', () => {
    const start = setupCombat({
      evidenceStacks: 4,
      energy: 2,
      handIds: ['inv_07'], // cost 2, jury 10, gotchaJuryPerEvidence 4
    });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.events.some((e) => e.type === 'GOTCHA_TRIGGERED')).toBe(true);
    expect(res.state.evidenceStacks).toBe(0);
    expect(res.state.juryScore).toBe(26); // 10 + 4*4
  });

  it('Contempt >= 100 resets cleanly to 0, increments sanctionsCount, and adds snc_01 to discard', () => {
    const start = setupCombat({
      archetype: 'CHAOS_GREMLIN',
      contempt: 80,
      handIds: ['cha_01'], // contempt 30 -> 110 -> resets to 0
    });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.contempt).toBe(0);
    expect(res.state.sanctionsCount).toBe(1);
    expect(res.state.discardPile.some((c) => c.cardId === 'snc_01')).toBe(true);
    expect(res.events.some((e) => e.type === 'SANCTION_ISSUED')).toBe(true);
    assertCombatInvariants(res.state, 1);
  });

  it('Contempt Fine (snc_01) stings +3 unblocked Sweat when unplayed, or exhausts when played', () => {
    const baseSweat = roster.trials[0]?.intents[0]?.sweat ?? 0;
    const unplayed = setupCombat({
      block: baseSweat + 3,
      sweat: 0,
      handIds: ['snc_01'],
    });
    const endRes = dispatch(unplayed, { type: 'END_TURN' }, roster);
    expect(endRes.state.sweat).toBe(3); // unblocked sting; enemy attack fully blocked
    expect(endRes.events.some((e) => e.type === 'UNPLAYED_SANCTION_STING')).toBe(true);

    const played = setupCombat({
      energy: 1,
      sweat: 0,
      handIds: ['snc_01'],
    });
    const playRes = dispatch(played, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(playRes.state.sweat).toBe(2);
    expect(playRes.state.exhaustPile.some((c) => c.cardId === 'snc_01')).toBe(true);
  });

  it('Burn the Docket (cha_09) refunds 1 Energy if sanctioned anytime this trial', () => {
    const start = setupCombat({
      energy: 2,
      sanctionsCount: 1,
      contempt: 0,
      handIds: ['cha_09'], // cost 2, jury 10, contempt 45, refundEnergyIfSanctioned 1
    });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.energy).toBe(1); // 2 - 2 + 1
    expect(res.state.juryScore).toBe(10);
    expect(res.state.contempt).toBe(45);
  });

  it('Stonewall Stare (sto_09) converts current Block (after gaining its Block) into Jury score', () => {
    const sto09 = roster.cards.find((c) => c.id === 'sto_09');
    const cardBlock = sto09?.effects.block ?? 0;
    const expectedBlock = 5 + cardBlock;
    const start = setupCombat({
      archetype: 'STONEWALL',
      block: 5,
      handIds: ['sto_09'],
    });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.block).toBe(expectedBlock);
    const ratio = sto09?.effects.juryFromBlockRatio ?? 0;
    expect(res.state.juryScore).toBe(Math.floor(expectedBlock * ratio));
  });

  it('Stonewall revamp supports multiplyBlock, retainBlock, conditional wall bonuses, and block cash-out', () => {
    // Bury in Paperwork (sto_07): +5 Block then ×2 Block
    const buryStart = setupCombat({
      archetype: 'STONEWALL',
      block: 7,
      energy: 2,
      handIds: ['sto_07'],
    });
    const buryRes = dispatch(buryStart, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(buryRes.state.block).toBe(24); // (7 + 5) * 2
    expect(buryRes.state.exhaustPile.some((c) => c.cardId === 'sto_07')).toBe(true);

    // Motion to Delay (sto_03): +12 Block, retain ALL unused Block into next turn
    const delayStart = setupCombat({
      archetype: 'STONEWALL',
      block: 10,
      energy: 2,
      handIds: ['sto_03'],
    });
    const afterDelay = dispatch(delayStart, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(afterDelay.state.block).toBe(22);
    expect(afterDelay.state.retainAllBlockThisTurn).toBe(true);
    const nextTurn = dispatch(afterDelay.state, { type: 'END_TURN' }, roster);
    // Trial 1 first intent is 8 Sweat -> 22 - 8 = 14 retained!
    expect(nextTurn.state.block).toBe(14);
    expect(nextTurn.state.retainAllBlockThisTurn).toBe(false);

    // Request Sidebar (sto_02): +6 Block, retain up to 5 unused Block
    const sidebarStart = setupCombat({
      archetype: 'STONEWALL',
      block: 15,
      energy: 1,
      handIds: ['sto_02'],
    });
    const afterSidebar = dispatch(sidebarStart, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    const sidebarNext = dispatch(afterSidebar.state, { type: 'END_TURN' }, roster);
    // 21 - 8 = 13 unused -> capped to 5
    expect(sidebarNext.state.block).toBe(5);

    // Procedural Trap (sto_08): +4 Block, spend all Block -> break Nerve equal to Block (1×)
    const trapStart = setupCombat({
      archetype: 'STONEWALL',
      block: 10,
      witnessCredibility: 30,
      energy: 1,
      handIds: ['sto_08'],
    });
    const trapRes = dispatch(trapStart, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(trapRes.state.block).toBe(0);
    expect(trapRes.state.witnessCredibility).toBe(30 - 14); // 30 - 14 = 16
    expect(trapRes.state.juryScore).toBe(0);

    // Hearsay! (sto_05): 0E attack with Block >= 6 Jury bonus (+5)
    const hearsayNo = dispatch(
      setupCombat({ archetype: 'STONEWALL', block: 0, energy: 0, handIds: ['sto_05'] }),
      { type: 'PLAY_CARD', handIndex: 0 },
      roster,
    );
    expect(hearsayNo.state.juryScore).toBe(0);
    const hearsayYes = dispatch(
      setupCombat({ archetype: 'STONEWALL', block: 6, energy: 0, handIds: ['sto_05'] }),
      { type: 'PLAY_CARD', handIndex: 0 },
      roster,
    );
    expect(hearsayYes.state.block).toBe(6);
    expect(hearsayYes.state.juryScore).toBe(5);
  });

  it('Victory takes precedence over Defeat on simultaneous threshold hit', () => {
    const start = setupCombat({
      juryScore: 54,
      targetJuryScore: 55,
      sweat: 40,
      maxSweat: 40,
      handIds: ['sho_01'], // jury +10 -> 64 while already at maxSweat 40
    });
    const res = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.phase).toBe('VICTORY');
    expect(res.events.some((e) => e.type === 'TRIAL_WON')).toBe(true);
    expect(res.events.some((e) => e.type === 'TRIAL_LOST')).toBe(false);
  });
});
