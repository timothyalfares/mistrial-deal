import type { Archetype } from '../types/cards';
import type {
  BossTwistId,
  CourthouseEventId,
  CourthouseEventOutcome,
  JudgeDefinition,
  JudgeRuleId,
  JurorTypeId,
  JuryProfileDefinition,
  JuryProfileId,
  MediaHeadlineId,
  WitnessDefinition,
  WitnessTraitDefinition,
  WitnessTraitId,
} from '../types/trials';
import type { RosterData } from './dataLoader';
import { getCardById, getCourthouseEventById } from './dataLoader';
import { FEATURES } from './features';
import { dispatch } from './reducer';
import { nextFloat, shuffle } from './rng';
import type { CombatAction, CombatEvent, CombatState } from './state';
import { createCombatState } from './state';

export type RunDifficulty = 'STANDARD' | 'SUPREME';

export type RunPhase =
  | 'MAP'
  | 'COMBAT'
  | 'DRAFT'
  | 'EVENT'
  | 'RUN_VICTORY'
  | 'RUN_DEFEAT';

export type DocketNodeKind =
  | 'TRIAL'
  | 'PLEA_BARGAIN'
  | 'RELIC_CACHE'
  | 'PURGE'
  | 'NOTARIZE'
  | 'RECESS'
  | 'COURTHOUSE_EVENT';

export interface DocketNode {
  id: string;
  row: number;
  label: string;
  subtitle: string;
  kind: DocketNodeKind;
  trialId?: string;
  judgeId?: string;
  judgeName?: string;
  judgeRuleId?: JudgeRuleId;
  judgeRuleSummary?: string;
  juryProfileId?: JuryProfileId;
  juryProfileName?: string;
  juryProfileSummary?: string;
  juryTargetMultiplier?: number;
  jurorSeatIds?: JurorTypeId[];
  witnessTraitId?: WitnessTraitId;
  witnessTraitName?: string;
  witnessTraitSummary?: string;
  witnessMaxMultiplier?: number;
  witnessId?: string;
  witnessName?: string;
  bossTwistId?: BossTwistId;
  bossTwist2Id?: BossTwistId;
  mediaHeadlineId?: MediaHeadlineId;
  mediaHeadlineText?: string;
  courthouseEventId?: CourthouseEventId;
  nextIds: string[];
}

export function getTotalTrialCount(state: Pick<RunState, 'mapNodes'>): number {
  return new Set(state.mapNodes.filter((n) => n.kind === 'TRIAL').map((n) => n.row)).size;
}

export interface RunEventResult {
  title: string;
  summary: string;
  tone: 'GOOD' | 'BAD' | 'NEUTRAL';
  chips: string[];
  pendingPurge?: boolean;
  grantedCardId?: string;
}

export interface RunEventOption {
  id: string;
  label: string;
  description: string;
  relicId?: string;
  maxSweatDelta?: number;
  sweatDelta?: number;
  clearSweat?: boolean;
  addCardId?: string;
  opensPurge?: boolean;
  opensUpgrade?: boolean;
  isWalkAway?: boolean;
  gamble?: {
    winChance: number;
    win: CourthouseEventOutcome;
    lose: CourthouseEventOutcome;
  };
  outcome?: CourthouseEventOutcome;
}

export interface RunState {
  seed: number;
  rngState: number;
  archetype: Archetype;
  difficulty: RunDifficulty;
  phase: RunPhase;
  deckCardIds: string[];
  upgradedDeckIndices: number[];
  relicIds: string[];
  sweat: number;
  maxSweat: number;
  maxEnergy: number;
  mapNodes: DocketNode[];
  currentNodeId: string | null;
  completedNodeIds: string[];
  activeCombat: CombatState | null;
  draftOffer: string[];
  draftRelicOffer: string | null;
  eventOptions: RunEventOption[];
  eventTitle: string | null;
  eventFlavor: string | null;
  eventResult: RunEventResult | null;
  purgeMode: boolean;
  upgradeMode: boolean;
  trialsWon: number;
  totalTurns: number;
  totalSanctions: number;
  runLog: string[];
}

export type RunAction =
  | { type: 'SELECT_NODE'; nodeId: string }
  | { type: 'COMBAT_ACTION'; action: CombatAction }
  | { type: 'PICK_DRAFT_CARD'; cardId: string }
  | { type: 'CLAIM_DRAFT_RELIC' }
  | { type: 'SKIP_DRAFT' }
  | { type: 'CHOOSE_EVENT_OPTION'; optionId: string }
  | { type: 'PURGE_CARD'; deckIndex: number }
  | { type: 'UPGRADE_CARD'; deckIndex: number }
  | { type: 'DISMISS_EVENT_RESULT' }
  | { type: 'SKIP_EVENT' };

export type RunEvent =
  | { type: 'RUN_STARTED'; seed: number; archetype: Archetype }
  | { type: 'NODE_ENTERED'; nodeId: string; kind: DocketNodeKind }
  | { type: 'DRAFT_OPENED'; cardIds: string[]; relicId: string | null }
  | { type: 'CARD_DRAFTED'; cardId: string }
  | { type: 'CARD_UPGRADED'; cardId: string; deckIndex: number }
  | { type: 'RELIC_ACQUIRED'; relicId: string }
  | { type: 'CARD_PURGED'; cardId: string }
  | { type: 'PLEA_SIGNED'; label: string }
  | { type: 'COURTHOUSE_EVENT_RESOLVED'; title: string; tone: 'GOOD' | 'BAD' | 'NEUTRAL' }
  | { type: 'RUN_ENDED'; outcome: 'VICTORY' | 'DEFEAT'; trialsWon: number; totalTurns: number };

export interface RunDispatchResult {
  state: RunState;
  events: RunEvent[];
  combatEvents: CombatEvent[];
}

function withJudge(node: DocketNode, judge: JudgeDefinition | undefined): DocketNode {
  if (!judge) return node;
  return {
    ...node,
    judgeId: judge.id,
    judgeName: judge.name,
    judgeRuleId: judge.ruleId,
    judgeRuleSummary: judge.ruleSummary,
  };
}

function withJuryProfile(
  node: DocketNode,
  jury: JuryProfileDefinition | undefined,
  jurorSeatIds?: JurorTypeId[],
): DocketNode {
  if (!jury) return node;
  return {
    ...node,
    juryProfileId: jury.id,
    juryProfileName: jury.name,
    juryProfileSummary: jury.summary,
    juryTargetMultiplier: jury.targetJuryMultiplier,
    ...(jurorSeatIds !== undefined ? { jurorSeatIds } : {}),
  };
}

function withWitness(
  node: DocketNode,
  witness: WitnessDefinition | undefined,
  subtitleSuffix = '',
): DocketNode {
  if (!witness) return node;
  const tierLabel =
    witness.tier === 'BOSS'
      ? 'Boss'
      : witness.tier === 'FELONY'
        ? 'Felony'
        : 'Misdemeanor';
  return {
    ...node,
    label: witness.caseTitle,
    subtitle: `${tierLabel} · ${witness.name}${subtitleSuffix}`,
    witnessId: witness.id,
    witnessName: witness.name,
  };
}

function withWitnessTrait(
  node: DocketNode,
  trait: WitnessTraitDefinition | undefined,
): DocketNode {
  if (!trait) return node;
  return {
    ...node,
    witnessTraitId: trait.id,
    witnessTraitName: trait.name,
    witnessTraitSummary: trait.summary,
    ...(trait.maxWitnessMultiplier !== undefined
      ? { witnessMaxMultiplier: trait.maxWitnessMultiplier }
      : {}),
  };
}

