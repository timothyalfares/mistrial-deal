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

  let guard = 0;
  while (state.phase !== 'RUN_VICTORY' && state.phase !== 'RUN_DEFEAT' && guard < 160) {
    guard += 1;
    if (state.phase === 'MAP') {
      const choices = getSelectableNodeIds(state);
      expect(choices.length).toBeGreaterThan(0);
      const chosenId = branch === 'LEFT' ? choices[0]! : choices[choices.length - 1]!;
      state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: chosenId }, roster).state;
    } else if (state.phase === 'COMBAT') {
      state = playActiveCombat(state);
    } else if (state.phase === 'DRAFT') {
      if (state.draftRelicOffer !== null) {
        state = dispatchRun(state, { type: 'CLAIM_DRAFT_RELIC' }, roster).state;
        expect(state.draftRelicOffer).toBeNull();
      }
      if (state.draftItemOffer !== null) {
        state = dispatchRun(state, { type: 'SKIP_DRAFT_ITEM' }, roster).state;
      }
      if (branch === 'LEFT' && state.draftOffer[0]) {
        state = dispatchRun(state, { type: 'PICK_DRAFT_CARD', cardId: state.draftOffer[0] }, roster).state;
      } else {
        state = dispatchRun(state, { type: 'SKIP_DRAFT' }, roster).state;
      }
    } else if (state.phase === 'INTER_ACT') {
      state = dispatchRun(state, { type: 'SKIP_BOSS_RELIC' }, roster).state;
    } else if (state.phase === 'EVENT') {
      if (state.eventResult?.itemOfferId) {
        state = dispatchRun(state, { type: 'RESOLVE_EVENT_ITEM', replaceSlotIndex: null }, roster).state;
      } else if (state.eventResult) {
        state = dispatchRun(state, { type: 'DISMISS_EVENT_RESULT' }, roster).state;
      } else if (state.purgeMode) {
        state = dispatchRun(state, { type: 'PURGE_CARD', deckIndex: 0 }, roster).state;
      } else if (state.upgradeMode) {
        state = dispatchRun(state, { type: 'UPGRADE_CARD', deckIndex: 0 }, roster).state;
      } else if (state.eventOptions[0]) {
        state = dispatchRun(state, { type: 'CHOOSE_EVENT_OPTION', optionId: state.eventOptions[0].id }, roster).state;
      } else {
        state = dispatchRun(state, { type: 'SKIP_EVENT' }, roster).state;
      }
    }
    assertRunInvariants(state);
  }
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

  it('rolls decoupled judges, witnesses & continuous Markov DAG across seeds (1,000-seed fuzz test)', () => {
    const docketSignatures = new Set<string>();
    let sameTypeEdges = 0;
    let alternatingEdges = 0;
    let sawSingleNodeRow = false;
    let sawFourNodeRow = false;
    for (let seed = 1; seed <= 1000; seed++) {
      const difficulty = seed % 2 === 0 ? 'SUPREME' : 'STANDARD';
      const { state } = createRunState(roster, { seed, archetype: 'INVESTIGATOR', difficulty });
      const nodeMap = new Map(state.mapNodes.map((n) => [n.id, n]));

      // Every node reachable from node_m1 and terminates at node_b1 with zero dead-ends
      const visited = new Set<string>();
      const queue = ['node_m1'];
      while (queue.length > 0) {
        const id = queue.shift()!;
        if (visited.has(id)) continue;
        visited.add(id);
        const node = nodeMap.get(id);
        expect(node).toBeDefined();
        if (node!.id !== 'node_b1') {
          expect(node!.nextIds.length).toBeGreaterThan(0);
        }
        for (const nxt of node!.nextIds) {
          expect(nodeMap.has(nxt)).toBe(true);
          queue.push(nxt);
        }
      }
      expect(visited.size).toBe(state.mapNodes.length);
      expect(visited.has('node_b1')).toBe(true);

      // Non-crossing edges check between consecutive rows + web row count guardrails (1–4)
      for (let r = 1; r <= 6; r++) {
        const rowNodes = state.mapNodes.filter((n) => n.row === r).sort((a, b) => (a.col ?? 0) - (b.col ?? 0));
        expect(rowNodes.length).toBeGreaterThanOrEqual(1);
        expect(rowNodes.length).toBeLessThanOrEqual(4);
        if (rowNodes.length === 1) sawSingleNodeRow = true;
        if (rowNodes.length === 4) sawFourNodeRow = true;
        // Zero duplicate sibling witnesses inside the same vertical column
        const rowWitnessIds = rowNodes
          .filter((n) => n.kind === 'TRIAL' && n.witnessId)
          .map((n) => n.witnessId!);
        expect(new Set(rowWitnessIds).size).toBe(rowWitnessIds.length);
        if (r < 6) {
          const edges: Array<[number, number]> = [];
          for (const a of rowNodes) {
            for (const bid of a.nextIds) {
              const b = nodeMap.get(bid)!;
              edges.push([a.col ?? 0, b.col ?? 0]);
              if ((a.kind === 'TRIAL') === (b.kind === 'TRIAL')) sameTypeEdges++;
              else alternatingEdges++;
            }
          }
          for (let i = 0; i < edges.length; i++) {
            for (let j = i + 1; j < edges.length; j++) {
              const [a1, b1] = edges[i]!;
              const [a2, b2] = edges[j]!;
              expect((a1 < a2 && b1 > b2) || (a1 > a2 && b1 < b2)).toBe(false);
            }
          }
        }
      }

      // Guaranteed content across the continuous web
      expect(state.mapNodes.some((n) => n.row >= 1 && n.row <= 6 && n.kind === 'TRIAL')).toBe(true);
      expect(state.mapNodes.some((n) => n.isElite === true)).toBe(true);
      expect(state.mapNodes.some((n) => n.kind === 'RECESS' || n.kind === 'PURGE')).toBe(true);

      // Zero repeat witnesses along ANY connected path (a ->+ b) from Start to Boss
      for (const a of state.mapNodes) {
        if (a.kind !== 'TRIAL' || !a.witnessId) continue;
        const seen = new Set<string>();
        const stack = [...a.nextIds];
        while (stack.length > 0) {
          const bid = stack.pop()!;
          if (seen.has(bid)) continue;
          seen.add(bid);
          const b = nodeMap.get(bid)!;
          if (b.kind === 'TRIAL' && b.witnessId) {
            expect(b.witnessId).not.toBe(a.witnessId);
          }
          for (const nxt of b.nextIds) stack.push(nxt);
        }
      }

      if (seed <= 30) {
        docketSignatures.add(
          state.mapNodes
            .map((n) => `${n.row}.${n.col ?? 0}:${n.kind}:${n.isElite ? 'E' : ''}`)
            .join('|'),
        );
      }
    }
    expect(docketSignatures.size).toBeGreaterThanOrEqual(15);
    expect(sawSingleNodeRow).toBe(true);
    expect(sawFourNodeRow).toBe(true);
    // Parent-aware Markov weighting keeps alternating edges well above same-type edges
    expect(alternatingEdges).toBeGreaterThan(sameTypeEdges * 1.5);

    // Selecting trial node propagates rolled witness, judge, jury profile, juror seats & trait
    const init = createRunState(roster, { seed: 12345, archetype: 'STONEWALL' });
    const m1 = init.state.mapNodes.find((n) => n.id === 'node_m1');
    const entered = dispatchRun(init.state, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster);
    expect(entered.state.activeCombat?.witnessId).toBe(m1?.witnessId);
    expect(entered.state.activeCombat?.witnessName).toBe(m1?.witnessName);
    expect(entered.state.activeCombat?.witnessIntents.length).toBeGreaterThan(0);
    expect(entered.state.activeCombat?.judgeRuleId).toBe(m1?.judgeRuleId);
    expect(entered.state.activeCombat?.judgeName).toBe(m1?.judgeName);
    expect(entered.state.activeCombat?.judgeRuleSummary).toBe(m1?.judgeRuleSummary);
    expect(entered.state.activeCombat?.juryProfileId).toBe(
      FEATURES.juryProfiles ? m1?.juryProfileId : null,
    );
    expect(entered.state.activeCombat?.juryProfileName).toBe(
      FEATURES.juryProfiles ? m1?.juryProfileName : null,
    );
    if (!FEATURES.juryProfiles) {
      expect(init.state.mapNodes.every((n) => n.juryProfileId === undefined)).toBe(true);
    }
    expect(entered.state.activeCombat?.jurorSeats.map((s) => s.typeId)).toEqual(
      FEATURES.jurorSeatPerks ? m1?.jurorSeatIds : [],
    );
    expect(entered.state.activeCombat?.witnessTraitId).toBe(
      FEATURES.witnessTraits ? m1?.witnessTraitId : null,
    );
    expect(entered.state.activeCombat?.witnessTraitName).toBe(
      FEATURES.witnessTraits ? m1?.witnessTraitName : null,
    );
    if (!FEATURES.witnessTraits) {
      expect(init.state.mapNodes.every((n) => n.witnessTraitId === undefined)).toBe(true);
      expect(init.state.mapNodes.every((n) => n.trackMutator !== 'DOUBLE_QUIRK')).toBe(true);
    }
    expect(entered.state.activeCombat?.maxWitnessCredibility).toBe(
      Math.round(18 * (m1?.witnessMaxMultiplier ?? 1)),
    );
    expect(entered.state.activeCombat?.targetJuryScore).toBe(
      Math.round(58 * (m1?.juryTargetMultiplier ?? 1)),
    );
    // Boss node always rolls a halfway Boss Twist and propagates it to combat
    const b1 = init.state.mapNodes.find((n) => n.id === 'node_b1');
    expect(b1?.bossTwistId).toBeDefined();
    const preBoss = init.state.mapNodes.find((n) => n.nextIds.includes('node_b1'))!;
    const bossReady = {
      ...init.state,
      currentNodeId: preBoss.id,
      completedNodeIds: ['node_m1', 'node_f1', preBoss.id],
    };
    const enteredBoss = dispatchRun(bossReady, { type: 'SELECT_NODE', nodeId: 'node_b1' }, roster);
    expect(enteredBoss.state.activeCombat?.bossTwistId).toBe(b1?.bossTwistId);
  });

  it('carries over 55% Sweat (45% cool-off) after trial wins and offers Take a Recess to clear it', () => {
    const init = createRunState(roster, { seed: 555, archetype: 'INVESTIGATOR' });
    expect(init.state.sweat).toBe(0);

    const stopId = init.state.mapNodes.find((n) => n.id === 'node_m1')!.nextIds[0]!;
    const nextAfterStop = init.state.mapNodes.find((n) => n.id === stopId)!.nextIds[0]!;
    const forcedMap = init.state.mapNodes.map((n) => {
      if (n.id === stopId) {
        return { ...n, kind: 'RELIC_CACHE' as const, label: 'Evidence Locker' };
      }
      if (n.id === nextAfterStop) {
        return { ...n, kind: 'TRIAL' as const, trialId: 'trial_01' };
      }
      return n;
    });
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
      { type: 'SELECT_NODE', nodeId: stopId },
      roster,
    );
    expect(cleanLocker.state.eventOptions.some((o) => o.id === 'take_recess')).toBe(false);

    // Win Trial 1 while sitting at 24 Sweat -> cools 45% to 13 Sweat (55% carry-over)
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
    expect(won.state.sweat).toBe(13);
    assertRunInvariants(won.state);

    // Skip draft, visit Evidence Locker -> Take a Recess clears all 13 Sweat
    const backToMap = dispatchRun(won.state, { type: 'SKIP_DRAFT' }, roster);
    const locker = dispatchRun(backToMap.state, { type: 'SELECT_NODE', nodeId: stopId }, roster);
    expect(locker.state.eventOptions.some((o) => o.id === 'take_recess')).toBe(true);

    const rested = dispatchRun(
      locker.state,
      { type: 'CHOOSE_EVENT_OPTION', optionId: 'take_recess' },
      roster,
    );
    expect(rested.state.sweat).toBe(0);
    expect(rested.state.phase).toBe('MAP');

    // Entering next trial without resting carries the Sweat straight into combat
    const skippedRest = dispatchRun(locker.state, { type: 'SKIP_EVENT' }, roster);
    const trial2 = dispatchRun(skippedRest.state, { type: 'SELECT_NODE', nodeId: nextAfterStop }, roster);
    expect(trial2.state.activeCombat?.sweat).toBe(13);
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

  it('unseals adjacent stops on node entry and applies Case Heat to the Final Boss', () => {
    const base = createRunState(roster, { seed: 42, archetype: 'INVESTIGATOR' }).state;
    expect(base.caseHeat).toBe(0);

    // Find a seed where a Row 1 node connects directly to a Sealed Row 2 node
    let sealedState = base;
    let entryId = '';
    let sealedTargetId = '';
    for (let seed = 1; seed <= 40; seed++) {
      const candidate = createRunState(roster, { seed, archetype: 'INVESTIGATOR' }).state;
      const sealedRow2 = candidate.mapNodes.find((n) => n.row === 2 && n.isSealedStop);
      if (!sealedRow2) continue;
      const parent = candidate.mapNodes.find(
        (n) => n.row === 1 && n.nextIds.includes(sealedRow2.id),
      );
      if (parent) {
        sealedState = candidate;
        entryId = parent.id;
        sealedTargetId = sealedRow2.id;
        break;
      }
    }
    expect(entryId).not.toBe('');
    const afterM1 = { ...sealedState, currentNodeId: 'node_m1', completedNodeIds: ['node_m1'] };
    const entered = dispatchRun(afterM1, { type: 'SELECT_NODE', nodeId: entryId }, roster).state;
    const unsealedTarget = entered.mapNodes.find((n) => n.id === sealedTargetId);
    expect(unsealedTarget?.isSealedStop).toBe(false);

    // Boss responds to positive (+15 Drama/Heat) and negative (+8% Jury/Heat) Case Heat
    const preBoss = base.mapNodes.find((n) => n.nextIds.includes('node_b1'))!;
    const bossHot = dispatchRun(
      { ...base, caseHeat: 2, currentNodeId: preBoss.id, completedNodeIds: ['node_m1', preBoss.id] },
      { type: 'SELECT_NODE', nodeId: 'node_b1' },
      roster,
    ).state;
    const bossCold = dispatchRun(
      { ...base, caseHeat: -1, currentNodeId: preBoss.id, completedNodeIds: ['node_m1', preBoss.id] },
      { type: 'SELECT_NODE', nodeId: 'node_b1' },
      roster,
    ).state;
    if (FEATURES.caseHeat) {
      expect(bossHot.activeCombat!.drama).toBeGreaterThanOrEqual(30);
      expect(bossCold.activeCombat!.targetJuryScore).toBeGreaterThan(
        bossHot.activeCombat!.targetJuryScore,
      );
    } else {
      expect(bossCold.activeCombat!.targetJuryScore).toBe(
        bossHot.activeCombat!.targetJuryScore,
      );
    }
  });

  it('randomizes Docket stops across seeds and always guarantees a Relic stop in Leg 1/2 pools', () => {
    const signatures = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const { state } = createRunState(roster, { seed, archetype: 'INVESTIGATOR' });
      const stops = state.mapNodes.filter((n) => n.kind !== 'TRIAL');
      expect(stops.length).toBeGreaterThanOrEqual(5);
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
        const stopId = init.mapNodes.find((n) => n.id === 'node_m1')!.nextIds[0]!;
        const afterM1 = {
          ...init,
          mapNodes: init.mapNodes.map((n) =>
            n.id === stopId ? { ...n, kind: 'RELIC_CACHE' as const, label: 'Evidence Locker' } : n,
          ),
          currentNodeId: 'node_m1',
          completedNodeIds: ['node_m1'],
        };
        const stop = dispatchRun(afterM1, { type: 'SELECT_NODE', nodeId: stopId }, roster).state;
        for (const opt of stop.eventOptions) {
          if (!opt.relicId) continue;
          const relic = roster.relics.find((r) => r.id === opt.relicId);
          expect(relic).toBeDefined();
          expect(relic?.archetype === undefined || relic?.archetype === archetype).toBe(true);
        }
      }
    }
  });

  it('never rolls Tabloid Regulars for non-Showman defenders and avoids duplicate witnesses within a tier when supply allows', () => {
    for (const archetype of roster.archetypes) {
      for (let seed = 1; seed <= 40; seed++) {
        const init = createRunState(roster, { seed, archetype }).state;
        const trials = init.mapNodes.filter((n) => n.kind === 'TRIAL');
        if (archetype !== 'SHOWMAN') {
          expect(trials.some((t) => t.juryProfileId === 'jury_tabloid')).toBe(false);
        }
        for (const tier of ['MISDEMEANOR', 'FELONY'] as const) {
          const tierWitnessPoolSize = roster.witnesses.filter((w) => w.tier === tier).length;
          const tierTrials = trials.filter((t) => {
            const w = roster.witnesses.find((entry) => entry.id === t.witnessId);
            return w?.tier === tier;
          });
          if (tierTrials.length <= tierWitnessPoolSize) {
            const ids = tierTrials.map((t) => t.witnessId);
            expect(new Set(ids).size).toBe(ids.length);
          }
        }
      }
    }
  });
});
