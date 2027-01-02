import type { Archetype, CardInstance, PrecedentId } from '../types/cards';
import type { RelicId } from '../types/relics';
import {
  JUROR_SEAT_THRESHOLDS,
  type BossTwistId,
  type EnemyIntent,
  type JudgeRuleId,
  type JurorSeatState,
  type JurorTypeId,
  type JuryProfileId,
  type MediaHeadlineId,
  type WitnessTraitId,
} from '../types/trials';
import type { RosterData } from './dataLoader';
import { getStarterDeckNeutralPool, getTrialById } from './dataLoader';
import { shuffle } from './rng';

export type DramaTier = 'ORDERLY' | 'HEATED' | 'UNHINGED' | 'EXPLOSIVE' | 'TOTAL_CIRCUS';

export type CombatPhase = 'PLAYER_TURN' | 'ENEMY_TURN' | 'VICTORY' | 'DEFEAT';

export interface ActivePrecedent {
  id: PrecedentId;
  cardId: string;
  amount: number;
  secondaryAmount?: number;
}

export interface CombatState {
  seed: number;
  rngState: number;
  nextInstanceSeq: number;
  trialId: string;
  archetype: Archetype;
  turn: number;
  phase: CombatPhase;

  energy: number;
  maxEnergy: number;
  nextTurnEnergyPenalty?: number;
  sweat: number;
  maxSweat: number;
  block: number;
  retainBlockCapThisTurn?: number;
  retainAllBlockThisTurn?: boolean;
  drama: number;
  contempt: number;
  sanctionsCount: number;
  addedCursesCount: number;
  nextTurnDrawPenalty: number;
  pendingRedactions: number;
  activePrecedents: ActivePrecedent[];
  itemSlots: string[];
  maxItemSlots: number;
  bossPhase: 1 | 2;
  phase2Intents: EnemyIntent[];
  witnessCrackedThisTrial: boolean;
  precedentPlayedThisTrial: boolean;
  precedentCourtTriggered: boolean;

  juryScore: number;
  targetJuryScore: number;
  witnessCredibility: number;
  maxWitnessCredibility: number;
  witnessBroken: boolean;
  intentIndex: number;

  evidenceStacks: number;
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  relicIds: string[];
  triggeredRelicsThisTrial: string[];
  triggeredRelicsThisTurn: string[];
  judgeName: string | null;
  judgeRuleId: JudgeRuleId | null;
  judgeRuleSummary: string | null;
  juryProfileId: JuryProfileId | null;
  juryProfileName: string | null;
  juryProfileSummary: string | null;
  jurorSeats: JurorSeatState[];
  juryTippingPointTriggered: boolean;
  witnessTraitId: WitnessTraitId | null;
  secondWitnessTraitId: WitnessTraitId | null;
  witnessTraitName: string | null;
  witnessTraitSummary: string | null;
  witnessHitsThisTurn: number;
  witnessId: string | null;
  witnessName: string | null;
  witnessPortrait: string | null;
  witnessQuote: string | null;
  caseTitle: string | null;
  prosecutorName: string | null;
  witnessIntents: EnemyIntent[];
  bossTwistId: BossTwistId | null;
  bossTwistName: string | null;
  bossTwistSummary: string | null;
  bossTwistTriggered: boolean;
  bossTwist2Id: BossTwistId | null;
  bossTwist2Name: string | null;
  bossTwist2Summary: string | null;
  bossTwist2Triggered: boolean;
  mediaHeadlineId: MediaHeadlineId | null;
  mediaHeadlineText: string | null;
  mediaHeadlineSummary: string | null;
  mediaHeadlineStatTag: string | null;
  mediaFirstCardBonusJury: number;
  cardsPlayedThisTurn: number;
  lastPlayedCardType: string | null;
  mistrialDealUsed: boolean;
  activeLog: string[];
}