function withTierScale(
  node: DocketNode,
  juryMult: number,
  witnessMult: number,
): DocketNode {
  return {
    ...node,
    juryTargetMultiplier: Number(((node.juryTargetMultiplier ?? 1) * juryMult).toFixed(4)),
    witnessMaxMultiplier: Number(((node.witnessMaxMultiplier ?? 1) * witnessMult).toFixed(4)),
  };
}

function rollJurorSeats(
  roster: RosterData,
  rngState: number,
): { seatIds: JurorTypeId[]; nextRngState: number } {
  const rolled = shuffle(roster.jurorTypes, rngState);
  return {
    seatIds: rolled.value.slice(0, 5).map((j) => j.id),
    nextRngState: rolled.nextState,
  };
}

export function buildDocketMap(
  roster: RosterData,
  rngState: number,
  difficulty: RunDifficulty = 'STANDARD',
): { nodes: DocketNode[]; nextRngState: number } {
  const firstRoll = shuffle(roster.judges, rngState);
  const secondRoll = shuffle(roster.judges, firstRoll.nextState);
  const juryRoll = shuffle(roster.juryProfiles, secondRoll.nextState);
  const juryRoll2 = shuffle(roster.juryProfiles, juryRoll.nextState);
  const seatsM1 = rollJurorSeats(roster, juryRoll2.nextState);
  const seatsM2 = rollJurorSeats(roster, seatsM1.nextRngState);
  const seatsF1 = rollJurorSeats(roster, seatsM2.nextRngState);
  const seatsF2 = rollJurorSeats(roster, seatsF1.nextRngState);
  const seatsF3 = rollJurorSeats(roster, seatsF2.nextRngState);
  const seatsB1 = rollJurorSeats(roster, seatsF3.nextRngState);
  const traitRoll = shuffle(roster.witnessTraits, seatsB1.nextRngState);
  const traitRoll2 = shuffle(roster.witnessTraits, traitRoll.nextState);
  const misdWitnessRoll = shuffle(
    roster.witnesses.filter((w) => w.tier === 'MISDEMEANOR'),
    traitRoll2.nextState,
  );
  const felonyWitnessRoll = shuffle(
    roster.witnesses.filter((w) => w.tier === 'FELONY'),
    misdWitnessRoll.nextState,
  );
  const bossWitnessRoll = shuffle(
    roster.witnesses.filter((w) => w.tier === 'BOSS'),
    felonyWitnessRoll.nextState,
  );
  const bossTwistRoll = shuffle(roster.bossTwists, bossWitnessRoll.nextState);
  const stopPool: Array<{ kind: Exclude<DocketNodeKind, 'TRIAL'>; label: string; subtitle: string }> = [
    {
      kind: 'PLEA_BARGAIN',
      label: 'Shady Plea Bargain',
      subtitle: 'Backroom stash deal (-5 Max Sweat) · Notarize · Recess',
    },
    {
      kind: 'RELIC_CACHE',
      label: 'Evidence Locker',
      subtitle: 'Claim 1 of 2 confiscated stash items',
    },
    {
      kind: 'PURGE',
      label: 'Shred the Record',
      subtitle: 'Purge 1 card from your deck',
    },
    {
      kind: 'NOTARIZE',
      label: "Clerk's Stamp",
      subtitle: 'Notarize (+) 1 card permanently',
    },
    {
      kind: 'RECESS',
      label: "Judge's Lounge",
      subtitle: 'Clear all Sweat or take +10 Max Sweat',
    },
    {
      kind: 'COURTHOUSE_EVENT',
      label: 'Courthouse Incident',
      subtitle: 'Unexpected hallway encounter',
    },
  ];
  const stopRoll = shuffle(stopPool, bossTwistRoll.nextState);
  const pickedStops = stopRoll.value.slice(0, 4);
  const hasRelicStop = pickedStops.some(
    (s) => s.kind === 'RELIC_CACHE' || s.kind === 'PLEA_BARGAIN',
  );
  if (!hasRelicStop) {
    const relicStop = stopRoll.value.find(
      (s) => s.kind === 'RELIC_CACHE' || s.kind === 'PLEA_BARGAIN',
    );
    if (relicStop) pickedStops[0] = relicStop;
  }
  const stopE1 = pickedStops[0] ?? stopPool[0]!;
  const stopE2 = pickedStops[1] ?? stopPool[1]!;
  const stopE3 = pickedStops[2] ?? stopPool[2]!;
  const stopE4 = pickedStops[3] ?? stopPool[3]!;

  // Roll unique courthouse incidents for any COURTHOUSE_EVENT stops (hidden until tapped)
  const incidentRoll = shuffle(roster.courthouseEvents, stopRoll.nextState);
  let incidentCursor = 0;
  const attachIncident = (node: DocketNode): DocketNode => {
    if (node.kind !== 'COURTHOUSE_EVENT') return node;
    const evt = incidentRoll.value[incidentCursor++];
    return evt ? { ...node, courthouseEventId: evt.id } : node;
  };

  // Roll surprise Breaking News headlines (hidden on Docket Map until combat entry)
  const headlineRoll = shuffle(roster.mediaHeadlines, incidentRoll.nextState);
  let headlineRng = headlineRoll.nextState;
  let headlineCursor = 0;
  const maybeAttachHeadline = (node: DocketNode, chance: number): DocketNode => {
    const roll = nextFloat(headlineRng);
    headlineRng = roll.nextState;
    if (roll.value >= chance) return node;
    const def = headlineRoll.value[headlineCursor++];
    if (!def) return node;
    const variantRoll = shuffle(def.headlines, headlineRng);
    headlineRng = variantRoll.nextState;
    const text = variantRoll.value[0] ?? def.headlines[0] ?? '';
    return {
      ...node,
      mediaHeadlineId: def.id,
      mediaHeadlineText: text,
    };
  };

  const judgeM1 = firstRoll.value[0];
  const judgeM2 = firstRoll.value[1] ?? judgeM1;
  const judgeF1 = firstRoll.value[2] ?? judgeM1;
  const judgeF2 = firstRoll.value[3] ?? judgeM2;
  const judgeF3 = firstRoll.value[4] ?? secondRoll.value[0] ?? judgeM1;
  const judgeB1 = secondRoll.value[0] ?? judgeM1;

  const juryM1 = juryRoll.value[0];
  const juryM2 = juryRoll.value[1] ?? juryM1;
  const juryF1 = juryRoll.value[2] ?? juryM1;
  const juryF2 = juryRoll.value[3] ?? juryF1;
  const juryF3 = juryRoll.value[4] ?? juryRoll2.value[0] ?? juryM1;
  const juryB1 = juryRoll2.value[0] ?? juryM1;

  const traitM1 = traitRoll.value[0];
  const traitM2 = traitRoll.value[1] ?? traitM1;
  const traitF1 = traitRoll.value[2] ?? traitM1;
  const traitF2 = traitRoll.value[3] ?? traitF1;
  const traitF3 = traitRoll.value[4] ?? traitRoll2.value[0] ?? traitM1;
  const traitB1 = traitRoll2.value[0] ?? traitM1;

  const witnessM1 = misdWitnessRoll.value[0];
  const witnessM2 = misdWitnessRoll.value[1] ?? witnessM1;
  const witnessF1 = felonyWitnessRoll.value[0];
  const witnessF2 = felonyWitnessRoll.value[1] ?? witnessF1;
  // node_f3 always dynamically faces the Felony witness NOT fought on row 3 (synced on SELECT_NODE)
  const witnessF3 = witnessF2;
  const witnessB1 = bossWitnessRoll.value[0];

  const nodes: DocketNode[] = [
    withWitnessTrait(
      withJuryProfile(
        withJudge(
          withWitness(
            {
              id: 'node_m1',
              row: 0,
              label: 'The Parking Ticket Felony',
              subtitle: 'Misdemeanor · ADA Chad Vance',
              kind: 'TRIAL',
              trialId: 'trial_01',
              nextIds: ['node_e1', 'node_e2'],
            },
            witnessM1,
          ),
          judgeM1,
        ),
        juryM1,
        seatsM1.seatIds,
      ),
      traitM1,
    ),
    attachIncident({
      id: 'node_e1',
      row: 1,
      label: stopE1.label,
      subtitle: stopE1.subtitle,
      kind: stopE1.kind,
      nextIds: ['node_m2'],
    }),
    attachIncident({
      id: 'node_e2',
      row: 1,
      label: stopE2.label,
      subtitle: stopE2.subtitle,
      kind: stopE2.kind,
      nextIds: ['node_m2'],
    }),
    maybeAttachHeadline(
      withWitnessTrait(
        withJuryProfile(
          withJudge(
            withWitness(
              {
                id: 'node_m2',
                row: 2,
                label: 'The Illegal Lawn Flamingo',
                subtitle: 'Misdemeanor · ADA Chad Vance',
                kind: 'TRIAL',
                trialId: 'trial_01',
                nextIds: ['node_f1', 'node_f2'],
              },
              witnessM2,
            ),
            judgeM2,
          ),
          juryM2,
          seatsM2.seatIds,
        ),
        traitM2,
      ),
      0.35,
    ),
    maybeAttachHeadline(
      withTierScale(
        withWitnessTrait(
          withJuryProfile(
            withJudge(
              withWitness(
                {
                  id: 'node_f1',
                  row: 3,
                  label: 'The Embezzled Alpaca',
                  subtitle: 'Felony · Prosecutor Evelyn Cross · Courtroom A',
                  kind: 'TRIAL',
                  trialId: 'trial_02',
                  nextIds: ['node_e3', 'node_e4'],
                },
                witnessF1,
                ' · Courtroom A',
              ),
              judgeF1,
            ),
            juryF1,
            seatsF1.seatIds,
          ),
          traitF1,
        ),
        0.9,
        0.85,
      ),
      0.5,
    ),
    maybeAttachHeadline(
      withTierScale(
        withWitnessTrait(
          withJuryProfile(
            withJudge(
              withWitness(
                {
                  id: 'node_f2',
                  row: 3,
                  label: 'The Embezzled Alpaca',
                  subtitle: 'Felony · Prosecutor Evelyn Cross · Courtroom B',
                  kind: 'TRIAL',
                  trialId: 'trial_02',
                  nextIds: ['node_e3', 'node_e4'],
                },
                witnessF2,
                ' · Courtroom B',
              ),
              judgeF2,
            ),
            juryF2,
            seatsF2.seatIds,
          ),
          traitF2,
        ),
        0.9,
        0.85,
      ),
      0.5,
    ),
    attachIncident({
      id: 'node_e3',
      row: 4,
      label: stopE3.label,
      subtitle: stopE3.subtitle,
      kind: stopE3.kind,
      nextIds: ['node_f3'],
    }),
    attachIncident({
      id: 'node_e4',
      row: 4,
      label: stopE4.label,
      subtitle: stopE4.subtitle,
      kind: stopE4.kind,
      nextIds: ['node_f3'],
    }),
    maybeAttachHeadline(
      withWitnessTrait(
        withJuryProfile(
          withJudge(
            withWitness(
              {
                id: 'node_f3',
                row: 5,
                label: 'The Rug-Pulled Yacht',
                subtitle: 'Felony II · Prosecutor Evelyn Cross',
                kind: 'TRIAL',
                trialId: 'trial_02',
                nextIds: ['node_b1'],
              },
              witnessF3,
            ),
            judgeF3,
          ),
          juryF3,
          seatsF3.seatIds,
        ),
        traitF3,
      ),
      0.5,
    ),
    maybeAttachHeadline(
      withWitnessTrait(
        withJuryProfile(
          withJudge(
            withWitness(
              {
                id: 'node_b1',
                row: 6,
                label: 'The Supreme Showdown',
                subtitle: 'Boss · DA Victoria Sterling',
                kind: 'TRIAL',
                trialId: 'trial_03',
                ...(bossTwistRoll.value[0] ? { bossTwistId: bossTwistRoll.value[0].id } : {}),
                ...(difficulty === 'SUPREME' && bossTwistRoll.value[1]
                  ? { bossTwist2Id: bossTwistRoll.value[1].id }
                  : {}),
                nextIds: [],
              },
              witnessB1,
            ),
            judgeB1,
          ),
          juryB1,
          seatsB1.seatIds,
        ),
        traitB1,
      ),
      0.65,
    ),
  ];

  return { nodes, nextRngState: headlineRng };
}

