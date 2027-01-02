import { isTotalCircusBonusActive } from '../engine/combatMath';
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCardById, getInstanceCardDef, getTrialById, loadRosterData } from '../engine/dataLoader';
import {
  getWitnessCrackBonus,
  previewHandCardOutcome,
  previewEnemyIntent,
  previewEndTurnOutcome,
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
import { ItemTray } from './components/ItemTray';
import { PrecedentStrip } from './components/PrecedentStrip';
import {
  clampPct,
  computeMistrialDealSweat,
  getDramaTierBadge,
  getMistrialDealTerms,
  GOTCHA_GLOW_THRESHOLD,
  JUROR_THRESHOLDS,
} from './combatViewHelpers';
import { useCombatLayout } from './useIsMobile';
import {
  FileStackIcon,
  FlameIcon,
  GavelIcon,
  ScaleIcon,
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
import {
  type InlineTutorialConfig,
  useInlineTutorial,
} from './components/hud/inlineTutorial';
import { StatusRibbon } from './components/hud/StatusRibbon';
import { SweatBar } from './components/hud/SweatBar';
import { useGoalHint } from './components/hud/useGoalHint';
import { VitalRing } from './components/hud/VitalRing';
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
    'BOSS_PHASE_SHIFTED',
    'BOSS_TWIST_TRIGGERED',
    'PRECEDENT_ESTABLISHED',
    'PRECEDENT_TRIGGERED',
    'ITEM_USED',
    'CARDS_REDACTED',
    'CURSE_ADDED',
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
      case 'BOSS_PHASE_SHIFTED':
        return `PHASE ${match.phase} — ${match.label}!`;
      case 'PRECEDENT_ESTABLISHED': {
        const pCard = getCardById(roster, match.cardId);
        return `RULING ENTERED: ${pCard.name}`;
      }
      case 'PRECEDENT_TRIGGERED':
        return match.detail;
      case 'ITEM_USED':
        return `Item used: ${match.detail}`;
      case 'CARDS_REDACTED':
        return `${match.count} card(s) Redacted (+1E this turn)`;
      case 'CURSE_ADDED':
        return `Sanction added: ${match.cardId === 'snc_02' ? 'Gag Notice' : 'Contempt Fine'}`;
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
    act?: 1 | 2;
    act1Only?: boolean;
    muted?: boolean;
    onToggleMute?: () => void;
    onOpenGuide?: () => void;
    inlineTutorial?: InlineTutorialConfig;
    onPlaySfx?: (sfxId: SfxId, options?: PlaySfxOptions) => void;
    onHaptic?: (type: 'light' | 'medium' | 'heavy') => void;
    onPlayCard: (handIndex: number) => void;
    onUseItem?: (slotIndex: number) => void;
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
  const layout = useCombatLayout();
  const isMobile = layout === 'portrait';
  const isLandscape = layout === 'landscape';
  const { showGoalHint, dismissGoalHint } = useGoalHint();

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
      const effectiveCost = getEffectiveCardCost(state, card, instance);
      const playable = isPlayerTurn && state.energy >= effectiveCost;
      const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
      const preview = isFinished ? undefined : previewHandCardOutcome(state, card, handIndex, roster);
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
        redacted: Boolean(instance.redacted),
        gotchaReady: isGotchaPayoff && state.evidenceStacks >= GOTCHA_GLOW_THRESHOLD,
        circusActionLabel: (
          state.drama === 100
            ? card.effects.refundEnergyAtTotalCircus && isTotalCircusBonusActive(state)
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
    dismissGoalHint();
    const inst = state.hand[handIndex];
    if (inst) {
      const cardDef = getInstanceCardDef(roster, inst);
      const effectiveCost = getEffectiveCardCost(state, cardDef, inst);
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

  function handleUseItem(slotIndex: number) {
    dismissGoalHint();
    if (externalCombat?.onUseItem) {
      externalCombat.onUseItem(slotIndex);
      return;
    }
    setLocalSnapshot((prev) => {
      const next = dispatch(prev.state, { type: 'USE_ITEM', slotIndex }, roster);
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
    if (isMobile || e.defaultPrevented) return;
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
    if (e.repeat || document.querySelector('[aria-modal="true"]')) return;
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
        const cost = getEffectiveCardCost(state, card, inst);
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
    intentPreview !== null &&
    (intentPreview.dramaDelta > 0 ||
      intentPreview.contemptDelta > 0 ||
      Boolean(nextIntent?.redactCards) ||
      Boolean(nextIntent?.addCurseId) ||
      Boolean(nextIntent?.stripBlock) ||
      Boolean(nextIntent?.drainEvidence) ||
      Boolean(nextIntent?.healWitness));
  const endTurnPreview = previewEndTurnOutcome(state, roster);
  const { incomingSweat: endTurnSweatRisk, isLethal: isLethalTurn, finesSweat: fineStingTotal } = endTurnPreview;
  const { threshold: dealThreshold, penalty: dealPenalty } = getMistrialDealTerms(state);
  const crackBonus = getWitnessCrackBonus(state);
  const dramaBadge = getDramaTierBadge(state.drama, state.archetype);
  const dramaHeat = Math.min(1, state.drama / 100).toFixed(2);
  const hasGotchaPayoffInHand = state.hand.some((inst) => {
    const card = getInstanceCardDef(roster, inst);
    return 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
  });
  const seatStates: SeatStatus[] = (
    state.jurorSeats.length > 0
      ? state.jurorSeats.map((seat) => ({ threshold: seat.threshold, flipped: seat.flipped }))
      : JUROR_THRESHOLDS.map((threshold) => ({ threshold, flipped: false }))
  ).map((seat) =>
    seatStatus(clampPct(state.juryScore, state.targetJuryScore), seat.threshold, {
      flipped: seat.flipped,
      circus: isTotalCircus,
    }),
  );
  const runTierLabel = externalCombat
    ? externalCombat.runLabel.replace(/^[A-Z ]+·\s*/, '')
    : trial.tier;

  const { step: tutorialStep, dismissStep: dismissTutorialStep } = useInlineTutorial(
    state,
    events,
    actionSeq,
    roster,
    nextIntent,
    externalCombat?.inlineTutorial,
  );
  const handleDismissTutorial = () => {
    externalCombat?.onPlaySfx?.('ui_click');
    dismissTutorialStep();
  };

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
          endTurnPreview={endTurnPreview}
          witnessQuote={witnessQuote}
          latestBanner={latestBanner}
          stamps={stamps}
          hasImpact={hasImpact}
          juice={juice}
          dealReady={dealReady}
          suppressInitialDeal={isLayoutFlip}
          tutorialStep={tutorialStep}
          onDismissTutorial={handleDismissTutorial}
          {...(externalCombat ? { runLabel: externalCombat.runLabel } : {})}
          act={externalCombat?.act ?? 1}
          showBag={externalCombat?.act1Only !== true}
          {...(externalCombat?.muted !== undefined ? { muted: externalCombat.muted } : {})}
          {...(externalCombat?.onToggleMute ? { onToggleMute: externalCombat.onToggleMute } : {})}
          {...(externalCombat?.onOpenGuide ? { onOpenGuide: externalCombat.onOpenGuide } : {})}
          {...(externalCombat?.onPlaySfx ? { onPlaySfx: externalCombat.onPlaySfx } : {})}
          {...(externalCombat?.onHaptic ? { onHaptic: externalCombat.onHaptic } : {})}
          onPlayCard={handlePlayCard}
          onUseItem={handleUseItem}
          onCutMistrialDeal={handleCutMistrialDeal}
          onEndTurn={handleEndTurn}
          onOpenPile={(pile) => setOpenPile(pile)}
          {...(externalCombat ? { onAbandonRun: externalCombat.onAbandonRun } : {})}
        />

        {openPile !== null && (
          <PileModal
            title={
              openPile === 'DRAW'
                ? 'Draw Pile'
                : openPile === 'DISCARD'
                  ? 'Discard Pile'
                  : 'Exhaust Pile'
            }
            cards={
              openPile === 'DRAW'
                ? state.drawPile
                : openPile === 'DISCARD'
                  ? state.discardPile
                  : state.exhaustPile
            }
            roster={roster}
            tabs={{
              active: openPile,
              drawCount: state.drawPile.length,
              discardCount: state.discardPile.length,
              exhaustCount: state.exhaustPile.length,
              onSelect: (tab) => setOpenPile(tab),
            }}
            onClose={() => setOpenPile(null)}
          />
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

  const dramaRingNode = (
    <div
      className={`d-vitals-left ${tutorialStep?.target === 'DRAMA' ? 'tutorial-pulse' : ''}`}
      role="group"
      aria-label="Drama gauge"
    >
      <VitalRing
        kind="drama"
        label={isTotalCircus ? 'Circus!' : 'Drama'}
        value={state.drama}
        model={dramaRing(state.drama, intentPreview?.dramaDelta ?? 0)}
        bump={meterBump.drama}
        ariaLabel={`Drama ${state.drama} of 100${dramaBadge ? ` (${dramaBadge})` : ''}${intentPreview?.dramaDelta ? `, projected +${intentPreview.dramaDelta}` : ''}`}
        onClick={() => setInspect({ kind: 'DRAMA' })}
      >
        <FloatingPopups popups={juice.popups} slot="drama" />
        {dramaBadge && !isTotalCircus && (
          <span className="hud-ring__subbadge tnum" aria-hidden="true">
            {dramaBadge}
          </span>
        )}
      </VitalRing>
    </div>
  );

  const contemptRingNode = (
    <div
      className={`d-vitals-right ${tutorialStep?.target === 'CONTEMPT' ? 'tutorial-pulse' : ''}`}
      role="group"
      aria-label="Contempt gauge"
    >
      <VitalRing
        kind="contempt"
        label={state.sanctionsCount > 0 ? `Cont S${state.sanctionsCount}` : 'Contempt'}
        value={state.contempt}
        model={contemptRing(state.contempt, intentPreview?.contemptDelta ?? 0)}
        bump={meterBump.contempt}
        ariaLabel={`Contempt ${state.contempt} of 100${intentPreview?.contemptDelta ? `, projected +${intentPreview.contemptDelta}` : ''}`}
        onClick={() => setInspect({ kind: 'CONTEMPT' })}
      >
        <FloatingPopups popups={juice.popups} slot="contempt" />
      </VitalRing>
    </div>
  );

  return (
    <div
      className={[
        'combat-stage',
        isLandscape ? 'combat-stage--landscape' : 'combat-stage--desktop',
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

      {/* Unified Top Status Ribbon (Desktop + Landscape) */}
      <StatusRibbon
        turn={state.turn}
        tier={runTierLabel}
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
          setInspect({ kind: 'JURY' });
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
                +{getClosingArgumentsSweatBonus(state.turn)} Sw/T
              </span>
            )}
          </>
        }
        actions={
          <div className="d-ribbon-actions">
            {isLandscape ? (
              <button
                type="button"
                className="hud-icon-btn"
                onClick={() => setInspect({ kind: 'CASE_STATE' })}
                aria-label={`Menu. Stash: ${state.relicIds.length} stash items`}
              >
                <SparkIcon size={15} />
                {state.relicIds.length > 0 && (
                  <span className="hud-icon-btn__count tnum">{state.relicIds.length}</span>
                )}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn--sm hud-state-btn"
                  onClick={() => setInspect({ kind: 'CASE_STATE' })}
                  aria-label="Case state and stash"
                  title="Case state, judge rule & stash"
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
              </>
            )}
          </div>
        }
      >
        <FloatingPopups popups={juice.popups} slot="jury" />
      </StatusRibbon>

      {((state.activePrecedents.length > 0 || state.itemSlots.length > 0 || externalCombat?.act === 2) ||
        tutorialStep) && (
        <div className="hud-stage-overlays">
          {(state.activePrecedents.length > 0 || state.itemSlots.length > 0 || externalCombat?.act === 2) && (
            <div className="hud-aux-bar">
              <PrecedentStrip precedents={state.activePrecedents} roster={roster} />
              <ItemTray
                itemSlots={state.itemSlots}
                maxItemSlots={state.maxItemSlots}
                roster={roster}
                disabled={!isPlayerTurn}
                onUseItem={handleUseItem}
              />
            </div>
          )}

          {tutorialStep && (
            <div className="inline-tutorial-slot inline-tutorial-slot--desktop">
              <InlineTutorialBanner
                step={tutorialStep}
                compact={isLandscape}
                onDismiss={handleDismissTutorial}
              />
            </div>
          )}
        </div>
      )}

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

        {/* Center Spotlight Witness + Flanking Event Rings (Drama left, Contempt right) */}
        <section className="witness-stage d-witness-stage" aria-label="Witness stand">
          {!isLandscape && dramaRingNode}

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
                <img
                  src={witnessSrc}
                  alt={witnessName}
                  className="portrait-img"
                  decoding="async"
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
                  className={`witness-intent-anchor ${
                    tutorialStep?.target === 'INTENT' ? 'tutorial-pulse' : ''
                  }`}
                >
                  <IntentBadge
                    intentName={nextIntent.name}
                    intentPreview={intentPreview}
                    intent={nextIntent}
                    compact={isLandscape}
                    lunge={juice.activeIntentLunge}
                    seqKey={`intent_${juice.enemyAttackSeq}`}
                    showTooltip={!isLandscape}
                  />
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
              {!state.witnessBroken && (
                <span className="hud-crack-tag tnum">
                  Crack → +{crackBonus} Jury
                </span>
              )}
            </div>
          </button>

          {!isLandscape && contemptRingNode}
        </section>

        {/* Right Presiding Judge Rule & Jury Profile (compact chips w/ hover tooltips) */}
        {((state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary)) ||
        (state.juryProfileName && state.juryProfileSummary) ? (
          <aside className="arena-rail arena-rail--right" aria-label="Presiding judge rule and jury profile">
            <span className="rail-kicker">Court</span>
            {(state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary) && (
              <button
                type="button"
                className={`court-chip hud-nameplate ${
                  state.judgeRuleId === 'WAKE_UP_JURY' && state.turn % 3 === 0 ? 'court-chip--active hud-nameplate--active' : ''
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
                className="court-chip court-chip--jury hud-nameplate"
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

      {/* Bottom Unified Console & Fanned Card Hand (Desktop) vs. Dedicated Hand Row + 2-Col Shelf (Landscape) */}
      {isLandscape ? (
        <>
          <aside className="l-vitals" aria-label="Drama and Contempt gauges">
            {dramaRingNode}
            {contemptRingNode}
          </aside>

          <div
            className={`combat-hand combat-hand--landscape ${
              state.hand.length >= 5 ? 'combat-hand--crowded' : ''
            }`}
            aria-label="Card hand"
          >
            {state.hand.length === 0 ? (
              <div className="hand-empty">Empty · End Turn →</div>
            ) : (
              handCards.map((entry) => (
                <div
                  key={entry.instanceId}
                  className={`combat-hand-slot ${
                    tutorialStep?.highlightCardIndex === entry.handIndex
                      ? 'combat-hand-slot--tutorial'
                      : ''
                  }`}
                  style={entry.fanStyle}
                >
                  <CardView
                    card={entry.card}
                    effectiveCost={entry.effectiveCost}
                    playable={entry.playable}
                    gotchaReady={entry.gotchaReady}
                    redacted={entry.redacted}
                    circusActionLabel={entry.circusActionLabel}
                    compact
                    {...(entry.preview ? { preview: entry.preview } : {})}
                    playIndex={entry.handIndex}
                    onPlayIndex={handlePlayCardIndex}
                  />
                </div>
              ))
            )}
          </div>

          <aside className="l-shelf" aria-label="Turn controls">
            <div className="l-shelf__sweat l-shelf__span2">
              <SweatBar
                sweat={state.sweat}
                maxSweat={state.maxSweat}
                model={sweatRing(state.sweat, state.maxSweat, endTurnSweatRisk, isLethalTurn)}
                incomingSweat={endTurnSweatRisk}
                witnessAttacking={intentHasSweat}
                bump={meterBump.sweat}
                compact
                onClick={() => setInspect({ kind: 'SWEAT' })}
              >
                <FloatingPopups popups={juice.popups} slot="sweat" />
              </SweatBar>
            </div>

            <div className="l-shelf__cell">
              <div className={meterBump.energy ? 'energy-dial--pop' : ''}>
                <EnergySeal energy={state.energy} maxEnergy={state.maxEnergy} />
              </div>
            </div>
            <div className="l-shelf__cell">
              <PileButton
                label="Draw"
                count={state.drawPile.length}
                icon={<FileStackIcon size={17} />}
                onClick={() => setOpenPile('DRAW')}
              />
            </div>

            <div className="l-shelf__tokens l-shelf__span2">
              <FloatingPopups popups={juice.popups} slot="desk" />
              <ResourceTokens
                block={state.block}
                evidence={state.evidenceStacks}
                evidenceHot={state.evidenceStacks > 0 && hasGotchaPayoffInHand}
                pulseBlock={tutorialStep?.target === 'BLOCK'}
                pulseEvidence={tutorialStep?.target === 'EVIDENCE'}
                onEvidenceClick={() => setInspect({ kind: 'CASE_STATE' })}
              />
            </div>

            {!state.mistrialDealUsed && (
              <div className={`l-shelf__deal ${state.exhaustPile.length > 0 ? 'l-shelf__span2' : ''}`}>
                <DealStamp
                  ready={dealReady}
                  sweat={state.sweat}
                  sweatSaved={computeMistrialDealSweat(state.sweat).sweatSaved}
                  threshold={dealThreshold}
                  compact
                  onClick={() => setInspect({ kind: 'DEAL' })}
                />
              </div>
            )}

            <div
              className={`l-shelf__cell ${
                state.mistrialDealUsed && state.exhaustPile.length === 0 ? 'l-shelf__span2' : ''
              }`}
            >
              <PileButton
                label="Discard"
                count={state.discardPile.length}
                icon={<TrashBinIcon size={17} />}
                onClick={() => setOpenPile('DISCARD')}
              />
            </div>

            {state.exhaustPile.length > 0 && (
              <div className="l-shelf__cell">
                <PileButton
                  label="Exhaust"
                  count={state.exhaustPile.length}
                  icon={<FlameIcon size={17} />}
                  dim
                  onClick={() => setOpenPile('EXHAUST')}
                />
              </div>
            )}

            <div className="l-shelf__end l-shelf__span2">
              <EndTurnPlate
                tone={endTurnTone(isLethalTurn, fineStingTotal)}
                fineStingTotal={fineStingTotal}
                incomingSweat={endTurnSweatRisk}
                handPenalties={endTurnPreview.handPenalties}
                disabled={!isPlayerTurn}
                {...(tutorialStep?.target === 'END_TURN' ? { className: 'tutorial-pulse' } : {})}
                onClick={handleEndTurn}
              />
            </div>
          </aside>
        </>
      ) : (
        <footer className="combat-desk d-console">
          <div className="d-console-tray">
            <FloatingPopups popups={juice.popups} slot="desk" />
            <ResourceTokens
              block={state.block}
              evidence={state.evidenceStacks}
              evidenceHot={state.evidenceStacks > 0 && hasGotchaPayoffInHand}
              pulseBlock={tutorialStep?.target === 'BLOCK'}
              pulseEvidence={tutorialStep?.target === 'EVIDENCE'}
              onEvidenceClick={() => setInspect({ kind: 'CASE_STATE' })}
            />
            {!state.mistrialDealUsed && (
              <DealStamp
                ready={dealReady}
                sweat={state.sweat}
                sweatSaved={computeMistrialDealSweat(state.sweat).sweatSaved}
                threshold={dealThreshold}
                onClick={() => setInspect({ kind: 'DEAL' })}
              />
            )}
          </div>

          <div className="d-console-main">
            <div className="d-console-left">
              <SweatBar
                sweat={state.sweat}
                maxSweat={state.maxSweat}
                model={sweatRing(state.sweat, state.maxSweat, endTurnSweatRisk, isLethalTurn)}
                incomingSweat={endTurnSweatRisk}
                witnessAttacking={intentHasSweat}
                bump={meterBump.sweat}
                onClick={() => setInspect({ kind: 'SWEAT' })}
              >
                <FloatingPopups popups={juice.popups} slot="sweat" />
              </SweatBar>
              <div className="d-console-energy-row">
                <div className={meterBump.energy ? 'energy-dial--pop' : ''}>
                  <EnergySeal energy={state.energy} maxEnergy={state.maxEnergy} />
                </div>
                <PileButton
                  label="Draw"
                  count={state.drawPile.length}
                  icon={<FileStackIcon size={18} />}
                  onClick={() => setOpenPile('DRAW')}
                />
              </div>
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
                  <div
                    key={entry.instanceId}
                    className={`combat-hand-slot ${
                      tutorialStep?.highlightCardIndex === entry.handIndex
                        ? 'combat-hand-slot--tutorial'
                        : ''
                    }`}
                    style={entry.fanStyle}
                  >
                    <CardView
                      card={entry.card}
                      effectiveCost={entry.effectiveCost}
                      playable={entry.playable}
                      gotchaReady={entry.gotchaReady}
                      redacted={entry.redacted}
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

            <div className="d-console-right">
              <div className="d-console-piles">
                <PileButton
                  label="Discard"
                  count={state.discardPile.length}
                  icon={<TrashBinIcon size={18} />}
                  onClick={() => setOpenPile('DISCARD')}
                />
                {state.exhaustPile.length > 0 && (
                  <PileButton
                    label="Exhaust"
                    count={state.exhaustPile.length}
                    icon={<FlameIcon size={18} />}
                    dim
                    onClick={() => setOpenPile('EXHAUST')}
                  />
                )}
              </div>
              <EndTurnPlate
                tone={endTurnTone(isLethalTurn, fineStingTotal)}
                fineStingTotal={fineStingTotal}
                incomingSweat={endTurnSweatRisk}
                handPenalties={endTurnPreview.handPenalties}
                disabled={!isPlayerTurn}
                keyHint="E"
                {...(tutorialStep?.target === 'END_TURN' ? { className: 'tutorial-pulse' } : {})}
                onClick={handleEndTurn}
              />
            </div>
          </div>
        </footer>
      )}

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
        {...(externalCombat?.muted !== undefined ? { muted: externalCombat.muted } : {})}
        {...(externalCombat?.onToggleMute ? { onToggleMute: externalCombat.onToggleMute } : {})}
        {...(externalCombat?.onOpenGuide ? { onOpenGuide: externalCombat.onOpenGuide } : {})}
        {...(externalCombat ? { onAbandonRun: externalCombat.onAbandonRun } : {})}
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
