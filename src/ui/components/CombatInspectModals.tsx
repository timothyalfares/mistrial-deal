import { memo } from 'react';
import type { IntentPreview } from '../../engine/preview';
import type { CombatState } from '../../engine/state';
import type { EnemyIntent, TrialDefinition } from '../../types/trials';
import { formatEnemyIntentExtras } from '../combatViewHelpers';
import { DetailModal } from './DetailModal';
import { JurorPerkBadge, JuryBox } from './JuryBox';
import { MistrialDealSheet } from './hud/MistrialDealSheet';

export type DesktopInspect =
  | { kind: 'CASE_STATE' }
  | { kind: 'WITNESS' }
  | { kind: 'JUDGE' }
  | { kind: 'JURY' }
  | { kind: 'SWEAT' }
  | { kind: 'DRAMA' }
  | { kind: 'CONTEMPT' }
  | { kind: 'DEAL' }
  | { kind: 'RELIC'; relicId: string }
  | null;

interface CombatInspectModalsProps {
  inspect: DesktopInspect;
  state: CombatState;
  trial: TrialDefinition;
  caseTitle: string;
  witnessName: string;
  witnessQuote: string;
  isTotalCircus: boolean;
  crackBonus: number;
  dealThreshold: number;
  dealPenalty: number;
  nextIntent: EnemyIntent | undefined;
  intentPreview: IntentPreview | null;
  relicById: Map<string, { name: string; effect: string }>;
  muted?: boolean;
  onToggleMute?: () => void;
  onOpenGuide?: () => void;
  onAbandonRun?: () => void;
  onConfirmDeal?: () => void;
  onClose: () => void;
}

