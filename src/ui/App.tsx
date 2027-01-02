import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createEmptyCareerRecord,
  isArchetypeUnlocked,
  parseCareerRecord,
  recordRunOutcome,
  serializeCareerRecord,
  type CareerRecord,
  type RecordedRunMeta,
} from '../engine/career';
import { loadRosterData } from '../engine/dataLoader';
import { parseRunEnvelope, serializeRunEnvelope } from '../engine/saveValidation';
import type { RunAction, RunDifficulty, RunEvent, RunState } from '../engine/run';
import { createRunState, dispatchRun, getTotalTrialCount } from '../engine/run';
import type { CombatEvent, CombatState } from '../engine/state';
import { WebPlatformService } from '../services/WebPlatformService';
import type { Archetype } from '../types/cards';
import type { PlaySfxOptions, SfxId } from '../types/platform';
import { ArchetypeSelect } from './ArchetypeSelect';
import { CombatScreen } from './CombatScreen';
import { DocketMapView } from './DocketMapView';
import { DraftView } from './DraftView';
import { EventView } from './EventView';
import { InterActView } from './InterActView';
import { RunSummaryView } from './RunSummaryView';
import { TitleScreen } from './TitleScreen';
import { Act2AccessModal } from './components/Act2AccessModal';
import { QuickGuideModal } from './components/QuickGuideModal';
import { TrialVictoryOverlay } from './components/TrialVictoryOverlay';
import { ActClearOverlay } from './components/ActClearOverlay';
import { computeActClearStats, shouldShowActClear } from './combatViewHelpers';

const roster = loadRosterData();
const platform = new WebPlatformService();

interface RunSession {
  runState: RunState;
  lastCombatEvents: CombatEvent[];
  actionSeq: number;
}

function parseSavedSession(raw: string | null): RunSession | null {
  const envelope = parseRunEnvelope(raw, roster);
  if (!envelope) return null;
  return {
    runState: envelope.runState,
    lastCombatEvents: [],
    actionSeq: envelope.actionSeq,
  };
}

