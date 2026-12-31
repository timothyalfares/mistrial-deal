import type { IntentPreview } from '../../../engine/preview';
import type { EnemyIntent } from '../../../types/trials';
import { FlameIcon, ShieldIcon } from '../Icons';

interface IntentBadgeProps {
  intentName: string;
  intentPreview: IntentPreview;
  intent?: EnemyIntent;
  compact?: boolean;
  lunge?: boolean;
  seqKey?: string | number;
  showTooltip?: boolean;
}

/** Framed dark-ink/gold "NEXT" intent card with color-coded rows matched to the 3 VitalRings. */
export function IntentBadge({
  intentName,
  intentPreview,
  intent,
  compact = false,
  lunge = false,
  seqKey,
  showTooltip = false,
}: IntentBadgeProps) {
  const hasSweat = intentPreview.baseSweat > 0;
  const hasDrama = intentPreview.dramaDelta > 0;
  const hasContempt = intentPreview.contemptDelta > 0;
  const hasRedact = Boolean(intent?.redactCards && intent.redactCards > 0);
  const hasCurse = Boolean(intent?.addCurseId);
  const hasStripBlock = Boolean(intent?.stripBlock && intent.stripBlock > 0);
  const hasDrainEv = Boolean(intent?.drainEvidence && intent.drainEvidence > 0);
  const hasHealWit = Boolean(intent?.healWitness && intent.healWitness > 0);
  if (
    !hasSweat &&
    !hasDrama &&
    !hasContempt &&
    !hasRedact &&
    !hasCurse &&
    !hasStripBlock &&
    !hasDrainEv &&
    !hasHealWit
  ) {
    return null;
  }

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

      {hasRedact && (
        <span className="hud-intent-row hud-intent-row--contempt tnum">
          <strong>+{intent!.redactCards}</strong>
          <span className="hud-intent-unit">Redact</span>
        </span>
      )}
      {hasCurse && (
        <span className="hud-intent-row hud-intent-row--sweat">
          <strong>{intent!.addCurseId === 'snc_02' ? 'Gag' : 'Fine'}</strong>
          {!compact && <span className="hud-intent-unit">Curse</span>}
        </span>
      )}
      {hasStripBlock && (
        <span className="hud-intent-row hud-intent-row--drama tnum">
          <strong>−{intent!.stripBlock}</strong>
          <span className="hud-intent-unit">Blk</span>
        </span>
      )}
      {hasDrainEv && (
        <span className="hud-intent-row hud-intent-row--drama tnum">
          <strong>−{intent!.drainEvidence}</strong>
          <span className="hud-intent-unit">Ev</span>
        </span>
      )}
      {hasHealWit && (
        <span className="hud-intent-row hud-intent-row--safe tnum">
          <strong>+{intent!.healWitness}</strong>
          <span className="hud-intent-unit">{compact ? 'Nv' : 'Nerve'}</span>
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
