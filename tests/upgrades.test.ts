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
    expect(exhibitPlus.effects.evidence).toBe(3); // custom override: 2 -> 3 Evidence
    expect(exhibitPlus.effects.jury).toBe(3);

    const subpoenaPlus = upgradeCardDefinition(getCardById(roster, 'inv_09'));
    expect(subpoenaPlus.name).toBe('Subpoena Surprise+');
    expect(subpoenaPlus.cost).toBe(1); // custom cost drop: 2E -> 1E

    const objPlus = upgradeCardDefinition(getCardById(roster, 'sto_01'));
    expect(objPlus.name).toBe('Objection!+');
    expect(objPlus.effects.block).toBe(10); // fallback: 7 -> 10

    const starePlus = upgradeCardDefinition(getCardById(roster, 'sto_09'));
    expect(starePlus.name).toBe('Stonewall Stare+');
    expect(starePlus.effects.juryFromBlockRatio).toBe(0.85); // custom ratio override

    const digPlus = upgradeCardDefinition(getCardById(roster, 'inv_08'));
    expect(digPlus.name).toBe('Deposition Dig+');
    expect(digPlus.effects.sweat).toBe(0); // custom tax removal

    const leadPlus = upgradeCardDefinition(getCardById(roster, 'inv_05'));
    expect(leadPlus.name).toBe('Lead the Witness+');
    expect(leadPlus.effects.witness).toBe(-8); // fallback: -5 -> -8

    const paperPlus = upgradeCardDefinition(getCardById(roster, 'inv_02'));
    expect(paperPlus.name).toBe('Paper Trail+');
    expect(paperPlus.effects.evidence).toBe(2); // fallback: 1 -> 2

    const pausePlus = upgradeCardDefinition(getCardById(roster, 'sho_02'));
    expect(pausePlus.name).toBe('Dramatic Pause+');
    expect(pausePlus.effects.draw).toBe(2); // custom override: 1 -> 2 Draw

    const sanctionScalePlus = upgradeCardDefinition(getCardById(roster, 'cha_03'));
    expect(sanctionScalePlus.name).toBe('Weaponize Sanction+');
    expect(sanctionScalePlus.effects.jury).toBe(4);
    expect(sanctionScalePlus.effects.juryPerSanction).toBe(7); // custom override: 6 -> 7
    expect(sanctionScalePlus.effects.witnessPerSanction).toBe(-8);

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
    expect(res.state.juryScore).toBe(3);
    expect(res.state.evidenceStacks).toBe(3);
    expect(preview.finalJury).toBe(3);
    expect(preview.evidenceDelta).toBe(3);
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