function playFeedbackSfx(
  runEvents: RunEvent[],
  combatEvents: CombatEvent[],
  prevCombat: CombatState | null,
  nextCombat: CombatState | null,
): void {
  interface QueuedSfx {
    id: SfxId;
    priority: number;
    volumeScale?: number;
    pitchScale?: number;
    pan?: number;
    delaySec?: number;
    haptic?: 'light' | 'medium' | 'heavy';
  }
  const items: QueuedSfx[] = [];
  const push = (item: QueuedSfx) => {
    if (items.some((q) => q.id === item.id && q.delaySec === item.delaySec)) return;
    items.push(item);
  };

  const hasHeroPayoff = combatEvents.some(
    (e) =>
      e.type === 'TRIAL_WON' ||
      e.type === 'TRIAL_LOST' ||
      e.type === 'GOTCHA_TRIGGERED' ||
      e.type === 'WITNESS_CRACKED' ||
      e.type === 'TOTAL_CIRCUS_TRIGGERED' ||
      e.type === 'SANCTION_ISSUED' ||
      e.type === 'BOSS_TWIST_TRIGGERED' ||
      e.type === 'MISTRIAL_DEAL_CUT',
  );
  const sameTrial = prevCombat !== null && nextCombat !== null && prevCombat.trialId === nextCombat.trialId;
  const dJury = sameTrial ? nextCombat.juryScore - prevCombat.juryScore : 0;
  const dPoise = sameTrial ? nextCombat.witnessCredibility - prevCombat.witnessCredibility : 0;
  const dBlock = sameTrial ? nextCombat.block - prevCombat.block : 0;
  const dEv = sameTrial ? nextCombat.evidenceStacks - prevCombat.evidenceStacks : 0;
  const dDrama = sameTrial ? nextCombat.drama - prevCombat.drama : 0;
  const dContempt = sameTrial ? nextCombat.contempt - prevCombat.contempt : 0;
  const dSweat = sameTrial ? nextCombat.sweat - prevCombat.sweat : 0;
  const cardPlayed = combatEvents.some((e) => e.type === 'CARD_PLAYED');

  // Terminal / high-drama run outcomes
  if (runEvents.some((e) => e.type === 'RUN_ENDED' && e.outcome === 'VICTORY')) {
    push({ id: 'victory', priority: 100, haptic: 'heavy' });
  } else if (runEvents.some((e) => e.type === 'RUN_ENDED' && e.outcome === 'DEFEAT')) {
    push({ id: 'defeat', priority: 100, haptic: 'heavy' });
  } else if (combatEvents.some((e) => e.type === 'TRIAL_WON')) {
    push({ id: 'trial_won', priority: 95, delaySec: hasHeroPayoff ? 0.24 : 0, haptic: 'heavy' });
  } else if (combatEvents.some((e) => e.type === 'TRIAL_LOST')) {
    push({ id: 'trial_lost', priority: 95, haptic: 'heavy' });
  }

  // Run-level actions (draft, notarize, purge, relics, events, nodes)
  if (runEvents.some((e) => e.type === 'CARD_UPGRADED')) {
    push({ id: 'notarize', priority: 80, haptic: 'medium' });
  }
  if (runEvents.some((e) => e.type === 'CARD_PURGED')) {
    push({ id: 'purge', priority: 80, haptic: 'medium' });
  }
  if (runEvents.some((e) => e.type === 'PLEA_SIGNED')) {
    push({ id: 'notarize', priority: 78, volumeScale: 0.85, haptic: 'medium' });
  }
  if (runEvents.some((e) => e.type === 'CARD_DRAFTED')) {
    push({ id: 'draft_pick', priority: 72, haptic: 'light' });
  }
  if (runEvents.some((e) => e.type === 'RELIC_ACQUIRED')) {
    push({ id: 'relic_ping', priority: 76, haptic: 'light' });
  }
  if (runEvents.some((e) => e.type === 'NODE_ENTERED')) {
    const nodeEv = runEvents.find((e) => e.type === 'NODE_ENTERED');
    const isTrial = nodeEv?.type === 'NODE_ENTERED' && nodeEv.kind === 'TRIAL';
    push({
      id: 'node_enter',
      priority: 65,
      pitchScale: isTrial ? 0.94 : 1.06,
      haptic: isTrial ? 'medium' : 'light',
    });
  }
  const eventResolved = runEvents.find((e) => e.type === 'COURTHOUSE_EVENT_RESOLVED');
  if (eventResolved && eventResolved.type === 'COURTHOUSE_EVENT_RESOLVED') {
    if (eventResolved.tone === 'GOOD') push({ id: 'event_good', priority: 70, haptic: 'light' });
    else if (eventResolved.tone === 'BAD') push({ id: 'event_bad', priority: 70, haptic: 'medium' });
    else push({ id: 'page_turn', priority: 50, haptic: 'light' });
  }
  if (runEvents.some((e) => e.type === 'DRAFT_OPENED')) {
    push({ id: 'card_draw', priority: 55, delaySec: 0.04, pan: -0.2 });
    push({ id: 'card_draw', priority: 54, delaySec: 0.1, pan: 0 });
    push({ id: 'card_draw', priority: 53, delaySec: 0.16, pan: 0.2 });
  }

  // Causal combat cues — sorted by impact priority (so card_play never starves payoffs!)
  const gotchaEv = combatEvents.find((e) => e.type === 'GOTCHA_TRIGGERED');
  if (gotchaEv && gotchaEv.type === 'GOTCHA_TRIGGERED') {
    const bonusSemis = Math.min(7, Math.floor(gotchaEv.consumedEvidence / 2));
    push({
      id: 'gotcha',
      priority: 90,
      pitchScale: Math.pow(2, bonusSemis / 12),
      pan: -0.1,
      delaySec: 0.045,
      haptic: 'medium',
    });
  }
  if (combatEvents.some((e) => e.type === 'BOSS_TWIST_TRIGGERED')) {
    push({ id: 'boss_twist', priority: 92, haptic: 'heavy' });
  }
  if (combatEvents.some((e) => e.type === 'MISTRIAL_DEAL_CUT')) {
    push({ id: 'deal', priority: 88, haptic: 'heavy' });
  }
  if (combatEvents.some((e) => e.type === 'WITNESS_CRACKED')) {
    push({ id: 'crack', priority: 86, pan: 0.12, delaySec: gotchaEv ? 0.14 : 0.04, haptic: 'medium' });
  }
  if (combatEvents.some((e) => e.type === 'TOTAL_CIRCUS_TRIGGERED')) {
    push({ id: 'circus', priority: 84, delaySec: 0.12, haptic: 'medium' });
  }
  if (combatEvents.some((e) => e.type === 'SANCTION_ISSUED')) {
    push({ id: 'sanction', priority: 82, pan: 0.2, haptic: 'heavy' });
  }
  if (combatEvents.some((e) => e.type === 'JUROR_FLIPPED')) {
    push({ id: 'juror_flip', priority: 79, pan: -0.22, delaySec: 0.08, haptic: 'light' });
  }
  if (combatEvents.some((e) => e.type === 'JURY_TIPPING_POINT')) {
    push({ id: 'tipping_point', priority: 78, pan: -0.24, delaySec: 0.1, haptic: 'medium' });
  }
  if (combatEvents.some((e) => e.type === 'MEDIA_HEADLINE_ACTIVE')) {
    push({ id: 'breaking_news', priority: 74, haptic: 'light' });
  }
  if (combatEvents.some((e) => e.type === 'UNPLAYED_SANCTION_STING')) {
    push({ id: 'fine_sting', priority: 72, pan: 0.24, haptic: 'medium' });
  }
  if (combatEvents.some((e) => e.type === 'JUDGE_RULE_TRIGGERED')) {
    push({ id: 'gavel', priority: 66, volumeScale: 0.55, pitchScale: 1.12, delaySec: 0.09, haptic: 'light' });
  }
  if (combatEvents.some((e) => e.type === 'BOSS_PHASE_SHIFTED')) {
    push({ id: 'gavel', priority: 92, volumeScale: 1.1, pitchScale: 0.82, haptic: 'heavy' });
  }
  if (combatEvents.some((e) => e.type === 'PRECEDENT_ESTABLISHED')) {
    push({ id: 'gavel', priority: 86, volumeScale: 0.95, pitchScale: 0.92, haptic: 'medium' });
  }
  if (combatEvents.some((e) => e.type === 'ITEM_USED')) {
    push({ id: 'relic_proc', priority: 75, pitchScale: 1.12, haptic: 'light' });
  }
  if (combatEvents.some((e) => e.type === 'CARDS_REDACTED')) {
    push({ id: 'sanction', priority: 69, volumeScale: 0.72, pitchScale: 0.88, haptic: 'light' });
  }
  if (combatEvents.some((e) => e.type === 'CURSE_ADDED')) {
    push({ id: 'fine_sting', priority: 76, pan: 0.18, haptic: 'medium' });
  }
  if (combatEvents.some((e) => e.type === 'WITNESS_RECOVERED')) {
    push({ id: 'witness_recover', priority: 52, pan: 0.12, delaySec: 0.16 });
  }
  if (combatEvents.some((e) => e.type === 'RELIC_TRIGGERED')) {
    push({ id: 'relic_proc', priority: 58, pan: -0.28, delaySec: 0.08 });
  }

  // Rich per-card outcome feedback so every card feels punchy & distinct (never just a plop!)
  if (cardPlayed) {
    push({
      id: 'card_play',
      priority: hasHeroPayoff ? 42 : 76,
      volumeScale: hasHeroPayoff ? 0.55 : 0.95,
      delaySec: 0,
      haptic: 'light',
    });

    if (dPoise < 0 && !combatEvents.some((e) => e.type === 'WITNESS_CRACKED')) {
      push({
        id: 'poise_hit',
        priority: 73,
        volumeScale: Math.min(1.15, 0.8 + Math.abs(dPoise) * 0.04),
        pitchScale: Math.min(1.16, 0.96 + Math.abs(dPoise) * 0.015),
        pan: 0.16,
        delaySec: 0.04,
        haptic: 'light',
      });
    }
    if (dJury > 0 && !gotchaEv && !combatEvents.some((e) => e.type === 'WITNESS_CRACKED')) {
      const semis = Math.min(6, Math.floor(dJury / 3));
      push({
        id: 'jury_gain',
        priority: 74,
        volumeScale: Math.min(1.15, 0.82 + dJury * 0.02),
        pitchScale: Math.pow(2, semis / 12),
        pan: -0.14,
        delaySec: dPoise < 0 ? 0.07 : 0.04,
        haptic: 'light',
      });
    }
    if (dBlock > 0) {
      push({
        id: 'block_gain',
        priority: 71,
        volumeScale: Math.min(1.12, 0.84 + dBlock * 0.025),
        pan: -0.12,
        delaySec: 0.045,
        haptic: 'light',
      });
    }
    if (dEv > 0) {
      push({
        id: 'evidence_gain',
        priority: 70,
        pitchScale: Math.min(1.22, 0.98 + (nextCombat?.evidenceStacks ?? 0) * 0.03),
        pan: 0.08,
        delaySec: 0.055,
      });
    }
    if (dDrama > 0 && !combatEvents.some((e) => e.type === 'TOTAL_CIRCUS_TRIGGERED')) {
      const dramaRatio = Math.min(1, (nextCombat?.drama ?? 0) / 100);
      push({
        id: 'drama_up',
        priority: 68,
        pitchScale: 0.94 + dramaRatio * 0.34,
        delaySec: 0.06,
      });
    }
    if (dContempt > 0 && !combatEvents.some((e) => e.type === 'SANCTION_ISSUED')) {
      push({
        id: 'contempt_up',
        priority: 67,
        volumeScale: Math.min(1.15, 0.82 + dContempt * 0.01),
        pan: 0.18,
        delaySec: 0.065,
      });
    }
    if (dSweat < 0) {
      push({
        id: 'sweat_cool',
        priority: 69,
        delaySec: 0.06,
      });
    }
  }

  const enemyAction = combatEvents.find((e) => e.type === 'ENEMY_ACTION_RESOLVED');
  if (enemyAction && enemyAction.type === 'ENEMY_ACTION_RESOLVED') {
    if (enemyAction.sweatBlocked > 0 && enemyAction.sweatTaken === 0) {
      push({ id: 'block', priority: 74, pan: -0.1, haptic: 'light' });
    } else if (enemyAction.sweatBlocked > 0 && enemyAction.sweatTaken > 0) {
      push({ id: 'block', priority: 70, volumeScale: 0.78, pan: -0.12, haptic: 'light' });
      push({
        id: 'sweat_hit',
        priority: 75,
        volumeScale: Math.min(1.18, 0.8 + enemyAction.sweatTaken * 0.025),
        pan: 0.24,
        delaySec: 0.055,
        haptic: 'medium',
      });
    } else if (enemyAction.sweatTaken > 0) {
      push({
        id: 'sweat_hit',
        priority: 75,
        volumeScale: Math.min(1.18, 0.84 + enemyAction.sweatTaken * 0.025),
        pan: 0.24,
        haptic: 'medium',
      });
    }
    if (enemyAction.dramaDelta > 0 && !combatEvents.some((e) => e.type === 'TOTAL_CIRCUS_TRIGGERED')) {
      push({ id: 'drama_up', priority: 60, volumeScale: 0.78, delaySec: 0.11 });
    }
    if (enemyAction.contemptDelta > 0 && !combatEvents.some((e) => e.type === 'SANCTION_ISSUED')) {
      push({ id: 'contempt_up', priority: 62, volumeScale: 0.85, pan: 0.2, delaySec: 0.11 });
    }
  }

  const turnStarted = combatEvents.find((e) => e.type === 'TURN_STARTED');
  if (turnStarted && turnStarted.type === 'TURN_STARTED') {
    if (turnStarted.turn > 1) {
      if (turnStarted.turn === 8) {
        // Closing Arguments dramatic bench cue!
        push({ id: 'tipping_point', priority: 85, delaySec: 0.1, pitchScale: 1.0, haptic: 'medium' });
        push({ id: 'gavel', priority: 83, delaySec: 0.2, volumeScale: 0.75, pitchScale: 0.94, haptic: 'medium' });
      } else {
        push({ id: 'turn_start', priority: 52, delaySec: 0.04 });
      }
    }
    const drawBaseDelay = turnStarted.turn > 1 ? 0.06 : 0.03;
    const drawTicks = Math.min(3, turnStarted.drawnCount);
    for (let i = 0; i < drawTicks; i++) {
      push({
        id: 'card_draw',
        priority: 36 - i,
        volumeScale: 0.75,
        pan: -0.22 + i * 0.22,
        delaySec: drawBaseDelay + i * 0.045,
      });
    }
  }

  items.sort((a, b) => b.priority - a.priority);
  const selected = items.slice(0, 5);

  for (const item of selected) {
    const opts: PlaySfxOptions = {};
    if (item.delaySec !== undefined) opts.delaySec = item.delaySec;
    if (item.volumeScale !== undefined) opts.volumeScale = item.volumeScale;
    if (item.pitchScale !== undefined) opts.pitchScale = item.pitchScale;
    if (item.pan !== undefined) opts.pan = item.pan;
    platform.playSfx(item.id, opts);
  }
  const strongestHaptic = selected.find((q) => q.haptic === 'heavy')?.haptic
    ?? selected.find((q) => q.haptic === 'medium')?.haptic
    ?? selected.find((q) => q.haptic === 'light')?.haptic;
  if (strongestHaptic) {
    platform.triggerHaptic(strongestHaptic);
  }
}

