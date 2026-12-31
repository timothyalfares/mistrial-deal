import { describe, expect, it } from 'vitest';
import { getCardById, getCourthouseEventById, loadRosterData } from '../src/engine/dataLoader';
import { assertRunInvariants, createRunState, dispatchRun } from '../src/engine/run';
import type { RunState } from '../src/engine/run';
import type { CourthouseEventId } from '../src/types/trials';

const roster = loadRosterData();

function getLeg1FirstId(state: RunState): string {
  const m1 = state.mapNodes.find((n) => n.id === 'node_m1');
  return m1!.nextIds[0]!;
}

function forceEventNode(
  state: RunState,
  eventId: CourthouseEventId,
  sweat = 0,
): { state: RunState; nodeId: string } {
  const nodeId = getLeg1FirstId(state);
  const mapNodes = state.mapNodes.map((n) =>
    n.id === nodeId
      ? {
          ...n,
          kind: 'COURTHOUSE_EVENT' as const,
          label: 'Courthouse Incident',
          subtitle: 'Unexpected hallway encounter',
          courthouseEventId: eventId,
        }
      : n,
  );
  return {
    nodeId,
    state: {
      ...state,
      mapNodes,
      currentNodeId: 'node_m1',
      completedNodeIds: ['node_m1'],
      sweat,
    },
  };
}