export type CombatEvent =
  | { type: 'TURN_STARTED'; turn: number; drawnCount: number }
  | { type: 'CARD_PLAYED'; instanceId: string; cardId: string; costPaid: number }
  | { type: 'GOTCHA_TRIGGERED'; cardId: string; consumedEvidence: number; bonusJury: number }
  | { type: 'TOTAL_CIRCUS_TRIGGERED'; drama: number }
  | { type: 'SANCTION_ISSUED'; sanctionsCount: number; sanctionInstanceId: string }
  | { type: 'WITNESS_CRACKED'; bonusJury: number }
  | { type: 'WITNESS_RECOVERED'; witnessCredibility: number }
  | { type: 'RELIC_TRIGGERED'; relicId: RelicId; detail: string }
  | { type: 'UNPLAYED_SANCTION_STING'; cardId: string; sweatTaken: number }
  | {
      type: 'ENEMY_ACTION_RESOLVED';
      intentName: string;
      sweatBlocked: number;
      sweatTaken: number;
      dramaDelta: number;
      contemptDelta: number;
    }
  | { type: 'MISTRIAL_DEAL_CUT'; sweatSaved: number; newTargetJuryScore: number }
  | { type: 'JUDGE_RULE_TRIGGERED'; ruleId: JudgeRuleId; detail: string }
  | { type: 'JURY_PROFILE_TRIGGERED'; profileId: JuryProfileId; detail: string }
  | { type: 'JUROR_FLIPPED'; seatIndex: number; jurorId: JurorTypeId; name: string; detail: string }
  | { type: 'JURY_TIPPING_POINT'; sweatHealed: number }
  | { type: 'WITNESS_TRAIT_TRIGGERED'; traitId: WitnessTraitId; detail: string }
  | { type: 'BOSS_TWIST_TRIGGERED'; twistId: BossTwistId; name: string; detail: string }
  | { type: 'BOSS_PHASE_SHIFTED'; phase: 2; label: string }
  | { type: 'PRECEDENT_ESTABLISHED'; precedentId: PrecedentId; cardId: string; amount: number }
  | { type: 'PRECEDENT_TRIGGERED'; precedentId: PrecedentId; detail: string }
  | { type: 'ITEM_USED'; itemId: string; slotIndex: number; detail: string }
  | { type: 'CARDS_REDACTED'; count: number }
  | { type: 'CURSE_ADDED'; cardId: string; instanceId: string }
  | {
      type: 'MEDIA_HEADLINE_ACTIVE';
      headlineId: MediaHeadlineId;
      headlineText: string;
      summary: string;
      statTag: string;
    }
  | { type: 'TRIAL_WON'; juryScore: number; turn: number }
  | { type: 'TRIAL_LOST'; sweat: number; turn: number };

export type CombatAction =
  | { type: 'PLAY_CARD'; handIndex: number }
  | { type: 'USE_ITEM'; slotIndex: number }
  | { type: 'CUT_MISTRIAL_DEAL' }
  | { type: 'END_TURN' };

export interface DispatchResult {
  state: CombatState;
  events: CombatEvent[];
}

export function getDramaTier(drama: number): DramaTier {
  if (drama >= 100) return 'TOTAL_CIRCUS';
  if (drama >= 75) return 'EXPLOSIVE';
  if (drama >= 50) return 'UNHINGED';
  if (drama >= 25) return 'HEATED';
  return 'ORDERLY';
}

export const CLOSING_ARGUMENTS_START_TURN = 8;
export const CLOSING_ARGUMENTS_SWEAT_PER_TURN = 3;

export function hasWitnessTrait(
  state: Pick<CombatState, 'witnessTraitId' | 'secondWitnessTraitId'>,
  traitId: WitnessTraitId,
): boolean {
  return state.witnessTraitId === traitId || state.secondWitnessTraitId === traitId;
}

export function getClosingArgumentsSweatBonus(turn: number): number {
  return turn >= CLOSING_ARGUMENTS_START_TURN
    ? (turn - (CLOSING_ARGUMENTS_START_TURN - 1)) * CLOSING_ARGUMENTS_SWEAT_PER_TURN
    : 0;
}

export function getShowmanTierBonus(drama: number): number {
  const tier = getDramaTier(drama);
  switch (tier) {
    case 'ORDERLY':
      return 0;
    case 'HEATED':
      return 1;
    case 'UNHINGED':
      return 2;
    case 'EXPLOSIVE':
    case 'TOTAL_CIRCUS':
      return 3;
  }
}

export function hasRelic(state: CombatState, relicId: RelicId): boolean {
  return state.relicIds.includes(relicId);
}