interface PendingVictory {
  combat: CombatState;
  isFinalBoss: boolean;
  isSupreme: boolean;
  carriedSweat: number;
  maxSweat: number;
  events: CombatEvent[];
  actionSeq: number;
}

function generateInitialSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0]! % 900_000) + 100;
  }
  return Math.floor(Math.random() * 900_000) + 100;
}

function cancelPendingSave(
  pending: { current: RunSession | null },
  timer: { current: number | null },
) {
  pending.current = null;
  if (timer.current !== null) {
    window.clearTimeout(timer.current);
    timer.current = null;
  }
}

export function App() {
  const [nextSeed, setNextSeed] = useState<number>(() => generateInitialSeed());
  const [entryScreen, setEntryScreen] = useState<'TITLE' | 'SELECT'>('TITLE');
  const [session, setSession] = useState<RunSession | null>(null);
  const [savedSession, setSavedSession] = useState<RunSession | null>(null);
  const [pendingVictory, setPendingVictory] = useState<PendingVictory | null>(null);
  const [actClearAcknowledged, setActClearAcknowledged] = useState(false);
  const [careerRecord, setCareerRecord] = useState<CareerRecord>(() => createEmptyCareerRecord());
  const careerRecordRef = useRef<CareerRecord>(careerRecord);
  careerRecordRef.current = careerRecord;
  const [lastRecordedMeta, setLastRecordedMeta] = useState<RecordedRunMeta | null>(null);
  const recordedRunKeyRef = useRef<string | null>(null);
  const pendingSaveRef = useRef<RunSession | null>(null);
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  const [careerSaveFailed, setCareerSaveFailed] = useState(false);
  const saveTimerRef = useRef<number | null>(null);
  const [muted, setMuted] = useState<boolean>(() => platform.isMuted());
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideSeen, setGuideSeen] = useState<boolean>(() => Boolean(platform.hasSeenGuide?.()));
  const [seenArchTips, setSeenArchTips] = useState<Partial<Record<Archetype, boolean>>>(() => ({
    INVESTIGATOR: Boolean(platform.hasSeenArchetypeTip?.('INVESTIGATOR')),
    SHOWMAN: Boolean(platform.hasSeenArchetypeTip?.('SHOWMAN')),
    STONEWALL: Boolean(platform.hasSeenArchetypeTip?.('STONEWALL')),
    CHAOS_GREMLIN: Boolean(platform.hasSeenArchetypeTip?.('CHAOS_GREMLIN')),
  }));
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [entitlementTick, setEntitlementTick] = useState(0);

  const act2Entitlement = useMemo(
    () =>
      platform.getAct2Entitlement?.() ?? {
        unlocked: true,
        mode: 'included' as const,
      },
    [entitlementTick],
  );
  const act2Unlocked = act2Entitlement.unlocked;
  const canUseAccessCode = act2Entitlement.canUseAccessCode === true;

  function handleAct2CodeUnlocked() {
    platform.setAct2AccessCodeUnlock?.(true);
    platform.playSfx('victory');
    setAccessModalOpen(false);
    setEntitlementTick((t) => t + 1);
  }

  const openGuide = () => {
    platform.playSfx('modal_open');
    setGuideOpen(true);
  };
  const closeGuide = () => {
    platform.playSfx('ui_click');
    setGuideOpen(false);
    setGuideSeen(true);
    platform.markGuideSeen?.();
  };
  const completeCoreTutorial = () => {
    setGuideSeen(true);
    platform.markGuideSeen?.();
  };
  const completeArchetypeTip = (arch: Archetype) => {
    setSeenArchTips((prev) => (prev[arch] ? prev : { ...prev, [arch]: true }));
    platform.markArchetypeTipSeen?.(arch);
  };

  function clearActiveSave() {
    cancelPendingSave(pendingSaveRef, saveTimerRef);
    void platform.clearRun().then((ok) => {
      setSaveWarning(ok ? null : 'The active save could not be cleared.');
    });
  }

  useEffect(() => {
    const flushPendingSave = () => {
      const pending = pendingSaveRef.current;
      cancelPendingSave(pendingSaveRef, saveTimerRef);
      if (pending) {
        const payload = serializeRunEnvelope(pending.runState, [], pending.actionSeq);
        void platform.saveRun(payload).then((ok) => {
          setSaveWarning(ok ? null : 'Run progress could not be saved. The last successful save may still be available.');
        });
      }
    };
    const onVisibility = () => {
      if (document.hidden) flushPendingSave();
    };
    window.addEventListener('pagehide', flushPendingSave);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPendingSave);
      document.removeEventListener('visibilitychange', onVisibility);
      flushPendingSave();
    };
  }, []);

  useEffect(() => {
    void platform.loadRun().then((raw) => {
      const restored = parseSavedSession(raw);
      if (restored) {
        setSavedSession(restored);
        setNextSeed(restored.runState.seed + 1);
      } else if (raw) {
        void platform.clearRun();
        setSaveWarning('An older saved run could not be restored and was cleared.');
      }
    });
    void platform.loadCareer().then((raw) => {
      setCareerRecord(parseCareerRecord(raw));
    });
  }, []);

  useEffect(() => {
    if (!saveWarning) return;
    const timer = window.setTimeout(() => setSaveWarning(null), 5000);
    return () => window.clearTimeout(timer);
  }, [saveWarning]);

  useEffect(() => {
    if (session?.runState.phase !== 'INTER_ACT') setActClearAcknowledged(false);
  }, [session?.runState.phase]);

  useEffect(() => {
    if (!session) return;
    const { phase, seed, totalTurns } = session.runState;
    if (phase === 'RUN_VICTORY' || phase === 'RUN_DEFEAT') {
      clearActiveSave();
      setSavedSession(null);
      const runKey = `${seed}_${phase}_${totalTurns}`;
      if (recordedRunKeyRef.current !== runKey) {
        recordedRunKeyRef.current = runKey;
        const updated = recordRunOutcome(careerRecordRef.current, session.runState, Date.now());
        careerRecordRef.current = updated.record;
        setCareerRecord(updated.record);
        setLastRecordedMeta(updated.meta);
        void platform.saveCareer(serializeCareerRecord(updated.record)).then((ok) => setCareerSaveFailed(!ok));
      }
    } else {
      cancelPendingSave(pendingSaveRef, saveTimerRef);
      const writeSave = () => {
        cancelPendingSave(pendingSaveRef, saveTimerRef);
        const payload = serializeRunEnvelope(session.runState, [], session.actionSeq);
        void platform.saveRun(payload).then((ok) => {
          setSaveWarning(ok ? null : 'Run progress could not be saved. The last successful save may still be available.');
        });
      };
      if (phase === 'COMBAT' || pendingVictory !== null) {
        pendingSaveRef.current = session;
        saveTimerRef.current = window.setTimeout(writeSave, 150);
      } else {
        writeSave();
      }
    }
  }, [session]);

  function startNewRun(archetype: Archetype, difficulty: RunDifficulty = 'STANDARD') {
    if (!isArchetypeUnlocked(careerRecordRef.current, archetype, { act1Only: !act2Unlocked })) {
      platform.playSfx('error_buzz');
      return;
    }
    const seed = nextSeed;
    setNextSeed((s) => s + 1);
    const created = createRunState(roster, {
      seed,
      archetype,
      difficulty,
      act1Only: !act2Unlocked,
    });
    const nextSession: RunSession = {
      runState: created.state,
      lastCombatEvents: created.combatEvents,
      actionSeq: 0,
    };
    setSaveWarning(null);
    setSavedSession(null);
    setPendingVictory(null);
    setLastRecordedMeta(null);
    recordedRunKeyRef.current = null;
    setSession(nextSession);
    platform.playSfx('gavel');
  }

  function resumeSavedRun() {
    if (!savedSession) return;
    if (!act2Unlocked && (!savedSession.runState.act1Only || savedSession.runState.act === 2 ||
        savedSession.runState.phase === 'INTER_ACT')) {
      setSaveWarning('This run requires the full edition or an Act II preview unlock.');
      return;
    }
    setSaveWarning(null);
    setActClearAcknowledged(false);
    setSession(savedSession);
    setSavedSession(null);
    platform.playSfx('gavel');
  }

  function discardSave() {
    platform.playSfx('ui_click');
    clearActiveSave();
    setSavedSession(null);
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    platform.setMuted(next);
    if (!next) {
      platform.playSfx('ui_click', { volumeScale: 0.75 });
      platform.triggerHaptic('light');
    }
  }

  const handlePlaySfx = (id: SfxId, opts?: PlaySfxOptions) => {
    platform.playSfx(id, opts);
  };
  const handleHaptic = (type: 'light' | 'medium' | 'heavy') => {
    platform.triggerHaptic(type);
  };

  function applyRunAction(action: RunAction) {
    if (!session) return;
    const prev = session;
    const result = dispatchRun(prev.runState, action, roster);
    // Fire SFX outside state updater so React StrictMode never double-triggers audio!
    playFeedbackSfx(
      result.events,
      result.combatEvents,
      prev.runState.activeCombat,
      result.state.activeCombat,
    );
    const nextActionSeq = action.type === 'COMBAT_ACTION' ? prev.actionSeq + 1 : 0;

    if (
      prev.runState.phase === 'COMBAT' &&
      (result.state.phase === 'DRAFT' || result.state.phase === 'RUN_VICTORY') &&
      result.state.activeCombat
    ) {
      setPendingVictory({
        combat: result.state.activeCombat,
        isFinalBoss: result.state.phase === 'RUN_VICTORY',
        isSupreme: result.state.difficulty === 'SUPREME',
        carriedSweat: result.state.sweat,
        maxSweat: result.state.maxSweat,
        events: result.combatEvents,
        actionSeq: nextActionSeq,
      });
    }

    setSession({
      runState: result.state,
      lastCombatEvents: result.combatEvents,
      actionSeq: nextActionSeq,
    });
  }

  function openDefenderSelect() {
    platform.playSfx('ui_click');
    setEntryScreen('SELECT');
  }

  function returnToTitle() {
    platform.playSfx('ui_click');
    setEntryScreen('TITLE');
  }

  function abandonRun() {
    platform.playSfx('ui_click');
    clearActiveSave();
    setSaveWarning(null);
    setSavedSession(null);
    setPendingVictory(null);
    setSession(null);
    setEntryScreen('TITLE');
  }

  function startAnotherRun() {
    platform.playSfx('ui_click');
    clearActiveSave();
    setSaveWarning(null);
    setSavedSession(null);
    setPendingVictory(null);
    setSession(null);
    setEntryScreen('SELECT');
  }

  let content = null;

  if (session === null) {
    const savedLabel = savedSession
      ? savedSession.runState.phase === 'INTER_ACT'
        ? `${savedSession.runState.archetype.replace('_', ' ')} · Act I Cleared · Pick Boss Stash · Seed #${savedSession.runState.seed}`
        : `${savedSession.runState.archetype.replace('_', ' ')} · Trial ${Math.min(savedSession.runState.trialsWon + 1, getTotalTrialCount(savedSession.runState))}/${getTotalTrialCount(savedSession.runState)} · Seed #${savedSession.runState.seed}`
      : null;

    if (entryScreen === 'TITLE') {
      content = (
        <TitleScreen
          savedRunLabel={savedLabel}
          careerRecord={careerRecord}
          act2Unlocked={act2Unlocked}
          muted={muted}
          onToggleMute={toggleMute}
          onStartSelect={openDefenderSelect}
          onResumeRun={resumeSavedRun}
          onPlaySfx={handlePlaySfx}
        />
      );
    } else {
      content = (
        <ArchetypeSelect
          roster={roster}
          careerRecord={careerRecord}
          savedRunLabel={savedLabel}
          act2Unlocked={act2Unlocked}
          canUseAccessCode={canUseAccessCode}
          onOpenAccessCode={() => {
            platform.playSfx('modal_open');
            setAccessModalOpen(true);
          }}
          muted={muted}
          onToggleMute={toggleMute}
          onBack={returnToTitle}
          onResumeRun={resumeSavedRun}
          onDiscardSave={discardSave}
          onSelectArchetype={startNewRun}
          onPlaySfx={handlePlaySfx}
        />
      );
    }
  } else {
    const { runState, lastCombatEvents, actionSeq } = session;

    if (pendingVictory || (runState.phase === 'COMBAT' && runState.activeCombat)) {
      const combatState = pendingVictory ? pendingVictory.combat : runState.activeCombat!;
      const combatEvents = pendingVictory ? pendingVictory.events : lastCombatEvents;
      const combatSeq = pendingVictory ? pendingVictory.actionSeq : actionSeq;
      const trialNum = pendingVictory ? runState.trialsWon : runState.trialsWon + 1;
      const noop = () => {};
      content = (
        <>
          <CombatScreen
            externalCombat={{
              state: combatState,
              events: combatEvents,
              actionSeq: combatSeq,
              runLabel: `${runState.act === 2 ? 'ACT II · ' : ''}${runState.difficulty === 'SUPREME' ? 'SUPREME · ' : ''}${runState.archetype.replace('_', ' ')} · Trial ${trialNum}/${getTotalTrialCount(runState)}`,
              act: runState.act,
              act1Only: runState.act1Only === true,
              muted,
              onToggleMute: toggleMute,
              ...(pendingVictory ? {} : { onOpenGuide: openGuide }),
              ...(!pendingVictory && runState.trialsWon === 0
                ? {
                    inlineTutorial: {
                      showCoreTutorial: !guideSeen,
                      showArchetypeTip: !seenArchTips[runState.archetype],
                      onCompleteCoreTutorial: completeCoreTutorial,
                      onCompleteArchetypeTip: completeArchetypeTip,
                    },
                  }
                : {}),
              onPlaySfx: handlePlaySfx,
              onHaptic: handleHaptic,
              onPlayCard: pendingVictory
                ? noop
                : (handIndex) =>
                    applyRunAction({ type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex } }),
              onUseItem: pendingVictory
                ? noop
                : (slotIndex) =>
                    applyRunAction({ type: 'COMBAT_ACTION', action: { type: 'USE_ITEM', slotIndex } }),
              onCutMistrialDeal: pendingVictory
                ? noop
                : () => applyRunAction({ type: 'COMBAT_ACTION', action: { type: 'CUT_MISTRIAL_DEAL' } }),
              onEndTurn: pendingVictory
                ? noop
                : () => applyRunAction({ type: 'COMBAT_ACTION', action: { type: 'END_TURN' } }),
              onAbandonRun: abandonRun,
            }}
          />
          {pendingVictory && (
            <TrialVictoryOverlay
              combat={pendingVictory.combat}
              isFinalBoss={pendingVictory.isFinalBoss}
              isSupreme={pendingVictory.isSupreme}
              carriedSweat={pendingVictory.carriedSweat}
              maxSweat={pendingVictory.maxSweat}
              onContinue={() => {
                platform.playSfx('ui_click');
                setPendingVictory(null);
              }}
            />
          )}
        </>
      );
    } else switch (runState.phase) {
      case 'MAP':
        content = (
          <DocketMapView
            runState={runState}
            roster={roster}
            muted={muted}
            onToggleMute={toggleMute}
            onOpenGuide={openGuide}
            onSelectNode={(nodeId) => applyRunAction({ type: 'SELECT_NODE', nodeId })}
            onAbandonRun={abandonRun}
            onPlaySfx={handlePlaySfx}
          />
        );
        break;

      case 'DRAFT':
        content = (
          <DraftView
            runState={runState}
            roster={roster}
            muted={muted}
            onToggleMute={toggleMute}
            onClaimRelic={() => applyRunAction({ type: 'CLAIM_DRAFT_RELIC' })}
            onClaimItem={(replaceSlotIndex) =>
              applyRunAction({
                type: 'CLAIM_DRAFT_ITEM',
                ...(replaceSlotIndex !== undefined ? { replaceSlotIndex } : {}),
              })
            }
            onSkipItem={() => applyRunAction({ type: 'SKIP_DRAFT_ITEM' })}
            onPickCard={(cardId) => applyRunAction({ type: 'PICK_DRAFT_CARD', cardId })}
            onSkip={() => applyRunAction({ type: 'SKIP_DRAFT' })}
            onPlaySfx={handlePlaySfx}
          />
        );
        break;

      case 'EVENT':
        content = (
          <EventView
            runState={runState}
            roster={roster}
            muted={muted}
            onToggleMute={toggleMute}
            onChooseOption={(optionId) => applyRunAction({ type: 'CHOOSE_EVENT_OPTION', optionId })}
            onPurgeCard={(deckIndex) => applyRunAction({ type: 'PURGE_CARD', deckIndex })}
            onUpgradeCard={(deckIndex) => applyRunAction({ type: 'UPGRADE_CARD', deckIndex })}
            onDismissResult={() => applyRunAction({ type: 'DISMISS_EVENT_RESULT' })}
            onResolveItem={(replaceSlotIndex) =>
              applyRunAction({ type: 'RESOLVE_EVENT_ITEM', replaceSlotIndex })
            }
            onSkip={() => applyRunAction({ type: 'SKIP_EVENT' })}
            onPlaySfx={handlePlaySfx}
          />
        );
        break;

      case 'INTER_ACT':
        content = shouldShowActClear(runState.phase, actClearAcknowledged) ? (
          <ActClearOverlay
            stats={computeActClearStats(runState)}
            act2Unlocked={act2Unlocked}
            onContinue={() => {
              platform.playSfx('ui_click');
              setActClearAcknowledged(true);
            }}
          />
        ) : (
          <InterActView
            runState={runState}
            roster={roster}
            muted={muted}
            onToggleMute={toggleMute}
            onPickBossRelic={(relicId) => applyRunAction({ type: 'PICK_BOSS_RELIC', relicId })}
            onSkip={() => applyRunAction({ type: 'SKIP_BOSS_RELIC' })}
          />
        );
        break;

      case 'RUN_VICTORY':
      case 'RUN_DEFEAT':
        content = (
          <RunSummaryView
            runState={runState}
            careerRecord={careerRecord}
            recordedMeta={lastRecordedMeta}
            canUseAccessCode={canUseAccessCode}
            onOpenAccessCode={() => {
              platform.playSfx('modal_open');
              setAccessModalOpen(true);
            }}
            onNewRun={startAnotherRun}
          />
        );
        break;
    }
  }

  return (
    <div data-act={session?.runState.act ?? 1}>
      {content}
      {(saveWarning || careerSaveFailed) && (
        <div className="save-notice" role="status">
          <div className="save-notice__text">
            {saveWarning && <div>{saveWarning}</div>}
            {careerSaveFailed && <div>Career progress could not be saved.</div>}
          </div>
          <button
            type="button"
            className="save-notice__close"
            aria-label="Dismiss notice"
            onClick={() => {
              setSaveWarning(null);
              setCareerSaveFailed(false);
            }}
          >
            ×
          </button>
        </div>
      )}
      {guideOpen && (
        <QuickGuideModal
          act2Unlocked={act2Unlocked}
          onClose={closeGuide}
          finalActionLabel="Got It →"
          onStepChange={() => platform.playSfx('page_turn')}
        />
      )}
      {accessModalOpen && (
        <Act2AccessModal
          onClose={() => {
            platform.playSfx('ui_click');
            setAccessModalOpen(false);
          }}
          onUnlocked={handleAct2CodeUnlocked}
        />
      )}
    </div>
  );
}