describe('Batch 2C — Courthouse Incident Events', () => {
  it('loads all 9 courthouse events cleanly from ROSTER_DATA.json', () => {
    expect(roster.courthouseEvents).toHaveLength(9);
    expect(getCourthouseEventById(roster, 'evt_vending_machine').title).toBe(
      'The Haunted Vending Machine',
    );
    expect(getCourthouseEventById(roster, 'evt_shredder_jam').options).toHaveLength(3);
  });

  it('spawns COURTHOUSE_EVENT as a mysterious stop with unique scenario IDs across seeds', () => {
    let sawEvent = false;
    const seenScenarios = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const { state } = createRunState(roster, { seed, archetype: 'INVESTIGATOR' });
      const incidents = state.mapNodes.filter((n) => n.kind === 'COURTHOUSE_EVENT');
      for (const inc of incidents) {
        sawEvent = true;
        expect(inc.label).toBe('Courthouse Incident');
        expect(inc.courthouseEventId).toBeDefined();
        seenScenarios.add(inc.courthouseEventId!);
      }
    }
    expect(sawEvent).toBe(true);
    expect(seenScenarios.size).toBeGreaterThanOrEqual(3);
  });

  it('resolves gamble deterministically into GOOD and BAD outcomes with eventResult card', () => {
    const tones = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      const { state: base, nodeId } = forceEventNode(
        createRunState(roster, { seed, archetype: 'SHOWMAN' }).state,
        'evt_vending_machine',
        20,
      );
      const entered = dispatchRun(base, { type: 'SELECT_NODE', nodeId }, roster);
      expect(entered.state.phase).toBe('EVENT');
      expect(entered.state.eventTitle).toBe('The Haunted Vending Machine');
      expect(entered.state.eventFlavor).toBeTruthy();

      const chosen = dispatchRun(
        entered.state,
        { type: 'CHOOSE_EVENT_OPTION', optionId: 'kick_glass' },
        roster,
      );
      expect(chosen.state.phase).toBe('EVENT');
      expect(chosen.state.eventResult).not.toBeNull();
      assertRunInvariants(chosen.state);

      if (chosen.state.eventResult?.tone === 'GOOD') {
        expect(chosen.state.relicIds.length).toBe(base.relicIds.length + 1);
      } else {
        expect(chosen.state.sweat).toBe(32); // 20 + 12
      }
      tones.add(chosen.state.eventResult!.tone);

      const dismissed = dispatchRun(chosen.state, { type: 'DISMISS_EVENT_RESULT' }, roster);
      expect(dismissed.state.phase).toBe('MAP');
      expect(dismissed.state.eventResult).toBeNull();
      expect(dismissed.state.completedNodeIds).toContain(nodeId);
    }
    expect(tones.has('GOOD')).toBe(true);
    expect(tones.has('BAD')).toBe(true);
  });

  it('never kills the player directly from bad Sweat penalties at an event stop', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { state: base, nodeId } = forceEventNode(
        createRunState(roster, { seed, archetype: 'STONEWALL' }).state,
        'evt_elevator_pitch',
        45,
      );
      const entered = dispatchRun(base, { type: 'SELECT_NODE', nodeId }, roster);
      const res = dispatchRun(
        entered.state,
        { type: 'CHOOSE_EVENT_OPTION', optionId: 'bluff_boldly' },
        roster,
      );
      expect(res.state.sweat).toBeLessThan(res.state.maxSweat);
      if (res.state.eventResult?.tone === 'GOOD') {
        expect(res.state.deckCardIds.length).toBe(base.deckCardIds.length + 1);
        const granted = getCardById(roster, res.state.eventResult.grantedCardId!);
        expect('archetype' in granted && granted.archetype === 'STONEWALL').toBe(true);
      } else {
        expect(res.state.sweat).toBe(res.state.maxSweat - 1);
      }
      assertRunInvariants(res.state);
    }
  });

  it('transitions from Shredder Jam outcome card into Purge mode when dismissed', () => {
    const { state: base, nodeId } = forceEventNode(
      createRunState(roster, { seed: 7, archetype: 'CHAOS_GREMLIN' }).state,
      'evt_shredder_jam',
      10,
    );
    const entered = dispatchRun(base, { type: 'SELECT_NODE', nodeId }, roster);
    const tipped = dispatchRun(
      entered.state,
      { type: 'CHOOSE_EVENT_OPTION', optionId: 'tip_clerk' },
      roster,
    );
    expect(tipped.state.sweat).toBe(16);
    expect(tipped.state.eventResult?.pendingPurge).toBe(true);
    expect(tipped.state.purgeMode).toBe(false);

    const openPurge = dispatchRun(tipped.state, { type: 'DISMISS_EVENT_RESULT' }, roster);
    expect(openPurge.state.phase).toBe('EVENT');
    expect(openPurge.state.eventResult).toBeNull();
    expect(openPurge.state.purgeMode).toBe(true);

    const purged = dispatchRun(openPurge.state, { type: 'PURGE_CARD', deckIndex: 0 }, roster);
    expect(purged.state.phase).toBe('MAP');
    expect(purged.state.deckCardIds.length).toBe(base.deckCardIds.length - 1);
    assertRunInvariants(purged.state);
  });

  it('gives rested fallback Max Sweat on safe Sweat-clearing options and exits immediately on Walk Away', () => {
    const { state: base, nodeId } = forceEventNode(
      createRunState(roster, { seed: 11, archetype: 'INVESTIGATOR' }).state,
      'evt_vending_machine',
      0,
    );
    const entered = dispatchRun(base, { type: 'SELECT_NODE', nodeId }, roster);
    const coffee = dispatchRun(
      entered.state,
      { type: 'CHOOSE_EVENT_OPTION', optionId: 'buy_coffee' },
      roster,
    );
    expect(coffee.state.maxSweat).toBe(base.maxSweat + 3);
    expect(coffee.state.eventResult?.chips).toContain('+3 Max Sweat');

    const walk = dispatchRun(
      entered.state,
      { type: 'CHOOSE_EVENT_OPTION', optionId: 'walk_away' },
      roster,
    );
    expect(walk.state.phase).toBe('MAP');
    expect(walk.state.completedNodeIds).toContain(nodeId);
  });

  it('handles Intern random Notarize (+) cleanly without duplicates', () => {
    let sawNotarize = false;
    for (let seed = 1; seed <= 25; seed++) {
      const { state: base, nodeId } = forceEventNode(
        createRunState(roster, { seed, archetype: 'INVESTIGATOR' }).state,
        'evt_intern_coffee',
        0,
      );
      const entered = dispatchRun(base, { type: 'SELECT_NODE', nodeId }, roster);
      const res = dispatchRun(
        entered.state,
        { type: 'CHOOSE_EVENT_OPTION', optionId: 'read_leaks' },
        roster,
      );
      if (res.state.eventResult?.tone === 'GOOD') {
        sawNotarize = true;
        expect(res.state.upgradedDeckIndices).toHaveLength(1);
      } else {
        expect(res.state.maxSweat).toBe(base.maxSweat - 4);
      }
      assertRunInvariants(res.state);
    }
    expect(sawNotarize).toBe(true);
  });
});
