import type { CardInstance } from '../types/cards';
import type { BossTwistId } from '../types/trials';
import {
  computeBaseEnemySweat,
  computeFineSweat,
  getTweedWitnessDamage,
  getUnplayedHandPenalties,
  isTotalCircusBonusActive,
  computeMistrialDealTerms,
  computeShowmanTierBonus,
  computeWitnessCrackBonus,
  GOTCHA_JURY_PER_EVIDENCE,
} from './combatMath';
import type { AnyCardDefinition, RosterData } from './dataLoader';
import { getInstanceCardDef, getItemById, getTrialById } from './dataLoader';
import {
  applyRelicContemptReduction,
  applyRelicEndOfTurnSweatReduction,
  canTriggerShreddedReceipt,
  getEffectiveCardCost,
  getRelicBlockBonus,
  getRelicChaosJuryBonus,
  getRelicDefenseJuryBonus,
  getRelicDramaBonus,
  getRelicGotchaJuryBonus,
  getRelicWitnessBonusDamage,
  getStartOfTurnRetainedBlock,
} from './relics';
import { shuffle } from './rng';
import type { ActivePrecedent, CombatEvent, CombatState, DispatchResult } from './state';
import { drawCardsPure, hasRelic, hasWitnessTrait } from './state';

function getPrecedent(
  state: CombatState,
  id: ActivePrecedent['id'],
): ActivePrecedent | undefined {
  return state.activePrecedents.find((p) => p.id === id);
}

function addCurseToDiscard(
  state: CombatState,
  cardId: 'snc_01' | 'snc_02',
  events: CombatEvent[],
): CombatState {
  const instanceId = `c_${state.nextInstanceSeq}`;
  let block = state.block;
  let retainBlockCapThisTurn = state.retainBlockCapThisTurn ?? 0;
  if (hasRelic(state, 'rel_boss_05')) {
    block += 2;
    if (state.phase === 'ENEMY_TURN') {
      retainBlockCapThisTurn = Math.max(retainBlockCapThisTurn, block);
    }
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_boss_05',
      detail: '+2 Block on Curse added',
    });
  }
  events.push({ type: 'CURSE_ADDED', cardId, instanceId });
  return {
    ...state,
    addedCursesCount: state.addedCursesCount + 1,
    nextInstanceSeq: state.nextInstanceSeq + 1,
    block,
    retainBlockCapThisTurn,
    discardPile: [...state.discardPile, { instanceId, cardId }],
  };
}

function applyHandRedactions(
  state: CombatState,
  count: number,
  events: CombatEvent[],
): CombatState {
  if (count <= 0 || state.hand.length === 0) return state;
  if (hasRelic(state, 'rel_boss_05')) {
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_boss_05',
      detail: 'Sealed Affidavit blocked Redaction!',
    });
    return state;
  }
  const eligible = state.hand
    .map((c, idx) => ({ idx, redacted: Boolean(c.redacted) }))
    .filter((x) => !x.redacted)
    .map((x) => x.idx);
  if (eligible.length === 0) return state;
  const rolled = shuffle(eligible, state.rngState);
  const picked = new Set(rolled.value.slice(0, Math.min(count, eligible.length)));
  events.push({ type: 'CARDS_REDACTED', count: picked.size });
  return {
    ...state,
    rngState: rolled.nextState,
    hand: state.hand.map((c, idx) => (picked.has(idx) ? { ...c, redacted: true } : c)),
  };
}

function checkBossPhaseShift(state: CombatState, events: CombatEvent[]): CombatState {
  if (state.bossPhase !== 1 || state.phase2Intents.length === 0 || state.targetJuryScore <= 0) {
    return state;
  }
  const halfway = Math.ceil(state.targetJuryScore * 0.5);
  if (state.juryScore < halfway && !state.bossTwistTriggered) {
    return state;
  }
  events.push({ type: 'BOSS_PHASE_SHIFTED', phase: 2, label: 'Closing Rebuttal' });
  return {
    ...state,
    bossPhase: 2,
    witnessIntents: [...state.phase2Intents],
    intentIndex: 0,
    activeLog: appendActiveLog(state.activeLog, 'PHASE 2: Closing Rebuttal!'),
  };
}

function applyDramaDelta(
  state: CombatState,
  dramaDelta: number,
  events: CombatEvent[],
): CombatState {
  if (dramaDelta === 0) return state;

  const preDrama = state.drama;
  const nextDrama = Math.max(0, Math.min(100, preDrama + dramaDelta));
  let energy = state.energy;
  let triggeredRelicsThisTurn = state.triggeredRelicsThisTurn;
  let drawFromTapeRecorder = false;

  if (preDrama < 100 && nextDrama === 100) {
    events.push({ type: 'TOTAL_CIRCUS_TRIGGERED', drama: nextDrama });
    if (
      state.phase === 'PLAYER_TURN' &&
      isTotalCircusBonusActive({ ...state, drama: nextDrama }) &&
      hasRelic(state, 'rel_17')
    ) {
      drawFromTapeRecorder = true;
      events.push({
        type: 'RELIC_TRIGGERED',
        relicId: 'rel_17',
        detail: 'Draw 1 card on TOTAL CIRCUS',
      });
    }
    if (
      isTotalCircusBonusActive({ ...state, drama: nextDrama }) &&
      hasRelic(state, 'rel_11') &&
      !triggeredRelicsThisTurn.includes('rel_11')
    ) {
      energy += 1;
      triggeredRelicsThisTurn = [...triggeredRelicsThisTurn, 'rel_11'];
      events.push({
        type: 'RELIC_TRIGGERED',
        relicId: 'rel_11',
        detail: '+1 Energy at TOTAL CIRCUS',
      });
    }
  }

  const nextState: CombatState = {
    ...state,
    drama: nextDrama,
    energy,
    triggeredRelicsThisTurn,
  };

  return drawFromTapeRecorder ? drawCardsPure(nextState, 1) : nextState;
}

