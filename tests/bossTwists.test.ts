import { describe, expect, it } from 'vitest';
import { getBossTwistById, loadRosterData } from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import { dispatch } from '../src/engine/reducer';
import { createCombatState } from '../src/engine/state';
import type { BossTwistId } from '../src/types/trials';

const roster = loadRosterData();

function setupBoss(twistId: BossTwistId, overrides: Partial<ReturnType<typeof createCombatState>['state']> = {}) {
  const init = createCombatState(roster, {
    seed: 99,
    archetype: 'INVESTIGATOR',
    trialId: 'trial_03',
    deckCardIds: ['sho_01', 'inv_01', 'inv_03', 'sto_01'],
    relicIds: [],
    bossTwistId: twistId,
  });
  const base = {
    ...init.state,
    judgeRuleId: null,
    juryScore: 60, // target is 134 -> halfway is 67; playing sho_01 (+12 at Drama 60) hits 72
    drama: 40,
    contempt: 20,
    block: 8,
    evidenceStacks: 3,
    witnessCredibility: 20,
    hand: [{ instanceId: 'bt1', cardId: 'sho_01' }],
    ...overrides,
  };
  const initialDeckSize =
    base.drawPile.length + base.hand.length + base.discardPile.length + base.exhaustPile.length;
  return { base, initialDeckSize };
}

