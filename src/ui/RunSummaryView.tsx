import type { CareerRecord, RecordedRunMeta } from '../engine/career';
import { getTotalTrialCount, type RunState } from '../engine/run';
import { GavelIcon } from './components/Icons';

interface RunSummaryViewProps {
  runState: RunState;
  careerRecord?: CareerRecord;
  recordedMeta?: RecordedRunMeta | null;
  onNewRun: () => void;
}

export function RunSummaryView({
  runState,
  careerRecord,
  recordedMeta,
  onNewRun,
}: RunSummaryViewProps) {
  const won = runState.phase === 'RUN_VICTORY';
  const isSupreme = runState.difficulty === 'SUPREME';
  const calloutParts: string[] = [];
  if (recordedMeta?.isNewBestTurns) calloutParts.push('New Fastest Win!');
  if (recordedMeta?.isNewBestStreak && careerRecord && careerRecord.bestStreak >= 2) {
    calloutParts.push(`Best Streak: ${careerRecord.bestStreak}`);
  } else if (won && careerRecord && careerRecord.currentStreak >= 2) {
    calloutParts.push(`Streak: ${careerRecord.currentStreak} Wins`);
  }
  if (careerRecord && careerRecord.totalRuns > 0) {
    calloutParts.push(
      `Career: ${careerRecord.totalWins}–${careerRecord.totalRuns - careerRecord.totalWins}`,
    );
  }

  return (
    <div className="run-screen">
      <div className="run-container run-container--narrow">
        <main className="run-main verdict-sheet">
          <div className={`verdict-stamp ${won ? 'verdict-stamp--won' : 'verdict-stamp--lost'}`}>
            <GavelIcon size={18} />
            <span>
              {won
                ? isSupreme
                  ? 'SUPREME APPEAL OVERTURNED'
                  : 'SUPREME ACQUITTAL'
                : 'DISBARRED'}
            </span>
          </div>

          <h1 className="verdict-title">{won ? 'Case Closed!' : 'Run Over'}</h1>
          <p className="verdict-sub">
            {isSupreme ? 'SUPREME APPEALS · ' : ''}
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
              <span className="verdict-stat-label">Deck / Stash</span>
              <span className="verdict-stat-value">
                {runState.deckCardIds.length} / {runState.relicIds.length}
              </span>
            </div>
          </div>

          {calloutParts.length > 0 && (
            <div className="verdict-career-callout tnum">{calloutParts.join(' · ')}</div>
          )}

          <button type="button" className="btn btn--primary" onClick={onNewRun}>
            Start New Run
          </button>
        </main>
      </div>
    </div>
  );
}