export function getSelectableNodeIds(state: RunState): string[] {
  if (state.phase !== 'MAP') return [];
  if (state.currentNodeId === null) {
    return state.mapNodes.filter((n) => n.row === 0).map((n) => n.id);
  }
  const current = state.mapNodes.find((n) => n.id === state.currentNodeId);
  if (!current) return [];
  return current.nextIds.filter((id) => !state.completedNodeIds.includes(id));
}

function getUnownedRelics(state: RunState, roster: RosterData): string[] {
  return roster.relics
    .filter(
      (r) =>
        !state.relicIds.includes(r.id) &&
        (r.archetype === undefined || r.archetype === state.archetype),
    )
    .map((r) => r.id);
}

const MAX_GOTCHA_PER_RUN = 2;

function countGotchaCards(deckCardIds: string[], roster: RosterData): number {
  let total = 0;
  for (const id of deckCardIds) {
    const card = getCardById(roster, id);
    if ('isGotchaPayoff' in card && card.isGotchaPayoff === true) {
      total++;
    }
  }
  return total;
}

function rollDraftOffer(
  archetype: Archetype,
  rngState: number,
  roster: RosterData,
  isFelonyReward = false,
  deckCardIds: string[] = [],
  relicIds: string[] = [],
): { cardIds: string[]; nextRngState: number } {
  void relicIds;
  const allowGotcha = countGotchaCards(deckCardIds, roster) < MAX_GOTCHA_PER_RUN;
  const respectsGotchaCap = (c: (typeof roster.cards)[number]): boolean =>
    allowGotcha || c.isGotchaPayoff !== true;

  const sameByRarity = {
    COMMON: roster.cards
      .filter((c) => c.archetype === archetype && (c.rarity ?? 'COMMON') === 'COMMON' && respectsGotchaCap(c))
      .map((c) => c.id),
    UNCOMMON: roster.cards
      .filter((c) => c.archetype === archetype && c.rarity === 'UNCOMMON' && respectsGotchaCap(c))
      .map((c) => c.id),
    RARE: roster.cards
      .filter((c) => c.archetype === archetype && c.rarity === 'RARE' && respectsGotchaCap(c))
      .map((c) => c.id),
  };
  const neutralByRarity = {
    COMMON: roster.cards
      .filter((c) => c.archetype === 'NEUTRAL' && (c.rarity ?? 'COMMON') === 'COMMON')
      .map((c) => c.id),
    UNCOMMON: roster.cards
      .filter((c) => c.archetype === 'NEUTRAL' && c.rarity === 'UNCOMMON')
      .map((c) => c.id),
    RARE: roster.cards
      .filter((c) => c.archetype === 'NEUTRAL' && c.rarity === 'RARE')
      .map((c) => c.id),
  };
  const allSame = roster.cards
    .filter((c) => c.archetype === archetype && respectsGotchaCap(c))
    .map((c) => c.id);
  const allFallback = roster.cards.filter(respectsGotchaCap).map((c) => c.id);

  let stateRng = rngState;
  const sSameC = shuffle(sameByRarity.COMMON, stateRng);
  const sSameU = shuffle(sameByRarity.UNCOMMON, sSameC.nextState);
  const sSameR = shuffle(sameByRarity.RARE, sSameU.nextState);
  const sNeuC = shuffle(neutralByRarity.COMMON, sSameR.nextState);
  const sNeuU = shuffle(neutralByRarity.UNCOMMON, sNeuC.nextState);
  const sNeuR = shuffle(neutralByRarity.RARE, sNeuU.nextState);
  const sAllSame = shuffle(allSame, sNeuR.nextState);
  const sFallback = shuffle(allFallback, sAllSame.nextState);
  stateRng = sFallback.nextState;

  const offer: string[] = [];
  const tryPush = (pool: string[]) => {
    for (const id of pool) {
      if (!offer.includes(id)) {
        offer.push(id);
        return true;
      }
    }
    return false;
  };

  // Independent rarity roll per slot:
  //   Misdemeanor: 68% COMMON / 25% UNCOMMON / 7% RARE
  //   Felony:      45% COMMON / 38% UNCOMMON / 17% RARE
  const rollRarity = (): 'COMMON' | 'UNCOMMON' | 'RARE' => {
    const r = nextFloat(stateRng);
    stateRng = r.nextState;
    if (isFelonyReward) {
      if (r.value < 0.17) return 'RARE';
      if (r.value < 0.55) return 'UNCOMMON';
      return 'COMMON';
    }
    if (r.value < 0.07) return 'RARE';
    if (r.value < 0.32) return 'UNCOMMON';
    return 'COMMON';
  };

  const pushFromFamily = (isNeutral: boolean) => {
    const rarity = rollRarity();
    const pools = isNeutral
      ? { COMMON: sNeuC.value, UNCOMMON: sNeuU.value, RARE: sNeuR.value }
      : { COMMON: sSameC.value, UNCOMMON: sSameU.value, RARE: sSameR.value };
    const fallbacks = isNeutral
      ? { COMMON: sSameC.value, UNCOMMON: sSameU.value, RARE: sSameR.value }
      : { COMMON: sNeuC.value, UNCOMMON: sNeuU.value, RARE: sNeuR.value };
    const order: Array<'COMMON' | 'UNCOMMON' | 'RARE'> =
      rarity === 'RARE'
        ? ['RARE', 'UNCOMMON', 'COMMON']
        : rarity === 'UNCOMMON'
          ? ['UNCOMMON', 'COMMON', 'RARE']
          : ['COMMON', 'UNCOMMON', 'RARE'];
    for (const tier of order) {
      if (tryPush(pools[tier])) return true;
    }
    for (const tier of order) {
      if (tryPush(fallbacks[tier])) return true;
    }
    return false;
  };

  // Organic slot mix:
  //   Slot 1: 100% same-archetype
  //   Slot 2: 55% same-archetype / 45% NEUTRAL
  //   Slot 3: 25% same-archetype / 75% NEUTRAL
  const slot2Roll = nextFloat(stateRng);
  stateRng = slot2Roll.nextState;
  const slot3Roll = nextFloat(stateRng);
  stateRng = slot3Roll.nextState;

  pushFromFamily(false);
  pushFromFamily(slot2Roll.value >= 0.55);
  pushFromFamily(slot3Roll.value >= 0.25);

  while (offer.length < 3) {
    if (!tryPush(sAllSame.value) && !tryPush(sFallback.value)) break;
  }

  return { cardIds: offer, nextRngState: stateRng };
}

