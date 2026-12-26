import { describe, expect, it } from 'vitest';
import {
  getCardById,
  getInstanceCardDef,
  loadRosterData,
  upgradeCardDefinition,
} from '../src/engine/dataLoader';
import { previewCardOutcome } from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import { assertRunInvariants, createRunState, dispatchRun } from '../src/engine/run';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

describe('Batch 3 — Card Upgrades (Notarize +)', () => {
  it('upgrades Jury, Block, Witness, Evidence, Drama, and scaling cards deterministically', () => {
    const exhibitPlus = upgradeCardDefinition(getCardById(roster, 'inv_01'));
    expect(exhibitPlus.name).toBe('Exhibit A+');
    expect(exhibitPlus.effects.jury).toBe(6); // 3 -> 6

    const objPlus = upgradeCardDefinition(getCardById(roster, 'sto_01'));
    expect(objPlus.name).toBe('Objection!+');
    expect(objPlus.effects.block).toBe(9); // 6 -> 9

    const leadPlus = upgradeCardDefinition(getCardById(roster, 'inv_05'));
    expect(leadPlus.name).toBe('Lead the Witness+');
    expect(leadPlus.effects.witness).toBe(-8); // -5 -> -8

    const paperPlus = upgradeCardDefinition(getCardById(roster, 'inv_02'));
    expect(paperPlus.name).toBe('Paper Trail+');
    expect(paperPlus.effects.evidence).toBe(2); // 1 -> 2

    const pausePlus = upgradeCardDefinition(getCardById(roster, 'sho_02'));
    expect(pausePlus.name).toBe('Dramatic Pause+');
    expect(pausePlus.effects.drama).toBe(25); // 15 -> 25

    const sanctionScalePlus = upgradeCardDefinition(getCardById(roster, 'cha_03'));
    expect(sanctionScalePlus.name).toBe('Weaponize Sanction+');
    expect(sanctionScalePlus.effects.juryPerSanction).toBe(9); // 6 -> 9

    // Sanction curses cannot be upgraded
    const fine = getCardById(roster, 'snc_01');
    expect(upgradeCardDefinition(fine)).toBe(fine);
  });

  it('plays upgraded CardInstance effects accurately and matches preview', () => {
    const init = createCombatState(roster, {
      seed: 90,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_01'],
      upgradedDeckIndices: [0],
      relicIds: [],
    });
    const inst = init.state.hand[0]!;
    expect(inst.upgraded).toBe(true);

    const card = getInstanceCardDef(roster, inst);
    expect(card.name).toBe('Exhibit A+');

    const armed = { ...init.state, judgeRuleId: null };
    const preview = previewCardOutcome(armed, card);
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.juryScore).toBe(6);
    expect(preview.finalJury).toBe(6);
  });

  it('supports Notarizing at stops, preserves indices across purge, and carries upgrades into combat', () => {
    const init = createRunState(roster, { seed: 77, archetype: 'INVESTIGATOR' });
    const afterM1 = {
      ...init.state,
      mapNodes: init.state.mapNodes.map((n) =>
        n.id === 'node_e2' ? { ...n, kind: 'RELIC_CACHE' as const, label: 'Evidence Locker' } : n,
      ),
      currentNodeId: 'node_m1',
      completedNodeIds: ['node_m1'],
    };

    const enteredStop = dispatchRun(afterM1, { type: 'SELECT_NODE', nodeId: 'node_e2' }, roster);
    expect(enteredStop.state.eventOptions.some((o) => o.id === 'notarize_card')).toBe(true);

    const upgMode = dispatchRun(
      enteredStop.state,
      { type: 'CHOOSE_EVENT_OPTION', optionId: 'notarize_card' },
      roster,
    );
    expect(upgMode.state.upgradeMode).toBe(true);

    const upgraded = dispatchRun(upgMode.state, { type: 'UPGRADE_CARD', deckIndex: 2 }, roster);
    expect(upgraded.state.phase).toBe('MAP');
    expect(upgraded.state.upgradedDeckIndices).toEqual([2]);
    assertRunInvariants(upgraded.state);

    // Entering Trial 2 marks index 2 as upgraded in activeCombat
    const trial2 = dispatchRun(upgraded.state, { type: 'SELECT_NODE', nodeId: 'node_m2' }, roster);
    const allInstances = [
      ...trial2.state.activeCombat!.drawPile,
      ...trial2.state.activeCombat!.hand,
    ];
    expect(allInstances.filter((c) => c.upgraded)).toHaveLength(1);

    // Purging index 0 shifts upgraded index 2 -> 1 cleanly
    const purgeStop = {
      ...upgraded.state,
      phase: 'EVENT' as const,
      currentNodeId: 'node_e3',
      purgeMode: true,
    };
    const purged = dispatchRun(purgeStop, { type: 'PURGE_CARD', deckIndex: 0 }, roster);
    expect(purged.state.upgradedDeckIndices).toEqual([1]);
    assertRunInvariants(purged.state);
  });
});
