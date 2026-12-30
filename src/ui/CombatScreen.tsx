import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCardById, getInstanceCardDef, getTrialById, loadRosterData } from '../engine/dataLoader';
import {
  getWitnessCrackBonus,
  previewCardOutcome,
  previewEnemyIntent,
  previewUnplayedFinesSweat,
} from '../engine/preview';
import { dispatch } from '../engine/reducer';
import { getEffectiveCardCost } from '../engine/relics';
import { canCutMistrialDeal } from '../engine/resolver';
import type { CombatEvent, CombatState } from '../engine/state';
import {
  CLOSING_ARGUMENTS_START_TURN,
  createCombatState,
  getClosingArgumentsSweatBonus,
  getDramaTier,
} from '../engine/state';
import type { Archetype } from '../types/cards';
import type { PlaySfxOptions, SfxId } from '../types/platform';
import { BossTwistBanner } from './components/BossTwistBanner';
import { BreakingNewsBanner } from './components/BreakingNewsBanner';
import { CardView } from './components/CardView';
import { CombatFxLayer, type PlayedCardGhost } from './components/CombatFxLayer';
import { CombatInspectModals, type DesktopInspect } from './components/CombatInspectModals';
import { CourtroomAtmosphere } from './components/CourtroomAtmosphere';
import { EventStamps, extractStampsFromEvents } from './components/EventStamps';
import { FloatingPopups } from './components/FloatingPopups';
import { JurorPerkBadge } from './components/JuryBox';
import {
  clampPct,
  getDramaTierBadge,
  getMistrialDealTerms,
  GOTCHA_GLOW_THRESHOLD,
  JUROR_THRESHOLDS,
} from './combatViewHelpers';
import { useIsPortraitMobile } from './useIsMobile';
import type { JurorTypeId } from '../types/trials';
import {
  BoltIcon,
  FlameIcon,
  FolderIcon,
  GavelIcon,
  ScaleIcon,
  ShieldIcon,
  VolumeIcon,
  VolumeOffIcon,
} from './components/Icons';
import { PileModal } from './components/PileModal';
import { VerdictModal } from './components/VerdictModal';
import { getWitnessArt, getWitnessQuote } from './components/WitnessPortrait';
import { MobileCombatView } from './MobileCombatView';
import { useCombatJuice } from './useCombatJuice';

const roster = loadRosterData();

type OpenPile = 'DRAW' | 'DISCARD' | 'EXHAUST' | null;

function summarizeLatestEvent(events: CombatEvent[]): string {
  const priorityTypes: CombatEvent['type'][] = [
    'TRIAL_WON',
    'TRIAL_LOST',
    'BOSS_TWIST_TRIGGERED',
    'MISTRIAL_DEAL_CUT',
    'JUDGE_RULE_TRIGGERED',
    'JUROR_FLIPPED',
    'JURY_TIPPING_POINT',
    'WITNESS_TRAIT_TRIGGERED',
    'JURY_PROFILE_TRIGGERED',
    'SANCTION_ISSUED',
    'GOTCHA_TRIGGERED',
    'TOTAL_CIRCUS_TRIGGERED',
    'WITNESS_CRACKED',
    'UNPLAYED_SANCTION_STING',
    'ENEMY_ACTION_RESOLVED',
    'CARD_PLAYED',
    'TURN_STARTED',
  ];
  for (const type of priorityTypes) {
    const match = events.find((e) => e.type === type);
    if (!match) continue;
    switch (match.type) {
      case 'GOTCHA_TRIGGERED':
        return `GOTCHA! Spent ${match.consumedEvidence} Evidence (+${match.bonusJury} Jury)`;
      case 'TOTAL_CIRCUS_TRIGGERED':
        return 'TOTAL CIRCUS! ×1.5 Jury & Sweat active';
      case 'SANCTION_ISSUED':
        return `SANCTION #${match.sanctionsCount}! Contempt Fine added`;
      case 'WITNESS_CRACKED':
        return `WITNESS CRACKED! +${match.bonusJury} Jury · Attack halved`;
      case 'UNPLAYED_SANCTION_STING':
        return `Unplayed fine: +${match.sweatTaken} unblocked Sweat`;
      case 'MISTRIAL_DEAL_CUT':
        return `MISTRIAL DEAL! -${match.sweatSaved} Sweat · Target ${match.newTargetJuryScore}`;
      case 'JUDGE_RULE_TRIGGERED':
        return match.detail;
      case 'JURY_PROFILE_TRIGGERED':
        return match.detail;
      case 'JUROR_FLIPPED':
        return `${match.name}: ${match.detail}`;
      case 'WITNESS_TRAIT_TRIGGERED':
        return match.detail;
      case 'BOSS_TWIST_TRIGGERED':
        return `BOMBSHELL — ${match.name} ${match.detail}`;
      case 'ENEMY_ACTION_RESOLVED':
        return `${match.intentName}: blocked ${match.sweatBlocked}, took ${match.sweatTaken} Sweat`;
      case 'CARD_PLAYED': {
        const card = getCardById(roster, match.cardId);
        return `Played ${card.name}`;
      }
      case 'TURN_STARTED':
        return `Turn ${match.turn} — drew ${match.drawnCount} cards`;
      case 'TRIAL_WON':
        return `ACQUITTED on Turn ${match.turn}!`;
      case 'TRIAL_LOST':
        return `HELD IN CONTEMPT on Turn ${match.turn}`;
    }
  }
  return 'Play a card or press Space to end turn.';
}

