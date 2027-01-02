import { describe, expect, it } from 'vitest';
import { getCardById, loadRosterData } from '../src/engine/dataLoader';
import { previewCardOutcome, previewEndTurnOutcome } from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import { createRunState, dispatchRun, type RunState } from '../src/engine/run';
import { parseRunEnvelope, serializeRunEnvelope, validateSavedRunState } from '../src/engine/saveValidation';
import { createCombatState, type CombatState } from '../src/engine/state';

const roster = loadRosterData();
const run = () => createRunState(roster, { seed: 91, archetype: 'STONEWALL' }).state;

function combat(relicIds: string[], overrides: Partial<CombatState> = {}): CombatState {
  return {
    ...createCombatState(roster, { seed: 91, archetype: 'STONEWALL', trialId: 'trial_01', relicIds }).state,
    judgeRuleId: null,
    juryProfileId: null,
    witnessIntents: [{ name: 'Attack', sweat: 15 }],
    witnessTraitId: null,
    hand: [],
    ...overrides,
  };
}

describe('combat outcomes and previews', () => {
  it('forecasts the Thermos Sweat penalty even when the attack alone is survivable', () => {
    const state = combat(['rel_boss_01'], { sweat: 34, maxSweat: 51 });
    expect(previewEndTurnOutcome(state, roster)).toMatchObject({
      incomingSweat: 17, isLethal: true, finesSweat: 0,
    });
    expect(state.sweat).toBe(34);
  });

  it('applies TOTAL CIRCUS amplification to Fine damage in both forecast and resolver', () => {
    const state = combat(['rel_boss_04'], {
      drama: 100, hand: [{ instanceId: 'fine', cardId: 'snc_01' }],
    });
    const forecast = previewEndTurnOutcome(state, roster);
    expect(forecast.finesSweat).toBe(5);
    expect(forecast.incomingSweat).toBe(28);
    expect(dispatch(state, { type: 'END_TURN' }, roster).state.sweat).toBe(28);
  });

  it('forecasts the unplayed Gag Notice penalties', () => {
    const state = combat([], { hand: [{ instanceId: 'gag', cardId: 'snc_02' }] });
    expect(previewEndTurnOutcome(state, roster).handPenalties).toEqual({ contempt: 10, drawPenalty: 1 });
    expect(dispatch(state, { type: 'END_TURN' }, roster).state.contempt).toBe(10);
  });

  it('wins as soon as Brass Paperweight reaches the target at turn start', () => {
    const state = combat(['rel_22', 'rel_16'], {
      juryScore: 49, targetJuryScore: 50, block: 20, juryTippingPointTriggered: true,
    });
    const result = dispatch(state, { type: 'END_TURN' }, roster);
    expect(result.state).toMatchObject({ phase: 'VICTORY', juryScore: 51 });
    expect(result.events.filter((event) => event.type === 'TRIAL_WON')).toHaveLength(1);
  });

  it('forecasts Tweed Elbow Patch turning a Defense into a witness crack', () => {
    const card = getCardById(roster, 'sto_01');
    const instance = { cardId: card.id, instanceId: 'defense' };
    const state = combat(['rel_23'], { block: 8, witnessCredibility: 3, hand: [instance] });
    expect(previewCardOutcome(state, card)).toMatchObject({
      witnessDelta: -3, willCrackWitness: true,
    });
    expect(dispatch(state, { type: 'PLAY_CARD', handIndex: 0 }, roster).state.witnessBroken).toBe(true);
  });

  it('preserves Energy gained during ENEMY_TURN into the next player turn', () => {
    const state = combat(['rel_03'], {
      contempt: 45,
      block: 20,
      witnessIntents: [{ name: 'Provoke', sweat: 0, contempt: 10 }],
    });
    const next = dispatch(state, { type: 'END_TURN' }, roster).state;
    expect(next.contempt).toBe(55);
    expect(next.energy).toBe(next.maxEnergy + 1);
  });

  it('retains only the +3/+2 Block bonus from rel_boss_05 / rel_19 during ENEMY_TURN (not all leftover Block)', () => {
    const state = combat(['rel_boss_05'], {
      block: 15,
      witnessIntents: [{ name: 'Gag', sweat: 0, addCurseId: 'snc_02' }],
    });
    const next = dispatch(state, { type: 'END_TURN' }, roster).state;
    expect(next.block).toBe(3); // only +3 bonus retained, not 18
  });

  it('enforces Victory-First in resolveEndTurn when unplayed Gag Notice triggers prec_contempt_as_art', () => {
    const state = combat([], {
      sweat: 48,
      maxSweat: 50,
      contempt: 95,
      juryScore: 47,
      targetJuryScore: 50,
      activePrecedents: [{ id: 'prec_contempt_as_art', cardId: 'cha_10', amount: 4 }],
      hand: [
        { instanceId: 'g1', cardId: 'snc_02' },
        { instanceId: 'f1', cardId: 'snc_01' },
      ],
    });
    const res = dispatch(state, { type: 'END_TURN' }, roster);
    expect(res.state.phase).toBe('VICTORY');
    expect(res.state.juryScore).toBeGreaterThanOrEqual(50);
  });

  it('keeps preview parity for sto_08 cashOutBlock, STRICT_PROCEDURE + negative Contempt, and Sanction Jury/Block', () => {
    const sto08 = getCardById(roster, 'sto_08');
    const trapState = combat([], { block: 6, hand: [{ instanceId: 't1', cardId: 'sto_08' }] });
    expect(previewCardOutcome(trapState, sto08).finalBlock).toBe(0);

    const neu02 = getCardById(roster, 'neu_02');
    const sticklerState = combat([], {
      contempt: 0,
      judgeRuleId: 'STRICT_PROCEDURE',
      lastPlayedCardType: 'DEFENSE',
      hand: [{ instanceId: 'p1', cardId: 'neu_02' }],
    });
    expect(previewCardOutcome(sticklerState, neu02).contemptDelta).toBe(5);
    expect(dispatch(sticklerState, { type: 'PLAY_CARD', handIndex: 0 }, roster).state.contempt).toBe(5);

    const cha02 = getCardById(roster, 'cha_02');
    const sanctionState = combat(['rel_19'], {
      archetype: 'CHAOS_GREMLIN',
      contempt: 80,
      activePrecedents: [{ id: 'prec_contempt_as_art', cardId: 'cha_10', amount: 4 }],
      hand: [{ instanceId: 'c1', cardId: 'cha_02' }],
    });
    const p = previewCardOutcome(sanctionState, cha02);
    const r = dispatch(sanctionState, { type: 'PLAY_CARD', handIndex: 0 }, roster).state;
    expect(p.finalJury).toBe(r.juryScore);
    expect(p.finalBlock).toBe(r.block);
  });
});

