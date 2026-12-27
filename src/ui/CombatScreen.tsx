import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import type { AnyCardDefinition } from '../engine/dataLoader';
import { getCardById, getInstanceCardDef, getTrialById, loadRosterData } from '../engine/dataLoader';
import { previewCardOutcome, previewEnemyIntent } from '../engine/preview';
import { dispatch } from '../engine/reducer';
import { getEffectiveCardCost } from '../engine/relics';
import { canCutMistrialDeal } from '../engine/resolver';
import type { CombatEvent, CombatState } from '../engine/state';
import { createCombatState, getDramaTier } from '../engine/state';
import type { Archetype } from '../types/cards';
import { BreakingNewsBanner } from './components/BreakingNewsBanner';
import { CardView } from './components/CardView';
import { CourtroomAtmosphere } from './components/CourtroomAtmosphere';
import { DetailModal } from './components/DetailModal';
import { EventStamps, extractStampsFromEvents } from './components/EventStamps';
import { FloatingPopups } from './components/FloatingPopups';
import { JurorPerkBadge, JuryBox } from './components/JuryBox';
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

function useIsPortraitMobile(): boolean {
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(orientation: portrait) and (max-width: 760px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(orientation: portrait) and (max-width: 760px)');
    const update = () => setIsPortraitMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isPortraitMobile;
}

const roster = loadRosterData();

const JUROR_THRESHOLDS = [20, 40, 60, 80, 100];

type OpenPile = 'DRAW' | 'DISCARD' | 'EXHAUST' | null;
type DesktopInspect =
  | { kind: 'WITNESS' }
  | { kind: 'JUDGE' }
  | { kind: 'JURY' }
  | { kind: 'RELIC'; relicId: string }
  | null;

function getDramaTierBadge(drama: number): string | null {
  if (drama >= 100) return '×1.5';
  if (drama >= 75) return '+4';
  if (drama >= 50) return '+2';
  if (drama >= 25) return '+1';
  return null;
}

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

function clampPct(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, (value / max) * 100));
}

