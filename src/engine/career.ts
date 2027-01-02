import type { Archetype } from '../types/cards';
import { getTotalTrialCount, type RunDifficulty, type RunState } from './run';

export interface RunHistoryEntry {
  id: string;
  seed: number;
  archetype: Archetype;
  difficulty?: RunDifficulty;
  actReached?: 1 | 2;
  outcome: 'VICTORY' | 'DEFEAT';
  trialsWon: number;
  totalTrials: number;
  totalTurns: number;
  totalSanctions: number;
  deckSize: number;
  stashCount: number;
  playedAt: number;
}

export interface ArchetypeStats {
  runs: number;
  wins: number;
  bestTurns: number | null;
  act1Clears?: number;
  federalWins?: number;
  bestFederalTurns?: number | null;
  supremeWins?: number;
  bestSupremeTurns?: number | null;
}

export function isSupremeUnlocked(
  record: CareerRecord,
  archetype: Archetype,
  options?: { act1Only?: boolean },
): boolean {
  const arch = record.byArchetype[archetype];
  if (options?.act1Only) {
    return (arch.act1Clears ?? 0) > 0;
  }
  return (arch.federalWins ?? 0) > 0;
}

export function getTotalAct1Clears(record: CareerRecord): number {
  let sum = 0;
  for (const arch of ARCHETYPES) {
    sum += record.byArchetype[arch].act1Clears ?? 0;
  }
  return Math.max(sum, record.totalWins);
}

export function isArchetypeUnlocked(
  record: CareerRecord,
  archetype: Archetype,
  options?: { act1Only?: boolean },
): boolean {
  if (archetype === 'INVESTIGATOR' || archetype === 'STONEWALL') {
    return true;
  }
  // Preserve access for existing players who already played this defender
  if ((record.byArchetype[archetype]?.runs ?? 0) > 0) {
    return true;
  }
  const act1Clears = getTotalAct1Clears(record);
  if (archetype === 'SHOWMAN') {
    return act1Clears >= 1;
  }
  if (archetype === 'CHAOS_GREMLIN') {
    if (options?.act1Only) {
      return act1Clears >= 2;
    }
    return record.totalWins >= 1;
  }
  return true;
}

export function getArchetypeUnlockHint(
  archetype: Archetype,
  options?: { act1Only?: boolean },
): string | null {
  if (archetype === 'SHOWMAN') {
    return 'Clear Act I to unlock';
  }
  if (archetype === 'CHAOS_GREMLIN') {
    return options?.act1Only ? 'Clear Act I twice to unlock' : 'Win a full run to unlock';
  }
  return null;
}

export interface CareerRecord {
  version: 1;
  totalRuns: number;
  totalWins: number;
  currentStreak: number;
  bestStreak: number;
  bestWinTurns: number | null;
  byArchetype: Record<Archetype, ArchetypeStats>;
  recentRuns: RunHistoryEntry[];
}

export interface RecordedRunMeta {
  isNewBestTurns: boolean;
  isNewBestStreak: boolean;
  newlyUnlockedArchetypes: Archetype[];
}

const ARCHETYPES: readonly Archetype[] = [
  'INVESTIGATOR',
  'SHOWMAN',
  'STONEWALL',
  'CHAOS_GREMLIN',
];

export const MAX_RECENT_RUNS = 10;

export function createEmptyCareerRecord(): CareerRecord {
  return {
    version: 1,
    totalRuns: 0,
    totalWins: 0,
    currentStreak: 0,
    bestStreak: 0,
    bestWinTurns: null,
    byArchetype: {
      INVESTIGATOR: { runs: 0, wins: 0, bestTurns: null },
      SHOWMAN: { runs: 0, wins: 0, bestTurns: null },
      STONEWALL: { runs: 0, wins: 0, bestTurns: null },
      CHAOS_GREMLIN: { runs: 0, wins: 0, bestTurns: null },
    },
    recentRuns: [],
  };
}

