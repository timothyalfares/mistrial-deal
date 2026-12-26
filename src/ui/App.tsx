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
import type { CombatEvent } from '../engine/state';
import { WebPlatformService } from '../services/WebPlatformService';
import type { Archetype } from '../types/cards';
import { ArchetypeSelect } from './ArchetypeSelect';
import { CombatScreen } from './CombatScreen';
import { DocketMapView } from './DocketMapView';
import { DraftView } from './DraftView';
import { EventView } from './EventView';
import { RunSummaryView } from './RunSummaryView';
import { TitleScreen } from './TitleScreen';
import { RotateDeviceOverlay } from './components/RotateDeviceOverlay';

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
        ? (obj['lastCombatEvents'] as CombatEvent[])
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
  if (runEvents.some((e) => e.type === 'RUN_ENDED' && e.outcome === 'VICTORY')) {
    platform.playSfx('victory');
    platform.triggerHaptic('heavy');
    return;
  }
  if (runEvents.some((e) => e.type === 'RUN_ENDED' && e.outcome === 'DEFEAT')) {
    platform.playSfx('defeat');
    platform.triggerHaptic('heavy');
    return;
  }
  if (combatEvents.some((e) => e.type === 'MISTRIAL_DEAL_CUT')) {
    platform.playSfx('deal');
    platform.triggerHaptic('heavy');
    return;
  }
  if (combatEvents.some((e) => e.type === 'SANCTION_ISSUED')) {
    platform.playSfx('sanction');
    platform.triggerHaptic('heavy');
    return;
  }
  if (combatEvents.some((e) => e.type === 'GOTCHA_TRIGGERED')) {
    platform.playSfx('gotcha');
    platform.triggerHaptic('medium');
    return;
  }
  if (combatEvents.some((e) => e.type === 'TOTAL_CIRCUS_TRIGGERED')) {
    platform.playSfx('circus');
    platform.triggerHaptic('medium');
    return;
  }
  if (combatEvents.some((e) => e.type === 'WITNESS_CRACKED')) {
    platform.playSfx('crack');
    platform.triggerHaptic('medium');
    return;
  }
  if (combatEvents.some((e) => e.type === 'ENEMY_ACTION_RESOLVED')) {
    platform.playSfx('gavel');
    platform.triggerHaptic('light');
    return;
  }
  if (combatEvents.some((e) => e.type === 'CARD_PLAYED')) {
    platform.playSfx('card_play');
    platform.triggerHaptic('light');
  }
}

export function App() {
  const [nextSeed, setNextSeed] = useState(101);
  const [entryScreen, setEntryScreen] = useState<'TITLE' | 'SELECT'>('TITLE');
  const [session, setSession] = useState<RunSession | null>(null);
  const [savedSession, setSavedSession] = useState<RunSession | null>(null);
  const [careerRecord, setCareerRecord] = useState<CareerRecord>(() => createEmptyCareerRecord());
  const [lastRecordedMeta, setLastRecordedMeta] = useState<RecordedRunMeta | null>(null);
  const recordedRunKeyRef = useRef<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => platform.isMuted());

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
      void platform.clearRun();
      setSavedSession(null);
      const runKey = `${seed}_${phase}_${totalTurns}`;
      if (recordedRunKeyRef.current !== runKey) {
        recordedRunKeyRef.current = runKey;
        setCareerRecord((prev) => {
          const updated = recordRunOutcome(prev, session.runState, Date.now());
          setLastRecordedMeta(updated.meta);
          void platform.saveCareer(serializeCareerRecord(updated.record));
          return updated.record;
        });
      }
    } else {
      void platform.saveRun(JSON.stringify(session));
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
    setSession((prev) => {
      if (!prev) return prev;
      const result = dispatchRun(prev.runState, action, roster);
      playFeedbackSfx(result.events, result.combatEvents);
      return {
        runState: result.state,
        lastCombatEvents: result.combatEvents,
        actionSeq: action.type === 'COMBAT_ACTION' ? prev.actionSeq + 1 : 0,
      };
    });
  }

  function openDefenderSelect() {
    platform.playSfx('card_play');
    setEntryScreen('SELECT');
  }

  function returnToTitle() {
    platform.playSfx('card_play');
    setEntryScreen('TITLE');
  }

  function abandonRun() {
    void platform.clearRun();
    setSavedSession(null);
    setSession(null);
    setEntryScreen('TITLE');
  }

  function startAnotherRun() {
    void platform.clearRun();
    setSavedSession(null);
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

    switch (runState.phase) {
      case 'MAP':
        content = (
          <DocketMapView
            runState={runState}
            roster={roster}
            muted={muted}
            onToggleMute={toggleMute}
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
      <RotateDeviceOverlay />
    </>
  );
}
