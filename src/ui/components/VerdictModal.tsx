import { useRef } from 'react';
import type { CombatState } from '../../engine/state';
import { GavelIcon } from './Icons';
import { useModalBehavior } from './useModalBehavior';

interface VerdictModalProps {
  state: CombatState;
  trialName: string;
  hasNextTrial: boolean;
  onRetry: () => void;
  onNextTrial: () => void;
}

export function VerdictModal({
  state,
  trialName,
  hasNextTrial,
  onRetry,
  onNextTrial,
}: VerdictModalProps) {
  const won = state.phase === 'VICTORY';
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  useModalBehavior(sheetRef, primaryBtnRef, onRetry);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Trial Verdict">
      <div ref={sheetRef} tabIndex={-1} className="modal-sheet modal-sheet--narrow verdict-sheet">
        <div className={`verdict-stamp ${won ? 'verdict-stamp--won' : 'verdict-stamp--lost'}`}>
          <GavelIcon size={18} />
          <span>{won ? 'ACQUITTED' : 'HELD IN CONTEMPT'}</span>
        </div>

        <h2 className="verdict-title">{won ? 'Case Dismissed!' : 'Trial Lost'}</h2>
        <p className="verdict-sub">{trialName}</p>

        <div className="verdict-stats">
          <div className="verdict-stat">
            <span className="verdict-stat-label">Turns</span>
            <span className="verdict-stat-value">{state.turn}</span>
          </div>
          <div className="verdict-stat">
            <span className="verdict-stat-label">Jury</span>
            <span className="verdict-stat-value">
              {state.juryScore} / {state.targetJuryScore}
            </span>
          </div>
          <div className="verdict-stat">
            <span className="verdict-stat-label">Sweat</span>
            <span className="verdict-stat-value">
              {state.sweat} / {state.maxSweat}
            </span>
          </div>
          <div className="verdict-stat">
            <span className="verdict-stat-label">Sanctions</span>
            <span className="verdict-stat-value">{state.sanctionsCount}</span>
          </div>
        </div>

        <div className="verdict-actions">
          <button ref={primaryBtnRef} type="button" className="btn" onClick={onRetry}>
            Replay Trial
          </button>
          {won && hasNextTrial && (
            <button type="button" className="btn btn--primary" onClick={onNextTrial}>
              Next Trial
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
