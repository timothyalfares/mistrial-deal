import { computeMistrialDealSweat } from '../../combatViewHelpers';
import { DetailModal } from '../DetailModal';

interface MistrialDealSheetProps {
  ready: boolean;
  used: boolean;
  sweat: number;
  maxSweat: number;
  drama: number;
  contempt: number;
  energy: number;
  targetJuryScore: number;
  threshold: number;
  penalty: number;
  judgeWarning?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

/** Shared Mistrial Deal Terms / Confirm sheet for both Mobile and Desktop. */
export function MistrialDealSheet({
  ready,
  used,
  sweat,
  maxSweat,
  drama,
  contempt,
  energy,
  targetJuryScore,
  threshold,
  penalty,
  judgeWarning,
  onConfirm,
  onClose,
}: MistrialDealSheetProps) {
  const { nextSweat, sweatSaved } = computeMistrialDealSweat(sweat);
  const needSweat = Math.max(0, threshold - sweat);
  const needEnergy = Math.max(0, 2 - energy);

  return (
    <DetailModal
      kicker={used ? 'Used This Trial' : ready ? 'Emergency Reset · 2 Energy' : `Unlocks at ${threshold} Sweat`}
      title={ready ? 'Cut a Mistrial Deal?' : 'Mistrial Deal'}
      onClose={onClose}
    >
      {used ? (
        <div className="detail-section">
          <span>You already cut a Mistrial Deal in this trial (limit: once per trial).</span>
        </div>
      ) : (
        <>
          <div className="hud-deal-grid">
            <div className="hud-deal-row">
              <span className="hud-deal-row__label">Sweat</span>
              <span className="hud-deal-row__val hud-deal-row__val--good tnum">
                {sweat}/{maxSweat} → {nextSweat} (−{sweatSaved})
              </span>
            </div>
            <div className="hud-deal-row">
              <span className="hud-deal-row__label">Drama</span>
              <span className="hud-deal-row__val hud-deal-row__val--good tnum">
                {drama} → 0
              </span>
            </div>
            <div className="hud-deal-row">
              <span className="hud-deal-row__label">Contempt</span>
              <span className="hud-deal-row__val hud-deal-row__val--good tnum">
                {contempt} → 0
              </span>
            </div>
            <div className="hud-deal-row">
              <span className="hud-deal-row__label">Jury Goal</span>
              <span className="hud-deal-row__val hud-deal-row__val--cost tnum">
                {targetJuryScore} → {targetJuryScore + penalty} (+{penalty})
              </span>
            </div>
            <div className="hud-deal-row">
              <span className="hud-deal-row__label">Penalty</span>
              <span className="hud-deal-row__val hud-deal-row__val--cost">
                +1 Sanction (adds Fine this trial)
              </span>
            </div>
          </div>

          {!ready && (
            <div className="detail-section">
              <span className="detail-label">How to unlock (once per trial)</span>
              <span className="tnum">
                Reach <strong>{threshold} Sweat</strong> (50% of max) with <strong>2 Energy</strong>.
                {needSweat > 0 && ` Need +${needSweat} more Sweat.`}
                {needSweat === 0 && needEnergy > 0 && ` Need +${needEnergy} more Energy.`}
              </span>
            </div>
          )}

          {judgeWarning && (
            <div className="detail-section" style={{ color: '#ff8a95' }}>
              <span>
                <strong>Warning:</strong> {judgeWarning}
              </span>
            </div>
          )}

          <div className="guide-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
              {ready ? 'Cancel' : 'Got it'}
            </button>
            {ready && (
              <button
                type="button"
                className="btn btn--gold btn--sm"
                onClick={() => {
                  onClose();
                  onConfirm();
                }}
              >
                Cut Deal · 2 Energy
              </button>
            )}
          </div>
        </>
      )}
    </DetailModal>
  );
}
