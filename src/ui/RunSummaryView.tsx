import type { CareerRecord, RecordedRunMeta } from '../engine/career';
import { getTotalTrialCount, type RunState } from '../engine/run';
import type { Archetype } from '../types/cards';
import { GavelIcon } from './components/Icons';

const ARCHETYPE_LABELS: Record<Archetype, string> = {
  INVESTIGATOR: 'The Investigator',
  SHOWMAN: 'The Showman',
  STONEWALL: 'The Stonewall',
  CHAOS_GREMLIN: 'The Chaos Gremlin',
};

interface RunSummaryViewProps {
  runState: RunState;
  careerRecord?: CareerRecord;
  recordedMeta?: RecordedRunMeta | null;
  canUseAccessCode?: boolean;
  onOpenAccessCode?: () => void;
  onNewRun: () => void;
}

export function RunSummaryView({
  runState,
  careerRecord,
  recordedMeta,
  canUseAccessCode = false,
  onOpenAccessCode,
  onNewRun,
}: RunSummaryViewProps) {
  const won = runState.phase === 'RUN_VICTORY';
  const isSupreme = runState.difficulty === 'SUPREME';
  const isAct2 = runState.act === 2;
  const isAct1DemoWin = won && !isAct2 && runState.act1Only === true;
  const isPractice = runState.isPractice === true;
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
    <div className="run-screen" data-act={isAct2 ? '2' : '1'}>
      <div className="run-container run-container--narrow">
        <main className="run-main verdict-sheet">
          <div className={`verdict-stamp ${won ? 'verdict-stamp--won' : 'verdict-stamp--lost'}`}>
            <GavelIcon size={18} />
            <span>
              {won
                ? isAct1DemoWin
                  ? isSupreme
                    ? 'SUPREME ACT I CLEARED'
                    : 'CASE WON · ACT I'
                  : isSupreme
                    ? 'SUPREME FEDERAL OVERTURN'
                    : 'FEDERAL APPEAL OVERTURNED'
                : isAct2
                  ? 'APPEAL DENIED'
                  : 'DISBARRED'}
            </span>
          </div>

          <h1 className="verdict-title">{won ? 'Case Closed!' : 'Run Over'}</h1>
          <p className="verdict-sub">
            {isPractice ? 'PRACTICE · ' : ''}
            {isSupreme ? 'SUPREME APPEALS · ' : ''}
            {isAct2 ? 'ACT II · ' : 'ACT I · '}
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

          {recordedMeta && recordedMeta.newlyUnlockedArchetypes.length > 0 && (
            <div className="verdict-teaser" role="status">
              <span className="verdict-teaser__kicker">New Defender Unlocked!</span>
              <p className="verdict-teaser__text">
                {recordedMeta.newlyUnlockedArchetypes
                  .map((arch) => ARCHETYPE_LABELS[arch])
                  .join(' & ')}{' '}
                {recordedMeta.newlyUnlockedArchetypes.length > 1 ? 'are' : 'is'} now ready on Pick
                Your Defender!
              </p>
            </div>
          )}

          {won && (
            <div className="verdict-teaser" role="note">
              <span className="verdict-teaser__kicker">
                {isPractice
                  ? 'Practice Run'
                  : isAct1DemoWin
                    ? 'Act II · Federal Appeals'
                    : 'Federal Appeals Cleared'}
              </span>
              <p className="verdict-teaser__text">
                {isPractice
                  ? 'Practice runs do not count toward career stats or Supreme Appeals unlocks.'
                  : isAct1DemoWin
                    ? isSupreme
                      ? 'You cleared Act I at max heat! Act II: Federal Appeals (Federal circuit stops, multi-phase bosses, Precedents & Briefcase Items) comes in the full mobile edition.'
                      : 'Supreme difficulty is now unlocked for this Public Defender! Act II: Federal Appeals (Federal circuit stops, multi-phase bosses, Precedents & Briefcase Items) comes in the full mobile edition.'
                    : isSupreme
                      ? 'You overturned the Federal En Banc Tribunal at max heat.'
                      : 'Supreme Appeals is now unlocked for this Public Defender!'}
              </p>
              {isAct1DemoWin && canUseAccessCode && onOpenAccessCode && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm verdict-teaser__code-btn"
                  onClick={onOpenAccessCode}
                >
                  Have a preview code? Unlock Act II
                </button>
              )}
            </div>
          )}

          <button type="button" className="btn btn--primary" onClick={onNewRun}>
            Start New Run
          </button>
        </main>
      </div>
    </div>
  );
}
