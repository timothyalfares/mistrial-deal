export interface RngResult<T> {
  value: T;
  nextState: number;
}

/**
 * Pure Mulberry32 step. Advances uint32 RNG state deterministically with zero hidden state.
 */
export function nextFloat(rngState: number): RngResult<number> {
  const nextState = (rngState + 0x6d2b79f5) >>> 0;
  let t = nextState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState };
}

/**
 * Pure Fisher-Yates shuffle driven solely by the supplied rngState.
 */
export function shuffle<T>(items: readonly T[], rngState: number): RngResult<T[]> {
  const copy = [...items];
  let currentState = rngState >>> 0;
  for (let i = copy.length - 1; i > 0; i--) {
    const step = nextFloat(currentState);
    currentState = step.nextState;
    const j = Math.floor(step.value * (i + 1));
    const itemI = copy[i];
    const itemJ = copy[j];
    if (itemI !== undefined && itemJ !== undefined) {
      copy[i] = itemJ;
      copy[j] = itemI;
    }
  }
  return { value: copy, nextState: currentState };
}
