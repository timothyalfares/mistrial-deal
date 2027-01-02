import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnyCardDefinition, RosterData } from '../../../engine/dataLoader';
import { getInstanceCardDef } from '../../../engine/dataLoader';
import { getEffectiveCardCost } from '../../../engine/relics';
import type { CombatEvent, CombatState } from '../../../engine/state';
import type { Archetype } from '../../../types/cards';
import type { EnemyIntent } from '../../../types/trials';

export type TutorialStepId =
  | 'CORE_PLAY_CARD'
  | 'CORE_BLOCK'
  | 'CORE_END_TURN'
  | 'ARCH_INVESTIGATOR'
  | 'ARCH_SHOWMAN'
  | 'ARCH_STONEWALL'
  | 'ARCH_CHAOS';

export type TutorialTarget =
  | 'JURY'
  | 'INTENT'
  | 'END_TURN'
  | 'EVIDENCE'
  | 'DRAMA'
  | 'BLOCK'
  | 'CONTEMPT';

export interface InlineTutorialStep {
  id: TutorialStepId;
  layer: 'CORE' | 'ARCHETYPE';
  kicker: string;
  title: string;
  body: string;
  target: TutorialTarget;
  highlightCardIndex: number | null;
  stepIndex?: number;
  stepCount?: number;
  dismissLabel: 'Skip' | 'Got it';
}

export interface ResolveInlineTutorialInput {
  state: CombatState;
  roster: RosterData;
  nextIntent: EnemyIntent | undefined;
  showCoreTutorial: boolean;
  showArchetypeTip: boolean;
}

interface PlayableEntry {
  index: number;
  card: AnyCardDefinition;
}

function getPlayableHandEntries(state: CombatState, roster: RosterData): PlayableEntry[] {
  const entries: PlayableEntry[] = [];
  for (let i = 0; i < state.hand.length; i++) {
    const inst = state.hand[i]!;
    const card = getInstanceCardDef(roster, inst);
    if (getEffectiveCardCost(state, card, inst) <= state.energy) {
      entries.push({ index: i, card });
    }
  }
  return entries;
}

function pickCardIndex(
  entries: PlayableEntry[],
  predicate: (card: AnyCardDefinition) => boolean,
): number | null {
  return entries.find((e) => predicate(e.card))?.index ?? null;
}

function resolveArchetypeStep(
  state: CombatState,
  playable: PlayableEntry[],
): InlineTutorialStep {
  switch (state.archetype) {
    case 'INVESTIGATOR': {
      const gotchaIdx = pickCardIndex(
        playable,
        (c) => 'isGotchaPayoff' in c && c.isGotchaPayoff === true,
      );
      if (gotchaIdx !== null && state.evidenceStacks > 0) {
        const card = playable.find((e) => e.index === gotchaIdx)!.card;
        return {
          id: 'ARCH_INVESTIGATOR',
          layer: 'ARCHETYPE',
          kicker: 'Investigator Tip',
          title: 'Cash In Your Evidence!',
          body: `You have ${state.evidenceStacks} Evidence — play ${card.name} for burst Jury.`,
          target: 'EVIDENCE',
          highlightCardIndex: gotchaIdx,
          dismissLabel: 'Got it',
        };
      }
      const evIdx = pickCardIndex(playable, (c) => (c.effects.evidence ?? 0) > 0);
      return {
        id: 'ARCH_INVESTIGATOR',
        layer: 'ARCHETYPE',
        kicker: 'Investigator Tip',
        title: 'Stack Evidence → GOTCHA!',
        body: 'Play cards that add Evidence, then cash it all in with a GOTCHA! card for burst Jury.',
        target: 'EVIDENCE',
        highlightCardIndex: evIdx,
        dismissLabel: 'Got it',
      };
    }

    case 'SHOWMAN': {
      if (state.drama >= 100) {
        const cashOutIdx = pickCardIndex(playable, (c) => c.effects.cashOutDrama === true);
        return {
          id: 'ARCH_SHOWMAN',
          layer: 'ARCHETYPE',
          kicker: 'Showman Tip',
          title: 'TOTAL CIRCUS! (×1.5)',
          body:
            cashOutIdx !== null
              ? 'At 100 Drama, Jury and Sweat are ×1.5 — play Take a Bow to clear Drama before the hit!'
              : 'At 100 Drama, Jury and incoming Sweat are ×1.5! Watch your Block or clear Drama.',
          target: 'DRAMA',
          highlightCardIndex: cashOutIdx,
          dismissLabel: 'Got it',
        };
      }
      const dramaIdx = pickCardIndex(playable, (c) => (c.effects.drama ?? 0) > 0);
      return {
        id: 'ARCH_SHOWMAN',
        layer: 'ARCHETYPE',
        kicker: 'Showman Tip',
        title: 'Build Drama, Then Cash Out',
        body: 'Drama boosts Showman Jury. Hit 100 for ×1.5 Jury & Sweat, or clear it with Take a Bow.',
        target: 'DRAMA',
        highlightCardIndex: dramaIdx,
        dismissLabel: 'Got it',
      };
    }

    case 'STONEWALL': {
      const stareIdx = pickCardIndex(
        playable,
        (c) => (c.effects.juryFromBlockRatio ?? 0) > 0,
      );
      if (stareIdx !== null && state.block > 0) {
        const card = playable.find((e) => e.index === stareIdx)!.card;
        return {
          id: 'ARCH_STONEWALL',
          layer: 'ARCHETYPE',
          kicker: 'Stonewall Tip',
          title: 'Turn Block Into Jury!',
          body: `You have ${state.block} Block — play ${card.name} to convert your Block straight into Jury.`,
          target: 'BLOCK',
          highlightCardIndex: stareIdx,
          dismissLabel: 'Got it',
        };
      }
      const blockIdx = pickCardIndex(playable, (c) => (c.effects.block ?? 0) > 0);
      return {
        id: 'ARCH_STONEWALL',
        layer: 'ARCHETYPE',
        kicker: 'Stonewall Tip',
        title: 'Stack Block → Score Jury',
        body: 'Build Block to absorb Sweat, then play Stonewall Stare to turn Block into Jury.',
        target: 'BLOCK',
        highlightCardIndex: blockIdx,
        dismissLabel: 'Got it',
      };
    }

    case 'CHAOS_GREMLIN': {
      const weaponizeIdx = pickCardIndex(
        playable,
        (c) => (c.effects.juryPerSanction ?? 0) > 0,
      );
      if (state.sanctionsCount > 0 && weaponizeIdx !== null) {
        const card = playable.find((e) => e.index === weaponizeIdx)!.card;
        return {
          id: 'ARCH_CHAOS',
          layer: 'ARCHETYPE',
          kicker: 'Chaos Gremlin Tip',
          title: 'Weaponize Your Sanctions!',
          body: `You have ${state.sanctionsCount} Sanction${state.sanctionsCount > 1 ? 's' : ''} — play ${card.name} for scaled Jury.`,
          target: 'CONTEMPT',
          highlightCardIndex: weaponizeIdx,
          dismissLabel: 'Got it',
        };
      }
      const contemptIdx = pickCardIndex(playable, (c) => (c.effects.contempt ?? 0) > 0);
      return {
        id: 'ARCH_CHAOS',
        layer: 'ARCHETYPE',
        kicker: 'Chaos Gremlin Tip',
        title: 'Push Contempt to 100!',
        body: 'Hit 100 Contempt for a Sanction — Shredded Receipt replays that card free and powers up your deck.',
        target: 'CONTEMPT',
        highlightCardIndex: contemptIdx,
        dismissLabel: 'Got it',
      };
    }
  }
}

