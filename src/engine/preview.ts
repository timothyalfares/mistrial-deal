import type { CardInstance } from '../types/cards';
import type { AnyCardDefinition, RosterData } from './dataLoader';
import {
  computeBaseEnemySweat,
  getTweedWitnessDamage,
  getUnplayedHandPenalties,
  isTotalCircusBonusActive,
  computeShowmanTierBonus,
  computeUnplayedFineSweat,
  computeWitnessCrackBonus,
  GOTCHA_JURY_PER_EVIDENCE,
} from './combatMath';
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
} from './relics';
import { resolveEndTurn, resolvePlayCard } from './resolver';
import type { CombatState } from './state';
import { hasWitnessTrait } from './state';
import { hasRelic } from './state';
import type { EnemyIntent } from '../types/trials';

export interface CardPreview {
  cost: number;
  baseJury: number;
  finalJury: number;
  baseBlock: number;
  finalBlock: number;
  evidenceDelta: number;
  witnessDelta: number;
  dramaDelta: number;
  baseContempt: number;
  contemptDelta: number;
  firstCardBonusApplied: boolean;
  willTriggerGotcha: boolean;
  willTriggerTotalCircus: boolean;
  willTriggerSanction: boolean;
  willCrackWitness: boolean;
  repeat?: {
    jury: number;
    block: number;
    sweat: number;
    contempt: number;
    phase: CombatState['phase'];
  };
}

export function previewHandCardOutcome(
  state: CombatState,
  card: AnyCardDefinition,
  handIndex: number,
  roster: RosterData,
): CardPreview {
  const instance = state.hand[handIndex];
  const preview = previewCardOutcome(state, card, instance);
  if (!preview.willTriggerSanction || state.energy < preview.cost || !canTriggerShreddedReceipt(state)) {
    return preview;
  }

  const result = resolvePlayCard(state, handIndex, roster);
  if (!result.events.some((event) => event.type === 'RELIC_TRIGGERED' && event.relicId === 'rel_09')) {
    return preview;
  }
  return {
    ...preview,
    repeat: {
      jury: result.state.juryScore - state.juryScore,
      block: result.state.block - state.block,
      sweat: result.state.sweat - state.sweat,
      contempt: result.state.contempt,
      phase: result.state.phase,
    },
  };
}