function buildEventOptions(
  node: DocketNode,
  state: RunState,
  roster: RosterData,
): { options: RunEventOption[]; nextRngState: number; title?: string; flavor?: string } {
  if (node.kind === 'COURTHOUSE_EVENT') {
    const evtId = node.courthouseEventId ?? roster.courthouseEvents[0]!.id;
    const def = getCourthouseEventById(roster, evtId);
    const options: RunEventOption[] = def.options.map((opt) => ({
      id: opt.id,
      label: opt.label,
      description: opt.description,
      ...(opt.isWalkAway !== undefined ? { isWalkAway: opt.isWalkAway } : {}),
      ...(opt.gamble !== undefined ? { gamble: opt.gamble } : {}),
      ...(opt.outcome !== undefined ? { outcome: opt.outcome } : {}),
    }));
    return { options, nextRngState: state.rngState, title: def.title, flavor: def.flavor };
  }

  const unowned = shuffle(getUnownedRelics(state, roster), state.rngState);
  const relicA = unowned.value[0];
  const relicB = unowned.value[1];

  if (node.kind === 'RELIC_CACHE') {
    const options: RunEventOption[] = [];
    if (relicA !== undefined) {
      const def = roster.relics.find((r) => r.id === relicA);
      options.push({
        id: 'take_relic_a',
        label: def?.name ?? relicA,
        description: def?.effect ?? 'Add item to your stash.',
        relicId: relicA,
      });
    }
    if (relicB !== undefined) {
      const def = roster.relics.find((r) => r.id === relicB);
      options.push({
        id: 'take_relic_b',
        label: def?.name ?? relicB,
        description: def?.effect ?? 'Add item to your stash.',
        relicId: relicB,
      });
    }
    if (state.sweat > 0) {
      options.push({
        id: 'take_recess',
        label: 'Take a Recess',
        description: `Skip the locker and catch your breath: clear all ${state.sweat} Sweat.`,
        clearSweat: true,
      });
    } else if (state.upgradedDeckIndices.length < state.deckCardIds.length) {
      options.push({
        id: 'notarize_card',
        label: 'Notarize a Card (+)',
        description: 'Permanently upgrade 1 card in your deck (+3 Jury/Block/Poise or +1 Evidence).',
        opensUpgrade: true,
      });
    }
    return { options, nextRngState: unowned.nextState };
  }

  if (node.kind === 'PURGE') {
    return {
      options: [
        {
          id: 'open_purge',
          label: 'Shred 1 Card',
          description: 'Permanently remove a weak or unwanted card from your deck.',
          opensPurge: true,
        },
      ],
      nextRngState: unowned.nextState,
    };
  }

  if (node.kind === 'NOTARIZE') {
    return {
      options: [
        {
          id: 'notarize_card',
          label: 'Notarize a Card (+)',
          description: 'Permanently upgrade 1 card in your deck (+3 Jury/Block/Poise or +1 Evidence).',
          opensUpgrade: true,
        },
      ],
      nextRngState: unowned.nextState,
    };
  }

  if (node.kind === 'RECESS') {
    const options: RunEventOption[] = [];
    if (state.sweat > 0) {
      options.push({
        id: 'take_recess',
        label: 'Power Nap in Chambers',
        description: `Clear all ${state.sweat} Sweat before the next trial.`,
        clearSweat: true,
      });
    }
    options.push({
      id: 'deal_composure',
      label: 'Steel Your Nerves',
      description: 'Gain +10 Max Sweat capacity for the rest of the run.',
      maxSweatDelta: 10,
    });
    if (state.upgradedDeckIndices.length < state.deckCardIds.length) {
      options.push({
        id: 'notarize_card',
        label: 'Review Case Notes (+)',
        description: 'Permanently upgrade 1 card in your deck.',
        opensUpgrade: true,
      });
    }
    return { options, nextRngState: unowned.nextState };
  }

  // PLEA_BARGAIN — tightened to 3 sharp choices
  const options: RunEventOption[] = [];
  if (relicA !== undefined) {
    const def = roster.relics.find((r) => r.id === relicA);
    const effectText = (def?.effect ?? '').replace(/\.+$/, '');
    options.push({
      id: 'deal_relic_for_sweat',
      label: `Backroom Favor: ${def?.name ?? relicA}`,
      description: effectText
        ? `Gain ${def?.name ?? relicA} (${effectText}). Penalty: -5 Max Sweat.`
        : `Gain ${def?.name ?? relicA}. Penalty: -5 Max Sweat.`,
      relicId: relicA,
      maxSweatDelta: -5,
    });
  }
  if (state.upgradedDeckIndices.length < state.deckCardIds.length) {
    options.push({
      id: 'notarize_card',
      label: 'Notarize a Card (+)',
      description: 'Permanently upgrade 1 card in your deck (+3 Jury/Block/Poise or +1 Evidence).',
      opensUpgrade: true,
    });
  }
  if (state.sweat > 0) {
    options.push({
      id: 'take_recess',
      label: 'Take a Recess',
      description: `Skip the deal and catch your breath: clear all ${state.sweat} Sweat.`,
      clearSweat: true,
    });
  } else {
    options.push({
      id: 'deal_composure',
      label: 'Take a Continuance',
      description: 'Steady your nerves: gain +8 Max Sweat capacity for the rest of the run.',
      maxSweatDelta: 8,
    });
  }

  return { options, nextRngState: unowned.nextState };
}

