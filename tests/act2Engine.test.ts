import { describe, expect, it } from 'vitest';
import {
  createEmptyCareerRecord,
  isSupremeUnlocked,
  recordRunOutcome,
} from '../src/engine/career';
import type { RosterData } from '../src/engine/dataLoader';
import { getCardById, loadRosterData } from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import { previewCardOutcome, previewEnemyIntent } from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import {
  assertRunInvariants,
  buildAct2DocketMap,
  createRunState,
  createSkipToAct2RunState,
  dispatchRun,
} from '../src/engine/run';
import { createCombatState } from '../src/engine/state';

function createAct2TestRoster(): RosterData {
  const base = loadRosterData();
  return {
    ...base,
    cards: [
      ...base.cards,
      {
        id: 'inv_10',
        name: 'Stare Decisis',
        archetype: 'INVESTIGATOR',
        cost: 3,
        type: 'PRECEDENT',
        rarity: 'RARE',
        minAct: 2,
        effects: { installPrecedent: { id: 'prec_stare_decisis', amount: 3 } },
      },
      {
        id: 'sho_10',
        name: 'Play to the Cameras',
        archetype: 'SHOWMAN',
        cost: 3,
        type: 'PRECEDENT',
        rarity: 'RARE',
        minAct: 2,
        effects: {
          installPrecedent: { id: 'prec_play_to_cameras', amount: 3, secondaryAmount: 8 },
        },
      },
      {
        id: 'sto_10',
        name: 'Standing Objection',
        archetype: 'STONEWALL',
        cost: 3,
        type: 'PRECEDENT',
        rarity: 'RARE',
        minAct: 2,
        effects: {
          installPrecedent: { id: 'prec_standing_objection', amount: 4, secondaryAmount: 10 },
        },
      },
      {
        id: 'cha_10',
        name: 'Contempt as Art',
        archetype: 'CHAOS_GREMLIN',
        cost: 3,
        type: 'PRECEDENT',
        rarity: 'RARE',
        minAct: 2,
        effects: { installPrecedent: { id: 'prec_contempt_as_art', amount: 6 } },
      },
    ],
    sanctionCards: [
      ...base.sanctionCards,
      {
        id: 'snc_02',
        name: 'Gag Notice',
        cost: 1,
        type: 'SANCTION',
        effects: {
          drama: -10,
          exhaust: true,
          unplayedEndOfTurnContempt: 10,
          unplayedNextTurnDrawPenalty: 1,
        },
      },
    ],
    relics: [
      ...base.relics,
      { id: 'rel_21', name: 'Heavy Law Book', effect: '+5 starting Block.', archetype: 'STONEWALL' },
      { id: 'rel_22', name: 'Brass Paperweight', effect: '+2 Jury on retained Block.', archetype: 'STONEWALL' },
      { id: 'rel_23', name: 'Tweed Elbow Patch', effect: '-3 Witness on Defense at 8+ Block.', archetype: 'STONEWALL' },
      { id: 'rel_24', name: 'Leather Briefcase', effect: '+1 Item Slot & 1 random Item.' },
      { id: 'rel_boss_01', name: 'Black Espresso Thermos', effect: '+1E, 2 direct Sweat/turn.', tier: 'BOSS' },
      { id: 'rel_boss_02', name: 'Federal Bar Pin', effect: '+1 Draw, +1 Sweat taken.', tier: 'BOSS' },
      { id: 'rel_boss_03', name: 'Gavel of Precedent', effect: '-1E & +5 Jury 1st Precedent.', tier: 'BOSS' },
      { id: 'rel_boss_04', name: 'Shady Retainer', effect: '+10 Jury & -4 Sweat start.', tier: 'BOSS' },
      { id: 'rel_boss_05', name: 'Sealed Affidavit', effect: 'Redact immune, +12 Target.', tier: 'BOSS' },
    ],
    items: [
      {
        id: 'itm_espresso',
        name: 'Double Espresso',
        description: '+2 Energy, +2 Sweat.',
        effects: { energy: 2, sweat: 2 },
      },
      {
        id: 'itm_dropped_folder',
        name: 'Dropped Folder',
        description: 'Discard hand and draw 4.',
        effects: { discardHandAndDraw: 4 },
      },
      {
        id: 'itm_bagel',
        name: 'Bribe Bagel',
        description: '+9 Jury.',
        effects: { jury: 9 },
      },
    ],
  };
}