export function previewCardOutcome(
  state: CombatState,
  card: AnyCardDefinition,
  instance?: Pick<CardInstance, 'redacted'>,
): CardPreview {
  const fx = card.effects;
  const cost = getEffectiveCardCost(state, card, instance);

  const rawContempt = fx.contempt ?? 0;
  const baseContempt = rawContempt;
  let contemptDelta =
    rawContempt !== 0 ? applyRelicContemptReduction(state, rawContempt) : 0;
  if (
    state.judgeRuleId === 'STRICT_PROCEDURE' &&
    state.lastPlayedCardType !== null &&
    state.lastPlayedCardType === card.type
  ) {
    contemptDelta += card.type === 'DEFENSE' ? 5 : 8;
  }
  const nextContempt = Math.max(0, state.contempt + contemptDelta);
  const willTriggerSanction = nextContempt >= 100;
  const projectedSanctions = state.sanctionsCount + (willTriggerSanction ? 1 : 0);

  const cardDramaDelta = (fx.drama ?? 0) + getRelicDramaBonus(state, card);
  const playToCameras = cardDramaDelta > 0
    ? state.activePrecedents.find((p) => p.id === 'prec_play_to_cameras')
    : undefined;
  const preWitnessDramaDelta = cardDramaDelta + Math.max(0, playToCameras?.secondaryAmount ?? 0);
  const dramaBeforeWitness = Math.max(0, Math.min(100, state.drama + preWitnessDramaDelta));

  const hadBlockBeforePlay = state.block > 0;
  const baseBlock = fx.block ?? 0;
  const dramaBlockGain =
    fx.blockFromDramaRatio !== undefined
      ? Math.floor(dramaBeforeWitness * fx.blockFromDramaRatio)
      : 0;
  const rawBlockGain =
    baseBlock +
    (fx.blockPerSanction ?? 0) * state.sanctionsCount +
    dramaBlockGain +
    getRelicBlockBonus(state, card);
  let projectedBlock = state.block + rawBlockGain;
  if (fx.multiplyBlock !== undefined && fx.multiplyBlock > 1) {
    projectedBlock = Math.floor(projectedBlock * fx.multiplyBlock);
  }
  const finalBlock = projectedBlock - state.block;

  const blockRatioWitness =
    fx.witnessFromBlockRatio !== undefined
      ? -Math.floor(projectedBlock * fx.witnessFromBlockRatio)
      : 0;
  const hasBlockWitnessBonus = hadBlockBeforePlay ? (fx.witnessIfHasBlock ?? 0) : 0;
  let witnessDelta =
    (fx.witness ?? 0) +
    (fx.witnessPerSanction ?? 0) * projectedSanctions +
    blockRatioWitness +
    hasBlockWitnessBonus;
  witnessDelta += getRelicWitnessBonusDamage(state, witnessDelta);
  witnessDelta -= getTweedWitnessDamage(state, card.type === 'DEFENSE', projectedBlock);
  if (witnessDelta < 0 && hasWitnessTrait(state, 'trait_coached') && state.witnessHitsThisTurn === 0) {
    witnessDelta = Math.min(0, witnessDelta + 2);
  }
  const nextWitness = Math.max(
    0,
    Math.min(state.maxWitnessCredibility, state.witnessCredibility + witnessDelta),
  );
  const willCrackWitness =
    witnessDelta !== 0 && nextWitness === 0 && !state.witnessBroken;

  const dramaDelta =
    preWitnessDramaDelta +
    (witnessDelta < 0 && hasWitnessTrait(state, 'trait_over_actor') ? 5 : 0);
  const nextDrama = Math.max(0, Math.min(100, state.drama + dramaDelta));
  const willTriggerTotalCircus = state.drama < 100 && nextDrama === 100;

  const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
  const willTriggerGotcha = isGotchaPayoff && state.evidenceStacks > 0;
  const juryGotchaBonus = state.juryProfileId === 'jury_true_crime' ? 4 : 0;
  const juryPerEv = fx.gotchaJuryPerEvidence ?? GOTCHA_JURY_PER_EVIDENCE;
  const gotchaBonusJury = willTriggerGotcha
    ? state.evidenceStacks * juryPerEv + getRelicGotchaJuryBonus(state) + juryGotchaBonus
    : 0;

  let evidenceDelta = fx.evidence ?? 0;
  if (
    evidenceDelta > 0 &&
    hasRelic(state, 'rel_08') &&
    !state.triggeredRelicsThisTurn.includes('rel_08')
  ) {
    evidenceDelta += 1;
  }

  const isShowman = 'archetype' in card && card.archetype === 'SHOWMAN';
  const isStonewall = 'archetype' in card && card.archetype === 'STONEWALL';
  const isChaosGremlin = 'archetype' in card && card.archetype === 'CHAOS_GREMLIN';
  const showmanTierBonus = computeShowmanTierBonus(state, nextDrama, isShowman, fx.jury ?? 0);
  const juryArchetypeBonus =
    (state.juryProfileId === 'jury_paralegals' && isStonewall ? 2 : 0) +
    (state.juryProfileId === 'jury_chaos_lovers' && isChaosGremlin ? 3 : 0);
  const impatientBonus =
    (state.juryProfileId === 'jury_impatient' && state.cardsPlayedThisTurn === 0 ? 2 : 0) +
    (state.mediaFirstCardBonusJury > 0 && state.cardsPlayedThisTurn === 0
      ? state.mediaFirstCardBonusJury
      : 0);
  const fastDocketBonus =
    state.judgeRuleId === 'FAST_DOCKET' && state.turn > 4 ? 2 : 0;
  const blockRatioJury =
    fx.juryFromBlockRatio !== undefined
      ? Math.floor(projectedBlock * fx.juryFromBlockRatio)
      : 0;
  const hasBlockJuryBonus = hadBlockBeforePlay ? (fx.juryIfHasBlock ?? 0) : 0;
  const blockThresholdJuryBonus =
    fx.juryIfBlockAtLeast !== undefined &&
    projectedBlock >= (fx.blockThreshold ?? 0)
      ? fx.juryIfBlockAtLeast
      : 0;
  const dramaRatioJury =
    fx.juryFromDramaRatio !== undefined
      ? Math.floor(Math.max(state.drama, nextDrama) * fx.juryFromDramaRatio)
      : 0;
  const isFirstPrecedent = card.type === 'PRECEDENT' && !state.precedentPlayedThisTrial;
  const precedentBonus =
    (isFirstPrecedent && hasRelic(state, 'rel_boss_03') ? 5 : 0) +
    (isFirstPrecedent && state.judgeRuleId === 'PRECEDENT_COURT' ? 5 : 0);
  const precedentDramaJury = playToCameras?.amount ?? 0;

  const totalCircusAllowed = isTotalCircusBonusActive({ ...state, drama: nextDrama });
  const totalCircusCardBonus =
    totalCircusAllowed && nextDrama === 100 && fx.bonusAtTotalCircus !== undefined
      ? fx.bonusAtTotalCircus
      : 0;
  const chaosRelicBonus = getRelicChaosJuryBonus(state, card);
  const defenseRelicJuryBonus =
    state.block > 0 ? getRelicDefenseJuryBonus(state, card) : 0;
  const donutJuryBonus =
    card.id === 'snc_01' &&
    hasRelic(state, 'rel_15') &&
    !state.triggeredRelicsThisTrial.includes('rel_15')
      ? 6
      : 0;
  const chaosFineJuryBonus =
    card.id === 'snc_01' && state.archetype === 'CHAOS_GREMLIN' ? 2 : 0;

  const firstCardBonusApplied = impatientBonus > 0;
  const baseJury = fx.jury ?? 0;
  const rawJury =
    baseJury +
    (fx.juryPerSanction ?? 0) * projectedSanctions +
    blockRatioJury +
    hasBlockJuryBonus +
    blockThresholdJuryBonus +
    dramaRatioJury +
    gotchaBonusJury +
    showmanTierBonus +
    juryArchetypeBonus +
    impatientBonus +
    fastDocketBonus +
    totalCircusCardBonus +
    chaosRelicBonus +
    defenseRelicJuryBonus +
    donutJuryBonus +
    chaosFineJuryBonus +
    precedentBonus +
    precedentDramaJury;
  let finalJury =
    rawJury > 0 && totalCircusAllowed && nextDrama === 100 ? Math.floor(rawJury * 1.5) : rawJury;
  if (finalJury > 0 && state.judgeRuleId === 'WAKE_UP_JURY' && state.turn % 3 === 0) {
    finalJury = Math.floor(finalJury * 1.25);
  }
  if (finalJury > 0 && state.turn >= 8) {
    finalJury = Math.floor(finalJury * 1.25);
  }

  return {
    cost,
    baseJury,
    finalJury,
    baseBlock,
    finalBlock,
    evidenceDelta,
    witnessDelta,
    dramaDelta,
    baseContempt,
    contemptDelta,
    firstCardBonusApplied,
    willTriggerGotcha,
    willTriggerTotalCircus,
    willTriggerSanction,
    willCrackWitness,
  };
}