export function createRunState(
  roster: RosterData,
  options: { seed: number; archetype: Archetype; difficulty?: RunDifficulty },
): RunDispatchResult {
  const starter = roster.starterDecks[options.archetype];
  const normalizedSeed = options.seed >>> 0;
  const difficulty: RunDifficulty = options.difficulty ?? 'STANDARD';
  const builtMap = buildDocketMap(roster, normalizedSeed, difficulty);

  const state: RunState = {
    seed: normalizedSeed,
    rngState: builtMap.nextRngState,
    archetype: options.archetype,
    difficulty,
    phase: 'MAP',
    deckCardIds: [...starter.cardIds],
    upgradedDeckIndices: [],
    relicIds: [starter.startingRelicId],
    sweat: 0,
    maxSweat: 50,
    maxEnergy: 3,
    mapNodes: builtMap.nodes,
    currentNodeId: null,
    completedNodeIds: [],
    activeCombat: null,
    draftOffer: [],
    draftRelicOffer: null,
    eventOptions: [],
    eventTitle: null,
    eventFlavor: null,
    eventResult: null,
    purgeMode: false,
    upgradeMode: false,
    trialsWon: 0,
    totalTurns: 0,
    totalSanctions: 0,
    runLog: [`Run #${normalizedSeed} started as ${options.archetype}.`],
  };

  return {
    state,
    events: [{ type: 'RUN_STARTED', seed: normalizedSeed, archetype: options.archetype }],
    combatEvents: [],
  };
}

function advanceNodeCompleted(state: RunState, nodeId: string): RunState {
  const completedNodeIds = state.completedNodeIds.includes(nodeId)
    ? state.completedNodeIds
    : [...state.completedNodeIds, nodeId];
  return {
    ...state,
    phase: 'MAP',
    completedNodeIds,
    activeCombat: null,
    draftOffer: [],
    draftRelicOffer: null,
    eventOptions: [],
    eventTitle: null,
    eventFlavor: null,
    eventResult: null,
    purgeMode: false,
    upgradeMode: false,
  };
}

function resolveCourthouseOutcome(
  state: RunState,
  outcome: CourthouseEventOutcome,
  roster: RosterData,
): { nextState: RunState; result: RunEventResult; events: RunEvent[] } {
  let rngState = state.rngState;
  let maxSweat = state.maxSweat;
  let sweat = state.sweat;
  let relicIds = state.relicIds;
  let deckCardIds = state.deckCardIds;
  let upgradedDeckIndices = state.upgradedDeckIndices;
  const chips: string[] = [];
  const events: RunEvent[] = [];
  let grantedCardId: string | undefined;

  if (outcome.maxSweatDelta !== undefined && outcome.maxSweatDelta !== 0) {
    maxSweat = Math.max(15, maxSweat + outcome.maxSweatDelta);
    chips.push(
      outcome.maxSweatDelta > 0
        ? `+${outcome.maxSweatDelta} Max Sweat`
        : `${outcome.maxSweatDelta} Max Sweat`,
    );
  }

  if (outcome.clearSweat) {
    if (sweat > 0) {
      chips.push(`Cleared ${sweat} Sweat`);
      sweat = 0;
    } else if (outcome.fallbackMaxSweatIfRested) {
      maxSweat += outcome.fallbackMaxSweatIfRested;
      chips.push(`+${outcome.fallbackMaxSweatIfRested} Max Sweat`);
    }
  } else if (outcome.sweatDelta !== undefined && outcome.sweatDelta !== 0) {
    if (outcome.sweatDelta < 0 && sweat === 0 && outcome.fallbackMaxSweatIfRested) {
      maxSweat += outcome.fallbackMaxSweatIfRested;
      chips.push(`+${outcome.fallbackMaxSweatIfRested} Max Sweat`);
    } else {
      const prev = sweat;
      sweat = Math.max(0, Math.min(maxSweat - 1, sweat + outcome.sweatDelta));
      const actual = sweat - prev;
      if (actual > 0) chips.push(`+${actual} Sweat`);
      else if (actual < 0) chips.push(`${actual} Sweat`);
    }
  } else {
    sweat = Math.min(maxSweat - 1, sweat);
  }

  if (outcome.grantRandomRelic) {
    const unowned = shuffle(
      getUnownedRelics({ ...state, relicIds }, roster),
      rngState,
    );
    rngState = unowned.nextState;
    const picked = unowned.value[0];
    if (picked !== undefined) {
      relicIds = [...relicIds, picked];
      const def = roster.relics.find((r) => r.id === picked);
      chips.push(`Stash: ${def?.name ?? picked}`);
      events.push({ type: 'RELIC_ACQUIRED', relicId: picked });
    } else {
      maxSweat += 5;
      chips.push('+5 Max Sweat');
    }
  }

  if (outcome.grantRandomRareCard) {
    const allowGotcha = countGotchaCards(deckCardIds, roster) < MAX_GOTCHA_PER_RUN;
    const respectsGotchaCap = (c: (typeof roster.cards)[number]): boolean =>
      allowGotcha || c.isGotchaPayoff !== true;
    const rarePool = roster.cards
      .filter((c) => c.archetype === state.archetype && c.rarity === 'RARE' && respectsGotchaCap(c))
      .map((c) => c.id);
    const fallbackPool = roster.cards
      .filter((c) => c.archetype === state.archetype && c.rarity === 'UNCOMMON' && respectsGotchaCap(c))
      .map((c) => c.id);
    const pool = rarePool.length > 0 ? rarePool : fallbackPool;
    const rolled = shuffle(pool, rngState);
    rngState = rolled.nextState;
    const cardId = rolled.value[0];
    if (cardId !== undefined) {
      deckCardIds = [...deckCardIds, cardId];
      grantedCardId = cardId;
      const cardDef = getCardById(roster, cardId);
      chips.push(`Added: ${cardDef.name}`);
      events.push({ type: 'CARD_DRAFTED', cardId });
    }
  }

  if (outcome.notarizeRandomCard) {
    const candidates = deckCardIds
      .map((_, i) => i)
      .filter((i) => !upgradedDeckIndices.includes(i));
    if (candidates.length > 0) {
      const rolled = shuffle(candidates, rngState);
      rngState = rolled.nextState;
      const idx = rolled.value[0]!;
      upgradedDeckIndices = [...upgradedDeckIndices, idx].sort((a, b) => a - b);
      const cardId = deckCardIds[idx]!;
      const cardDef = getCardById(roster, cardId);
      chips.push(`Notarized: ${cardDef.name}+`);
      events.push({ type: 'CARD_UPGRADED', cardId, deckIndex: idx });
    } else {
      maxSweat += 5;
      chips.push('+5 Max Sweat');
    }
  }

  const pendingPurge = outcome.opensPurge === true && deckCardIds.length > 1;
  if (pendingPurge) {
    chips.push('Shred 1 Card');
  }

  const result: RunEventResult = {
    title: outcome.title,
    summary: outcome.summary,
    tone: outcome.tone,
    chips,
    ...(pendingPurge ? { pendingPurge: true } : {}),
    ...(grantedCardId !== undefined ? { grantedCardId } : {}),
  };

  events.push({
    type: 'COURTHOUSE_EVENT_RESOLVED',
    title: outcome.title,
    tone: outcome.tone,
  });

  return {
    nextState: {
      ...state,
      rngState,
      sweat,
      maxSweat,
      relicIds,
      deckCardIds,
      upgradedDeckIndices,
      eventResult: result,
      runLog: [...state.runLog, `${outcome.title}: ${outcome.summary}`],
    },
    result,
    events,
  };
}

