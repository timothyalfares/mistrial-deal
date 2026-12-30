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
  secondTrait?: WitnessTraitDefinition | undefined,
): DocketNode {
  if (!trait) return node;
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

export function buildDocketMap(
  roster: RosterData,
  rngState: number,
  difficulty: RunDifficulty = 'STANDARD',
  archetype?: Archetype,
): { nodes: DocketNode[]; nextRngState: number } {
  const firstRoll = shuffle(roster.judges, rngState);
  const secondRoll = shuffle(roster.judges, firstRoll.nextState);
  const juryCandidates =
    archetype !== undefined && archetype !== 'SHOWMAN'
      ? roster.juryProfiles.filter((j) => j.id !== 'jury_tabloid')
      : roster.juryProfiles;
  const juryRoll = shuffle(
    juryCandidates.length > 0 ? juryCandidates : roster.juryProfiles,
    secondRoll.nextState,
  );
  const juryRoll2 = shuffle(
    juryCandidates.length > 0 ? juryCandidates : roster.juryProfiles,
    juryRoll.nextState,
  );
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
  const stopByKind = (kind: Exclude<DocketNodeKind, 'TRIAL'>) =>
    stopPool.find((s) => s.kind === kind) ?? stopPool[0]!;

  // Roll unique courthouse incidents for any COURTHOUSE_EVENT stops (hidden until tapped)
  const incidentRoll = shuffle(roster.courthouseEvents, bossTwistRoll.nextState);
  let incidentCursor = 0;
  const attachIncident = (node: DocketNode): DocketNode => {
    if (node.kind !== 'COURTHOUSE_EVENT') return node;
    const evt = incidentRoll.value[incidentCursor++ % incidentRoll.value.length];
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
  const judgeB1 = secondRoll.value[0] ?? judgeM1;

  const juryM1 = juryRoll.value[0];
  const juryB1 = juryRoll2.value[0] ?? juryM1;

  const traitM1 = traitRoll.value[0];
  const traitB1 = traitRoll2.value[0] ?? traitM1;

  const witnessM1 = misdWitnessRoll.value[0];
  const witnessB1 = bossWitnessRoll.value[0];

  const ALL_MUTATORS: TrackMutatorId[] = [
    'PRESS_CIRCUS',
    'HIGH_BOUNTY',
    'DOUBLE_QUIRK',
    'RECOVERY',
  ];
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
          trialNode = withTierScale(trialNode, 0.94, 0.92);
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
  guaranteedRare = false,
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
        description: 'Permanently upgrade 1 card in your deck (+3 Jury/Block/Nerve or +1 Evidence).',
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
  options: { seed: number; archetype: Archetype; difficulty?: RunDifficulty },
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

      let nextCaseHeat = state.caseHeat;
      let nextSweat = state.sweat;
      const heatStep = node.heatDelta ?? node.trackHeatDelta ?? 0;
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
          isFinalBoss && nextCaseHeat < 0 ? 1 + Math.min(0.16, Math.abs(nextCaseHeat) * 0.08) : 1;
        const heatDrama =
          (isFinalBoss && nextCaseHeat > 0 ? nextCaseHeat * 15 : 0) +
          (node.trackMutator === 'PRESS_CIRCUS' ? 20 : 0);
        const combatInit = createCombatState(roster, {
          seed: state.rngState,
          archetype: state.archetype,
          trialId,
          deckCardIds: state.deckCardIds,
          upgradedDeckIndices: state.upgradedDeckIndices,
          relicIds: state.relicIds,
          maxSweat: state.maxSweat,
          startingSweat: nextSweat,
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
          ...(node.witnessTraitId !== undefined ? { witnessTraitId: node.witnessTraitId } : {}),
          ...(node.secondWitnessTraitId !== undefined
            ? { secondWitnessTraitId: node.secondWitnessTraitId }
            : {}),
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

        const carryRatio = state.difficulty === 'SUPREME' ? 0.55 : 0.43;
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

        const isFelonyReward = currentNode?.trialId === 'trial_02';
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
        );
        const nextMapNodes = state.mapNodes;
        let nextRngState = draft.nextRngState;
        let draftRelicOffer: string | null = null;
        if (isFelonyReward || isEliteReward) {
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