/**
 * Pure, deterministic step resolver for the inline combat tutorial.
 *
 * Layer A (Core Basics): 3 quick steps on Turn 1 of the player's very first run
 *   (Play a card -> Block incoming Sweat -> End Turn).
 * Layer B (Archetype Tip): 1 tailored live tip the first time the player tries each defender
 *   (Turn 2 of first run, or Turn 1 when trying a new defender later).
 */
export function resolveInlineTutorialStep({
  state,
  roster,
  nextIntent,
  showCoreTutorial,
  showArchetypeTip,
}: ResolveInlineTutorialInput): InlineTutorialStep | null {
  if (state.phase !== 'PLAYER_TURN') return null;
  if (!showCoreTutorial && !showArchetypeTip) return null;

  const playable = getPlayableHandEntries(state, roster);

  // Layer A: Core Combat Onboarding (Turn 1 only)
  if (showCoreTutorial && state.turn === 1) {
    if (state.cardsPlayedThisTurn === 0 && playable.length > 0) {
      const openerIdx =
        pickCardIndex(playable, (c) => (c.effects.jury ?? 0) > 0) ?? playable[0]!.index;
      return {
        id: 'CORE_PLAY_CARD',
        layer: 'CORE',
        kicker: 'Basics · 1 of 3',
        title: 'Win Over the Jury',
        body: `Fill the Jury bar to ${state.targetJuryScore} to win. Tap or drag a card to play it.`,
        target: 'JURY',
        highlightCardIndex: openerIdx,
        stepIndex: 1,
        stepCount: 3,
        dismissLabel: 'Skip',
      };
    }

    const incomingSweat = nextIntent?.sweat ?? 0;
    const blockCardIdx = pickCardIndex(playable, (c) => (c.effects.block ?? 0) > 0);
    if (incomingSweat > 0 && state.block < incomingSweat && blockCardIdx !== null) {
      return {
        id: 'CORE_BLOCK',
        layer: 'CORE',
        kicker: 'Basics · 2 of 3',
        title: 'Block Incoming Sweat',
        body: `The witness swings for ${incomingSweat} Sweat at turn end — play a Block card to shield yourself.`,
        target: 'INTENT',
        highlightCardIndex: blockCardIdx,
        stepIndex: 2,
        stepCount: 3,
        dismissLabel: 'Skip',
      };
    }

    if (playable.length === 0) {
      return {
        id: 'CORE_END_TURN',
        layer: 'CORE',
        kicker: 'Basics · 3 of 3',
        title: 'End Your Turn',
        body: 'Out of Energy — hit End Turn to face the witness and draw 4 fresh cards.',
        target: 'END_TURN',
        highlightCardIndex: null,
        stepIndex: 3,
        stepCount: 3,
        dismissLabel: 'Skip',
      };
    }

    return {
      id: 'CORE_PLAY_CARD',
      layer: 'CORE',
      kicker: 'Basics · 2 of 3',
      title: 'Spend Your Energy',
      body: `You still have ${state.energy} Energy — play another card, then hit End Turn.`,
      target: 'JURY',
      highlightCardIndex: playable[0]!.index,
      stepIndex: 2,
      stepCount: 3,
      dismissLabel: 'Skip',
    };
  }

  // Layer B: Per-Archetype Live Tip (Turn 2 on first-ever run, or Turn 1 for a new defender)
  if (showArchetypeTip) {
    return resolveArchetypeStep(state, playable);
  }

  return null;
}

