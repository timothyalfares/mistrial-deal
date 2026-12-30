import { type CSSProperties, useCallback, useState } from 'react';
import type { RosterData } from '../engine/dataLoader';
import { getInstanceCardDef, getRelicById } from '../engine/dataLoader';
import {
  type IntentPreview,
  getWitnessCrackBonus,
  previewUnplayedFinesSweat,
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
import { BossTwistBanner } from './components/BossTwistBanner';
import { BreakingNewsBanner } from './components/BreakingNewsBanner';
import { DetailModal } from './components/DetailModal';
import { EventStamps, type StampItem } from './components/EventStamps';
import { FloatingPopups } from './components/FloatingPopups';
import {
  BoltIcon,
  FlameIcon,
  FolderIcon,
  GavelIcon,
  ScaleIcon,
  ShieldIcon,
  SparkIcon,
  VolumeIcon,
  VolumeOffIcon,
} from './components/Icons';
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
  | 'RELICS'
  | 'MENU'
  | null;

interface MobileCombatViewProps {
  state: CombatState;
  events: CombatEvent[];
  roster: RosterData;
  trial: TrialDefinition;
  nextIntent: EnemyIntent | undefined;
  intentPreview: IntentPreview | null;
  witnessQuote: string;
  latestBanner: string;
  stamps: StampItem[];
  hasImpact: boolean;
  juice: CombatJuiceState;
  dealReady: boolean;
  suppressInitialDeal?: boolean;
  runLabel?: string;
  muted?: boolean;
  onToggleMute?: () => void;
  onOpenGuide?: () => void;
  onPlaySfx?: (sfxId: SfxId, options?: PlaySfxOptions) => void;
  onHaptic?: (type: 'light' | 'medium' | 'heavy') => void;
  onPlayCard: (handIndex: number) => void;
  onCutMistrialDeal: () => void;
  onEndTurn: () => void;
  onOpenPile: (pile: 'DRAW' | 'DISCARD' | 'EXHAUST') => void;
  onAbandonRun?: () => void;
}

import {
  clampPct,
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
  witnessQuote,
  stamps,
  hasImpact: _hasImpact,
  juice,
  dealReady,
  suppressInitialDeal = false,
  muted,
  onToggleMute,
  onOpenGuide,
  onPlaySfx,
  onHaptic,
  onPlayCard,
  onCutMistrialDeal,
  onEndTurn,
  onOpenPile,
  onAbandonRun,
}: MobileCombatViewProps) {
  const [detail, setDetail] = useState<MobileDetailKey>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [dragCue, setDragCue] = useState<MobileDragCue | null>(null);

  const handleFocusChange = useCallback((idx: number | null) => {
    setFocusedIndex(idx);
  }, []);

  const handleDragCueChange = useCallback((cue: MobileDragCue | null) => {
    setDragCue(cue);
  }, []);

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
    intentPreview !== null && (intentPreview.dramaDelta > 0 || intentPreview.contemptDelta > 0);
  const judgeActive = state.judgeRuleId === 'WAKE_UP_JURY' && state.turn % 3 === 0;
  const pipTotal = Math.max(state.maxEnergy, state.energy);
  const { threshold: dealThreshold, penalty: dealPenalty } = getMistrialDealTerms(state);
  const crackBonus = getWitnessCrackBonus(state);
  const dramaBadge = getDramaTierBadge(state.drama);
  const dramaHeat = Math.min(1, state.drama / 100).toFixed(2);
  const fineStingTotal = previewUnplayedFinesSweat(state, roster);
  const endTurnSweatRisk = (intentPreview?.unblocked ?? 0) + fineStingTotal;
  const isLethalTurn = endTurnSweatRisk > 0 && state.sweat + endTurnSweatRisk >= state.maxSweat;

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
      {/* ═══ ZONE 1: Compact Unified Top Telemetry HUD ═══ */}
      <header className="m-hud" onClick={dismissFocus}>
        {/* 1A: Micro Utility Strip */}
        <div className="m-hud-top">
          <div className="m-hud-top-left">
            <span className="m-turn-pill tnum">Turn {state.turn}</span>
            {state.turn === CLOSING_ARGUMENTS_START_TURN - 1 && (
              <span className="hud-closing-pill hud-closing-pill--warn">Closing next</span>
            )}
            {state.turn >= CLOSING_ARGUMENTS_START_TURN && (
              <span className="hud-closing-pill tnum">
                +{getClosingArgumentsSweatBonus(state.turn)} Sw
              </span>
            )}
            <span className="m-trial-kicker">{trial.tier}</span>
          </div>

          <div className="m-top-actions">
            <button
              type="button"
              className="m-micro-btn m-micro-btn--relic"
              onClick={(e) => {
                e.stopPropagation();
                setDetail('RELICS');
              }}
              aria-label={`Active stash: ${state.relicIds.length}`}
            >
              <SparkIcon size={11} />
              <span className="tnum">{state.relicIds.length}</span>
            </button>

            {onOpenGuide && (
              <button
                type="button"
                className="m-micro-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenGuide();
                }}
                aria-label="Quick guide"
              >
                <span aria-hidden="true" style={{ fontWeight: 800 }}>?</span>
              </button>
            )}

            {onToggleMute && (
              <button
                type="button"
                className="m-micro-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMute();
                }}
                aria-label="Toggle sound"
              >
                {muted ? <VolumeOffIcon size={13} /> : <VolumeIcon size={13} />}
              </button>
            )}

            <button
              type="button"
              className="m-micro-btn"
              onClick={(e) => {
                e.stopPropagation();
                setDetail('MENU');
              }}
            >
              Info
            </button>
          </div>
        </div>

        {/* 1B: Inline Jury Bar + 5 Live Juror Pips */}
        <button
          type="button"
          className={`m-hud-jury ${meterBump.jury ? 'hud-meter-pop' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            setDetail('JURY');
          }}
        >
          <div className="m-hud-jury-bar" style={{ position: 'relative' }}>
            <FloatingPopups popups={juice.popups} slot="jury" />
            <div className="hud-meter-head">
              <span className="hud-meter-label">
                <ScaleIcon size={11} /> Jury
              </span>
              <span className="hud-meter-val tnum">
                {state.juryScore}/{state.targetJuryScore}
              </span>
            </div>
            <div className="meter-track-wrap">
              <div className="meter-track">
                <div
                  className="meter-fill meter-fill--jury"
                  style={{ transform: `scaleX(${juryPct / 100})` }}
                />
              </div>
              {state.bossTwistId !== null && (
                <span
                  className={`twist-notch ${state.bossTwistTriggered ? 'twist-notch--triggered' : ''}`}
                  style={{ left: '50%' }}
                  aria-label={state.bossTwistTriggered ? 'Boss twist triggered at 50%' : 'Boss twist threshold at 50%'}
                />
              )}
              {state.bossTwist2Id !== null && (
                <span
                  className={`twist-notch twist-notch--supreme ${state.bossTwist2Triggered ? 'twist-notch--triggered' : ''}`}
                  style={{ left: '75%' }}
                  aria-label={state.bossTwist2Triggered ? 'Supreme boss twist triggered at 75%' : 'Supreme boss twist threshold at 75%'}
                />
              )}
            </div>
          </div>

          <div className="m-juror-pips" aria-label={`Jury mood: ${Math.round(juryPct)}% convinced`}>
            {JUROR_THRESHOLDS.map((threshold) => {
              const convinced = juryPct >= threshold;
              const leaning = !convinced && juryPct >= threshold - 18;
              const cls = convinced
                ? 'm-juror-pip--convinced'
                : isTotalCircus
                  ? 'm-juror-pip--shocked'
                  : leaning
                    ? 'm-juror-pip--leaning'
                    : '';
              return (
                <span key={threshold} className={`m-juror-pip ${cls}`} aria-hidden="true">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <circle cx="12" cy="11" r="7" />
                    {convinced ? (
                      <>
                        <path d="M9 10v0.5M15 10v0.5" />
                        <path d="M8.5 13.5c1.5 2 5.5 2 7 0" />
                      </>
                    ) : isTotalCircus ? (
                      <>
                        <circle cx="9.5" cy="10" r="0.9" fill="currentColor" />
                        <circle cx="14.5" cy="10" r="0.9" fill="currentColor" />
                        <circle cx="12" cy="14.5" r="1.5" />
                      </>
                    ) : (
                      <>
                        <path d="M9 10h1.8M13.2 10h1.8" />
                        <path d={leaning ? 'M9.5 14h5' : 'M9.5 15c1.2-1 3.8-1 5 0'} />
                      </>
                    )}
                  </svg>
                </span>
              );
            })}
          </div>
        </button>

        {/* 1C: 3-Column Vitals Strip (Sweat · Drama w/ notches · Contempt) */}
        <section className="m-hud-vitals" aria-label="Courtroom vitals">
          <button
            type="button"
            className={`m-vital-btn ${isSweatDanger ? 'm-vital-btn--danger' : ''} ${
              meterBump.sweat ? 'hud-meter-pop' : ''
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setDetail('SWEAT');
            }}
          >
            <FloatingPopups popups={juice.popups} slot="sweat" />
            <div className="hud-meter-head">
              <span className="m-vital-label">Sweat</span>
              <span className="m-vital-val tnum">
                {state.sweat}/{state.maxSweat}
              </span>
            </div>
            <div className="meter-track">
              <div
                className={`meter-fill ${isSweatDanger ? 'meter-fill--sweat' : 'meter-fill--sweat-calm'}`}
                style={{ transform: `scaleX(${sweatPct / 100})` }}
              />
            </div>
          </button>

          <button
            type="button"
            className={`m-vital-btn ${isTotalCircus ? 'm-vital-btn--circus' : ''} ${
              meterBump.drama ? 'hud-meter-pop' : ''
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setDetail('DRAMA');
            }}
          >
            <FloatingPopups popups={juice.popups} slot="drama" />
            <div className="hud-meter-head">
              <span className="m-vital-label">
                <FlameIcon size={10} /> {isTotalCircus ? 'Circus!' : 'Drama'}
                {dramaBadge && (
                  <em className={`drama-bonus-pill ${isTotalCircus ? 'drama-bonus-pill--circus' : ''}`}>
                    {dramaBadge}
                  </em>
                )}
              </span>
              <span className="m-vital-val tnum">{state.drama}</span>
            </div>
            <div className="meter-track">
              <div
                className="meter-fill meter-fill--drama"
                style={{ transform: `scaleX(${clampPct(state.drama, 100) / 100})` }}
              />
              <div className="meter-notches" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>
            </div>
          </button>

          <button
            type="button"
            className={`m-vital-btn ${meterBump.contempt ? 'hud-meter-pop' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setDetail('CONTEMPT');
            }}
          >
            <FloatingPopups popups={juice.popups} slot="contempt" />
            <div className="hud-meter-head">
              <span className="m-vital-label">
                Contempt
                {state.sanctionsCount > 0 && <em className="m-sanc-tag">S{state.sanctionsCount}</em>}
              </span>
              <span className="m-vital-val tnum">{state.contempt}</span>
            </div>
            <div className="meter-track">
              <div
                className="meter-fill meter-fill--contempt"
                style={{ transform: `scaleX(${clampPct(state.contempt, 100) / 100})` }}
              />
            </div>
          </button>
        </section>
      </header>

      {/* ═══ ZONE 2: Atmospheric Courtroom Stage + Drop Halo ═══ */}
      <main className="m-stage" onClick={dismissFocus}>
        <div className="m-stage-chips">
          {(state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary) && (
            <button
              type="button"
              className={`m-stage-pill m-court-chip ${judgeActive ? 'm-stage-pill--active' : ''}`}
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
              className="m-stage-pill m-court-chip m-court-chip--jury"
              onClick={(e) => {
                e.stopPropagation();
                setDetail('JURY');
              }}
            >
              <strong>{state.juryProfileName}</strong>
            </button>
          )}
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
              <img src={witnessSrc} alt={witnessName} className="portrait-img" decoding="async" draggable={false} />
              {state.witnessBroken && <span className="portrait-cracked-stamp">CRACKED</span>}
            </div>
            {nextIntent && intentPreview && (intentHasSweat || intentHasPressure) && (
              <div
                key={`mi_${juice.enemyAttackSeq}`}
                className={[
                  'witness-intent-anchor witness-intent-anchor--mobile',
                  juice.activeIntentLunge ? 'intent-card--lunge' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-hidden="true"
              >
                {intentHasSweat && (
                  <span
                    className={[
                      'witness-intent-badge witness-intent-badge--sm tnum',
                      intentPreview.unblocked === 0
                        ? 'witness-intent-badge--safe'
                        : intentPreview.blocked > 0
                          ? 'witness-intent-badge--partial'
                          : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {intentPreview.unblocked === 0 ? (
                      <>
                        <ShieldIcon size={10} />
                        <span>0</span>
                      </>
                    ) : (
                      <>
                        <FlameIcon size={10} />
                        <span>
                          {intentPreview.blocked > 0
                            ? `${intentPreview.effectiveSweat}→${intentPreview.unblocked}`
                            : intentPreview.effectiveSweat}
                        </span>
                      </>
                    )}
                  </span>
                )}
                {intentPreview.dramaDelta > 0 && (
                  <span className="witness-intent-sub witness-intent-sub--drama tnum">
                    +{intentPreview.dramaDelta} Dr
                  </span>
                )}
                {intentPreview.contemptDelta > 0 && (
                  <span className="witness-intent-sub witness-intent-sub--contempt tnum">
                    +{intentPreview.contemptDelta} Ct
                  </span>
                )}
              </div>
            )}
            <div className="m-poise-pill">
              <div
                className="m-poise-fill"
                style={{
                  transform: `scaleX(${clampPct(state.witnessCredibility, state.maxWitnessCredibility) / 100})`,
                }}
              />
              <span className="m-poise-txt tnum">
                {state.witnessBroken
                  ? 'CRACKED'
                  : `${witnessName.split(' ').pop()} ${state.witnessCredibility}/${state.maxWitnessCredibility}`}
              </span>
            </div>
            {state.witnessTraitName && (
              <span
                className="m-witness-trait"
                title={state.witnessTraitSummary ?? undefined}
              >
                {state.witnessTraitName}
              </span>
            )}
          </div>
        </button>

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
          onPlayCard={onPlayCard}
          onDragCueChange={handleDragCueChange}
          suppressInitialDeal={suppressInitialDeal}
          {...(onPlaySfx ? { onPlaySfx } : {})}
          {...(onHaptic ? { onHaptic } : {})}
        />

        <footer className="m-console">
          <div className="m-console-res">
            <FloatingPopups popups={juice.popups} slot="desk" />
            <span className="m-energy-badge" title="Energy available this turn">
              <BoltIcon size={12} />
              <span className="tnum">
                {state.energy}/{state.maxEnergy}
              </span>
              <span className="m-energy-pips" aria-hidden="true">
                {Array.from({ length: pipTotal }).map((_, i) => (
                  <span
                    key={i}
                    className={`m-energy-pip ${i < state.energy ? 'm-energy-pip--lit' : ''}`}
                  />
                ))}
              </span>
            </span>

            <span className={`m-res-pill m-res-pill--block ${state.block === 0 ? 'm-res-pill--idle' : ''}`}>
              <ShieldIcon size={11} /> {state.block}
            </span>

            <button
              type="button"
              className={`m-res-pill m-res-pill--evidence ${
                state.evidenceStacks > 0 && hasGotchaPayoffInHand ? 'm-res-pill--hot' : ''
              }`}
              onClick={() => {
                onPlaySfx?.('modal_open');
                setDetail('EVIDENCE');
              }}
            >
              <FolderIcon size={11} /> {state.evidenceStacks} Ev
            </button>

            {!state.mistrialDealUsed && (
              <button
                type="button"
                className={`m-deal-btn ${dealReady ? 'm-deal-btn--ready' : 'm-deal-btn--locked'}`}
                onClick={() => {
                  if (dealReady) {
                    onCutMistrialDeal();
                  } else {
                    onPlaySfx?.('modal_open');
                    setDetail('SWEAT');
                  }
                }}
              >
                {dealReady ? 'Deal · 2⚡' : `Deal @ ${dealThreshold}`}
              </button>
            )}
          </div>

          <div className="m-console-actions">
            <button
              type="button"
              className="m-pile-btn"
              onClick={() => {
                onPlaySfx?.('modal_open');
                onOpenPile('DRAW');
              }}
            >
              <span className="m-pile-n tnum">{state.drawPile.length}</span>
              <span className="m-pile-l">Draw</span>
            </button>
            <button
              type="button"
              className="m-pile-btn"
              onClick={() => {
                onPlaySfx?.('modal_open');
                onOpenPile('DISCARD');
              }}
            >
              <span className="m-pile-n tnum">{state.discardPile.length}</span>
              <span className="m-pile-l">Disc</span>
            </button>
            <button
              type="button"
              className={`m-pile-btn ${state.exhaustPile.length === 0 ? 'm-pile-btn--dim' : ''}`}
              onClick={() => {
                onPlaySfx?.('modal_open');
                onOpenPile('EXHAUST');
              }}
            >
              <span className="m-pile-n tnum">{state.exhaustPile.length}</span>
              <span className="m-pile-l">Exh</span>
            </button>
            <button
              type="button"
              className={[
                'm-end-btn',
                isLethalTurn ? 'm-end-btn--lethal' : fineStingTotal > 0 ? 'm-end-btn--fine' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={onEndTurn}
              disabled={!isPlayerTurn}
            >
              <GavelIcon size={16} />
              <span className="m-end-btn__stack">
                <span>End Turn</span>
                {isLethalTurn ? (
                  <small className="end-turn-btn__warn">Lethal!</small>
                ) : (
                  fineStingTotal > 0 && (
                    <small className="end-turn-btn__warn">−{fineStingTotal} Fine</small>
                  )
                )}
              </span>
            </button>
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
            <span>Showman Jury bonus: 25→+1, 50→+2, 75→+4. Cools -5/turn. At <strong>100</strong>: ×1.5 Jury &amp; ×1.5 Sweat!</span>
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

      {detail === 'EVIDENCE' && (
        <DetailModal kicker="Combo Ammo" title="Evidence & GOTCHA!" onClose={() => setDetail(null)}>
          <div className="detail-section">
            <span>Current Evidence: <strong>{state.evidenceStacks}</strong>. Playing a PAYOFF card spends ALL Evidence for +2 Jury per stack plus refunds/draw.</span>
          </div>
        </DetailModal>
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
