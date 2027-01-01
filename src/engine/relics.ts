import type { CardInstance } from '../types/cards';
import type { AnyCardDefinition } from './dataLoader';
import type { CombatState } from './state';
import { hasRelic } from './state';

export function canTriggerShreddedReceipt(state: CombatState): boolean {
  return hasRelic(state, 'rel_09') && !state.triggeredRelicsThisTurn.includes('rel_09');
}

export function getEffectiveCardCost(
  state: CombatState,
  card: AnyCardDefinition,
  instance?: Pick<CardInstance, 'redacted'>,
): number {
  let cost = card.cost;
  if (
    card.id === 'snc_01' &&
    hasRelic(state, 'rel_15') &&
    !state.triggeredRelicsThisTrial.includes('rel_15')
  ) {
    cost = 0;
  } else if (
    card.cost === 2 &&
    hasRelic(state, 'rel_13') &&
    !state.triggeredRelicsThisTurn.includes('rel_13')
  ) {
    cost = Math.max(0, cost - 1);
  }
  if (
    card.type === 'PRECEDENT' &&
    !state.precedentPlayedThisTrial &&
    hasRelic(state, 'rel_boss_03')
  ) {
    cost = Math.max(0, cost - 1);
  }
  if (instance?.redacted) {
    cost += 1;
  }
  return cost;
}

export function getRelicDramaBonus(state: CombatState, card: AnyCardDefinition): number {
  if ('archetype' in card && card.archetype === 'SHOWMAN' && hasRelic(state, 'rel_07')) {
    return 5;
  }
  return 0;
}

export function getRelicBlockBonus(_state: CombatState, _card: AnyCardDefinition): number {
  return 0;
}

export function getRelicDefenseJuryBonus(state: CombatState, card: AnyCardDefinition): number {
  if (card.type === 'DEFENSE' && state.block > 0 && hasRelic(state, 'rel_02')) {
    return 2;
  }
  return 0;
}

export function getRelicChaosJuryBonus(state: CombatState, card: AnyCardDefinition): number {
  if ('archetype' in card && card.archetype === 'CHAOS_GREMLIN' && hasRelic(state, 'rel_18')) {
    return 2;
  }
  return 0;
}

export function applyRelicContemptReduction(_state: CombatState, rawDelta: number): number {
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

export function applyRelicEndOfTurnSweatReduction(_state: CombatState, sweat: number): number {
  return sweat;
}

export function getStartOfTurnRetainedBlock(state: CombatState, currentBlock: number): number {
  if (hasRelic(state, 'rel_16')) {
    return Math.min(6, Math.floor(currentBlock * 0.5));
  }
  return 0;
}
