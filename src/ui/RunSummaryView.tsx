import { getTotalTrialCount, type RunState } from '../engine/run';
import { GavelIcon } from './components/Icons';

interface RunSummaryViewProps {
  runState: RunState;
  onNewRun: () => void;
}

export function RunSummaryView({ runState, onNewRun }: RunSummaryViewProps) {
  const won = runState.phase === 'RUN_VICTORY';

  return (
    <div className="run-screen">
      <div className="run-container run-container--narrow">
        <main className="run-main verdict-sheet">
          <div className={`verdict-stamp ${won ? 'verdict-stamp--won' : 'verdict-stamp--lost'}`}>
            <GavelIcon size={18} />
            <span>{won ? 'SUPREME ACQUITTAL' : 'DISBARRED'}</span>
          </div>

          <h1 className="verdict-title">{won ? 'Case Closed!' : 'Run Over'}</h1>
          <p className="verdict-sub">
            {runState.archetype.replace('_', ' ')} · Case #{runState.seed}
          </p>

          <div className="verdict-stats">
            <div className="verdict-stat">
              <span className="verdict-stat-label">Trials Won</span>
              <span className="verdict-stat-value">
                {runState.trialsWon} / {getTotalTrialCount(runState)}
              </span>
            </div>
            <div className="verdict-stat">
              <span className="verdict-stat-label">Total Turns</span>
              <span className="verdict-stat-value">{runState.totalTurns}</span>
            </div>
            <div className="verdict-stat">
              <span className="verdict-stat-label">Sanctions</span>
              <span className="verdict-stat-value">{runState.totalSanctions}</span>
            </div>
            <div className="verdict-stat">
              <span className="verdict-stat-label">Deck / Relics</span>
              <span className="verdict-stat-value">
                {runState.deckCardIds.length} / {runState.relicIds.length}
              </span>
            </div>
          </div>

          <button type="button" className="btn btn--primary" onClick={onNewRun}>
            Start New Run
          </button>
        </main>
      </div>
    </div>
  );
}
