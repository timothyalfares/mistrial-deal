import type { Archetype } from '../types/cards';
import type { EnemyIntent, TrialTier } from '../types/trials';
import type { CombatState } from '../engine/state';

export const JUROR_THRESHOLDS = [20, 40, 60, 80, 100] as const;
/** Minimum Evidence required before GOTCHA! payoff cards light up as a big combo in hand. */
export const GOTCHA_GLOW_THRESHOLD = 3;

export function clampPct(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, (value / max) * 100));
}

export function getDramaTierBadge(drama: number, archetype?: Archetype): string | null {
  if (drama >= 100) return '×1.5';
  if (archetype !== undefined && archetype !== 'SHOWMAN') return null;
  if (drama >= 75) return '+3';
  if (drama >= 50) return '+2';
  if (drama >= 25) return '+1';
  return null;
}

export function formatTrialTierLabel(tier: TrialTier): string {
  switch (tier) {
    case 'MISDEMEANOR':
      return 'Misdemeanor';
    case 'FELONY':
      return 'Felony';
    case 'BOSS':
      return 'Boss';
    case 'FEDERAL_1':
      return 'Federal';
    case 'FEDERAL_2':
      return 'Appellate';
    case 'FEDERAL_BOSS':
      return 'Federal Boss';
  }
}

export function formatEnemyIntentExtras(intent: EnemyIntent): string[] {
  const parts: string[] = [];
  if (intent.redactCards && intent.redactCards > 0) {
    parts.push(`Redact ${intent.redactCards} card${intent.redactCards === 1 ? '' : 's'} (+1E)`);
  }
  if (intent.addCurseId) {
    parts.push(
      intent.addCurseId === 'snc_02' ? 'Add Gag Notice to discard' : 'Add Contempt Fine to discard',
    );
  }
  if (intent.stripBlock && intent.stripBlock > 0) {
    parts.push(`Strip ${intent.stripBlock} Block`);
  }
  if (intent.drainEvidence && intent.drainEvidence > 0) {
    parts.push(`Drain ${intent.drainEvidence} Evidence`);
  }
  if (intent.healWitness && intent.healWitness > 0) {
    parts.push(`Witness recovers ${intent.healWitness} Nerve`);
  }
  return parts;
}

export function computeMistrialDealSweat(sweat: number): {
  nextSweat: number;
  sweatSaved: number;
} {
  const nextSweat = Math.floor(sweat * 0.5);
  return {
    nextSweat,
    sweatSaved: sweat - nextSweat,
  };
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

export interface ActClearStats {
  trialsWon: number;
  totalTurns: number;
  totalSanctions: number;
  deckSize: number;
  upgradedCards: number;
  relicCount: number;
  sweatCleared: number;
  bossJury: number;
  bossTargetJury: number;
  bossTurns: number;
}

/** Act I recap shown in the hold screen between the Act I boss and the Federal Docket. */
export function computeActClearStats(run: {
  trialsWon: number;
  totalTurns: number;
  totalSanctions: number;
  deckCardIds: string[];
  upgradedDeckIndices: number[];
  relicIds: string[];
  activeCombat: CombatState | null;
}): ActClearStats {
  const boss = run.activeCombat;
  return {
    trialsWon: run.trialsWon,
    totalTurns: run.totalTurns,
    totalSanctions: run.totalSanctions,
    deckSize: run.deckCardIds.length,
    upgradedCards: run.upgradedDeckIndices.length,
    relicCount: run.relicIds.length,
    sweatCleared: boss?.sweat ?? 0,
    bossJury: boss?.juryScore ?? 0,
    bossTargetJury: boss?.targetJuryScore ?? 0,
    bossTurns: boss?.turn ?? 0,
  };
}

/** The Act I hold screen shows on every entry to INTER_ACT (including resume) until acknowledged. */
export function shouldShowActClear(phase: string, acknowledged: boolean): boolean {
  return phase === 'INTER_ACT' && !acknowledged;
}
