import type { IntentPreview } from '../../../engine/preview';
import { FlameIcon, ShieldIcon } from '../Icons';

interface IntentBadgeProps {
  intentName: string;
  intentPreview: IntentPreview;
  compact?: boolean;
  lunge?: boolean;
  seqKey?: string | number;
  showTooltip?: boolean;
}

/** Framed dark-ink/gold "NEXT" intent card with color-coded rows matched to the 3 VitalRings. */
export function IntentBadge({
  intentName,
  intentPreview,
  compact = false,
  lunge = false,
  seqKey,
  showTooltip = false,
}: IntentBadgeProps) {
  const hasSweat = intentPreview.baseSweat > 0;
  const hasDrama = intentPreview.dramaDelta > 0;
  const hasContempt = intentPreview.contemptDelta > 0;
  if (!hasSweat && !hasDrama && !hasContempt) return null;

  const fullyBlocked = hasSweat && intentPreview.unblocked === 0;
  const partiallyBlocked = hasSweat && intentPreview.blocked > 0 && intentPreview.unblocked > 0;

  return (
    <div
      key={seqKey}
      className={[
        'hud-intent-card',
        compact ? 'hud-intent-card--compact' : '',
        fullyBlocked ? 'hud-intent-card--safe' : '',
        lunge ? 'intent-card--lunge' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    >
      <span className="hud-intent-card__kicker">Next</span>

      {hasSweat && (
        <span
          className={[
            'hud-intent-row hud-intent-row--sweat tnum',
            fullyBlocked ? 'hud-intent-row--safe' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {fullyBlocked ? (
            <>
              <ShieldIcon size={compact ? 9 : 11} />
              <s className="hud-intent-strike">{intentPreview.effectiveSweat}</s>
              <strong>0</strong>
            </>
          ) : (
            <>
              <FlameIcon size={compact ? 9 : 11} />
              {partiallyBlocked && (
                <s className="hud-intent-strike">{intentPreview.effectiveSweat}</s>
              )}
              <strong>{intentPreview.unblocked}</strong>
              {!compact && <span className="hud-intent-unit">Sweat</span>}
            </>
          )}
        </span>
      )}

      {hasDrama && (
        <span className="hud-intent-row hud-intent-row--drama tnum">
          <span className="hud-intent-dot hud-intent-dot--drama" />
          <strong>+{intentPreview.dramaDelta}</strong>
          <span className="hud-intent-unit">{compact ? 'Dr' : 'Drama'}</span>
        </span>
      )}

      {hasContempt && (
        <span className="hud-intent-row hud-intent-row--contempt tnum">
          <span className="hud-intent-dot hud-intent-dot--contempt" />
          <strong>+{intentPreview.contemptDelta}</strong>
          <span className="hud-intent-unit">{compact ? 'Ct' : 'Contempt'}</span>
        </span>
      )}

      {showTooltip && (
        <span className="witness-intent-tip">
          <strong>{intentName} (at End Turn)</strong>
          {hasSweat && (
            <span>
              {fullyBlocked
                ? `Blocked (${intentPreview.effectiveSweat} Sweat stopped)`
                : partiallyBlocked
                  ? `Take ${intentPreview.unblocked} Sweat (${intentPreview.blocked} blocked)`
                  : `Take ${intentPreview.unblocked} Sweat`}
            </span>
          )}
          {hasDrama && <span>+{intentPreview.dramaDelta} Drama (hype; 100 = ×1.5 all)</span>}
          {hasContempt && (
            <span>+{intentPreview.contemptDelta} Contempt (100 = Sanction Fine)</span>
          )}
        </span>
      )}
    </div>
  );
}
