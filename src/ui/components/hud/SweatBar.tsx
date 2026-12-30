import type { ReactNode } from 'react';
import { FlameIcon } from '../Icons';
import type { RingModel } from './hudHelpers';

interface SweatBarProps {
  sweat: number;
  maxSweat: number;
  model: RingModel;
  bump?: boolean;
  onClick?: () => void;
  compact?: boolean;
  /** Slot for FloatingPopups anchored to Sweat. */
  children?: ReactNode;
}

/** Horizontal player survival gauge ("HP" limit — lose when Sweat hits max). */
export function SweatBar({
  sweat,
  maxSweat,
  model,
  bump = false,
  onClick,
  compact = false,
  children,
}: SweatBarProps) {
  const notchPct = model.notchFraction !== undefined ? model.notchFraction * 100 : null;
  const className = [
    'hud-sweat-bar',
    compact ? 'hud-sweat-bar--compact' : '',
    model.danger ? 'hud-sweat-bar--danger' : '',
    bump ? 'hud-meter-pop' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      aria-label={`Sweat ${sweat} of ${maxSweat}${model.danger ? ' (danger)' : ''}. Lose at ${maxSweat}.`}
    >
      {children}
      <span className="hud-sweat-bar__head">
        <span className="hud-sweat-bar__label">
          <FlameIcon size={compact ? 9 : 11} /> Sweat
        </span>
        <span className="hud-sweat-bar__val tnum">
          <strong>{sweat}</strong>/{maxSweat}
        </span>
      </span>
      <span className="hud-sweat-bar__track">
        {model.hasProjection && (
          <span
            className="hud-sweat-bar__ghost"
            style={{ transform: `scaleX(${model.projectedFraction})` }}
            aria-hidden="true"
          />
        )}
        <span
          className="hud-sweat-bar__fill"
          style={{ transform: `scaleX(${model.fraction})` }}
          aria-hidden="true"
        />
        {notchPct !== null && (
          <span
            className="hud-sweat-bar__notch"
            style={{ left: `${notchPct}%` }}
            aria-hidden="true"
            title="Mistrial Deal threshold (50%)"
          />
        )}
      </span>
      {model.thresholdPip && (
        <span className="hud-sweat-bar__pip" aria-hidden="true">
          {model.thresholdPip}
        </span>
      )}
    </button>
  );
}
