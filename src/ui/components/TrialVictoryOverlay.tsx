import { useEffect, useRef } from 'react';
import type { CombatState } from '../../engine/state';
import { GavelIcon } from './Icons';

interface TrialVictoryOverlayProps {
  combat: CombatState;
  isFinalBoss: boolean;
  isSupreme: boolean;
  carriedSweat: number;
  maxSweat: number;
  onContinue: () => void;
}

export function TrialVictoryOverlay({
  combat,
  isFinalBoss,
  isSupreme,
  carriedSweat,
  maxSweat,
  onContinue,
}: TrialVictoryOverlayProps) {
  const continueBtnRef = useRef<HTMLButtonElement>(null);
  const mountedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    mountedAtRef.current = Date.now();
    const focusTimer = window.setTimeout(() => {
      continueBtnRef.current?.focus();
    }, 350);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        continueBtnRef.current?.focus();
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && Date.now() - mountedAtRef.current >= 350) {
        e.preventDefault();
        onContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onContinue]);

  const stampLabel = isFinalBoss
    ? isSupreme
      ? 'APPEAL OVERTURNED!'
      : 'SUPREME ACQUITTAL!'
    : 'ACQUITTED!';

  return (
    <div className="trial-win-overlay" role="dialog" aria-modal="true" aria-label={stampLabel}>
      <div className="trial-win-card">
        <div className="trial-win-stamp">
          <GavelIcon size={18} />
          <span>{stampLabel}</span>
        </div>

        <h2 className="trial-win-title">
          {combat.caseTitle ?? 'Trial Won!'}
        </h2>

        <div className="trial-win-stats tnum">
          <div className="trial-win-stat">
            <span>Jury</span>
            <strong>
              {combat.juryScore} / {combat.targetJuryScore}
            </strong>
          </div>
          <div className="trial-win-stat">
            <span>Turns</span>
            <strong>{combat.turn}</strong>
          </div>
          <div className="trial-win-stat">
            <span>Sanctions</span>
            <strong>{combat.sanctionsCount}</strong>
          </div>
        </div>

        {!isFinalBoss && carriedSweat > 0 && (
          <p className="trial-win-cool tnum">
            Cooled off to <strong>{carriedSweat} / {maxSweat}</strong> Sweat for the next trial.
          </p>
        )}

        <button
          ref={continueBtnRef}
          type="button"
          className="btn btn--gold trial-win-btn"
          onClick={onContinue}
        >
          {isFinalBoss ? 'See Final Verdict →' : 'Draft Reward →'}
        </button>
      </div>
    </div>
  );
}
