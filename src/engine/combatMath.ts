import type { RosterData } from './dataLoader';
import { getInstanceCardDef } from './dataLoader';
import { applyRelicEndOfTurnSweatReduction } from './relics';
import type { CombatState } from './state';
import { getClosingArgumentsSweatBonus, getShowmanTierBonus, hasRelic, hasWitnessTrait } from './state';
import type { EnemyIntent } from '../types/trials';

export const GOTCHA_JURY_PER_EVIDENCE = 2;

export function isTotalCircusBonusActive(
  state: Pick<CombatState, 'drama'>,
): boolean {
  return state.drama === 100;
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
  _state: Pick<CombatState, 'juryProfileId'>,
  drama: number,
  isShowman: boolean,
  baseJury: number,
): number {
  return isShowman && baseJury > 0 ? getShowmanTierBonus(drama) : 0;
}

export function computeTabloidDramaJuryBonus(
  state: Pick<CombatState, 'juryProfileId'>,
  drama: number,
): number {
  if (state.juryProfileId !== 'jury_tabloid') return 0;
  if (drama >= 100) return 2;
  if (drama >= 50) return 1;
  return 0;
}

export function computeWitnessCrackBonus(
  state: Pick<
    CombatState,
    'juryProfileId' | 'judgeRuleId' | 'witnessTraitId' | 'secondWitnessTraitId' | 'drama' | 'turn' | 'relicIds'
  >,
): number {
  let baseCrack = state.juryProfileId === 'jury_true_crime' ? 12 : 8;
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