function issueSanction(
  state: CombatState,
  events: CombatEvent[],
  options?: { fromMistrialDeal?: boolean },
): CombatState {
  const sanctionsCount = state.sanctionsCount + 1;
  const sanctionInstanceId = `c_${state.nextInstanceSeq}`;
  const discardPile = [...state.discardPile, { instanceId: sanctionInstanceId, cardId: 'snc_01' }];
  let juryScore = state.juryScore;
  let sweat = state.sweat;
  let energy = state.energy;
  let block = state.block;
  let evidenceStacks = state.evidenceStacks;
  let triggeredRelicsThisTrial = state.triggeredRelicsThisTrial;

  events.push({
    type: 'SANCTION_ISSUED',
    sanctionsCount,
    sanctionInstanceId,
  });

  let retainBlockCapThisTurn = state.retainBlockCapThisTurn ?? 0;
  if (hasRelic(state, 'rel_boss_05')) {
    block += 2;
    if (state.phase === 'ENEMY_TURN') {
      retainBlockCapThisTurn = Math.max(retainBlockCapThisTurn, block);
    }
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_boss_05',
      detail: '+2 Block on Sanction curse',
    });
  }

  const contemptArt = getPrecedent(state, 'prec_contempt_as_art');
  if (contemptArt) {
    const precBonus = isTotalCircusBonusActive(state)
      ? Math.floor(contemptArt.amount * 1.5)
      : contemptArt.amount;
    energy += 1;
    juryScore += precBonus;
    events.push({
      type: 'PRECEDENT_TRIGGERED',
      precedentId: 'prec_contempt_as_art',
      detail: `+1 Energy & +${precBonus} Jury on Sanction`,
    });
  }

  if (hasRelic(state, 'rel_19')) {
    sweat = Math.max(0, sweat - 2);
    block += 2;
    if (state.phase === 'ENEMY_TURN') {
      retainBlockCapThisTurn = Math.max(retainBlockCapThisTurn, block);
    }
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_19',
      detail: 'Cool 2 Sweat & +2 Block on Sanction',
    });
  }

  if (state.judgeRuleId === 'CIRCUS_BENCH' && !state.witnessBroken && !options?.fromMistrialDeal) {
    sweat += 3;
    events.push({
      type: 'JUDGE_RULE_TRIGGERED',
      ruleId: 'CIRCUS_BENCH',
      detail: `${state.judgeName ?? 'Justice Chaos'} slams +3 Sweat on Sanction!`,
    });
  }

  if (state.juryProfileId === 'jury_chaos_lovers') {
    const bonus = isTotalCircusBonusActive(state) ? 6 : 4;
    juryScore += bonus;
    events.push({
      type: 'JURY_PROFILE_TRIGGERED',
      profileId: 'jury_chaos_lovers',
      detail: `${state.juryProfileName ?? 'Jury'} loved the chaos! +${bonus} Jury`,
    });
  }

  return {
    ...state,
    sanctionsCount,
    nextInstanceSeq: state.nextInstanceSeq + 1,
    discardPile,
    juryScore,
    sweat,
    energy,
    block,
    retainBlockCapThisTurn,
    evidenceStacks,
    triggeredRelicsThisTrial,
  };
}

function applyContemptDelta(
  state: CombatState,
  rawContemptDelta: number,
  applyCardRelicReduction: boolean,
  events: CombatEvent[],
): CombatState {
  if (rawContemptDelta === 0) return state;

  const contemptDelta = applyCardRelicReduction
    ? applyRelicContemptReduction(state, rawContemptDelta)
    : rawContemptDelta;
  let contempt = Math.max(0, state.contempt + contemptDelta);
  let energy = state.energy;
  let triggeredRelicsThisTrial = state.triggeredRelicsThisTrial;

  if (
    contempt >= 50 &&
    hasRelic(state, 'rel_03') &&
    !triggeredRelicsThisTrial.includes('rel_03')
  ) {
    energy += 1;
    triggeredRelicsThisTrial = [...triggeredRelicsThisTrial, 'rel_03'];
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_03',
      detail: '+1 Energy at 50+ Contempt',
    });
  }

  let next: CombatState = {
    ...state,
    contempt,
    energy,
    triggeredRelicsThisTrial,
  };

  if (contempt >= 100) {
    next = { ...next, contempt: 0 };
    next = issueSanction(next, events);
  }

  return next;
}

function applyWitnessCrackJuryBonus(state: CombatState, events: CombatEvent[]): CombatState {
  const crackBonus = computeWitnessCrackBonus(state);
  let contempt = state.contempt;
  if (hasWitnessTrait(state, 'trait_loose_lips')) {
    contempt = Math.max(0, contempt - 15);
    events.push({
      type: 'WITNESS_TRAIT_TRIGGERED',
      traitId: 'trait_loose_lips',
      detail: 'Loose Lips! Cracked witness dropped Contempt by 15.',
    });
  }
  if (hasWitnessTrait(state, 'trait_smug')) {
    events.push({
      type: 'WITNESS_TRAIT_TRIGGERED',
      traitId: 'trait_smug',
      detail: 'Smug witness cracked hard! +5 extra Jury.',
    });
  }
  let next: CombatState = {
    ...state,
    witnessBroken: true,
    witnessCrackedThisTrial: true,
    contempt,
    juryScore: state.juryScore + crackBonus,
    block: state.block + (hasRelic(state, 'rel_12') ? 2 : 0),
  };
  if (hasRelic(state, 'rel_12')) {
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_12',
      detail: '+2 Block on Witness Crack',
    });
  }
  if (next.juryProfileId === 'jury_paralegals') {
    events.push({
      type: 'JURY_PROFILE_TRIGGERED',
      profileId: 'jury_paralegals',
      detail: `${next.juryProfileName ?? 'Jury'} noted the crack! +${crackBonus} Jury`,
    });
  }
  events.push({ type: 'WITNESS_CRACKED', bonusJury: crackBonus });
  return next;
}

function checkJurorFlips(state: CombatState, events: CombatEvent[]): CombatState {
  if (state.targetJuryScore <= 0) return state;

  // When individual juror seat perks are feature-flagged off, keep one crisp universal
  // tipping-point moment when winning over Juror #3 (55% Jury): cool up to 3 Sweat.
  if (state.jurorSeats.length === 0) {
    if (state.juryTippingPointTriggered || state.juryScore >= state.targetJuryScore) {
      return state;
    }
    const pct = (state.juryScore / state.targetJuryScore) * 100;
    if (pct < 55) return state;
    const sweatHealed = Math.min(state.sweat, 3);
    events.push({ type: 'JURY_TIPPING_POINT', sweatHealed });
    return {
      ...state,
      sweat: state.sweat - sweatHealed,
      juryTippingPointTriggered: true,
    };
  }

  let current = state;
  let flippedAny = true;
  while (flippedAny) {
    flippedAny = false;
    const pct = (current.juryScore / current.targetJuryScore) * 100;
    const nextSeat = current.jurorSeats.find((seat) => !seat.flipped && pct >= seat.threshold);
    if (!nextSeat) break;

    flippedAny = true;
    const jurorSeats = current.jurorSeats.map((s) =>
      s.seatIndex === nextSeat.seatIndex ? { ...s, flipped: true } : s,
    );
    current = { ...current, jurorSeats };

    let detail = nextSeat.effectSummary;
    switch (nextSeat.typeId) {
      case 'juror_energizer':
        current = { ...current, energy: current.energy + 1 };
        detail = '+1 Energy!';
        break;
      case 'juror_evidence':
        current = { ...current, evidenceStacks: current.evidenceStacks + 1 };
        detail = '+1 Evidence!';
        break;
      case 'juror_drama':
        current = applyDramaDelta(current, 15, events);
        detail = '+15 Drama!';
        break;
      case 'juror_contempt':
        current = { ...current, contempt: Math.max(0, current.contempt - 12) };
        detail = '-12 Contempt!';
        break;
      case 'juror_skeptic': {
        const nextWitness = Math.max(0, current.witnessCredibility - 6);
        current = { ...current, witnessCredibility: nextWitness };
        detail = 'Break 6 Witness Nerve!';
        if (nextWitness === 0 && !current.witnessBroken) {
          current = applyWitnessCrackJuryBonus(current, events);
          detail = 'Break 6 Witness Nerve (CRACKED)!';
        }
        break;
      }
      case 'juror_shield':
        current = { ...current, block: current.block + 5 };
        detail = '+5 Block!';
        break;
    }

    events.push({
      type: 'JUROR_FLIPPED',
      seatIndex: nextSeat.seatIndex,
      jurorId: nextSeat.typeId,
      name: nextSeat.name,
      detail,
    });
  }

  return current;
}

