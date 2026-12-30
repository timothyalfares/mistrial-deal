import type { ReactNode } from 'react';
import { ringDashOffset, type RingModel } from './hudHelpers';

const RADIUS = 22;

export type VitalKind = 'sweat' | 'drama' | 'contempt';

interface VitalRingProps {
  kind: VitalKind;
  label: string;
  value: ReactNode;
  model: RingModel;
  bump?: boolean;
  onClick?: () => void;
  ariaLabel: string;
  /** Slot for FloatingPopups etc. */
  children?: ReactNode;
}

/** Icon-led circular gauge with projected ghost arc and threshold pip. */
export function VitalRing({
  kind,
  label,
  value,
  model,
  bump = false,
  onClick,
  ariaLabel,
  children,
}: VitalRingProps) {
  const circumference = 2 * Math.PI * RADIUS;
  const notchAngle =
    model.notchFraction !== undefined ? model.notchFraction * 2 * Math.PI - Math.PI / 2 : null;
  const notchX = notchAngle !== null ? 26 + RADIUS * Math.cos(notchAngle) : null;
  const notchY = notchAngle !== null ? 26 + RADIUS * Math.sin(notchAngle) : null;

  const className = [
    'hud-ring',
    `hud-ring--${kind}`,
    model.danger ? 'hud-ring--danger' : '',
    model.circus ? 'hud-ring--circus' : '',
    model.hasProjection ? 'hud-ring--projected' : '',
    bump ? 'hud-meter-pop' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type="button" className={className} onClick={onClick} aria-label={ariaLabel}>
      <svg className="hud-ring__svg" viewBox="0 0 52 52" aria-hidden="true">
        <circle className="hud-ring__bg" cx="26" cy="26" r={RADIUS} />
        {model.hasProjection && (
          <circle
            className="hud-ring__ghost"
            cx="26"
            cy="26"
            r={RADIUS}
            strokeDasharray={circumference}
            strokeDashoffset={ringDashOffset(model.projectedFraction, RADIUS)}
          />
        )}
        <circle
          className="hud-ring__arc"
          cx="26"
          cy="26"
          r={RADIUS}
          strokeDasharray={circumference}
          strokeDashoffset={ringDashOffset(model.fraction, RADIUS)}
        />
      </svg>
      {notchX !== null && notchY !== null && (
        <svg className="hud-ring__notch-svg" viewBox="0 0 52 52" aria-hidden="true">
          <circle className="hud-ring__notch" cx={notchX} cy={notchY} r={2.6} />
        </svg>
      )}
      <span className="hud-ring__body">
        <span className="hud-ring__val tnum">{value}</span>
        <span className="hud-ring__label">
          <span className={`hud-ring__dot hud-ring__dot--${kind}`} aria-hidden="true" />
          {label}
        </span>
      </span>
      {model.thresholdPip && (
        <span className={`hud-ring__pip hud-ring__pip--${kind}`} aria-hidden="true">
          {model.thresholdPip}
        </span>
      )}
      {children}
    </button>
  );
}
