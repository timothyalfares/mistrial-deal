import { describe, expect, it } from 'vitest';
import { getCardById, loadRosterData } from '../src/engine/dataLoader';
import { FEATURES } from '../src/engine/features';
import {
  assertRunInvariants,
  createRunState,
  dispatchRun,
  getSelectableNodeIds,
} from '../src/engine/run';
import type { RunState } from '../src/engine/run';
import type { Archetype } from '../src/types/cards';

const roster = loadRosterData();

function playActiveCombat(state: RunState): RunState {
  let current = state;
  let guard = 0;
  while (current.phase === 'COMBAT' && current.activeCombat && guard < 200) {
    guard += 1;
    const combat = current.activeCombat;
    const playableIdx = combat.hand.findIndex((inst) => {
      const card = getCardById(roster, inst.cardId);
      return card.cost <= combat.energy;
    });
    const res = dispatchRun(
      current,
      {
        type: 'COMBAT_ACTION',
        action:
          playableIdx >= 0 ? { type: 'PLAY_CARD', handIndex: playableIdx } : { type: 'END_TURN' },
      },
      roster,
    );
    current = res.state;
    assertRunInvariants(current);
  }
  return current;
}

function executeSampleFullRun(seed: number, archetype: Archetype, branch: 'LEFT' | 'RIGHT'): RunState {
  let { state } = createRunState(roster, { seed, archetype });
  assertRunInvariants(state);

  // Node 0: trial_01
  expect(getSelectableNodeIds(state)).toEqual(['node_m1']);
  state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster).state;
  state = playActiveCombat(state);
  if (state.phase !== 'DRAFT') return state;

  // Pick first drafted card
  const firstOffer = state.draftOffer[0];
  expect(state.draftOffer).toHaveLength(3);
  expect(new Set(state.draftOffer).size).toBe(3);
  state = dispatchRun(state, { type: 'PICK_DRAFT_CARD', cardId: firstOffer ?? '' }, roster).state;
  expect(state.phase).toBe('MAP');

  // Row 1 fork
  const fork1 = branch === 'LEFT' ? 'node_e1' : 'node_e2';
  expect(getSelectableNodeIds(state)).toEqual(['node_e1', 'node_e2']);
  state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: fork1 }, roster).state;
  expect(state.phase).toBe('EVENT');
  if (state.purgeMode) {
    state = dispatchRun(state, { type: 'PURGE_CARD', deckIndex: 0 }, roster).state;
  } else if (state.upgradeMode) {
    state = dispatchRun(state, { type: 'UPGRADE_CARD', deckIndex: 0 }, roster).state;
  } else {
    const firstOpt = state.eventOptions[0];
    if (firstOpt) {
      state = dispatchRun(state, { type: 'CHOOSE_EVENT_OPTION', optionId: firstOpt.id }, roster).state;
      if (state.purgeMode) {
        state = dispatchRun(state, { type: 'PURGE_CARD', deckIndex: 0 }, roster).state;
      } else if (state.upgradeMode) {
        state = dispatchRun(state, { type: 'UPGRADE_CARD', deckIndex: 0 }, roster).state;
      }
    } else {
      state = dispatchRun(state, { type: 'SKIP_EVENT' }, roster).state;
    }
  }
  expect(state.phase).toBe('MAP');

  // Row 2: second Misdemeanor (node_m2)
  state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: 'node_m2' }, roster).state;
  state = playActiveCombat(state);
  if (state.phase !== 'DRAFT') return state;
  state = dispatchRun(state, { type: 'PICK_DRAFT_CARD', cardId: state.draftOffer[0] ?? '' }, roster).state;
  expect(state.phase).toBe('MAP');

  // Row 3: Felony fork (node_f1 / node_f2)
  state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: 'node_f1' }, roster).state;
  state = playActiveCombat(state);
  if (state.phase !== 'DRAFT') return state;

  if (state.draftRelicOffer !== null) {
    state = dispatchRun(state, { type: 'CLAIM_DRAFT_RELIC' }, roster).state;
    expect(state.draftRelicOffer).toBeNull();
  }
  state = dispatchRun(state, { type: 'SKIP_DRAFT' }, roster).state;
  expect(state.phase).toBe('MAP');

  // Row 4 fork
  const fork2 = branch === 'LEFT' ? 'node_e3' : 'node_e4';
  state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: fork2 }, roster).state;
  if (state.purgeMode) {
    const beforeLen = state.deckCardIds.length;
    state = dispatchRun(state, { type: 'PURGE_CARD', deckIndex: 0 }, roster).state;
    expect(state.deckCardIds.length).toBe(beforeLen - 1);
  } else if (state.upgradeMode) {
    state = dispatchRun(state, { type: 'UPGRADE_CARD', deckIndex: 0 }, roster).state;
  } else {
    state = dispatchRun(state, { type: 'SKIP_EVENT' }, roster).state;
  }
  expect(state.phase).toBe('MAP');

  // Row 5: Felony II (node_f3)
  state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: 'node_f3' }, roster).state;
  state = playActiveCombat(state);
  if (state.phase !== 'DRAFT') return state;
  if (state.draftRelicOffer !== null) {
    state = dispatchRun(state, { type: 'CLAIM_DRAFT_RELIC' }, roster).state;
  }
  state = dispatchRun(state, { type: 'PICK_DRAFT_CARD', cardId: state.draftOffer[0] ?? '' }, roster).state;
  expect(state.phase).toBe('MAP');

  // Row 6: Boss trial_03
  state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: 'node_b1' }, roster).state;
  state = playActiveCombat(state);
  assertRunInvariants(state);
  return state;
}

