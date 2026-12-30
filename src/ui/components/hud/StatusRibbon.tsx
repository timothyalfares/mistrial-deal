import type { ReactNode } from 'react';
import { ScaleIcon } from '../Icons';
import { type SeatStatus } from './hudHelpers';

interface StatusRibbonProps {
  turn: number;
  /** Trial tier label, e.g. "Misdemeanor". */
  tier: string;
  juryScore: number;
  targetJuryScore: number;
  /** 0..100 */
  juryPct: number;
  seats: SeatStatus[];
  /** Boss-twist notches as percentages on the jury track (e.g. 50 and 75). */
  notches?: Array<{ pct: number; supreme?: boolean; triggered?: boolean }>;
  bump?: boolean;
  onJuryClick?: () => void;
  /** Extra pills after the turn (closing-argument warnings). */
  turnExtras?: ReactNode;
  /** Right side: menu / utility buttons. */
  actions?: ReactNode;
  /** Optional one-shot Turn 1 callout pointing directly at the Jury track. */
  goalHint?: ReactNode;
  /** Slot for FloatingPopups anchored to the jury track. */
  children?: ReactNode;
}

function SeatFace({ status }: { status: SeatStatus }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="11" r="7" />
      {status === 'convinced' ? (
        <>
          <path d="M9 10v0.5M15 10v0.5" />
          <path d="M8.5 13.5c1.5 2 5.5 2 7 0" />
        </>
      ) : status === 'shocked' ? (
        <>
          <circle cx="9.5" cy="10" r="0.9" fill="currentColor" />
          <circle cx="14.5" cy="10" r="0.9" fill="currentColor" />
          <circle cx="12" cy="14.5" r="1.5" />
        </>
      ) : (
        <>
          <path d="M9 10h1.8M13.2 10h1.8" />
          <path d={status === 'leaning' ? 'M9.5 14h5' : 'M9.5 15c1.2-1 3.8-1 5 0'} />
        </>
      )}
    </svg>
  );
}

/** One slim ribbon anchored around the hero GOAL · Jury progress block. */
export function StatusRibbon({
  turn,
  tier,
  juryScore,
  targetJuryScore,
  juryPct,
  seats,
  notches = [],
  bump = false,
  onJuryClick,
  turnExtras,
  actions,
  goalHint,
  children,
}: StatusRibbonProps) {
  return (
    <header className="hud-ribbon">
      <div className="hud-ribbon__turn tnum">
        <span className="hud-ribbon__turn-num">T{turn}</span>
        <span className="hud-ribbon__tier">{tier}</span>
        {turnExtras}
      </div>

      <button
        type="button"
        className={`hud-ribbon__jury hud-jury-block ${bump ? 'hud-meter-pop' : ''}`}
        onClick={onJuryClick}
        aria-label={`Goal: fill Jury ${juryScore} of ${targetJuryScore} to win`}
      >
        {children}
        <span className="hud-ribbon__jury-top">
          <span className="hud-ribbon__jury-label tnum">
            <span className="hud-goal-tag">
              <ScaleIcon size={10} /> Goal
            </span>
            <span className="hud-jury-score">
              Jury <strong>{juryScore}</strong>/{targetJuryScore}
            </span>
          </span>
          <span className="hud-seats" aria-label={`Jury mood: ${Math.round(juryPct)}% convinced`}>
            {seats.map((status, i) => (
              <span key={i} className={`hud-seat hud-seat--${status}`} aria-hidden="true">
                <SeatFace status={status} />
              </span>
            ))}
          </span>
        </span>
        <span className="hud-ribbon__track-wrap">
          <span className="hud-ribbon__track">
            <span
              className="hud-ribbon__fill"
              style={{ transform: `scaleX(${Math.max(0, Math.min(100, juryPct)) / 100})` }}
            />
          </span>
          {notches.map((n) => (
            <span
              key={n.pct}
              className={[
                'twist-notch',
                n.supreme ? 'twist-notch--supreme' : '',
                n.triggered ? 'twist-notch--triggered' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{ left: `${n.pct}%` }}
              aria-hidden="true"
            />
          ))}
          <span className="hud-goal-finish" aria-hidden="true" title="Acquittal!" />
        </span>
        {goalHint}
      </button>

      {actions}
    </header>
  );
}