describe('Act II Engine Foundation (Phase 1)', () => {
  const roster = createAct2TestRoster();

  it('transitions Act I Boss win -> INTER_ACT (full Sweat recovery, 1-of-2 Boss Relics) -> Act II 6-row Docket', () => {
    const start = createRunState(roster, { seed: 42, archetype: 'INVESTIGATOR' }).state;
    const bossNode = start.mapNodes.find((n) => n.nextIds.length === 0)!;
    const combat = createCombatState(roster, {
      seed: 42,
      archetype: 'INVESTIGATOR',
      trialId: bossNode.trialId!,
      deckCardIds: start.deckCardIds,
      startingSweat: 28,
    }).state;

    const riggedRun = {
      ...start,
      phase: 'COMBAT' as const,
      currentNodeId: bossNode.id,
      sweat: 28,
      activeCombat: {
        ...combat,
        juryScore: combat.targetJuryScore - 1,
        hand: [{ instanceId: 'w_1', cardId: 'inv_01' }],
        energy: 3,
      },
    };

    const res = dispatchRun(
      riggedRun,
      { type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex: 0 } },
      roster,
    );
    expect(res.state.phase).toBe('INTER_ACT');
    expect(res.state.sweat).toBe(0);
    expect(res.state.act2BossRelicOffer).toHaveLength(2);
    expect(res.state.draftOffer).toHaveLength(0);
    expect(res.events.some((e) => e.type === 'INTER_ACT_ENTERED' && e.sweatCleared === 28)).toBe(
      true,
    );
    assertRunInvariants(res.state);

    const chosenRelic = res.state.act2BossRelicOffer[0]!;
    const afterPick = dispatchRun(
      res.state,
      { type: 'PICK_BOSS_RELIC', relicId: chosenRelic },
      roster,
    );
    expect(afterPick.state.act).toBe(2);
    expect(afterPick.state.phase).toBe('MAP');
    expect(afterPick.state.relicIds).toContain(chosenRelic);
    expect(Math.max(...afterPick.state.mapNodes.map((n) => n.row))).toBe(5);
    expect(afterPick.state.act1MapNodes).toEqual(start.mapNodes);
    expect(afterPick.state.act1CompletedNodeIds).toContain(bossNode.id);
    assertRunInvariants(afterPick.state);
  });

  it('builds deterministic 6-row Act II docket and supports Skip-to-Act-II practice runs excluded from career', () => {
    const mapA = buildAct2DocketMap(roster, 999, 'STANDARD', 'SHOWMAN');
    const mapB = buildAct2DocketMap(roster, 999, 'STANDARD', 'SHOWMAN');
    expect(mapA).toEqual(mapB);
    expect(Math.max(...mapA.nodes.map((n) => n.row))).toBe(5);

    const skipped = createSkipToAct2RunState(roster, {
      seed: 123,
      archetype: 'STONEWALL',
      bossRelicId: 'rel_boss_01',
    }).state;
    expect(skipped.act).toBe(2);
    expect(skipped.isPractice).toBe(true);
    expect(skipped.relicIds).toContain('rel_boss_01');

    const practiceWin = { ...skipped, phase: 'RUN_VICTORY' as const, trialsWon: 4, totalTurns: 18 };
    const rec = recordRunOutcome(createEmptyCareerRecord(), practiceWin, 1000).record;
    expect(rec.totalRuns).toBe(0);
    expect(isSupremeUnlocked(rec, 'STONEWALL')).toBe(false);
  });

  it('resolves all 4 PRECEDENT rulings, exhausts them, and avoids recursion on Showman', () => {
    // Investigator: prec_stare_decisis (+3 Evidence start of turn, no rel_08 double)
    const inv = createCombatState(roster, {
      seed: 7,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_10', 'inv_01', 'inv_03', 'inv_05'],
      relicIds: ['rel_08'],
    }).state;
    const invReady = {
      ...inv,
      energy: 3,
      evidenceStacks: 0,
      hand: [{ instanceId: 'p1', cardId: 'inv_10' }],
      drawPile: inv.drawPile.slice(0, 3),
      discardPile: [],
    };
    const invPlayed = dispatch(invReady, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(invPlayed.state.exhaustPile.some((c) => c.cardId === 'inv_10')).toBe(true);
    expect(invPlayed.state.activePrecedents).toHaveLength(1);
    const invNext = dispatch(invPlayed.state, { type: 'END_TURN' }, roster);
    expect(invNext.state.evidenceStacks).toBe(3);

    // Showman: prec_play_to_cameras (+3 Jury, +8 extra Drama, strictly non-recursive!)
    const sho = createCombatState(roster, {
      seed: 8,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      deckCardIds: ['sho_10', 'sho_01'],
    }).state;
    const shoArmed = {
      ...sho,
      drama: 0,
      juryScore: 0,
      energy: 4,
      hand: [
        { instanceId: 'ps', cardId: 'sho_10' },
        { instanceId: 'g1', cardId: 'sho_01' },
      ],
      drawPile: [],
      discardPile: [],
    };
    const sho1 = dispatch(shoArmed, { type: 'PLAY_CARD', handIndex: 0 }, roster).state;
    const sho2 = dispatch(sho1, { type: 'PLAY_CARD', handIndex: 0 }, roster).state;
    expect(sho2.drama).toBe(28); // +20 Grandstanding + +8 extra Drama, NO infinite loop
    expect(sho2.juryScore).toBe(9); // 5 base + 1 HEATED (28 Drama) + 3 Play to the Cameras

    // Stonewall: prec_standing_objection (+4 Block start of turn & retain up to 10)
    const sto = createCombatState(roster, {
      seed: 9,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      deckCardIds: ['sto_10'],
    }).state;
    const stoArmed = {
      ...sto,
      energy: 3,
      block: 20,
      witnessIntents: [{ name: 'Glare', sweat: 0 }],
      hand: [{ instanceId: 'st1', cardId: 'sto_10' }],
      drawPile: [],
      discardPile: [],
    };
    const sto1 = dispatch(stoArmed, { type: 'PLAY_CARD', handIndex: 0 }, roster).state;
    const sto2 = dispatch(sto1, { type: 'END_TURN' }, roster).state;
    expect(sto2.block).toBe(14); // retained 10 + 4 start-of-turn

    // Chaos Gremlin: prec_contempt_as_art (+1E & +6 Jury on Sanction; SANCTION draws 1)
    const cha = createCombatState(roster, {
      seed: 10,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_01',
      deckCardIds: ['cha_10', 'cha_02', 'inv_01'],
    }).state;
    const chaArmed = {
      ...cha,
      energy: 4,
      contempt: 80,
      juryScore: 0,
      hand: [
        { instanceId: 'ch1', cardId: 'cha_10' },
        { instanceId: 'ch2', cardId: 'cha_02' },
      ],
      drawPile: [{ instanceId: 'dr1', cardId: 'inv_01' }],
      discardPile: [],
    };
    const cha1 = dispatch(chaArmed, { type: 'PLAY_CARD', handIndex: 0 }, roster).state;
    const cha2 = dispatch(cha1, { type: 'PLAY_CARD', handIndex: 0 }, roster).state;
    expect(cha2.sanctionsCount).toBe(1);
    expect(cha2.energy).toBe(1); // 4 - 3 - 1 + 1 refund on Sanction
    expect(cha2.juryScore).toBe(16); // 5 Insult twice + 6 Contempt as Art (mocked at amount: 6 in act2Engine fixture)
    const chaPlaySanction = dispatch(
      {
        ...cha2,
        energy: 2,
        hand: [{ instanceId: 'sn1', cardId: 'snc_01' }],
        drawPile: [{ instanceId: 'dr2', cardId: 'inv_01' }],
        discardPile: [],
      },
      { type: 'PLAY_CARD', handIndex: 0 },
      roster,
    ).state;
    expect(chaPlaySanction.hand).toHaveLength(1);
  });

  it('enforces briefcase Item Slots, Double Espresso, Dropped Folder, and rel_24 expansion', () => {
    const combat = createCombatState(roster, {
      seed: 11,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_01', 'inv_02', 'inv_03', 'inv_04', 'inv_05'],
      relicIds: ['rel_24'],
      itemSlots: ['itm_espresso', 'itm_dropped_folder', 'itm_bagel'],
    }).state;
    expect(combat.maxItemSlots).toBe(3);
    assertCombatInvariants(combat, 5);

    const startEnergy = combat.energy;
    const startSweat = combat.sweat;
    const afterEspresso = dispatch(combat, { type: 'USE_ITEM', slotIndex: 0 }, roster).state;
    expect(afterEspresso.energy).toBe(startEnergy + 2);
    expect(afterEspresso.sweat).toBe(startSweat + 2);
    expect(afterEspresso.itemSlots).toEqual(['itm_dropped_folder', 'itm_bagel']);

    const afterFolder = dispatch(afterEspresso, { type: 'USE_ITEM', slotIndex: 0 }, roster).state;
    expect(afterFolder.hand).toHaveLength(4);
    expect(afterFolder.itemSlots).toEqual(['itm_bagel']);

    const winReady = {
      ...afterFolder,
      juryScore: afterFolder.targetJuryScore - 5,
    };
    const afterBagel = dispatch(winReady, { type: 'USE_ITEM', slotIndex: 0 }, roster).state;
    expect(afterBagel.phase).toBe('VICTORY');
    expect(afterBagel.itemSlots).toHaveLength(0);
    assertCombatInvariants(afterBagel, 5);
  });

  it('applies Redaction +1E tax, snc_02 unplayed penalty, addedCursesCount invariant, and rel_boss_05 immunity', () => {
    const base = createCombatState(roster, {
      seed: 12,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_01', 'inv_03', 'inv_05', 'inv_02'],
    }).state;
    const armed = {
      ...base,
      witnessIntents: [
        { name: 'Redact & Gag', sweat: 0, redactCards: 2, addCurseId: 'snc_02' as const },
      ],
      hand: [{ instanceId: 'c1', cardId: 'inv_01' }],
      drawPile: [
        { instanceId: 'c2', cardId: 'inv_03' },
        { instanceId: 'c3', cardId: 'inv_05' },
        { instanceId: 'c4', cardId: 'inv_02' },
      ],
      discardPile: [],
    };
    const next = dispatch(armed, { type: 'END_TURN' }, roster).state;
    expect(next.addedCursesCount).toBe(1);
    expect(next.hand.filter((c) => c.redacted)).toHaveLength(2);
    const redactedIdx = next.hand.findIndex((c) => c.redacted);
    const redactedCard = getCardById(roster, next.hand[redactedIdx]!.cardId);
    expect(previewCardOutcome(next, redactedCard, next.hand[redactedIdx]).cost).toBe(
      redactedCard.cost + 1,
    );
    assertCombatInvariants(next, 4);

    // Unplayed snc_02 deals +10 Contempt and reduces next turn's draw by 1
    const withGag = {
      ...next,
      contempt: 0,
      hand: [{ instanceId: 'gag1', cardId: 'snc_02' }],
      drawPile: [
        { instanceId: 'd1', cardId: 'inv_01' },
        { instanceId: 'd2', cardId: 'inv_03' },
        { instanceId: 'd3', cardId: 'inv_05' },
        { instanceId: 'd4', cardId: 'inv_02' },
      ],
      discardPile: [],
    };
    const afterGag = dispatch(withGag, { type: 'END_TURN' }, roster).state;
    expect(afterGag.contempt).toBe(10);
    expect(afterGag.hand).toHaveLength(3); // 4 - 1 draw penalty

    // rel_boss_05 (Sealed Affidavit) grants +10 Target Jury, +3 Block on Sanction card, and blocks redaction
    const immune = createCombatState(roster, {
      seed: 13,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      relicIds: ['rel_boss_05'],
      deckCardIds: ['inv_01', 'inv_03', 'inv_05', 'inv_02'],
    }).state;
    expect(immune.targetJuryScore).toBe(base.targetJuryScore + 10);
    const immuneNext = dispatch(
      {
        ...immune,
        witnessIntents: [{ name: 'Seal', sweat: 0, redactCards: 2, addCurseId: 'snc_02' as const }],
      },
      { type: 'END_TURN' },
      roster,
    ).state;
    expect(immuneNext.hand.every((c) => !c.redacted)).toBe(true);
    expect(immuneNext.block).toBe(3);
    expect(previewEnemyIntent(immuneNext, { name: 'Poke', sweat: 4 }).unblocked).toBe(1);
  });

  it('shifts multi-phase bosses to phase2Intents at 50% Jury and applies rel_boss_04 +10 Jury, cool 4 Sweat, +25 Contempt', () => {
    const base = createCombatState(roster, {
      seed: 14,
      archetype: 'SHOWMAN',
      trialId: 'trial_03',
      relicIds: ['rel_boss_04'],
      startingSweat: 10,
      deckCardIds: ['sho_01'],
    }).state;
    expect(base.juryScore).toBe(10);
    expect(base.sweat).toBe(6);
    expect(base.contempt).toBe(25);
    const armed = {
      ...base,
      drama: 100,
      turn: 1,
      juryScore: Math.ceil(base.targetJuryScore * 0.5) - 2,
      phase2Intents: [{ name: 'Closing Slam', sweat: 15 }],
      hand: [{ instanceId: 's1', cardId: 'sho_01' }],
      energy: 3,
    };
    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    // TOTAL CIRCUS amplifies normally on Turn 1: floor((5 base + 3 tier) * 1.5) = 12
    expect(res.state.juryScore - armed.juryScore).toBe(12);
    expect(res.state.bossPhase).toBe(2);
    expect(res.state.witnessIntents[0]?.name).toBe('Closing Slam');
    expect(res.events.some((e) => e.type === 'BOSS_PHASE_SHIFTED')).toBe(true);
  });

  it('grants archetype Precedent immediately when picking rel_boss_03 (Gavel of Precedent)', () => {
    const real = loadRosterData();
    const practice = createSkipToAct2RunState(real, {
      seed: 77,
      archetype: 'STONEWALL',
      bossRelicId: 'rel_boss_03',
    }).state;
    expect(practice.relicIds).toContain('rel_boss_03');
    expect(practice.deckCardIds).toContain('sto_10');

    const interAct = createSkipToAct2RunState(real, {
      seed: 78,
      archetype: 'INVESTIGATOR',
    }).state;
    const withOffer = {
      ...interAct,
      phase: 'INTER_ACT' as const,
      act2BossRelicOffer: ['rel_boss_03', 'rel_boss_01'],
    };
    const picked = dispatchRun(withOffer, { type: 'PICK_BOSS_RELIC', relicId: 'rel_boss_03' }, real).state;
    expect(picked.relicIds).toContain('rel_boss_03');
    expect(picked.deckCardIds).toContain('inv_10');
  });

  it('loads real Act II content from ROSTER_DATA.json with expected counts and Federal pools', () => {
    const real = loadRosterData();
    expect(real.items).toHaveLength(8);
    expect(real.relics.filter((r) => r.tier === 'BOSS')).toHaveLength(5);
    expect(real.cards.filter((c) => c.type === 'PRECEDENT')).toHaveLength(4);
    expect(real.sanctionCards.some((c) => c.id === 'snc_02')).toBe(true);
    expect(real.witnesses.filter((w) => w.tier === 'FEDERAL_1')).toHaveLength(3);
    expect(real.witnesses.filter((w) => w.tier === 'FEDERAL_2')).toHaveLength(3);
    const fedBosses = real.witnesses.filter((w) => w.tier === 'FEDERAL_BOSS');
    expect(fedBosses).toHaveLength(2);
    for (const boss of fedBosses) {
      expect((boss.phase2Intents ?? []).length).toBeGreaterThanOrEqual(3);
    }
    const act2 = buildAct2DocketMap(real, 2027, 'STANDARD', 'INVESTIGATOR');
    expect(Math.max(...act2.nodes.map((n) => n.row))).toBe(5);
    expect(act2.nodes.some((n) => n.witnessId?.startsWith('wit_fed_b'))).toBe(true);
  });

  it('never repeats a witness on any reachable Act II path across 50 seeds', () => {
    const real = loadRosterData();
    for (let seed = 1; seed <= 50; seed++) {
      const arch = real.archetypes[seed % real.archetypes.length]!;
      const map = buildAct2DocketMap(real, seed * 31, 'STANDARD', arch).nodes;
      const byId = new Map(map.map((n) => [n.id, n]));
      const root = map.find((n) => n.row === 0)!;
      const walk = (id: string, seen: Set<string>) => {
        const node = byId.get(id)!;
        const nextSeen = new Set(seen);
        if (node.kind === 'TRIAL' && node.witnessId) {
          expect(
            nextSeen.has(node.witnessId),
            `Duplicate witness ${node.witnessId} on seed ${seed * 31} (${arch}) at node ${node.id}`,
          ).toBe(false);
          nextSeen.add(node.witnessId);
        }
        for (const nxt of node.nextIds) {
          walk(nxt, nextSeen);
        }
      };
      walk(root.id, new Set());
    }
  });

  it('stops cleanly at RUN_VICTORY after Act I in act1Only mode and unlocks Supreme for demo', () => {
    const real = loadRosterData();
    const start = createRunState(real, {
      seed: 77,
      archetype: 'INVESTIGATOR',
      act1Only: true,
    }).state;
    const bossNode = start.mapNodes.find((n) => n.nextIds.length === 0)!;
    const combat = createCombatState(real, {
      seed: 77,
      archetype: 'INVESTIGATOR',
      trialId: bossNode.trialId!,
      deckCardIds: start.deckCardIds,
    }).state;
    const riggedRun = {
      ...start,
      phase: 'COMBAT' as const,
      currentNodeId: bossNode.id,
      activeCombat: {
        ...combat,
        juryScore: combat.targetJuryScore - 1,
        hand: [{ instanceId: 'w_1', cardId: 'inv_01' }],
        energy: 3,
      },
    };
    const res = dispatchRun(
      riggedRun,
      { type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex: 0 } },
      real,
    );
    expect(res.state.phase).toBe('RUN_VICTORY');
    expect(res.state.act).toBe(1);
    expect(res.state.act1Only).toBe(true);
    expect(res.state.draftItemOffer).toBeNull();
    expect(res.state.itemSlots).toHaveLength(0);

    const rec = recordRunOutcome(createEmptyCareerRecord(), res.state, 2000).record;
    expect(isSupremeUnlocked(rec, 'INVESTIGATOR', { act1Only: true })).toBe(true);
    expect(isSupremeUnlocked(rec, 'INVESTIGATOR')).toBe(false);
  });

  it('rebalances rel_boss_01 to +1 Max Energy and 2 direct end-of-turn Sweat ignoring Block', () => {
    const start = createCombatState(roster, {
      seed: 44,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      relicIds: ['rel_boss_01'],
      deckCardIds: ['inv_01', 'inv_03', 'inv_05'],
    }).state;
    expect(start.maxEnergy).toBe(4);
    expect(start.contempt).toBe(0);
    const armed = {
      ...start,
      sweat: 10,
      block: 20,
      witnessIntents: [{ name: 'Poke', sweat: 5 }],
      hand: [],
    };
    const res = dispatch(armed, { type: 'END_TURN' }, roster);
    // 2 direct Sweat ignores Block; Witness hit of 5 is fully absorbed by 20 Block
    expect(res.state.sweat).toBe(12);
    expect(
      res.events.some((e) => e.type === 'RELIC_TRIGGERED' && e.relicId === 'rel_boss_01'),
    ).toBe(true);
  });

  it('Justice Marshall (PRECEDENT_COURT) rewards the first 2+ Energy card each trial with +1 Energy and +5 Jury (matching preview)', () => {
    const real = loadRosterData();
    const start = createCombatState(real, {
      seed: 45,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_04',
      relicIds: [],
      judgeRuleId: 'PRECEDENT_COURT',
      judgeName: 'Justice Marshall',
      deckCardIds: ['neu_09', 'neu_09'],
    }).state;
    const armed = {
      ...start,
      energy: 3,
      hand: [
        { instanceId: 'p1', cardId: 'neu_09' },
        { instanceId: 'p2', cardId: 'neu_09' },
      ],
    };
    const neu09 = getCardById(real, 'neu_09');
    expect(previewCardOutcome(armed, neu09).finalJury).toBe(19); // 14 + 5
    const r1 = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, real);
    expect(r1.state.energy).toBe(2); // 3 - 2 + 1
    expect(r1.state.juryScore).toBe(19);
    expect(r1.state.precedentCourtTriggered).toBe(true);

    // Second 2E card does not re-trigger Justice Marshall
    expect(previewCardOutcome(r1.state, neu09).finalJury).toBe(14);
    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, real);
    expect(r2.state.energy).toBe(0);
    expect(r2.state.juryScore).toBe(33);
  });
});
