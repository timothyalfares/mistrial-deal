import { type CSSProperties, useCallback, useState } from 'react';
import type { RosterData } from '../engine/dataLoader';
import { getInstanceCardDef, getRelicById } from '../engine/dataLoader';
import {
  type IntentPreview,
  getWitnessCrackBonus,
  type previewEndTurnOutcome,
} from '../engine/preview';
import type { CombatEvent, CombatState } from '../engine/state';
import {
  CLOSING_ARGUMENTS_START_TURN,
  getClosingArgumentsSweatBonus,
  getDramaTier,
} from '../engine/state';
import type { PlaySfxOptions, SfxId } from '../types/platform';
import type { EnemyIntent, TrialDefinition } from '../types/trials';
import { CourtroomAtmosphere } from './components/CourtroomAtmosphere';
import { BagModal } from './components/BagModal';
import { BossTwistBanner } from './components/BossTwistBanner';
import { BreakingNewsBanner } from './components/BreakingNewsBanner';
import { DetailModal } from './components/DetailModal';
import { EventStamps, type StampItem } from './components/EventStamps';
import { FloatingPopups } from './components/FloatingPopups';
import { PrecedentStrip } from './components/PrecedentStrip';
import {
  BriefcaseIcon,
  FileStackIcon,
  SparkIcon,
  TrashBinIcon,
  VolumeIcon,
  VolumeOffIcon,
} from './components/Icons';
import { DealStamp, EndTurnPlate, EnergySeal, PileButton, ResourceTokens } from './components/hud/ConsolePieces';
import {
  contemptRing,
  dramaRing,
  endTurnTone,
  seatStatus,
  sweatRing,
  type SeatStatus,
} from './components/hud/hudHelpers';
import { IntentBadge } from './components/hud/IntentBadge';
import { InlineTutorialBanner } from './components/hud/InlineTutorialBanner';
import type { InlineTutorialStep } from './components/hud/inlineTutorial';
import { MistrialDealSheet } from './components/hud/MistrialDealSheet';
import { StatusRibbon } from './components/hud/StatusRibbon';
import { SweatBar } from './components/hud/SweatBar';
import { useGoalHint } from './components/hud/useGoalHint';
import { VitalRing } from './components/hud/VitalRing';
import { JurorPerkBadge, JuryBox } from './components/JuryBox';
import { MobileCardHand, type MobileDragCue } from './components/MobileCardHand';
import type { CombatJuiceState } from './useCombatJuice';

export type MobileDetailKey =
  | 'STAND'
  | 'JURY'
  | 'SWEAT'
  | 'DRAMA'
  | 'CONTEMPT'
  | 'EVIDENCE'
  | 'DEAL'
  | 'RELICS'
  | 'MENU'
  | 'BAG'
  | null;

interface MobileCombatViewProps {
  state: CombatState;
  events: CombatEvent[];
  roster: RosterData;
  trial: TrialDefinition;
  nextIntent: EnemyIntent | undefined;
  intentPreview: IntentPreview | null;
  endTurnPreview: ReturnType<typeof previewEndTurnOutcome>;
  witnessQuote: string;
  latestBanner: string;
  stamps: StampItem[];
  hasImpact: boolean;
  juice: CombatJuiceState;
  dealReady: boolean;
  suppressInitialDeal?: boolean;
  tutorialStep?: InlineTutorialStep | null;
  onDismissTutorial?: () => void;
  runLabel?: string;
  act?: 1 | 2;
  showBag?: boolean;
  muted?: boolean;
  onToggleMute?: () => void;
  onOpenGuide?: () => void;
  onPlaySfx?: (sfxId: SfxId, options?: PlaySfxOptions) => void;
  onHaptic?: (type: 'light' | 'medium' | 'heavy') => void;
  onPlayCard: (handIndex: number) => void;
  onUseItem?: (slotIndex: number) => void;
  onCutMistrialDeal: () => void;
  onEndTurn: () => void;
  onOpenPile: (pile: 'DRAW' | 'DISCARD' | 'EXHAUST') => void;
  onAbandonRun?: () => void;
}

