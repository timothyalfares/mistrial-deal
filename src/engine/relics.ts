import type { AnyCardDefinition } from './dataLoader';
import type { CombatState } from './state';
import { hasRelic } from './state';

export function getEffectiveCardCost(state: CombatState, card: AnyCardDefinition): number {
  let cost = card.cost;
  if (
    card.cost === 2 &&
    hasRelic(state, 'rel_13') &&
    !state.triggeredRelicsThisTurn.includes('rel_13')
  ) {
    cost = Math.max(0, cost - 1);
  }
  return cost;
}

export function getRelicDramaBonus(state: CombatState, card: AnyCardDefinition): number {
  if ('archetype' in card && card.archetype === 'SHOWMAN' && hasRelic(state, 'rel_07')) {
    return 5;
  }
  return 0;
}

export function getRelicBlockBonus(state: CombatState, card: AnyCardDefinition): number {
  if ('archetype' in card && card.archetype === 'STONEWALL' && hasRelic(state, 'rel_02')) {
    return 1;
  }
  return 0;
}

export function getRelicChaosJuryBonus(state: CombatState, card: AnyCardDefinition): number {
  if ('archetype' in card && card.archetype === 'CHAOS_GREMLIN' && hasRelic(state, 'rel_18')) {
    return 3;
  }
  return 0;
}

export function applyRelicContemptReduction(state: CombatState, rawDelta: number): number {
  if (rawDelta > 0 && hasRelic(state, 'rel_15')) {
    return Math.max(0, rawDelta - 3);
  }
  return rawDelta;
}

export function getRelicWitnessBonusDamage(state: CombatState, rawDelta: number): number {
  if (rawDelta < 0 && hasRelic(state, 'rel_14')) {
    return -2;
  }
  return 0;
}

export function getRelicGotchaJuryBonus(state: CombatState): number {
  return hasRelic(state, 'rel_04') ? 4 : 0;
}

export function applyRelicEndOfTurnSweatReduction(state: CombatState, sweat: number): number {
  if (sweat > 0 && hasRelic(state, 'rel_05')) {
    return Math.max(0, sweat - 1);
  }
  return sweat;
}

export function getStartOfTurnRetainedBlock(state: CombatState, currentBlock: number): number {
  if (hasRelic(state, 'rel_16')) {
    return Math.min(currentBlock, 2);
  }
  return 0;
}