export interface CombatScreenProps {
  externalCombat?: {
    state: CombatState;
    events: CombatEvent[];
    actionSeq: number;
    runLabel: string;
    muted?: boolean;
    onToggleMute?: () => void;
    onOpenGuide?: () => void;
    onPlaySfx?: (sfxId: SfxId, options?: PlaySfxOptions) => void;
    onHaptic?: (type: 'light' | 'medium' | 'heavy') => void;
    onPlayCard: (handIndex: number) => void;
    onCutMistrialDeal: () => void;
    onEndTurn: () => void;
    onAbandonRun: () => void;
  };
}

export function CombatScreen({ externalCombat }: CombatScreenProps = {}) {
  const [selectedArchetype, setSelectedArchetype] = useState<Archetype>('INVESTIGATOR');
  const [selectedTrialId, setSelectedTrialId] = useState<string>('trial_01');
  const [seedCounter, setSeedCounter] = useState<number>(101);
  const [openPile, setOpenPile] = useState<OpenPile>(null);
  const [inspect, setInspect] = useState<DesktopInspect>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const isMobile = useIsPortraitMobile();

  const [localSnapshot, setLocalSnapshot] = useState<{
    state: CombatState;
    events: CombatEvent[];
    actionSeq: number;
  }>(() => {
    const initial = createCombatState(roster, {
      seed: 101,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
    });
    return { ...initial, actionSeq: 0 };
  });

  const { state, events, actionSeq } = externalCombat ?? localSnapshot;
  const trial = useMemo(() => getTrialById(roster, state.trialId), [state.trialId]);
  const activeIntents =
    state.witnessIntents.length > 0 ? state.witnessIntents : trial.intents;
  const caseTitle = state.caseTitle ?? trial.name;
  const witnessName = state.witnessName ?? trial.witnessName;
  const nextIntent = activeIntents[state.intentIndex % activeIntents.length];
  const dramaTier = getDramaTier(state.drama);
  const isTotalCircus = dramaTier === 'TOTAL_CIRCUS';
  const isPlayerTurn = state.phase === 'PLAYER_TURN';
  const isFinished = state.phase === 'VICTORY' || state.phase === 'DEFEAT';

  const relicById = useMemo(() => {
    const map = new Map<string, { name: string; effect: string }>();
    for (const relic of roster.relics) {
      map.set(relic.id, { name: relic.name, effect: relic.effect });
    }
    return map;
  }, []);

  const relicNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const relic of roster.relics) {
      map.set(relic.id, relic.name);
    }
    return map;
  }, []);

  const rawStamps = useMemo(
    () => (actionSeq > 0 ? extractStampsFromEvents(events, actionSeq, relicNames) : []),
    [events, actionSeq, relicNames],
  );
  const [stamps, setStamps] = useState<typeof rawStamps>([]);
  const hasImpact = stamps.some((s) => s.tone !== 'relic');
  const juice = useCombatJuice(state, events, actionSeq);
  const [playedGhost, setPlayedGhost] = useState<PlayedCardGhost | null>(null);
  const lastDealKeyRef = useRef<{ trialId: string; turn: number; isMobile: boolean }>({
    trialId: state.trialId,
    turn: state.turn,
    isMobile,
  });
  const isLayoutFlip =
    lastDealKeyRef.current.trialId === state.trialId &&
    lastDealKeyRef.current.turn === state.turn &&
    lastDealKeyRef.current.isMobile !== isMobile;
  useEffect(() => {
    lastDealKeyRef.current = { trialId: state.trialId, turn: state.turn, isMobile };
  }, [state.trialId, state.turn, isMobile]);

  useEffect(() => {
    if (actionSeq === 0 || rawStamps.length === 0 || isFinished) {
      setStamps([]);
      return;
    }
    setStamps(rawStamps);
    const timer = window.setTimeout(() => setStamps([]), 2350);
    return () => window.clearTimeout(timer);
  }, [actionSeq, rawStamps, isFinished]);

  useEffect(() => {
    if (!playedGhost) return;
    if (isFinished) {
      setPlayedGhost(null);
      return;
    }
    const timer = window.setTimeout(() => setPlayedGhost(null), 360);
    return () => window.clearTimeout(timer);
  }, [playedGhost, isFinished]);

  const meterBump = juice.activeMeterBump;
  const activeShakeClass = !isFinished && juice.activeImpactKind ? `stage-shake--${juice.activeImpactKind}` : '';

  const handlePlayCardRef = useRef<(handIndex: number) => void>(() => {});
  handlePlayCardRef.current = handlePlayCard;
  const handlePlayCardIndex = useCallback((handIndex: number) => {
    handlePlayCardRef.current(handIndex);
  }, []);

  const handCards = useMemo(() => {
    const count = state.hand.length;
    const mid = (count - 1) / 2;
    return state.hand.map((instance, handIndex) => {
      const card = getInstanceCardDef(roster, instance);
      const effectiveCost = getEffectiveCardCost(state, card);
      const playable = isPlayerTurn && state.energy >= effectiveCost;
      const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
      const preview = isFinished ? undefined : previewCardOutcome(state, card);
      const offset = handIndex - mid;
      const fanStyle = {
        '--card-rot': `${(offset * 1.9).toFixed(2)}deg`,
        '--card-y': `${(Math.abs(offset) * Math.abs(offset) * 2.2).toFixed(1)}px`,
        '--deal-delay': `${handIndex * 40}ms`,
      } as CSSProperties;
      return {
        instanceId: instance.instanceId,
        handIndex,
        card,
        effectiveCost,
        playable,
        gotchaReady: isGotchaPayoff && state.evidenceStacks >= GOTCHA_GLOW_THRESHOLD,
        circusActionLabel: (
          state.drama === 100
            ? card.effects.refundEnergyAtTotalCircus
              ? 'ENCORE!'
              : card.effects.cashOutDrama
                ? 'CASH OUT!'
                : null
            : null
        ) as 'CASH OUT!' | 'ENCORE!' | null,
        preview,
        fanStyle,
      };
    });
  }, [state, isPlayerTurn, isFinished]);

  const trialIndex = roster.trials.findIndex((t) => t.id === selectedTrialId);
  const nextTrial = trialIndex >= 0 ? roster.trials[trialIndex + 1] : undefined;

  function startTrial(archetype: Archetype, trialId: string, nextSeed: number) {
    setSelectedArchetype(archetype);
    setSelectedTrialId(trialId);
    setSeedCounter(nextSeed);
    setOpenPile(null);
    const initial = createCombatState(roster, { seed: nextSeed, archetype, trialId });
    setLocalSnapshot({ ...initial, actionSeq: 0 });
  }

  function handlePlayCard(handIndex: number) {
    const inst = state.hand[handIndex];
    if (inst) {
      const cardDef = getInstanceCardDef(roster, inst);
      const effectiveCost = getEffectiveCardCost(state, cardDef);
      setPlayedGhost({ seq: actionSeq + 1, card: cardDef, cost: effectiveCost });
    }
    if (externalCombat) {
      externalCombat.onPlayCard(handIndex);
      return;
    }
    setLocalSnapshot((prev) => {
      const next = dispatch(prev.state, { type: 'PLAY_CARD', handIndex }, roster);
      return { ...next, actionSeq: prev.actionSeq + 1 };
    });
  }

  function handleEndTurn() {
    if (externalCombat) {
      externalCombat.onEndTurn();
      return;
    }
    setLocalSnapshot((prev) => {
      const next = dispatch(prev.state, { type: 'END_TURN' }, roster);
      return { ...next, actionSeq: prev.actionSeq + 1 };
    });
  }

  function handleCutMistrialDeal() {
    if (externalCombat) {
      externalCombat.onCutMistrialDeal();
      return;
    }
    setLocalSnapshot((prev) => {
      const next = dispatch(prev.state, { type: 'CUT_MISTRIAL_DEAL' }, roster);
      return { ...next, actionSeq: prev.actionSeq + 1 };
    });
  }

  const dealReady = canCutMistrialDeal(state);

  const keydownRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keydownRef.current = (e: KeyboardEvent) => {
    if (isMobile) return;
    if (openPile !== null) {
      if (e.key === 'Escape') setOpenPile(null);
      return;
    }
    if (inspect !== null) {
      if (e.key === 'Escape') setInspect(null);
      return;
    }
    if (confirmAbandon) {
      if (e.key === 'Escape') setConfirmAbandon(false);
      return;
    }
    if (e.repeat) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')
    ) {
      return;
    }
    const isInteractiveTarget =
      target !== null &&
      (target.tagName === 'BUTTON' ||
        target.tagName === 'A' ||
        target.getAttribute('role') === 'button');
    if (e.key.toLowerCase() === 'm' && externalCombat?.onToggleMute) {
      externalCombat.onToggleMute();
      return;
    }
    if (!isPlayerTurn) return;
    if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      const inst = state.hand[idx];
      if (inst) {
        const card = getInstanceCardDef(roster, inst);
        const cost = getEffectiveCardCost(state, card);
        if (state.energy >= cost) {
          e.preventDefault();
          handlePlayCard(idx);
        } else {
          externalCombat?.onPlaySfx?.('error_buzz');
          externalCombat?.onHaptic?.('medium');
        }
      }
    } else if (e.key === 'e' || e.key === 'E' || (e.key === ' ' && !isInteractiveTarget)) {
      e.preventDefault();
      handleEndTurn();
    } else if (e.key.toLowerCase() === 'd' && dealReady) {
      e.preventDefault();
      setInspect({ kind: 'DEAL' });
    }
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => keydownRef.current(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const latestBanner = summarizeLatestEvent(events);
  const intentPreview = nextIntent ? previewEnemyIntent(state, nextIntent) : null;
  const witnessQuote = getWitnessQuote(
    state.trialId,
    state.witnessBroken,
    isTotalCircus,
    events,
    state.witnessQuote,
  );
  const witnessSrc = getWitnessArt(state.trialId, state.witnessPortrait);
  const juryPct = clampPct(state.juryScore, state.targetJuryScore);
  const sweatPct = clampPct(state.sweat, state.maxSweat);
  const isSweatDanger = sweatPct >= 60;
  const intentHasSweat = intentPreview !== null && intentPreview.baseSweat > 0;
  const intentHasPressure =
    intentPreview !== null && (intentPreview.dramaDelta > 0 || intentPreview.contemptDelta > 0);
  const fineStingTotal = previewUnplayedFinesSweat(state, roster);
  const endTurnSweatRisk = (intentPreview?.unblocked ?? 0) + fineStingTotal;
  const isLethalTurn = endTurnSweatRisk > 0 && state.sweat + endTurnSweatRisk >= state.maxSweat;
  const { threshold: dealThreshold, penalty: dealPenalty } = getMistrialDealTerms(state);
  const crackBonus = getWitnessCrackBonus(state);
  const dramaBadge = getDramaTierBadge(state.drama);
  const dramaHeat = Math.min(1, state.drama / 100).toFixed(2);
  const hasGotchaPayoffInHand = state.hand.some((inst) => {
    const card = getInstanceCardDef(roster, inst);
    return 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
  });
  const pipTotal = Math.max(state.maxEnergy, state.energy);

  if (isMobile) {
    return (
      <>
        <MobileCombatView
          state={state}
          events={events}
          roster={roster}
          trial={trial}
          nextIntent={nextIntent}
          intentPreview={intentPreview}
          witnessQuote={witnessQuote}
          latestBanner={latestBanner}
          stamps={stamps}
          hasImpact={hasImpact}
          juice={juice}
          dealReady={dealReady}
          suppressInitialDeal={isLayoutFlip}
          {...(externalCombat ? { runLabel: externalCombat.runLabel } : {})}
          {...(externalCombat?.muted !== undefined ? { muted: externalCombat.muted } : {})}
          {...(externalCombat?.onToggleMute ? { onToggleMute: externalCombat.onToggleMute } : {})}
          {...(externalCombat?.onOpenGuide ? { onOpenGuide: externalCombat.onOpenGuide } : {})}
          {...(externalCombat?.onPlaySfx ? { onPlaySfx: externalCombat.onPlaySfx } : {})}
          {...(externalCombat?.onHaptic ? { onHaptic: externalCombat.onHaptic } : {})}
          onPlayCard={handlePlayCard}
          onCutMistrialDeal={handleCutMistrialDeal}
          onEndTurn={handleEndTurn}
          onOpenPile={(pile) => setOpenPile(pile)}
          {...(externalCombat ? { onAbandonRun: externalCombat.onAbandonRun } : {})}
        />

        {openPile === 'DRAW' && (
          <PileModal title="Draw Pile" cards={state.drawPile} roster={roster} onClose={() => setOpenPile(null)} />
        )}
        {openPile === 'DISCARD' && (
          <PileModal title="Discard Pile" cards={state.discardPile} roster={roster} onClose={() => setOpenPile(null)} />
        )}
        {openPile === 'EXHAUST' && (
          <PileModal title="Exhaust Pile" cards={state.exhaustPile} roster={roster} onClose={() => setOpenPile(null)} />
        )}
        {!externalCombat && isFinished && (
          <VerdictModal
            state={state}
            trialName={caseTitle}
            hasNextTrial={nextTrial !== undefined}
            onRetry={() => startTrial(selectedArchetype, selectedTrialId, seedCounter + 1)}
            onNextTrial={() => {
              if (nextTrial) startTrial(selectedArchetype, nextTrial.id, seedCounter + 1);
            }}
          />
        )}
      </>
    );
  }

  return (
    <div
      className={[
        'combat-stage',
        isTotalCircus ? 'combat-stage--circus' : '',
        isSweatDanger && !isTotalCircus ? 'combat-stage--danger' : '',
        activeShakeClass,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--drama-heat': dramaHeat } as CSSProperties}
    >
      <CourtroomAtmosphere
        mode={isTotalCircus ? 'circus' : isSweatDanger ? 'danger' : 'combat'}
      />

      {/* Top Floating Telemetry Bar */}
      <header className="combat-hud">
        {/* Left: Jury Persuasion + 5 Juror Pips */}
        <button
          type="button"
          className={`hud-glass hud-jury-panel hud-jury-panel--btn ${meterBump.jury ? 'hud-meter-pop' : ''}`}
          onClick={() => setInspect({ kind: 'JURY' })}
          title={
            state.juryProfileName && state.juryProfileSummary
              ? `${state.juryProfileName}: ${state.juryProfileSummary} (Click to inspect jurors)`
              : 'Click to inspect Jury Box bonuses'
          }
        >
          <FloatingPopups popups={juice.popups} slot="jury" />
          <div className="hud-meter-head">
            <span className="hud-meter-label">
              <ScaleIcon size={13} /> Jury
            </span>
            <span className="hud-meter-val tnum">
              {state.juryScore}/{state.targetJuryScore}
            </span>
          </div>

          <div className="meter-track-wrap">
            <div className="meter-track meter-track--lg">
              <div
                className="meter-fill meter-fill--jury"
                style={{ transform: `scaleX(${juryPct / 100})` }}
              />
            </div>
            {state.bossTwistId !== null && (
              <span
                className={`twist-notch ${state.bossTwistTriggered ? 'twist-notch--triggered' : ''}`}
                style={{ left: '50%' }}
                title={
                  state.bossTwistTriggered
                    ? `Boss Twist Triggered (50%): ${state.bossTwistName ?? 'Bombshell'}`
                    : 'Boss Twist at 50% Jury'
                }
                aria-label={state.bossTwistTriggered ? 'Boss twist triggered at 50%' : 'Boss twist threshold at 50%'}
              />
            )}
            {state.bossTwist2Id !== null && (
              <span
                className={`twist-notch twist-notch--supreme ${state.bossTwist2Triggered ? 'twist-notch--triggered' : ''}`}
                style={{ left: '75%' }}
                title={
                  state.bossTwist2Triggered
                    ? `Supreme Twist Triggered (75%): ${state.bossTwist2Name ?? 'Bombshell'}`
                    : 'Supreme Boss Twist at 75% Jury'
                }
                aria-label={state.bossTwist2Triggered ? 'Supreme boss twist triggered at 75%' : 'Supreme boss twist threshold at 75%'}
              />
            )}
          </div>

          <div className="hud-jurors" aria-label={`Jury mood: ${Math.round(juryPct)}% convinced`}>
            {(state.jurorSeats.length > 0
              ? state.jurorSeats
              : JUROR_THRESHOLDS.map((threshold, seatIndex) => ({
                  seatIndex,
                  threshold,
                  typeId: null as JurorTypeId | null,
                  name: `Juror #${seatIndex + 1}`,
                  effectSummary: '',
                  flipped: juryPct >= threshold,
                }))
            ).map((seat) => {
              const convinced = seat.flipped || juryPct >= seat.threshold;
              const leaning = !convinced && juryPct > 0 && juryPct >= seat.threshold - 12;
              const cls = convinced
                ? 'hud-juror--convinced'
                : isTotalCircus
                  ? 'hud-juror--shocked'
                  : leaning
                    ? 'hud-juror--leaning'
                    : '';
              const title =
                seat.effectSummary.length > 0
                  ? `${seat.name} (${seat.threshold}%): ${seat.effectSummary}${convinced ? ' [Won over!]' : ''}`
                  : seat.name;
              return (
                <div
                  key={seat.seatIndex}
                  className={`hud-juror ${seat.typeId ? 'hud-juror--with-perk' : ''} ${cls}`}
                  title={title}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="11" r="7" />
                    {convinced ? (
                      <>
                        <path d="M9 10v0.5M15 10v0.5" />
                        <path d="M8.5 13.5c1.5 2 5.5 2 7 0" />
                      </>
                    ) : isTotalCircus ? (
                      <>
                        <circle cx="9.5" cy="10" r="0.8" fill="currentColor" />
                        <circle cx="14.5" cy="10" r="0.8" fill="currentColor" />
                        <circle cx="12" cy="14.5" r="1.4" />
                      </>
                    ) : (
                      <>
                        <path d="M9 10h1.8M13.2 10h1.8" />
                        <path d={leaning ? 'M9.5 14h5' : 'M9.5 15c1.2-1 3.8-1 5 0'} />
                      </>
                    )}
                  </svg>
                  {seat.typeId && <JurorPerkBadge typeId={seat.typeId} size={9} />}
                </div>
              );
            })}
          </div>
        </button>

        {/* Center: Minimal Turn + Trial Status Pill (ticker moved to popups/stamps) */}
        <div className="hud-center">
          <div className="hud-trial-bar" title={caseTitle}>
            <span className="hud-turn-badge tnum">T{state.turn}</span>
            {externalCombat && (
              <span className="hud-trial-meta tnum">
                {externalCombat.runLabel.replace(/^[A-Z ]+·\s*/, '')}
              </span>
            )}
            {state.turn === CLOSING_ARGUMENTS_START_TURN - 1 && (
              <span className="hud-closing-pill hud-closing-pill--warn">Closing next</span>
            )}
            {state.turn >= CLOSING_ARGUMENTS_START_TURN && (
              <span className="hud-closing-pill">
                +{getClosingArgumentsSweatBonus(state.turn)} Sw/T
              </span>
            )}
          </div>
        </div>

        {/* Right: Sweat / Drama / Contempt + Utilities */}
        <div className="hud-right">
          <div className="hud-glass hud-meters-grid">
            <button
              type="button"
              className={`hud-mini-meter hud-mini-meter--btn ${isSweatDanger ? 'hud-mini-meter--danger' : ''} ${meterBump.sweat ? 'hud-meter-pop' : ''}`}
              onClick={() => setInspect({ kind: 'SWEAT' })}
              title="Click to inspect Sweat & Mistrial Deal rules"
            >
              <FloatingPopups popups={juice.popups} slot="sweat" />
              <div className="hud-meter-head">
                <span className="hud-meter-label">Sweat</span>
                <span className="hud-meter-val tnum">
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
              className={`hud-mini-meter hud-mini-meter--btn ${isTotalCircus ? 'hud-mini-meter--circus' : ''} ${meterBump.drama ? 'hud-meter-pop' : ''}`}
              onClick={() => setInspect({ kind: 'DRAMA' })}
              title="Click to inspect Drama & TOTAL CIRCUS rules"
            >
              <FloatingPopups popups={juice.popups} slot="drama" />
              <div className="hud-meter-head">
                <span className="hud-meter-label">
                  <FlameIcon size={11} /> {isTotalCircus ? 'Circus' : 'Drama'}
                  {dramaBadge && (
                    <em className={`drama-bonus-pill ${isTotalCircus ? 'drama-bonus-pill--circus' : ''}`}>
                      {dramaBadge}
                    </em>
                  )}
                </span>
                <span className="hud-meter-val tnum">{state.drama}</span>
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
              className={`hud-mini-meter hud-mini-meter--btn ${meterBump.contempt ? 'hud-meter-pop' : ''}`}
              onClick={() => setInspect({ kind: 'CONTEMPT' })}
              title="Click to inspect Contempt & Sanction rules"
            >
              <FloatingPopups popups={juice.popups} slot="contempt" />
              <div className="hud-meter-head">
                <span className="hud-meter-label">
                  Contempt{state.sanctionsCount > 0 ? ` · S${state.sanctionsCount}` : ''}
                </span>
                <span className="hud-meter-val tnum">{state.contempt}</span>
              </div>
              <div className="meter-track">
                <div
                  className="meter-fill meter-fill--contempt"
                  style={{ transform: `scaleX(${clampPct(state.contempt, 100) / 100})` }}
                />
              </div>
            </button>
          </div>

          <div className="hud-util-row">
            <button
              type="button"
              className="btn btn--sm hud-state-btn"
              onClick={() => setInspect({ kind: 'CASE_STATE' })}
              aria-label="Case state and relics"
              title="Case state, judge rule & relics"
            >
              <span className="hud-util-glyph" aria-hidden="true">
                State{state.relicIds.length > 0 ? ` (${state.relicIds.length})` : ''}
              </span>
            </button>
            {externalCombat?.onOpenGuide && (
              <button
                type="button"
                className="btn btn--sm hud-circle-btn"
                onClick={externalCombat.onOpenGuide}
                aria-label="Quick guide"
                title="Quick guide"
              >
                <span className="hud-util-glyph" aria-hidden="true" style={{ fontWeight: 800 }}>?</span>
              </button>
            )}
            {externalCombat?.onToggleMute && (
              <button
                type="button"
                className="btn btn--sm hud-circle-btn"
                onClick={externalCombat.onToggleMute}
                aria-label={externalCombat.muted ? 'Unmute audio' : 'Mute audio'}
                title="Toggle audio (M)"
              >
                {externalCombat.muted ? <VolumeOffIcon size={14} /> : <VolumeIcon size={14} />}
              </button>
            )}
            {externalCombat ? (
              confirmAbandon ? (
                <div className="hud-abandon-confirm">
                  <button
                    type="button"
                    className="btn btn--sm btn--crimson"
                    onClick={() => {
                      setConfirmAbandon(false);
                      externalCombat.onAbandonRun();
                    }}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={() => setConfirmAbandon(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn--sm hud-circle-btn hud-circle-btn--danger"
                  onClick={() => setConfirmAbandon(true)}
                  aria-label="Abandon run"
                  title="Abandon run"
                >
                  <span className="hud-util-glyph" aria-hidden="true">✕</span>
                </button>
              )
            ) : (
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => startTrial(selectedArchetype, selectedTrialId, seedCounter + 1)}
              >
                New Deal
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Open Center Courtroom Stage */}
      <main className="combat-arena">
        {/* Left Relic Rail */}
        {state.relicIds.length > 0 && (
          <aside className="arena-rail arena-rail--left" aria-label="Active stash">
            <span className="rail-kicker">Stash</span>
            {state.relicIds.map((id) => {
              const relic = relicById.get(id);
              const isFlaring = juice.activeRelicIds.includes(id);
              return (
                <button
                  key={isFlaring ? `${id}_${juice.relicPulseSeq}` : id}
                  type="button"
                  className={`relic-pill relic-pill--btn ${isFlaring ? 'relic-pill--pulse' : ''}`}
                  onClick={() => setInspect({ kind: 'RELIC', relicId: id })}
                >
                  <span className="relic-pill__dot" aria-hidden="true" />
                  <span className="relic-pill__label">{relic?.name ?? id}</span>
                  {relic?.effect && <div className="relic-pill__tip">{relic.effect}</div>}
                </button>
              );
            })}
          </aside>
        )}

        {/* Center Spotlight Witness + Attached Corner Threat Badge */}
        <section className="witness-stage" aria-label="Witness stand">
          <button
            type="button"
            className="witness-card witness-card--btn"
            onClick={() => setInspect({ kind: 'WITNESS' })}
            aria-label={`${witnessName}, Nerve ${state.witnessCredibility}/${state.maxWitnessCredibility}.${
              nextIntent && intentPreview
                ? ` Next: ${nextIntent.name}${intentHasSweat ? `, ${intentPreview.unblocked > 0 ? `take ${intentPreview.unblocked} Sweat` : 'blocked'}` : ''}.`
                : ''
            } ${witnessQuote}`}
          >
            <FloatingPopups popups={juice.popups} slot="witness" />
            <div className="witness-portrait-wrap">
              <div
                key={`w_${juice.witnessSeq}`}
                className={`witness-portrait ${state.witnessBroken ? 'witness-portrait--cracked' : ''} ${
                  juice.activeWitnessKind ? `witness-anim--${juice.activeWitnessKind}` : ''
                }`}
              >
                <img src={witnessSrc} alt={witnessName} className="portrait-img" decoding="async" />
                {state.witnessBroken && <span className="portrait-cracked-stamp">CRACKED</span>}
              </div>

              {nextIntent && intentPreview && (intentHasSweat || intentHasPressure) && (
                <div
                  key={`intent_${juice.enemyAttackSeq}`}
                  className={[
                    'witness-intent-anchor',
                    juice.activeIntentLunge ? 'intent-card--lunge' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-hidden="true"
                >
                  {intentHasSweat && (
                    <span
                      className={[
                        'witness-intent-badge tnum',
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
                          <ShieldIcon size={11} />
                          <span>0</span>
                        </>
                      ) : (
                        <>
                          <FlameIcon size={11} />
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
                  <span className="witness-intent-tip">
                    <strong>{nextIntent.name}</strong>
                    {intentHasSweat && (
                      <span>
                        {intentPreview.unblocked === 0
                          ? `Blocked (${intentPreview.effectiveSweat} Sweat)`
                          : intentPreview.blocked > 0
                            ? `Take ${intentPreview.unblocked} (${intentPreview.blocked} blocked)`
                            : `Take ${intentPreview.unblocked} Sweat`}
                      </span>
                    )}
                  </span>
                </div>
              )}

              {witnessQuote && (
                <span className="witness-quote-tip" aria-hidden="true">
                  {witnessQuote}
                </span>
              )}
            </div>

            <div className="witness-meta">
              <div className="witness-name-row">
                <span className="witness-name">{witnessName}</span>
                {state.witnessTraitName && (
                  <span
                    className="witness-trait-pill"
                    title={state.witnessTraitSummary ?? undefined}
                  >
                    {state.witnessTraitName}
                  </span>
                )}
              </div>
              <div className="witness-poise-row">
                <span>{state.witnessBroken ? 'CRACKED' : 'Nerve'}</span>
                <div className="meter-track">
                  <div
                    className="meter-fill meter-fill--witness"
                    style={{
                      transform: `scaleX(${clampPct(state.witnessCredibility, state.maxWitnessCredibility) / 100})`,
                    }}
                  />
                </div>
                <span className="tnum">
                  {state.witnessCredibility}/{state.maxWitnessCredibility}
                </span>
              </div>
            </div>
          </button>
        </section>

        {/* Right Presiding Judge Rule & Jury Profile (compact chips w/ hover tooltips) */}
        {((state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary)) ||
        (state.juryProfileName && state.juryProfileSummary) ? (
          <aside className="arena-rail arena-rail--right" aria-label="Presiding judge rule and jury profile">
            <span className="rail-kicker">Court</span>
            {(state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary) && (
              <button
                type="button"
                className={`court-chip ${
                  state.judgeRuleId === 'WAKE_UP_JURY' && state.turn % 3 === 0 ? 'court-chip--active' : ''
                }`}
                onClick={() => setInspect({ kind: 'JUDGE' })}
              >
                <span className="court-chip__icon" aria-hidden="true">
                  <GavelIcon size={12} />
                </span>
                <span className="court-chip__name">
                  {(state.judgeName ?? trial.judgeName ?? '').replace(/^Judge\s+/i, '')}
                </span>
                <div className="court-chip__tip">
                  <strong>{state.judgeName ?? trial.judgeName}</strong>
                  <span>{state.judgeRuleSummary ?? trial.judgeRuleSummary}</span>
                </div>
              </button>
            )}
            {state.juryProfileName && state.juryProfileSummary && (
              <button
                type="button"
                className="court-chip court-chip--jury"
                onClick={() => setInspect({ kind: 'JURY' })}
              >
                <span className="court-chip__icon" aria-hidden="true">
                  <ScaleIcon size={12} />
                </span>
                <span className="court-chip__name">{state.juryProfileName}</span>
                <div className="court-chip__tip">
                  <strong>Jury · {state.juryProfileName}</strong>
                  <span>{state.juryProfileSummary}</span>
                </div>
              </button>
            )}
          </aside>
        ) : null}
      </main>

      {/* Bottom Action Desk & Fanned Card Hand */}
      <footer className="combat-desk">
        <div className="desk-col-left">
          <div
            className={`energy-dial ${meterBump.energy ? 'energy-dial--pop' : ''}`}
            title="Energy available this turn"
          >
            <div className="energy-dial__left">
              <BoltIcon size={17} />
              <span className="energy-dial__num">
                {state.energy}/{state.maxEnergy}
              </span>
            </div>
            <div className="energy-pips" aria-hidden="true">
              {Array.from({ length: pipTotal }).map((_, i) => (
                <span
                  key={i}
                  className={`energy-pip ${i < state.energy ? 'energy-pip--lit' : ''}`}
                />
              ))}
            </div>
          </div>

          <div className="desk-status-row">
            <FloatingPopups popups={juice.popups} slot="desk" />
            <span className="status-chip status-chip--block" title="Absorbs incoming Sweat this turn.">
              <ShieldIcon size={13} /> {state.block} Blk
            </span>
            <span
              className={`status-chip status-chip--evidence ${
                state.evidenceStacks > 0 && hasGotchaPayoffInHand ? 'status-chip--evidence-hot' : ''
              }`}
              title="Stored ammo for GOTCHA! payoff cards (+2 bonus Jury per Evidence consumed)."
            >
              <FolderIcon size={13} /> {state.evidenceStacks} Ev
            </span>
          </div>

          <button type="button" className="pile-chip pile-chip--single" onClick={() => setOpenPile('DRAW')}>
            <span>Draw</span>
            <strong>{state.drawPile.length}</strong>
          </button>
        </div>

        <div
          className={`combat-hand ${state.hand.length >= 6 ? 'combat-hand--crowded' : ''} ${
            isLayoutFlip ? 'combat-hand--no-deal' : ''
          }`}
          aria-label="Card hand"
        >
          {state.hand.length === 0 ? (
            <div className="hand-empty">Empty · End Turn →</div>
          ) : (
            handCards.map((entry) => (
              <div key={entry.instanceId} className="combat-hand-slot" style={entry.fanStyle}>
                <CardView
                  card={entry.card}
                  effectiveCost={entry.effectiveCost}
                  playable={entry.playable}
                  gotchaReady={entry.gotchaReady}
                  circusActionLabel={entry.circusActionLabel}
                  {...(entry.preview ? { preview: entry.preview } : {})}
                  {...(entry.handIndex < 9 ? { hotkey: String(entry.handIndex + 1) } : {})}
                  playIndex={entry.handIndex}
                  onPlayIndex={handlePlayCardIndex}
                />
              </div>
            ))
          )}
        </div>

        <div className="desk-col-right">
          {!state.mistrialDealUsed && (
            <button
              type="button"
              className={`deal-btn ${dealReady ? 'deal-btn--ready' : ''}`}
              disabled={!dealReady}
              onClick={() => setInspect({ kind: 'DEAL' })}
              title={`Unlocks at ${dealThreshold} Sweat (50%) + 2 Energy: halves Sweat, resets Drama & Contempt, +1 Sanction, +${dealPenalty} target Jury (+25%, min 15).`}
            >
              {dealReady ? (
                <>
                  <span>Deal · 2 Energy</span>
                  <span className="deal-btn__sub tnum">
                    −{Math.floor(state.sweat / 2)} Sw · +{dealPenalty} Jury · +1S
                  </span>
                </>
              ) : (
                `Deal @ ${dealThreshold}`
              )}
            </button>
          )}

          <div className="desk-piles-row">
            <button type="button" className="pile-chip" onClick={() => setOpenPile('DISCARD')}>
              <span className="pile-label-full">Discard</span>
              <span className="pile-label-short">Disc</span>
              <strong>{state.discardPile.length}</strong>
            </button>
            <button type="button" className="pile-chip" onClick={() => setOpenPile('EXHAUST')}>
              <span>Exh</span>
              <strong>{state.exhaustPile.length}</strong>
            </button>
          </div>

          <button
            type="button"
            className={[
              'end-turn-btn',
              isLethalTurn ? 'end-turn-btn--lethal' : fineStingTotal > 0 ? 'end-turn-btn--fine' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={handleEndTurn}
            disabled={!isPlayerTurn}
            title="End Turn (Space or E)"
          >
            <span className="end-turn-btn__main">
              <GavelIcon size={18} />
              <span className="end-turn-btn__stack">
                <span>End Turn</span>
                {isLethalTurn ? (
                  <small className="end-turn-btn__warn">Lethal!</small>
                ) : (
                  fineStingTotal > 0 && (
                    <small className="end-turn-btn__warn">−{fineStingTotal} Sting</small>
                  )
                )}
              </span>
            </span>
            <span className="end-turn-btn__key">SPACE</span>
          </button>
        </div>
      </footer>

      <CombatFxLayer
        impactSeq={juice.impactSeq}
        activeImpactKind={isFinished ? null : juice.activeImpactKind}
        activeTurnBanner={isFinished ? null : juice.activeTurnBanner}
        suppressTurn1Banner={state.mediaHeadlineId !== null}
        activePlayedGhost={isFinished ? null : playedGhost}
      />

      {!isFinished && <EventStamps stamps={stamps} />}

      <BreakingNewsBanner
        key={`${state.seed}_${state.trialId}_${state.mediaHeadlineId ?? 'none'}`}
        trialKey={`${state.seed}_${state.trialId}_${state.mediaHeadlineId ?? 'none'}`}
        headlineText={state.mediaHeadlineText}
        summary={state.mediaHeadlineSummary}
        statTag={state.mediaHeadlineStatTag}
        {...(externalCombat?.onPlaySfx ? { onDismiss: () => externalCombat.onPlaySfx?.('ui_click') } : {})}
      />

      {state.bossTwistTriggered && state.bossTwistId !== null && !state.bossTwist2Triggered && (
        <BossTwistBanner
          key={`${state.seed}_${state.trialId}_twist1_${state.bossTwistId}`}
          twistKey={`${state.seed}_${state.trialId}_twist1_${state.bossTwistId}`}
          phaseLabel="Phase II"
          twistName={state.bossTwistName}
          twistSummary={state.bossTwistSummary}
          witnessName={state.witnessName ?? trial.witnessName}
          witnessPortraitSrc={witnessSrc}
          {...(externalCombat?.onPlaySfx ? { onDismiss: () => externalCombat.onPlaySfx?.('ui_click') } : {})}
        />
      )}

      {state.bossTwist2Triggered && state.bossTwist2Id !== null && (
        <BossTwistBanner
          key={`${state.seed}_${state.trialId}_twist2_${state.bossTwist2Id}`}
          twistKey={`${state.seed}_${state.trialId}_twist2_${state.bossTwist2Id}`}
          phaseLabel="Final Form"
          twistName={state.bossTwist2Name}
          twistSummary={state.bossTwist2Summary}
          witnessName={state.witnessName ?? trial.witnessName}
          witnessPortraitSrc={witnessSrc}
          {...(externalCombat?.onPlaySfx ? { onDismiss: () => externalCombat.onPlaySfx?.('ui_click') } : {})}
        />
      )}

      {openPile === 'DRAW' && (
        <PileModal title="Draw Pile" cards={state.drawPile} roster={roster} onClose={() => setOpenPile(null)} />
      )}
      {openPile === 'DISCARD' && (
        <PileModal title="Discard Pile" cards={state.discardPile} roster={roster} onClose={() => setOpenPile(null)} />
      )}
      {openPile === 'EXHAUST' && (
        <PileModal title="Exhaust Pile" cards={state.exhaustPile} roster={roster} onClose={() => setOpenPile(null)} />
      )}

      <CombatInspectModals
        inspect={inspect}
        state={state}
        trial={trial}
        caseTitle={caseTitle}
        witnessName={witnessName}
        witnessQuote={witnessQuote}
        isTotalCircus={isTotalCircus}
        crackBonus={crackBonus}
        dealThreshold={dealThreshold}
        dealPenalty={dealPenalty}
        nextIntent={nextIntent}
        intentPreview={intentPreview}
        relicById={relicById}
        onConfirmDeal={handleCutMistrialDeal}
        onClose={() => setInspect(null)}
      />

      {!externalCombat && isFinished && (
        <VerdictModal
          state={state}
          trialName={caseTitle}
          hasNextTrial={nextTrial !== undefined}
          onRetry={() => startTrial(selectedArchetype, selectedTrialId, seedCounter + 1)}
          onNextTrial={() => {
            if (nextTrial) startTrial(selectedArchetype, nextTrial.id, seedCounter + 1);
          }}
        />
      )}
    </div>
  );
}