describe('item and relic rewards', () => {
  const draft = (): RunState => ({
    ...run(), phase: 'DRAFT', currentNodeId: 'node_m1', draftOffer: ['sto_01'],
    draftRelicOffer: 'rel_24',
  });

  it('gives the Leather Briefcase benefits through either automatic draft claim', () => {
    const start = draft();
    for (const action of [
      { type: 'PICK_DRAFT_CARD', cardId: 'sto_01' },
      { type: 'SKIP_DRAFT' },
    ] as const) {
      const result = dispatchRun(start, action, roster);
      expect(result.state.relicIds).toContain('rel_24');
      expect(result.state.maxItemSlots).toBe(3);
      expect(result.state.itemSlots).toHaveLength(1);
      expect(result.events).toContainEqual({
        type: 'ITEM_ACQUIRED', itemId: result.state.itemSlots[0],
      });
    }
  });

  it('requires resolving a draft item before advancing', () => {
    const state = { ...draft(), draftItemOffer: 'itm_bagel' };
    expect(dispatchRun(state, { type: 'PICK_DRAFT_CARD', cardId: 'sto_01' }, roster).state).toBe(state);
    expect(dispatchRun(state, { type: 'SKIP_DRAFT' }, roster).state).toBe(state);
    const packed = dispatchRun(state, { type: 'CLAIM_DRAFT_ITEM' }, roster).state;
    expect(packed.itemSlots).toEqual(['itm_bagel']);
    expect(dispatchRun(packed, { type: 'SKIP_DRAFT' }, roster).state.phase).toBe('MAP');
  });

  it('applies Leather Briefcase benefits from random courthouse relic rewards', () => {
    const base = run();
    const node = base.mapNodes.find((entry) => entry.kind !== 'TRIAL')!;
    const eventRoster = { ...roster, relics: roster.relics.filter((relic) => relic.id === 'rel_24') };
    const state: RunState = {
      ...base, phase: 'EVENT', currentNodeId: node.id, itemSlots: ['itm_espresso', 'itm_tissues'],
      eventOptions: [{
        id: 'take', label: 'Take', description: 'Take the gift.',
        outcome: { title: 'Gift', summary: 'A free relic.', tone: 'GOOD', grantRandomRelic: true },
      }],
    };
    const result = dispatchRun(state, { type: 'CHOOSE_EVENT_OPTION', optionId: 'take' }, eventRoster);
    expect(result.state.maxItemSlots).toBe(3);
    expect(result.state.itemSlots).toHaveLength(3);
    expect(result.events).toContainEqual({ type: 'ITEM_ACQUIRED', itemId: result.state.itemSlots[2] });
  });

  it('saves a pending Supply Drop replacement and keeps the chosen item after reload', () => {
    const base = run();
    const node = base.mapNodes.find((entry) => entry.kind !== 'TRIAL')!;
    const state: RunState = {
      ...base, phase: 'EVENT', currentNodeId: node.id, itemSlots: ['itm_espresso', 'itm_tissues'],
      eventOptions: [{ id: 'take', label: 'Bagel', description: 'Take a bagel.', itemId: 'itm_bagel' }],
    };
    const pending = dispatchRun(state, { type: 'CHOOSE_EVENT_OPTION', optionId: 'take' }, roster).state;
    expect(pending.eventResult?.itemOfferId).toBe('itm_bagel');
    expect(dispatchRun(pending, { type: 'DISMISS_EVENT_RESULT' }, roster).state).toBe(pending);
    const reloaded = parseRunEnvelope(serializeRunEnvelope(pending, [], 0), roster)!.runState;
    const swapped = dispatchRun(reloaded, { type: 'RESOLVE_EVENT_ITEM', replaceSlotIndex: 1 }, roster).state;
    expect(swapped.itemSlots).toEqual(['itm_espresso', 'itm_bagel']);
    expect(dispatchRun(swapped, { type: 'DISMISS_EVENT_RESULT' }, roster).state.phase).toBe('MAP');
  });

  it('rolls a courthouse item reward even when the briefcase is full', () => {
    const base = run();
    const node = base.mapNodes.find((entry) => entry.kind !== 'TRIAL')!;
    const state: RunState = {
      ...base, phase: 'EVENT', currentNodeId: node.id, itemSlots: ['itm_espresso', 'itm_tissues'],
      eventOptions: [{
        id: 'take', label: 'Take', description: 'Take the gift.',
        outcome: { title: 'Gift', summary: 'A free item.', tone: 'GOOD', grantRandomItem: true },
      }],
    };
    const pending = dispatchRun(state, { type: 'CHOOSE_EVENT_OPTION', optionId: 'take' }, roster).state;
    expect(pending.eventResult?.itemOfferId).toBeTruthy();
    const left = dispatchRun(pending, { type: 'RESOLVE_EVENT_ITEM', replaceSlotIndex: null }, roster).state;
    expect(left.itemSlots).toEqual(state.itemSlots);
    expect(left.eventResult?.itemOfferId).toBeNull();
  });
});

