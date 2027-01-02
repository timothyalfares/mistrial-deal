import type { Archetype, CardInstance } from '../types/cards';
import type { RosterData } from './dataLoader';
import { validateEventOutcome, validateIntent } from './dataLoader';
import type { RunDifficulty, RunState } from './run';
import type { CombatEvent, CombatState } from './state';

export const RUN_SAVE_SCHEMA_VERSION = 3 as const;

export interface SavedRunEnvelope {
  version: typeof RUN_SAVE_SCHEMA_VERSION;
  runState: RunState;
  lastCombatEvents: CombatEvent[];
  actionSeq: number;
}

const ACTIVE_PHASES = new Set<string>(['MAP', 'COMBAT', 'DRAFT', 'EVENT', 'INTER_ACT']);
const NODE_KINDS = new Set(['TRIAL', 'PLEA_BARGAIN', 'RELIC_CACHE', 'PURGE', 'NOTARIZE',
  'RECESS', 'SUPPLY_DROP', 'COURTHOUSE_EVENT']);
const EVENT_TONES = new Set(['GOOD', 'BAD', 'NEUTRAL']);
const PRECEDENT_IDS = new Set(['prec_stare_decisis', 'prec_play_to_cameras',
  'prec_standing_objection', 'prec_contempt_as_art']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isStringList(value: unknown, ids?: ReadonlySet<string>): value is string[] {
  return Array.isArray(value) && value.every((item: unknown) =>
    typeof item === 'string' && (!ids || ids.has(item)));
}

function isValidDocket(value: unknown, roster: RosterData, trialIds: ReadonlySet<string>): value is RunState['mapNodes'] {
  if (!Array.isArray(value) || value.length === 0) return false;
  const ids = new Set<string>();
  for (const node of value as unknown[]) {
    if (!isRecord(node) || typeof node['id'] !== 'string' || ids.has(node['id']) ||
        !isFiniteNonNeg(node['row']) || !Number.isInteger(node['row']) ||
        typeof node['label'] !== 'string' || typeof node['subtitle'] !== 'string' ||
        typeof node['kind'] !== 'string' || !NODE_KINDS.has(node['kind']) ||
        !isStringList(node['nextIds'])) return false;
    if (node['kind'] === 'TRIAL' && (typeof node['trialId'] !== 'string' ||
        !trialIds.has(node['trialId']))) return false;
    if (node['courthouseEventId'] !== undefined &&
        !roster.courthouseEvents.some((event) => event.id === node['courthouseEventId'])) return false;
    for (const key of ['col', 'legIndex', 'heatDelta', 'trackHeatDelta', 'juryTargetMultiplier', 'witnessMaxMultiplier']) {
      if (node[key] !== undefined && !Number.isFinite(node[key])) return false;
    }
    const optionalLabels = ['judgeName', 'judgeRuleSummary', 'juryProfileName', 'juryProfileSummary',
      'witnessTraitName', 'witnessTraitSummary', 'witnessName', 'mediaHeadlineText'];
    if (optionalLabels.some((key) => node[key] !== undefined && typeof node[key] !== 'string')) return false;
    if (node['jurorSeatIds'] !== undefined && !isStringList(node['jurorSeatIds'])) return false;
    ids.add(node['id']);
  }
  const nodes = value as RunState['mapNodes'];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return nodes.every((node) => node.nextIds.every((id) => {
    const target = byId.get(id);
    return target !== undefined && target.row > node.row;
  }));
}

function isValidEventOption(
  value: unknown,
  cards: ReadonlySet<string>,
  relics: ReadonlySet<string>,
  items: ReadonlySet<string>,
): boolean {
  if (!isRecord(value) || typeof value['id'] !== 'string' ||
      typeof value['label'] !== 'string' || typeof value['description'] !== 'string') return false;
  const references = [['addCardId', cards], ['relicId', relics], ['itemId', items]] as const;
  if (references.some(([key, set]) => {
    const id = value[key];
    return id !== undefined && (typeof id !== 'string' || !set.has(id));
  })) return false;
  if (['maxSweatDelta', 'sweatDelta'].some((key) => value[key] !== undefined &&
      !Number.isFinite(value[key]))) return false;
  if (['clearSweat', 'opensPurge', 'opensUpgrade', 'isWalkAway'].some((key) =>
    value[key] !== undefined && typeof value[key] !== 'boolean')) return false;
  try {
    if (value['outcome'] !== undefined) validateEventOutcome(value['outcome'], 'save outcome');
    const gamble = value['gamble'];
    if (gamble !== undefined) {
      if (!isRecord(gamble) || !isFiniteNonNeg(gamble['winChance']) || gamble['winChance'] > 1) return false;
      validateEventOutcome(gamble['win'], 'save gamble win');
      validateEventOutcome(gamble['lose'], 'save gamble loss');
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Only permit local editorial artwork stored under `/assets/` or `./assets/`.
 * Rejects external URLs, protocol-relative paths, `javascript:`, `data:`, and `..` traversal.
 */
export function sanitizeAssetPath(path: string | null | undefined): string | null {
  if (typeof path !== 'string') return null;
  if (!path.startsWith('/assets/') && !path.startsWith('./assets/')) return null;
  if (path.includes('..') || path.includes('\\') || /[\s<>"'`]/.test(path)) return null;
  return path;
}

function isValidCardInstanceList(
  value: unknown,
  validCardIds: ReadonlySet<string>,
): value is CardInstance[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      isRecord(item) &&
      typeof item['instanceId'] === 'string' &&
      typeof item['cardId'] === 'string' &&
      validCardIds.has(item['cardId']) &&
      (item['upgraded'] === undefined || typeof item['upgraded'] === 'boolean') &&
      (item['redacted'] === undefined || typeof item['redacted'] === 'boolean'),
  );
}

function sanitizeCombatState(
  raw: unknown,
  roster: RosterData,
  validCardIds: ReadonlySet<string>,
  validTrialIds: ReadonlySet<string>,
): CombatState | null {
  if (!isRecord(raw)) return null;
  if (typeof raw['trialId'] !== 'string' || !validTrialIds.has(raw['trialId'])) return null;
  if (raw['phase'] !== 'PLAYER_TURN' && raw['phase'] !== 'VICTORY') return null;
  if (!['seed', 'rngState', 'nextInstanceSeq', 'maxEnergy', 'block', 'drama', 'contempt',
    'sanctionsCount', 'witnessCredibility', 'maxWitnessCredibility', 'intentIndex', 'evidenceStacks',
    'witnessHitsThisTurn', 'mediaFirstCardBonusJury', 'cardsPlayedThisTurn'].every((key) =>
    isFiniteNonNeg(raw[key]) && Number.isInteger(raw[key]))) return null;
  const textFields = ['judgeName', 'judgeRuleSummary', 'juryProfileName', 'juryProfileSummary',
    'witnessTraitName', 'witnessTraitSummary', 'witnessName', 'witnessQuote', 'caseTitle', 'prosecutorName',
    'bossTwistName', 'bossTwistSummary', 'mediaHeadlineText', 'mediaHeadlineSummary', 'mediaHeadlineStatTag'];
  if (textFields.some((key) => raw[key] != null && typeof raw[key] !== 'string')) return null;
  const relicIds = new Set(roster.relics.map((relic) => relic.id));
  if (!isStringList(raw['relicIds'], relicIds) || !isStringList(raw['triggeredRelicsThisTrial'], relicIds) ||
      !isStringList(raw['triggeredRelicsThisTurn'], relicIds) || !isStringList(raw['activeLog'])) return null;
  if (!Array.isArray(raw['jurorSeats']) || !raw['jurorSeats'].every((seat: unknown) =>
    isRecord(seat) && isFiniteNonNeg(seat['threshold']) && isFiniteNonNeg(seat['seatIndex']) &&
    typeof seat['flipped'] === 'boolean' && typeof seat['name'] === 'string' &&
    typeof seat['shortLabel'] === 'string' && typeof seat['effectSummary'] === 'string' &&
    roster.jurorTypes.some((type) => type.id === seat['typeId']))) return null;
  if (
    !isFiniteNonNeg(raw['energy']) ||
    !isFiniteNonNeg(raw['sweat']) ||
    !isFiniteNonNeg(raw['maxSweat']) ||
    raw['maxSweat'] < 15 ||
    (raw['phase'] === 'PLAYER_TURN' && raw['sweat'] >= raw['maxSweat']) ||
    (raw['drama'] as number) > 100 ||
    (raw['contempt'] as number) >= 100 ||
    (raw['witnessCredibility'] as number) > (raw['maxWitnessCredibility'] as number) ||
    !isFiniteNonNeg(raw['juryScore']) ||
    !isFiniteNonNeg(raw['targetJuryScore']) ||
    raw['targetJuryScore'] <= 0 ||
    !isFiniteNonNeg(raw['turn'])
  ) {
    return null;
  }
  const validJudgeRules = new Set<string>(roster.judges.map((j) => j.ruleId));
  const validJuryProfiles = new Set<string>(roster.juryProfiles.map((p) => p.id));
  const validWitnessTraits = new Set<string>(roster.witnessTraits.map((t) => t.id));
  const validBossTwists = new Set<string>(roster.bossTwists.map((t) => t.id));
  const validMediaHeadlines = new Set<string>(roster.mediaHeadlines.map((h) => h.id));
  if (
    (raw['judgeRuleId'] != null &&
      (typeof raw['judgeRuleId'] !== 'string' || !validJudgeRules.has(raw['judgeRuleId']))) ||
    (raw['juryProfileId'] != null &&
      (typeof raw['juryProfileId'] !== 'string' || !validJuryProfiles.has(raw['juryProfileId']))) ||
    (raw['witnessTraitId'] != null &&
      (typeof raw['witnessTraitId'] !== 'string' || !validWitnessTraits.has(raw['witnessTraitId']))) ||
    (raw['secondWitnessTraitId'] != null &&
      (typeof raw['secondWitnessTraitId'] !== 'string' ||
        !validWitnessTraits.has(raw['secondWitnessTraitId']))) ||
    (raw['bossTwistId'] != null &&
      (typeof raw['bossTwistId'] !== 'string' || !validBossTwists.has(raw['bossTwistId']))) ||
    (raw['mediaHeadlineId'] != null &&
      (typeof raw['mediaHeadlineId'] !== 'string' ||
        !validMediaHeadlines.has(raw['mediaHeadlineId'])))
  ) {
    return null;
  }
  if (
    !isValidCardInstanceList(raw['drawPile'], validCardIds) ||
    !isValidCardInstanceList(raw['hand'], validCardIds) ||
    !isValidCardInstanceList(raw['discardPile'], validCardIds) ||
    !isValidCardInstanceList(raw['exhaustPile'], validCardIds)
  ) {
    return null;
  }

  const instances = [...raw['drawPile'], ...raw['hand'], ...raw['discardPile'], ...raw['exhaustPile']];
  if (new Set(instances.map((instance) => instance.instanceId)).size !== instances.length ||
      instances.some((instance) => instance.instanceId === `c_${raw['nextInstanceSeq']}`)) return null;
  const activePrecedents = raw['activePrecedents'];
  if (activePrecedents !== undefined && (!Array.isArray(activePrecedents) ||
      !activePrecedents.every((precedent: unknown) => isRecord(precedent) &&
        typeof precedent['id'] === 'string' && PRECEDENT_IDS.has(precedent['id']) &&
        typeof precedent['cardId'] === 'string' && validCardIds.has(precedent['cardId']) &&
        isFiniteNonNeg(precedent['amount']) && (precedent['secondaryAmount'] === undefined ||
          isFiniteNonNeg(precedent['secondaryAmount']))))) return null;

  const readIntents = (value: unknown, label: string) => {
    if (!Array.isArray(value)) throw new Error(`Invalid ${label} in combat save`);
    return value.map((entry: unknown) => validateIntent(entry, label));
  };
  let witnessIntents: CombatState['witnessIntents'];
  let phase2Intents: CombatState['phase2Intents'];
  try {
    witnessIntents = readIntents(raw['witnessIntents'], 'witness intents');
    phase2Intents = readIntents(raw['phase2Intents'] ?? [], 'phase 2 intents');
  } catch {
    return null;
  }
  const maxItemSlots = raw['maxItemSlots'] === 3 ? 3 : 2;
  const itemIds = new Set(roster.items.map((item) => item.id));
  const safePortrait = sanitizeAssetPath(
    typeof raw['witnessPortrait'] === 'string' ? raw['witnessPortrait'] : null,
  );

  const validBossTwistIds = new Set<string>(roster.bossTwists.map((t) => t.id));
  const bossTwist2Id =
    typeof raw['bossTwist2Id'] === 'string' && validBossTwistIds.has(raw['bossTwist2Id'])
      ? (raw['bossTwist2Id'] as CombatState['bossTwist2Id'])
      : null;

  return {
    ...(raw as unknown as CombatState),
    secondWitnessTraitId:
      typeof raw['secondWitnessTraitId'] === 'string'
        ? (raw['secondWitnessTraitId'] as CombatState['secondWitnessTraitId'])
        : null,
    nextTurnEnergyPenalty: isFiniteNonNeg(raw['nextTurnEnergyPenalty'])
      ? Math.floor(raw['nextTurnEnergyPenalty'] as number)
      : 0,
    retainBlockCapThisTurn: isFiniteNonNeg(raw['retainBlockCapThisTurn'])
      ? Math.floor(raw['retainBlockCapThisTurn'] as number)
      : 0,
    retainAllBlockThisTurn:
      typeof raw['retainAllBlockThisTurn'] === 'boolean'
        ? raw['retainAllBlockThisTurn']
        : false,
    witnessPortrait: safePortrait,
    juryTippingPointTriggered:
      typeof raw['juryTippingPointTriggered'] === 'boolean'
        ? raw['juryTippingPointTriggered']
        : false,
    bossTwist2Id,
    bossTwist2Name:
      bossTwist2Id !== null && typeof raw['bossTwist2Name'] === 'string'
        ? raw['bossTwist2Name']
        : null,
    bossTwist2Summary:
      bossTwist2Id !== null && typeof raw['bossTwist2Summary'] === 'string'
        ? raw['bossTwist2Summary']
        : null,
    bossTwist2Triggered:
      typeof raw['bossTwist2Triggered'] === 'boolean' ? raw['bossTwist2Triggered'] : false,
    addedCursesCount: isFiniteNonNeg(raw['addedCursesCount'])
      ? Math.floor(raw['addedCursesCount'] as number)
      : 0,
    nextTurnDrawPenalty: isFiniteNonNeg(raw['nextTurnDrawPenalty'])
      ? Math.floor(raw['nextTurnDrawPenalty'] as number)
      : 0,
    pendingRedactions: isFiniteNonNeg(raw['pendingRedactions'])
      ? Math.floor(raw['pendingRedactions'] as number)
      : 0,
    activePrecedents: Array.isArray(raw['activePrecedents'])
      ? (raw['activePrecedents'] as CombatState['activePrecedents'])
      : [],
    itemSlots: isStringList(raw['itemSlots'], itemIds) ? raw['itemSlots'].slice(0, maxItemSlots) : [],
    maxItemSlots,
    bossPhase: raw['bossPhase'] === 2 ? 2 : 1,
    witnessIntents,
    phase2Intents,
    witnessCrackedThisTrial:
      typeof raw['witnessCrackedThisTrial'] === 'boolean'
        ? raw['witnessCrackedThisTrial']
        : false,
    precedentPlayedThisTrial:
      typeof raw['precedentPlayedThisTrial'] === 'boolean'
        ? raw['precedentPlayedThisTrial']
        : false,
    precedentCourtTriggered:
      typeof raw['precedentCourtTriggered'] === 'boolean'
        ? raw['precedentCourtTriggered']
        : false,
  } as CombatState;
}

/**
 * Validates and normalizes a saved `RunState` from `localStorage`.
 * Returns `null` if the save is corrupted, tampered with, or references unknown roster IDs.
 */
export function validateSavedRunState(raw: unknown, roster: RosterData): RunState | null {
  if (!isRecord(raw)) return null;

  const phase = raw['phase'];
  if (typeof phase !== 'string' || !ACTIVE_PHASES.has(phase)) return null;

  const archetype = raw['archetype'];
  if (typeof archetype !== 'string' || !roster.archetypes.includes(archetype as Archetype)) {
    return null;
  }

  const validCardIds = new Set<string>([
    ...roster.cards.map((c) => c.id),
    ...roster.sanctionCards.map((c) => c.id),
  ]);
  const validRelicIds = new Set<string>(roster.relics.map((r) => r.id));
  const validTrialIds = new Set<string>(roster.trials.map((t) => t.id));

  const deckCardIds = raw['deckCardIds'];
  if (
    !Array.isArray(deckCardIds) ||
    deckCardIds.length === 0 ||
    !deckCardIds.every((id) => typeof id === 'string' && validCardIds.has(id))
  ) {
    return null;
  }

  const rawRelicIds = raw['relicIds'];
  if (
    !Array.isArray(rawRelicIds) ||
    !rawRelicIds.every((id) => typeof id === 'string' && validRelicIds.has(id))
  ) {
    return null;
  }
  const relicIds = Array.from(new Set(rawRelicIds));

  const mapNodes = raw['mapNodes'];
  if (!isValidDocket(mapNodes, roster, validTrialIds)) return null;
  const mapIds = new Set(mapNodes.map((node) => node.id));
  const currentNodeId = raw['currentNodeId'];
  if (currentNodeId !== null && (typeof currentNodeId !== 'string' || !mapIds.has(currentNodeId))) return null;
  const node = mapNodes.find((entry) => entry.id === currentNodeId);
  if ((phase === 'COMBAT' || phase === 'DRAFT') && node?.kind !== 'TRIAL') return null;
  if (phase === 'EVENT' && (!node || node.kind === 'TRIAL')) return null;
  if (!isStringList(raw['completedNodeIds'], mapIds) || !isStringList(raw['runLog']) ||
      !isStringList(raw['draftOffer'], validCardIds)) return null;
  const draftRelic = raw['draftRelicOffer'];
  if (draftRelic !== null && (typeof draftRelic !== 'string' || !validRelicIds.has(draftRelic))) return null;

  if (
    !isFiniteNonNeg(raw['seed']) ||
    !isFiniteNonNeg(raw['rngState']) ||
    !isFiniteNonNeg(raw['sweat']) ||
    !isFiniteNonNeg(raw['maxSweat']) ||
    raw['maxSweat'] < 15 ||
    raw['sweat'] >= raw['maxSweat'] ||
    !isFiniteNonNeg(raw['maxEnergy']) ||
    !isFiniteNonNeg(raw['trialsWon']) ||
    !isFiniteNonNeg(raw['totalTurns']) ||
    !isFiniteNonNeg(raw['totalSanctions'])
  ) {
    return null;
  }

  let activeCombat: CombatState | null = null;
  if (phase === 'COMBAT') {
    activeCombat = sanitizeCombatState(raw['activeCombat'], roster, validCardIds, validTrialIds);
    if (!activeCombat || activeCombat.phase !== 'PLAYER_TURN' ||
        activeCombat.trialId !== node?.trialId || activeCombat.archetype !== archetype) return null;
  } else if (phase === 'INTER_ACT') {
    const finished = sanitizeCombatState(raw['activeCombat'], roster, validCardIds, validTrialIds);
    if (finished?.phase === 'VICTORY' && finished.trialId === node?.trialId &&
        finished.archetype === archetype) activeCombat = finished;
  }

  const difficulty: RunDifficulty = raw['difficulty'] === 'SUPREME' ? 'SUPREME' : 'STANDARD';
  const rawHeat = raw['caseHeat'];
  const caseHeat =
    typeof rawHeat === 'number' && Number.isFinite(rawHeat)
      ? Math.max(-2, Math.min(3, Math.round(rawHeat)))
      : 0;
  const upgradedDeckIndices = Array.isArray(raw['upgradedDeckIndices'])
    ? Array.from(
        new Set(
          raw['upgradedDeckIndices'].filter(
            (idx): idx is number =>
              typeof idx === 'number' &&
              Number.isInteger(idx) &&
              idx >= 0 &&
              idx < deckCardIds.length,
          ),
        ),
      )
    : [];

  const act: 1 | 2 = raw['act'] === 2 ? 2 : 1;
  const maxItemSlots = relicIds.includes('rel_24') || raw['maxItemSlots'] === 3 ? 3 : 2;
  const validItemIds = new Set<string>(roster.items.map((i) => i.id));
  const itemSlots = Array.isArray(raw['itemSlots'])
    ? raw['itemSlots']
        .filter((id): id is string => typeof id === 'string' && validItemIds.has(id))
        .slice(0, maxItemSlots)
    : [];
  const act2BossRelicOffer = Array.isArray(raw['act2BossRelicOffer'])
    ? raw['act2BossRelicOffer'].filter(
        (id): id is string => typeof id === 'string' && validRelicIds.has(id),
      )
    : [];
  const draftItemOffer =
    typeof raw['draftItemOffer'] === 'string' && validItemIds.has(raw['draftItemOffer'])
      ? raw['draftItemOffer']
      : null;

  const act1MapNodes = raw['act1MapNodes'];
  if (act1MapNodes !== undefined && !isValidDocket(act1MapNodes, roster, validTrialIds)) return null;
  const act1CompletedNodeIds = raw['act1CompletedNodeIds'];
  if (act1CompletedNodeIds !== undefined &&
      !isStringList(act1CompletedNodeIds, new Set(act1MapNodes?.map((entry) => entry.id)))) return null;

  const eventOptions = raw['eventOptions'] ?? [];
  if (!Array.isArray(eventOptions) || !eventOptions.every((option: unknown) =>
    isValidEventOption(option, validCardIds, validRelicIds, validItemIds))) return null;
  const result = raw['eventResult'];
  if (result != null) {
    if (!isRecord(result) || typeof result['title'] !== 'string' || typeof result['summary'] !== 'string' ||
        typeof result['tone'] !== 'string' || !EVENT_TONES.has(result['tone']) ||
        !isStringList(result['chips'])) return null;
    const card = result['grantedCardId'];
    const item = result['itemOfferId'];
    if (card !== undefined && (typeof card !== 'string' || !validCardIds.has(card))) return null;
    if (item != null && (typeof item !== 'string' || !validItemIds.has(item))) return null;
  }

  return {
    ...(raw as unknown as RunState),
    act,
    act2BossRelicOffer,
    itemSlots,
    maxItemSlots,
    draftItemOffer,
    isPractice: raw['isPractice'] === true,
    ...(raw['act1Only'] === true ? { act1Only: true } : {}),
    ...(act1MapNodes !== undefined ? { act1MapNodes } : {}),
    ...(act1CompletedNodeIds !== undefined ? { act1CompletedNodeIds } : {}),
    difficulty,
    caseHeat,
    upgradedDeckIndices,
    activeCombat,
    eventTitle: typeof raw['eventTitle'] === 'string' ? raw['eventTitle'] : null,
    eventFlavor: typeof raw['eventFlavor'] === 'string' ? raw['eventFlavor'] : null,
    eventOptions: eventOptions as RunState['eventOptions'],
    eventResult: (result ?? null) as RunState['eventResult'],
  };
}

/**
 * Serializes an active run session with an explicit schema `version` field
 * so future updates can migrate or cleanly discard incompatible saves.
 */
export function serializeRunEnvelope(
  runState: RunState,
  lastCombatEvents: CombatEvent[],
  actionSeq: number,
): string {
  const envelope: SavedRunEnvelope = {
    version: RUN_SAVE_SCHEMA_VERSION,
    runState,
    lastCombatEvents,
    actionSeq,
  };
  return JSON.stringify(envelope);
}

/**
 * Parses and migrates a serialized run save envelope.
 * - Unversioned legacy saves (missing `version`) are migrated to v1 on load.
 * - Future or unrecognized `version` values are cleanly discarded (`null`).
 */
export function parseRunEnvelope(
  raw: string | null,
  roster: RosterData,
): SavedRunEnvelope | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return null;

    const rawVersion = parsed['version'];
    // Only load v3 saves (post card-revamp); discard older/unknown versions cleanly.
    if (rawVersion !== RUN_SAVE_SCHEMA_VERSION) {
      return null;
    }

    const validRunState = validateSavedRunState(parsed['runState'], roster);
    if (!validRunState) return null;

    const lastCombatEvents = Array.isArray(parsed['lastCombatEvents'])
      ? parsed['lastCombatEvents'].filter(
          (e): e is CombatEvent =>
            isRecord(e) && typeof e['type'] === 'string',
        )
      : [];
    const actionSeq =
      typeof parsed['actionSeq'] === 'number' &&
      Number.isFinite(parsed['actionSeq']) &&
      parsed['actionSeq'] >= 0
        ? Math.floor(parsed['actionSeq'])
        : 0;

    return {
      version: RUN_SAVE_SCHEMA_VERSION,
      runState: validRunState,
      lastCombatEvents,
      actionSeq,
    };
  } catch {
    return null;
  }
}