function checkBossTwist(state: CombatState, events: CombatEvent[]): CombatState {
  if (state.targetJuryScore <= 0 || state.juryScore >= state.targetJuryScore) {
    return state;
  }

  let current: CombatState = state;

  for (let step = 0; step < 2; step++) {
    const halfway = Math.ceil(current.targetJuryScore * 0.5);
    const threeQuarter = Math.ceil(current.targetJuryScore * 0.75);

    let twistId: BossTwistId | null = null;
    let twistName = 'Courtroom Bombshell!';
    let detail = '';

    if (!current.bossTwistTriggered && current.bossTwistId !== null && current.juryScore >= halfway) {
      twistId = current.bossTwistId;
      twistName = current.bossTwistName ?? twistName;
      detail = current.bossTwistSummary ?? '';
      current = { ...current, bossTwistTriggered: true };
    } else if (
      !current.bossTwist2Triggered &&
      current.bossTwist2Id !== null &&
      current.juryScore >= threeQuarter
    ) {
      twistId = current.bossTwist2Id;
      twistName = current.bossTwist2Name ?? 'Final Appeal Bombshell!';
      detail = current.bossTwist2Summary ?? '';
      current = { ...current, bossTwist2Triggered: true };
    }

    if (twistId === null) break;

    switch (twistId) {
      case 'twist_gag_order':
        current = { ...current, drama: 0 };
        current = applyContemptDelta(current, 25, false, events);
        break;
      case 'twist_surprise_witness': {
        const nextMax = current.maxWitnessCredibility + 10;
        current = {
          ...current,
          maxWitnessCredibility: nextMax,
          witnessCredibility: nextMax,
          witnessBroken: false,
        };
        break;
      }
      case 'twist_media_leak': {
        current = issueSanction(current, events);
        current = applyDramaDelta(current, 35, events);
        break;
      }
      case 'twist_recount_motion': {
        const extra = Math.max(10, Math.round(current.targetJuryScore * 0.12));
        current = {
          ...current,
          evidenceStacks: 0,
          targetJuryScore: current.targetJuryScore + extra,
        };
        break;
      }
      case 'twist_hostile_bench':
        current = { ...current, block: 0, energy: current.energy + 1 };
        current = applyContemptDelta(current, 30, false, events);
        break;
      case 'twist_jury_walkout':
        current = { ...current, juryScore: Math.max(0, current.juryScore - 15) };
        current = applyContemptDelta(current, 15, false, events);
        break;
      case 'twist_emergency_recess': {
        const healed = Math.min(current.maxWitnessCredibility, current.witnessCredibility + 15);
        current = {
          ...current,
          witnessCredibility: healed,
          witnessBroken: false,
          contempt: 0,
          block: current.block + 6,
        };
        break;
      }
      case 'twist_injunction':
        current = {
          ...current,
          pendingRedactions: current.pendingRedactions + 2,
          energy: current.energy + 1,
        };
        break;
      case 'twist_gag_notice':
        current = addCurseToDiscard(current, 'snc_02', events);
        current = applyDramaDelta(current, -25, events);
        break;
      case 'twist_en_banc': {
        const nextMax = current.maxWitnessCredibility + 10;
        const healed = Math.min(nextMax, current.witnessCredibility + 20);
        current = {
          ...current,
          maxWitnessCredibility: nextMax,
          witnessCredibility: healed,
          witnessBroken: false,
          block: Math.max(0, current.block - 6),
        };
        break;
      }
      case 'twist_record_sealed':
        current = { ...current, evidenceStacks: 0 };
        break;
    }

    events.push({
      type: 'BOSS_TWIST_TRIGGERED',
      twistId,
      name: twistName,
      detail,
    });

    current = {
      ...current,
      activeLog: appendActiveLog(current.activeLog, `MID-FIGHT TWIST: ${twistName} ${detail}`),
    };
    current = checkBossPhaseShift(current, events);
  }

  return current;
}

const MAX_ACTIVE_LOG = 30;

function appendActiveLog(log: string[], entry: string): string[] {
  const next = log.length >= MAX_ACTIVE_LOG ? log.slice(log.length - (MAX_ACTIVE_LOG - 1)) : log;
  return [...next, entry];
}

function checkOutcome(state: CombatState, events: CombatEvent[]): CombatState {
  if (state.juryScore >= state.targetJuryScore) {
    events.push({ type: 'TRIAL_WON', juryScore: state.juryScore, turn: state.turn });
    return { ...state, phase: 'VICTORY' };
  }
  if (state.sweat >= state.maxSweat) {
    events.push({ type: 'TRIAL_LOST', sweat: state.sweat, turn: state.turn });
    return { ...state, phase: 'DEFEAT' };
  }
  return state;
}

export function resolvePlayCard(
  initialState: CombatState,
  handIndex: number,
  roster: RosterData,
): DispatchResult {
  // Step 1: Validate
  if (initialState.phase !== 'PLAYER_TURN') {
    return { state: initialState, events: [] };
  }
  const instance = initialState.hand[handIndex];
  if (instance === undefined) {
    return { state: initialState, events: [] };
  }
  const card = getInstanceCardDef(roster, instance);
  const effectiveCost = getEffectiveCardCost(initialState, card, instance);
  if (initialState.energy < effectiveCost) {
    return { state: initialState, events: [] };
  }

  const events: CombatEvent[] = [];
  const firstPlay = resolveCardEffects(initialState, card, events, {
    instance,
    handIndex,
    effectiveCost,
  });
  let { state } = firstPlay;

  if (firstPlay.issuedSanction && state.phase === 'PLAYER_TURN' && canTriggerShreddedReceipt(state)) {
    state = {
      ...state,
      triggeredRelicsThisTurn: [...state.triggeredRelicsThisTurn, 'rel_09'],
    };
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_09',
      detail: `${card.name} played again for 0 Energy.`,
    });
    state = resolveCardEffects(state, card, events).state;
  }

  // Keep the physical card out of both draw steps, including any reshuffles.
  const cleanInstance = instance.redacted ? { ...instance, redacted: false } : instance;
  if (card.effects.exhaust === true || card.type === 'PRECEDENT') {
    state = { ...state, exhaustPile: [...state.exhaustPile, cleanInstance] };
  } else {
    state = { ...state, discardPile: [...state.discardPile, cleanInstance] };
  }
  return { state, events };
}

