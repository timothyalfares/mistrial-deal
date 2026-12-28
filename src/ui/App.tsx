import { useEffect, useRef, useState } from 'react';
import {
  createEmptyCareerRecord,
  parseCareerRecord,
  recordRunOutcome,
  serializeCareerRecord,
  type CareerRecord,
  type RecordedRunMeta,
} from '../engine/career';
import { loadRosterData } from '../engine/dataLoader';
import { validateSavedRunState } from '../engine/saveValidation';
import type { RunAction, RunDifficulty, RunEvent, RunState } from '../engine/run';
import { createRunState, dispatchRun, getTotalTrialCount } from '../engine/run';
import type { CombatEvent, CombatState } from '../engine/state';
import { WebPlatformService } from '../services/WebPlatformService';
import type { Archetype } from '../types/cards';
import type { SfxId } from '../types/platform';
import { ArchetypeSelect } from './ArchetypeSelect';
import { CombatScreen } from './CombatScreen';
import { DocketMapView } from './DocketMapView';
import { DraftView } from './DraftView';
import { EventView } from './EventView';
import { RunSummaryView } from './RunSummaryView';
import { TitleScreen } from './TitleScreen';
import { QuickGuideModal } from './components/QuickGuideModal';
import { TrialVictoryOverlay } from './components/TrialVictoryOverlay';

const roster = loadRosterData();
const platform = new WebPlatformService();

interface RunSession {
  runState: RunState;
  lastCombatEvents: CombatEvent[];
  actionSeq: number;
}

function parseSavedSession(raw: string | null): RunSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    const validRunState = validateSavedRunState(obj['runState'], roster);
    if (!validRunState) return null;
    return {
      runState: validRunState,
      lastCombatEvents: Array.isArray(obj['lastCombatEvents'])
        ? obj['lastCombatEvents'].filter(
            (e): e is CombatEvent =>
              typeof e === 'object' &&
              e !== null &&
              typeof (e as { type?: unknown }).type === 'string',
          )
        : [],
      actionSeq:
        typeof obj['actionSeq'] === 'number' && Number.isFinite(obj['actionSeq']) && obj['actionSeq'] >= 0
          ? Math.floor(obj['actionSeq'])
          : 0,
    };
  } catch {
    return null;
  }
}

