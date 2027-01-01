import type { RosterData } from './dataLoader';
import { getInstanceCardDef } from './dataLoader';
import { applyRelicEndOfTurnSweatReduction } from './relics';
import type { CombatState } from './state';
import { getClosingArgumentsSweatBonus, getShowmanTierBonus, hasRelic, hasWitnessTrait } from './state';
import type { EnemyIntent } from '../types/trials';

export const GOTCHA_JURY_PER_EVIDENCE = 2;

export function isTotalCircusBonusActive(
  state: Pick<CombatState, 'drama' | 'turn' | 'relicIds'>,
): boolean {
  return state.drama === 100 && (state.turn !== 1 || !state.relicIds.includes('rel_boss_04'));
}

export function getTweedWitnessDamage(state: CombatState, isDefense: boolean, block: number): number {
  return isDefense && block >= 8 && hasRelic(state, 'rel_23') &&
    !state.triggeredRelicsThisTurn.includes('rel_23') ? 3 : 0;
}

export function computeFineSweat(state: CombatState, baseSting: number): number {
  const sting = isTotalCircusBonusActive(state) ? Math.ceil(baseSting * 1.5) : baseSting;
  return applyRelicEndOfTurnSweatReduction(state, sting);
}

export function getUnplayedHandPenalties(state: CombatState, roster: RosterData) {
  let contempt = 0;
  let drawPenalty = 0;
  for (const instance of state.hand) {
    const { effects } = getInstanceCardDef(roster, instance);
    contempt += effects.unplayedEndOfTurnContempt ?? 0;
    drawPenalty += effects.unplayedNextTurnDrawPenalty ?? 0;
  }
  return { contempt, drawPenalty };
}

/**
 * Pure stateless combat math shared by both `preview.ts` and `resolver.ts`
 * so displayed previews cannot drift from actual resolution.
 */
export function computeShowmanTierBonus(
  state: Pick<CombatState, 'juryProfileId'>,
  drama: number,
  isShowman: boolean,
  baseJury: number,
): number {
  const baseBonus = isShowman && baseJury > 0 ? getShowmanTierBonus(drama) : 0;
  if (state.juryProfileId === 'jury_tabloid' && baseBonus > 0) {
    return baseBonus * 2;
  }
  return baseBonus;
}

export function computeWitnessCrackBonus(
  state: Pick<
    CombatState,
    'juryProfileId' | 'judgeRuleId' | 'witnessTraitId' | 'secondWitnessTraitId' | 'drama' | 'turn' | 'relicIds'
  >,
): number {
  let baseCrack = state.juryProfileId === 'jury_paralegals' ? 15 : 10;
  if (hasWitnessTrait(state, 'trait_smug')) {
    baseCrack += 5;
  }
  if (state.judgeRuleId === 'BURDEN_SHIFT') {
    baseCrack += 5;
  }
  return isTotalCircusBonusActive(state) ? Math.floor(baseCrack * 1.5) : baseCrack;
}

export function computeUnplayedFineSweat(state: CombatState, roster: RosterData): number {
  let total = 0;
  for (const instance of state.hand) {
    const card = getInstanceCardDef(roster, instance);
    const baseSting = card.effects.unplayedEndOfTurnSweat;
    if (baseSting !== undefined && baseSting > 0) {
      total += computeFineSweat(state, baseSting);
    }
  }
  return total;
}

export function computeMistrialDealTerms(
  state: Pick<CombatState, 'maxSweat' | 'targetJuryScore'>,
): { threshold: number; penalty: number } {
  return {
    threshold: Math.ceil(state.maxSweat * 0.5),
    penalty: Math.max(15, Math.round(state.targetJuryScore * 0.25)),
  };
}

export function computeBaseEnemySweat(
  state: Pick<
    CombatState,
    'witnessTraitId' | 'secondWitnessTraitId' | 'turn' | 'judgeRuleId' | 'witnessCrackedThisTrial'
  >,
  intent: EnemyIntent,
): number {
  const hotHeaded = hasWitnessTrait(state, 'trait_hot_headed');
  const closingBonus = getClosingArgumentsSweatBonus(state.turn);
  const burdenBonus =
    state.judgeRuleId === 'BURDEN_SHIFT' && !state.witnessCrackedThisTrial ? 2 : 0;
  return (
    (hotHeaded ? Math.max(0, (intent.sweat ?? 0) - 1) : (intent.sweat ?? 0)) +
    closingBonus +
    burdenBonus
  );
}