function resolveCardEffects(
  initialState: CombatState,
  card: AnyCardDefinition,
  events: CombatEvent[],
  play?: { instance: CardInstance; handIndex: number; effectiveCost: number },
): { state: CombatState; issuedSanction: boolean } {
  const effects = card.effects;
  const isFirstPrecedent =
    card.type === 'PRECEDENT' && !initialState.precedentPlayedThisTrial;

  // Step 2: Pay cost & remove from hand
  const handAfterPlay = play
    ? initialState.hand.filter((_, idx) => idx !== play.handIndex)
    : initialState.hand;
  const usedBrokenWatch =
    play !== undefined &&
    card.cost === 2 &&
    hasRelic(initialState, 'rel_13') &&
    !initialState.triggeredRelicsThisTurn.includes('rel_13');
  const usedDonut =
    play !== undefined &&
    card.id === 'snc_01' &&
    hasRelic(initialState, 'rel_15') &&
    !initialState.triggeredRelicsThisTrial.includes('rel_15');
  const hadBlockBeforePlay = initialState.block > 0;
  let state: CombatState = {
    ...initialState,
    energy: initialState.energy - (play?.effectiveCost ?? 0),
    hand: handAfterPlay,
    triggeredRelicsThisTurn: usedBrokenWatch
      ? [...initialState.triggeredRelicsThisTurn, 'rel_13']
      : initialState.triggeredRelicsThisTurn,
    triggeredRelicsThisTrial: usedDonut
      ? [...initialState.triggeredRelicsThisTrial, 'rel_15']
      : initialState.triggeredRelicsThisTrial,
  };
  if (usedDonut) {
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_15',
      detail: 'Bailiff’s Donut! Contempt Fine cost 0 Energy & +6 Jury',
    });
  }
  if (usedBrokenWatch) {
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_13',
      detail: `${card.name} discounted (-1 Energy)`,
    });
  }
  if (play) {
    events.push({
      type: 'CARD_PLAYED',
      instanceId: play.instance.instanceId,
      cardId: card.id,
      costPaid: play.effectiveCost,
    });
  }

  // Step 3: Snapshot pre-state
  const preEvidence = state.evidenceStacks;
  const preDrama = state.drama;

  // Step 4: Drama update (with prec_play_to_cameras non-recursive trigger)
  const dramaDelta = (effects.drama ?? 0) + getRelicDramaBonus(state, card);
  state = applyDramaDelta(state, dramaDelta, events);
  let precedentDramaJuryBonus = 0;
  if (dramaDelta > 0) {
    const playToCameras = getPrecedent(state, 'prec_play_to_cameras');
    if (playToCameras) {
      precedentDramaJuryBonus = playToCameras.amount;
      const extraDrama = playToCameras.secondaryAmount ?? 0;
      if (extraDrama > 0) {
        state = applyDramaDelta(state, extraDrama, events);
      }
      events.push({
        type: 'PRECEDENT_TRIGGERED',
        precedentId: 'prec_play_to_cameras',
        detail: `+${precedentDramaJuryBonus} Jury & +${extraDrama} Drama`,
      });
    }
  }

  // Step 5: Block & Self-Sweat (including Drama Cash-Out scaling)
  const dramaBlockGain =
    effects.blockFromDramaRatio !== undefined
      ? Math.floor(state.drama * effects.blockFromDramaRatio)
      : 0;
  const blockGain =
    (effects.block ?? 0) +
    (effects.blockPerSanction ?? 0) * state.sanctionsCount +
    dramaBlockGain +
    getRelicBlockBonus(state, card);
  let block = state.block + blockGain;
  if (effects.multiplyBlock !== undefined && effects.multiplyBlock > 1) {
    block = Math.floor(block * effects.multiplyBlock);
  }
  const retainBlockCapThisTurn =
    effects.retainBlockCap !== undefined && effects.retainBlockCap > 0
      ? Math.max(state.retainBlockCapThisTurn ?? 0, effects.retainBlockCap)
      : (state.retainBlockCapThisTurn ?? 0);
  const retainAllBlockThisTurn = Boolean(
    state.retainAllBlockThisTurn || effects.retainAllBlock === true,
  );
  let sweat = state.sweat;
  if (effects.sweat !== undefined) {
    if (effects.sweat > 0) {
      sweat += effects.sweat;
    } else if (effects.sweat < 0) {
      sweat = Math.max(0, sweat + effects.sweat);
    }
  }
  if (effects.sweatCoolFromDramaRatio !== undefined && state.drama > 0) {
    const cool = Math.floor(state.drama * effects.sweatCoolFromDramaRatio);
    if (cool > 0) sweat = Math.max(0, sweat - cool);
  }
  state = { ...state, block, sweat, retainBlockCapThisTurn, retainAllBlockThisTurn };

  // Step 6: Contempt & Sanctions (plus Judge Stickler STRICT_PROCEDURE rule)
  state = applyContemptDelta(state, effects.contempt ?? 0, true, events);
  if (
    state.judgeRuleId === 'STRICT_PROCEDURE' &&
    state.lastPlayedCardType !== null &&
    state.lastPlayedCardType === card.type
  ) {
    const penalty = card.type === 'DEFENSE' ? 5 : 8;
    events.push({
      type: 'JUDGE_RULE_TRIGGERED',
      ruleId: 'STRICT_PROCEDURE',
      detail: `${state.judgeName ?? 'Judge Stickler'}: repeated ${card.type} (+${penalty} Contempt)!`,
    });
    state = applyContemptDelta(state, penalty, false, events);
  }
  const issuedSanction = state.sanctionsCount > initialState.sanctionsCount;
  if (effects.refundEnergyIfSanctioned !== undefined && state.sanctionsCount > 0) {
    state = { ...state, energy: state.energy + effects.refundEnergyIfSanctioned };
  }
  if (effects.refundEnergyAtTotalCircus !== undefined && isTotalCircusBonusActive(state)) {
    state = { ...state, energy: state.energy + effects.refundEnergyAtTotalCircus };
  }
  if (effects.energy !== undefined && effects.energy !== 0) {
    state = { ...state, energy: Math.max(0, state.energy + effects.energy) };
  }
  if (effects.nextTurnEnergyPenalty !== undefined && effects.nextTurnEnergyPenalty > 0) {
    state = {
      ...state,
      nextTurnEnergyPenalty: (state.nextTurnEnergyPenalty ?? 0) + effects.nextTurnEnergyPenalty,
    };
  }

  // Step 7: Evidence & GOTCHA! resolution
  const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
  const gotchaTriggered = isGotchaPayoff && preEvidence > 0;
  let gotchaBonusJury = 0;

  if (gotchaTriggered) {
    const consumedEvidence = preEvidence;
    const relicBonus = getRelicGotchaJuryBonus(state);
    const juryGotchaBonus = state.juryProfileId === 'jury_true_crime' ? 4 : 0;
    const juryPerEv = effects.gotchaJuryPerEvidence ?? GOTCHA_JURY_PER_EVIDENCE;
    gotchaBonusJury = consumedEvidence * juryPerEv + relicBonus + juryGotchaBonus;
    state = {
      ...state,
      evidenceStacks: Math.max(0, state.evidenceStacks - consumedEvidence),
      energy: state.energy + (effects.refundEnergyOnGotcha ?? 0),
    };
    if (relicBonus > 0) {
      events.push({
        type: 'RELIC_TRIGGERED',
        relicId: 'rel_04',
        detail: `+${relicBonus} Jury on GOTCHA!`,
      });
    }
    if (juryGotchaBonus > 0) {
      events.push({
        type: 'JURY_PROFILE_TRIGGERED',
        profileId: 'jury_true_crime',
        detail: `${state.juryProfileName ?? 'Jury'} gasped! +${juryGotchaBonus} Jury on GOTCHA!`,
      });
    }
    events.push({
      type: 'GOTCHA_TRIGGERED',
      cardId: card.id,
      consumedEvidence,
      bonusJury: gotchaBonusJury,
    });
  }

  if (effects.evidence !== undefined && effects.evidence !== 0) {
    let evidenceDelta = effects.evidence;
    let triggeredRelicsThisTurn = state.triggeredRelicsThisTurn;
    if (
      evidenceDelta > 0 &&
      hasRelic(state, 'rel_08') &&
      !triggeredRelicsThisTurn.includes('rel_08')
    ) {
      evidenceDelta += 1;
      triggeredRelicsThisTurn = [...triggeredRelicsThisTurn, 'rel_08'];
      events.push({
        type: 'RELIC_TRIGGERED',
        relicId: 'rel_08',
        detail: '+1 extra Evidence on first setup',
      });
    }
    state = {
      ...state,
      evidenceStacks: Math.max(0, state.evidenceStacks + evidenceDelta),
      triggeredRelicsThisTurn,
    };
  }

  // Step 8: Witness Credibility & Witness Crack
  const blockRatioWitness =
    effects.witnessFromBlockRatio !== undefined
      ? -Math.floor(state.block * effects.witnessFromBlockRatio)
      : 0;
  const hasBlockWitnessBonus = hadBlockBeforePlay ? (effects.witnessIfHasBlock ?? 0) : 0;
  let witnessDelta =
    (effects.witness ?? 0) +
    (effects.witnessPerSanction ?? 0) * state.sanctionsCount +
    blockRatioWitness +
    hasBlockWitnessBonus;
  const redMarkerBonus = getRelicWitnessBonusDamage(state, witnessDelta);
  if (redMarkerBonus !== 0) {
    witnessDelta += redMarkerBonus;
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_14',
      detail: '+2 extra Witness damage',
    });
  }
  const tweedDamage = getTweedWitnessDamage(state, card.type === 'DEFENSE', state.block);
  if (tweedDamage > 0) {
    witnessDelta -= tweedDamage;
    state = {
      ...state,
      triggeredRelicsThisTurn: [...state.triggeredRelicsThisTurn, 'rel_23'],
    };
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_23',
      detail: '-3 Witness Credibility (Tweed Elbow Patch)',
    });
  }
  if (witnessDelta !== 0) {
    let effectiveWitnessDelta = witnessDelta;
    if (
      effectiveWitnessDelta < 0 &&
      hasWitnessTrait(state, 'trait_coached') &&
      state.witnessHitsThisTurn === 0
    ) {
      effectiveWitnessDelta = Math.min(0, effectiveWitnessDelta + 2);
      events.push({
        type: 'WITNESS_TRAIT_TRIGGERED',
        traitId: 'trait_coached',
        detail: 'Well-Coached! Shrugged off 2 nerve damage.',
      });
    }
    const isHit = effectiveWitnessDelta < 0;
    const nextWitness = Math.max(
      0,
      Math.min(state.maxWitnessCredibility, state.witnessCredibility + effectiveWitnessDelta),
    );
    state = {
      ...state,
      witnessCredibility: nextWitness,
      witnessHitsThisTurn: isHit ? state.witnessHitsThisTurn + 1 : state.witnessHitsThisTurn,
    };
    if (isHit && hasWitnessTrait(state, 'trait_over_actor')) {
      state = applyDramaDelta(state, 5, events);
      events.push({
        type: 'WITNESS_TRAIT_TRIGGERED',
        traitId: 'trait_over_actor',
        detail: 'Over-Actor! Gasped dramatically (+5 Drama).',
      });
    }
    if (nextWitness === 0 && !state.witnessBroken) {
      state = applyWitnessCrackJuryBonus(state, events);
    }
  }

  // Step 9: Jury Score
  const isShowman = 'archetype' in card && card.archetype === 'SHOWMAN';
  const isStonewall = 'archetype' in card && card.archetype === 'STONEWALL';
  const isChaosGremlin = 'archetype' in card && card.archetype === 'CHAOS_GREMLIN';
  const showmanTierBonus = computeShowmanTierBonus(
    state,
    state.drama,
    isShowman,
    effects.jury ?? 0,
  );
  const tabloidBonus =
    state.juryProfileId === 'jury_tabloid' && showmanTierBonus > 0
      ? Math.floor(showmanTierBonus / 2)
      : 0;
  if (tabloidBonus > 0) {
    events.push({
      type: 'JURY_PROFILE_TRIGGERED',
      profileId: 'jury_tabloid',
      detail: `${state.juryProfileName ?? 'Jury'} ate it up! +${tabloidBonus} Drama bonus`,
    });
  }

  let juryArchetypeBonus = 0;
  if (state.juryProfileId === 'jury_paralegals' && isStonewall) {
    juryArchetypeBonus += 2;
    events.push({
      type: 'JURY_PROFILE_TRIGGERED',
      profileId: 'jury_paralegals',
      detail: `${state.juryProfileName ?? 'Jury'} respect procedure! +2 Jury`,
    });
  }
  if (state.juryProfileId === 'jury_chaos_lovers' && isChaosGremlin) {
    juryArchetypeBonus += 3;
    events.push({
      type: 'JURY_PROFILE_TRIGGERED',
      profileId: 'jury_chaos_lovers',
      detail: `${state.juryProfileName ?? 'Jury'} cheered the stunt! +3 Jury`,
    });
  }
  const impatientBonus =
    (state.juryProfileId === 'jury_impatient' && state.cardsPlayedThisTurn === 0 ? 2 : 0) +
    (state.mediaFirstCardBonusJury > 0 && state.cardsPlayedThisTurn === 0
      ? state.mediaFirstCardBonusJury
      : 0);
  if (state.juryProfileId === 'jury_impatient' && state.cardsPlayedThisTurn === 0) {
    events.push({
      type: 'JURY_PROFILE_TRIGGERED',
      profileId: 'jury_impatient',
      detail: `${state.juryProfileName ?? 'Jury'} love fast moves! +2 Jury`,
    });
  }
  const fastDocketBonus =
    state.judgeRuleId === 'FAST_DOCKET' && state.turn > 4 ? 2 : 0;
  if (fastDocketBonus > 0) {
    events.push({
      type: 'JUDGE_RULE_TRIGGERED',
      ruleId: 'FAST_DOCKET',
      detail: `${state.judgeName ?? 'Judge Rush'} speeds the docket! +2 Jury`,
    });
  }

  const blockRatioJury =
    effects.juryFromBlockRatio !== undefined
      ? Math.floor(state.block * effects.juryFromBlockRatio)
      : 0;
  const hasBlockJuryBonus = hadBlockBeforePlay ? (effects.juryIfHasBlock ?? 0) : 0;
  const blockThresholdJuryBonus =
    effects.juryIfBlockAtLeast !== undefined &&
    state.block >= (effects.blockThreshold ?? 0)
      ? effects.juryIfBlockAtLeast
      : 0;
  const dramaRatioJury =
    effects.juryFromDramaRatio !== undefined
      ? Math.floor(Math.max(preDrama, state.drama) * effects.juryFromDramaRatio)
      : 0;
  const totalCircusCardBonus =
    isTotalCircusBonusActive(state) && effects.bonusAtTotalCircus !== undefined
      ? effects.bonusAtTotalCircus
      : 0;
  const defenseRelicJuryBonus =
    hadBlockBeforePlay ? getRelicDefenseJuryBonus(initialState, card) : 0;
  if (defenseRelicJuryBonus > 0) {
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_02',
      detail: `+${defenseRelicJuryBonus} Jury on Defense (while holding Block)`,
    });
  }
  const donutJuryBonus = usedDonut ? 6 : 0;
  const chaosFineJuryBonus =
    card.id === 'snc_01' && state.archetype === 'CHAOS_GREMLIN' ? 2 : 0;
  const chaosRelicBonus = getRelicChaosJuryBonus(state, card);
  if (chaosRelicBonus > 0) {
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_18',
      detail: `+${chaosRelicBonus} Jury on Chaos Gremlin card`,
    });
  }

  let precedentCourtJuryBonus = 0;
  if (isFirstPrecedent) {
    state = { ...state, precedentPlayedThisTrial: true };
    if (hasRelic(state, 'rel_boss_03')) {
      precedentCourtJuryBonus += 5;
      events.push({
        type: 'RELIC_TRIGGERED',
        relicId: 'rel_boss_03',
        detail: '-1 Energy & +5 Jury on first Precedent',
      });
    }
    if (state.judgeRuleId === 'PRECEDENT_COURT') {
      state = { ...state, energy: state.energy + 1 };
      precedentCourtJuryBonus += 5;
      events.push({
        type: 'JUDGE_RULE_TRIGGERED',
        ruleId: 'PRECEDENT_COURT',
        detail: `${state.judgeName ?? 'Justice Marshall'} rewarded the ruling! +1 Energy & +5 Jury`,
      });
    }
  }

  const rawJury =
    (effects.jury ?? 0) +
    (effects.juryPerSanction ?? 0) * state.sanctionsCount +
    blockRatioJury +
    hasBlockJuryBonus +
    blockThresholdJuryBonus +
    dramaRatioJury +
    (gotchaTriggered ? gotchaBonusJury : 0) +
    showmanTierBonus +
    juryArchetypeBonus +
    impatientBonus +
    fastDocketBonus +
    totalCircusCardBonus +
    chaosRelicBonus +
    defenseRelicJuryBonus +
    donutJuryBonus +
    chaosFineJuryBonus +
    precedentDramaJuryBonus +
    precedentCourtJuryBonus;

  if (rawJury !== 0) {
    let finalJury =
      rawJury > 0 && isTotalCircusBonusActive(state) ? Math.floor(rawJury * 1.5) : rawJury;
    if (finalJury > 0 && state.judgeRuleId === 'WAKE_UP_JURY' && state.turn % 3 === 0) {
      finalJury = Math.floor(finalJury * 1.25);
      events.push({
        type: 'JUDGE_RULE_TRIGGERED',
        ruleId: 'WAKE_UP_JURY',
        detail: `${state.judgeName ?? 'Judge Snooze'} woke up! +25% Jury!`,
      });
    }
    if (finalJury > 0 && state.turn >= 8) {
      finalJury = Math.floor(finalJury * 1.25);
    }
    state = { ...state, juryScore: state.juryScore + finalJury };
  }

  // Install PRECEDENT ruling if present
  if (effects.installPrecedent) {
    const { id, amount, secondaryAmount } = effects.installPrecedent;
    const existing = state.activePrecedents.find((p) => p.id === id);
    const nextPrecedents: ActivePrecedent[] = existing
      ? state.activePrecedents.map((p) =>
          p.id === id
            ? {
                ...p,
                amount: p.amount + amount,
                ...(secondaryAmount !== undefined
                  ? { secondaryAmount: (p.secondaryAmount ?? 0) + secondaryAmount }
                  : {}),
              }
            : p,
        )
      : [
          ...state.activePrecedents,
          {
            id,
            cardId: card.id,
            amount,
            ...(secondaryAmount !== undefined ? { secondaryAmount } : {}),
          },
        ];
    state = { ...state, activePrecedents: nextPrecedents };
    events.push({ type: 'PRECEDENT_ESTABLISHED', precedentId: id, cardId: card.id, amount });
  }

  // Cash Out Drama resets Drama to 0 AFTER Jury/Block/Sweat-cool scaling and TOTAL CIRCUS ×1.5!
  if (effects.cashOutDrama === true && state.drama > 0) {
    state = { ...state, drama: 0 };
  }
  // Cash Out Block resets Block to 0 AFTER Block→Jury / Block→Nerve scaling!
  if (effects.cashOutBlock === true && state.block > 0) {
    state = { ...state, block: 0 };
  }

  // Flip any individual juror seats crossed by Jury gains on this play
  state = checkJurorFlips(state, events);

  // Trigger Boss mid-fight twist once at 50% Jury (and check Phase 2 shift)
  state = checkBossTwist(state, events);
  state = checkBossPhaseShift(state, events);

  // Step 10: Card Draw (plus clearRedactions & prec_contempt_as_art draw on SANCTION play)
  if (effects.clearRedactions === true) {
    state = {
      ...state,
      hand: state.hand.map((c) => (c.redacted ? { ...c, redacted: false } : c)),
    };
  }
  const sanctionDraw =
    card.type === 'SANCTION' && getPrecedent(state, 'prec_contempt_as_art') ? 1 : 0;
  const drawCount =
    (effects.draw ?? 0) + (gotchaTriggered ? (effects.drawOnGotcha ?? 0) : 0) + sanctionDraw;
  if (drawCount > 0) {
    state = drawCardsPure(state, drawCount);
  }

  // Victory-first outcome applies to each play.
  state = {
    ...state,
    cardsPlayedThisTurn: state.cardsPlayedThisTurn + 1,
    lastPlayedCardType: card.type,
    activeLog: appendActiveLog(state.activeLog, play ? `Played ${card.name}.` : `Repeated ${card.name}.`),
  };
  state = checkOutcome(state, events);

  return { state, issuedSanction };
}

