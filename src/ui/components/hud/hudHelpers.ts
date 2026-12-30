import { clampPct, JUROR_THRESHOLDS } from '../../combatViewHelpers';

export type SeatStatus = 'convinced' | 'leaning' | 'shocked' | 'idle';

/** Sweat gauge turns red at/above this percentage of max Sweat. */
export const SWEAT_DANGER_PCT = 60;

export interface RingModel {
  /** 0..1 current fill fraction. */
  fraction: number;
  /** 0..1 projected fill fraction after incoming end-of-turn intents. */
  projectedFraction: number;
  /** True when the projected fraction strictly exceeds current fraction. */
  hasProjection: boolean;
  /** Optional reference notch position (0..1), e.g. 0.5 on Sweat for Mistrial Deal. */
  notchFraction?: number;
  /** Optional short badge when projected value crosses a critical threshold. */
  thresholdPip: string | null;
  danger: boolean;
  circus: boolean;
}

export function sweatRing(
  sweat: number,
  maxSweat: number,
  incomingSweat = 0,
): RingModel {
  const pct = clampPct(sweat, maxSweat);
  const projectedVal = Math.max(sweat, sweat + Math.max(0, incomingSweat));
  const projectedPct = clampPct(projectedVal, maxSweat);
  const lethal = maxSweat > 0 && incomingSweat > 0 && sweat + incomingSweat >= maxSweat;
  return {
    fraction: pct / 100,
    projectedFraction: projectedPct / 100,
    hasProjection: projectedPct > pct,
    notchFraction: 0.5,
    thresholdPip: lethal ? 'KO!' : null,
    danger: pct >= SWEAT_DANGER_PCT || lethal,
    circus: false,
  };
}

export function dramaRing(drama: number, incomingDrama = 0): RingModel {
  const pct = clampPct(drama, 100);
  const projectedPct = clampPct(drama + Math.max(0, incomingDrama), 100);
  const willCircus = drama < 100 && incomingDrama > 0 && drama + incomingDrama >= 100;
  return {
    fraction: pct / 100,
    projectedFraction: projectedPct / 100,
    hasProjection: projectedPct > pct,
    thresholdPip: willCircus ? 'CIRCUS!' : null,
    danger: false,
    circus: drama >= 100,
  };
}

export function contemptRing(contempt: number, incomingContempt = 0): RingModel {
  const pct = clampPct(contempt, 100);
  const projectedPct = clampPct(contempt + Math.max(0, incomingContempt), 100);
  const willSanction = incomingContempt > 0 && contempt + incomingContempt >= 100;
  return {
    fraction: pct / 100,
    projectedFraction: projectedPct / 100,
    hasProjection: projectedPct > pct,
    thresholdPip: willSanction ? 'SANCT!' : null,
    danger: false,
    circus: false,
  };
}

/** Circumference helper for an SVG ring of the given radius. */
export function ringDashOffset(fraction: number, radius: number): number {
  const c = 2 * Math.PI * radius;
  const f = Math.max(0, Math.min(1, fraction));
  return c * (1 - f);
}

/** Status of one juror seat given jury progress (0..100). */
export function seatStatus(
  juryPct: number,
  threshold: number,
  opts: { flipped?: boolean; circus?: boolean } = {},
): SeatStatus {
  if (opts.flipped || juryPct >= threshold) return 'convinced';
  if (opts.circus) return 'shocked';
  if (juryPct > 0 && juryPct >= threshold - 12) return 'leaning';
  return 'idle';
}

export function seatStatuses(juryPct: number, circus: boolean): SeatStatus[] {
  return JUROR_THRESHOLDS.map((t) => seatStatus(juryPct, t, { circus }));
}

/** Positions (in %) of `count` pips on a ring around the seal; first pip at 12 o'clock, clockwise. */
export function pipRingPositions(count: number): Array<{ left: number; top: number }> {
  if (count <= 0) return [];
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * 2 * Math.PI - Math.PI / 2;
    return {
      // `+ 0` normalises -0 to 0.
      left: Number((50 + 50 * Math.cos(angle)).toFixed(2)) + 0,
      top: Number((50 + 50 * Math.sin(angle)).toFixed(2)) + 0,
    };
  });
}

export type EndTurnTone = 'normal' | 'fine' | 'lethal';

export function endTurnTone(lethal: boolean, fineStingTotal: number): EndTurnTone {
  if (lethal) return 'lethal';
  return fineStingTotal > 0 ? 'fine' : 'normal';
}

export type DealStampState = 'ready' | 'need_energy' | 'need_sweat';

export function dealStampState(
  ready: boolean,
  sweat: number,
  threshold: number,
): DealStampState {
  if (ready) return 'ready';
  return sweat >= threshold ? 'need_energy' : 'need_sweat';
}
