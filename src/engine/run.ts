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
import { getCardById, getCourthouseEventById, getStarterDeckNeutralPool } from './dataLoader';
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
  | 'INTER_ACT'
  | 'RUN_VICTORY'
  | 'RUN_DEFEAT';

export type DocketNodeKind =
  | 'TRIAL'
  | 'PLEA_BARGAIN'
  | 'RELIC_CACHE'
  | 'PURGE'
  | 'NOTARIZE'
  | 'RECESS'
  | 'SUPPLY_DROP'
  | 'COURTHOUSE_EVENT';

export type CaseTrackId =
  | 'PUBLIC'
  | 'STANDARD'
  | 'BACKROOM'
  | 'GAUNTLET'
  | 'PLEA_CHAIN'
  | 'DISCOVERY';

export type TrackMutatorId = 'PRESS_CIRCUS' | 'HIGH_BOUNTY' | 'DOUBLE_QUIRK' | 'RECOVERY';

export interface DocketNode {
  id: string;
  row: number;
  col?: number;
  heatDelta?: number;
  label: string;
  subtitle: string;
  kind: DocketNodeKind;
  trackId?: CaseTrackId;
  legIndex?: number;
  trackHeatDelta?: number;
  trackMutator?: TrackMutatorId;
  isSealedStop?: boolean;
  isElite?: boolean;
  guaranteedRareDraft?: boolean;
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
  secondWitnessTraitId?: WitnessTraitId;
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

export function getTotalTrialCount(
  state: Pick<RunState, 'mapNodes'> & Partial<Pick<RunState, 'completedNodeIds' | 'trialsWon'>>,
): number {
  const isContinuousDag = state.mapNodes.some((n) => n.col !== undefined);
  if (isContinuousDag) {
    const bossCleared =
      state.completedNodeIds?.some(
        (id) => state.mapNodes.find((n) => n.id === id)?.nextIds.length === 0,
      ) ?? false;
    if (bossCleared && state.trialsWon !== undefined) return Math.max(1, state.trialsWon);
    // Estimate remaining trials as ~half of remaining interior rows + boss
    const maxRow = Math.max(0, ...state.mapNodes.map((n) => n.row));
    const completedRows = (state.completedNodeIds ?? [])
      .map((id) => state.mapNodes.find((n) => n.id === id)?.row ?? -1)
      .filter((r) => r >= 0);
    const curRow = completedRows.length > 0 ? Math.max(...completedRows) : -1;
    const remInterior = Math.max(0, maxRow - 1 - Math.max(0, curRow));
    const remBoss = bossCleared ? 0 : 1;
    const remOpener = curRow < 0 ? 1 : 0;
    return Math.max(1, (state.trialsWon ?? 0) + remOpener + Math.ceil(remInterior * 0.5) + remBoss);
  }
  return new Set(
    state.mapNodes
      .filter((n) => n.kind === 'TRIAL')
      .map((n) => (n.legIndex !== undefined ? `leg_${n.legIndex}` : `row_${n.row}`)),
  ).size;
}

export interface RunEventResult {
  title: string;
  summary: string;
  tone: 'GOOD' | 'BAD' | 'NEUTRAL';
  chips: string[];
  pendingPurge?: boolean;
  grantedCardId?: string;
  itemOfferId?: string | null;
}

export interface RunEventOption {
  id: string;
  label: string;
  description: string;
  relicId?: string;
  itemId?: string;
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
  act: 1 | 2;
  act2BossRelicOffer: string[];
  itemSlots: string[];
  maxItemSlots: number;
  draftItemOffer: string | null;
  isPractice: boolean;
  act1Only?: boolean;
  caseHeat: number;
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
  act1MapNodes?: DocketNode[];
  act1CompletedNodeIds?: string[];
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
  | { type: 'CLAIM_DRAFT_ITEM'; replaceSlotIndex?: number }
  | { type: 'SKIP_DRAFT_ITEM' }
  | { type: 'DISCARD_ITEM'; slotIndex: number }
  | { type: 'SKIP_DRAFT' }
  | { type: 'PICK_BOSS_RELIC'; relicId: string }
  | { type: 'SKIP_BOSS_RELIC' }
  | { type: 'CHOOSE_EVENT_OPTION'; optionId: string }
  | { type: 'RESOLVE_EVENT_ITEM'; replaceSlotIndex: number | null }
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
  | { type: 'ITEM_ACQUIRED'; itemId: string }
  | { type: 'INTER_ACT_ENTERED'; sweatCleared: number; bossRelicIds: string[] }
  | { type: 'BOSS_RELIC_PICKED'; relicId: string }
  | { type: 'ACT_2_STARTED'; seed: number }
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
  if (!FEATURES.juryProfiles || !jury) {
    return jurorSeatIds !== undefined ? { ...node, jurorSeatIds } : node;
  }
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
    witness.tier === 'FEDERAL_BOSS'
      ? 'Federal Boss'
      : witness.tier === 'FEDERAL_2'
        ? 'Appellate'
        : witness.tier === 'FEDERAL_1'
          ? 'Federal'
          : witness.tier === 'BOSS'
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
  secondTrait?: WitnessTraitDefinition | undefined,
): DocketNode {
  if (!FEATURES.witnessTraits || !trait) return node;
  const distinctSecond =
    secondTrait && secondTrait.id !== trait.id ? secondTrait : undefined;
  const mult =
    (trait.maxWitnessMultiplier ?? 1) * (distinctSecond?.maxWitnessMultiplier ?? 1);
  return {
    ...node,
    witnessTraitId: trait.id,
    ...(distinctSecond ? { secondWitnessTraitId: distinctSecond.id } : {}),
    witnessTraitName: distinctSecond ? `${trait.name} · ${distinctSecond.name}` : trait.name,
    witnessTraitSummary: distinctSecond
      ? `${trait.summary} ${distinctSecond.summary}`
      : trait.summary,
    ...(mult !== 1 ? { witnessMaxMultiplier: mult } : {}),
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

const ACT2_JUDGE_IDS = new Set(['judge_redact', 'judge_precedent', 'judge_burden']);
const ACT2_TWIST_IDS = new Set([
  'twist_injunction',
  'twist_gag_notice',
  'twist_en_banc',
  'twist_record_sealed',
]);
const ACT2_HEADLINE_IDS = new Set([
  'news_scotus_watch',
  'news_cspan_surge',
  'news_leak_scandal',
  'news_appeal_mania',
]);
const ACT2_EVENT_IDS = new Set([
  'evt_law_library',
  'evt_clerks_whisper',
  'evt_security_checkpoint',
  'evt_lobbyist_cart',
]);

export function buildDocketMap(
  roster: RosterData,
  rngState: number,
  difficulty: RunDifficulty = 'STANDARD',
  _archetype?: Archetype,
): { nodes: DocketNode[]; nextRngState: number } {
  const act1Judges = roster.judges.filter((j) => !ACT2_JUDGE_IDS.has(j.id));
  const judgePool = act1Judges.length > 0 ? act1Judges : roster.judges;
  const firstRoll = shuffle(judgePool, rngState);
  const secondRoll = shuffle(judgePool, firstRoll.nextState);
  const juryRoll = shuffle(roster.juryProfiles, secondRoll.nextState);
  const juryRoll2 = shuffle(roster.juryProfiles, juryRoll.nextState);
  const seatsM1 = rollJurorSeats(roster, juryRoll2.nextState);
  const seatsB1 = rollJurorSeats(roster, seatsM1.nextRngState);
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
  const act1Twists = roster.bossTwists.filter((t) => !ACT2_TWIST_IDS.has(t.id));
  const bossTwistRoll = shuffle(
    act1Twists.length > 0 ? act1Twists : roster.bossTwists,
    bossWitnessRoll.nextState,
  );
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
  const stopByKind = (kind: Exclude<DocketNodeKind, 'TRIAL'>) =>
    stopPool.find((s) => s.kind === kind) ?? stopPool[0]!;

  // Roll unique courthouse incidents for any COURTHOUSE_EVENT stops (hidden until tapped)
  const act1Events = roster.courthouseEvents.filter((e) => !ACT2_EVENT_IDS.has(e.id));
  const incidentRoll = shuffle(
    act1Events.length > 0 ? act1Events : roster.courthouseEvents,
    bossTwistRoll.nextState,
  );
  let incidentCursor = 0;
  const attachIncident = (node: DocketNode): DocketNode => {
    if (node.kind !== 'COURTHOUSE_EVENT') return node;
    const evt = incidentRoll.value[incidentCursor++ % incidentRoll.value.length];
    return evt ? { ...node, courthouseEventId: evt.id } : node;
  };

  // Roll surprise Breaking News headlines (hidden on Docket Map until combat entry)
  const act1Headlines = roster.mediaHeadlines.filter((h) => !ACT2_HEADLINE_IDS.has(h.id));
  const headlineRoll = shuffle(
    act1Headlines.length > 0 ? act1Headlines : roster.mediaHeadlines,
    incidentRoll.nextState,
  );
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
  const judgeB1 = secondRoll.value[0] ?? judgeM1;

  const juryM1 = juryRoll.value[0];
  const juryB1 = juryRoll2.value[0] ?? juryM1;

  const traitM1 = traitRoll.value[0];
  const traitB1 = traitRoll2.value[0] ?? traitM1;

  const witnessM1 = misdWitnessRoll.value[0];
  const witnessB1 = bossWitnessRoll.value[0];

  const ALL_MUTATORS: TrackMutatorId[] = FEATURES.witnessTraits
    ? ['PRESS_CIRCUS', 'HIGH_BOUNTY', 'DOUBLE_QUIRK', 'RECOVERY']
    : ['PRESS_CIRCUS', 'HIGH_BOUNTY', 'RECOVERY'];
  const NON_TRIAL_KINDS: Array<Exclude<DocketNodeKind, 'TRIAL'>> = [
    'RECESS',
    'PURGE',
    'NOTARIZE',
    'PLEA_BARGAIN',
    'RELIC_CACHE',
    'COURTHOUSE_EVENT',
  ];
  const HEAT_BY_KIND: Record<DocketNodeKind, number> = {
    TRIAL: 1,
    PLEA_BARGAIN: -1,
    RELIC_CACHE: 0,
    PURGE: -1,
    NOTARIZE: 0,
    RECESS: -1,
    SUPPLY_DROP: 0,
    COURTHOUSE_EVENT: 0,
  };

  let dagRng = headlineRng;
  const rand = (): number => {
    const f = nextFloat(dagRng);
    dagRng = f.nextState;
    return f.value;
  };
  const pickOne = <T,>(arr: readonly T[]): T =>
    arr[Math.floor(rand() * arr.length) % arr.length]!;

  // ── Continuous 8-Row Non-Crossing 4-Lane Evidence Board DAG ──────────
  // Row 0: M1 Opener (Misdemeanor)
  // Rows 1–2: Early Web (Misdemeanor, 2–4 nodes/row, col 0..3)
  // Rows 3–6: Deep Web (Felony + Elites, 2–4 nodes/row, col 0..3)
  // Row 7: Final Boss
  const LAST_ROW = 7;

  interface DraftNode {
    id: string;
    row: number;
    col: number;
    prevIds: string[];
    nextIds: string[];
    isTrial: boolean;
    isElite: boolean;
    kind: DocketNodeKind;
    streakType: 'T' | 'N';
    streakLen: number;
  }

  const rows: DraftNode[][] = [];
  const byId = new Map<string, DraftNode>();

  const openerDraft: DraftNode = {
    id: 'node_m1',
    row: 0,
    col: 1.5,
    prevIds: [],
    nextIds: [],
    isTrial: true,
    isElite: false,
    kind: 'TRIAL',
    streakType: 'T',
    streakLen: 1,
  };
  rows.push([openerDraft]);
  byId.set(openerDraft.id, openerDraft);

  let prevRowCount = 1;
  for (let r = 1; r <= LAST_ROW - 1; r++) {
    const roll = rand();
    // Truly random 1–4 nodes per vertical step (avoid two 1-node choke points back-to-back)
    let count: number;
    if (r === 1 || prevRowCount === 1) {
      count = roll < 0.36 ? 4 : roll < 0.72 ? 3 : 2;
    } else {
      count = roll < 0.30 ? 4 : roll < 0.62 ? 3 : roll < 0.85 ? 2 : 1;
    }
    prevRowCount = count;
    let cols: number[];
    if (count === 4) {
      cols = [0, 1, 2, 3];
    } else if (count === 1) {
      cols = [rand() < 0.5 ? 1 : 2];
    } else {
      const sh = shuffle([0, 1, 2, 3], dagRng);
      dagRng = sh.nextState;
      cols = sh.value.slice(0, count).sort((a, b) => a - b);
    }
    const rowNodes: DraftNode[] = cols.map((col) => {
      const d: DraftNode = {
        id: `n_${r}_${col}`,
        row: r,
        col,
        prevIds: [],
        nextIds: [],
        isTrial: false,
        isElite: false,
        kind: 'COURTHOUSE_EVENT',
        streakType: 'N',
        streakLen: 1,
      };
      byId.set(d.id, d);
      return d;
    });
    rows.push(rowNodes);
  }

  const bossDraft: DraftNode = {
    id: 'node_b1',
    row: LAST_ROW,
    col: 1.5,
    prevIds: [],
    nextIds: [],
    isTrial: true,
    isElite: false,
    kind: 'TRIAL',
    streakType: 'T',
    streakLen: 1,
  };
  rows.push([bossDraft]);
  byId.set(bossDraft.id, bossDraft);

  // Wire non-crossing monotonic edges between consecutive rows
  for (let r = 0; r < LAST_ROW; r++) {
    const cur = rows[r]!;
    const nxt = rows[r + 1]!;
    if (cur.length === 1) {
      for (const b of nxt) {
        cur[0]!.nextIds.push(b.id);
        b.prevIds.push(cur[0]!.id);
      }
      continue;
    }
    if (nxt.length === 1) {
      for (const a of cur) {
        a.nextIds.push(nxt[0]!.id);
        nxt[0]!.prevIds.push(a.id);
      }
      continue;
    }
    const pairs: Array<[number, number]> = [];
    const addEdge = (ai: number, bi: number) => {
      const a = cur[ai]!;
      const b = nxt[bi]!;
      if (!a.nextIds.includes(b.id)) {
        a.nextIds.push(b.id);
        b.prevIds.push(a.id);
        pairs.push([ai, bi]);
      }
    };
    const isCrossing = (ai: number, bi: number): boolean =>
      pairs.some(([pi, pj]) => (pi < ai && pj > bi) || (pi > ai && pj < bi));

    // Monotonic spine covering every node in cur
    for (let ai = 0; ai < cur.length; ai++) {
      const target = Math.min(
        nxt.length - 1,
        Math.round((ai / Math.max(1, cur.length - 1)) * (nxt.length - 1)),
      );
      addEdge(ai, target);
    }
    // Guarantee no orphan in nxt (find closest non-crossing parent)
    for (let bi = 0; bi < nxt.length; bi++) {
      if (nxt[bi]!.prevIds.length > 0) continue;
      const candidates = cur
        .map((a, ai) => ({ ai, dist: Math.abs(a.col - nxt[bi]!.col) }))
        .filter(({ ai }) => !isCrossing(ai, bi))
        .sort((x, y) => x.dist - y.dist);
      if (candidates[0]) addEdge(candidates[0].ai, bi);
    }
    // Add chaotic cross-edges where non-crossing & nearby
    for (let ai = 0; ai < cur.length; ai++) {
      if (cur[ai]!.nextIds.length >= 2) continue;
      const candidates = nxt
        .map((b, bi) => ({ bi, dist: Math.abs(cur[ai]!.col - b.col) }))
        .filter(
          ({ bi, dist }) =>
            dist <= 1.5 && !cur[ai]!.nextIds.includes(nxt[bi]!.id) && !isCrossing(ai, bi),
        )
        .sort((x, y) => x.dist - y.dist);
      if (candidates[0] && rand() < 0.6) {
        addEdge(ai, candidates[0].bi);
      }
    }
  }

  // Assign kinds using parent-aware Markov weighting (25% same / 75% alternating)
  // Plus hard streak cap so 3+ identical types never force a monotone lane.
  let elitePlaced = false;
  let webTrialCount = 0;
  let hasBreather = false;
  let hasStashStop = false;

  for (let r = 1; r <= LAST_ROW - 1; r++) {
    const isFelonyRow = r >= 3;
    const maxTrialsInRow = isFelonyRow ? felonyWitnessRoll.value.length : misdWitnessRoll.value.length;
    let trialsPlacedInRow = 0;

    for (const d of rows[r]!) {
      const parents = d.prevIds.map((id) => byId.get(id)!);
      const parentTrials = parents.filter((p) => p.isTrial).length;
      const allTrials = parentTrials === parents.length;
      const allNonTrials = parentTrials === 0;

      let trialProb = allTrials ? 0.25 : allNonTrials ? 0.75 : 0.5;
      const forceNonTrial = parents.every((p) => p.streakType === 'T' && p.streakLen >= 2);
      const forceTrial = parents.every((p) => p.streakType === 'N' && p.streakLen >= 2);
      if (forceNonTrial || trialsPlacedInRow >= maxTrialsInRow) trialProb = 0;
      else if (forceTrial) trialProb = 1;

      const makeTrial = rand() < trialProb;
      if (makeTrial) {
        const allowElite = r >= 3 || (difficulty === 'SUPREME' && r === 2);
        const isElite = allowElite && !elitePlaced && (r === 5 || rand() < 0.35);
        if (isElite) elitePlaced = true;
        d.isTrial = true;
        d.isElite = isElite;
        d.kind = 'TRIAL';
        webTrialCount++;
        trialsPlacedInRow++;
      } else {
        const parentKinds = new Set(parents.map((p) => p.kind));
        const filtered = NON_TRIAL_KINDS.filter((k) => !parentKinds.has(k));
        const pool = filtered.length > 0 ? filtered : NON_TRIAL_KINDS;
        const picked = pickOne(pool);
        d.isTrial = false;
        d.isElite = false;
        d.kind = picked;
        if (picked === 'RECESS' || picked === 'PURGE') hasBreather = true;
        if (picked === 'RELIC_CACHE' || picked === 'PLEA_BARGAIN') hasStashStop = true;
      }

      d.streakType = d.isTrial ? 'T' : 'N';
      const matchingParents = parents.filter((p) => p.streakType === d.streakType);
      d.streakLen =
        matchingParents.length > 0
          ? Math.max(...matchingParents.map((p) => p.streakLen)) + 1
          : 1;
    }
  }

  // Structural content guardrails across the whole web
  if (webTrialCount === 0) {
    const pick = rows[3]![0]!;
    pick.isTrial = true;
    pick.isElite = true;
    pick.kind = 'TRIAL';
    elitePlaced = true;
  }
  if (!elitePlaced) {
    const deepTrial = rows
      .slice(3, LAST_ROW)
      .flat()
      .find((d) => d.isTrial);
    if (deepTrial) {
      deepTrial.isElite = true;
    } else {
      const target = rows[4]![0]!;
      target.isTrial = true;
      target.isElite = true;
      target.kind = 'TRIAL';
    }
  }
  if (!hasBreather) {
    const candidate = rows
      .slice(1, LAST_ROW)
      .flat()
      .find((d) => !d.isTrial && d.kind !== 'RELIC_CACHE' && d.kind !== 'PLEA_BARGAIN');
    if (candidate) candidate.kind = 'RECESS';
  }
  if (!hasStashStop) {
    const candidate = rows
      .slice(1, LAST_ROW)
      .flat()
      .find((d) => !d.isTrial && d.kind !== 'RECESS' && d.kind !== 'PURGE');
    if (candidate) {
      candidate.kind = rand() < 0.5 ? 'RELIC_CACHE' : 'PLEA_BARGAIN';
    } else {
      // Guarantee at least one stash stop if all non-trials were breathers
      const fallback = rows[1]!.find((d) => !d.isTrial) ?? rows[2]!.find((d) => !d.isTrial);
      if (fallback) fallback.kind = 'RELIC_CACHE';
    }
  }

  // Materialize DraftNodes into DocketNodes with witnesses, judges, jury, traits, heat & sealed state
  const misdWitnesses = misdWitnessRoll.value;
  const felonyWitnesses = felonyWitnessRoll.value;
  let judgeCursor = 1;
  let juryCursor = 1;
  let traitCursor = 1;
  const assignedWitnessById = new Map<string, string>();
  const globalUsedWitnessIds = new Set<string>();
  const ancestorWitnessIdsById = new Map<string, Set<string>>();
  if (witnessM1) {
    assignedWitnessById.set('node_m1', witnessM1.id);
    globalUsedWitnessIds.add(witnessM1.id);
    ancestorWitnessIdsById.set('node_m1', new Set([witnessM1.id]));
  } else {
    ancestorWitnessIdsById.set('node_m1', new Set());
  }

  const webNodes: DocketNode[] = [];
  for (let r = 1; r <= LAST_ROW - 1; r++) {
    const isFelonyRow = r >= 3;
    const trialId = isFelonyRow ? 'trial_02' : 'trial_01';
    const wPool = isFelonyRow ? felonyWitnesses : misdWitnesses;
    const rowUsedWitnessIds = new Set<string>();

    for (const d of rows[r]!) {
      // Transitive union of all witness IDs reachable along ANY path leading into `d`
      const ancestors = new Set<string>();
      for (const pid of d.prevIds) {
        const pSet = ancestorWitnessIdsById.get(pid);
        if (pSet) {
          for (const wid of pSet) ancestors.add(wid);
        }
      }
      // ~38% of stops beyond row 1 start sealed until a connected parent is cleared
      const isSealedStop = r >= 2 && rand() < 0.38;

      if (d.kind === 'TRIAL') {
        const parentWitnessIds = new Set(
          d.prevIds.map((pid) => assignedWitnessById.get(pid)).filter(Boolean),
        );
        const unusedByAncestors = wPool.filter(
          (w) => !ancestors.has(w.id) && !rowUsedWitnessIds.has(w.id),
        );
        // If every witness in this tier is already reachable on an ancestor path OR used by a sibling
        // in this row, convert this node into a utility stop so a player NEVER repeats the same case.
        if (unusedByAncestors.length === 0) {
          const parentKinds = new Set(d.prevIds.map((pid) => byId.get(pid)?.kind));
          const pool = NON_TRIAL_KINDS.filter((k) => !parentKinds.has(k));
          const fallbackKind = pickOne(pool.length > 0 ? pool : NON_TRIAL_KINDS);
          d.kind = fallbackKind;
          d.isTrial = false;
          d.isElite = false;
          ancestorWitnessIdsById.set(d.id, ancestors);
          const def = stopByKind(fallbackKind);
          webNodes.push(
            attachIncident({
              id: d.id,
              row: d.row,
              col: d.col,
              heatDelta: HEAT_BY_KIND[fallbackKind],
              kind: fallbackKind,
              label: def.label,
              subtitle: def.subtitle,
              ...(isSealedStop ? { isSealedStop: true } : {}),
              nextIds: [...d.nextIds],
            }),
          );
          continue;
        }

        const isElite = d.isElite;
        const unusedGlobally = unusedByAncestors.filter((w) => !globalUsedWitnessIds.has(w.id));
        const witness =
          unusedGlobally.find((w) => !parentWitnessIds.has(w.id)) ??
          unusedGlobally[0] ??
          unusedByAncestors.find((w) => !rowUsedWitnessIds.has(w.id) && !parentWitnessIds.has(w.id)) ??
          unusedByAncestors.find((w) => !rowUsedWitnessIds.has(w.id)) ??
          unusedByAncestors[0]!;
        assignedWitnessById.set(d.id, witness.id);
        globalUsedWitnessIds.add(witness.id);
        rowUsedWitnessIds.add(witness.id);
        const nextAncestors = new Set(ancestors);
        nextAncestors.add(witness.id);
        ancestorWitnessIdsById.set(d.id, nextAncestors);

        const judge = firstRoll.value[judgeCursor++ % firstRoll.value.length];
        const jury = juryRoll.value[juryCursor++ % juryRoll.value.length];
        const seats = rollJurorSeats(roster, dagRng);
        dagRng = seats.nextRngState;
        const traitA = traitRoll.value[traitCursor++ % traitRoll.value.length];
        const trackMutator: TrackMutatorId | undefined =
          isFelonyRow && rand() < 0.28 ? pickOne(ALL_MUTATORS) : undefined;
        const needsSecond = isElite || trackMutator === 'DOUBLE_QUIRK';
        const traitB = needsSecond
          ? (traitRoll.value.find((t) => t.id !== traitA?.id) ?? traitRoll.value[0])
          : undefined;

        let trialNode: DocketNode = withWitnessTrait(
          withJuryProfile(
            withJudge(
              withWitness(
                {
                  id: d.id,
                  row: d.row,
                  col: d.col,
                  heatDelta: isElite ? 2 : HEAT_BY_KIND.TRIAL,
                  label: '',
                  subtitle: '',
                  kind: 'TRIAL',
                  trialId,
                  ...(isElite ? { isElite: true, guaranteedRareDraft: true } : {}),
                  ...(trackMutator !== undefined ? { trackMutator } : {}),
                  ...(isSealedStop ? { isSealedStop: true } : {}),
                  nextIds: [...d.nextIds],
                },
                witness,
                isElite ? ' · Hostile Witness' : '',
              ),
              judge,
            ),
            jury,
            seats.seatIds,
          ),
          traitA,
          traitB,
        );
        if (isElite) {
          trialNode = withTierScale(trialNode, 1.12, 1.15);
          trialNode = maybeAttachHeadline(trialNode, 1.0);
        } else if (isFelonyRow) {
          trialNode = maybeAttachHeadline(trialNode, 0.45);
        } else {
          trialNode = maybeAttachHeadline(trialNode, 0.35);
        }
        webNodes.push(trialNode);
      } else {
        ancestorWitnessIdsById.set(d.id, ancestors);
        const def = stopByKind(d.kind);
        const stopNode = attachIncident({
          id: d.id,
          row: d.row,
          col: d.col,
          heatDelta: HEAT_BY_KIND[d.kind],
          kind: d.kind,
          label: def.label,
          subtitle: def.subtitle,
          ...(isSealedStop ? { isSealedStop: true } : {}),
          nextIds: [...d.nextIds],
        });
        webNodes.push(stopNode);
      }
    }
  }

  // If the sole Hostile Witness trial was converted due to ancestor exhaustion,
  // promote an existing deep Trial (or row 1-2 Trial) so every run still features 1 Hostile Witness.
  if (!webNodes.some((n) => n.isElite)) {
    const promoteIdx =
      webNodes.findIndex((n) => n.kind === 'TRIAL' && n.row >= 3) !== -1
        ? webNodes.findIndex((n) => n.kind === 'TRIAL' && n.row >= 3)
        : webNodes.findIndex((n) => n.kind === 'TRIAL');
    if (promoteIdx !== -1) {
      const target = webNodes[promoteIdx]!;
      const secondTrait =
        traitRoll.value.find((t) => t.id !== target.witnessTraitId) ?? traitRoll.value[0];
      const baseTrait =
        traitRoll.value.find((t) => t.id === target.witnessTraitId) ?? traitRoll.value[0];
      let promoted: DocketNode = {
        ...target,
        isElite: true,
        guaranteedRareDraft: true,
        heatDelta: 2,
        subtitle: `${target.subtitle.replace(/ · Hostile Witness$/, '')} · Hostile Witness`,
      };
      promoted = withWitnessTrait(promoted, baseTrait, secondTrait);
      promoted = withTierScale(promoted, 1.18, 1.24);
      webNodes[promoteIdx] = promoted;
    }
  }

  const openerNode = withWitnessTrait(
    withJuryProfile(
      withJudge(
        withWitness(
          {
            id: 'node_m1',
            row: 0,
            col: 1.5,
            heatDelta: 0,
            label: 'The Parking Ticket Felony',
            subtitle: 'Misdemeanor · ADA Chad Vance',
            kind: 'TRIAL',
            trialId: 'trial_01',
            nextIds: [...openerDraft.nextIds],
          },
          witnessM1,
        ),
        judgeM1,
      ),
      juryM1,
      seatsM1.seatIds,
    ),
    traitM1,
  );

  const bossNode = maybeAttachHeadline(
    withTierScale(
      withWitnessTrait(
        withJuryProfile(
          withJudge(
            withWitness(
              {
                id: 'node_b1',
                row: LAST_ROW,
                col: 1.5,
                heatDelta: 0,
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
      1,
      1,
    ),
    0.65,
  );

  const nodes: DocketNode[] = [openerNode, ...webNodes, bossNode];

  return { nodes, nextRngState: dagRng };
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

const ACT2_RELIC_IDS = new Set(['rel_21', 'rel_22', 'rel_23', 'rel_24']);

function getUnownedRelics(state: RunState, roster: RosterData): string[] {
  return roster.relics
    .filter(
      (r) =>
        r.tier !== 'BOSS' &&
        !state.relicIds.includes(r.id) &&
        (!state.act1Only || !ACT2_RELIC_IDS.has(r.id)) &&
        (r.archetype === undefined || r.archetype === state.archetype),
    )
    .map((r) => r.id);
}

function getUnownedBossRelics(state: RunState, roster: RosterData): string[] {
  return roster.relics
    .filter((r) => r.tier === 'BOSS' && !state.relicIds.includes(r.id))
    .map((r) => r.id);
}

function rollRandomItemId(
  roster: RosterData,
  rngState: number,
): { itemId: string | null; nextRngState: number } {
  if (roster.items.length === 0) return { itemId: null, nextRngState: rngState };
  const rolled = shuffle(
    roster.items.map((i) => i.id),
    rngState,
  );
  return { itemId: rolled.value[0] ?? null, nextRngState: rolled.nextState };
}

function applyRelicAcquisition(
  state: RunState,
  relicId: string,
  roster: RosterData,
): {
  relicIds: string[];
  deckCardIds: string[];
  maxItemSlots: number;
  itemSlots: string[];
  rngState: number;
  bonusItemId: string | null;
  bonusCardId: string | null;
} {
  if (state.relicIds.includes(relicId)) {
    return {
      relicIds: state.relicIds,
      deckCardIds: state.deckCardIds,
      maxItemSlots: state.maxItemSlots,
      itemSlots: state.itemSlots,
      rngState: state.rngState,
      bonusItemId: null,
      bonusCardId: null,
    };
  }
  const relicIds = [...state.relicIds, relicId];
  let deckCardIds = state.deckCardIds;
  let maxItemSlots = state.maxItemSlots;
  let itemSlots = state.itemSlots;
  let rngState = state.rngState;
  let bonusItemId: string | null = null;
  let bonusCardId: string | null = null;
  if (relicId === 'rel_24') {
    maxItemSlots = Math.max(maxItemSlots, 3);
    if (itemSlots.length < maxItemSlots) {
      const rolled = rollRandomItemId(roster, rngState);
      rngState = rolled.nextRngState;
      if (rolled.itemId) {
        bonusItemId = rolled.itemId;
        itemSlots = [...itemSlots, rolled.itemId];
      }
    }
  }
  if (relicId === 'rel_boss_03') {
    const alreadyHasPrecedent = deckCardIds.some(
      (id) => roster.cards.find((c) => c.id === id)?.type === 'PRECEDENT',
    );
    if (!alreadyHasPrecedent) {
      const precedentCard = roster.cards.find(
        (c) => c.archetype === state.archetype && c.type === 'PRECEDENT',
      );
      if (precedentCard) {
        deckCardIds = [...deckCardIds, precedentCard.id];
        bonusCardId = precedentCard.id;
      }
    }
  }
  return { relicIds, deckCardIds, maxItemSlots, itemSlots, rngState, bonusItemId, bonusCardId };
}

function packItem(state: RunState, itemId: string, replaceSlotIndex?: number): string[] | null {
  if (state.itemSlots.length < state.maxItemSlots) return [...state.itemSlots, itemId];
  if (replaceSlotIndex === undefined || !Number.isInteger(replaceSlotIndex) ||
      replaceSlotIndex < 0 || replaceSlotIndex >= state.itemSlots.length) return null;
  return state.itemSlots.map((id, index) => index === replaceSlotIndex ? itemId : id);
}

const MAX_GOTCHA_PER_RUN = 4;
const MAX_PRECEDENT_PER_RUN = 1;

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

function countPrecedentCards(deckCardIds: string[], roster: RosterData): number {
  let total = 0;
  for (const id of deckCardIds) {
    const card = getCardById(roster, id);
    if (card.type === 'PRECEDENT') {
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
  guaranteedRare = false,
  act: 1 | 2 = 1,
): { cardIds: string[]; nextRngState: number } {
  const allowGotcha = countGotchaCards(deckCardIds, roster) < MAX_GOTCHA_PER_RUN;
  const currentPrecedents = countPrecedentCards(deckCardIds, roster);
  const allowPrecedent = currentPrecedents < MAX_PRECEDENT_PER_RUN;
  const respectsCaps = (c: (typeof roster.cards)[number]): boolean =>
    (allowGotcha || c.isGotchaPayoff !== true) &&
    (allowPrecedent || c.type !== 'PRECEDENT') &&
    (c.minAct === undefined || c.minAct <= act);

  const sameByRarity = {
    COMMON: roster.cards
      .filter((c) => c.archetype === archetype && (c.rarity ?? 'COMMON') === 'COMMON' && respectsCaps(c))
      .map((c) => c.id),
    UNCOMMON: roster.cards
      .filter((c) => c.archetype === archetype && c.rarity === 'UNCOMMON' && respectsCaps(c))
      .map((c) => c.id),
    RARE: roster.cards
      .filter((c) => c.archetype === archetype && c.rarity === 'RARE' && respectsCaps(c))
      .map((c) => c.id),
  };
  const neutralByRarity = {
    COMMON: roster.cards
      .filter((c) => c.archetype === 'NEUTRAL' && (c.rarity ?? 'COMMON') === 'COMMON' && respectsCaps(c))
      .map((c) => c.id),
    UNCOMMON: roster.cards
      .filter((c) => c.archetype === 'NEUTRAL' && c.rarity === 'UNCOMMON' && respectsCaps(c))
      .map((c) => c.id),
    RARE: roster.cards
      .filter((c) => c.archetype === 'NEUTRAL' && c.rarity === 'RARE' && respectsCaps(c))
      .map((c) => c.id),
  };
  const allSame = roster.cards
    .filter((c) => c.archetype === archetype && respectsCaps(c))
    .map((c) => c.id);
  const allFallback = roster.cards.filter(respectsCaps).map((c) => c.id);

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
  //   Slot 1: 100% same-archetype (guaranteed Rare on Elite trials when available)
  //   Slot 2: 55% same-archetype / 45% NEUTRAL
  //   Slot 3: 25% same-archetype / 75% NEUTRAL
  const slot2Roll = nextFloat(stateRng);
  stateRng = slot2Roll.nextState;
  const slot3Roll = nextFloat(stateRng);
  stateRng = slot3Roll.nextState;

  if (guaranteedRare) {
    if (!tryPush(sSameR.value) && !tryPush(sNeuR.value)) {
      pushFromFamily(false);
    }
  } else if (act === 2 && relicIds.includes('rel_boss_03') && currentPrecedents === 0) {
    const precedentPool = roster.cards
      .filter((c) => c.archetype === archetype && c.type === 'PRECEDENT')
      .map((c) => c.id);
    if (!tryPush(precedentPool)) {
      pushFromFamily(false);
    }
  } else {
    pushFromFamily(false);
  }
  pushFromFamily(slot2Roll.value >= 0.55);
  pushFromFamily(slot3Roll.value >= 0.25);

  while (offer.length < 3) {
    if (!tryPush(sAllSame.value) && !tryPush(sFallback.value)) break;
  }

  return { cardIds: offer, nextRngState: stateRng };
}

/**
 * Builds the 6-row Federal Appeals (Act II) non-crossing DAG.
 * Uses FEDERAL_1 / FEDERAL_2 / FEDERAL_BOSS witnesses and trial_04..06 when present in roster,
 * falling back cleanly to Act I pools so Phase 1 tests run before Phase 2 JSON lands.
 */
export function buildAct2DocketMap(
  roster: RosterData,
  rngState: number,
  difficulty: RunDifficulty = 'STANDARD',
  _archetype?: Archetype,
): { nodes: DocketNode[]; nextRngState: number } {
  const LAST_ROW = 5;
  const pickTrialId = (preferred: string, fallback: string) =>
    roster.trials.some((t) => t.id === preferred) ? preferred : fallback;
  const t1Id = pickTrialId('trial_04', 'trial_01');
  const t2Id = pickTrialId('trial_05', 'trial_02');
  const tBossId = pickTrialId('trial_06', 'trial_03');

  const poolOrFallback = (preferred: string, fallback: string) => {
    const list = roster.witnesses.filter((w) => w.tier === preferred);
    return list.length > 0 ? list : roster.witnesses.filter((w) => w.tier === fallback);
  };

  let curRng = rngState;
  const judgeRoll = shuffle(roster.judges, curRng);
  curRng = judgeRoll.nextState;
  const juryRoll = shuffle(roster.juryProfiles, curRng);
  curRng = juryRoll.nextState;
  const traitRoll = shuffle(roster.witnessTraits, curRng);
  curRng = traitRoll.nextState;
  const w1Roll = shuffle(poolOrFallback('FEDERAL_1', 'MISDEMEANOR'), curRng);
  curRng = w1Roll.nextState;
  const w2Roll = shuffle(poolOrFallback('FEDERAL_2', 'FELONY'), curRng);
  curRng = w2Roll.nextState;
  const wbRoll = shuffle(poolOrFallback('FEDERAL_BOSS', 'BOSS'), curRng);
  curRng = wbRoll.nextState;
  const twistRoll = shuffle(roster.bossTwists, curRng);
  curRng = twistRoll.nextState;
  const headlineRoll = shuffle(roster.mediaHeadlines, curRng);
  curRng = headlineRoll.nextState;
  const eventRoll = shuffle(roster.courthouseEvents, curRng);
  curRng = eventRoll.nextState;

  const rand = (): number => {
    const r = nextFloat(curRng);
    curRng = r.nextState;
    return r.value;
  };
  const pickOne = <T,>(arr: readonly T[]): T =>
    arr[Math.floor(rand() * arr.length) % arr.length]!;

  const NON_TRIAL_KINDS: Array<Exclude<DocketNodeKind, 'TRIAL'>> = [
    'RECESS',
    'PURGE',
    'NOTARIZE',
    'PLEA_BARGAIN',
    'RELIC_CACHE',
    ...(roster.items.length > 0 ? (['SUPPLY_DROP'] as const) : []),
    'COURTHOUSE_EVENT',
  ];
  const stopMeta = (kind: Exclude<DocketNodeKind, 'TRIAL'>) => {
    switch (kind) {
      case 'SUPPLY_DROP':
        return { label: "Clerk's Supply Closet", subtitle: 'Grab 1 briefcase consumable item' };
      case 'PLEA_BARGAIN':
        return { label: 'Federal Plea Deal', subtitle: 'Backroom stash deal · Notarize · Recess' };
      case 'RELIC_CACHE':
        return { label: 'Sealed Evidence Locker', subtitle: 'Claim 1 of 2 stash items' };
      case 'PURGE':
        return { label: 'Expunge the Record', subtitle: 'Purge 1 card from your deck' };
      case 'NOTARIZE':
        return { label: 'Federal Clerk Stamp', subtitle: 'Notarize (+) 1 card permanently' };
      case 'RECESS':
        return { label: 'Appellate Chambers', subtitle: 'Clear all Sweat or +10 Max Sweat' };
      case 'COURTHOUSE_EVENT':
        return { label: 'Federal Hallway Incident', subtitle: 'Unexpected appellate encounter' };
    }
  };

  let judgeCursor = 0;
  let juryCursor = 0;
  let traitCursor = 0;
  let w1Cursor = 0;
  let w2Cursor = 0;
  let evtCursor = 0;
  let hlCursor = 0;

  const rowsIds: string[][] = [];
  const drafts = new Map<string, DocketNode>();

  rowsIds.push(['node_a2_m1']);
  drafts.set(
    'node_a2_m1',
    withWitnessTrait(
      withJuryProfile(
        withJudge(
          withWitness(
            {
              id: 'node_a2_m1',
              row: 0,
              col: 1.5,
              heatDelta: 0,
              label: 'Federal Arraignment',
              subtitle: 'Federal Circuit',
              kind: 'TRIAL',
              trialId: t1Id,
              nextIds: [],
            },
            w1Roll.value[w1Cursor++ % Math.max(1, w1Roll.value.length)],
          ),
          judgeRoll.value[judgeCursor++ % judgeRoll.value.length],
        ),
        juryRoll.value[juryCursor++ % juryRoll.value.length],
      ),
      traitRoll.value[traitCursor++ % traitRoll.value.length],
    ),
  );

  let elitePlaced = false;
  const openerWitnessId = drafts.get('node_a2_m1')?.witnessId;
  const w1WebPool =
    w1Roll.value.length > 1
      ? w1Roll.value.filter((w) => w.id !== openerWitnessId)
      : w1Roll.value;
  let w1WebCursor = 0;
  const eliteRow = rand() < 0.5 ? 3 : 4;
  for (let r = 1; r <= LAST_ROW - 1; r++) {
    const isDeep = r >= 3;
    const count = r === 1 ? 3 : rand() < 0.5 ? 3 : 2;
    const cols = count === 3 ? [0, 1.5, 3] : [0.5, 2.5];
    const rowList: string[] = [];
    const eliteColChoice = Math.floor(rand() * count);
    cols.forEach((col, idx) => {
      const id = `a2_${r}_${idx}`;
      rowList.push(id);
      const isTrial =
        r === 3 ||
        (r === eliteRow && idx === eliteColChoice) ||
        (isDeep ? idx === 0 || rand() < 0.55 : rand() < 0.45);
      if (isTrial) {
        const isElite =
          isDeep &&
          !elitePlaced &&
          ((r === eliteRow && idx === eliteColChoice) || (r === 4 && idx === count - 1));
        if (isElite) elitePlaced = true;
        const w = isDeep
          ? w2Roll.value[w2Cursor++ % Math.max(1, w2Roll.value.length)]
          : w1WebPool[w1WebCursor++ % Math.max(1, w1WebPool.length)];
        const traitA = traitRoll.value[traitCursor++ % traitRoll.value.length];
        const traitB = isElite
          ? (traitRoll.value.find((t) => t.id !== traitA?.id) ?? traitA)
          : undefined;
        const seats = rollJurorSeats(roster, curRng);
        curRng = seats.nextRngState;
        let node = withWitnessTrait(
          withJuryProfile(
            withJudge(
              withWitness(
                {
                  id,
                  row: r,
                  col,
                  heatDelta: isElite ? 2 : 1,
                  label: '',
                  subtitle: '',
                  kind: 'TRIAL',
                  trialId: isDeep ? t2Id : t1Id,
                  ...(isElite ? { isElite: true, guaranteedRareDraft: true } : {}),
                  nextIds: [],
                },
                w,
                isElite ? ' · Federal Elite' : '',
              ),
              judgeRoll.value[judgeCursor++ % judgeRoll.value.length],
            ),
            juryRoll.value[juryCursor++ % juryRoll.value.length],
            seats.seatIds,
          ),
          traitA,
          traitB,
        );
        if (rand() < 0.45) {
          const hl = headlineRoll.value[hlCursor++ % headlineRoll.value.length];
          if (hl) {
            const hlText =
              hl.headlines[Math.floor(rand() * hl.headlines.length)] ?? hl.headlines[0] ?? '';
            node = { ...node, mediaHeadlineId: hl.id, mediaHeadlineText: hlText };
          }
        }
        if (isElite) node = withTierScale(node, 1.1, 1.12);
        drafts.set(id, node);
      } else {
        const kind = pickOne(NON_TRIAL_KINDS);
        const meta = stopMeta(kind);
        const evt =
          kind === 'COURTHOUSE_EVENT'
            ? eventRoll.value[evtCursor++ % eventRoll.value.length]
            : undefined;
        const coolHeat = kind === 'RECESS' || kind === 'PURGE' ? -1 : 0;
        drafts.set(id, {
          id,
          row: r,
          col,
          heatDelta: coolHeat,
          kind,
          label: meta.label,
          subtitle: meta.subtitle,
          ...(evt ? { courthouseEventId: evt.id } : {}),
          nextIds: [],
        });
      }
    });
    rowsIds.push(rowList);
  }

  rowsIds.push(['node_a2_b1']);
  drafts.set(
    'node_a2_b1',
    withWitnessTrait(
      withJuryProfile(
        withJudge(
          withWitness(
            {
              id: 'node_a2_b1',
              row: LAST_ROW,
              col: 1.5,
              heatDelta: 0,
              label: 'En Banc Tribunal',
              subtitle: 'Federal Boss',
              kind: 'TRIAL',
              trialId: tBossId,
              ...(twistRoll.value[0] ? { bossTwistId: twistRoll.value[0].id } : {}),
              ...(difficulty === 'SUPREME' && twistRoll.value[1]
                ? { bossTwist2Id: twistRoll.value[1].id }
                : {}),
              nextIds: [],
            },
            wbRoll.value[0],
          ),
          judgeRoll.value[judgeCursor++ % judgeRoll.value.length],
        ),
        juryRoll.value[juryCursor++ % juryRoll.value.length],
      ),
      traitRoll.value[traitCursor++ % traitRoll.value.length],
    ),
  );

  for (let r = 0; r < LAST_ROW; r++) {
    const cur = rowsIds[r]!;
    const nxt = rowsIds[r + 1]!;
    if (cur.length === 1) {
      drafts.get(cur[0]!)!.nextIds = [...nxt];
    } else if (nxt.length === 1) {
      for (const a of cur) drafts.get(a)!.nextIds = [nxt[0]!];
    } else {
      let maxReachedIdx = 0;
      for (let ai = 0; ai < cur.length; ai++) {
        const aNode = drafts.get(cur[ai]!)!;
        const ideal = Math.min(
          nxt.length - 1,
          Math.round((ai / Math.max(1, cur.length - 1)) * (nxt.length - 1)),
        );
        const primary = Math.max(maxReachedIdx, ideal);
        aNode.nextIds.push(nxt[primary]!);
        maxReachedIdx = primary;
        const nextRight = primary + 1;
        if (nextRight < nxt.length && rand() < 0.55) {
          aNode.nextIds.push(nxt[nextRight]!);
          maxReachedIdx = nextRight;
        }
      }
      for (let bi = 0; bi < nxt.length; bi++) {
        const id = nxt[bi]!;
        const hasParent = cur.some((cid) => drafts.get(cid)!.nextIds.includes(id));
        if (!hasParent) {
          const parentIdx = Math.min(cur.length - 1, bi);
          drafts.get(cur[parentIdx]!)!.nextIds.push(id);
        }
      }
    }
  }

  // Assign witnesses to rows 1-4 AFTER edges are wired so no reachable root->boss path
  // ever fights the same witness twice (while preferring variety across sibling nodes).
  const assignBandWitnesses = (
    bandNodes: DocketNode[],
    pool: WitnessDefinition[],
    fixedForbidden: (node: DocketNode) => Set<string>,
  ) => {
    if (bandNodes.length === 0 || pool.length === 0) return;
    const bandIds = new Set(bandNodes.map((n) => n.id));
    const related = new Map<string, Set<string>>();
    for (const n of bandNodes) related.set(n.id, new Set());

    // Reachability inside the DAG band (ancestors + descendants)
    const reachFrom = (startId: string): Set<string> => {
      const seen = new Set<string>();
      const stack = [...(drafts.get(startId)?.nextIds ?? [])];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        if (seen.has(cur)) continue;
        seen.add(cur);
        if (bandIds.has(cur)) {
          for (const nx of drafts.get(cur)?.nextIds ?? []) {
            if (!seen.has(nx)) stack.push(nx);
          }
        }
      }
      return seen;
    };
    for (const n of bandNodes) {
      const desc = reachFrom(n.id);
      for (const d of desc) {
        if (bandIds.has(d) && d !== n.id) {
          related.get(n.id)!.add(d);
          related.get(d)!.add(n.id);
        }
      }
    }

    const byId = new Map(pool.map((w) => [w.id, w]));
    const assigned = new Map<string, string>();
    const rowCounts = new Map<string, number>();

    const solve = (idx: number): boolean => {
      if (idx >= bandNodes.length) return true;
      const node = bandNodes[idx]!;
      const taken = new Set<string>(fixedForbidden(node));
      for (const relId of related.get(node.id) ?? []) {
        const used = assigned.get(relId);
        if (used) taken.add(used);
      }
      const candidates = pool
        .map((w, pIdx) => ({ id: w.id, pIdx }))
        .filter((c) => !taken.has(c.id))
        .sort((a, b) => {
          const ca = rowCounts.get(`${node.row}:${a.id}`) ?? 0;
          const cb = rowCounts.get(`${node.row}:${b.id}`) ?? 0;
          if (ca !== cb) return ca - cb;
          const sa = (a.pIdx + idx) % pool.length;
          const sb = (b.pIdx + idx) % pool.length;
          return sa - sb;
        });

      for (const c of candidates) {
        assigned.set(node.id, c.id);
        const rk = `${node.row}:${c.id}`;
        rowCounts.set(rk, (rowCounts.get(rk) ?? 0) + 1);
        if (solve(idx + 1)) return true;
        assigned.delete(node.id);
        rowCounts.set(rk, Math.max(0, (rowCounts.get(rk) ?? 1) - 1));
      }
      return false;
    };

    const solved = solve(0);
    bandNodes.forEach((node, idx) => {
      const wid = solved ? assigned.get(node.id) : pool[idx % pool.length]!.id;
      const witness = wid ? byId.get(wid) : undefined;
      if (!witness) return;
      const updated = withWitness(node, witness, node.isElite ? ' · Federal Elite' : '');
      drafts.set(node.id, updated);
    });
  };

  const w1Nodes = Array.from(drafts.values()).filter(
    (n) => n.kind === 'TRIAL' && n.row >= 1 && n.row <= 2,
  );
  const w2Nodes = Array.from(drafts.values()).filter(
    (n) => n.kind === 'TRIAL' && n.row >= 3 && n.row <= 4,
  );
  const openerForbidden = new Set<string>(openerWitnessId ? [openerWitnessId] : []);
  assignBandWitnesses(w1Nodes, w1Roll.value, () => openerForbidden);
  assignBandWitnesses(w2Nodes, w2Roll.value, () => new Set());

  return { nodes: Array.from(drafts.values()), nextRngState: curRng };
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
        description: `Skip the locker and catch your breath: cool all ${state.sweat} Sweat.`,
        clearSweat: true,
      });
    } else if (state.upgradedDeckIndices.length < state.deckCardIds.length) {
      options.push({
        id: 'notarize_card',
        label: 'Notarize a Card (+)',
        description: 'Permanently upgrade 1 card in your deck (+3 Jury/Block/Nerve or +1 Evidence).',
        opensUpgrade: true,
      });
    }
    if (options.length === 0) {
      options.push({
        id: 'deal_composure',
        label: 'Steel Your Nerves',
        description: 'Locker is empty — steady your breathing for +5 Max Sweat.',
        maxSweatDelta: 5,
      });
    }
    return { options, nextRngState: unowned.nextState };
  }

  if (node.kind === 'SUPPLY_DROP') {
    const shuffledItems = shuffle(roster.items, state.rngState);
    const picks = shuffledItems.value.slice(0, 3);
    const options: RunEventOption[] = picks.map((item, idx) => ({
      id: `take_item_${idx}`,
      label: item.name,
      description: item.description,
      itemId: item.id,
    }));
    options.push({
      id: 'walk_away',
      label: 'Leave It Closed',
      description: 'Skip the supply closet and continue on the docket.',
      isWalkAway: true,
    });
    return { options, nextRngState: shuffledItems.nextState };
  }

  if (node.kind === 'PURGE') {
    if (state.deckCardIds.length <= 5) {
      return {
        options: [
          {
            id: 'deal_composure',
            label: 'Deck Already Lean (+5 Max Sweat)',
            description: 'Minimum 5 cards required to shred — take +5 Max Sweat instead.',
            maxSweatDelta: 5,
          },
        ],
        nextRngState: unowned.nextState,
      };
    }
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
    if (state.upgradedDeckIndices.length >= state.deckCardIds.length) {
      return {
        options: [
          {
            id: 'deal_composure',
            label: 'All Cards Notarized (+5 Max Sweat)',
            description: 'Every card in your deck is already upgraded — take +5 Max Sweat instead.',
            maxSweatDelta: 5,
          },
        ],
        nextRngState: unowned.nextState,
      };
    }
    return {
      options: [
        {
          id: 'notarize_card',
          label: 'Notarize a Card (+)',
          description: 'Permanently upgrade 1 card in your deck (+3 Jury/Block/Nerve or +1 Evidence).',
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
      description: 'Permanently upgrade 1 card in your deck (+3 Jury/Block/Nerve or +1 Evidence).',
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

export function rollStarterDeckCardIds(
  roster: RosterData,
  archetype: Archetype,
  rngState: number,
): { cardIds: string[]; nextRngState: number } {
  const starter = roster.starterDecks[archetype];
  const count = starter.randomNeutralCommons ?? 0;
  if (count <= 0) {
    return { cardIds: [...starter.cardIds], nextRngState: rngState };
  }
  const pool = getStarterDeckNeutralPool(roster, archetype);
  const rolled = shuffle(pool, rngState);
  const extras = rolled.value.slice(0, count).map((c) => c.id);
  return {
    cardIds: [...starter.cardIds, ...extras],
    nextRngState: rolled.nextState,
  };
}

export function createRunState(
  roster: RosterData,
  options: { seed: number; archetype: Archetype; difficulty?: RunDifficulty; act1Only?: boolean },
): RunDispatchResult {
  const starter = roster.starterDecks[options.archetype];
  const normalizedSeed = options.seed >>> 0;
  const difficulty: RunDifficulty = options.difficulty ?? 'STANDARD';
  const builtMap = buildDocketMap(roster, normalizedSeed, difficulty, options.archetype);
  const rolledDeck = rollStarterDeckCardIds(roster, options.archetype, builtMap.nextRngState);

  const state: RunState = {
    seed: normalizedSeed,
    rngState: rolledDeck.nextRngState,
    archetype: options.archetype,
    difficulty,
    act: 1,
    act2BossRelicOffer: [],
    itemSlots: [],
    maxItemSlots: starter.startingRelicId === 'rel_24' ? 3 : 2,
    draftItemOffer: null,
    isPractice: false,
    ...(options.act1Only ? { act1Only: true } : {}),
    caseHeat: 0,
    phase: 'MAP',
    deckCardIds: rolledDeck.cardIds,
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

/**
 * Starts a practice run directly in Act II (Federal Appeals) for testing, balance QA,
 * and UI iteration. Marked `isPractice: true` so it does not affect Career stats or unlocks.
 */
export function createSkipToAct2RunState(
  roster: RosterData,
  options: {
    seed: number;
    archetype: Archetype;
    difficulty?: RunDifficulty;
    bossRelicId?: string;
  },
): RunDispatchResult {
  const starter = roster.starterDecks[options.archetype];
  const normalizedSeed = options.seed >>> 0;
  const difficulty: RunDifficulty = options.difficulty ?? 'STANDARD';
  const builtAct2 = buildAct2DocketMap(roster, normalizedSeed ^ 0x2a2a2a2a, difficulty, options.archetype);
  const rolledDeck = rollStarterDeckCardIds(roster, options.archetype, builtAct2.nextRngState);
  const relicIds = [starter.startingRelicId];
  let act2BossRelicOffer: string[] = [];
  let phase: RunPhase = 'MAP';
  let rngState = rolledDeck.nextRngState;

  const deckCardIds = [...rolledDeck.cardIds];
  if (options.bossRelicId && roster.relics.some((r) => r.id === options.bossRelicId)) {
    relicIds.push(options.bossRelicId);
    if (options.bossRelicId === 'rel_boss_03') {
      const precedentCard = roster.cards.find(
        (c) => c.archetype === options.archetype && c.type === 'PRECEDENT',
      );
      if (precedentCard && !deckCardIds.includes(precedentCard.id)) {
        deckCardIds.push(precedentCard.id);
      }
    }
  } else {
    const bossPool = shuffle(
      roster.relics.filter((r) => r.tier === 'BOSS').map((r) => r.id),
      rngState,
    );
    rngState = bossPool.nextState;
    act2BossRelicOffer = bossPool.value.slice(0, 2);
    if (act2BossRelicOffer.length > 0) {
      phase = 'INTER_ACT';
    }
  }

  const state: RunState = {
    seed: normalizedSeed,
    rngState,
    archetype: options.archetype,
    difficulty,
    act: phase === 'INTER_ACT' ? 1 : 2,
    act2BossRelicOffer,
    itemSlots: [],
    maxItemSlots: 2,
    draftItemOffer: null,
    isPractice: true,
    caseHeat: 0,
    phase,
    deckCardIds,
    upgradedDeckIndices: [],
    relicIds,
    sweat: 0,
    maxSweat: 50,
    maxEnergy: 3,
    mapNodes: builtAct2.nodes,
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
    runLog: [`Practice run #${normalizedSeed} skipped straight to Act II (Federal Appeals).`],
  };

  return {
    state,
    events: [{ type: 'ACT_2_STARTED', seed: normalizedSeed }],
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
    draftItemOffer: null,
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
  let maxItemSlots = state.maxItemSlots;
  let itemSlots = state.itemSlots;
  let itemOfferId: string | null = null;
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
      const acquired = applyRelicAcquisition({ ...state, relicIds, rngState }, picked, roster);
      ({ relicIds, maxItemSlots, itemSlots, rngState } = acquired);
      const def = roster.relics.find((r) => r.id === picked);
      chips.push(`Stash: ${def?.name ?? picked}`);
      events.push({ type: 'RELIC_ACQUIRED', relicId: picked });
      if (acquired.bonusItemId) events.push({ type: 'ITEM_ACQUIRED', itemId: acquired.bonusItemId });
    } else {
      maxSweat += 5;
      chips.push('+5 Max Sweat');
    }
  }

  if (
    !state.act1Only &&
    outcome.grantRandomItem &&
    roster.items.length > 0
  ) {
    const rolledItem = rollRandomItemId(roster, rngState);
    rngState = rolledItem.nextRngState;
    if (rolledItem.itemId) {
      if (itemSlots.length < maxItemSlots) {
        itemSlots = [...itemSlots, rolledItem.itemId];
        const def = roster.items.find((i) => i.id === rolledItem.itemId);
        chips.push(`Item: ${def?.name ?? rolledItem.itemId}`);
        events.push({ type: 'ITEM_ACQUIRED', itemId: rolledItem.itemId });
      } else {
        itemOfferId = rolledItem.itemId;
      }
    }
  }

  if (outcome.grantRandomRareCard) {
    const allowGotcha = countGotchaCards(deckCardIds, roster) < MAX_GOTCHA_PER_RUN;
    const allowPrecedent = countPrecedentCards(deckCardIds, roster) < MAX_PRECEDENT_PER_RUN;
    const respectsCaps = (c: (typeof roster.cards)[number]): boolean =>
      (allowGotcha || c.isGotchaPayoff !== true) &&
      (allowPrecedent || c.type !== 'PRECEDENT') &&
      (c.minAct === undefined || c.minAct <= state.act);
    const rarePool = roster.cards
      .filter((c) => c.archetype === state.archetype && c.rarity === 'RARE' && respectsCaps(c))
      .map((c) => c.id);
    const fallbackPool = roster.cards
      .filter((c) => c.archetype === state.archetype && c.rarity === 'UNCOMMON' && respectsCaps(c))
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
    ...(itemOfferId ? { itemOfferId } : {}),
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
      maxItemSlots,
      itemSlots,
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

      let nextCaseHeat = state.caseHeat;
      let nextSweat = state.sweat;
      const heatStep = FEATURES.caseHeat ? (node.heatDelta ?? node.trackHeatDelta ?? 0) : 0;
      if (heatStep !== 0) {
        nextCaseHeat = Math.max(-2, Math.min(3, state.caseHeat + heatStep));
      }
      if (node.trackMutator === 'RECOVERY') {
        nextSweat = Math.max(0, state.sweat - 6);
      }

      // Adjacency unseal: entering a node reveals itself, every direct outgoing stop,
      // and (for legacy track saves) any Sealed Folder stops in the committed track.
      const revealIds = new Set<string>([node.id, ...node.nextIds]);
      const updatedMapNodes = state.mapNodes.map((n) => {
        if (!n.isSealedStop) return n;
        if (revealIds.has(n.id)) return { ...n, isSealedStop: false };
        if (
          node.legIndex !== undefined &&
          node.trackId !== undefined &&
          n.legIndex === node.legIndex &&
          n.trackId === node.trackId
        ) {
          return { ...n, isSealedStop: false };
        }
        return n;
      });

      if (node.kind === 'TRIAL') {
        const trialId = node.trialId;
        if (!trialId) throw new Error(`Trial node "${node.id}" missing trialId`);
        const isFinalBoss = node.nextIds.length === 0;
        const coldJuryMult =
          FEATURES.caseHeat && isFinalBoss && nextCaseHeat < 0
            ? 1 + Math.min(0.16, Math.abs(nextCaseHeat) * 0.08)
            : 1;
        const heatDrama =
          (FEATURES.caseHeat && isFinalBoss && nextCaseHeat > 0 ? nextCaseHeat * 15 : 0) +
          (node.trackMutator === 'PRESS_CIRCUS' ? 20 : 0);
        const combatInit = createCombatState(roster, {
          seed: state.rngState,
          archetype: state.archetype,
          trialId,
          deckCardIds: state.deckCardIds,
          upgradedDeckIndices: state.upgradedDeckIndices,
          relicIds: state.relicIds,
          itemSlots: state.itemSlots,
          maxItemSlots: state.maxItemSlots,
          maxSweat: state.maxSweat,
          startingSweat: nextSweat,
          maxEnergy: state.maxEnergy,
          ...(node.judgeName !== undefined ? { judgeName: node.judgeName } : {}),
          ...(node.judgeRuleId !== undefined ? { judgeRuleId: node.judgeRuleId } : {}),
          ...(node.judgeRuleSummary !== undefined
            ? { judgeRuleSummary: node.judgeRuleSummary }
            : {}),
          ...(FEATURES.juryProfiles && node.juryProfileId !== undefined
            ? { juryProfileId: node.juryProfileId }
            : {}),
          ...(FEATURES.juryProfiles && node.juryProfileName !== undefined
            ? { juryProfileName: node.juryProfileName }
            : {}),
          ...(FEATURES.juryProfiles && node.juryProfileSummary !== undefined
            ? { juryProfileSummary: node.juryProfileSummary }
            : {}),
          ...(node.juryTargetMultiplier !== undefined ||
          state.difficulty === 'SUPREME' ||
          coldJuryMult !== 1
            ? {
                juryTargetMultiplier:
                  (node.juryTargetMultiplier ?? 1) *
                  (state.difficulty === 'SUPREME' ? 1.1 : 1) *
                  coldJuryMult,
              }
            : {}),
          ...(FEATURES.jurorSeatPerks && node.jurorSeatIds !== undefined
            ? { jurorSeatIds: node.jurorSeatIds }
            : {}),
          ...(FEATURES.witnessTraits && node.witnessTraitId !== undefined
            ? { witnessTraitId: node.witnessTraitId }
            : {}),
          ...(FEATURES.witnessTraits && node.secondWitnessTraitId !== undefined
            ? { secondWitnessTraitId: node.secondWitnessTraitId }
            : {}),
          ...(FEATURES.witnessTraits && node.witnessTraitName !== undefined
            ? { witnessTraitName: node.witnessTraitName }
            : {}),
          ...(FEATURES.witnessTraits && node.witnessTraitSummary !== undefined
            ? { witnessTraitSummary: node.witnessTraitSummary }
            : {}),
          ...(node.witnessMaxMultiplier !== undefined || state.difficulty === 'SUPREME'
            ? {
                witnessMaxMultiplier:
                  (node.witnessMaxMultiplier ?? 1) * (state.difficulty === 'SUPREME' ? 1.12 : 1),
              }
            : {}),
          ...(heatDrama > 0 ? { extraStartingDrama: heatDrama } : {}),
          ...(node.witnessId !== undefined ? { witnessId: node.witnessId } : {}),
          ...(node.bossTwistId !== undefined ? { bossTwistId: node.bossTwistId } : {}),
          ...(node.bossTwist2Id !== undefined ? { bossTwist2Id: node.bossTwist2Id } : {}),
          ...(node.mediaHeadlineId !== undefined ? { mediaHeadlineId: node.mediaHeadlineId } : {}),
          ...(node.mediaHeadlineText !== undefined
            ? { mediaHeadlineText: node.mediaHeadlineText }
            : {}),
        });
        return {
          state: {
            ...state,
            caseHeat: nextCaseHeat,
            sweat: nextSweat,
            mapNodes: updatedMapNodes,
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

      const built = buildEventOptions(node, { ...state, sweat: nextSweat }, roster);
      return {
        state: {
          ...state,
          caseHeat: nextCaseHeat,
          sweat: nextSweat,
          mapNodes: updatedMapNodes,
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

        const carryRatio = state.difficulty === 'SUPREME' ? 0.65 : 0.55;
        const carriedSweat = Math.floor(nextCombat.sweat * carryRatio);

        if (isFinalBoss && state.act === 1 && state.act1Only) {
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
              itemSlots: [...nextCombat.itemSlots],
              sweat: carriedSweat,
              trialsWon: nextTrialsWon,
              totalTurns: nextTotalTurns,
              totalSanctions: nextTotalSanctions,
              runLog: [...state.runLog, 'Cleared Act I! Run victory!'],
            },
            events: runEvents,
            combatEvents: combatResult.events,
          };
        }

        if (isFinalBoss && state.act === 1) {
          // Full Sweat recovery + 1-of-2 Federal Boss Relic only (no extra card draft)
          const bossPool = shuffle(getUnownedBossRelics(state, roster), nextCombat.rngState);
          const bossOffer = bossPool.value.slice(0, 2);
          const sweatCleared = nextCombat.sweat;
          runEvents.push({
            type: 'INTER_ACT_ENTERED',
            sweatCleared,
            bossRelicIds: bossOffer,
          });
          return {
            state: {
              ...state,
              rngState: bossPool.nextState,
              phase: 'INTER_ACT',
              act2BossRelicOffer: bossOffer,
              completedNodeIds,
              activeCombat: nextCombat,
              itemSlots: [...nextCombat.itemSlots],
              sweat: 0,
              trialsWon: nextTrialsWon,
              totalTurns: nextTotalTurns,
              totalSanctions: nextTotalSanctions,
              runLog: [
                ...state.runLog,
                `Cleared Act I! Full recovery (cleared ${sweatCleared} Sweat). Advancing to Federal Appeals.`,
              ],
            },
            events: runEvents,
            combatEvents: combatResult.events,
          };
        }

        if (isFinalBoss && state.act === 2) {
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
              itemSlots: [...nextCombat.itemSlots],
              sweat: carriedSweat,
              trialsWon: nextTrialsWon,
              totalTurns: nextTotalTurns,
              totalSanctions: nextTotalSanctions,
              runLog: [...state.runLog, 'Won the Federal Appeal! Run victory!'],
            },
            events: runEvents,
            combatEvents: combatResult.events,
          };
        }

        const isFelonyReward =
          currentNode?.trialId === 'trial_02' || currentNode?.trialId === 'trial_05';
        const isEliteReward = Boolean(
          currentNode?.isElite ||
            currentNode?.guaranteedRareDraft ||
            currentNode?.trackMutator === 'HIGH_BOUNTY',
        );
        const draft = rollDraftOffer(
          state.archetype,
          nextCombat.rngState,
          roster,
          isFelonyReward || isEliteReward,
          state.deckCardIds,
          state.relicIds,
          isEliteReward,
          state.act,
        );
        const nextMapNodes = state.mapNodes;
        let nextRngState = draft.nextRngState;
        let draftRelicOffer: string | null = null;
        if (isFelonyReward || isEliteReward) {
          const unowned = shuffle(getUnownedRelics(state, roster), nextRngState);
          nextRngState = unowned.nextState;
          draftRelicOffer = unowned.value[0] ?? null;
        }
        let draftItemOffer: string | null = null;
        if (!state.act1Only && roster.items.length > 0) {
          const itemChanceRoll = nextFloat(nextRngState);
          nextRngState = itemChanceRoll.nextState;
          const dropChance =
            isEliteReward && state.act === 2 ? 1.0 : state.act === 2 ? 0.4 : 0.15;
          if (itemChanceRoll.value < dropChance) {
            const rolledItem = rollRandomItemId(roster, nextRngState);
            nextRngState = rolledItem.nextRngState;
            draftItemOffer = rolledItem.itemId;
          }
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
            itemSlots: [...nextCombat.itemSlots],
            sweat: carriedSweat,
            draftOffer: draft.cardIds,
            draftRelicOffer,
            draftItemOffer,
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
            itemSlots: [...nextCombat.itemSlots],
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
          itemSlots: [...nextCombat.itemSlots],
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
      const acq = applyRelicAcquisition(state, relicId, roster);
      const evs: RunEvent[] = [{ type: 'RELIC_ACQUIRED', relicId }];
      if (acq.bonusItemId) evs.push({ type: 'ITEM_ACQUIRED', itemId: acq.bonusItemId });
      return {
        state: {
          ...state,
          rngState: acq.rngState,
          relicIds: acq.relicIds,
          maxItemSlots: acq.maxItemSlots,
          itemSlots: acq.itemSlots,
          draftRelicOffer: null,
          runLog: [...state.runLog, `Claimed bonus stash: ${relicId}.`],
        },
        events: evs,
        combatEvents: [],
      };
    }

    case 'CLAIM_DRAFT_ITEM': {
      if (state.phase !== 'DRAFT' || state.draftItemOffer === null) {
        return { state, events: [], combatEvents: [] };
      }
      const itemId = state.draftItemOffer;
      const nextSlots = packItem(state, itemId, action.replaceSlotIndex);
      if (!nextSlots) return { state, events: [], combatEvents: [] };
      return {
        state: {
          ...state,
          itemSlots: nextSlots,
          draftItemOffer: null,
          runLog: [...state.runLog, `Packed briefcase item: ${itemId}.`],
        },
        events: [{ type: 'ITEM_ACQUIRED', itemId }],
        combatEvents: [],
      };
    }

    case 'SKIP_DRAFT_ITEM': {
      if (state.phase !== 'DRAFT' || state.draftItemOffer === null) {
        return { state, events: [], combatEvents: [] };
      }
      return {
        state: { ...state, draftItemOffer: null },
        events: [],
        combatEvents: [],
      };
    }

    case 'DISCARD_ITEM': {
      if (action.slotIndex < 0 || action.slotIndex >= state.itemSlots.length) {
        return { state, events: [], combatEvents: [] };
      }
      return {
        state: {
          ...state,
          itemSlots: state.itemSlots.filter((_, idx) => idx !== action.slotIndex),
        },
        events: [],
        combatEvents: [],
      };
    }

    case 'PICK_BOSS_RELIC': {
      if (state.phase !== 'INTER_ACT' || !state.act2BossRelicOffer.includes(action.relicId)) {
        return { state, events: [], combatEvents: [] };
      }
      const acq = applyRelicAcquisition(state, action.relicId, roster);
      const act2Map = buildAct2DocketMap(roster, acq.rngState, state.difficulty, state.archetype);
      const evs: RunEvent[] = [
        { type: 'BOSS_RELIC_PICKED', relicId: action.relicId },
        { type: 'ACT_2_STARTED', seed: state.seed },
      ];
      const bonusPrecedentName = acq.bonusCardId
        ? roster.cards.find((c) => c.id === acq.bonusCardId)?.name
        : undefined;
      return {
        state: {
          ...state,
          rngState: act2Map.nextRngState,
          act: 2,
          phase: 'MAP',
          sweat: 0,
          caseHeat: 0,
          relicIds: acq.relicIds,
          deckCardIds: acq.deckCardIds,
          maxItemSlots: acq.maxItemSlots,
          itemSlots: acq.itemSlots,
          act2BossRelicOffer: [],
          ...(state.isPractice
            ? {}
            : {
                act1MapNodes: state.mapNodes,
                act1CompletedNodeIds: state.completedNodeIds,
              }),
          mapNodes: act2Map.nodes,
          currentNodeId: null,
          completedNodeIds: [],
          activeCombat: null,
          draftOffer: [],
          draftRelicOffer: null,
          draftItemOffer: null,
          runLog: [
            ...state.runLog,
            bonusPrecedentName
              ? `Claimed Federal Boss Relic: ${action.relicId} (+${bonusPrecedentName}). Entered Act II (Federal Appeals).`
              : `Claimed Federal Boss Relic: ${action.relicId}. Entered Act II (Federal Appeals).`,
          ],
        },
        events: evs,
        combatEvents: [],
      };
    }

    case 'SKIP_BOSS_RELIC': {
      if (state.phase !== 'INTER_ACT') {
        return { state, events: [], combatEvents: [] };
      }
      const act2Map = buildAct2DocketMap(roster, state.rngState, state.difficulty, state.archetype);
      return {
        state: {
          ...state,
          rngState: act2Map.nextRngState,
          act: 2,
          phase: 'MAP',
          sweat: 0,
          caseHeat: 0,
          act2BossRelicOffer: [],
          ...(state.isPractice
            ? {}
            : {
                act1MapNodes: state.mapNodes,
                act1CompletedNodeIds: state.completedNodeIds,
              }),
          mapNodes: act2Map.nodes,
          currentNodeId: null,
          completedNodeIds: [],
          activeCombat: null,
          draftOffer: [],
          draftRelicOffer: null,
          draftItemOffer: null,
          runLog: [...state.runLog, 'Skipped Federal Boss Relic. Entered Act II (Federal Appeals).'],
        },
        events: [{ type: 'ACT_2_STARTED', seed: state.seed }],
        combatEvents: [],
      };
    }

    case 'PICK_DRAFT_CARD':
    case 'SKIP_DRAFT': {
      if (state.phase !== 'DRAFT' || state.draftItemOffer !== null) {
        return { state, events: [], combatEvents: [] };
      }
      if (action.type === 'PICK_DRAFT_CARD' && !state.draftOffer.includes(action.cardId)) {
        return { state, events: [], combatEvents: [] };
      }
      const card = action.type === 'PICK_DRAFT_CARD' ? getCardById(roster, action.cardId) : null;
      const next = state.draftRelicOffer === null
        ? { state, events: [] }
        : dispatchRunInner(state, { type: 'CLAIM_DRAFT_RELIC' }, roster);
      return {
        state: {
          ...advanceNodeCompleted(next.state, state.currentNodeId ?? ''),
          deckCardIds: card ? [...state.deckCardIds, card.id] : state.deckCardIds,
          runLog: [...next.state.runLog, card ? `Drafted ${card.name}.` : 'Skipped card draft.'],
        },
        events: card ? [...next.events, { type: 'CARD_DRAFTED', cardId: card.id }] : next.events,
        combatEvents: [],
      };
    }

    case 'RESOLVE_EVENT_ITEM': {
      const itemId = state.eventResult?.itemOfferId;
      if (state.phase !== 'EVENT' || !state.eventResult || !itemId) {
        return { state, events: [], combatEvents: [] };
      }
      const itemSlots = action.replaceSlotIndex === null
        ? state.itemSlots
        : packItem(state, itemId, action.replaceSlotIndex);
      if (!itemSlots) return { state, events: [], combatEvents: [] };
      const accepted = action.replaceSlotIndex !== null;
      return {
        state: {
          ...state,
          itemSlots,
          eventResult: {
            ...state.eventResult,
            itemOfferId: null,
            chips: [...state.eventResult.chips, accepted
              ? `Packed: ${roster.items.find((item) => item.id === itemId)?.name ?? itemId}`
              : 'Left the item'],
          },
        },
        events: accepted ? [{ type: 'ITEM_ACQUIRED', itemId }] : [],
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

      if (option.itemId !== undefined && state.itemSlots.length >= state.maxItemSlots) {
        return {
          state: {
            ...state,
            eventResult: {
              title: 'Briefcase Full',
              summary: 'Swap an item or leave the new one behind.',
              tone: 'NEUTRAL',
              chips: [],
              itemOfferId: option.itemId,
            },
          },
          events: [],
          combatEvents: [],
        };
      }

      const events: RunEvent[] = [{ type: 'PLEA_SIGNED', label: option.label }];
      let relicIds = state.relicIds;
      let maxItemSlots = state.maxItemSlots;
      let itemSlots = state.itemSlots;
      let rngState = state.rngState;
      if (option.relicId !== undefined && !relicIds.includes(option.relicId)) {
        const acq = applyRelicAcquisition(state, option.relicId, roster);
        relicIds = acq.relicIds;
        maxItemSlots = acq.maxItemSlots;
        itemSlots = acq.itemSlots;
        rngState = acq.rngState;
        events.push({ type: 'RELIC_ACQUIRED', relicId: option.relicId });
        if (acq.bonusItemId) events.push({ type: 'ITEM_ACQUIRED', itemId: acq.bonusItemId });
      }
      if (option.itemId !== undefined && itemSlots.length < maxItemSlots) {
        itemSlots = [...itemSlots, option.itemId];
        events.push({ type: 'ITEM_ACQUIRED', itemId: option.itemId });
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
          rngState,
          relicIds,
          maxItemSlots,
          itemSlots,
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
      if (removed === undefined || state.deckCardIds.length <= 5) {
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
      if (state.phase !== 'EVENT' || state.eventResult === null || state.eventResult.itemOfferId) {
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
      if (state.phase !== 'EVENT' || state.eventResult?.itemOfferId) {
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
  if (state.itemSlots.length > state.maxItemSlots) {
    failures.push(`itemSlots (${state.itemSlots.length}) > maxItemSlots (${state.maxItemSlots})`);
  }
  if (failures.length > 0) {
    throw new Error(`Run invariant violation:\n- ${failures.join('\n- ')}`);
  }
}
