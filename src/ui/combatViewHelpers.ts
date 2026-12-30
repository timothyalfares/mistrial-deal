import type { CombatState } from '../engine/state';

export const JUROR_THRESHOLDS = [20, 40, 60, 80, 100] as const;
/** Minimum Evidence required before GOTCHA! payoff cards light up as a big combo in hand. */
export const GOTCHA_GLOW_THRESHOLD = 3;

export function clampPct(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, (value / max) * 100));
}

export function getDramaTierBadge(drama: number): string | null {
  if (drama >= 100) return '×1.5';
  if (drama >= 75) return '+4';
  if (drama >= 50) return '+2';
  if (drama >= 25) return '+1';
  return null;
}

export function getMistrialDealTerms(state: Pick<CombatState, 'maxSweat' | 'targetJuryScore'>): {
  threshold: number;
  penalty: number;
} {
  return {
    threshold: Math.ceil(state.maxSweat * 0.5),
    penalty: Math.max(15, Math.round(state.targetJuryScore * 0.25)),
  };
}