export function didTriggerArchetypePayoff(
  archetype: Archetype,
  events: CombatEvent[],
): boolean {
  switch (archetype) {
    case 'INVESTIGATOR':
      return events.some((e) => e.type === 'GOTCHA_TRIGGERED');
    case 'SHOWMAN':
      return events.some((e) => e.type === 'TOTAL_CIRCUS_TRIGGERED');
    case 'STONEWALL':
      return events.some((e) => e.type === 'CARD_PLAYED' && e.cardId === 'sto_09');
    case 'CHAOS_GREMLIN':
      return events.some((e) => e.type === 'SANCTION_ISSUED');
  }
}

export interface InlineTutorialConfig {
  showCoreTutorial: boolean;
  showArchetypeTip: boolean;
  onCompleteCoreTutorial: () => void;
  onCompleteArchetypeTip: (archetype: Archetype) => void;
}

export function useInlineTutorial(
  state: CombatState,
  events: CombatEvent[],
  actionSeq: number,
  roster: RosterData,
  nextIntent: EnemyIntent | undefined,
  config?: InlineTutorialConfig,
): {
  step: InlineTutorialStep | null;
  dismissStep: () => void;
} {
  const [archCardsPlayedWhileVisible, setArchCardsPlayedWhileVisible] = useState(0);
  const lastActionSeqRef = useRef(actionSeq);
  const coreCompletedRef = useRef(false);
  const archCompletedRef = useRef(false);

  // Reset local counters when starting a fresh trial or switching archetypes
  useEffect(() => {
    setArchCardsPlayedWhileVisible(0);
    coreCompletedRef.current = false;
    archCompletedRef.current = false;
  }, [state.trialId, state.archetype]);

  const showCore = Boolean(config?.showCoreTutorial);
  const showArch = Boolean(config?.showArchetypeTip);

  // Auto-complete Core Onboarding as soon as the player reaches Turn 2
  useEffect(() => {
    if (showCore && state.turn >= 2 && !coreCompletedRef.current) {
      coreCompletedRef.current = true;
      config?.onCompleteCoreTutorial();
    }
  }, [showCore, state.turn, config]);

  const step = useMemo(
    () =>
      resolveInlineTutorialStep({
        state,
        roster,
        nextIntent,
        showCoreTutorial: showCore,
        showArchetypeTip: showArch,
      }),
    [state, roster, nextIntent, showCore, showArch],
  );

  // Auto-complete Archetype Tip once the player triggers the signature mechanic
  // or plays 2 cards while the archetype tip is active
  useEffect(() => {
    if (actionSeq === lastActionSeqRef.current) return;
    lastActionSeqRef.current = actionSeq;
    if (!showArch || archCompletedRef.current) return;
    if (showCore && state.turn < 2) return;

    const playedCard = events.some((e) => e.type === 'CARD_PLAYED');
    if (!playedCard) return;

    if (didTriggerArchetypePayoff(state.archetype, events)) {
      archCompletedRef.current = true;
      config?.onCompleteArchetypeTip(state.archetype);
      return;
    }

    setArchCardsPlayedWhileVisible((prev) => {
      const next = prev + 1;
      if (next >= 2 && !archCompletedRef.current) {
        archCompletedRef.current = true;
        config?.onCompleteArchetypeTip(state.archetype);
      }
      return next;
    });
  }, [actionSeq, events, showArch, showCore, state.turn, state.archetype, config]);

  // Also clear archetype tip once the trial ends so it doesn't leak if completed on victory
  useEffect(() => {
    if (
      archCardsPlayedWhileVisible > 0 &&
      state.phase === 'VICTORY' &&
      showArch &&
      !archCompletedRef.current
    ) {
      archCompletedRef.current = true;
      config?.onCompleteArchetypeTip(state.archetype);
    }
  }, [archCardsPlayedWhileVisible, state.phase, showArch, state.archetype, config]);

  const dismissStep = () => {
    if (!step || !config) return;
    if (step.layer === 'CORE') {
      coreCompletedRef.current = true;
      config.onCompleteCoreTutorial();
    } else {
      archCompletedRef.current = true;
      config.onCompleteArchetypeTip(state.archetype);
    }
  };

  return { step, dismissStep };
}