const MAX_RUN_LOG = 40;

export function dispatchRun(
  state: RunState,
  action: RunAction,
  roster: RosterData,
): RunDispatchResult {
  const result = dispatchRunInner(state, action, roster);
  if (result.state.runLog.length <= MAX_RUN_LOG) return result;
  return {
    ...result,
    state: {
      ...result.state,
      runLog: result.state.runLog.slice(-MAX_RUN_LOG),
    },
  };
}

function dispatchRunInner(
  state: RunState,
  action: RunAction,
  roster: RosterData,
): RunDispatchResult {
  switch (action.type) {
    case 'SELECT_NODE': {
      const selectable = getSelectableNodeIds(state);
      if (!selectable.includes(action.nodeId)) {
        return { state, events: [], combatEvents: [] };
      }
      const node = state.mapNodes.find((n) => n.id === action.nodeId);
      if (!node) return { state, events: [], combatEvents: [] };

      const events: RunEvent[] = [{ type: 'NODE_ENTERED', nodeId: node.id, kind: node.kind }];

      if (node.kind === 'TRIAL') {
        const trialId = node.trialId;
        if (!trialId) throw new Error(`Trial node "${node.id}" missing trialId`);
        const combatInit = createCombatState(roster, {
          seed: state.rngState,
          archetype: state.archetype,
          trialId,
          deckCardIds: state.deckCardIds,
          upgradedDeckIndices: state.upgradedDeckIndices,
          relicIds: state.relicIds,
          maxSweat: state.maxSweat,
          startingSweat: state.sweat,
          maxEnergy: state.maxEnergy,
          ...(node.judgeName !== undefined ? { judgeName: node.judgeName } : {}),
          ...(node.judgeRuleId !== undefined ? { judgeRuleId: node.judgeRuleId } : {}),
          ...(node.judgeRuleSummary !== undefined
            ? { judgeRuleSummary: node.judgeRuleSummary }
            : {}),
          ...(node.juryProfileId !== undefined ? { juryProfileId: node.juryProfileId } : {}),
          ...(node.juryProfileName !== undefined ? { juryProfileName: node.juryProfileName } : {}),
          ...(node.juryProfileSummary !== undefined
            ? { juryProfileSummary: node.juryProfileSummary }
            : {}),
          ...(node.juryTargetMultiplier !== undefined || state.difficulty === 'SUPREME'
            ? {
                juryTargetMultiplier:
                  (node.juryTargetMultiplier ?? 1) * (state.difficulty === 'SUPREME' ? 1.1 : 1),
              }
            : {}),
          ...(FEATURES.jurorSeatPerks && node.jurorSeatIds !== undefined
            ? { jurorSeatIds: node.jurorSeatIds }
            : {}),
          ...(node.witnessTraitId !== undefined ? { witnessTraitId: node.witnessTraitId } : {}),
          ...(node.witnessTraitName !== undefined
            ? { witnessTraitName: node.witnessTraitName }
            : {}),
          ...(node.witnessTraitSummary !== undefined
            ? { witnessTraitSummary: node.witnessTraitSummary }
            : {}),
          ...(node.witnessMaxMultiplier !== undefined || state.difficulty === 'SUPREME'
            ? {
                witnessMaxMultiplier:
                  (node.witnessMaxMultiplier ?? 1) * (state.difficulty === 'SUPREME' ? 1.12 : 1),
              }
            : {}),
          ...(node.witnessId !== undefined ? { witnessId: node.witnessId } : {}),
          ...(node.bossTwistId !== undefined ? { bossTwistId: node.bossTwistId } : {}),
          ...(node.bossTwist2Id !== undefined ? { bossTwist2Id: node.bossTwist2Id } : {}),
          ...(node.mediaHeadlineId !== undefined ? { mediaHeadlineId: node.mediaHeadlineId } : {}),
          ...(node.mediaHeadlineText !== undefined
            ? { mediaHeadlineText: node.mediaHeadlineText }
            : {}),
        });
        let nextMapNodes = state.mapNodes;
        if (node.row === 3 && combatInit.state.witnessId) {
          const otherFelonyWitness = roster.witnesses.find(
            (w) => w.tier === 'FELONY' && w.id !== combatInit.state.witnessId,
          );
          if (otherFelonyWitness) {
            nextMapNodes = state.mapNodes.map((n) =>
              n.id === 'node_f3' ? withWitness(n, otherFelonyWitness) : n,
            );
          }
        }
        return {
          state: {
            ...state,
            mapNodes: nextMapNodes,
            rngState: combatInit.state.rngState,
            phase: 'COMBAT',
            currentNodeId: node.id,
            activeCombat: combatInit.state,
            runLog: [...state.runLog, `Entered trial: ${node.label}.`],
          },
          events,
          combatEvents: combatInit.events,
        };
      }

      const built = buildEventOptions(node, state, roster);
      return {
        state: {
          ...state,
          rngState: built.nextRngState,
          phase: 'EVENT',
          currentNodeId: node.id,
          eventOptions: built.options,
          eventTitle: built.title ?? null,
          eventFlavor: built.flavor ?? null,
          eventResult: null,
          purgeMode: node.kind === 'PURGE',
          upgradeMode: node.kind === 'NOTARIZE',
          runLog: [...state.runLog, `Entered stop: ${built.title ?? node.label}.`],
        },
        events,
        combatEvents: [],
      };
    }

    case 'COMBAT_ACTION': {
      if (state.phase !== 'COMBAT' || !state.activeCombat) {
        return { state, events: [], combatEvents: [] };
      }
      const combatResult = dispatch(state.activeCombat, action.action, roster);
      const nextCombat = combatResult.state;
      const runEvents: RunEvent[] = [];

      if (nextCombat.phase === 'VICTORY') {
        const nodeId = state.currentNodeId;
        const currentNode = state.mapNodes.find((n) => n.id === nodeId);
        const isFinalBoss = currentNode !== undefined && currentNode.nextIds.length === 0;
        const nextTrialsWon = state.trialsWon + 1;
        const nextTotalTurns = state.totalTurns + nextCombat.turn;
        const nextTotalSanctions = state.totalSanctions + nextCombat.sanctionsCount;
        const completedNodeIds =
          nodeId && !state.completedNodeIds.includes(nodeId)
            ? [...state.completedNodeIds, nodeId]
            : state.completedNodeIds;

        const carryRatio = state.difficulty === 'SUPREME' ? 0.55 : 0.4;
        const carriedSweat = Math.floor(nextCombat.sweat * carryRatio);

        if (isFinalBoss) {
          runEvents.push({
            type: 'RUN_ENDED',
            outcome: 'VICTORY',
            trialsWon: nextTrialsWon,
            totalTurns: nextTotalTurns,
          });
          return {
            state: {
              ...state,
              rngState: nextCombat.rngState,
              phase: 'RUN_VICTORY',
              completedNodeIds,
              activeCombat: nextCombat,
              sweat: carriedSweat,
              trialsWon: nextTrialsWon,
              totalTurns: nextTotalTurns,
              totalSanctions: nextTotalSanctions,
              runLog: [...state.runLog, 'Won the Supreme Showdown! Run victory!'],
            },
            events: runEvents,
            combatEvents: combatResult.events,
          };
        }

        const isFelonyReward = currentNode?.row === 3 || currentNode?.id === 'node_f3';
        const draft = rollDraftOffer(
          state.archetype,
          nextCombat.rngState,
          roster,
          isFelonyReward,
          state.deckCardIds,
          state.relicIds,
        );
        // Ensure Felony II (node_f3) always faces the OTHER Felony witness
        let nextMapNodes = state.mapNodes;
        if (currentNode?.row === 3 && nextCombat.witnessId) {
          const otherFelonyWitness = roster.witnesses.find(
            (w) => w.tier === 'FELONY' && w.id !== nextCombat.witnessId,
          );
          if (otherFelonyWitness) {
            nextMapNodes = state.mapNodes.map((n) =>
              n.id === 'node_f3' ? withWitness(n, otherFelonyWitness) : n,
            );
          }
        }
        let nextRngState = draft.nextRngState;
        let draftRelicOffer: string | null = null;
        if (isFelonyReward) {
          const unowned = shuffle(getUnownedRelics(state, roster), nextRngState);
          nextRngState = unowned.nextState;
          draftRelicOffer = unowned.value[0] ?? null;
        }
        runEvents.push({
          type: 'DRAFT_OPENED',
          cardIds: draft.cardIds,
          relicId: draftRelicOffer,
        });

        return {
          state: {
            ...state,
            rngState: nextRngState,
            phase: 'DRAFT',
            mapNodes: nextMapNodes,
            completedNodeIds,
            activeCombat: nextCombat,
            sweat: carriedSweat,
            draftOffer: draft.cardIds,
            draftRelicOffer,
            trialsWon: nextTrialsWon,
            totalTurns: nextTotalTurns,
            totalSanctions: nextTotalSanctions,
            runLog: [
              ...state.runLog,
              carriedSweat > 0
                ? `Won ${currentNode?.label ?? 'trial'}! Cooled off to ${carriedSweat}/${state.maxSweat} Sweat.`
                : `Won ${currentNode?.label ?? 'trial'}! Pick a reward.`,
            ],
          },
          events: runEvents,
          combatEvents: combatResult.events,
        };
      }

      if (nextCombat.phase === 'DEFEAT') {
        const nextTotalTurns = state.totalTurns + nextCombat.turn;
        const nextTotalSanctions = state.totalSanctions + nextCombat.sanctionsCount;
        runEvents.push({
          type: 'RUN_ENDED',
          outcome: 'DEFEAT',
          trialsWon: state.trialsWon,
          totalTurns: nextTotalTurns,
        });
        return {
          state: {
            ...state,
            rngState: nextCombat.rngState,
            phase: 'RUN_DEFEAT',
            activeCombat: nextCombat,
            sweat: nextCombat.sweat,
            totalTurns: nextTotalTurns,
            totalSanctions: nextTotalSanctions,
            runLog: [...state.runLog, 'Held in contempt! Run ended.'],
          },
          events: runEvents,
          combatEvents: combatResult.events,
        };
      }

      return {
        state: {
          ...state,
          rngState: nextCombat.rngState,
          activeCombat: nextCombat,
        },
        events: runEvents,
        combatEvents: combatResult.events,
      };
    }

    case 'CLAIM_DRAFT_RELIC': {
      if (state.phase !== 'DRAFT' || state.draftRelicOffer === null) {
        return { state, events: [], combatEvents: [] };
      }
      const relicId = state.draftRelicOffer;
      const relicIds = state.relicIds.includes(relicId)
        ? state.relicIds
        : [...state.relicIds, relicId];
      return {
        state: {
          ...state,
          relicIds,
          draftRelicOffer: null,
          runLog: [...state.runLog, `Claimed bonus stash: ${relicId}.`],
        },
        events: [{ type: 'RELIC_ACQUIRED', relicId }],
        combatEvents: [],
      };
    }

    case 'PICK_DRAFT_CARD': {
      if (state.phase !== 'DRAFT' || !state.draftOffer.includes(action.cardId)) {
        return { state, events: [], combatEvents: [] };
      }
      const card = getCardById(roster, action.cardId);
      const nodeId = state.currentNodeId ?? '';
      const autoRelicId = state.draftRelicOffer;
      const relicIds =
        autoRelicId !== null && !state.relicIds.includes(autoRelicId)
          ? [...state.relicIds, autoRelicId]
          : state.relicIds;
      const events: RunEvent[] = [];
      if (autoRelicId !== null) {
        events.push({ type: 'RELIC_ACQUIRED', relicId: autoRelicId });
      }
      events.push({ type: 'CARD_DRAFTED', cardId: card.id });
      const runLog =
        autoRelicId !== null
          ? [...state.runLog, `Claimed bonus stash: ${autoRelicId}.`, `Drafted ${card.name}.`]
          : [...state.runLog, `Drafted ${card.name}.`];
      return {
        state: {
          ...advanceNodeCompleted(state, nodeId),
          deckCardIds: [...state.deckCardIds, card.id],
          relicIds,
          runLog,
        },
        events,
        combatEvents: [],
      };
    }

    case 'SKIP_DRAFT': {
      if (state.phase !== 'DRAFT') {
        return { state, events: [], combatEvents: [] };
      }
      const nodeId = state.currentNodeId ?? '';
      const autoRelicId = state.draftRelicOffer;
      const relicIds =
        autoRelicId !== null && !state.relicIds.includes(autoRelicId)
          ? [...state.relicIds, autoRelicId]
          : state.relicIds;
      const events: RunEvent[] =
        autoRelicId !== null ? [{ type: 'RELIC_ACQUIRED', relicId: autoRelicId }] : [];
      const runLog =
        autoRelicId !== null
          ? [...state.runLog, `Claimed bonus stash: ${autoRelicId}.`, 'Skipped card draft.']
          : [...state.runLog, 'Skipped card draft.'];
      return {
        state: {
          ...advanceNodeCompleted(state, nodeId),
          relicIds,
          runLog,
        },
        events,
        combatEvents: [],
      };
    }

    case 'CHOOSE_EVENT_OPTION': {
      if (state.phase !== 'EVENT' || state.eventResult !== null) {
        return { state, events: [], combatEvents: [] };
      }
      const option = state.eventOptions.find((o) => o.id === action.optionId);
      if (!option) return { state, events: [], combatEvents: [] };

      if (option.isWalkAway) {
        const nodeId = state.currentNodeId ?? '';
        return {
          state: {
            ...advanceNodeCompleted(state, nodeId),
            runLog: [...state.runLog, `Passed: ${option.label}.`],
          },
          events: [],
          combatEvents: [],
        };
      }

      if (option.gamble) {
        const roll = nextFloat(state.rngState);
        const pickedOutcome =
          roll.value < option.gamble.winChance ? option.gamble.win : option.gamble.lose;
        const resolved = resolveCourthouseOutcome(
          { ...state, rngState: roll.nextState },
          pickedOutcome,
          roster,
        );
        return {
          state: resolved.nextState,
          events: resolved.events,
          combatEvents: [],
        };
      }

      if (option.outcome) {
        const resolved = resolveCourthouseOutcome(state, option.outcome, roster);
        return {
          state: resolved.nextState,
          events: resolved.events,
          combatEvents: [],
        };
      }

      if (option.opensPurge) {
        return {
          state: { ...state, purgeMode: true, upgradeMode: false },
          events: [],
          combatEvents: [],
        };
      }
      if (option.opensUpgrade) {
        return {
          state: { ...state, upgradeMode: true, purgeMode: false },
          events: [],
          combatEvents: [],
        };
      }

      const events: RunEvent[] = [{ type: 'PLEA_SIGNED', label: option.label }];
      let relicIds = state.relicIds;
      if (option.relicId !== undefined && !relicIds.includes(option.relicId)) {
        relicIds = [...relicIds, option.relicId];
        events.push({ type: 'RELIC_ACQUIRED', relicId: option.relicId });
      }
      const maxSweat = Math.max(15, state.maxSweat + (option.maxSweatDelta ?? 0));
      const sweat = option.clearSweat
        ? 0
        : Math.max(0, Math.min(maxSweat - 1, state.sweat + (option.sweatDelta ?? 0)));
      const deckCardIds =
        option.addCardId !== undefined
          ? [...state.deckCardIds, option.addCardId]
          : state.deckCardIds;
      const nodeId = state.currentNodeId ?? '';

      return {
        state: {
          ...advanceNodeCompleted(state, nodeId),
          relicIds,
          sweat,
          maxSweat,
          deckCardIds,
          runLog: [...state.runLog, `Chose: ${option.label}.`],
        },
        events,
        combatEvents: [],
      };
    }

    case 'PURGE_CARD': {
      if (state.phase !== 'EVENT' || !state.purgeMode) {
        return { state, events: [], combatEvents: [] };
      }
      const removed = state.deckCardIds[action.deckIndex];
      if (removed === undefined || state.deckCardIds.length <= 1) {
        return { state, events: [], combatEvents: [] };
      }
      const nextDeck = state.deckCardIds.filter((_, idx) => idx !== action.deckIndex);
      const nextUpgraded = state.upgradedDeckIndices
        .filter((idx) => idx !== action.deckIndex)
        .map((idx) => (idx > action.deckIndex ? idx - 1 : idx));
      const nodeId = state.currentNodeId ?? '';
      return {
        state: {
          ...advanceNodeCompleted(state, nodeId),
          deckCardIds: nextDeck,
          upgradedDeckIndices: nextUpgraded,
          runLog: [...state.runLog, `Purged ${removed} from deck.`],
        },
        events: [{ type: 'CARD_PURGED', cardId: removed }],
        combatEvents: [],
      };
    }

    case 'UPGRADE_CARD': {
      if (state.phase !== 'EVENT' || !state.upgradeMode) {
        return { state, events: [], combatEvents: [] };
      }
      const targetId = state.deckCardIds[action.deckIndex];
      if (targetId === undefined || state.upgradedDeckIndices.includes(action.deckIndex)) {
        return { state, events: [], combatEvents: [] };
      }
      const card = getCardById(roster, targetId);
      const nodeId = state.currentNodeId ?? '';
      return {
        state: {
          ...advanceNodeCompleted(state, nodeId),
          upgradedDeckIndices: [...state.upgradedDeckIndices, action.deckIndex].sort((a, b) => a - b),
          runLog: [...state.runLog, `Notarized ${card.name}+.`],
        },
        events: [{ type: 'CARD_UPGRADED', cardId: targetId, deckIndex: action.deckIndex }],
        combatEvents: [],
      };
    }

    case 'DISMISS_EVENT_RESULT': {
      if (state.phase !== 'EVENT' || state.eventResult === null) {
        return { state, events: [], combatEvents: [] };
      }
      if (state.eventResult.pendingPurge) {
        return {
          state: {
            ...state,
            eventResult: null,
            purgeMode: true,
            upgradeMode: false,
          },
          events: [],
          combatEvents: [],
        };
      }
      const nodeId = state.currentNodeId ?? '';
      return {
        state: advanceNodeCompleted(state, nodeId),
        events: [],
        combatEvents: [],
      };
    }

    case 'SKIP_EVENT': {
      if (state.phase !== 'EVENT') {
        return { state, events: [], combatEvents: [] };
      }
      const nodeId = state.currentNodeId ?? '';
      return {
        state: {
          ...advanceNodeCompleted(state, nodeId),
          runLog: [...state.runLog, 'Passed on docket stop.'],
        },
        events: [],
        combatEvents: [],
      };
    }
  }
}