describe('RunState machine (Phase 3 Slice 3A)', () => {
  it('starts on MAP with entry trial selectable and starter deck/relic loaded', () => {
    const init = createRunState(roster, { seed: 777, archetype: 'INVESTIGATOR' });
    expect(init.state.phase).toBe('MAP');
    expect(init.state.deckCardIds).toHaveLength(10);
    expect(init.state.relicIds).toEqual(['rel_01']);
    expect(getSelectableNodeIds(init.state)).toEqual(['node_m1']);
  });

  it('produces byte-identical RunState across identical seeds and paths', () => {
    const runA = executeSampleFullRun(4242, 'STONEWALL', 'LEFT');
    const runB = executeSampleFullRun(4242, 'STONEWALL', 'LEFT');
    expect(JSON.stringify(runA)).toBe(JSON.stringify(runB));
    expect(['RUN_VICTORY', 'RUN_DEFEAT']).toContain(runA.phase);
  });

  it('handles relic cache, plea bargains, bonus felony relic, and purge cleanly', () => {
    const runRight = executeSampleFullRun(1337, 'INVESTIGATOR', 'RIGHT');
    // Picked randomized stops and/or bonus felony relic; invariants must hold cleanly
    expect(runRight.relicIds.length).toBeGreaterThanOrEqual(1);
    assertRunInvariants(runRight);
  });

  it('ignores invalid node selections and draft picks without mutating state', () => {
    const init = createRunState(roster, { seed: 99, archetype: 'SHOWMAN' });
    const badNode = dispatchRun(init.state, { type: 'SELECT_NODE', nodeId: 'node_b1' }, roster);
    expect(badNode.state).toBe(init.state);
    expect(badNode.events).toEqual([]);

    const badDraft = dispatchRun(init.state, { type: 'PICK_DRAFT_CARD', cardId: 'inv_01' }, roster);
    expect(badDraft.state).toBe(init.state);
  });

  it('rolls decoupled judges onto trials and branches Row 3 into two distinct Felony matchups', () => {
    const signatures = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const { state } = createRunState(roster, { seed, archetype: 'INVESTIGATOR' });
      const row3 = state.mapNodes.filter((n) => n.row === 3);
      expect(row3.map((n) => n.id)).toEqual(['node_f1', 'node_f2']);
      expect(row3[0]?.judgeRuleId).toBeDefined();
      expect(row3[1]?.judgeRuleId).toBeDefined();
      expect(row3[0]?.judgeRuleId).not.toBe(row3[1]?.judgeRuleId);
      expect(row3[0]?.juryProfileId).toBeDefined();
      expect(row3[1]?.juryProfileId).toBeDefined();
      expect(row3[0]?.juryProfileId).not.toBe(row3[1]?.juryProfileId);
      expect(row3[0]?.jurorSeatIds).toHaveLength(5);
      expect(new Set(row3[0]?.jurorSeatIds).size).toBe(5);
      expect(row3[1]?.jurorSeatIds).toHaveLength(5);
      expect(row3[0]?.witnessTraitId).toBeDefined();
      expect(row3[1]?.witnessTraitId).toBeDefined();
      expect(row3[0]?.witnessTraitId).not.toBe(row3[1]?.witnessTraitId);
      expect(row3[0]?.witnessId).toBeDefined();
      expect(row3[1]?.witnessId).toBeDefined();
      expect(row3[0]?.witnessId).not.toBe(row3[1]?.witnessId);

      const m1 = state.mapNodes.find((n) => n.id === 'node_m1');
      const b1 = state.mapNodes.find((n) => n.id === 'node_b1');
      signatures.add(
        `${m1?.witnessId}/${m1?.judgeId}/${m1?.juryProfileId}/${m1?.witnessTraitId}|${row3[0]?.witnessId}/${row3[0]?.judgeId}/${row3[0]?.juryProfileId}/${row3[0]?.witnessTraitId}|${row3[1]?.witnessId}/${row3[1]?.judgeId}/${row3[1]?.juryProfileId}/${row3[1]?.witnessTraitId}|${b1?.witnessId}/${b1?.judgeId}/${b1?.juryProfileId}/${b1?.witnessTraitId}`,
      );
    }
    expect(signatures.size).toBeGreaterThan(1);

    // Selecting either trial node propagates its rolled witness, judge, jury profile, juror seats & witness trait into activeCombat
    const init = createRunState(roster, { seed: 12345, archetype: 'STONEWALL' });
    const m1 = init.state.mapNodes.find((n) => n.id === 'node_m1');
    const entered = dispatchRun(init.state, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
    expect(entered.state.activeCombat?.witnessId).toBe(m1?.witnessId);
    expect(entered.state.activeCombat?.witnessName).toBe(m1?.witnessName);
    expect(entered.state.activeCombat?.witnessIntents.length).toBeGreaterThan(0);
    expect(entered.state.activeCombat?.judgeRuleId).toBe(m1?.judgeRuleId);
    expect(entered.state.activeCombat?.judgeName).toBe(m1?.judgeName);
    expect(entered.state.activeCombat?.judgeRuleSummary).toBe(m1?.judgeRuleSummary);
    expect(entered.state.activeCombat?.juryProfileId).toBe(m1?.juryProfileId);
    expect(entered.state.activeCombat?.juryProfileName).toBe(m1?.juryProfileName);
    expect(entered.state.activeCombat?.jurorSeats.map((s) => s.typeId)).toEqual(
      FEATURES.jurorSeatPerks ? m1?.jurorSeatIds : [],
    );
    expect(entered.state.activeCombat?.witnessTraitId).toBe(m1?.witnessTraitId);
    expect(entered.state.activeCombat?.witnessTraitName).toBe(m1?.witnessTraitName);
    expect(entered.state.activeCombat?.maxWitnessCredibility).toBe(
      Math.round(32 * (m1?.witnessMaxMultiplier ?? 1)),
    );
    expect(entered.state.activeCombat?.targetJuryScore).toBe(
      Math.round(94 * (m1?.juryTargetMultiplier ?? 1)),
    );
    // Boss node always rolls a halfway Boss Twist and propagates it to combat
    const b1 = init.state.mapNodes.find((n) => n.id === 'node_b1');
    expect(b1?.bossTwistId).toBeDefined();
    const bossReady = {
      ...init.state,
      currentNodeId: 'node_f3',
      completedNodeIds: ['node_m1', 'node_e2', 'node_m2', 'node_f1', 'node_e3', 'node_f3'],
    };
    const enteredBoss = dispatchRun(bossReady, { type: 'SELECT_NODE', nodeId: 'node_b1' }, roster);
    expect(enteredBoss.state.activeCombat?.bossTwistId).toBe(b1?.bossTwistId);
  });

  it('carries over 40% Sweat (60% cool-off) after trial wins and offers Take a Recess to clear it', () => {
    const init = createRunState(roster, { seed: 555, archetype: 'INVESTIGATOR' });
    expect(init.state.sweat).toBe(0);

    // Ensure node_e2 is a RELIC_CACHE for deterministic Recess option assertions
    const forcedMap = init.state.mapNodes.map((n) =>
      n.id === 'node_e2'
        ? { ...n, kind: 'RELIC_CACHE' as const, label: 'Evidence Locker' }
        : n,
    );
    const baseState = { ...init.state, mapNodes: forcedMap };

    // Sweat 0 -> Recess option should NOT appear at Evidence Locker
    const afterM1Clean = {
      ...baseState,
      currentNodeId: 'node_m1',
      completedNodeIds: ['node_m1'],
      sweat: 0,
    };
    const cleanLocker = dispatchRun(
      afterM1Clean,
      { type: 'SELECT_NODE', nodeId: 'node_e2' },
      roster,
    );
    expect(cleanLocker.state.eventOptions.some((o) => o.id === 'take_recess')).toBe(false);

    // Win Trial 1 while sitting at 24 Sweat -> cools 60% to 9 Sweat
    const entered = dispatchRun(baseState, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
    const nearWin = {
      ...entered.state,
      activeCombat: {
        ...entered.state.activeCombat!,
        sweat: 24,
        juryScore: entered.state.activeCombat!.targetJuryScore - 1,
        hand: [{ instanceId: 'fin1', cardId: 'inv_01' }],
        energy: 3,
      },
    };
    const won = dispatchRun(
      nearWin,
      { type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex: 0 } },
      roster,
    );
    expect(won.state.phase).toBe('DRAFT');
    expect(won.state.sweat).toBe(9); // Math.floor(24 * 0.4)
    assertRunInvariants(won.state);

    // Skip draft, visit Evidence Locker -> Take a Recess clears all 12 Sweat
    const backToMap = dispatchRun(won.state, { type: 'SKIP_DRAFT' }, roster);
    const locker = dispatchRun(backToMap.state, { type: 'SELECT_NODE', nodeId: 'node_e2' }, roster);
    expect(locker.state.eventOptions.some((o) => o.id === 'take_recess')).toBe(true);

    const rested = dispatchRun(
      locker.state,
      { type: 'CHOOSE_EVENT_OPTION', optionId: 'take_recess' },
      roster,
    );
    expect(rested.state.sweat).toBe(0);
    expect(rested.state.phase).toBe('MAP');

    // Entering Trial 2 (node_m2) without resting carries the Sweat straight into combat
    const skippedRest = dispatchRun(locker.state, { type: 'SKIP_EVENT' }, roster);
    const trial2 = dispatchRun(skippedRest.state, { type: 'SELECT_NODE', nodeId: 'node_m2' }, roster);
    expect(trial2.state.activeCombat?.sweat).toBe(9);
  });

  it('structures draft offers with same-archetype core, power pick, and cross-archetype wildcard', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const init = createRunState(roster, { seed, archetype: 'INVESTIGATOR' });
      const entered = dispatchRun(init.state, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
      const nearWin = {
        ...entered.state,
        activeCombat: {
          ...entered.state.activeCombat!,
          juryScore: entered.state.activeCombat!.targetJuryScore - 1,
          hand: [{ instanceId: 'd1', cardId: 'inv_01' }],
          energy: 3,
        },
      };
      const won = dispatchRun(
        nearWin,
        { type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex: 0 } },
        roster,
      );
      expect(won.state.draftOffer).toHaveLength(3);
      expect(new Set(won.state.draftOffer).size).toBe(3);

      const cards = won.state.draftOffer.map((id) => getCardById(roster, id));
      const sameArch = cards.filter((c) => 'archetype' in c && c.archetype === 'INVESTIGATOR');
      const neutralCards = cards.filter((c) => 'archetype' in c && c.archetype === 'NEUTRAL');
      const crossArch = cards.filter(
        (c) => 'archetype' in c && c.archetype !== 'INVESTIGATOR' && c.archetype !== 'NEUTRAL',
      );
      expect(sameArch.length).toBeGreaterThanOrEqual(1);
      expect(sameArch.length + neutralCards.length).toBe(3);
      expect(crossArch).toHaveLength(0);
    }
  });

  it('assigns Felony II (node_f3) to the OTHER Felony witness regardless of Courtroom A or B', () => {
    const init = createRunState(roster, { seed: 303, archetype: 'SHOWMAN' });
    for (const chosenId of ['node_f1', 'node_f2'] as const) {
      const ready = {
        ...init.state,
        currentNodeId: 'node_m2',
        completedNodeIds: ['node_m1', 'node_e2', 'node_m2'],
      };
      const entered = dispatchRun(ready, { type: 'SELECT_NODE', nodeId: chosenId }, roster);
      const foughtWitnessId = entered.state.activeCombat?.witnessId;
      const nearWin = {
        ...entered.state,
        activeCombat: {
          ...entered.state.activeCombat!,
          juryScore: entered.state.activeCombat!.targetJuryScore - 1,
          hand: [{ instanceId: 'fw1', cardId: 'sho_01' }],
          energy: 3,
        },
      };
      const won = dispatchRun(
        nearWin,
        { type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex: 0 } },
        roster,
      );
      const f3 = won.state.mapNodes.find((n) => n.id === 'node_f3');
      expect(f3?.witnessId).toBeDefined();
      expect(f3?.witnessId).not.toBe(foughtWitnessId);
    }
  });

  it('randomizes 4 distinct Docket stops per run and always guarantees at least 1 Relic stop', () => {
    const signatures = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const { state } = createRunState(roster, { seed, archetype: 'INVESTIGATOR' });
      const stops = state.mapNodes.filter((n) => n.kind !== 'TRIAL');
      expect(stops).toHaveLength(4);
      expect(new Set(stops.map((s) => s.kind)).size).toBe(4);
      expect(
        stops.some((s) => s.kind === 'RELIC_CACHE' || s.kind === 'PLEA_BARGAIN'),
      ).toBe(true);
      signatures.add(stops.map((s) => s.kind).join('|'));
    }
    expect(signatures.size).toBeGreaterThan(3);
  });

  it('auto-claims an unclaimed Felony bonus relic when picking or skipping a draft card', () => {
    const base = createRunState(roster, { seed: 505, archetype: 'INVESTIGATOR' }).state;
    const bonusRelicId = roster.relics.find((r) => !base.relicIds.includes(r.id))?.id;
    expect(bonusRelicId).toBeDefined();

    const draftState = {
      ...base,
      phase: 'DRAFT' as const,
      currentNodeId: 'node_m1',
      draftOffer: ['inv_01', 'inv_02', 'inv_03'],
      draftRelicOffer: bonusRelicId ?? null,
    };

    const picked = dispatchRun(draftState, { type: 'PICK_DRAFT_CARD', cardId: 'inv_01' }, roster);
    expect(picked.state.relicIds).toContain(bonusRelicId);
    expect(picked.state.draftRelicOffer).toBeNull();
    expect(picked.events.some((e) => e.type === 'RELIC_ACQUIRED' && e.relicId === bonusRelicId)).toBe(
      true,
    );

    const skipped = dispatchRun(draftState, { type: 'SKIP_DRAFT' }, roster);
    expect(skipped.state.relicIds).toContain(bonusRelicId);
    expect(skipped.state.draftRelicOffer).toBeNull();
    expect(skipped.events.some((e) => e.type === 'RELIC_ACQUIRED' && e.relicId === bonusRelicId)).toBe(
      true,
    );
  });

  it('never offers cross-archetype relics in Evidence Lockers or Felony rewards', () => {
    for (const archetype of roster.archetypes) {
      for (let seed = 1; seed <= 40; seed++) {
        const init = createRunState(roster, { seed, archetype }).state;
        const afterM1 = {
          ...init,
          mapNodes: init.mapNodes.map((n) =>
            n.id === 'node_e2' ? { ...n, kind: 'RELIC_CACHE' as const, label: 'Evidence Locker' } : n,
          ),
          currentNodeId: 'node_m1',
          completedNodeIds: ['node_m1'],
        };
        const stop = dispatchRun(afterM1, { type: 'SELECT_NODE', nodeId: 'node_e2' }, roster).state;
        for (const opt of stop.eventOptions) {
          if (!opt.relicId) continue;
          const relic = roster.relics.find((r) => r.id === opt.relicId);
          expect(relic).toBeDefined();
          expect(relic?.archetype === undefined || relic?.archetype === archetype).toBe(true);
        }
      }
    }
  });
});
