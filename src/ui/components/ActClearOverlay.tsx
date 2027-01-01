import { useEffect, useRef } from 'react';
import type { ActClearStats } from '../combatViewHelpers';
import { GavelIcon } from './Icons';

interface ActClearOverlayProps {
  stats: ActClearStats;
  act2Unlocked: boolean;
  onContinue: () => void;
}

export function ActClearOverlay({ stats, act2Unlocked, onContinue }: ActClearOverlayProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const mountedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    mountedAtRef.current = Date.now();
    const focusTimer = window.setTimeout(() => btnRef.current?.focus(), 350);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        btnRef.current?.focus();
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

  const rows: Array<[string, string]> = [
    ['Trials won', String(stats.trialsWon)],
    ['Total turns', String(stats.totalTurns)],
    ['Sanctions', String(stats.totalSanctions)],
    ['Deck', `${stats.deckSize} cards (${stats.upgradedCards} upgraded)`],
    ['Relics', String(stats.relicCount)],
  ];

  if (stats.bossTargetJury > 0) {
    rows.push(
      ['Boss verdict', `${stats.bossJury} / ${stats.bossTargetJury}`],
      ['Boss turns', String(stats.bossTurns)],
      ['Sweat cleared', String(stats.sweatCleared)],
    );
  }

  return (
    <div className="trial-win-overlay" role="dialog" aria-modal="true" aria-label="Act I cleared">
      <div className="trial-win-card">
        <div className="trial-win-stamp">
          <GavelIcon size={18} />
          <span>ACT I CLEARED</span>
        </div>
        <h2 className="trial-win-title">Municipal Docket Closed</h2>
        <div className="trial-win-stats tnum">
          {rows.map(([label, value]) => (
            <div className="trial-win-stat" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        <button ref={btnRef} type="button" className="btn btn--gold trial-win-btn" onClick={onContinue}>
          {act2Unlocked ? 'Continue to Federal Appeals →' : 'Continue →'}
        </button>
      </div>
    </div>
  );
}