export function assertRunInvariants(state: RunState): void {
  const failures: string[] = [];
  if (state.maxSweat < 15) {
    failures.push(`maxSweat too low: ${state.maxSweat}`);
  }
  if (state.sweat < 0) {
    failures.push(`sweat negative: ${state.sweat}`);
  }
  if (state.phase !== 'RUN_DEFEAT' && state.sweat >= state.maxSweat) {
    failures.push(`sweat (${state.sweat}) >= maxSweat (${state.maxSweat}) while run is active`);
  }
  if (state.deckCardIds.length < 1) {
    failures.push('deck cannot be empty');
  }
  if (new Set(state.relicIds).size !== state.relicIds.length) {
    failures.push(`duplicate relicIds: ${state.relicIds.join(', ')}`);
  }
  if (new Set(state.upgradedDeckIndices).size !== state.upgradedDeckIndices.length) {
    failures.push(`duplicate upgradedDeckIndices: ${state.upgradedDeckIndices.join(', ')}`);
  }
  for (const idx of state.upgradedDeckIndices) {
    if (idx < 0 || idx >= state.deckCardIds.length) {
      failures.push(`upgradedDeckIndex out of range: ${idx}`);
    }
  }
  if (state.phase === 'DRAFT') {
    if (new Set(state.draftOffer).size !== state.draftOffer.length) {
      failures.push(`duplicate draftOffer cards: ${state.draftOffer.join(', ')}`);
    }
  }
  if (failures.length > 0) {
    throw new Error(`Run invariant violation:\n- ${failures.join('\n- ')}`);
  }
}
