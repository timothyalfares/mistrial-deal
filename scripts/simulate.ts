import { getCardById, getInstanceCardDef, loadRosterData } from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import { dispatch } from '../src/engine/reducer';
import { getEffectiveCardCost } from '../src/engine/relics';
import {
  assertRunInvariants,
  createRunState,
  dispatchRun,
  getSelectableNodeIds,
} from '../src/engine/run';
import type { CombatState } from '../src/engine/state';
import { createCombatState } from '../src/engine/state';
import type { Archetype } from '../src/types/cards';

const roster = loadRosterData();
const SEEDS_PER_MATCHUP = 100;
const MAX_TURNS = 40;

function pickBestCardIndex(state: CombatState): number {
  let bestIdx = -1;
  let bestScore = -Infinity;

  state.hand.forEach((inst, idx) => {
    const card = getInstanceCardDef(roster, inst);
    const cost = getEffectiveCardCost(state, card);
    if (cost > state.energy) return;

    const fx = card.effects;
    let score = 0;

    if (card.type === 'SANCTION') {
      score = state.sweat >= state.maxSweat * 0.6 ? 26 : 16;
    } else {
      const isGotchaReady =
        'isGotchaPayoff' in card && card.isGotchaPayoff && state.evidenceStacks > 0;
      const inDanger = state.sweat >= state.maxSweat * 0.55;
      const blockWeight = inDanger ? 2.8 : 1.5;

      if (isGotchaReady) score += 42 + state.evidenceStacks * 6;
      if (fx.evidence && fx.evidence > 0) score += fx.evidence * 7;
      if (fx.jury && fx.jury > 0) score += fx.jury * 2.5;
      if (fx.juryPerSanction) score += fx.juryPerSanction * state.sanctionsCount * 2.5;
      if (fx.juryFromBlockRatio) {
        score += Math.floor((state.block + (fx.block ?? 0)) * fx.juryFromBlockRatio) * 2.5;
      }
      if (fx.block && fx.block > 0) score += fx.block * blockWeight;
      if (fx.witness && fx.witness < 0) score += Math.abs(fx.witness) * 1.8;
      if (fx.draw && fx.draw > 0) score += fx.draw * 6;
      if (fx.drama && fx.drama > 0 && state.drama < 100) score += fx.drama * 0.4;
      if (fx.contempt && fx.contempt > 0 && state.archetype === 'CHAOS_GREMLIN') {
        score += fx.contempt * 0.4;
      }
      if (fx.sweat && fx.sweat < 0 && state.sweat > 0) score += Math.abs(fx.sweat) * 3;
      if (cost === 0) score += 8;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  return bestIdx;
}

function runTrial(
  seed: number,
  archetype: Archetype,
  trialId: string,
): { won: boolean; turns: number; sweat: number; sanctions: number } {
  let { state } = createCombatState(roster, { seed, archetype, trialId });
  const initialDeckSize =
    state.drawPile.length + state.hand.length + state.discardPile.length + state.exhaustPile.length;
  assertCombatInvariants(state, initialDeckSize);

  while (state.phase === 'PLAYER_TURN' && state.turn <= MAX_TURNS) {
    const idx = pickBestCardIndex(state);
    const next =
      idx >= 0
        ? dispatch(state, { type: 'PLAY_CARD', handIndex: idx }, roster)
        : dispatch(state, { type: 'END_TURN' }, roster);
    state = next.state;
    assertCombatInvariants(state, initialDeckSize);
  }

  return {
    won: state.phase === 'VICTORY',
    turns: state.turn,
    sweat: state.sweat,
    sanctions: state.sanctionsCount,
  };
}

function pickDraftCard(archetype: Archetype, offer: string[]): string {
  const rank = (id: string): number => {
    const card = getCardById(roster, id);
    const onArch = 'archetype' in card && card.archetype === archetype ? 10 : 0;
    const rarity =
      'rarity' in card && card.rarity === 'RARE'
        ? 3
        : 'rarity' in card && card.rarity === 'UNCOMMON'
          ? 2
          : 1;
    return onArch + rarity;
  };
  return [...offer].sort((a, b) => rank(b) - rank(a))[0] ?? '';
}

function runFullDraftedRun(
  seed: number,
  archetype: Archetype,
  smartRest = true,
  difficulty: 'STANDARD' | 'SUPREME' = 'STANDARD',
): {
  won: boolean;
  trialsWon: number;
  turns: number;
  diedAtTrial: number | null;
  relics: number;
  upgrades: number;
  sweatAtEnd: number;
  mistrialDeals: number;
  judgeAtLoss: string | null;
  witnessAtLoss: string | null;
  traitAtLoss: string | null;
} {
  let { state } = createRunState(roster, { seed, archetype, difficulty });
  let guard = 0;
  let mistrialDeals = 0;

  while (state.phase !== 'RUN_VICTORY' && state.phase !== 'RUN_DEFEAT' && guard < 600) {
    guard += 1;
    assertRunInvariants(state);

    if (state.phase === 'MAP') {
      const choices = getSelectableNodeIds(state);
      const preferred = choices.includes('node_e2')
        ? 'node_e2'
        : choices.includes('node_e3')
          ? 'node_e3'
          : choices[0];
      if (!preferred) break;
      state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: preferred }, roster).state;
    } else if (state.phase === 'COMBAT' && state.activeCombat) {
      const c = state.activeCombat;
      if (
        !c.mistrialDealUsed &&
        c.energy >= 2 &&
        c.sweat >= Math.ceil(c.maxSweat * 0.72) &&
        c.juryScore < c.targetJuryScore * 0.85
      ) {
        mistrialDeals += 1;
        state = dispatchRun(
          state,
          { type: 'COMBAT_ACTION', action: { type: 'CUT_MISTRIAL_DEAL' } },
          roster,
        ).state;
        continue;
      }
      const idx = pickBestCardIndex(c);
      const action =
        idx >= 0 ? { type: 'PLAY_CARD' as const, handIndex: idx } : { type: 'END_TURN' as const };
      state = dispatchRun(state, { type: 'COMBAT_ACTION', action }, roster).state;
    } else if (state.phase === 'DRAFT') {
      if (state.draftRelicOffer !== null) {
        state = dispatchRun(state, { type: 'CLAIM_DRAFT_RELIC' }, roster).state;
      }
      const pick = pickDraftCard(archetype, state.draftOffer);
      state = pick
        ? dispatchRun(state, { type: 'PICK_DRAFT_CARD', cardId: pick }, roster).state
        : dispatchRun(state, { type: 'SKIP_DRAFT' }, roster).state;
    } else if (state.phase === 'EVENT') {
      if (state.eventResult !== null) {
        state = dispatchRun(state, { type: 'DISMISS_EVENT_RESULT' }, roster).state;
      } else if (state.purgeMode) {
        state = dispatchRun(state, { type: 'PURGE_CARD', deckIndex: 0 }, roster).state;
      } else if (state.upgradeMode) {
        const upgIdx = state.deckCardIds.findIndex((_, i) => !state.upgradedDeckIndices.includes(i));
        state =
          upgIdx >= 0
            ? dispatchRun(state, { type: 'UPGRADE_CARD', deckIndex: upgIdx }, roster).state
            : dispatchRun(state, { type: 'SKIP_EVENT' }, roster).state;
      } else {
        const recess = smartRest
          ? state.eventOptions.find((o) => o.id === 'take_recess')
          : undefined;
        const opt =
          recess && state.sweat >= Math.ceil(state.maxSweat * 0.3)
            ? recess
            : state.eventOptions[0];
        state = opt
          ? dispatchRun(state, { type: 'CHOOSE_EVENT_OPTION', optionId: opt.id }, roster).state
          : dispatchRun(state, { type: 'SKIP_EVENT' }, roster).state;
      }
    }
  }

  const lost = state.phase !== 'RUN_VICTORY';
  return {
    won: state.phase === 'RUN_VICTORY',
    trialsWon: state.trialsWon,
    turns: state.totalTurns,
    diedAtTrial: lost ? state.trialsWon + 1 : null,
    relics: state.relicIds.length,
    upgrades: state.upgradedDeckIndices.length,
    sweatAtEnd: state.sweat,
    mistrialDeals,
    judgeAtLoss: lost ? (state.activeCombat?.judgeRuleId ?? null) : null,
    witnessAtLoss: lost ? (state.activeCombat?.witnessName ?? null) : null,
    traitAtLoss: lost ? (state.activeCombat?.witnessTraitName ?? null) : null,
  };
}

console.log(`Mistrial Deal — Balance Simulator (${SEEDS_PER_MATCHUP} seeds/matchup, Draw 4)`);
console.log('-----------------------------------------------------------------------------');
console.log('Trial    | Archetype      | Win%  | Avg Turns | Avg Sweat | Avg Sanctions');
console.log('-----------------------------------------------------------------------------');

for (const trial of roster.trials) {
  for (const archetype of roster.archetypes) {
    let wins = 0;
    let totalTurns = 0;
    let totalSweat = 0;
    let totalSanctions = 0;

    for (let s = 1; s <= SEEDS_PER_MATCHUP; s++) {
      const result = runTrial(s * 1009, archetype, trial.id);
      if (result.won) wins += 1;
      totalTurns += result.turns;
      totalSweat += result.sweat;
      totalSanctions += result.sanctions;
    }

    const winPct = `${Math.round((wins / SEEDS_PER_MATCHUP) * 100)}%`.padStart(4);
    const avgTurns = (totalTurns / SEEDS_PER_MATCHUP).toFixed(1).padStart(9);
    const avgSweat = `${(totalSweat / SEEDS_PER_MATCHUP).toFixed(1)}/50`.padStart(9);
    const avgSanctions = (totalSanctions / SEEDS_PER_MATCHUP).toFixed(2).padStart(13);
    console.log(
      `${trial.id.padEnd(8)} | ${archetype.padEnd(14)} | ${winPct}  | ${avgTurns} | ${avgSweat} | ${avgSanctions}`,
    );
  }
}

console.log('\nFull 5-Trial Drafted Runs (200 runs/archetype, smart Recess + Mistrial Deal)');
console.log('-----------------------------------------------------------------------------');
console.log('Archetype      | Run Win% | Avg Trials | Avg Turns | Deaths [T1 T2 T3 T4 T5]');
console.log('-----------------------------------------------------------------------------');

const judgeDeaths = new Map<string, number>();
const witnessDeaths = new Map<string, number>();
const traitDeaths = new Map<string, number>();
const RUNS_PER_ARCH = 200;

for (const archetype of roster.archetypes) {
  let wins = 0;
  let trialsSum = 0;
  let turnsSum = 0;
  let dealSum = 0;
  const deathBuckets = [0, 0, 0, 0, 0];

  for (let s = 1; s <= RUNS_PER_ARCH; s++) {
    const r = runFullDraftedRun(s * 2027, archetype, true);
    if (r.won) wins += 1;
    trialsSum += r.trialsWon;
    turnsSum += r.turns;
    dealSum += r.mistrialDeals;
    if (r.diedAtTrial !== null && r.diedAtTrial >= 1 && r.diedAtTrial <= 5) {
      deathBuckets[r.diedAtTrial - 1]! += 1;
    }
    if (r.judgeAtLoss) judgeDeaths.set(r.judgeAtLoss, (judgeDeaths.get(r.judgeAtLoss) ?? 0) + 1);
    if (r.witnessAtLoss)
      witnessDeaths.set(r.witnessAtLoss, (witnessDeaths.get(r.witnessAtLoss) ?? 0) + 1);
    if (r.traitAtLoss) traitDeaths.set(r.traitAtLoss, (traitDeaths.get(r.traitAtLoss) ?? 0) + 1);
  }

  const bucketStr = deathBuckets.map((n) => String(n).padStart(2)).join(' ');
  console.log(
    `${archetype.padEnd(14)} | ${`${Math.round((wins / RUNS_PER_ARCH) * 100)}%`.padStart(7)}  | ${(trialsSum / RUNS_PER_ARCH).toFixed(2).padStart(10)} | ${(turnsSum / RUNS_PER_ARCH).toFixed(1).padStart(9)} | [${bucketStr}] (deals/run ${(dealSum / RUNS_PER_ARCH).toFixed(2)})`,
  );
}

const topOf = (m: Map<string, number>) =>
  [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');

console.log('\nLoss Attribution across 800 drafted runs:');
console.log(`  Judges:    ${topOf(judgeDeaths)}`);
console.log(`  Witnesses: ${topOf(witnessDeaths)}`);
console.log(`  Traits:    ${topOf(traitDeaths)}`);
console.log('\nSupreme Appeals — 200 drafted runs/archetype (+10% Jury, +12% Poise, 55% Sweat carry, Double Boss Twist)');
console.log('-----------------------------------------------------------------------------');
console.log('Archetype      | Run Win% | Avg Trials | Avg Turns | Deaths [T1 T2 T3 T4 T5]');
console.log('-----------------------------------------------------------------------------');
for (const archetype of roster.archetypes) {
  let wins = 0;
  let trialsSum = 0;
  let turnsSum = 0;
  const deathBuckets = [0, 0, 0, 0, 0];
  for (let s = 1; s <= RUNS_PER_ARCH; s++) {
    const r = runFullDraftedRun(s * 2027, archetype, true, 'SUPREME');
    if (r.won) wins += 1;
    trialsSum += r.trialsWon;
    turnsSum += r.turns;
    if (r.diedAtTrial !== null && r.diedAtTrial >= 1 && r.diedAtTrial <= 5) {
      deathBuckets[r.diedAtTrial - 1]! += 1;
    }
  }
  const bucketStr = deathBuckets.map((n) => String(n).padStart(2)).join(' ');
  console.log(
    `${archetype.padEnd(14)} | ${`${Math.round((wins / RUNS_PER_ARCH) * 100)}%`.padStart(7)}  | ${(trialsSum / RUNS_PER_ARCH).toFixed(2).padStart(10)} | ${(turnsSum / RUNS_PER_ARCH).toFixed(1).padStart(9)} | [${bucketStr}]`,
  );
}
console.log('-----------------------------------------------------------------------------');
console.log('All simulation runs completed with zero invariant violations.');
