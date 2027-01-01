import { describe, expect, it } from 'vitest';
import {
  createEmptyCareerRecord,
  isSupremeUnlocked,
  parseCareerRecord,
  recordRunOutcome,
  serializeCareerRecord,
} from '../src/engine/career';
import { loadRosterData } from '../src/engine/dataLoader';
import { dispatch } from '../src/engine/reducer';
import { assertRunInvariants, createRunState, dispatchRun } from '../src/engine/run';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

describe('Batch 3B — Supreme Appeals (Nightmare Mode + Double Boss Twist)', () => {
  it('assigns two DISTINCT Boss Twists in SUPREME and scales Target Jury +10% & Poise +12%', () => {
    const std = createRunState(roster, { seed: 42, archetype: 'INVESTIGATOR', difficulty: 'STANDARD' });
    const sup = createRunState(roster, { seed: 42, archetype: 'INVESTIGATOR', difficulty: 'SUPREME' });

    const stdBoss = std.state.mapNodes.find((n) => n.id === 'node_b1')!;
    const supBoss = sup.state.mapNodes.find((n) => n.id === 'node_b1')!;
    expect(stdBoss.bossTwistId).toBeDefined();
    expect(stdBoss.bossTwist2Id).toBeUndefined();
    expect(supBoss.bossTwistId).toBeDefined();
    expect(supBoss.bossTwist2Id).toBeDefined();
    expect(supBoss.bossTwist2Id).not.toBe(supBoss.bossTwistId);

    const stdEntered = dispatchRun(std.state, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
    const supEntered = dispatchRun(sup.state, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
    expect(supEntered.state.activeCombat!.targetJuryScore).toBeGreaterThan(
      stdEntered.state.activeCombat!.targetJuryScore,
    );
    expect(supEntered.state.activeCombat!.maxWitnessCredibility).toBeGreaterThan(
      stdEntered.state.activeCombat!.maxWitnessCredibility,
    );
  });

  it('carries forward 65% Sweat on trial win in SUPREME (vs 55% Standard)', () => {
    const init = createRunState(roster, { seed: 500, archetype: 'STONEWALL', difficulty: 'SUPREME' });
    const entered = dispatchRun(init.state, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
    const nearWin = {
      ...entered.state,
      activeCombat: {
        ...entered.state.activeCombat!,
        sweat: 20,
        juryScore: entered.state.activeCombat!.targetJuryScore - 1,
        hand: [{ instanceId: 'sfin', cardId: 'sto_04' }],
        energy: 3,
      },
    };
    const won = dispatchRun(
      nearWin,
      { type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex: 0 } },
      roster,
    );
    expect(won.state.phase).toBe('DRAFT');
    expect(won.state.sweat).toBe(13); // Math.floor(20 * 0.65)
    assertRunInvariants(won.state);
  });

  it('fires 50% Boss Twist first and 75% Boss Twist second, never double-popping on one card', () => {
    const init = createCombatState(roster, {
      seed: 77,
      archetype: 'SHOWMAN',
      trialId: 'trial_03',
      deckCardIds: ['sho_01', 'sho_07'],
      relicIds: [],
      bossTwistId: 'twist_gag_order',
      bossTwist2Id: 'twist_jury_walkout',
    });
    const base = {
      ...init.state,
      judgeRuleId: null,
      targetJuryScore: 100,
      juryScore: 48,
      drama: 40,
      contempt: 0,
      hand: [{ instanceId: 'bt1', cardId: 'sho_07' }], // jumps straight past 75%!
      energy: 3,
    };

    // Single play jumping 48 -> >=75 triggers ONLY twist #1 first
    const r1 = dispatch(base, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.bossTwistTriggered).toBe(true);
    expect(r1.state.bossTwist2Triggered).toBe(false);
    expect(r1.events.filter((e) => e.type === 'BOSS_TWIST_TRIGGERED')).toHaveLength(1);
    expect(r1.state.drama).toBe(0); // Gag Order applied

    // Next play while >=75% and <100% triggers twist #2
    const nextArmed = {
      ...r1.state,
      juryScore: 76,
      contempt: 0,
      energy: 3,
      hand: [{ instanceId: 'bt2', cardId: 'sho_01' }],
    };
    const r2 = dispatch(nextArmed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.bossTwist2Triggered).toBe(true);
    expect(r2.events.some((e) => e.type === 'BOSS_TWIST_TRIGGERED' && e.twistId === 'twist_jury_walkout')).toBe(true);
    expect(r2.state.contempt).toBe(15); // Jury Walkout applied
  });

  it('skips 75% twist if a single hit wins the trial (100% Jury)', () => {
    const init = createCombatState(roster, {
      seed: 88,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_03',
      deckCardIds: ['sho_01'],
      relicIds: [],
      bossTwistId: 'twist_gag_order',
      bossTwist2Id: 'twist_jury_walkout',
    });
    const armed = {
      ...init.state,
      judgeRuleId: null,
      targetJuryScore: 100,
      juryScore: 95,
      bossTwistTriggered: true,
      hand: [{ instanceId: 'win1', cardId: 'sho_01' }],
      energy: 3,
    };
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.phase).toBe('VICTORY');
    expect(res.state.bossTwist2Triggered).toBe(false);
  });

  it('unlocks Supreme Appeals per archetype after beating Act II and persists supremeWins', () => {
    let rec = createEmptyCareerRecord();
    expect(isSupremeUnlocked(rec, 'INVESTIGATOR')).toBe(false);
    expect(isSupremeUnlocked(rec, 'SHOWMAN')).toBe(false);

    // Act I clear alone does not unlock Supreme Appeals (requires Act II clear per Spec 01)
    const act1Win = {
      ...createRunState(roster, { seed: 1, archetype: 'INVESTIGATOR', difficulty: 'STANDARD' }).state,
      act: 1 as const,
      phase: 'RUN_VICTORY' as const,
      trialsWon: 5,
      totalTurns: 20,
    };
    rec = recordRunOutcome(rec, act1Win, 900).record;
    expect(isSupremeUnlocked(rec, 'INVESTIGATOR')).toBe(false);

    const stdWin = {
      ...createRunState(roster, { seed: 1, archetype: 'INVESTIGATOR', difficulty: 'STANDARD' }).state,
      act: 2 as const,
      phase: 'RUN_VICTORY' as const,
      trialsWon: 8,
      totalTurns: 32,
    };
    rec = recordRunOutcome(rec, stdWin, 1000).record;
    expect(isSupremeUnlocked(rec, 'INVESTIGATOR')).toBe(true);
    expect(isSupremeUnlocked(rec, 'SHOWMAN')).toBe(false);

    const supWin = {
      ...createRunState(roster, { seed: 2, archetype: 'INVESTIGATOR', difficulty: 'SUPREME' }).state,
      act: 2 as const,
      phase: 'RUN_VICTORY' as const,
      trialsWon: 8,
      totalTurns: 36,
    };
    rec = recordRunOutcome(rec, supWin, 2000).record;
    expect(rec.byArchetype.INVESTIGATOR.supremeWins).toBe(1);
    expect(rec.byArchetype.INVESTIGATOR.bestSupremeTurns).toBe(36);
    expect(rec.recentRuns[0]?.difficulty).toBe('SUPREME');

    const roundTripped = parseCareerRecord(serializeCareerRecord(rec));
    expect(roundTripped).toEqual(rec);
  });
});
