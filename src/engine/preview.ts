import type { AnyCardDefinition } from './dataLoader';
import {
  applyRelicContemptReduction,
  applyRelicEndOfTurnSweatReduction,
  getEffectiveCardCost,
  getRelicBlockBonus,
  getRelicChaosJuryBonus,
  getRelicDramaBonus,
  getRelicGotchaJuryBonus,
  getRelicWitnessBonusDamage,
} from './relics';
import type { CombatState } from './state';
import {
  getClosingArgumentsSweatBonus,
  getShowmanTierBonus,
  hasRelic,
} from './state';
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
}

export function previewCardOutcome(state: CombatState, card: AnyCardDefinition): CardPreview {
  const fx = card.effects;
  const cost = getEffectiveCardCost(state, card);

  const baseBlock = fx.block ?? 0;
  const finalBlock =
    baseBlock +
    (fx.blockPerSanction ?? 0) * state.sanctionsCount +
    getRelicBlockBonus(state, card);
  const projectedBlock = state.block + finalBlock;

  const rawContempt = fx.contempt ?? 0;
  const baseContempt = rawContempt;
  let contemptDelta =
    rawContempt !== 0 ? applyRelicContemptReduction(state, rawContempt) : 0;
  if (
    state.judgeRuleId === 'STRICT_PROCEDURE' &&
    state.lastPlayedCardType !== null &&
    state.lastPlayedCardType === card.type
  ) {
    contemptDelta += 8;
  }
  const nextContempt = Math.max(0, state.contempt + contemptDelta);
  const willTriggerSanction = nextContempt >= 100;
  const projectedSanctions = state.sanctionsCount + (willTriggerSanction ? 1 : 0);

  let witnessDelta =
    (fx.witness ?? 0) + (fx.witnessPerSanction ?? 0) * projectedSanctions;
  witnessDelta += getRelicWitnessBonusDamage(state, witnessDelta);
  if (witnessDelta < 0 && state.witnessTraitId === 'trait_coached' && state.witnessHitsThisTurn === 0) {
    witnessDelta = Math.min(0, witnessDelta + 2);
  }
  const nextWitness = Math.max(
    0,
    Math.min(state.maxWitnessCredibility, state.witnessCredibility + witnessDelta),
  );
  const willCrackWitness =
    witnessDelta !== 0 && nextWitness === 0 && !state.witnessBroken;

  const dramaDelta =
    (fx.drama ?? 0) +
    getRelicDramaBonus(state, card) +
    (witnessDelta < 0 && state.witnessTraitId === 'trait_over_actor' ? 5 : 0);
  const nextDrama = Math.max(0, Math.min(100, state.drama + dramaDelta));
  const willTriggerTotalCircus = state.drama < 100 && nextDrama === 100;

  const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
  const willTriggerGotcha = isGotchaPayoff && state.evidenceStacks > 0;
  const juryGotchaBonus = state.juryProfileId === 'jury_true_crime' ? 4 : 0;
  const gotchaBonusJury = willTriggerGotcha
    ? state.evidenceStacks * 3 + getRelicGotchaJuryBonus(state) + juryGotchaBonus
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
  const baseShowmanTierBonus =
    isShowman && (fx.jury ?? 0) > 0 ? getShowmanTierBonus(nextDrama) : 0;
  const showmanTierBonus =
    state.juryProfileId === 'jury_tabloid' && baseShowmanTierBonus > 0
      ? baseShowmanTierBonus * 2
      : baseShowmanTierBonus;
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
  const totalCircusCardBonus =
    nextDrama === 100 && fx.bonusAtTotalCircus !== undefined ? fx.bonusAtTotalCircus : 0;
  const chaosRelicBonus = getRelicChaosJuryBonus(state, card);

  const firstCardBonusApplied = impatientBonus > 0;
  const baseJury = fx.jury ?? 0;
  const rawJury =
    baseJury +
    (fx.juryPerSanction ?? 0) * projectedSanctions +
    blockRatioJury +
    gotchaBonusJury +
    showmanTierBonus +
    juryArchetypeBonus +
    impatientBonus +
    fastDocketBonus +
    totalCircusCardBonus +
    chaosRelicBonus;
  let finalJury =
    rawJury > 0 && nextDrama === 100 ? Math.floor(rawJury * 1.5) : rawJury;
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

export function previewEnemyIntent(state: CombatState, intent: EnemyIntent): IntentPreview {
  const hotHeaded = state.witnessTraitId === 'trait_hot_headed';
  const closingBonus = getClosingArgumentsSweatBonus(state.turn);
  const baseSweat =
    (hotHeaded ? Math.max(0, (intent.sweat ?? 0) - 2) : (intent.sweat ?? 0)) + closingBonus;
  let incoming = baseSweat;
  const halvedByCrack = state.witnessBroken && incoming > 0;
  if (state.witnessBroken) {
    incoming = Math.floor(incoming * 0.5);
  }
  const amplifiedByCircus = state.drama === 100 && incoming > 0;
  if (state.drama === 100) {
    incoming = Math.ceil(incoming * 1.5);
  }
  const blocked = Math.min(state.block, incoming);
  let unblocked = incoming - blocked;
  unblocked = applyRelicEndOfTurnSweatReduction(state, unblocked);

  return {
    baseSweat,
    effectiveSweat: incoming,
    blocked,
    unblocked,
    dramaDelta: intent.drama ?? 0,
    contemptDelta: (intent.contempt ?? 0) + (hotHeaded ? 6 : 0),
    halvedByCrack,
    amplifiedByCircus,
  };
}