function playFeedbackSfx(runEvents: RunEvent[], combatEvents: CombatEvent[]): void {
  const queue: Array<{ id: SfxId; delaySec: number; haptic?: 'light' | 'medium' | 'heavy' }> = [];
  const push = (id: SfxId, haptic?: 'light' | 'medium' | 'heavy') => {
    if (queue.length >= 3) return;
    if (queue.some((q) => q.id === id)) return;
    const delaySec = queue.length === 0 ? 0 : queue.length === 1 ? 0.065 : 0.14;
    queue.push({ id, delaySec, ...(haptic ? { haptic } : {}) });
  };

  // Terminal / high-drama run outcomes first
  if (runEvents.some((e) => e.type === 'RUN_ENDED' && e.outcome === 'VICTORY')) {
    push('victory', 'heavy');
  } else if (runEvents.some((e) => e.type === 'RUN_ENDED' && e.outcome === 'DEFEAT')) {
    push('defeat', 'heavy');
  } else if (combatEvents.some((e) => e.type === 'TRIAL_WON')) {
    push('trial_won', 'heavy');
  } else if (combatEvents.some((e) => e.type === 'TRIAL_LOST')) {
    push('trial_lost', 'heavy');
  }

  // Run-level actions (draft, notarize, purge, relics, events)
  if (runEvents.some((e) => e.type === 'CARD_UPGRADED')) push('notarize', 'medium');
  if (runEvents.some((e) => e.type === 'CARD_PURGED')) push('purge', 'medium');
  if (runEvents.some((e) => e.type === 'CARD_DRAFTED')) push('draft_pick', 'light');
  if (runEvents.some((e) => e.type === 'RELIC_ACQUIRED')) push('relic_ping', 'light');

  // Causal combat cues (layered instead of early-returning!)
  if (combatEvents.some((e) => e.type === 'CARD_PLAYED')) push('card_play', 'light');
  if (combatEvents.some((e) => e.type === 'MEDIA_HEADLINE_ACTIVE')) push('breaking_news', 'light');
  if (combatEvents.some((e) => e.type === 'MISTRIAL_DEAL_CUT')) push('deal', 'heavy');
  if (combatEvents.some((e) => e.type === 'BOSS_TWIST_TRIGGERED')) push('boss_twist', 'heavy');
  if (combatEvents.some((e) => e.type === 'GOTCHA_TRIGGERED')) push('gotcha', 'medium');
  if (combatEvents.some((e) => e.type === 'WITNESS_CRACKED')) push('crack', 'medium');
  if (combatEvents.some((e) => e.type === 'TOTAL_CIRCUS_TRIGGERED')) push('circus', 'medium');
  if (combatEvents.some((e) => e.type === 'SANCTION_ISSUED')) push('sanction', 'heavy');
  if (combatEvents.some((e) => e.type === 'JURY_TIPPING_POINT')) push('tipping_point', 'medium');

  const enemyAction = combatEvents.find((e) => e.type === 'ENEMY_ACTION_RESOLVED');
  if (enemyAction && enemyAction.type === 'ENEMY_ACTION_RESOLVED') {
    if (enemyAction.sweatBlocked > 0 && enemyAction.sweatTaken === 0) {
      push('block', 'light');
    } else {
      push('gavel', 'light');
    }
  }

  for (const item of queue) {
    platform.playSfx(item.id, { delaySec: item.delaySec });
  }
  const strongestHaptic = queue.find((q) => q.haptic === 'heavy')?.haptic
    ?? queue.find((q) => q.haptic === 'medium')?.haptic
    ?? queue.find((q) => q.haptic === 'light')?.haptic;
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

export function App() {
  const [nextSeed, setNextSeed] = useState<number>(() => generateInitialSeed());
  const [entryScreen, setEntryScreen] = useState<'TITLE' | 'SELECT'>('TITLE');
  const [session, setSession] = useState<RunSession | null>(null);
  const [savedSession, setSavedSession] = useState<RunSession | null>(null);
  const [pendingVictory, setPendingVictory] = useState<PendingVictory | null>(null);
  const [careerRecord, setCareerRecord] = useState<CareerRecord>(() => createEmptyCareerRecord());
  const careerRecordRef = useRef<CareerRecord>(careerRecord);
  careerRecordRef.current = careerRecord;
  const [lastRecordedMeta, setLastRecordedMeta] = useState<RecordedRunMeta | null>(null);
  const recordedRunKeyRef = useRef<string | null>(null);
  const pendingSaveJsonRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const [muted, setMuted] = useState<boolean>(() => platform.isMuted());
  const [guideOpen, setGuideOpen] = useState(false);

  const openGuide = () => setGuideOpen(true);
  const closeGuide = () => {
    setGuideOpen(false);
    platform.markGuideSeen?.();
  };

  useEffect(() => {
    if (
      session?.runState.phase === 'COMBAT' &&
      session.runState.trialsWon === 0 &&
      pendingVictory === null &&
      !platform.hasSeenGuide?.()
    ) {
      setGuideOpen(true);
    }
  }, [session?.runState.phase, session?.runState.trialsWon, pendingVictory]);

  useEffect(() => {
    const flushPendingSave = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const payload = pendingSaveJsonRef.current;
      if (payload !== null) {
        pendingSaveJsonRef.current = null;
        void platform.saveRun(payload);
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
      }
    });
    void platform.loadCareer().then((raw) => {
      setCareerRecord(parseCareerRecord(raw));
    });
  }, []);

  useEffect(() => {
    if (!session) return;
    const { phase, seed, totalTurns } = session.runState;
    if (phase === 'RUN_VICTORY' || phase === 'RUN_DEFEAT') {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      pendingSaveJsonRef.current = null;
      void platform.clearRun();
      setSavedSession(null);
      const runKey = `${seed}_${phase}_${totalTurns}`;
      if (recordedRunKeyRef.current !== runKey) {
        recordedRunKeyRef.current = runKey;
        const updated = recordRunOutcome(careerRecordRef.current, session.runState, Date.now());
        careerRecordRef.current = updated.record;
        setCareerRecord(updated.record);
        setLastRecordedMeta(updated.meta);
        void platform.saveCareer(serializeCareerRecord(updated.record));
      }
    } else {
      const payload = JSON.stringify({
        runState: session.runState,
        lastCombatEvents: [],
        actionSeq: session.actionSeq,
      });
      if (phase === 'COMBAT') {
        pendingSaveJsonRef.current = payload;
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
        }
        saveTimerRef.current = window.setTimeout(() => {
          saveTimerRef.current = null;
          const latest = pendingSaveJsonRef.current;
          pendingSaveJsonRef.current = null;
          if (latest !== null) void platform.saveRun(latest);
        }, 150);
      } else {
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        pendingSaveJsonRef.current = null;
        void platform.saveRun(payload);
      }
    }
  }, [session]);

  function startNewRun(archetype: Archetype, difficulty: RunDifficulty = 'STANDARD') {
    const seed = nextSeed;
    setNextSeed((s) => s + 1);
    const created = createRunState(roster, { seed, archetype, difficulty });
    const nextSession: RunSession = {
      runState: created.state,
      lastCombatEvents: created.combatEvents,
      actionSeq: 0,
    };
    setSavedSession(null);
    setPendingVictory(null);
    setLastRecordedMeta(null);
    recordedRunKeyRef.current = null;
    setSession(nextSession);
    platform.playSfx('gavel');
  }

  function resumeSavedRun() {
    if (!savedSession) return;
    setSession(savedSession);
    setSavedSession(null);
    platform.playSfx('gavel');
  }

  function discardSave() {
    void platform.clearRun();
    setSavedSession(null);
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    platform.setMuted(next);
  }

  function applyRunAction(action: RunAction) {
    if (!session) return;
    const prev = session;
    const result = dispatchRun(prev.runState, action, roster);
    // Fire SFX outside state updater so React StrictMode never double-triggers audio!
    playFeedbackSfx(result.events, result.combatEvents);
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
    void platform.clearRun();
    setSavedSession(null);
    setPendingVictory(null);
    setSession(null);
    setEntryScreen('TITLE');
  }

  function startAnotherRun() {
    void platform.clearRun();
    setSavedSession(null);
    setPendingVictory(null);
    setSession(null);
    setEntryScreen('SELECT');
  }

  let content = null;

  if (session === null) {
    const savedLabel = savedSession
      ? `${savedSession.runState.archetype.replace('_', ' ')} · Trial ${savedSession.runState.trialsWon + 1}/${getTotalTrialCount(savedSession.runState)} · Seed #${savedSession.runState.seed}`
      : null;

    if (entryScreen === 'TITLE') {
      content = (
        <TitleScreen
          savedRunLabel={savedLabel}
          careerRecord={careerRecord}
          muted={muted}
          onToggleMute={toggleMute}
          onStartSelect={openDefenderSelect}
          onResumeRun={resumeSavedRun}
        />
      );
    } else {
      content = (
        <ArchetypeSelect
          roster={roster}
          careerRecord={careerRecord}
          savedRunLabel={savedLabel}
          muted={muted}
          onToggleMute={toggleMute}
          onBack={returnToTitle}
          onResumeRun={resumeSavedRun}
          onDiscardSave={discardSave}
          onSelectArchetype={startNewRun}
        />
      );
    }
  } else {
    const { runState, lastCombatEvents, actionSeq } = session;

    if (pendingVictory) {
      content = (
        <>
          <CombatScreen
            externalCombat={{
              state: pendingVictory.combat,
              events: pendingVictory.events,
              actionSeq: pendingVictory.actionSeq,
              runLabel: `${runState.difficulty === 'SUPREME' ? 'SUPREME · ' : ''}${runState.archetype.replace('_', ' ')} · Trial ${runState.trialsWon}/${getTotalTrialCount(runState)}`,
              muted,
              onToggleMute: toggleMute,
              onPlayCard: () => {},
              onCutMistrialDeal: () => {},
              onEndTurn: () => {},
              onAbandonRun: abandonRun,
            }}
          />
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
          />
        );
        break;

      case 'COMBAT': {
        const activeCombat = runState.activeCombat;
        if (activeCombat) {
          content = (
            <CombatScreen
              externalCombat={{
                state: activeCombat,
                events: lastCombatEvents,
                actionSeq,
                runLabel: `${runState.difficulty === 'SUPREME' ? 'SUPREME · ' : ''}${runState.archetype.replace('_', ' ')} · Trial ${runState.trialsWon + 1}/${getTotalTrialCount(runState)}`,
                muted,
                onToggleMute: toggleMute,
                onOpenGuide: openGuide,
                onPlayCard: (handIndex) =>
                  applyRunAction({ type: 'COMBAT_ACTION', action: { type: 'PLAY_CARD', handIndex } }),
                onCutMistrialDeal: () =>
                  applyRunAction({ type: 'COMBAT_ACTION', action: { type: 'CUT_MISTRIAL_DEAL' } }),
                onEndTurn: () =>
                  applyRunAction({ type: 'COMBAT_ACTION', action: { type: 'END_TURN' } }),
                onAbandonRun: abandonRun,
              }}
            />
          );
        }
        break;
      }

      case 'DRAFT':
        content = (
          <DraftView
            runState={runState}
            roster={roster}
            muted={muted}
            onToggleMute={toggleMute}
            onClaimRelic={() => applyRunAction({ type: 'CLAIM_DRAFT_RELIC' })}
            onPickCard={(cardId) => applyRunAction({ type: 'PICK_DRAFT_CARD', cardId })}
            onSkip={() => applyRunAction({ type: 'SKIP_DRAFT' })}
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
            onSkip={() => applyRunAction({ type: 'SKIP_EVENT' })}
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
            onNewRun={startAnotherRun}
          />
        );
        break;
    }
  }

  return (
    <>
      {content}
      {guideOpen && <QuickGuideModal onClose={closeGuide} finalActionLabel="Got It →" />}
    </>
  );
}