describe('Batch 1 — Randomized Halfway Boss Twists (7 twists)', () => {
  it('loads all 11 boss twists from ROSTER_DATA.json', () => {
    expect(roster.bossTwists).toHaveLength(11);
    expect(getBossTwistById(roster, 'twist_jury_walkout').name).toBe('Jury Walkout!');
    expect(() => getBossTwistById(roster, 'nope')).toThrow(/Unknown boss twist id/);
  });

  it('Gag Order resets Drama to 0 and adds +25 Contempt, firing only once', () => {
    const { base, initialDeckSize } = setupBoss('twist_gag_order');
    const r1 = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.bossTwistTriggered).toBe(true);
    expect(r1.state.drama).toBe(0);
    expect(r1.state.contempt).toBe(45); // 20 + 25
    expect(
      r1.events.some((e) => e.type === 'BOSS_TWIST_TRIGGERED' && e.twistId === 'twist_gag_order'),
    ).toBe(true);
    assertCombatInvariants(r1.state, initialDeckSize);

    // Second card must NOT trigger again
    const r2 = dispatch(
      { ...r1.state, hand: [{ instanceId: 'bt2', cardId: 'inv_01' }], energy: 3 },
      { type: 'PLAY_CARD', handIndex: 0 },
      roster,
    );
    expect(r2.events.some((e) => e.type === 'BOSS_TWIST_TRIGGERED')).toBe(false);
  });

  it('Surprise Rebuttal restores full Poise and adds +10 Max Poise', () => {
    const { base, initialDeckSize } = setupBoss('twist_surprise_witness', { witnessBroken: true });
    const r = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r.state.maxWitnessCredibility).toBe(base.maxWitnessCredibility + 10);
    expect(r.state.witnessCredibility).toBe(base.maxWitnessCredibility + 10);
    expect(r.state.witnessBroken).toBe(false);
    assertCombatInvariants(r.state, initialDeckSize);
  });

  it('Tabloid Leak adds +35 Drama and 1 Contempt Fine (sanctionsCount +1) conserving deck size', () => {
    const { base, initialDeckSize } = setupBoss('twist_media_leak');
    const r = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r.state.drama).toBe(95); // 40 + 20 (sho_01) + 35 (twist)
    expect(r.state.sanctionsCount).toBe(1);
    expect(r.state.discardPile.some((c) => c.cardId === 'snc_01')).toBe(true);
    assertCombatInvariants(r.state, initialDeckSize);
  });

  it('Motion to Strike increases Target Jury by +10% and halves Block universally (without wiping Evidence)', () => {
    const { base, initialDeckSize } = setupBoss('twist_recount_motion');
    const r = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r.state.evidenceStacks).toBe(3); // Evidence preserved!
    expect(r.state.block).toBe(4); // floor(8 / 2)
    expect(r.state.targetJuryScore).toBe(base.targetJuryScore + Math.round(base.targetJuryScore * 0.1));
    assertCombatInvariants(r.state, initialDeckSize);
  });

  it('Record Sealed redacts 1 card next hand and adds 1 Gag Notice to discard universally', () => {
    const { base, initialDeckSize } = setupBoss('twist_record_sealed');
    const r = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r.state.evidenceStacks).toBe(3); // Evidence preserved!
    expect(r.state.pendingRedactions).toBe(1);
    expect(r.state.discardPile.some((c) => c.cardId === 'snc_02')).toBe(true);
    assertCombatInvariants(r.state, initialDeckSize);
  });

  it('Hostile Bench clears Block, adds +30 Contempt, and grants +1 Energy', () => {
    const { base, initialDeckSize } = setupBoss('twist_hostile_bench', { energy: 2 });
    const r = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r.state.block).toBe(0);
    expect(r.state.contempt).toBe(50); // 20 + 30
    expect(r.state.energy).toBe(2); // 2 - 1 (sho_01) + 1 (twist)
    assertCombatInvariants(r.state, initialDeckSize);
  });

  it('Jury Walkout drops Jury by 10, adds +15 Contempt, and never re-triggers when crossing 50% again', () => {
    const { base, initialDeckSize } = setupBoss('twist_jury_walkout', {
      juryScore: 60, // target is 126 -> halfway is 63; sho_01 (+7 at Drama 60) hits 67 -> walkout -> 57
      contempt: 20,
    });
    const r = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r.state.bossTwistTriggered).toBe(true);
    expect(r.state.juryScore).toBe(57); // 60 + 7 (UNHINGED sho_01 at Drama 60) - 10 (walkout)
    expect(r.state.contempt).toBe(35); // 20 + 15 (walkout)
    assertCombatInvariants(r.state, initialDeckSize);

    // Pushing back over 50% does not re-trigger
    const r2 = dispatch(
      { ...r.state, hand: [{ instanceId: 'bt2', cardId: 'sho_01' }], energy: 3 },
      { type: 'PLAY_CARD', handIndex: 0 },
      roster,
    );
    expect(r2.events.some((e) => e.type === 'BOSS_TWIST_TRIGGERED')).toBe(false);
  });

  it('Emergency Recess heals 15 Witness Poise, resets Contempt to 0, and grants +6 Block', () => {
    const { base, initialDeckSize } = setupBoss('twist_emergency_recess', {
      contempt: 70,
      block: 4,
      witnessCredibility: 10,
      witnessBroken: true,
    });
    const r = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r.state.witnessCredibility).toBe(25);
    expect(r.state.witnessBroken).toBe(false);
    expect(r.state.contempt).toBe(0);
    expect(r.state.block).toBe(10); // 4 + 6
    assertCombatInvariants(r.state, initialDeckSize);
  });

  it('does not trigger when a single card reaches Victory immediately', () => {
    const { base } = setupBoss('twist_jury_walkout', { juryScore: 130 });
    const r = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r.state.phase).toBe('VICTORY');
    expect(r.events.some((e) => e.type === 'BOSS_TWIST_TRIGGERED')).toBe(false);
  });

  it('triggers both Supreme twists in one action when a single play jumps from <50% to >=75%', () => {
    const { base } = setupBoss('twist_gag_order', {
      targetJuryScore: 100,
      juryScore: 70, // crosses both 50% and 75% without immediately hitting 100
      drama: 40,
      bossTwistTriggered: false,
      bossTwist2Id: 'twist_hostile_bench',
      bossTwist2Name: 'Hostile Bench',
      bossTwist2Summary: 'Lose Block, +30 Contempt, +1 Energy.',
      bossTwist2Triggered: false,
      block: 10,
      energy: 2,
      contempt: 0,
      hand: [{ instanceId: 'j_big', cardId: 'inv_06' }], // +12 Jury -> 88 (<100)
    });
    const r = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r.state.bossTwistTriggered).toBe(true);
    expect(r.state.bossTwist2Triggered).toBe(true);
    const twistEvents = r.events.filter((e) => e.type === 'BOSS_TWIST_TRIGGERED');
    expect(twistEvents).toHaveLength(2);
    expect(twistEvents.map((e) => e.twistId)).toEqual(['twist_gag_order', 'twist_hostile_bench']);
    expect(r.state.drama).toBe(0);
    expect(r.state.block).toBe(0);
    expect(r.state.contempt).toBe(55); // 25 + 30
  });
});