export function recordRunOutcome(
  record: CareerRecord,
  runState: RunState,
  playedAt: number,
): { record: CareerRecord; meta: RecordedRunMeta } {
  if (runState.phase !== 'RUN_VICTORY' && runState.phase !== 'RUN_DEFEAT') {
    return {
      record,
      meta: { isNewBestTurns: false, isNewBestStreak: false, newlyUnlockedArchetypes: [] },
    };
  }
  if (runState.isPractice) {
    return {
      record,
      meta: { isNewBestTurns: false, isNewBestStreak: false, newlyUnlockedArchetypes: [] },
    };
  }

  const won = runState.phase === 'RUN_VICTORY';
  const difficulty: RunDifficulty = runState.difficulty ?? 'STANDARD';
  const actReached: 1 | 2 = runState.act === 2 ? 2 : 1;
  const entry: RunHistoryEntry = {
    id: `${runState.seed}_${playedAt}`,
    seed: runState.seed,
    archetype: runState.archetype,
    difficulty,
    actReached,
    outcome: won ? 'VICTORY' : 'DEFEAT',
    trialsWon: runState.trialsWon,
    totalTrials: getTotalTrialCount(runState),
    totalTurns: runState.totalTurns,
    totalSanctions: runState.totalSanctions,
    deckSize: runState.deckCardIds.length,
    stashCount: runState.relicIds.length,
    playedAt,
  };

  const currentStreak = won ? record.currentStreak + 1 : 0;
  const isNewBestStreak = won && currentStreak > record.bestStreak;
  const bestStreak = Math.max(record.bestStreak, currentStreak);

  const isNewBestTurns =
    won && (record.bestWinTurns === null || runState.totalTurns < record.bestWinTurns);
  const bestWinTurns = isNewBestTurns ? runState.totalTurns : record.bestWinTurns;

  const prevArch = record.byArchetype[runState.archetype];
  const nextArchBestTurns = won
    ? prevArch.bestTurns === null
      ? runState.totalTurns
      : Math.min(prevArch.bestTurns, runState.totalTurns)
    : prevArch.bestTurns;
  const prevAct1Clears = prevArch.act1Clears ?? 0;
  const prevFederalWins = prevArch.federalWins ?? 0;
  const prevBestFederalTurns = prevArch.bestFederalTurns ?? null;
  const clearedAct1 = won || actReached === 2;
  const isFederalWin = won && actReached === 2;
  const nextBestFederalTurns = isFederalWin
    ? prevBestFederalTurns === null
      ? runState.totalTurns
      : Math.min(prevBestFederalTurns, runState.totalTurns)
    : prevBestFederalTurns;
  const prevSupremeWins = prevArch.supremeWins ?? 0;
  const prevBestSupremeTurns = prevArch.bestSupremeTurns ?? null;
  const isSupremeWin = won && difficulty === 'SUPREME';
  const nextSupremeWins = prevSupremeWins + (isSupremeWin ? 1 : 0);
  const nextBestSupremeTurns = isSupremeWin
    ? prevBestSupremeTurns === null
      ? runState.totalTurns
      : Math.min(prevBestSupremeTurns, runState.totalTurns)
    : prevBestSupremeTurns;

  const nextRecord: CareerRecord = {
    version: 1,
    totalRuns: record.totalRuns + 1,
    totalWins: record.totalWins + (won ? 1 : 0),
    currentStreak,
    bestStreak,
    bestWinTurns,
    byArchetype: {
      ...record.byArchetype,
      [runState.archetype]: {
        runs: prevArch.runs + 1,
        wins: prevArch.wins + (won ? 1 : 0),
        bestTurns: nextArchBestTurns,
        act1Clears: prevAct1Clears + (clearedAct1 ? 1 : 0),
        federalWins: prevFederalWins + (isFederalWin ? 1 : 0),
        bestFederalTurns: nextBestFederalTurns,
        supremeWins: nextSupremeWins,
        bestSupremeTurns: nextBestSupremeTurns,
      },
    },
    recentRuns: [entry, ...record.recentRuns].slice(0, MAX_RECENT_RUNS),
  };

  const unlockOpts = { act1Only: runState.act1Only === true };
  const newlyUnlockedArchetypes = ARCHETYPES.filter(
    (arch) =>
      !isArchetypeUnlocked(record, arch, unlockOpts) &&
      isArchetypeUnlocked(nextRecord, arch, unlockOpts),
  );

  return {
    record: nextRecord,
    meta: { isNewBestTurns, isNewBestStreak, newlyUnlockedArchetypes },
  };
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidArchetype(value: unknown): value is Archetype {
  return typeof value === 'string' && ARCHETYPES.includes(value as Archetype);
}

export function parseCareerRecord(raw: string | null): CareerRecord {
  if (!raw) return createEmptyCareerRecord();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createEmptyCareerRecord();
    }
    const obj = parsed as Record<string, unknown>;
    if (obj['version'] !== 1) return createEmptyCareerRecord();

    const base = createEmptyCareerRecord();
    const byArchRaw = obj['byArchetype'];
    if (byArchRaw && typeof byArchRaw === 'object' && !Array.isArray(byArchRaw)) {
      for (const arch of ARCHETYPES) {
        if (!Object.hasOwn(byArchRaw, arch)) continue;
        const entry = (byArchRaw as Record<string, unknown>)[arch];
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
          const e = entry as Record<string, unknown>;
          const parsedArch: ArchetypeStats = {
            runs: isFiniteNonNeg(e['runs']) ? Math.floor(e['runs']) : 0,
            wins: isFiniteNonNeg(e['wins']) ? Math.floor(e['wins']) : 0,
            bestTurns: isFiniteNonNeg(e['bestTurns']) ? Math.floor(e['bestTurns']) : null,
          };
          if (isFiniteNonNeg(e['act1Clears'])) {
            parsedArch.act1Clears = Math.floor(e['act1Clears']);
          }
          if (isFiniteNonNeg(e['federalWins'])) {
            parsedArch.federalWins = Math.floor(e['federalWins']);
          }
          if (isFiniteNonNeg(e['bestFederalTurns'])) {
            parsedArch.bestFederalTurns = Math.floor(e['bestFederalTurns']);
          } else if (e['bestFederalTurns'] === null) {
            parsedArch.bestFederalTurns = null;
          }
          if (isFiniteNonNeg(e['supremeWins'])) {
            parsedArch.supremeWins = Math.floor(e['supremeWins']);
          }
          if (isFiniteNonNeg(e['bestSupremeTurns'])) {
            parsedArch.bestSupremeTurns = Math.floor(e['bestSupremeTurns']);
          } else if (e['bestSupremeTurns'] === null) {
            parsedArch.bestSupremeTurns = null;
          }
          base.byArchetype[arch] = parsedArch;
        }
      }
    }

    const recentRuns: RunHistoryEntry[] = [];
    if (Array.isArray(obj['recentRuns'])) {
      for (const item of obj['recentRuns'].slice(0, MAX_RECENT_RUNS)) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const r = item as Record<string, unknown>;
        if (
          typeof r['id'] === 'string' &&
          isFiniteNonNeg(r['seed']) &&
          isValidArchetype(r['archetype']) &&
          (r['outcome'] === 'VICTORY' || r['outcome'] === 'DEFEAT') &&
          isFiniteNonNeg(r['trialsWon']) &&
          isFiniteNonNeg(r['totalTrials']) &&
          isFiniteNonNeg(r['totalTurns']) &&
          isFiniteNonNeg(r['totalSanctions']) &&
          isFiniteNonNeg(r['deckSize']) &&
          isFiniteNonNeg(r['stashCount']) &&
          isFiniteNonNeg(r['playedAt'])
        ) {
          const difficulty: RunDifficulty | undefined =
            r['difficulty'] === 'SUPREME' || r['difficulty'] === 'STANDARD'
              ? r['difficulty']
              : undefined;
          const actReached: 1 | 2 | undefined =
            r['actReached'] === 2 ? 2 : r['actReached'] === 1 ? 1 : undefined;
          recentRuns.push({
            id: r['id'],
            seed: Math.floor(r['seed']),
            archetype: r['archetype'],
            ...(difficulty !== undefined ? { difficulty } : {}),
            ...(actReached !== undefined ? { actReached } : {}),
            outcome: r['outcome'],
            trialsWon: Math.floor(r['trialsWon']),
            totalTrials: Math.floor(r['totalTrials']),
            totalTurns: Math.floor(r['totalTurns']),
            totalSanctions: Math.floor(r['totalSanctions']),
            deckSize: Math.floor(r['deckSize']),
            stashCount: Math.floor(r['stashCount']),
            playedAt: Math.floor(r['playedAt']),
          });
        }
      }
    }

    return {
      version: 1,
      totalRuns: isFiniteNonNeg(obj['totalRuns']) ? Math.floor(obj['totalRuns']) : 0,
      totalWins: isFiniteNonNeg(obj['totalWins']) ? Math.floor(obj['totalWins']) : 0,
      currentStreak: isFiniteNonNeg(obj['currentStreak']) ? Math.floor(obj['currentStreak']) : 0,
      bestStreak: isFiniteNonNeg(obj['bestStreak']) ? Math.floor(obj['bestStreak']) : 0,
      bestWinTurns: isFiniteNonNeg(obj['bestWinTurns']) ? Math.floor(obj['bestWinTurns']) : null,
      byArchetype: base.byArchetype,
      recentRuns,
    };
  } catch {
    return createEmptyCareerRecord();
  }
}

export function serializeCareerRecord(record: CareerRecord): string {
  return JSON.stringify(record);
}
