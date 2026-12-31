import type { CombatState } from './state';

export function assertCombatInvariants(state: CombatState, initialDeckSize: number): void {
  const failures: string[] = [];

  if (state.drama < 0 || state.drama > 100) {
    failures.push(`drama out of bounds [0,100]: ${state.drama}`);
  }
  if (state.contempt < 0 || state.contempt >= 100) {
    failures.push(`contempt out of bounds [0,99]: ${state.contempt}`);
  }
  if (
    state.witnessCredibility < 0 ||
    state.witnessCredibility > state.maxWitnessCredibility
  ) {
    failures.push(
      `witnessCredibility out of bounds [0,${state.maxWitnessCredibility}]: ${state.witnessCredibility}`,
    );
  }
  if (state.energy < 0) {
    failures.push(`negative energy: ${state.energy}`);
  }
  if (state.sweat < 0) {
    failures.push(`negative sweat: ${state.sweat}`);
  }
  if (state.block < 0) {
    failures.push(`negative block: ${state.block}`);
  }
  if (state.evidenceStacks < 0) {
    failures.push(`negative evidenceStacks: ${state.evidenceStacks}`);
  }
  if (state.sanctionsCount < 0) {
    failures.push(`negative sanctionsCount: ${state.sanctionsCount}`);
  }

  const allCards = [
    ...state.drawPile,
    ...state.hand,
    ...state.discardPile,
    ...state.exhaustPile,
  ];
  const expectedTotal =
    initialDeckSize + state.sanctionsCount + (state.addedCursesCount ?? 0);
  if (allCards.length !== expectedTotal) {
    failures.push(
      `card conservation violated: got ${allCards.length} cards, expected ${expectedTotal} (${initialDeckSize} + ${state.sanctionsCount} sanctions + ${state.addedCursesCount ?? 0} curses)`,
    );
  }
  if ((state.itemSlots?.length ?? 0) > (state.maxItemSlots ?? 2)) {
    failures.push(
      `itemSlots exceeded maxItemSlots: ${state.itemSlots.length} > ${state.maxItemSlots}`,
    );
  }

  const seenIds = new Set<string>();
  for (const card of allCards) {
    if (seenIds.has(card.instanceId)) {
      failures.push(`duplicate CardInstance id detected: ${card.instanceId}`);
    }
    seenIds.add(card.instanceId);
  }

  if (failures.length > 0) {
    throw new Error(`Combat invariant violation:\n- ${failures.join('\n- ')}`);
  }
}