export interface CreateCombatOptions {
  seed: number;
  archetype: Archetype;
  trialId: string;
  deckCardIds?: string[];
  upgradedDeckIndices?: number[];
  relicIds?: string[];
  itemSlots?: string[];
  maxItemSlots?: number;
  maxSweat?: number;
  startingSweat?: number;
  maxEnergy?: number;
  judgeName?: string;
  judgeRuleId?: JudgeRuleId | null;
  judgeRuleSummary?: string;
  juryProfileId?: JuryProfileId | null;
  juryProfileName?: string;
  juryProfileSummary?: string;
  juryTargetMultiplier?: number;
  jurorSeatIds?: JurorTypeId[];
  witnessTraitId?: WitnessTraitId | null;
  secondWitnessTraitId?: WitnessTraitId | null;
  witnessTraitName?: string;
  witnessTraitSummary?: string;
  witnessMaxMultiplier?: number;
  extraStartingDrama?: number;
  witnessId?: string;
  bossTwistId?: BossTwistId | null;
  bossTwist2Id?: BossTwistId | null;
  mediaHeadlineId?: MediaHeadlineId | null;
  mediaHeadlineText?: string;
}

export function drawCardsPure(
  state: CombatState,
  count: number,
): CombatState {
  if (count <= 0) return state;

  let rngState = state.rngState;
  let drawPile = [...state.drawPile];
  let discardPile = [...state.discardPile];
  const hand = [...state.hand];

  for (let i = 0; i < count; i++) {
    if (drawPile.length === 0) {
      if (discardPile.length === 0) break;
      const previousOrder = discardPile.map((c) => c.cardId);
      const distinctCount = new Set(previousOrder).size;
      let reshuffled = shuffle(discardPile, rngState);
      rngState = reshuffled.nextState;

      // Avoid deterministically re-dealing the exact same sequence (forward or reversed)
      // when reshuffling a non-trivial discard pile.
      if (discardPile.length >= 3 && distinctCount >= 2) {
        const matchesPreviousTop = (candidate: CardInstance[]): boolean => {
          const popped = candidate.slice(-Math.min(4, candidate.length)).reverse().map((c) => c.cardId);
          const sameAsHead = popped.every((id, idx) => id === previousOrder[idx]);
          const sameAsTail = popped.every(
            (id, idx) => id === previousOrder[previousOrder.length - 1 - idx],
          );
          return sameAsHead || sameAsTail;
        };
        let attempts = 0;
        while (attempts < 3 && matchesPreviousTop(reshuffled.value)) {
          reshuffled = shuffle(discardPile, rngState);
          rngState = reshuffled.nextState;
          attempts++;
        }
      }

      drawPile = reshuffled.value;
      discardPile = [];
    }
    const card = drawPile.pop();
    if (card !== undefined) {
      hand.push(card);
    }
  }

  return {
    ...state,
    rngState,
    drawPile,
    discardPile,
    hand,
  };
}