import {
  clampPct,
  computeMistrialDealSweat,
  formatEnemyIntentExtras,
  formatTrialTierLabel,
  getDramaTierBadge,
  getMistrialDealTerms,
  JUROR_THRESHOLDS,
} from './combatViewHelpers';
import { getWitnessArt } from './components/WitnessPortrait';

export function MobileCombatView({
  state,
  roster,
  trial,
  nextIntent,
  intentPreview,
  endTurnPreview,
  witnessQuote,
  stamps,
  hasImpact: _hasImpact,
  juice,
  dealReady,
  suppressInitialDeal = false,
  tutorialStep = null,
  onDismissTutorial,
  act = 1,
  showBag = true,
  muted,
  onToggleMute,
  onOpenGuide,
  onPlaySfx,
  onHaptic,
  onPlayCard,
  onUseItem,
  onCutMistrialDeal,
  onEndTurn,
  onOpenPile,
  onAbandonRun,
}: MobileCombatViewProps) {
  const [detail, setDetail] = useState<MobileDetailKey>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [dragCue, setDragCue] = useState<MobileDragCue | null>(null);
  const { showGoalHint, dismissGoalHint } = useGoalHint();

  const handlePlayCardWithHint = useCallback(
    (idx: number) => {
      dismissGoalHint();
      onPlayCard(idx);
    },
    [dismissGoalHint, onPlayCard],
  );

  const handleFocusChange = useCallback((idx: number | null) => {
    setFocusedIndex(idx);
  }, []);

  const handleDragCueChange = useCallback((cue: MobileDragCue | null) => {
    setDragCue(cue);
  }, []);

  const seatStates: SeatStatus[] = (
    state.jurorSeats.length > 0
      ? state.jurorSeats.map((seat) => ({ threshold: seat.threshold, flipped: seat.flipped }))
      : JUROR_THRESHOLDS.map((threshold) => ({ threshold, flipped: false }))
  ).map((seat) =>
    seatStatus(clampPct(state.juryScore, state.targetJuryScore), seat.threshold, {
      flipped: seat.flipped,
      circus: getDramaTier(state.drama) === 'TOTAL_CIRCUS',
    }),
  );
  const dramaTier = getDramaTier(state.drama);
  const isTotalCircus = dramaTier === 'TOTAL_CIRCUS';
  const isPlayerTurn = state.phase === 'PLAYER_TURN';
  const recentLog = state.activeLog.slice(-6).reverse();
  const caseTitle = state.caseTitle ?? trial.name;
  const witnessName = state.witnessName ?? trial.witnessName;
  const witnessSrc = getWitnessArt(state.trialId, state.witnessPortrait);
  const juryPct = clampPct(state.juryScore, state.targetJuryScore);
  const sweatPct = clampPct(state.sweat, state.maxSweat);
  const isSweatDanger = sweatPct >= 60;
  const intentHasSweat = intentPreview !== null && intentPreview.baseSweat > 0;
  const intentHasPressure =
    intentPreview !== null &&
    (intentPreview.dramaDelta > 0 ||
      intentPreview.contemptDelta > 0 ||
      Boolean(nextIntent?.redactCards) ||
      Boolean(nextIntent?.addCurseId) ||
      Boolean(nextIntent?.stripBlock) ||
      Boolean(nextIntent?.drainEvidence) ||
      Boolean(nextIntent?.healWitness));
  const judgeActive = state.judgeRuleId === 'WAKE_UP_JURY' && state.turn % 3 === 0;
  const { threshold: dealThreshold, penalty: dealPenalty } = getMistrialDealTerms(state);
  const crackBonus = getWitnessCrackBonus(state);
  const dramaBadge = getDramaTierBadge(state.drama, state.archetype);
  const dramaHeat = Math.min(1, state.drama / 100).toFixed(2);
  const { incomingSweat: endTurnSweatRisk, isLethal: isLethalTurn, finesSweat: fineStingTotal } = endTurnPreview;

  const hasGotchaPayoffInHand = state.hand.some((inst) => {
    const card = getInstanceCardDef(roster, inst);
    return 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
  });

  const shakeClass = juice.activeImpactKind ? `stage-shake--${juice.activeImpactKind}` : '';
  const meterBump = juice.activeMeterBump;
  const visibleBanner =
    juice.activeTurnBanner && juice.activeTurnBanner.turn !== 1 ? juice.activeTurnBanner : null;
  const visibleHit = juice.activeEnemyHitCallout;

  const dismissFocus = () => {
    if (focusedIndex !== null) setFocusedIndex(null);
  };

  return (
    <div
      className={[
        'm-combat',
        showGoalHint && state.turn === 1 ? 'm-combat--has-hint' : '',
        isTotalCircus ? 'm-combat--circus' : '',
        isSweatDanger && !isTotalCircus ? 'm-combat--danger' : '',
        shakeClass,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--drama-heat': dramaHeat } as CSSProperties}
    >
      <CourtroomAtmosphere
        mode={isTotalCircus ? 'circus' : isSweatDanger ? 'danger' : 'combat'}
      />
      {/* ═══ ZONE 1: Slim status ribbon + floating vital rings ═══ */}
      <StatusRibbon
        turn={state.turn}
        tier={formatTrialTierLabel(trial.tier)}
        juryScore={state.juryScore}
        targetJuryScore={state.targetJuryScore}
        juryPct={juryPct}
        seats={seatStates}
        notches={[
          ...(state.bossTwistId !== null
            ? [{ pct: 50, triggered: state.bossTwistTriggered }]
            : []),
          ...(state.bossTwist2Id !== null
            ? [{ pct: 75, supreme: true, triggered: state.bossTwist2Triggered }]
            : []),
        ]}
        bump={meterBump.jury}
        onJuryClick={() => {
          dismissGoalHint();
          setDetail('JURY');
        }}
        goalHint={
          showGoalHint && state.turn === 1 && !tutorialStep ? (
            <span
              className="hud-goal-hint"
              role="status"
              onClick={(e) => {
                e.stopPropagation();
                dismissGoalHint();
              }}
            >
              ↑ Acquit: Fill Jury to {state.targetJuryScore}
            </span>
          ) : null
        }
        turnExtras={
          <>
            {state.turn === CLOSING_ARGUMENTS_START_TURN - 1 && (
              <span className="hud-closing-pill hud-closing-pill--warn">Closing next</span>
            )}
            {state.turn >= CLOSING_ARGUMENTS_START_TURN && (
              <span className="hud-closing-pill tnum">
                +{getClosingArgumentsSweatBonus(state.turn)} Sw
              </span>
            )}
          </>
        }
        actions={
          <button
            type="button"
            className="hud-icon-btn"
            onClick={() => setDetail('MENU')}
            aria-label={`Menu. Stash: ${state.relicIds.length} stash items`}
          >
            <SparkIcon size={16} />
            {state.relicIds.length > 0 && (
              <span className="hud-icon-btn__count tnum">{state.relicIds.length}</span>
            )}
          </button>
        }
      >
        <FloatingPopups popups={juice.popups} slot="jury" />
      </StatusRibbon>

      {state.activePrecedents.length > 0 && (
        <div className="hud-aux-bar hud-aux-bar--mobile">
          <PrecedentStrip precedents={state.activePrecedents} roster={roster} />
        </div>
      )}

      {/* ═══ ZONE 2: Atmospheric Courtroom Stage + Drop Halo ═══ */}
      <main className="m-stage" onClick={dismissFocus}>
        <div className="m-stage-chips">
          {(state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary) && (
            <button
              type="button"
              className={`hud-nameplate ${judgeActive ? 'hud-nameplate--active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                setDetail('STAND');
              }}
            >
              <strong>{(state.judgeName ?? trial.judgeName ?? '').replace(/^Judge\s+/i, '')}</strong>
            </button>
          )}
          {state.juryProfileName && state.juryProfileSummary && (
            <button
              type="button"
              className="hud-nameplate"
              onClick={(e) => {
                e.stopPropagation();
                setDetail('JURY');
              }}
            >
              <strong>{state.juryProfileName}</strong>
            </button>
          )}
        </div>

        {tutorialStep && !dragCue?.active && onDismissTutorial && (
          <div className="inline-tutorial-slot inline-tutorial-slot--mobile">
            <InlineTutorialBanner step={tutorialStep} compact onDismiss={onDismissTutorial} />
          </div>
        )}

        <div className="m-stand-row">
          <div
            className={`m-stand-ring ${tutorialStep?.target === 'DRAMA' ? 'tutorial-pulse' : ''}`}
            role="group"
            aria-label="Drama meter"
          >
            <VitalRing
              kind="drama"
              label={isTotalCircus ? 'Circus!' : 'Drama'}
              value={state.drama}
              model={dramaRing(state.drama, intentPreview?.dramaDelta ?? 0)}
              bump={meterBump.drama}
              ariaLabel={`Drama ${state.drama} of 100${dramaBadge ? ` (${dramaBadge})` : ''}${intentPreview?.dramaDelta ? `, projected +${intentPreview.dramaDelta}` : ''}`}
              onClick={() => setDetail('DRAMA')}
            >
              <FloatingPopups popups={juice.popups} slot="drama" />
              {dramaBadge && !isTotalCircus && (
                <span className="hud-ring__subbadge tnum" aria-hidden="true">
                  {dramaBadge}
                </span>
              )}
            </VitalRing>
          </div>

          <button
            type="button"
            className="m-hero"
            onClick={(e) => {
              e.stopPropagation();
              if (focusedIndex !== null) {
                setFocusedIndex(null);
              } else {
                setDetail('STAND');
              }
            }}
          >
            <div className="m-portrait-wrap">
              <FloatingPopups popups={juice.popups} slot="witness" />
              <div
                key={`mw_${juice.witnessSeq}`}
                className={[
                  'm-portrait',
                  state.witnessBroken ? 'm-portrait--cracked' : '',
                  dragCue?.armed && dragCue.targetsWitness ? 'm-portrait--targeted' : '',
                  juice.activeWitnessKind ? `witness-anim--${juice.activeWitnessKind}` : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <img
                  src={witnessSrc}
                  alt={witnessName}
                  className="portrait-img"
                  decoding="async"
                  draggable={false}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset['fallback']) {
                      img.dataset['fallback'] = '1';
                      img.src = getWitnessArt('trial_03');
                    }
                  }}
                />
                {state.witnessBroken && <span className="portrait-cracked-stamp">CRACKED</span>}
              </div>
              {nextIntent && intentPreview && (intentHasSweat || intentHasPressure) && (
                <div
                  className={`witness-intent-anchor witness-intent-anchor--mobile ${
                    tutorialStep?.target === 'INTENT' ? 'tutorial-pulse' : ''
                  }`}
                >
                  <IntentBadge
                    intentName={nextIntent.name}
                    intentPreview={intentPreview}
                    intent={nextIntent}
                    compact
                    lunge={juice.activeIntentLunge}
                    seqKey={`mi_${juice.enemyAttackSeq}`}
                  />
                </div>
              )}
              <div className="m-poise-pill hud-nerve-bar">
                <div
                  className="m-poise-fill"
                  style={{
                    transform: `scaleX(${clampPct(state.witnessCredibility, state.maxWitnessCredibility) / 100})`,
                  }}
                />
                <span className="m-poise-txt tnum">
                  {state.witnessBroken
                    ? 'CRACKED'
                    : `NERVE ${state.witnessCredibility}/${state.maxWitnessCredibility}`}
                </span>
              </div>
              {(!state.witnessBroken || state.witnessTraitName) && (
                <div className="m-witness-meta-row">
                  {!state.witnessBroken && (
                    <span className="hud-crack-tag tnum">
                      Crack +{crackBonus}
                    </span>
                  )}
                  {state.witnessTraitName && (
                    <span
                      className="m-witness-trait"
                      title={state.witnessTraitSummary ?? undefined}
                    >
                      {state.witnessTraitName}
                    </span>
                  )}
                </div>
              )}
            </div>
          </button>

          <div
            className={`m-stand-ring ${tutorialStep?.target === 'CONTEMPT' ? 'tutorial-pulse' : ''}`}
            role="group"
            aria-label="Contempt meter"
          >
            <VitalRing
              kind="contempt"
              label={state.sanctionsCount > 0 ? `Cont S${state.sanctionsCount}` : 'Contempt'}
              value={state.contempt}
              model={contemptRing(state.contempt, intentPreview?.contemptDelta ?? 0)}
              bump={meterBump.contempt}
              ariaLabel={`Contempt ${state.contempt} of 100${intentPreview?.contemptDelta ? `, projected +${intentPreview.contemptDelta}` : ''}`}
              onClick={() => setDetail('CONTEMPT')}
            >
              <FloatingPopups popups={juice.popups} slot="contempt" />
            </VitalRing>
          </div>
        </div>

        {/* Interactive Drag-Up Drop-Target Halo in Open Airspace */}
        <div
          className={[
            'm-drop-zone',
            dragCue?.active ? 'm-drop-zone--visible' : '',
            dragCue?.armed ? 'm-drop-zone--armed' : '',
            dragCue?.armed && dragCue.gotchaReady ? 'm-drop-zone--gotcha' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-hidden={!dragCue?.active}
        >
          {dragCue?.active && (
            <span className="m-drop-zone__pill">
              {dragCue.armed
                ? dragCue.gotchaReady
                  ? `SLAM GOTCHA! (+${dragCue.preview.finalJury} JURY)`
                  : `RELEASE TO PLAY · ${dragCue.card.name}`
                : 'Drag higher to play'}
            </span>
          )}
        </div>
      </main>

      {/* ═══ ZONE 3: Thumb Zone (Fanned Playing-Card Hand + Unified Tactical Console) ═══ */}
      <div className="m-thumb-zone">
        <MobileCardHand
          state={state}
          roster={roster}
          isPlayerTurn={isPlayerTurn}
          focusedIndex={focusedIndex}
          onFocusChange={handleFocusChange}
          onPlayCard={handlePlayCardWithHint}
          onDragCueChange={handleDragCueChange}
          suppressInitialDeal={suppressInitialDeal}
          tutorialCardIndex={tutorialStep?.highlightCardIndex ?? null}
          {...(onPlaySfx ? { onPlaySfx } : {})}
          {...(onHaptic ? { onHaptic } : {})}
        />

        <footer className="m-console">
          <div className="m-console-tray">
            <SweatBar
              sweat={state.sweat}
              maxSweat={state.maxSweat}
              model={sweatRing(state.sweat, state.maxSweat, endTurnSweatRisk, isLethalTurn)}
              incomingSweat={endTurnSweatRisk}
              witnessAttacking={intentHasSweat}
              bump={meterBump.sweat}
              compact
              onClick={() => {
                onPlaySfx?.('modal_open');
                setDetail('SWEAT');
              }}
            >
              <FloatingPopups popups={juice.popups} slot="sweat" />
            </SweatBar>
            <ResourceTokens
              block={state.block}
              evidence={state.evidenceStacks}
              evidenceHot={state.evidenceStacks > 0 && hasGotchaPayoffInHand}
              pulseBlock={tutorialStep?.target === 'BLOCK'}
              pulseEvidence={tutorialStep?.target === 'EVIDENCE'}
              onEvidenceClick={() => {
                onPlaySfx?.('modal_open');
                setDetail('EVIDENCE');
              }}
            />
            {!state.mistrialDealUsed && (
              <DealStamp
                ready={dealReady}
                sweat={state.sweat}
                sweatSaved={computeMistrialDealSweat(state.sweat).sweatSaved}
                threshold={dealThreshold}
                compact
                onClick={() => {
                  onPlaySfx?.('modal_open');
                  setDetail('DEAL');
                }}
              />
            )}
          </div>

          <div className="m-console-main">
            <div className="m-console-energy">
              <FloatingPopups popups={juice.popups} slot="desk" />
              <EnergySeal energy={state.energy} maxEnergy={state.maxEnergy} />
            </div>
            <PileButton
              label="Piles"
              count={state.drawPile.length + state.discardPile.length}
              icon={<FileStackIcon size={18} />}
              onClick={() => {
                onPlaySfx?.('modal_open');
                onOpenPile('DRAW');
              }}
            />
            {showBag ? (
              <button
                type="button"
                className="hud-pile"
                onClick={() => {
                  onPlaySfx?.('modal_open');
                  setDetail('BAG');
                }}
                aria-label={`Briefcase bag, ${state.itemSlots.length} of ${Math.max(state.maxItemSlots, state.itemSlots.length)} items`}
              >
                <BriefcaseIcon size={18} />
                {state.itemSlots.length > 0 && (
                  <span className="hud-pile__count tnum">{state.itemSlots.length}</span>
                )}
              </button>
            ) : (
              <PileButton
                label="Discard"
                count={state.discardPile.length}
                icon={<TrashBinIcon size={18} />}
                onClick={() => {
                  onPlaySfx?.('modal_open');
                  onOpenPile('DISCARD');
                }}
              />
            )}
            <EndTurnPlate
              tone={endTurnTone(isLethalTurn, fineStingTotal)}
              fineStingTotal={fineStingTotal}
              incomingSweat={endTurnSweatRisk}
              handPenalties={endTurnPreview.handPenalties}
              disabled={!isPlayerTurn}
              {...(tutorialStep?.target === 'END_TURN' ? { className: 'tutorial-pulse' } : {})}
              onClick={onEndTurn}
            />
          </div>
        </footer>
      </div>

      {juice.activeImpactKind && juice.activeImpactKind !== 'hit' && (
        <div
          key={`mflash_${juice.impactSeq}`}
          className={`impact-flash impact-flash--${juice.activeImpactKind}`}
          aria-hidden="true"
        />
      )}

      {visibleHit && (
        <div
          key={`mhit_${visibleHit.seq}`}
          className={`m-hit-callout m-hit-callout--${visibleHit.tone}`}
          role="status"
          aria-live="polite"
        >
          {visibleHit.tone === 'blocked' ? (
            <>
              <strong>BLOCKED!</strong>
              <span className="m-hit-callout__sub tnum">
                {visibleHit.sweatBlocked} Sweat stopped
              </span>
            </>
          ) : (
            <>
              <strong className="tnum">
                +{visibleHit.sweatTaken + visibleHit.fineSting} Sweat
              </strong>
              <span className="m-hit-callout__sub tnum">
                {visibleHit.sweatBlocked > 0 ? `Blocked ${visibleHit.sweatBlocked}` : visibleHit.intentName}
                {visibleHit.fineSting > 0 && visibleHit.sweatTaken > 0
                  ? ` · Fine +${visibleHit.fineSting}`
                  : ''}
              </span>
            </>
          )}
        </div>
      )}

      {visibleBanner && (
        <div key={`mtb_${visibleBanner.seq}`} className="turn-banner" aria-hidden="true">
          <span>Turn {visibleBanner.turn}</span>
          {getClosingArgumentsSweatBonus(visibleBanner.turn) > 0 && (
            <span className="turn-banner__sub tnum">
              Closing Arguments · +{getClosingArgumentsSweatBonus(visibleBanner.turn)} Sweat
            </span>
          )}
        </div>
      )}

      <EventStamps stamps={stamps} />

      <BreakingNewsBanner
        key={`${state.seed}_${state.trialId}_${state.mediaHeadlineId ?? 'none'}`}
        trialKey={`${state.seed}_${state.trialId}_${state.mediaHeadlineId ?? 'none'}`}
        headlineText={state.mediaHeadlineText}
        summary={state.mediaHeadlineSummary}
        statTag={state.mediaHeadlineStatTag}
        {...(onPlaySfx ? { onDismiss: () => onPlaySfx('ui_click') } : {})}
      />

      {state.bossTwistTriggered && state.bossTwistId !== null && !state.bossTwist2Triggered && (
        <BossTwistBanner
          key={`${state.seed}_${state.trialId}_twist1_${state.bossTwistId}`}
          twistKey={`${state.seed}_${state.trialId}_twist1_${state.bossTwistId}`}
          phaseLabel="Phase II"
          twistName={state.bossTwistName}
          twistSummary={state.bossTwistSummary}
          witnessName={witnessName}
          witnessPortraitSrc={witnessSrc}
          {...(onPlaySfx ? { onDismiss: () => onPlaySfx('ui_click') } : {})}
        />
      )}

      {state.bossTwist2Triggered && state.bossTwist2Id !== null && (
        <BossTwistBanner
          key={`${state.seed}_${state.trialId}_twist2_${state.bossTwist2Id}`}
          twistKey={`${state.seed}_${state.trialId}_twist2_${state.bossTwist2Id}`}
          phaseLabel="Final Form"
          twistName={state.bossTwist2Name}
          twistSummary={state.bossTwist2Summary}
          witnessName={witnessName}
          witnessPortraitSrc={witnessSrc}
          {...(onPlaySfx ? { onDismiss: () => onPlaySfx('ui_click') } : {})}
        />
      )}

      {detail === 'STAND' && (
        <DetailModal kicker={caseTitle} title={witnessName} onClose={() => setDetail(null)}>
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

          {(state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary) && (
            <div className="detail-section">
              <span className="detail-label">
                Judge · {(state.judgeName ?? trial.judgeName ?? '').replace(/^Judge\s+/i, '')}
              </span>
              <span>{state.judgeRuleSummary ?? trial.judgeRuleSummary}</span>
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
      )}

      {detail === 'JURY' && (
        <DetailModal kicker="Victory Meter" title="Jury Persuasion" onClose={() => setDetail(null)}>
          <JuryBox
            juryScore={state.juryScore}
            targetJuryScore={state.targetJuryScore}
            isTotalCircus={isTotalCircus}
            profileName={state.juryProfileName}
            profileSummary={state.juryProfileSummary}
            jurorSeats={state.jurorSeats}
          />
          <div className="detail-section">
            <span>Goal: <strong>{state.juryScore} / {state.targetJuryScore} Jury</strong> to win acquittal.</span>
          </div>
          {state.juryProfileName && state.juryProfileSummary && (
            <div className="detail-section">
              <span className="detail-label">Jury Panel: {state.juryProfileName}</span>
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
          {(state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary) && (
            <div className="detail-section">
              <span className="detail-label">{state.judgeName ?? trial.judgeName}</span>
              <span>{state.judgeRuleSummary ?? trial.judgeRuleSummary}</span>
            </div>
          )}
        </DetailModal>
      )}

      {detail === 'SWEAT' && (
        <DetailModal kicker="Composure" title="Sweat & Mistrial Deal" onClose={() => setDetail(null)}>
          <div className="detail-section">
            <span><strong>{state.sweat} / {state.maxSweat}</strong> — Lose at max Sweat. Block absorbs enemy Sweat.</span>
          </div>
          <div className="detail-section">
            <span className="detail-label">Mistrial Deal</span>
            <span>At 50% Sweat ({dealThreshold}) + 2 Energy: halves Sweat, resets Drama &amp; Contempt to 0, +1 Sanction, +{dealPenalty} target Jury (+25%, min 15).</span>
          </div>
        </DetailModal>
      )}

      {detail === 'DRAMA' && (
        <DetailModal kicker="Push Your Luck" title="Drama & TOTAL CIRCUS" onClose={() => setDetail(null)}>
          <div className="detail-section">
            <span>
              {state.archetype === 'SHOWMAN' ? (
                <>Showman Jury bonus: 25→+1, 50→+2, 75→+3. </>
              ) : (
                <><em>Showman only:</em> +1/+2/+3 Jury at 25/50/75 Drama. </>
              )}
              Cools -5/turn. At <strong>100</strong>: ×1.5 Jury &amp; ×1.5 Sweat!
            </span>
          </div>
        </DetailModal>
      )}

      {detail === 'CONTEMPT' && (
        <DetailModal kicker="Bench Patience" title="Contempt & Sanctions" onClose={() => setDetail(null)}>
          <div className="detail-section">
            <span>
              Sanctions: <strong>{state.sanctionsCount}</strong> (stay all trial even after clearing a Fine).
              At 100 Contempt, resets to 0 and adds a Contempt Fine (+3 unplayed Sweat, or 1E + 2 Sweat to exhaust{state.archetype === 'CHAOS_GREMLIN' ? ' +2 Jury' : ''}).
            </span>
          </div>
        </DetailModal>
      )}

      {detail === 'DEAL' && (
        <MistrialDealSheet
          ready={dealReady}
          used={state.mistrialDealUsed}
          sweat={state.sweat}
          maxSweat={state.maxSweat}
          drama={state.drama}
          contempt={state.contempt}
          energy={state.energy}
          targetJuryScore={state.targetJuryScore}
          threshold={dealThreshold}
          penalty={dealPenalty}
          judgeWarning={
            state.judgeRuleId === 'CIRCUS_BENCH' && !state.witnessBroken
              ? `${state.judgeName ?? 'Justice Chaos'}: +5 Sweat on Sanction while Witness is not cracked!`
              : null
          }
          onConfirm={onCutMistrialDeal}
          onClose={() => setDetail(null)}
        />
      )}

      {detail === 'EVIDENCE' && (
        <DetailModal kicker="Combo Ammo" title="Evidence & GOTCHA!" onClose={() => setDetail(null)}>
          <div className="detail-section">
            <span>Current Evidence: <strong>{state.evidenceStacks}</strong>. Playing a PAYOFF card spends ALL Evidence for +2 Jury per stack plus refunds/draw.</span>
          </div>
        </DetailModal>
      )}

      {detail === 'BAG' && (
        <BagModal
          itemSlots={state.itemSlots}
          maxItemSlots={state.maxItemSlots}
          roster={roster}
          act={act}
          disabled={state.phase !== 'PLAYER_TURN'}
          {...(onUseItem ? { onUseItem } : {})}
          onClose={() => setDetail(null)}
        />
      )}

      {detail === 'RELICS' && (
        <DetailModal kicker="Briefcase" title={`Stash (${state.relicIds.length})`} onClose={() => setDetail(null)}>
          <div className="detail-section">
            {state.relicIds.map((id) => {
              const relic = getRelicById(roster, id);
              return (
                <div key={id}>
                  <strong>{relic?.name ?? id}:</strong> {relic?.effect}
                </div>
              );
            })}
          </div>
        </DetailModal>
      )}

      {detail === 'MENU' && (
        <DetailModal
          kicker="Case File"
          title="Combat Log & Case"
          onClose={() => {
            setConfirmAbandon(false);
            setDetail(null);
          }}
        >
          {state.juryProfileName && state.juryProfileSummary && (
            <div className="detail-section">
              <span className="detail-label">Jury Panel: {state.juryProfileName}</span>
              <div>{state.juryProfileSummary}</div>
            </div>
          )}
          {state.relicIds.length > 0 && (
            <div className="detail-section">
              <span className="detail-label">Active Stash ({state.relicIds.length})</span>
              {state.relicIds.map((id) => {
                const relic = getRelicById(roster, id);
                return (
                  <div key={id}>
                    <strong>{relic?.name ?? id}:</strong> {relic?.effect}
                  </div>
                );
              })}
            </div>
          )}
          {(onOpenGuide || onToggleMute) && (
            <div className="detail-actions" style={{ justifyContent: 'flex-start' }}>
              {onOpenGuide && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setDetail(null);
                    onOpenGuide();
                  }}
                >
                  Quick Guide
                </button>
              )}
              {onToggleMute && (
                <button type="button" className="btn" onClick={onToggleMute}>
                  {muted ? <VolumeOffIcon size={14} /> : <VolumeIcon size={14} />}
                  {muted ? 'Sound off' : 'Sound on'}
                </button>
              )}
            </div>
          )}
          <div className="detail-section">
            <span className="detail-label">Court Reporter Log</span>
            {recentLog.map((line, i) => (
              <div key={`${i}-${line}`}>{line}</div>
            ))}
          </div>
          {onAbandonRun && (
            <div className="detail-actions">
              {confirmAbandon ? (
                <>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => setConfirmAbandon(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn--crimson"
                    onClick={() => {
                      setConfirmAbandon(false);
                      setDetail(null);
                      onAbandonRun();
                    }}
                  >
                    Confirm Abandon
                  </button>
                </>
              ) : (
                <button type="button" className="btn" onClick={() => setConfirmAbandon(true)}>
                  Abandon Run
                </button>
              )}
            </div>
          )}
        </DetailModal>
      )}
    </div>
  );
}