describe('saving between acts', () => {
  it('restores the Act I boss recap', () => {
    const base = run();
    const boss = base.mapNodes.find((node) => node.nextIds.length === 0)!;
    const finished: RunState = {
      ...base,
      currentNodeId: boss.id, completedNodeIds: [boss.id], phase: 'INTER_ACT',
      activeCombat: combat([], {
        trialId: boss.trialId!, phase: 'VICTORY', juryScore: 120, targetJuryScore: 120, sweat: 17, turn: 5,
      }),
    };
    const validated = validateSavedRunState(finished, roster);
    expect(validated?.activeCombat).toMatchObject({ juryScore: 120, sweat: 17, turn: 5 });
  });

  it('rejects malformed saved maps, combat piles, intents and precedents', () => {
    const base = run();
    const [first, ...rest] = base.mapNodes;
    expect(validateSavedRunState({
      ...base, mapNodes: [{ ...first, nextIds: ['missing'] }, ...rest],
    }, roster)).toBeNull();

    const combatRun = dispatchRun(base, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster).state;
    for (const override of [
      { hand: null },
      { witnessIntents: [null] },
      { activePrecedents: [{}] },
    ]) {
      expect(validateSavedRunState({
        ...combatRun, activeCombat: { ...combatRun.activeCombat, ...override },
      }, roster)).toBeNull();
    }
  });
});