export interface CombatScreenProps {
  externalCombat?: {
    state: CombatState;
    events: CombatEvent[];
    actionSeq: number;
    runLabel: string;
    muted?: boolean;
    onToggleMute?: () => void;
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
  const prosecutorName = state.prosecutorName ?? trial.prosecutorName;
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

  const stamps = useMemo(
    () => (actionSeq > 0 ? extractStampsFromEvents(events, actionSeq, relicNames) : []),
    [events, actionSeq, relicNames],
  );
  const hasImpact = stamps.some((s) => s.tone !== 'relic');
  const juice = useCombatJuice(state, events, actionSeq);
  const [playedGhost, setPlayedGhost] = useState<{
    seq: number;
    card: AnyCardDefinition;
    cost: number;
  } | null>(null);
  const [activeShakeClass, setActiveShakeClass] = useState<string>('');
  const [showTurnBanner, setShowTurnBanner] = useState<{ seq: number; turn: number } | null>(null);
  const [meterBump, setMeterBump] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const mp = juice.meterPulse;
    const next: Record<string, boolean> = {};
    if (mp.jury > 0) next.jury = true;
    if (mp.sweat > 0) next.sweat = true;
    if (mp.drama > 0) next.drama = true;
    if (mp.contempt > 0) next.contempt = true;
    if (mp.energy > 0) next.energy = true;
    if (Object.keys(next).length === 0) return;
    setMeterBump(next);
    const timer = window.setTimeout(() => setMeterBump({}), 300);
    return () => window.clearTimeout(timer);
  }, [juice.meterPulse]);

  useEffect(() => {
    if (juice.impactSeq === 0 || !juice.impactKind) return;
    setActiveShakeClass('');
    const raf1 = window.requestAnimationFrame(() => {
      setActiveShakeClass(`stage-shake--${juice.impactKind}`);
    });
    const timer = window.setTimeout(() => setActiveShakeClass(''), 360);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(timer);
    };
  }, [juice.impactSeq, juice.impactKind]);

  useEffect(() => {
    if (!juice.turnBanner) return;
    if (juice.turnBanner.turn === 1 && state.mediaHeadlineId !== null) return;
    setShowTurnBanner(juice.turnBanner);
    const timer = window.setTimeout(() => setShowTurnBanner(null), 860);
    return () => window.clearTimeout(timer);
  }, [juice.turnBanner, state.mediaHeadlineId]);

  useEffect(() => {
    if (!playedGhost) return;
    const timer = window.setTimeout(() => setPlayedGhost(null), 360);
    return () => window.clearTimeout(timer);
  }, [playedGhost]);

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
    if (openPile !== null) {
      if (e.key === 'Escape') setOpenPile(null);
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')
    ) {
      return;
    }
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
        }
      }
    } else if (e.key === ' ' || e.key.toLowerCase() === 'e') {
      e.preventDefault();
      handleEndTurn();
    } else if (e.key.toLowerCase() === 'd' && dealReady) {
      e.preventDefault();
      handleCutMistrialDeal();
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
  const intentFullyBlocked = intentPreview !== null && intentPreview.unblocked === 0;
  const intentHasSweat = intentPreview !== null && intentPreview.baseSweat > 0;
  const intentHasPressure =
    intentPreview !== null && (intentPreview.dramaDelta > 0 || intentPreview.contemptDelta > 0);
  const intentIsSafe = intentFullyBlocked && !intentHasPressure;
  const intentBlockedAny = intentPreview !== null && intentPreview.blocked > 0 && intentHasSweat;
  const unplayedFineCount = state.hand.filter((inst) => inst.cardId === 'snc_01').length;
  const fineStingTotal = unplayedFineCount * 3;
  const endTurnSweatRisk = (intentPreview?.unblocked ?? 0) + fineStingTotal;
  const isLethalTurn = endTurnSweatRisk > 0 && state.sweat + endTurnSweatRisk >= state.maxSweat;
  const dealThreshold = Math.ceil(state.maxSweat * 0.5);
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
          {...(externalCombat ? { runLabel: externalCombat.runLabel } : {})}
          {...(externalCombat?.muted !== undefined ? { muted: externalCombat.muted } : {})}
          {...(externalCombat?.onToggleMute ? { onToggleMute: externalCombat.onToggleMute } : {})}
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
        {inspect?.kind === 'WITNESS' && (
        <DetailModal kicker={caseTitle} title={witnessName} onClose={() => setInspect(null)}>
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
              Poise: <strong>{state.witnessCredibility} / {state.maxWitnessCredibility}</strong>. Drop to 0 to <strong>CRACK</strong> (+10 Jury &amp; halve next Sweat attack).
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
      )}

      {inspect?.kind === 'JUDGE' && (state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary) && (
        <DetailModal
          kicker="Presiding Judge"
          title={state.judgeName ?? trial.judgeName ?? 'Presiding Judge'}
          onClose={() => setInspect(null)}
        >
          <div className="detail-section">
            <span className="detail-label">Courtroom Rule</span>
            <span>{state.judgeRuleSummary ?? trial.judgeRuleSummary}</span>
          </div>
        </DetailModal>
      )}

      {inspect?.kind === 'JURY' && (
        <DetailModal
          kicker="Jury Box"
          title={state.juryProfileName ?? 'Jury Persuasion'}
          onClose={() => setInspect(null)}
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
      )}

      {inspect?.kind === 'RELIC' && (() => {
        const relic = relicById.get(inspect.relicId);
        return (
          <DetailModal
            kicker="Active Stash"
            title={relic?.name ?? inspect.relicId}
            onClose={() => setInspect(null)}
          >
            <div className="detail-section">
              <span className="detail-label">Effect</span>
              <span>{relic?.effect ?? 'No description.'}</span>
            </div>
          </DetailModal>
        );
      })()}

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
              <ScaleIcon size={13} /> Jury<span className="hud-jury-suffix"> Persuasion</span>
            </span>
            <span className="hud-meter-val tnum">
              {state.juryScore} / {state.targetJuryScore}
            </span>
          </div>

          <div className="meter-track meter-track--lg">
            <div
              className="meter-fill meter-fill--jury"
              style={{ transform: `scaleX(${juryPct / 100})` }}
            />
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

        {/* Center: Compact Trial Status Pill + Ticker */}
        <div className="hud-center">
          <div className="hud-trial-bar">
            <span className="hud-trial-brand">{caseTitle}</span>
            <span className="hud-trial-sep" aria-hidden="true" />
            <span className="hud-trial-meta tnum">
              Turn {state.turn}
              {state.turn >= 8 ? ` · Closing +${(state.turn - 7) * 2}` : ''}
              {externalCombat ? ` · ${externalCombat.runLabel}` : ''}
            </span>
          </div>
          <div className="hud-ticker" aria-live="polite">
            {latestBanner}
          </div>
        </div>

        {/* Right: Sweat / Drama / Contempt + Utilities */}
        <div className="hud-right">
          <div className="hud-glass hud-meters-grid">
            <div
              className={`hud-mini-meter ${isSweatDanger ? 'hud-mini-meter--danger' : ''} ${meterBump.sweat ? 'hud-meter-pop' : ''}`}
              title="Reaching max Sweat loses the trial. Block absorbs incoming Sweat."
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
            </div>

            <div
              className={`hud-mini-meter ${isTotalCircus ? 'hud-mini-meter--circus' : ''} ${meterBump.drama ? 'hud-meter-pop' : ''}`}
              title="Showman Jury bonus at 25/50/75. At 100 (TOTAL CIRCUS): ×1.5 Jury & ×1.5 Sweat."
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
            </div>

            <div
              className={`hud-mini-meter ${meterBump.contempt ? 'hud-meter-pop' : ''}`}
              title={`Sanctions issued: ${state.sanctionsCount}. At 100 Contempt: resets to 0 and adds a Contempt Fine.`}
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
            </div>
          </div>

          <div className="hud-util-row">
            {externalCombat?.onToggleMute && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={externalCombat.onToggleMute}
                title="Toggle audio (M)"
              >
                {externalCombat.muted ? <VolumeOffIcon size={14} /> : <VolumeIcon size={14} />}
                <span>{externalCombat.muted ? 'Muted' : 'Audio'}</span>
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
                  className="btn btn--sm"
                  onClick={() => setConfirmAbandon(true)}
                >
                  Abandon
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
            {state.relicIds.map((id) => {
              const relic = relicById.get(id);
              const isFlaring = juice.triggeredRelicIds.includes(id);
              return (
                <button
                  key={isFlaring ? `${id}_${juice.relicPulseSeq}` : id}
                  type="button"
                  className={`relic-pill relic-pill--btn ${isFlaring ? 'relic-pill--pulse' : ''}`}
                  onClick={() => setInspect({ kind: 'RELIC', relicId: id })}
                >
                  <span className="relic-pill__dot" aria-hidden="true" />
                  <span>{relic?.name ?? id}</span>
                  {relic?.effect && <div className="relic-pill__tip">{relic.effect}</div>}
                </button>
              );
            })}
          </aside>
        )}

        {/* Center Spotlight Witness + Editorial Quote & Threat Card */}
        <section className="witness-stage" aria-label="Witness stand">
          <button
            type="button"
            className="witness-card witness-card--btn"
            onClick={() => setInspect({ kind: 'WITNESS' })}
            title="Click to inspect witness and courtroom rules"
          >
            <FloatingPopups popups={juice.popups} slot="witness" />
            <div
              key={`w_${juice.witnessSeq}`}
              className={`witness-portrait ${state.witnessBroken ? 'witness-portrait--cracked' : ''} ${
                juice.witnessSeq > 0 && juice.witnessKind ? `witness-anim--${juice.witnessKind}` : ''
              }`}
            >
              <img src={witnessSrc} alt={witnessName} className="portrait-img" decoding="async" />
              {state.witnessBroken && <span className="portrait-cracked-stamp">CRACKED</span>}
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
                <span>{state.witnessBroken ? 'CRACKED' : 'Poise'}</span>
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

          <div className="witness-dialogue">
            <div className="witness-caption">{witnessQuote}</div>

            {nextIntent && (
              <div
                key={`intent_${juice.enemyAttackSeq}`}
                className={[
                  'intent-card',
                  intentIsSafe ? 'intent-card--safe' : '',
                  intentBlockedAny ? 'intent-card--absorbing' : '',
                  juice.enemyAttackSeq > 0 ? 'intent-card--lunge' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="intent-card__kicker">
                  <span>{prosecutorName}</span>
                  <span>Next Move</span>
                </div>
                <div className="intent-card__move">{nextIntent.name}</div>
                {intentPreview && (intentHasSweat || intentHasPressure) && (
                  <div className="intent-card__impact">
                    <div className="intent-chips">
                      {intentHasSweat && (
                        <span className="intent-sub-sweat tnum">
                          +{intentPreview.effectiveSweat} Sweat
                        </span>
                      )}
                      {intentPreview.dramaDelta > 0 && (
                        <span className="intent-chip intent-chip--drama tnum">
                          +{intentPreview.dramaDelta} Drama
                        </span>
                      )}
                      {intentPreview.contemptDelta > 0 && (
                        <span className="intent-chip intent-chip--contempt tnum">
                          +{intentPreview.contemptDelta} Contempt
                        </span>
                      )}
                    </div>
                    {intentHasSweat &&
                      (intentPreview.unblocked > 0 ? (
                        <span className="intent-badge intent-badge--hit tnum">
                          {intentPreview.blocked > 0
                            ? `${intentPreview.effectiveSweat}→${intentPreview.unblocked}`
                            : `Take ${intentPreview.unblocked}`}
                        </span>
                      ) : (
                        <span className="intent-badge intent-badge--safe">Blocked</span>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right Presiding Judge Rule & Jury Profile */}
        {((state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary)) ||
        (state.juryProfileName && state.juryProfileSummary) ? (
          <aside className="arena-rail arena-rail--right" aria-label="Presiding judge rule and jury profile">
            {(state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary) && (
              <button
                type="button"
                className={`judge-card judge-card--btn ${
                  state.judgeRuleId === 'WAKE_UP_JURY' && state.turn % 3 === 0 ? 'judge-card--active' : ''
                }`}
                onClick={() => setInspect({ kind: 'JUDGE' })}
                title="Click to inspect judge rule"
              >
                <span className="judge-card__name">{state.judgeName ?? trial.judgeName}</span>
                <span className="judge-card__rule">{state.judgeRuleSummary ?? trial.judgeRuleSummary}</span>
              </button>
            )}
            {state.juryProfileName && state.juryProfileSummary && (
              <button
                type="button"
                className="judge-card judge-card--btn judge-card--jury"
                onClick={() => setInspect({ kind: 'JURY' })}
                title="Click to inspect jury panel & juror seat bonuses"
              >
                <span className="judge-card__name">Jury: {state.juryProfileName}</span>
                <span className="judge-card__rule">{state.juryProfileSummary}</span>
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
              title="Stored ammo for GOTCHA! payoff cards (+3 bonus Jury per Evidence consumed)."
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
          className={`combat-hand ${state.hand.length >= 6 ? 'combat-hand--crowded' : ''}`}
          aria-label="Card hand"
        >
          {state.hand.length === 0 ? (
            <div className="hand-empty">Hand empty — press Space or click End Turn.</div>
          ) : (
            state.hand.map((instance, handIndex) => {
              const card = getInstanceCardDef(roster, instance);
              const effectiveCost = getEffectiveCardCost(state, card);
              const playable = isPlayerTurn && state.energy >= effectiveCost;
              const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
              const preview = previewCardOutcome(state, card);

              const mid = (state.hand.length - 1) / 2;
              const offset = handIndex - mid;
              const fanStyle = {
                '--card-rot': `${(offset * 1.9).toFixed(2)}deg`,
                '--card-y': `${(Math.abs(offset) * Math.abs(offset) * 2.2).toFixed(1)}px`,
                '--deal-delay': `${handIndex * 40}ms`,
              } as CSSProperties;

              return (
                <div key={instance.instanceId} className="combat-hand-slot" style={fanStyle}>
                  <CardView
                    card={card}
                    effectiveCost={effectiveCost}
                    playable={playable}
                    gotchaReady={isGotchaPayoff && state.evidenceStacks > 0}
                    preview={preview}
                    {...(handIndex < 9 ? { hotkey: String(handIndex + 1) } : {})}
                    onClick={() => handlePlayCard(handIndex)}
                  />
                </div>
              );
            })
          )}
        </div>

        <div className="desk-col-right">
          {!state.mistrialDealUsed && (
            <button
              type="button"
              className={`deal-btn ${dealReady ? 'deal-btn--ready' : ''}`}
              disabled={!dealReady}
              onClick={handleCutMistrialDeal}
              title={`Unlocks at ${dealThreshold} Sweat (60%) + 2 Energy: halves Sweat, resets Drama, +1 Sanction, +15 target Jury.`}
            >
              {dealReady ? 'Cut a Deal · 2E' : `Deal @ ${dealThreshold} Sweat`}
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
                  <small className="end-turn-btn__warn">Lethal incoming!</small>
                ) : (
                  fineStingTotal > 0 && (
                    <small className="end-turn-btn__warn">−{fineStingTotal} Fine sting</small>
                  )
                )}
              </span>
            </span>
            <span className="end-turn-btn__key">SPACE</span>
          </button>
        </div>
      </footer>

      {juice.impactSeq > 0 && juice.impactKind && juice.impactKind !== 'hit' && (
        <div
          key={`flash_${juice.impactSeq}`}
          className={`impact-flash impact-flash--${juice.impactKind}`}
          aria-hidden="true"
        />
      )}

      {playedGhost && (
        <div key={`ghost_${playedGhost.seq}`} className="played-card-ghost" aria-hidden="true">
          <CardView
            card={playedGhost.card}
            effectiveCost={playedGhost.cost}
            playable
          />
        </div>
      )}

      {showTurnBanner && (
        <div key={`tb_${showTurnBanner.seq}`} className="turn-banner" aria-hidden="true">
          Turn {showTurnBanner.turn}
        </div>
      )}

      <EventStamps stamps={stamps} />

      <BreakingNewsBanner
        key={`${state.seed}_${state.trialId}_${state.mediaHeadlineId ?? 'none'}`}
        trialKey={`${state.seed}_${state.trialId}_${state.mediaHeadlineId ?? 'none'}`}
        headlineText={state.mediaHeadlineText}
        statTag={state.mediaHeadlineStatTag}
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
      {inspect?.kind === 'WITNESS' && (
        <DetailModal kicker={caseTitle} title={witnessName} onClose={() => setInspect(null)}>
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
              Poise: <strong>{state.witnessCredibility} / {state.maxWitnessCredibility}</strong>. Drop to 0 to <strong>CRACK</strong> (+10 Jury &amp; halve next Sweat attack).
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
      )}

      {inspect?.kind === 'JUDGE' && (state.judgeName ?? trial.judgeName) && (state.judgeRuleSummary ?? trial.judgeRuleSummary) && (
        <DetailModal
          kicker="Presiding Judge"
          title={state.judgeName ?? trial.judgeName ?? 'Presiding Judge'}
          onClose={() => setInspect(null)}
        >
          <div className="detail-section">
            <span className="detail-label">Courtroom Rule</span>
            <span>{state.judgeRuleSummary ?? trial.judgeRuleSummary}</span>
          </div>
        </DetailModal>
      )}

      {inspect?.kind === 'JURY' && (
        <DetailModal
          kicker="Jury Box"
          title={state.juryProfileName ?? 'Jury Persuasion'}
          onClose={() => setInspect(null)}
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
      )}

      {inspect?.kind === 'RELIC' && (() => {
        const relic = relicById.get(inspect.relicId);
        return (
          <DetailModal
            kicker="Active Stash"
            title={relic?.name ?? inspect.relicId}
            onClose={() => setInspect(null)}
          >
            <div className="detail-section">
              <span className="detail-label">Effect</span>
              <span>{relic?.effect ?? 'No description.'}</span>
            </div>
          </DetailModal>
        );
      })()}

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