export function createCombatState(
  roster: RosterData,
  options: CreateCombatOptions,
): DispatchResult {
  const trial = getTrialById(roster, options.trialId);
  const starter = roster.starterDecks[options.archetype];
  let seedCursor = options.seed >>> 0;
  let deckCardIds = options.deckCardIds;
  if (!deckCardIds) {
    const count = starter.randomNeutralCommons ?? 0;
    if (count > 0) {
      const pool = getStarterDeckNeutralPool(roster, options.archetype);
      const rolled = shuffle(pool, seedCursor);
      seedCursor = rolled.nextState;
      deckCardIds = [...starter.cardIds, ...rolled.value.slice(0, count).map((c) => c.id)];
    } else {
      deckCardIds = starter.cardIds;
    }
  }
  const relicIds = options.relicIds ?? [starter.startingRelicId];

  const events: CombatEvent[] = [];
  const activeLog: string[] = [];

  let maxSweat = options.maxSweat ?? 50;
  let maxEnergy = options.maxEnergy ?? 3;
  let evidenceStacks = 0;
  let drama = 0;
  let block = 0;
  let startingContempt = 0;
  let startingJury = 0;
  let initialSweat = Math.max(0, Math.min(maxSweat - 1, options.startingSweat ?? 0));
  let maxItemSlots = options.maxItemSlots ?? 2;
  const triggeredRelicsThisTrial: string[] = [];
  const triggeredRelicsThisTurn: string[] = [];

  // Trial-start relics
  if (relicIds.includes('rel_20')) {
    maxSweat += 5;
    events.push({ type: 'RELIC_TRIGGERED', relicId: 'rel_20', detail: '+5 Max Sweat capacity' });
  }
  if (relicIds.includes('rel_21')) {
    block += 5;
    events.push({ type: 'RELIC_TRIGGERED', relicId: 'rel_21', detail: '+5 starting Block' });
  }
  if (relicIds.includes('rel_24')) {
    maxItemSlots = Math.max(maxItemSlots, 3);
  }
  if (relicIds.includes('rel_boss_01')) {
    maxEnergy += 1;
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_boss_01',
      detail: '+1 Max Energy (2 direct Sweat/turn)',
    });
  }
  if (relicIds.includes('rel_boss_03')) {
    maxSweat = Math.max(15, maxSweat - 5);
    initialSweat = Math.min(initialSweat, maxSweat - 1);
  }
  if (relicIds.includes('rel_boss_04')) {
    startingJury += 10;
    initialSweat = Math.max(0, initialSweat - 4);
    startingContempt = Math.min(99, startingContempt + 25);
    events.push({
      type: 'RELIC_TRIGGERED',
      relicId: 'rel_boss_04',
      detail: '+10 starting Jury, cooled 4 Sweat (+25 Contempt)',
    });
  }
  if (relicIds.includes('rel_01')) {
    evidenceStacks += 2;
    events.push({ type: 'RELIC_TRIGGERED', relicId: 'rel_01', detail: '+2 starting Evidence' });
  }
  if (relicIds.includes('rel_10')) {
    drama = Math.min(100, drama + 25);
    events.push({ type: 'RELIC_TRIGGERED', relicId: 'rel_10', detail: '+25 starting Drama' });
  }
  if (relicIds.includes('rel_12')) {
    block += 3;
    events.push({ type: 'RELIC_TRIGGERED', relicId: 'rel_12', detail: '+3 starting Block' });
  }
  const judgeRuleId =
    options.judgeRuleId !== undefined ? options.judgeRuleId : (trial.judgeRuleId ?? null);
  const judgeName = options.judgeName ?? trial.judgeName ?? null;
  const judgeRuleSummary = options.judgeRuleSummary ?? trial.judgeRuleSummary ?? null;
  if (judgeRuleId === 'CIRCUS_BENCH') {
    drama = Math.max(drama, 40);
    events.push({
      type: 'JUDGE_RULE_TRIGGERED',
      ruleId: 'CIRCUS_BENCH',
      detail: `${judgeName ?? 'The Bench'} opens court at 40 Drama!`,
    });
  }
  if (options.extraStartingDrama && options.extraStartingDrama > 0) {
    drama = Math.min(100, drama + options.extraStartingDrama);
  }

  const juryProfileDef =
    options.juryProfileId !== undefined && options.juryProfileId !== null
      ? roster.juryProfiles.find((p) => p.id === options.juryProfileId)
      : undefined;
  const mediaHeadlineDef =
    options.mediaHeadlineId !== undefined && options.mediaHeadlineId !== null
      ? roster.mediaHeadlines.find((h) => h.id === options.mediaHeadlineId)
      : undefined;
  const mediaHeadlineId = mediaHeadlineDef?.id ?? null;
  const mediaHeadlineText =
    options.mediaHeadlineText ?? mediaHeadlineDef?.headlines[0] ?? null;
  const mediaHeadlineSummary = mediaHeadlineDef?.summary ?? null;
  const mediaHeadlineStatTag = mediaHeadlineDef?.statTag ?? null;
  const mediaFirstCardBonusJury = mediaHeadlineDef?.firstCardBonusJury ?? 0;

  let startingEnergy = maxEnergy;
  if (mediaHeadlineDef) {
    if (mediaHeadlineDef.startingDrama) {
      drama = Math.min(100, drama + mediaHeadlineDef.startingDrama);
    }
    if (mediaHeadlineDef.startingContempt) {
      startingContempt = Math.min(99, startingContempt + mediaHeadlineDef.startingContempt);
    }
    if (mediaHeadlineDef.startingEvidence) {
      evidenceStacks += mediaHeadlineDef.startingEvidence;
    }
    if (mediaHeadlineDef.startingJury) {
      startingJury += mediaHeadlineDef.startingJury;
    }
    if (mediaHeadlineDef.turn1BonusEnergy) {
      startingEnergy += mediaHeadlineDef.turn1BonusEnergy;
    }
    if (mediaHeadlineText) {
      events.push({
        type: 'MEDIA_HEADLINE_ACTIVE',
        headlineId: mediaHeadlineDef.id,
        headlineText: mediaHeadlineText,
        summary: mediaHeadlineDef.summary,
        statTag: mediaHeadlineDef.statTag,
      });
    }
  }

  const juryProfileId = options.juryProfileId ?? null;
  const juryProfileName = options.juryProfileName ?? juryProfileDef?.name ?? null;
  const juryProfileSummary = options.juryProfileSummary ?? juryProfileDef?.summary ?? null;
  const targetMultiplier =
    (options.juryTargetMultiplier ?? juryProfileDef?.targetJuryMultiplier ?? 1) *
    (mediaHeadlineDef?.targetJuryMultiplier ?? 1);
  const targetJuryScore =
    Math.round(trial.targetJuryScore * targetMultiplier) +
    (relicIds.includes('rel_boss_05') ? 10 : 0);

  const jurorSeats: JurorSeatState[] = [];
  if (options.jurorSeatIds && options.jurorSeatIds.length > 0) {
    options.jurorSeatIds.slice(0, JUROR_SEAT_THRESHOLDS.length).forEach((typeId, seatIndex) => {
      const def = roster.jurorTypes.find((j) => j.id === typeId);
      const threshold = JUROR_SEAT_THRESHOLDS[seatIndex];
      if (def && threshold !== undefined) {
        jurorSeats.push({
          seatIndex,
          threshold,
          typeId: def.id,
          name: def.name,
          shortLabel: def.shortLabel,
          effectSummary: def.effectSummary,
          flipped: false,
        });
      }
    });
  }

  const witnessTraitDef =
    options.witnessTraitId !== undefined && options.witnessTraitId !== null
      ? roster.witnessTraits.find((t) => t.id === options.witnessTraitId)
      : undefined;
  const secondWitnessTraitDef =
    options.secondWitnessTraitId !== undefined &&
    options.secondWitnessTraitId !== null &&
    options.secondWitnessTraitId !== options.witnessTraitId
      ? roster.witnessTraits.find((t) => t.id === options.secondWitnessTraitId)
      : undefined;
  const witnessTraitId = options.witnessTraitId ?? null;
  const secondWitnessTraitId = secondWitnessTraitDef?.id ?? null;
  const witnessTraitName =
    options.witnessTraitName ??
    (witnessTraitDef && secondWitnessTraitDef
      ? `${witnessTraitDef.name} · ${secondWitnessTraitDef.name}`
      : (witnessTraitDef?.name ?? secondWitnessTraitDef?.name ?? null));
  const witnessTraitSummary =
    options.witnessTraitSummary ??
    (witnessTraitDef && secondWitnessTraitDef
      ? `${witnessTraitDef.summary} ${secondWitnessTraitDef.summary}`
      : (witnessTraitDef?.summary ?? secondWitnessTraitDef?.summary ?? null));
  const witnessMultiplier =
    (options.witnessMaxMultiplier ??
      (witnessTraitDef?.maxWitnessMultiplier ?? 1) *
        (secondWitnessTraitDef?.maxWitnessMultiplier ?? 1)) *
    (mediaHeadlineDef?.witnessMaxMultiplier ?? 1);
  const maxWitnessCredibility = Math.max(
    1,
    Math.round(trial.maxWitnessCredibility * witnessMultiplier),
  );

  const witnessDef =
    options.witnessId !== undefined
      ? roster.witnesses.find((w) => w.id === options.witnessId)
      : undefined;
  const witnessId = witnessDef?.id ?? options.witnessId ?? null;
  const witnessName = witnessDef?.name ?? trial.witnessName;
  const witnessPortrait = witnessDef?.portraitPath ?? null;
  const witnessQuote = witnessDef?.idleQuote ?? null;
  const caseTitle = witnessDef?.caseTitle ?? trial.name;
  const prosecutorName = witnessDef?.prosecutorName ?? trial.prosecutorName;
  const witnessIntents = witnessDef?.intents ?? [];
  const phase2Intents = witnessDef?.phase2Intents ?? [];

  const bossTwistDef =
    options.bossTwistId !== undefined && options.bossTwistId !== null
      ? roster.bossTwists.find((t) => t.id === options.bossTwistId)
      : undefined;
  const bossTwistId = bossTwistDef?.id ?? null;
  const bossTwistName = bossTwistDef?.name ?? null;
  const bossTwistSummary = bossTwistDef?.summary ?? null;

  const bossTwist2Def =
    options.bossTwist2Id !== undefined && options.bossTwist2Id !== null
      ? roster.bossTwists.find((t) => t.id === options.bossTwist2Id)
      : undefined;
  const bossTwist2Id = bossTwist2Def?.id ?? null;
  const bossTwist2Name = bossTwist2Def?.name ?? null;
  const bossTwist2Summary = bossTwist2Def?.summary ?? null;

  const upgradedSet = new Set(options.upgradedDeckIndices ?? []);
  let nextInstanceSeq = 1;
  const instances: CardInstance[] = deckCardIds.map((cardId, idx) => ({
    instanceId: `c_${nextInstanceSeq++}`,
    cardId,
    ...(upgradedSet.has(idx) ? { upgraded: true } : {}),
  }));

  const shuffled = shuffle(instances, seedCursor);
  let initialDrawCount =
    4 + (relicIds.includes('rel_06') ? 1 : 0) + (relicIds.includes('rel_boss_02') ? 1 : 0);
  if (relicIds.includes('rel_06')) {
    events.push({ type: 'RELIC_TRIGGERED', relicId: 'rel_06', detail: 'Draw +1 card on Turn 1' });
  }
  if (relicIds.includes('rel_boss_02')) {
    events.push({ type: 'RELIC_TRIGGERED', relicId: 'rel_boss_02', detail: 'Draw +1 card' });
  }
  if (drama === 100) {
    events.push({ type: 'TOTAL_CIRCUS_TRIGGERED', drama: 100 });
    if (relicIds.includes('rel_11')) {
      startingEnergy += 1;
      triggeredRelicsThisTurn.push('rel_11');
      events.push({
        type: 'RELIC_TRIGGERED',
        relicId: 'rel_11',
        detail: '+1 Energy at TOTAL CIRCUS',
      });
    }
    if (relicIds.includes('rel_17')) {
      initialDrawCount += 1;
      events.push({
        type: 'RELIC_TRIGGERED',
        relicId: 'rel_17',
        detail: 'Draw 1 card on TOTAL CIRCUS',
      });
    }
  }

  initialSweat = Math.max(0, Math.min(maxSweat - 1, initialSweat));

  let state: CombatState = {
    seed: options.seed >>> 0,
    rngState: shuffled.nextState,
    nextInstanceSeq,
    trialId: trial.id,
    archetype: options.archetype,
    turn: 1,
    phase: 'PLAYER_TURN',
    energy: startingEnergy,
    maxEnergy,
    nextTurnEnergyPenalty: 0,
    sweat: initialSweat,
    maxSweat,
    block,
    retainBlockCapThisTurn: 0,
    retainAllBlockThisTurn: false,
    drama,
    contempt: startingContempt,
    sanctionsCount: 0,
    addedCursesCount: 0,
    nextTurnDrawPenalty: 0,
    pendingRedactions: 0,
    activePrecedents: [],
    itemSlots: [...(options.itemSlots ?? [])].slice(0, maxItemSlots),
    maxItemSlots,
    bossPhase: 1,
    phase2Intents,
    witnessCrackedThisTrial: false,
    precedentPlayedThisTrial: false,
    precedentCourtTriggered: false,
    juryScore: startingJury,
    targetJuryScore,
    witnessCredibility: maxWitnessCredibility,
    maxWitnessCredibility,
    witnessBroken: false,
    intentIndex: 0,
    evidenceStacks,
    drawPile: shuffled.value,
    hand: [],
    discardPile: [],
    exhaustPile: [],
    relicIds: [...relicIds],
    triggeredRelicsThisTrial,
    triggeredRelicsThisTurn,
    judgeName,
    judgeRuleId,
    judgeRuleSummary,
    juryProfileId,
    juryProfileName,
    juryProfileSummary,
    jurorSeats,
    juryTippingPointTriggered: false,
    witnessTraitId,
    secondWitnessTraitId,
    witnessTraitName,
    witnessTraitSummary,
    witnessHitsThisTurn: 0,
    witnessId,
    witnessName,
    witnessPortrait,
    witnessQuote,
    caseTitle,
    prosecutorName,
    witnessIntents,
    bossTwistId,
    bossTwistName,
    bossTwistSummary,
    bossTwistTriggered: false,
    bossTwist2Id,
    bossTwist2Name,
    bossTwist2Summary,
    bossTwist2Triggered: false,
    mediaHeadlineId,
    mediaHeadlineText,
    mediaHeadlineSummary,
    mediaHeadlineStatTag,
    mediaFirstCardBonusJury,
    cardsPlayedThisTurn: 0,
    lastPlayedCardType: null,
    mistrialDealUsed: false,
    activeLog,
  };

  state = drawCardsPure(state, initialDrawCount);
  const drawnCount = state.hand.length;
  events.push({ type: 'TURN_STARTED', turn: 1, drawnCount });
  activeLog.push(`Turn 1 started against ${prosecutorName} (drew ${drawnCount}).`);

  return { state: { ...state, activeLog }, events };
}