export interface IntentPreview {
  baseSweat: number;
  effectiveSweat: number;
  blocked: number;
  unblocked: number;
  dramaDelta: number;
  contemptDelta: number;
  halvedByCrack: boolean;
  amplifiedByCircus: boolean;
}

export function previewEndTurnOutcome(state: CombatState, roster: RosterData) {
  const result = resolveEndTurn(state, roster);
  const finesSweat = result.events.reduce(
    (total, event) => total + (event.type === 'UNPLAYED_SANCTION_STING' ? event.sweatTaken : 0),
    0,
  );
  return {
    incomingSweat: Math.max(0, result.state.sweat - state.sweat),
    isLethal: state.phase === 'PLAYER_TURN' && result.state.phase === 'DEFEAT',
    finesSweat,
    handPenalties: state.phase === 'PLAYER_TURN'
      ? getUnplayedHandPenalties(state, roster)
      : { contempt: 0, drawPenalty: 0 },
  };
}

export function previewEnemyIntent(state: CombatState, intent: EnemyIntent): IntentPreview {
  const hotHeaded = hasWitnessTrait(state, 'trait_hot_headed');
  const baseSweat = computeBaseEnemySweat(state, intent);
  let incoming = baseSweat;
  const halvedByCrack = state.witnessBroken && incoming > 0;
  if (state.witnessBroken) {
    incoming = Math.floor(incoming * 0.5);
  }
  const amplifiedByCircus = isTotalCircusBonusActive(state) && incoming > 0;
  if (amplifiedByCircus) {
    incoming = Math.ceil(incoming * 1.5);
  }
  const blocked = Math.min(state.block, incoming);
  let unblocked = incoming - blocked;
  if (unblocked > 0 && hasRelic(state, 'rel_boss_02')) {
    unblocked += 1;
  }
  unblocked = applyRelicEndOfTurnSweatReduction(state, unblocked);

  return {
    baseSweat,
    effectiveSweat: incoming,
    blocked,
    unblocked,
    dramaDelta: intent.drama ?? 0,
    contemptDelta: (intent.contempt ?? 0) + (hotHeaded ? 10 : 0),
    halvedByCrack,
    amplifiedByCircus,
  };
}

/**
 * Computes the exact end-of-turn Sweat sting from unplayed Penalty/Sanction cards in hand
 * (e.g. Contempt Fine `snc_01`), matching `resolveEndTurn` including `TOTAL CIRCUS` ×1.5
 * and `rel_05` (Stress Ball) reduction.
 */
export function previewUnplayedFinesSweat(state: CombatState, roster: RosterData): number {
  return computeUnplayedFineSweat(state, roster);
}

/**
 * Computes the Jury bonus granted when cracking the current witness to 0 Poise,
 * matching `applyWitnessCrackJuryBonus` (`jury_paralegals`, `trait_smug`, `TOTAL CIRCUS`).
 */
export function getWitnessCrackBonus(state: CombatState): number {
  return computeWitnessCrackBonus(state);
}