export function resolveUseItem(
  initialState: CombatState,
  slotIndex: number,
  roster: RosterData,
): DispatchResult {
  if (initialState.phase !== 'PLAYER_TURN') {
    return { state: initialState, events: [] };
  }
  const itemId = initialState.itemSlots[slotIndex];
  if (!itemId) {
    return { state: initialState, events: [] };
  }
  const item = getItemById(roster, itemId);
  if (!item) {
    return { state: initialState, events: [] };
  }

  const events: CombatEvent[] = [];
  const nextSlots = initialState.itemSlots.filter((_, idx) => idx !== slotIndex);
  let state: CombatState = { ...initialState, itemSlots: nextSlots };
  const fx = item.effects;

  if (fx.energy !== undefined && fx.energy !== 0) {
    state = { ...state, energy: Math.max(0, state.energy + fx.energy) };
  }
  if (fx.sweat !== undefined && fx.sweat !== 0) {
    state = {
      ...state,
      sweat: fx.sweat > 0 ? state.sweat + fx.sweat : Math.max(0, state.sweat + fx.sweat),
    };
  }
  if (fx.block !== undefined && fx.block > 0) {
    state = { ...state, block: state.block + fx.block };
  }
  if (fx.contempt !== undefined && fx.contempt !== 0) {
    state = applyContemptDelta(state, fx.contempt, false, events);
  }
  if (fx.witness !== undefined && fx.witness !== 0) {
    const nextWitness = Math.max(
      0,
      Math.min(state.maxWitnessCredibility, state.witnessCredibility + fx.witness),
    );
    state = { ...state, witnessCredibility: nextWitness };
    if (nextWitness === 0 && !state.witnessBroken) {
      state = applyWitnessCrackJuryBonus(state, events);
    }
  }
  if (fx.jury !== undefined && fx.jury !== 0) {
    const finalJury =
      fx.jury > 0 && isTotalCircusBonusActive(state) ? Math.floor(fx.jury * 1.5) : fx.jury;
    state = { ...state, juryScore: state.juryScore + finalJury };
  }
  if (fx.discardHandAndDraw !== undefined && fx.discardHandAndDraw > 0) {
    const clearedHand = state.hand.map((c) => (c.redacted ? { ...c, redacted: false } : c));
    state = {
      ...state,
      discardPile: [...state.discardPile, ...clearedHand],
      hand: [],
    };
    state = drawCardsPure(state, fx.discardHandAndDraw);
  } else if (fx.draw !== undefined && fx.draw > 0) {
    state = drawCardsPure(state, fx.draw);
  }

  events.push({ type: 'ITEM_USED', itemId: item.id, slotIndex, detail: item.description });
  state = checkJurorFlips(state, events);
  state = checkBossTwist(state, events);
  state = checkBossPhaseShift(state, events);
  state = {
    ...state,
    activeLog: appendActiveLog(state.activeLog, `Used ${item.name}.`),
  };
  state = checkOutcome(state, events);
  return { state, events };
}

