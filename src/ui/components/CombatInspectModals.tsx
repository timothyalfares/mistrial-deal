import { memo } from 'react';
import type { IntentPreview } from '../../engine/preview';
import type { CombatState } from '../../engine/state';
import type { EnemyIntent, TrialDefinition } from '../../types/trials';
import { DetailModal } from './DetailModal';
import { JurorPerkBadge, JuryBox } from './JuryBox';

export type DesktopInspect =
  | { kind: 'WITNESS' }
  | { kind: 'JUDGE' }
  | { kind: 'JURY' }
  | { kind: 'RELIC'; relicId: string }
  | null;

interface CombatInspectModalsProps {
  inspect: DesktopInspect;
  state: CombatState;
  trial: TrialDefinition;
  caseTitle: string;
  witnessName: string;
  prosecutorName: string;
  witnessQuote: string;
  isTotalCircus: boolean;
  crackBonus: number;
  nextIntent: EnemyIntent | undefined;
  intentPreview: IntentPreview | null;
  relicById: Map<string, { name: string; effect: string }>;
  onClose: () => void;
}

export const CombatInspectModals = memo(function CombatInspectModals({
  inspect,
  state,
  trial,
  caseTitle,
  witnessName,
  prosecutorName,
  witnessQuote,
  isTotalCircus,
  crackBonus,
  nextIntent,
  intentPreview,
  relicById,
  onClose,
}: CombatInspectModalsProps) {
  if (!inspect) return null;

  if (inspect.kind === 'WITNESS') {
    return (
      <DetailModal kicker={caseTitle} title={witnessName} onClose={onClose}>
        {state.witnessTraitName && state.witnessTraitSummary && (
          <div className="detail-section">
            <span className="detail-label">Demeanor: {state.witnessTraitName}</span>
            <span>{state.witnessTraitSummary}</span>
          </div>
        )}
        {state.mediaHeadlineText && state.mediaHeadlineSummary && (
          <div className="detail-section">
            <span className="detail-label">Breaking News</span>
            <span>
              <strong>&ldquo;{state.mediaHeadlineText}&rdquo;</strong> — {state.mediaHeadlineSummary}
            </span>
          </div>
        )}
        {state.bossTwistId !== null && (
          <div className="detail-section">
            <span className="detail-label">
              {state.bossTwistTriggered ? 'Mid-Fight Twist (Active)' : 'Mid-Fight Twist (At 50% Jury)'}
            </span>
            <span>
              {state.bossTwistTriggered && state.bossTwistName
                ? `${state.bossTwistName} — ${state.bossTwistSummary}`
                : 'A random courtroom bombshell triggers when Jury persuasion reaches 50%.'}
            </span>
          </div>
        )}
        {state.bossTwist2Id !== null && (
          <div className="detail-section">
            <span className="detail-label">
              {state.bossTwist2Triggered
                ? 'Supreme Twist (Active)'
                : 'Supreme Twist (At 75% Jury)'}
            </span>
            <span>
              {state.bossTwist2Triggered && state.bossTwist2Name
                ? `${state.bossTwist2Name} — ${state.bossTwist2Summary}`
                : 'A second courtroom bombshell fires with 25% Jury left!'}
            </span>
          </div>
        )}
        <div className="detail-section">
          <span className="detail-label">Testimony</span>
          <span className="detail-quote">{witnessQuote}</span>
          <span>
            Poise: <strong>{state.witnessCredibility} / {state.maxWitnessCredibility}</strong>. Drop to 0 to <strong>CRACK</strong> (+{crackBonus} Jury &amp; halve next Sweat attack).
          </span>
        </div>
        {nextIntent && (
          <div className="detail-section">
            <span className="detail-label">Next Move · {prosecutorName}</span>
            <strong>{nextIntent.name}</strong>
            {intentPreview && (
              <span>
                {intentPreview.baseSweat > 0 && `+${intentPreview.effectiveSweat} Sweat `}
                {intentPreview.dramaDelta > 0 && `+${intentPreview.dramaDelta} Drama `}
                {intentPreview.contemptDelta > 0 && `+${intentPreview.contemptDelta} Contempt`}
              </span>
            )}
          </div>
        )}
      </DetailModal>
    );
  }

  if (
    inspect.kind === 'JUDGE' &&
    (state.judgeName ?? trial.judgeName) &&
    (state.judgeRuleSummary ?? trial.judgeRuleSummary)
  ) {
    return (
      <DetailModal
        kicker="Presiding Judge"
        title={state.judgeName ?? trial.judgeName ?? 'Presiding Judge'}
        onClose={onClose}
      >
        <div className="detail-section">
          <span className="detail-label">Courtroom Rule</span>
          <span>{state.judgeRuleSummary ?? trial.judgeRuleSummary}</span>
        </div>
      </DetailModal>
    );
  }

  if (inspect.kind === 'JURY') {
    return (
      <DetailModal
        kicker="Jury Box"
        title={state.juryProfileName ?? 'Jury Persuasion'}
        onClose={onClose}
      >
        <JuryBox
          juryScore={state.juryScore}
          targetJuryScore={state.targetJuryScore}
          isTotalCircus={isTotalCircus}
          profileName={state.juryProfileName}
          profileSummary={state.juryProfileSummary}
          jurorSeats={state.jurorSeats}
        />
        {state.juryProfileSummary && (
          <div className="detail-section">
            <span className="detail-label">Panel Mood</span>
            <span>{state.juryProfileSummary}</span>
          </div>
        )}
        {state.jurorSeats.length > 0 && (
          <div className="detail-section">
            <span className="detail-label">Each Juror’s Bonus</span>
            <div className="juror-legend">
              {state.jurorSeats.map((seat) => (
                <div
                  key={seat.seatIndex}
                  className={`juror-legend__row ${seat.flipped ? 'juror-legend__row--flipped' : ''}`}
                >
                  <JurorPerkBadge typeId={seat.typeId} size={12} />
                  <span className="juror-legend__text">
                    <strong>{seat.threshold}% · {seat.name}</strong> — {seat.effectSummary}
                    {seat.flipped ? ' (Won over)' : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </DetailModal>
    );
  }

  if (inspect.kind === 'RELIC') {
    const relic = relicById.get(inspect.relicId);
    return (
      <DetailModal
        kicker="Active Stash"
        title={relic?.name ?? inspect.relicId}
        onClose={onClose}
      >
        <div className="detail-section">
          <span className="detail-label">Effect</span>
          <span>{relic?.effect ?? 'No description.'}</span>
        </div>
      </DetailModal>
    );
  }

  return null;
});
