import type { CareerRecord } from '../../engine/career';
import type { Archetype } from '../../types/cards';
import { DetailModal } from './DetailModal';
import { ArchetypeIcon } from './Icons';

interface CaseHistoryModalProps {
  record: CareerRecord;
  onClose: () => void;
}

const ARCH_ORDER: readonly Archetype[] = [
  'INVESTIGATOR',
  'SHOWMAN',
  'STONEWALL',
  'CHAOS_GREMLIN',
];

const ARCH_LABEL: Record<Archetype, string> = {
  INVESTIGATOR: 'Investigator',
  SHOWMAN: 'Showman',
  STONEWALL: 'Stonewall',
  CHAOS_GREMLIN: 'Chaos Gremlin',
};

export function CaseHistoryModal({ record, onClose }: CaseHistoryModalProps) {
  const winPct =
    record.totalRuns > 0 ? Math.round((record.totalWins / record.totalRuns) * 100) : 0;

  return (
    <DetailModal kicker="Firm Archive" title="Case History" size="briefing" onClose={onClose}>
      <div className="career-summary-grid">
        <div className="career-stat-box">
          <span className="career-stat-box__label">Win Rate</span>
          <strong className="career-stat-box__val tnum">
            {record.totalRuns > 0 ? `${winPct}%` : '—'}
          </strong>
          <span className="career-stat-box__sub tnum">
            {record.totalWins}–{record.totalRuns - record.totalWins}
          </span>
        </div>
        <div className="career-stat-box">
          <span className="career-stat-box__label">Best Streak</span>
          <strong className="career-stat-box__val tnum">{record.bestStreak}</strong>
          <span className="career-stat-box__sub tnum">Current: {record.currentStreak}</span>
        </div>
        <div className="career-stat-box">
          <span className="career-stat-box__label">Fastest Win</span>
          <strong className="career-stat-box__val tnum">
            {record.bestWinTurns !== null ? `${record.bestWinTurns}T` : '—'}
          </strong>
          <span className="career-stat-box__sub">All Defenders</span>
        </div>
        <div className="career-stat-box">
          <span className="career-stat-box__label">Total Cases</span>
          <strong className="career-stat-box__val tnum">{record.totalRuns}</strong>
          <span className="career-stat-box__sub">Closed</span>
        </div>
      </div>

      <div className="career-section-title">Defenders</div>
      <div className="career-arch-grid">
        {ARCH_ORDER.map((arch) => {
          const stats = record.byArchetype[arch];
          const losses = stats.runs - stats.wins;
          return (
            <div key={arch} className={`career-arch-row career-arch-row--${arch}`}>
              <div className="career-arch-row__left">
                <span className="career-arch-row__icon">
                  <ArchetypeIcon archetype={arch} size={14} />
                </span>
                <span className="career-arch-row__name">{ARCH_LABEL[arch]}</span>
              </div>
              <div className="career-arch-row__right tnum">
                <strong>
                  {stats.wins}–{losses}
                  {(stats.supremeWins ?? 0) > 0 ? ` · ★${stats.supremeWins}` : ''}
                </strong>
                {stats.bestTurns !== null && (
                  <span className="career-arch-row__best">Best {stats.bestTurns}T</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="career-section-title">Recent Closed Cases</div>
      {record.recentRuns.length === 0 ? (
        <div className="career-empty">
          No closed cases yet — pick a Public Defender and take your first trial!
        </div>
      ) : (
        <div className="career-history-list">
          {record.recentRuns.map((entry) => {
            const won = entry.outcome === 'VICTORY';
            return (
              <div key={entry.id} className="career-history-row">
                <span
                  className={`career-stamp ${won ? 'career-stamp--won' : 'career-stamp--lost'}`}
                >
                  {won ? 'ACQUITTED' : 'DISBARRED'}
                </span>
                <span className="career-history-row__arch">{ARCH_LABEL[entry.archetype]}</span>
                {entry.difficulty === 'SUPREME' && (
                  <span className="career-stamp career-stamp--supreme">SUPREME</span>
                )}
                <span className="career-history-row__meta tnum">
                  Case #{entry.seed} · {entry.trialsWon}/{entry.totalTrials} Trials ·{' '}
                  {entry.totalTurns}T
                </span>
              </div>
            );
          })}
        </div>
      )}
    </DetailModal>
  );
}