export function canCutMistrialDeal(state: CombatState): boolean {
  return (
    state.phase === 'PLAYER_TURN' &&
    !state.mistrialDealUsed &&
    state.energy >= 2 &&
    state.sweat >= computeMistrialDealTerms(state).threshold
  );
}

export function resolveCutMistrialDeal(initialState: CombatState): DispatchResult {
  if (!canCutMistrialDeal(initialState)) {
    return { state: initialState, events: [] };
  }

  const events: CombatEvent[] = [];
  const nextSweat = Math.floor(initialState.sweat * 0.5);
  const sweatSaved = initialState.sweat - nextSweat;
  const { penalty } = computeMistrialDealTerms(initialState);
  const newTargetJuryScore = initialState.targetJuryScore + penalty;

  let state: CombatState = {
    ...initialState,
    energy: initialState.energy - 2,
    sweat: nextSweat,
    drama: 0,
    contempt: 0,
    targetJuryScore: newTargetJuryScore,
    mistrialDealUsed: true,
  };

  state = issueSanction(state, events, { fromMistrialDeal: true });
  events.push({ type: 'MISTRIAL_DEAL_CUT', sweatSaved, newTargetJuryScore });

  state = {
    ...state,
    activeLog: appendActiveLog(
      state.activeLog,
      `MISTRIAL DEAL! Halved Sweat (-${sweatSaved}), cooled Drama, +1 Sanction, Target +${penalty} Jury.`,
    ),
  };
  state = checkOutcome(state, events);
  return { state, events };
}

