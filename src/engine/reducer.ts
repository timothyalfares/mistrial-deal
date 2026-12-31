import type { RosterData } from './dataLoader';
import {
  resolveCutMistrialDeal,
  resolveEndTurn,
  resolvePlayCard,
  resolveUseItem,
} from './resolver';
import type { CombatAction, CombatState, DispatchResult } from './state';

export function dispatch(
  state: CombatState,
  action: CombatAction,
  roster: RosterData,
): DispatchResult {
  switch (action.type) {
    case 'PLAY_CARD':
      return resolvePlayCard(state, action.handIndex, roster);
    case 'USE_ITEM':
      return resolveUseItem(state, action.slotIndex, roster);
    case 'CUT_MISTRIAL_DEAL':
      return resolveCutMistrialDeal(state);
    case 'END_TURN':
      return resolveEndTurn(state, roster);
  }
}