export const CombatInspectModals = memo(function CombatInspectModals({
  inspect,
  state,
  trial,
  caseTitle,
  witnessName,
  witnessQuote,
  isTotalCircus,
  crackBonus,
  dealThreshold,
  dealPenalty,
  nextIntent,
  intentPreview,
  relicById,
  muted,
  onToggleMute,
  onOpenGuide,
  onAbandonRun,
  onConfirmDeal,
  onClose,
}: CombatInspectModalsProps) {
  if (!inspect) return null;

  if (inspect.kind === 'CASE_STATE') {
    const judgeName = state.judgeName ?? trial.judgeName;
    const judgeRule = state.judgeRuleSummary ?? trial.judgeRuleSummary;
    return (
      <DetailModal kicker={`Turn ${state.turn} · Case State`} title={caseTitle} onClose={onClose}>
        {judgeName && judgeRule && (
          <div className="detail-section">
            <span className="detail-label">Presiding Judge · {judgeName}</span>
            <span>{judgeRule}</span>
          </div>
        )}
        {state.juryProfileName && state.juryProfileSummary && (
          <div className="detail-section">
            <span className="detail-label">Jury Mood · {state.juryProfileName}</span>
            <span>{state.juryProfileSummary}</span>
          </div>
        )}
        {state.witnessTraitName && state.witnessTraitSummary && (
          <div className="detail-section">
            <span className="detail-label">Witness Quirk · {state.witnessTraitName}</span>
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
        {state.bossTwistTriggered && state.bossTwistName && (
          <div className="detail-section">
            <span className="detail-label">Phase II Twist</span>
            <span>
              <strong>{state.bossTwistName}</strong> — {state.bossTwistSummary}
            </span>
          </div>
        )}
        {state.bossTwist2Triggered && state.bossTwist2Name && (
          <div className="detail-section">
            <span className="detail-label">Final Form Twist</span>
            <span>
              <strong>{state.bossTwist2Name}</strong> — {state.bossTwist2Summary}
            </span>
          </div>
        )}
        <div className="detail-section">
          <span className="detail-label">Active Stash ({state.relicIds.length})</span>
          {state.relicIds.length === 0 ? (
            <span>No stash items yet.</span>
          ) : (
            state.relicIds.map((id) => {
              const relic = relicById.get(id);
              return (
                <span key={id}>
                  <strong>{relic?.name ?? id}</strong> — {relic?.effect ?? ''}
                </span>
              );
            })
          )}
        </div>
        <div className="detail-section">
          <span className="detail-label">Witness Quote</span>
          <span className="detail-quote">{witnessQuote}</span>
        </div>
        {(onToggleMute || onOpenGuide || onAbandonRun) && (
          <div className="guide-actions">
            {onToggleMute && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={onToggleMute}>
                {muted ? 'Unmute Audio' : 'Mute Audio'}
              </button>
            )}
            {onOpenGuide && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  onClose();
                  onOpenGuide();
                }}
              >
                Quick Guide
              </button>
            )}
            {onAbandonRun && (
              <button
                type="button"
                className="btn btn--crimson btn--sm"
                onClick={() => {
                  onClose();
                  onAbandonRun();
                }}
              >
                Abandon Run
              </button>
            )}
          </div>
        )}
      </DetailModal>
    );
  }

  if (inspect.kind === 'WITNESS') {
    return (
      <DetailModal kicker={caseTitle} title={witnessName} onClose={onClose}>
        <div className="detail-section">
          <span className="detail-label">
            Nerve · {state.witnessCredibility}/{state.maxWitnessCredibility}
          </span>
          <span>0 → <strong>CRACK</strong> (+{crackBonus} Jury, next hit ×0.5)</span>
          <span>
            Lowered only by Nerve-breaking cards (e.g., <em>Sharp Question</em>, <em>Lead the Witness</em>). Optional — filling Jury still wins!
          </span>
          {state.witnessTraitName && state.witnessTraitSummary && (
            <span>
              <strong>{state.witnessTraitName}:</strong> {state.witnessTraitSummary}
            </span>
          )}
          <span className="detail-quote">{witnessQuote}</span>
        </div>

        {nextIntent && (
          <div className="detail-section">
            <span className="detail-label">Next Move</span>
            <strong>{nextIntent.name}</strong>
            {intentPreview && (
              <span>
                {[
                  intentPreview.baseSweat > 0 ? `+${intentPreview.effectiveSweat} Sweat` : '',
                  intentPreview.dramaDelta > 0 ? `+${intentPreview.dramaDelta} Drama` : '',
                  intentPreview.contemptDelta > 0 ? `+${intentPreview.contemptDelta} Contempt` : '',
                  ...formatEnemyIntentExtras(nextIntent),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </div>
        )}

        {state.mediaHeadlineSummary && (
          <div className="detail-section">
            <span className="detail-label">News</span>
            <span>{state.mediaHeadlineSummary}</span>
          </div>
        )}

        {state.bossTwistId !== null && (
          <div className="detail-section">
            <span className="detail-label">
              {state.bossTwistTriggered ? 'Twist (Active)' : 'Twist'}
            </span>
            <span>
              {state.bossTwistTriggered && state.bossTwistName
                ? `${state.bossTwistName} — ${state.bossTwistSummary}`
                : 'Triggers at 50% Jury.'}
            </span>
            {state.bossTwist2Id !== null && (
              <span>
                {state.bossTwist2Triggered && state.bossTwist2Name
                  ? `${state.bossTwist2Name} — ${state.bossTwist2Summary}`
                  : '2nd twist at 75% Jury.'}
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

  if (inspect.kind === 'SWEAT') {
    return (
      <DetailModal kicker="Composure" title="Sweat & Mistrial Deal" onClose={onClose}>
        <div className="detail-section">
          <span>
            <strong>{state.sweat} / {state.maxSweat}</strong> — Lose the trial if Sweat reaches max.
            Block absorbs incoming enemy Sweat this turn.
          </span>
        </div>
        <div className="detail-section">
          <span className="detail-label">Mistrial Deal</span>
          <span>
            {state.mistrialDealUsed
              ? 'Already used this trial.'
              : `Unlocks at ${dealThreshold} Sweat (50%) + 2 Energy: halves Sweat, resets Drama & Contempt to 0, +1 Sanction, +${dealPenalty} target Jury (+25%, min 15).`}
          </span>
        </div>
      </DetailModal>
    );
  }

  if (inspect.kind === 'DRAMA') {
    return (
      <DetailModal kicker="Push Your Luck" title="Drama & TOTAL CIRCUS" onClose={onClose}>
        <div className="detail-section">
          <span>
            Current Drama: <strong>{state.drama} / 100</strong>. Cools by 5 each turn.
          </span>
          <span>
            {state.archetype === 'SHOWMAN' ? (
              <>
                Showman Jury bonus: <strong>25→+1</strong>, <strong>50→+2</strong>,{' '}
                <strong>75→+3</strong>.{' '}
              </>
            ) : (
              <>
                <em>Showman only:</em> Jury bonus at 25/50/75 Drama (+1/+2/+3).{' '}
              </>
            )}
            At <strong>100 (TOTAL CIRCUS)</strong>: ×1.5 Jury gain <em>and</em> ×1.5 enemy Sweat
            for all defenders!
          </span>
        </div>
      </DetailModal>
    );
  }

  if (inspect.kind === 'CONTEMPT') {
    return (
      <DetailModal kicker="Bench Patience" title="Contempt & Sanctions" onClose={onClose}>
        <div className="detail-section">
          <span>
            Current Contempt: <strong>{state.contempt} / 100</strong> · Sanctions issued:{' '}
            <strong>{state.sanctionsCount}</strong>.
          </span>
          <span>
            At 100 Contempt, resets to 0 and adds a <strong>Contempt Fine</strong> (1 Energy &amp; 2 Sweat
            to clear, or +3 unblocked Sweat if left in hand).
          </span>
          <span>
            <strong>Sanctions stay all trial</strong> even after clearing the Fine — powering up{' '}
            per-Sanction payoff cards.
            {state.archetype === 'CHAOS_GREMLIN' && (
              <>
                {' '}
                Playing a Fine as Chaos Gremlin also grants <strong>+2 Jury</strong>!
              </>
            )}
          </span>
        </div>
      </DetailModal>
    );
  }

  if (inspect.kind === 'DEAL') {
    const hasCircusBench = state.judgeRuleId === 'CIRCUS_BENCH' && !state.witnessBroken;
    const threshold = dealThreshold;
    const ready =
      state.phase === 'PLAYER_TURN' &&
      !state.mistrialDealUsed &&
      state.energy >= 2 &&
      state.sweat >= threshold;
    return (
      <MistrialDealSheet
        ready={ready}
        used={state.mistrialDealUsed}
        sweat={state.sweat}
        maxSweat={state.maxSweat}
        drama={state.drama}
        contempt={state.contempt}
        energy={state.energy}
        targetJuryScore={state.targetJuryScore}
        threshold={threshold}
        penalty={dealPenalty}
        judgeWarning={
          hasCircusBench
            ? `${state.judgeName ?? 'Justice Chaos'}: +5 Sweat on Sanction while Witness is not cracked!`
            : null
        }
        onConfirm={() => onConfirmDeal?.()}
        onClose={onClose}
      />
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