export function resolveEndTurn(initialState: CombatState, roster: RosterData): DispatchResult {
  if (initialState.phase !== 'PLAYER_TURN') {
    return { state: initialState, events: [] };
  }

  const events: CombatEvent[] = [];
  let state: CombatState = { ...initialState, phase: 'ENEMY_TURN' };
  const trial = getTrialById(roster, state.trialId);

  // Step 1: Unplayed hand penalties (e.g. Contempt Fine snc_01, Gag Notice snc_02)
  let sweat = state.sweat;
  const handPenalties = getUnplayedHandPenalties(state, roster);
  for (const instance of state.hand) {
    const card = getInstanceCardDef(roster, instance);
    const baseSting = card.effects.unplayedEndOfTurnSweat;
    if (baseSting !== undefined && baseSting > 0) {
      const sting = computeFineSweat(state, baseSting);
      sweat += sting;
      events.push({ type: 'UNPLAYED_SANCTION_STING', cardId: card.id, sweatTaken: sting });
    }
  }

  // Black Espresso Thermos (rel_boss_01): 2 direct Sweat at end of every turn (ignores Block)
  if (hasRelic(state, 'rel_boss_01')) {
    sweat += 2;
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_boss_01',
      detail: '+2 direct Sweat (Black Espresso Thermos)',
    });
  }

  // Step 2: Discard remaining hand (and clear turn-scoped redactions)
  state = {
    ...state,
    sweat,
    nextTurnDrawPenalty: state.nextTurnDrawPenalty + handPenalties.drawPenalty,
    discardPile: [
      ...state.discardPile,
      ...state.hand.map((c) => (c.redacted ? { ...c, redacted: false } : c)),
    ],
    hand: [],
  };
  if (handPenalties.contempt > 0) {
    state = applyContemptDelta(state, handPenalties.contempt, false, events);
  }

  // Step 3: Check Defeat before enemy action
  if (state.sweat >= state.maxSweat) {
    events.push({ type: 'TRIAL_LOST', sweat: state.sweat, turn: state.turn });
    return {
      state: {
        ...state,
        phase: 'DEFEAT',
        activeLog: appendActiveLog(state.activeLog, 'Overwhelmed by end-of-turn Sweat!'),
      },
      events,
    };
  }

  // Step 4: Resolve telegraphed enemy intent
  const activeIntents =
    state.witnessIntents.length > 0 ? state.witnessIntents : trial.intents;
  const intent = activeIntents[state.intentIndex % activeIntents.length];
  if (intent === undefined) {
    throw new Error(`Trial "${trial.id}" has no intents`);
  }

  let incoming = computeBaseEnemySweat(state, intent);
  let enemyContemptDelta = intent.contempt ?? 0;
  if (hasWitnessTrait(state, 'trait_hot_headed')) {
    enemyContemptDelta += 10;
    events.push({
      type: 'WITNESS_TRAIT_TRIGGERED',
      traitId: 'trait_hot_headed',
      detail: 'Hot-Headed! -1 Sweat, +10 Contempt.',
    });
  }
  if (state.witnessBroken) {
    incoming = Math.floor(incoming * 0.5);
  }
  if (isTotalCircusBonusActive(state)) {
    incoming = Math.ceil(incoming * 1.5);
  }
  const blocked = Math.min(state.block, incoming);
  let block = state.block - blocked;
  let unblocked = incoming - blocked;
  if (unblocked > 0 && hasRelic(state, 'rel_boss_02')) {
    unblocked += 1;
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_boss_02',
      detail: '+1 unblocked Sweat (Federal Bar Pin)',
    });
  }
  unblocked = applyRelicEndOfTurnSweatReduction(state, unblocked);

  // Act II tactical intent effects
  let pendingRedactions = state.pendingRedactions;
  if (intent.stripBlock && intent.stripBlock > 0 && block > 0) {
    block = Math.max(0, block - intent.stripBlock);
  }
  let evidenceStacks = state.evidenceStacks;
  if (intent.drainEvidence && intent.drainEvidence > 0 && evidenceStacks > 0) {
    evidenceStacks = Math.max(0, evidenceStacks - intent.drainEvidence);
  }
  let witnessCredibility = state.witnessCredibility;
  if (intent.healWitness && intent.healWitness > 0 && !state.witnessBroken) {
    witnessCredibility = Math.min(
      state.maxWitnessCredibility,
      witnessCredibility + intent.healWitness,
    );
  }
  if (intent.redactCards && intent.redactCards > 0) {
    pendingRedactions += intent.redactCards;
  }

  state = {
    ...state,
    block,
    evidenceStacks,
    witnessCredibility,
    pendingRedactions,
    sweat: state.sweat + unblocked,
  };

  if (intent.addCurseId) {
    state = addCurseToDiscard(state, intent.addCurseId, events);
  }

  const enemyDramaDelta = intent.drama ?? 0;
  state = applyDramaDelta(state, enemyDramaDelta, events);
  state = applyContemptDelta(state, enemyContemptDelta, false, events);

  events.push({
    type: 'ENEMY_ACTION_RESOLVED',
    intentName: intent.name,
    sweatBlocked: blocked,
    sweatTaken: unblocked,
    dramaDelta: enemyDramaDelta,
    contemptDelta: enemyContemptDelta,
  });

  // Step 5: Post-enemy cleanup
  state = checkJurorFlips(state, events);
  state = checkBossTwist(state, events);
  state = checkBossPhaseShift(state, events);
  if (state.witnessBroken) {
    state = {
      ...state,
      witnessBroken: false,
      witnessCredibility: state.maxWitnessCredibility,
    };
    events.push({
      type: 'WITNESS_RECOVERED',
      witnessCredibility: state.maxWitnessCredibility,
    });
  }

  const nextDrama =
    state.judgeRuleId === 'NO_COOLING' ? state.drama : Math.max(0, state.drama - 5);
  if (state.judgeRuleId === 'NO_COOLING' && state.drama > 0) {
    events.push({
      type: 'JUDGE_RULE_TRIGGERED',
      ruleId: 'NO_COOLING',
      detail: `${state.judgeName ?? 'Judge Velvet'} kept Drama hot at ${nextDrama}!`,
    });
  }
  const nextIntentIndex = state.bossPhase === initialState.bossPhase
    ? (state.intentIndex + 1) % activeIntents.length
    : state.intentIndex;
  state = {
    ...state,
    drama: nextDrama,
    intentIndex: nextIntentIndex,
    activeLog: appendActiveLog(
      state.activeLog,
      `${state.prosecutorName ?? trial.prosecutorName} used ${intent.name} (blocked ${blocked}, took ${unblocked} Sweat).`,
    ),
  };

  // Step 6: Victory / Defeat Check (Victory-First)
  state = checkOutcome(state, events);
  if (state.phase === 'VICTORY' || state.phase === 'DEFEAT') {
    return { state, events };
  }

  // Step 7: Start next player turn
  const standingObj = getPrecedent(state, 'prec_standing_objection');
  const relicRetained = getStartOfTurnRetainedBlock(state, state.block);
  const precRetained = standingObj
    ? Math.min(state.block, standingObj.secondaryAmount ?? 0)
    : 0;
  const cardRetained = state.retainAllBlockThisTurn
    ? state.block
    : Math.min(state.block, state.retainBlockCapThisTurn ?? 0);
  const retainedBlock = Math.max(relicRetained, precRetained, cardRetained);
  if (relicRetained > 0 && relicRetained >= cardRetained && relicRetained >= precRetained) {
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_16',
      detail: `Retained ${relicRetained} Block`,
    });
  }
  let turnStartBlock = retainedBlock + (standingObj ? standingObj.amount : 0);
  let turnStartJury = state.juryScore;
  if (retainedBlock > 0 && hasRelic(state, 'rel_22')) {
    turnStartJury += 2;
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_22',
      detail: '+2 Jury for retaining Block',
    });
  }
  let turnStartEvidence = state.evidenceStacks;
  const stareDecisis = getPrecedent(state, 'prec_stare_decisis');
  if (stareDecisis) {
    turnStartEvidence += stareDecisis.amount;
    events.push({
      type: 'PRECEDENT_TRIGGERED',
      precedentId: 'prec_stare_decisis',
      detail: `+${stareDecisis.amount} Evidence`,
    });
  }

  const energyPenalty = state.nextTurnEnergyPenalty ?? 0;
  let nextEnergy = Math.max(0, state.maxEnergy - energyPenalty);
  let triggeredRelicsThisTurn: string[] = [];
  if (state.drama === 100 && hasRelic(state, 'rel_11')) {
    nextEnergy += 1;
    triggeredRelicsThisTurn = ['rel_11'];
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_11',
      detail: '+1 Energy at TOTAL CIRCUS',
    });
  }

  const nextTurn = state.turn + 1;
  let startOfTurnSweat = state.sweat;
  if (hasRelic(state, 'rel_05') && (nextTurn === 4 || nextTurn === 7) && startOfTurnSweat > 0) {
    const cleared = Math.min(5, startOfTurnSweat);
    startOfTurnSweat -= cleared;
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_05',
      detail: `Stress Ball cleared ${cleared} Sweat (Turn ${nextTurn})`,
    });
  }
  let nextPendingRedactions = state.pendingRedactions;
  if (state.judgeRuleId === 'SEALED_RECORD' && (nextTurn === 3 || nextTurn === 5)) {
    nextPendingRedactions += 1;
    events.push({
      type: 'JUDGE_RULE_TRIGGERED',
      ruleId: 'SEALED_RECORD',
      detail: `${state.judgeName ?? 'Judge Blackout'} redacted 1 card!`,
    });
  }
  const baseDraw = 4 + (hasRelic(state, 'rel_boss_02') ? 1 : 0);
  const drawCount = Math.max(1, baseDraw - state.nextTurnDrawPenalty);

  state = {
    ...state,
    turn: nextTurn,
    phase: 'PLAYER_TURN',
    block: turnStartBlock,
    juryScore: turnStartJury,
    evidenceStacks: turnStartEvidence,
    retainBlockCapThisTurn: 0,
    retainAllBlockThisTurn: false,
    sweat: startOfTurnSweat,
    energy: nextEnergy,
    nextTurnEnergyPenalty: 0,
    nextTurnDrawPenalty: 0,
    pendingRedactions: 0,
    triggeredRelicsThisTurn,
    witnessHitsThisTurn: 0,
    cardsPlayedThisTurn: 0,
    lastPlayedCardType: null,
  };
  if (retainedBlock > 0 && hasRelic(state, 'rel_22')) {
    state = checkJurorFlips(state, events);
    state = checkBossTwist(state, events);
    state = checkBossPhaseShift(state, events);
    state = checkOutcome(state, events);
    if (state.phase !== 'PLAYER_TURN') return { state, events };
  }
  state = drawCardsPure(state, drawCount);
  if (nextPendingRedactions > 0) {
    state = applyHandRedactions(state, nextPendingRedactions, events);
  }
  events.push({ type: 'TURN_STARTED', turn: nextTurn, drawnCount: state.hand.length });

  return { state, events };
}
